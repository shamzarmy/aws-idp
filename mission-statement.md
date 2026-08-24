# Mission Statement: Internal Developer Platform (aws-idp)

## Overview
We want to build an Internal Developer Platform (IDP) inside the `aws-idp` directory to empower developers to self-service, manage, and monitor their own development environments emulating AWS.

## Technology Stack
- **Backend:** Go (Golang) REST API + Worker
- **Frontend:** React SPA
- **AWS Emulation:** [ministackorg/ministack](https://github.com/ministackorg/ministack)
- **Queue:** PostgreSQL-backed durable job queue
- **Database:** PostgreSQL
- **Infrastructure Provisioning:** Terraform templates managed by the Go backend/worker

## Core Features & Requirements

### 1. Authentication & Dashboard
- Developer login feature.
- User dashboard to manage their own personal stack/environments.

### 2. Environment Templates
Developers can choose from predefined templates (at most **1 instance of each template per user**):
- **Golang Server Development Environment:** Consists of 1 EC2 instance + 1 PostgreSQL database.
- **Python Development Environment:** Consists of 1 EC2 instance only.

### 3. Lifecycle Management & Monitoring
- **Actions:** Create stack, delete stack.
- **Monitoring:** Track running status and deployment status in real-time.

### 4. Backend Architecture & Workflow
- **API Request Handling:** Frontend requests are received by the Go backend.
- **Persistence & Queueing:** 
  - The backend saves the request state into PostgreSQL.
  - The backend stores the deployment request and job in PostgreSQL in one transaction.
- **Worker Execution:** A background worker process claims PostgreSQL jobs and executes the corresponding Terraform templates against the MiniStack AWS emulator.
