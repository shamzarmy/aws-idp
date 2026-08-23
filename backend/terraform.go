package main

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"time"
)

// EC2CreateRequest represents the request body for creating an EC2 instance
type EC2CreateRequest struct {
	Name         string            `json:"name"`
	InstanceType string            `json:"instance_type"`
	AMI          string            `json:"ami"`
	Region       string            `json:"region"`
	TemplateID   string            `json:"template_id"`
	TemplateName string            `json:"template_name"`
	Tags         map[string]string `json:"tags"`
}

// EC2InstanceResponse represents the response data returned after provisioning
type EC2InstanceResponse struct {
	InstanceID       string            `json:"instance_id"`
	InstanceARN      string            `json:"instance_arn"`
	Name             string            `json:"name"`
	InstanceType     string            `json:"instance_type"`
	State            string            `json:"state"`
	PublicIP         string            `json:"public_ip"`
	PrivateIP        string            `json:"private_ip"`
	AvailabilityZone string            `json:"availability_zone"`
	PostgresID       string            `json:"postgres_instance_id,omitempty"`
	PostgresEndpoint string            `json:"postgres_endpoint,omitempty"`
	PostgresPort     int               `json:"postgres_port,omitempty"`
	WorkspaceID      string            `json:"workspace_id"`
	Region           string            `json:"region"`
	CreatedAt        time.Time         `json:"created_at"`
	Tags             map[string]string `json:"tags,omitempty"`
}

// TerraformOutputItem is used to parse 'terraform output -json'
type TerraformOutputItem struct {
	Sensitive bool        `json:"sensitive"`
	Type      string      `json:"type"`
	Value     interface{} `json:"value"`
}

// TerraformService manages terraform templates and workspace executions
type TerraformService struct {
	templatesDir      string
	workspacesDir     string
	ministackEndpoint string
	defaultRegion     string
}

func NewTerraformService(baseDir, ministackEndpoint, defaultRegion string) *TerraformService {
	templatesDir := filepath.Join(baseDir, "terraform", "templates", "ec2")
	workspacesDir := filepath.Join(baseDir, "terraform", "workspaces")
	_ = os.MkdirAll(workspacesDir, 0755)

	return &TerraformService{
		templatesDir:      templatesDir,
		workspacesDir:     workspacesDir,
		ministackEndpoint: ministackEndpoint,
		defaultRegion:     defaultRegion,
	}
}

func randomID(length int) string {
	bytes := make([]byte, length)
	if _, err := rand.Read(bytes); err != nil {
		return fmt.Sprintf("%d", time.Now().UnixNano())
	}
	return hex.EncodeToString(bytes)
}

// CreateEC2Instance provisions a minimal EC2 instance on MiniStack using Terraform
func (s *TerraformService) CreateEC2Instance(ctx context.Context, req EC2CreateRequest) (*EC2InstanceResponse, error) {
	workspaceID := fmt.Sprintf("ec2-%s", randomID(4))
	workspacePath := filepath.Join(s.workspacesDir, workspaceID)

	if err := os.MkdirAll(workspacePath, 0755); err != nil {
		return nil, fmt.Errorf("failed to create workspace dir: %w", err)
	}

	// Copy template .tf files
	templateFiles, err := filepath.Glob(filepath.Join(s.templatesDir, "*.tf"))
	if err != nil || len(templateFiles) == 0 {
		return nil, fmt.Errorf("no terraform template files found in %s", s.templatesDir)
	}

	for _, src := range templateFiles {
		dest := filepath.Join(workspacePath, filepath.Base(src))
		if err := copyFile(src, dest); err != nil {
			return nil, fmt.Errorf("failed to copy template file %s: %w", src, err)
		}
	}

	// Symlink .terraform directory to reuse cached provider plugins
	templateDotTf := filepath.Join(s.templatesDir, ".terraform")
	targetDotTf := filepath.Join(workspacePath, ".terraform")
	if _, err := os.Stat(templateDotTf); err == nil {
		_ = os.Symlink(templateDotTf, targetDotTf)
	}

	// Copy .terraform.lock.hcl if available
	templateLock := filepath.Join(s.templatesDir, ".terraform.lock.hcl")
	targetLock := filepath.Join(workspacePath, ".terraform.lock.hcl")
	if _, err := os.Stat(templateLock); err == nil {
		_ = copyFile(templateLock, targetLock)
	}

	// Determine defaults
	instanceName := req.Name
	if instanceName == "" {
		instanceName = fmt.Sprintf("idp-%s", workspaceID)
	}

	instanceType := req.InstanceType
	if instanceType == "" {
		instanceType = "t2.micro"
	}

	amiID := req.AMI
	if amiID == "" {
		amiID = "ami-12345678"
	}

	region := req.Region
	if region == "" {
		region = s.defaultRegion
	}

	// Run terraform apply
	applyCmd := exec.CommandContext(ctx, "terraform", "apply",
		"-auto-approve",
		"-no-color",
		"-input=false",
		fmt.Sprintf("-var=aws_region=%s", region),
		fmt.Sprintf("-var=ministack_endpoint=%s", s.ministackEndpoint),
		fmt.Sprintf("-var=instance_name=%s", instanceName),
		fmt.Sprintf("-var=instance_type=%s", instanceType),
		fmt.Sprintf("-var=ami_id=%s", amiID),
		fmt.Sprintf("-var=enable_postgres=%t", req.TemplateID == "golang-server"),
	)
	applyCmd.Dir = workspacePath

	var stdout, stderr bytes.Buffer
	applyCmd.Stdout = &stdout
	applyCmd.Stderr = &stderr

	log.Printf("[Terraform] Running apply in workspace %s for instance %s...", workspaceID, instanceName)
	if err := applyCmd.Run(); err != nil {
		log.Printf("[Terraform] Apply error: %v, Stderr: %s", err, stderr.String())
		return nil, fmt.Errorf("terraform apply failed: %s", stderr.String())
	}

	// Parse outputs
	outputCmd := exec.CommandContext(ctx, "terraform", "output", "-json")
	outputCmd.Dir = workspacePath
	outBytes, err := outputCmd.Output()
	if err != nil {
		return nil, fmt.Errorf("terraform output failed: %w", err)
	}

	var outputs map[string]TerraformOutputItem
	if err := json.Unmarshal(outBytes, &outputs); err != nil {
		return nil, fmt.Errorf("failed to parse terraform outputs: %w", err)
	}

	resp := &EC2InstanceResponse{
		InstanceID:       getStringOutput(outputs, "instance_id"),
		InstanceARN:      getStringOutput(outputs, "instance_arn"),
		Name:             instanceName,
		InstanceType:     instanceType,
		State:            getStringOutput(outputs, "instance_state"),
		PublicIP:         getStringOutput(outputs, "public_ip"),
		PrivateIP:        getStringOutput(outputs, "private_ip"),
		AvailabilityZone: getStringOutput(outputs, "availability_zone"),
		WorkspaceID:      workspaceID,
		CreatedAt:        time.Now().UTC(),
		Region:           region,
		PostgresID:       getStringOutput(outputs, "postgres_instance_id"),
		PostgresEndpoint: getStringOutput(outputs, "postgres_endpoint"),
		PostgresPort:     getIntOutput(outputs, "postgres_port"),
		Tags:             req.Tags,
	}

	log.Printf("[Terraform] Successfully created EC2 instance %s (ID: %s) in workspace %s",
		instanceName, resp.InstanceID, workspaceID)

	return resp, nil
}

// DestroyWorkspace releases the resources tracked by a Terraform workspace.
func (s *TerraformService) DestroyWorkspace(ctx context.Context, workspaceID string) error {
	if workspaceID == "" || filepath.Base(workspaceID) != workspaceID {
		return fmt.Errorf("invalid terraform workspace ID")
	}
	workspacePath := filepath.Join(s.workspacesDir, workspaceID)
	if _, err := os.Stat(filepath.Join(workspacePath, "terraform.tfstate")); err != nil {
		if os.IsNotExist(err) {
			return fmt.Errorf("terraform state not found for workspace %s", workspaceID)
		}
		return fmt.Errorf("inspect terraform workspace: %w", err)
	}

	destroyCmd := exec.CommandContext(ctx, "terraform", "destroy",
		"-auto-approve",
		"-no-color",
		"-input=false",
	)
	destroyCmd.Dir = workspacePath

	var stdout, stderr bytes.Buffer
	destroyCmd.Stdout = &stdout
	destroyCmd.Stderr = &stderr
	log.Printf("[Terraform] Running destroy in workspace %s...", workspaceID)
	if err := destroyCmd.Run(); err != nil {
		log.Printf("[Terraform] Destroy error: %v, Stderr: %s", err, stderr.String())
		return fmt.Errorf("terraform destroy failed: %s", stderr.String())
	}

	if err := os.RemoveAll(workspacePath); err != nil {
		return fmt.Errorf("remove terraform workspace %s: %w", workspaceID, err)
	}
	return nil
}

func getStringOutput(outputs map[string]TerraformOutputItem, key string) string {
	if item, ok := outputs[key]; ok {
		if str, ok := item.Value.(string); ok {
			return str
		}
	}
	return ""
}

func getIntOutput(outputs map[string]TerraformOutputItem, key string) int {
	if item, ok := outputs[key]; ok {
		switch value := item.Value.(type) {
		case float64:
			return int(value)
		case int:
			return value
		}
	}
	return 0
}

func copyFile(src, dst string) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()

	out, err := os.Create(dst)
	if err != nil {
		return err
	}
	defer out.Close()

	if _, err = io.Copy(out, in); err != nil {
		return err
	}
	return out.Sync()
}
