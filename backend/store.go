package main

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/url"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib"
	"golang.org/x/crypto/bcrypt"
)

var ErrDeploymentLimit = errors.New("deployment limit reached")
var ErrJobNotFound = errors.New("deployment job not found")

func postgresDSN() string {
	if dsn := getEnvOrDefault("DATABASE_URL", ""); dsn != "" {
		return dsn
	}
	user := getEnvOrDefault("POSTGRES_USER", "admin")
	password := getEnvOrDefault("POSTGRES_PASSWORD", "password")
	host := getEnvOrDefault("POSTGRES_HOST", "localhost")
	database := getEnvOrDefault("POSTGRES_DB", "mydb")
	return fmt.Sprintf("postgres://%s:%s@%s/%s?sslmode=disable",
		url.PathEscape(user), url.PathEscape(password), host, url.PathEscape(database))
}

type Store struct {
	db *sql.DB
}

type AuthenticatedUser struct {
	ID        int64  `json:"-"`
	Username  string `json:"username"`
	Name      string `json:"name"`
	Role      string `json:"role"`
	AvatarURL string `json:"avatarUrl,omitempty"`
}

type DeployedResource struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Type      string `json:"type"`
	Status    string `json:"status"`
	IPAddress string `json:"ipAddress,omitempty"`
	PrivateIP string `json:"privateIp,omitempty"`
	Port      int    `json:"port,omitempty"`
	Endpoint  string `json:"endpoint,omitempty"`
}

type DeployedStack struct {
	ID                 string             `json:"id"`
	Name               string             `json:"name"`
	TemplateID         string             `json:"templateId"`
	TemplateName       string             `json:"templateName"`
	Status             string             `json:"status"`
	CreatedAt          time.Time          `json:"createdAt"`
	Region             string             `json:"region"`
	WorkspaceID        string             `json:"workspaceId"`
	Resources          []DeployedResource `json:"resources"`
	SSHCommand         string             `json:"sshCommand"`
	DBConnectionString string             `json:"dbConnectionString,omitempty"`
	PublicIP           string             `json:"publicIp,omitempty"`
	PrivateIP          string             `json:"privateIp,omitempty"`
	InstanceID         string             `json:"instanceId,omitempty"`
	InstanceType       string             `json:"instanceType"`
	Logs               []string           `json:"logs,omitempty"`
}

type storedResource struct {
	ID        string
	Name      string
	Type      string
	Status    string
	IPAddress sql.NullString
	PrivateIP sql.NullString
	Port      sql.NullInt64
	Endpoint  sql.NullString
}

type deploymentJob struct {
	ID           int64
	DeploymentID string
	Payload      EC2CreateRequest
	Attempts     int
}

func NewStore(ctx context.Context, dsn string) (*Store, error) {
	db, err := sql.Open("pgx", dsn)
	if err != nil {
		return nil, fmt.Errorf("open postgres: %w", err)
	}
	db.SetMaxOpenConns(10)
	db.SetMaxIdleConns(5)

	var pingErr error
	for attempt := 0; attempt < 30; attempt++ {
		if pingErr = db.PingContext(ctx); pingErr == nil {
			break
		}
		select {
		case <-ctx.Done():
			db.Close()
			return nil, fmt.Errorf("connect to postgres: %w", ctx.Err())
		case <-time.After(time.Second):
		}
	}
	if pingErr != nil {
		db.Close()
		return nil, fmt.Errorf("connect to postgres: %w", pingErr)
	}

	store := &Store{db: db}
	if err := store.initialize(ctx); err != nil {
		db.Close()
		return nil, err
	}
	return store, nil
}

func (s *Store) Close() error {
	return s.db.Close()
}

func (s *Store) initialize(ctx context.Context) error {
	const schema = `
CREATE TABLE IF NOT EXISTS users (
    id BIGSERIAL PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    avatar_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS deployments (
    id TEXT PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    template_id TEXT NOT NULL,
    template_name TEXT NOT NULL,
    status TEXT NOT NULL,
    region TEXT NOT NULL,
    workspace_id TEXT NOT NULL,
    instance_id TEXT,
    instance_type TEXT NOT NULL,
    public_ip TEXT,
    private_ip TEXT,
    ssh_command TEXT,
    db_connection_string TEXT,
    tags JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL
);
ALTER TABLE deployments ALTER COLUMN instance_id DROP NOT NULL;
ALTER TABLE deployments ALTER COLUMN ssh_command DROP NOT NULL;
ALTER TABLE deployments ADD COLUMN IF NOT EXISTS error_message TEXT;
CREATE TABLE IF NOT EXISTS resources (
    id TEXT PRIMARY KEY,
    deployment_id TEXT NOT NULL REFERENCES deployments(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    status TEXT NOT NULL,
    ip_address TEXT,
    private_ip TEXT,
    port INTEGER,
    endpoint TEXT
);
CREATE INDEX IF NOT EXISTS deployments_user_id_idx ON deployments(user_id);
CREATE INDEX IF NOT EXISTS resources_deployment_id_idx ON resources(deployment_id);
CREATE TABLE IF NOT EXISTS jobs (
    id BIGSERIAL PRIMARY KEY,
    deployment_id TEXT NOT NULL UNIQUE REFERENCES deployments(id) ON DELETE CASCADE,
    job_type TEXT NOT NULL,
    payload JSONB NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    attempts INTEGER NOT NULL DEFAULT 0,
    available_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    locked_at TIMESTAMPTZ,
    locked_by TEXT,
    last_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS jobs_ready_idx ON jobs(status, available_at);
`
	if _, err := s.db.ExecContext(ctx, schema); err != nil {
		return fmt.Errorf("initialize postgres schema: %w", err)
	}

	defaultUsername := getEnvOrDefault("DEFAULT_USER_USERNAME", "admin")
	defaultPassword := getEnvOrDefault("DEFAULT_USER_PASSWORD", "admin")
	if defaultUsername == "" || defaultPassword == "" {
		return fmt.Errorf("default user username and password must not be empty")
	}

	if err := s.ensureUser(ctx, defaultUsername, defaultPassword, "Administrator",
		"https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80"); err != nil {
		return err
	}
	if err := s.ensureUser(ctx, "user1", "password1", "Developer User", ""); err != nil {
		return err
	}
	return nil
}

func (s *Store) ensureUser(ctx context.Context, username, password, name, avatarURL string) error {
	passwordHash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return fmt.Errorf("hash password for %s: %w", username, err)
	}
	_, err = s.db.ExecContext(ctx, `
INSERT INTO users (username, name, role, password_hash, avatar_url)
VALUES ($1, $2, 'DevOps / Cloud Architect', $3, NULLIF($4, ''))
ON CONFLICT (username) DO NOTHING`, username, name, string(passwordHash), avatarURL)
	if err != nil {
		return fmt.Errorf("seed user %s: %w", username, err)
	}
	log.Printf("[Auth] User %q ensured in PostgreSQL", username)
	return nil
}

func (s *Store) Login(ctx context.Context, username, password string) (AuthenticatedUser, string, error) {
	var user AuthenticatedUser
	var passwordHash string
	err := s.db.QueryRowContext(ctx, `
SELECT id, username, name, role, password_hash, COALESCE(avatar_url, '')
FROM users WHERE username = $1`, username).Scan(
		&user.ID, &user.Username, &user.Name, &user.Role, &passwordHash, &user.AvatarURL,
	)
	if err != nil {
		if err == sql.ErrNoRows {
			return AuthenticatedUser{}, "", fmt.Errorf("invalid credentials")
		}
		return AuthenticatedUser{}, "", fmt.Errorf("lookup user: %w", err)
	}
	if err := bcrypt.CompareHashAndPassword([]byte(passwordHash), []byte(password)); err != nil {
		return AuthenticatedUser{}, "", fmt.Errorf("invalid credentials")
	}

	tokenBytes := make([]byte, 32)
	if _, err := rand.Read(tokenBytes); err != nil {
		return AuthenticatedUser{}, "", fmt.Errorf("create session token: %w", err)
	}
	token := hex.EncodeToString(tokenBytes)
	_, err = s.db.ExecContext(ctx, `
INSERT INTO sessions (token, user_id, expires_at) VALUES ($1, $2, $3)`,
		token, user.ID, time.Now().UTC().Add(24*time.Hour))
	if err != nil {
		return AuthenticatedUser{}, "", fmt.Errorf("create session: %w", err)
	}
	return user, token, nil
}

func (s *Store) Logout(ctx context.Context, token string) error {
	_, err := s.db.ExecContext(ctx, `DELETE FROM sessions WHERE token = $1`, token)
	return err
}

func (s *Store) UserFromToken(ctx context.Context, token string) (AuthenticatedUser, error) {
	var user AuthenticatedUser
	err := s.db.QueryRowContext(ctx, `
SELECT u.id, u.username, u.name, u.role, COALESCE(u.avatar_url, '')
FROM sessions s
JOIN users u ON u.id = s.user_id
WHERE s.token = $1 AND s.expires_at > NOW()`, token).Scan(
		&user.ID, &user.Username, &user.Name, &user.Role, &user.AvatarURL,
	)
	if err != nil {
		return AuthenticatedUser{}, fmt.Errorf("invalid or expired session")
	}
	return user, nil
}

func (s *Store) enqueueDeployment(ctx context.Context, userID int64, req EC2CreateRequest, templateID, templateName string) (DeployedStack, error) {
	deploymentID := fmt.Sprintf("stack-%s", randomID(8))
	payload, err := json.Marshal(req)
	if err != nil {
		return DeployedStack{}, fmt.Errorf("encode deployment tags: %w", err)
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return DeployedStack{}, fmt.Errorf("begin deployment transaction: %w", err)
	}
	defer tx.Rollback()

	if _, err := tx.ExecContext(ctx, `SELECT pg_advisory_xact_lock($1)`, userID); err != nil {
		return DeployedStack{}, fmt.Errorf("lock deployment quota: %w", err)
	}
	if err := checkDeploymentLimit(ctx, tx, userID, templateID); err != nil {
		return DeployedStack{}, err
	}

	if _, err := tx.ExecContext(ctx, `
INSERT INTO deployments (
    id, user_id, name, template_id, template_name, status, region, workspace_id,
    instance_id, instance_type, public_ip, private_ip, ssh_command,
    db_connection_string, tags, created_at
) VALUES ($1, $2, $3, $4, $5, 'pending', $6, '', NULL, $7, NULL, NULL, NULL, NULL, '{}'::jsonb, NOW())`,
		deploymentID, userID, req.Name, templateID, templateName, req.Region, req.InstanceType,
	); err != nil {
		return DeployedStack{}, fmt.Errorf("save deployment: %w", err)
	}

	_, err = tx.ExecContext(ctx, `
INSERT INTO jobs (deployment_id, job_type, payload)
VALUES ($1, 'provision_ec2', $2)`, deploymentID, payload)
	if err != nil {
		return DeployedStack{}, fmt.Errorf("save deployment job: %w", err)
	}
	/*
				dbEndpoint := instance.PostgresEndpoint
				if dbEndpoint == "" {
					dbEndpoint = fmt.Sprintf("localhost:%d", instance.PostgresPort)
				}
			}
				/*
				dbConnectionString := fmt.Sprintf("postgres://admin:password@%s/mydb?sslmode=disable", dbEndpoint)
				if _, err := tx.ExecContext(ctx, `
		UPDATE deployments SET db_connection_string = $1 WHERE id = $2`,
					dbConnectionString, deploymentID); err != nil {
					return DeployedStack{}, fmt.Errorf("save PostgreSQL connection: %w", err)
				}
				if _, err := tx.ExecContext(ctx, `
		INSERT INTO resources (id, deployment_id, name, type, status, port, endpoint)
		VALUES ($1, $2, $3, 'PostgreSQL Database', 'running', $4, $5)`,
					instance.PostgresID, deploymentID, instance.PostgresID, instance.PostgresPort, dbEndpoint); err != nil {
					return DeployedStack{}, fmt.Errorf("save PostgreSQL resource: %w", err)
				}
			}
	*/
	if err := tx.Commit(); err != nil {
		return DeployedStack{}, fmt.Errorf("commit deployment: %w", err)
	}
	stacks, err := s.listDeployments(ctx, userID)
	if err != nil {
		return DeployedStack{}, err
	}

	for _, stack := range stacks {
		if stack.ID == deploymentID {
			return stack, nil
		}
	}
	return DeployedStack{}, fmt.Errorf("saved deployment %s could not be loaded", deploymentID)
}

func (s *Store) claimJob(ctx context.Context, workerID string) (*deploymentJob, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	var job deploymentJob
	var payload []byte
	err = tx.QueryRowContext(ctx, `
SELECT id, deployment_id, payload, attempts
FROM jobs
WHERE status = 'pending' AND available_at <= NOW()
ORDER BY created_at
FOR UPDATE SKIP LOCKED
LIMIT 1`).Scan(&job.ID, &job.DeploymentID, &payload, &job.Attempts)
	if err != nil {
		if err == sql.ErrNoRows {
			return nil, nil
		}
		return nil, err
	}
	if err := json.Unmarshal(payload, &job.Payload); err != nil {
		return nil, fmt.Errorf("decode deployment job: %w", err)
	}
	job.Attempts++
	if _, err := tx.ExecContext(ctx, `
UPDATE jobs SET status = 'running', attempts = $1, locked_at = NOW(), locked_by = $2
WHERE id = $3`, job.Attempts, workerID, job.ID); err != nil {
		return nil, err
	}
	if _, err := tx.ExecContext(ctx, `
UPDATE deployments SET status = 'provisioning'
WHERE id = $1 AND status = 'pending'`, job.DeploymentID); err != nil {
		return nil, err
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return &job, nil
}

func (s *Store) completeJob(ctx context.Context, jobID int64, deploymentID string, instance *EC2InstanceResponse) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	tags, err := json.Marshal(instance.Tags)
	if err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `
UPDATE deployments SET status = 'running', region = $1, workspace_id = $2,
instance_id = $3, instance_type = $4, public_ip = $5, private_ip = $6,
ssh_command = $7, tags = $8, created_at = $9
WHERE id = $10`,
		instance.Region, instance.WorkspaceID, instance.InstanceID, instance.InstanceType,
		instance.PublicIP, instance.PrivateIP,
		fmt.Sprintf("ssh -i ~/.ssh/idp-key.pem ec2-user@%s", instance.PublicIP),
		tags, instance.CreatedAt, deploymentID); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `
INSERT INTO resources (id, deployment_id, name, type, status, ip_address, private_ip, port, endpoint)
VALUES ($1, $2, $3, 'EC2 Instance', 'running', $4, $5, 8080, $6)`,
		fmt.Sprintf("resource-%s", randomID(8)), deploymentID, instance.Name,
		instance.PublicIP, instance.PrivateIP, fmt.Sprintf("http://%s:8080", instance.PublicIP)); err != nil {
		return err
	}
	if instance.PostgresID != "" {
		if _, err := tx.ExecContext(ctx, `
UPDATE deployments SET db_connection_string = $1 WHERE id = $2`,
			fmt.Sprintf("postgres://admin:password@%s/mydb?sslmode=disable", instance.PostgresEndpoint), deploymentID); err != nil {
			return err
		}
		if _, err := tx.ExecContext(ctx, `
INSERT INTO resources (id, deployment_id, name, type, status, port, endpoint)
VALUES ($1, $2, $3, 'PostgreSQL Database', 'running', $4, $5)`,
			instance.PostgresID, deploymentID, instance.PostgresID, instance.PostgresPort, instance.PostgresEndpoint); err != nil {
			return err
		}
	}
	if _, err := tx.ExecContext(ctx, `
UPDATE jobs SET status = 'completed', completed_at = NOW(), locked_at = NULL, locked_by = NULL
WHERE id = $1`, jobID); err != nil {
		return err
	}
	return tx.Commit()
}

func (s *Store) failJob(ctx context.Context, job deploymentJob, message string) error {
	status := "pending"
	delay := "NOW() + INTERVAL '5 seconds'"
	if job.Attempts >= 3 {
		status = "failed"
		delay = "NOW()"
	}
	_, err := s.db.ExecContext(ctx, fmt.Sprintf(`
UPDATE jobs SET status = '%s', available_at = %s, last_error = $1,
locked_at = NULL, locked_by = NULL, completed_at = CASE WHEN '%s' = 'failed' THEN NOW() ELSE NULL END
WHERE id = $2`, status, delay, status), message, job.ID)
	if err != nil {
		return err
	}
	if status == "failed" {
		_, err = s.db.ExecContext(ctx, `
UPDATE deployments SET status = 'failed', error_message = $1 WHERE id = $2`, message, job.DeploymentID)
	}
	return err
}

func (s *Store) reclaimStaleJobs(ctx context.Context) error {
	_, err := s.db.ExecContext(ctx, `
UPDATE jobs SET status = 'pending', available_at = NOW(), locked_at = NULL, locked_by = NULL
WHERE status = 'running' AND locked_at < NOW() - INTERVAL '3 minutes'`)
	return err
}

func (s *Store) checkDeploymentLimit(ctx context.Context, userID int64, templateID string) error {
	return checkDeploymentLimit(ctx, s.db, userID, templateID)
}

type queryer interface {
	QueryRowContext(context.Context, string, ...interface{}) *sql.Row
}

func checkDeploymentLimit(ctx context.Context, db queryer, userID int64, templateID string) error {
	var total int
	if err := db.QueryRowContext(ctx, `
SELECT COUNT(*) FROM deployments
WHERE user_id = $1 AND status IN ('running', 'provisioning')`, userID).Scan(&total); err != nil {
		return fmt.Errorf("check deployment quota: %w", err)
	}
	if total >= 2 {
		return fmt.Errorf("%w: a user may have at most 2 active stacks", ErrDeploymentLimit)
	}

	var templateTotal int
	if err := db.QueryRowContext(ctx, `
SELECT COUNT(*) FROM deployments
WHERE user_id = $1 AND template_id = $2
  AND status IN ('running', 'provisioning')`, userID, templateID).Scan(&templateTotal); err != nil {
		return fmt.Errorf("check template quota: %w", err)
	}
	if templateTotal >= 1 {
		return fmt.Errorf("%w: only 1 active stack per template is allowed", ErrDeploymentLimit)
	}
	return nil
}

func (s *Store) listDeployments(ctx context.Context, userID int64) ([]DeployedStack, error) {
	rows, err := s.db.QueryContext(ctx, `
SELECT id, name, template_id, template_name, status, created_at, region, workspace_id,
       COALESCE(instance_id, ''), instance_type, COALESCE(public_ip, ''), COALESCE(private_ip, ''),
       COALESCE(ssh_command, ''), db_connection_string
FROM deployments WHERE user_id = $1 ORDER BY created_at DESC`, userID)
	if err != nil {
		return nil, fmt.Errorf("list deployments: %w", err)
	}
	defer rows.Close()

	var stacks []DeployedStack
	for rows.Next() {
		var stack DeployedStack
		var dbConnection sql.NullString
		if err := rows.Scan(
			&stack.ID, &stack.Name, &stack.TemplateID, &stack.TemplateName, &stack.Status,
			&stack.CreatedAt, &stack.Region, &stack.WorkspaceID, &stack.InstanceID,
			&stack.InstanceType, &stack.PublicIP, &stack.PrivateIP, &stack.SSHCommand, &dbConnection,
		); err != nil {
			return nil, fmt.Errorf("scan deployment: %w", err)
		}
		if dbConnection.Valid {
			stack.DBConnectionString = dbConnection.String
		}
		stack.Resources, err = s.listResources(ctx, stack.ID)
		if err != nil {
			return nil, err
		}
		stack.Logs = []string{fmt.Sprintf("[IDP] Deployment %s is active.", stack.ID)}
		stacks = append(stacks, stack)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate deployments: %w", err)
	}
	if stacks == nil {
		stacks = []DeployedStack{}
	}
	return stacks, nil
}

func (s *Store) listResources(ctx context.Context, deploymentID string) ([]DeployedResource, error) {
	rows, err := s.db.QueryContext(ctx, `
SELECT id, name, type, status, ip_address, private_ip, port, endpoint
FROM resources WHERE deployment_id = $1 ORDER BY id`, deploymentID)
	if err != nil {
		return nil, fmt.Errorf("list resources: %w", err)
	}
	defer rows.Close()

	resources := []DeployedResource{}
	for rows.Next() {
		var resource storedResource
		if err := rows.Scan(
			&resource.ID, &resource.Name, &resource.Type, &resource.Status,
			&resource.IPAddress, &resource.PrivateIP, &resource.Port, &resource.Endpoint,
		); err != nil {
			return nil, fmt.Errorf("scan resource: %w", err)
		}
		resources = append(resources, DeployedResource{
			ID:        resource.ID,
			Name:      resource.Name,
			Type:      resource.Type,
			Status:    resource.Status,
			IPAddress: nullString(resource.IPAddress),
			PrivateIP: nullString(resource.PrivateIP),
			Port:      nullInt(resource.Port),
			Endpoint:  nullString(resource.Endpoint),
		})
	}
	return resources, rows.Err()
}

func (s *Store) deleteDeployment(ctx context.Context, userID int64, deploymentID string) error {
	result, err := s.db.ExecContext(ctx, `DELETE FROM deployments WHERE id = $1 AND user_id = $2`, deploymentID, userID)
	if err != nil {
		return fmt.Errorf("delete deployment: %w", err)
	}
	count, err := result.RowsAffected()
	if err != nil {
		return err
	}
	if count == 0 {
		return sql.ErrNoRows
	}
	return nil
}

func (s *Store) deploymentWorkspace(ctx context.Context, userID int64, deploymentID string) (string, error) {
	var workspaceID string
	err := s.db.QueryRowContext(ctx, `
SELECT workspace_id FROM deployments WHERE id = $1 AND user_id = $2`,
		deploymentID, userID).Scan(&workspaceID)
	if err != nil {
		if err == sql.ErrNoRows {
			return "", sql.ErrNoRows
		}
		return "", fmt.Errorf("lookup deployment workspace: %w", err)
	}
	return workspaceID, nil
}

func nullString(value sql.NullString) string {
	if value.Valid {
		return value.String
	}
	return ""
}

func nullInt(value sql.NullInt64) int {
	if value.Valid {
		return int(value.Int64)
	}
	return 0
}
