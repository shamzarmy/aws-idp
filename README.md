# AWS Internal Developer Platform (`aws-idp`)

An Internal Developer Platform (IDP) enabling developers to self-service, provision, manage, and monitor cloud development environments emulating AWS via MiniStack.

---

## 🚀 Key Features

1. **Authentication & User Dashboard**
   - Developer login (Default credentials: `admin` / `admin`).
   - Developer account workspace overview with active status and resource quotas.
   
2. **Standardized Deployment Templates**
   - **Golang Server Development Environment**: 1x EC2 Instance (Go 1.22 runtime) + 1x PostgreSQL 15 database instance + VPC security group.
   - **Python Development Environment**: 1x EC2 Instance (Python 3.11 runtime) + VPC security group.

3. **Lifecycle Management & Inspection**
   - One-click deployment with real-time provisioning progress.
   - Live stack overview with Public IPv4, Private IPv4, Instance IDs, and health status.
   - Instant SSH terminal command generation and PostgreSQL connection strings with 1-click clipboard copy.
   - Terraform execution log viewer and stack destruction.

---

## 🛠️ Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Lucide Icons
- **Backend:** Go (Golang 1.22+), HTTP REST API, Terraform Engine
- **AWS Emulation:** MiniStack (`http://localhost:4566`)
- **Database & Cache:** PostgreSQL 15, Redis 7

---

## 🏃 Running the Application

### 1. Start MiniStack & Infrastructure
```bash
cd ministack
docker compose up -d
```

### 2. Start the Go Backend
```bash
cd backend
go run main.go terraform.go
```
The backend starts on `http://localhost:8080`.

### 3. Start the React Frontend
```bash
cd frontend
npm install
npm run dev
```
The frontend starts on `http://localhost:3000`.

---

## 🔐 Credentials
- **Username:** `admin`
- **Password:** `admin`
