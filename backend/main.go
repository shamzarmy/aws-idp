package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"time"
)

type HealthResponse struct {
	Status    string    `json:"status"`
	Service   string    `json:"service"`
	Timestamp time.Time `json:"timestamp"`
}

type HelloResponse struct {
	Message     string            `json:"message"`
	Platform    string            `json:"platform"`
	Version     string            `json:"version"`
	Endpoints   []string          `json:"endpoints"`
	Environment map[string]string `json:"environment"`
	Timestamp   time.Time         `json:"timestamp"`
}

func main() {
	port := getEnvOrDefault("PORT", "8080")
	ministackEndpoint := getEnvOrDefault("MINISTACK_ENDPOINT", "http://localhost:4566")
	redisHost := getEnvOrDefault("REDIS_HOST", "localhost:6379")
	postgresHost := getEnvOrDefault("POSTGRES_HOST", "localhost:5432")
	region := getEnvOrDefault("MINISTACK_REGION", "us-east-1")

	storeCtx, storeCancel := context.WithTimeout(context.Background(), 45*time.Second)
	store, err := NewStore(storeCtx, postgresDSN())
	storeCancel()
	if err != nil {
		log.Fatalf("Failed to initialize PostgreSQL: %v", err)
	}
	defer store.Close()

	// Get base directory for backend
	pwd, err := os.Getwd()
	if err != nil {
		pwd = "."
	}
	baseDir := pwd
	if filepath.Base(baseDir) != "backend" {
		baseDir = filepath.Join(baseDir, "backend")
	}

	tfService := NewTerraformService(baseDir, ministackEndpoint, region)
	workerCtx, stopWorker := context.WithCancel(context.Background())
	defer stopWorker()
	go runDeploymentWorker(workerCtx, store, tfService)

	mux := http.NewServeMux()

	// Root / Hello World Endpoint
	mux.HandleFunc("GET /", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/" {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		resp := HelloResponse{
			Message:  "Hello, World from AWS-IDP Backend!",
			Platform: "Internal Developer Platform (aws-idp)",
			Version:  "0.2.0",
			Endpoints: []string{
				"GET  /",
				"GET  /health",
				"POST /create-ec2-instance",
				"POST /instances",
				"POST /auth/login",
				"GET  /stacks",
			},
			Environment: map[string]string{
				"ministack_url": ministackEndpoint,
				"redis_host":    redisHost,
				"postgres_host": postgresHost,
				"region":        region,
			},
			Timestamp: time.Now().UTC(),
		}
		json.NewEncoder(w).Encode(resp)
	})

	mux.HandleFunc("POST /auth/login", func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Username string `json:"username"`
			Password string `json:"password"`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			writeJSONError(w, http.StatusBadRequest, "invalid request body")
			return
		}
		user, token, err := store.Login(r.Context(), req.Username, req.Password)
		if err != nil {
			writeJSONError(w, http.StatusUnauthorized, "invalid credentials")
			return
		}
		writeJSON(w, http.StatusOK, map[string]interface{}{"token": token, "user": user})
	})

	mux.HandleFunc("POST /auth/logout", func(w http.ResponseWriter, r *http.Request) {
		token := bearerToken(r)
		if token != "" {
			if err := store.Logout(r.Context(), token); err != nil {
				writeJSONError(w, http.StatusInternalServerError, "failed to log out")
				return
			}
		}
		w.WriteHeader(http.StatusNoContent)
	})

	mux.HandleFunc("GET /stacks", func(w http.ResponseWriter, r *http.Request) {
		user, ok := authenticatedUser(r, store, w)
		if !ok {
			return
		}
		stacks, err := store.listDeployments(r.Context(), user.ID)
		if err != nil {
			writeJSONError(w, http.StatusInternalServerError, err.Error())
			return
		}
		writeJSON(w, http.StatusOK, stacks)
	})

	// Health Check Endpoint
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		resp := HealthResponse{
			Status:    "healthy",
			Service:   "aws-idp-backend",
			Timestamp: time.Now().UTC(),
		}
		json.NewEncoder(w).Encode(resp)
	})

	// Create EC2 Instance Endpoint
	handleCreateEC2 := func(w http.ResponseWriter, r *http.Request) {
		user, ok := authenticatedUser(r, store, w)
		if !ok {
			return
		}
		var req EC2CreateRequest
		if r.Body != nil && r.ContentLength > 0 {
			if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusBadRequest)
				json.NewEncoder(w).Encode(map[string]string{
					"error": fmt.Sprintf("invalid request body: %v", err),
				})
				return
			}
		}
		templateID := req.TemplateID
		if templateID == "" {
			templateID = "ec2"
		}
		templateName := req.TemplateName
		if templateName == "" {
			templateName = "EC2 Instance"
		}
		if req.Name == "" {
			req.Name = fmt.Sprintf("%s-%s", templateID, randomID(4))
		}
		if req.InstanceType == "" {
			req.InstanceType = "t2.micro"
		}
		if req.AMI == "" {
			req.AMI = "ami-12345678"
		}
		if req.Region == "" {
			req.Region = region
		}
		if err := store.checkDeploymentLimit(r.Context(), user.ID, templateID); err != nil {
			if errors.Is(err, ErrDeploymentLimit) {
				writeJSONError(w, http.StatusConflict, err.Error())
				return
			}
			writeJSONError(w, http.StatusInternalServerError, err.Error())
			return
		}

		stack, err := store.enqueueDeployment(r.Context(), user.ID, req, templateID, templateName)
		if err != nil {
			if errors.Is(err, ErrDeploymentLimit) {
				writeJSONError(w, http.StatusConflict, err.Error())
				return
			}
			log.Printf("Failed to enqueue deployment: %v", err)
			writeJSONError(w, http.StatusInternalServerError, "deployment could not be queued")
			return
		}

		writeJSON(w, http.StatusAccepted, map[string]interface{}{
			"status":  "success",
			"message": "Deployment queued for Terraform provisioning on MiniStack",
			"data":    stack,
		})
	}

	mux.HandleFunc("POST /create-ec2-instance", handleCreateEC2)
	mux.HandleFunc("POST /instances", handleCreateEC2)
	mux.HandleFunc("DELETE /stacks/{id}", func(w http.ResponseWriter, r *http.Request) {
		user, ok := authenticatedUser(r, store, w)
		if !ok {
			return
		}
		deploymentID := r.PathValue("id")
		workspaceID, err := store.deploymentWorkspace(r.Context(), user.ID, deploymentID)
		if err != nil {
			if err == sql.ErrNoRows {
				writeJSONError(w, http.StatusNotFound, "stack not found")
				return
			}
			writeJSONError(w, http.StatusInternalServerError, err.Error())
			return
		}

		destroyCtx, cancel := context.WithTimeout(r.Context(), 2*time.Minute)
		defer cancel()
		if workspaceID != "" {
			if err := tfService.DestroyWorkspace(destroyCtx, workspaceID); err != nil {
				log.Printf("Failed to destroy stack %s: %v", deploymentID, err)
				writeJSONError(w, http.StatusInternalServerError, "failed to release stack resources: "+err.Error())
				return
			}
		}

		if err := store.deleteDeployment(r.Context(), user.ID, deploymentID); err != nil {
			if err == sql.ErrNoRows {
				writeJSONError(w, http.StatusNotFound, "stack not found")
				return
			}
			writeJSONError(w, http.StatusInternalServerError, err.Error())
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})

	server := &http.Server{
		Addr:         ":" + port,
		Handler:      loggingMiddleware(mux),
		ReadTimeout:  30 * time.Second,
		WriteTimeout: 2 * time.Minute,
		IdleTimeout:  60 * time.Second,
	}

	// Server run context for graceful shutdown
	serverCtx, serverStopCtx := context.WithCancel(context.Background())

	// Listen for syscall signals for process to interrupt/quit
	sig := make(chan os.Signal, 1)
	signal.Notify(sig, syscall.SIGHUP, syscall.SIGINT, syscall.SIGTERM, syscall.SIGQUIT)
	go func() {
		<-sig

		// Shutdown signal with grace period of 5 seconds
		shutdownCtx, cancel := context.WithTimeout(serverCtx, 5*time.Second)
		defer cancel()

		go func() {
			<-shutdownCtx.Done()
			if shutdownCtx.Err() == context.DeadlineExceeded {
				log.Fatal("Graceful shutdown timed out.. forcing exit.")
			}
		}()

		// Trigger graceful shutdown
		err := server.Shutdown(shutdownCtx)
		if err != nil {
			log.Fatal(err)
		}
		serverStopCtx()
	}()

	log.Printf("🚀 AWS-IDP Go server listening on port %s", port)
	log.Printf("   Health check:        http://localhost:%s/health", port)
	log.Printf("   Create EC2 instance: POST http://localhost:%s/create-ec2-instance", port)

	err = server.ListenAndServe()
	if err != nil && err != http.ErrServerClosed {
		log.Fatalf("Server failed to start: %v", err)
	}

	// Wait for server context to be stopped
	<-serverCtx.Done()
	log.Println("Server gracefully stopped.")
}

func loggingMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		start := time.Now()
		next.ServeHTTP(w, r)
		log.Printf("[%s] %s %s (%s)", r.Method, r.URL.Path, r.RemoteAddr, time.Since(start))
	})
}

func runDeploymentWorker(ctx context.Context, store *Store, terraform *TerraformService) {
	workerID := fmt.Sprintf("worker-%s", randomID(4))
	ticker := time.NewTicker(500 * time.Millisecond)
	defer ticker.Stop()

	for {
		if err := store.reclaimStaleJobs(ctx); err != nil && ctx.Err() == nil {
			log.Printf("[Worker] Failed to reclaim stale jobs: %v", err)
		}
		job, err := store.claimJob(ctx, workerID)
		if err != nil {
			if ctx.Err() != nil {
				return
			}
			log.Printf("[Worker] Failed to claim deployment job: %v", err)
		} else if job != nil {
			provisionCtx, cancel := context.WithTimeout(ctx, 2*time.Minute)
			instance, provisionErr := terraform.CreateEC2Instance(provisionCtx, job.Payload)
			cancel()
			if provisionErr != nil {
				log.Printf("[Worker] Deployment %s failed: %v", job.DeploymentID, provisionErr)
				if err := store.failJob(ctx, *job, provisionErr.Error()); err != nil && ctx.Err() == nil {
					log.Printf("[Worker] Failed to record deployment failure: %v", err)
				}
			} else if err := store.completeJob(ctx, job.ID, job.DeploymentID, instance); err != nil {
				log.Printf("[Worker] Failed to complete deployment %s: %v", job.DeploymentID, err)
			}
			continue
		}

		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

func getEnvOrDefault(key, fallback string) string {
	if val, ok := os.LookupEnv(key); ok {
		return val
	}
	return fallback
}

func bearerToken(r *http.Request) string {
	const prefix = "Bearer "
	value := r.Header.Get("Authorization")
	if strings.HasPrefix(value, prefix) {
		return strings.TrimSpace(strings.TrimPrefix(value, prefix))
	}
	return ""
}

func authenticatedUser(r *http.Request, store *Store, w http.ResponseWriter) (AuthenticatedUser, bool) {
	token := bearerToken(r)
	if token == "" {
		writeJSONError(w, http.StatusUnauthorized, "authorization token required")
		return AuthenticatedUser{}, false
	}
	user, err := store.UserFromToken(r.Context(), token)
	if err != nil {
		writeJSONError(w, http.StatusUnauthorized, "invalid or expired session")
		return AuthenticatedUser{}, false
	}
	return user, true
}

func writeJSON(w http.ResponseWriter, status int, value interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(value); err != nil {
		log.Printf("Failed to write JSON response: %v", err)
	}
}

func writeJSONError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, map[string]string{"error": message})
}
