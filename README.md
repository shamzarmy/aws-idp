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

Use the root control script to manage MiniStack, the Go backend, and the React frontend together:

```bash
./dev.sh start
./dev.sh status
./dev.sh stop
```

Use `./dev.sh restart` to stop and start all services. Frontend and backend output is written to `.run/logs/`.

The backend starts on `http://localhost:8080`, the frontend on `http://localhost:3000`, and MiniStack on `http://localhost:4566`.

---

## 🔐 Credentials
- **Username:** `admin`
- **Password:** `admin`
- **Username:** `user1`
- **Password:** `password1`

Both accounts are ensured in PostgreSQL every time the backend starts. The `admin` bootstrap credentials default to `admin/admin`; set `DEFAULT_USER_USERNAME` and `DEFAULT_USER_PASSWORD` before startup to customize that account. Login sessions, deployments, and provisioned resource IDs are persisted there, so deployed stacks remain available after refreshing the frontend or restarting the application. PostgreSQL defaults to `admin/password` on `localhost:5432` with database `mydb`; set `DATABASE_URL` to use another connection string.
