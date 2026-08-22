package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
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

		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Minute)
		defer cancel()

		instance, err := tfService.CreateEC2Instance(ctx, req)
		if err != nil {
			log.Printf("Failed to create EC2 instance: %v", err)
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusInternalServerError)
			json.NewEncoder(w).Encode(map[string]interface{}{
				"status": "error",
				"error":  err.Error(),
			})
			return
		}

		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusCreated)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  "success",
			"message": "EC2 instance created successfully via Terraform on MiniStack",
			"data":    instance,
		})
	}

	mux.HandleFunc("POST /create-ec2-instance", handleCreateEC2)
	mux.HandleFunc("POST /instances", handleCreateEC2)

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

func getEnvOrDefault(key, fallback string) string {
	if val, ok := os.LookupEnv(key); ok {
		return val
	}
	return fallback
}
