# Architecture Overview

```mermaid
flowchart LR
    U[Developer] -->|HTTP| FE[React frontend<br/>Vite :3000]
    FE -->|REST API| API[Go backend :8080]
    API --> AUTH[PostgreSQL<br/>users and sessions]
    API --> DEP[PostgreSQL<br/>deployments and resources]
    API --> JOBS[PostgreSQL job queue]
    JOBS --> W[Background deployment worker]
    W --> TF[Terraform]
    TF --> MS[MiniStack gateway :4566]
    MS --> EC2[EC2 emulator]
    MS --> RDS[RDS/PostgreSQL emulator]
    API -->|status polling| FE
```

## Request flow

1. The frontend authenticates through the Go backend.
2. The backend validates the user's deployment quota and, in one PostgreSQL transaction, creates a `deployments` row and a matching `jobs` row.
3. The API immediately returns the pending deployment. The frontend keeps the dashboard usable and polls for status changes.
4. The background worker claims jobs with PostgreSQL row locks, runs the Terraform EC2 template, and persists resource IDs and connection details.
5. MiniStack emulates the AWS EC2 and RDS resources. Successful jobs become `running`; exhausted retries become `failed`.
6. Deletion destroys the Terraform workspace before removing the persisted deployment and its resources.

PostgreSQL is the source of truth for both deployment state and the durable work queue. Redis is run by the MiniStack Compose environment for MiniStack services; it is not used for deployment job state.
