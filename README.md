# AWS Internal Developer Platform (`aws-idp`)

An Internal Developer Platform (IDP) for self-service development environments. The React dashboard uses a Go API, PostgreSQL persistence, Terraform, and the [MiniStack AWS emulator](https://github.com/ministackorg/ministack) to provision and manage EC2-based environments locally.

## Architecture

See the [architecture overview](docs/architecture.md) for the system flow and asynchronous deployment lifecycle.

![AWS IDP dashboard](docs/Screenshot%20from%202026-08-24%2011-19-57.png)

## Features

- PostgreSQL-backed login sessions and default users.
- Two standardized development templates:
  - **Golang Server:** EC2 with Go tooling, PostgreSQL, VPC, and security group.
  - **Python Development:** EC2 with Python tooling, VPC, and security group.
- Maximum two active stacks per user and one active stack per template.
- Asynchronous Terraform provisioning with a durable PostgreSQL queue.
- Persistent deployment status, workspace IDs, resource IDs, SSH commands, and database connection details.
- Dashboard status polling, stack inspection, and resource cleanup on deletion.

The queue design, locking, retries, leases, and failure handling are documented in the [deployment queue guide](docs/deployment-queue.md).

Development history and AI-assisted development notes are available in the [AI development notes](docs/ai-development.md).

## Technology stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS, Lucide |
| Backend | Go 1.23+, HTTP REST API, background worker |
| Provisioning | Terraform |
| AWS emulation | MiniStack |
| Persistence | PostgreSQL 15 |
| MiniStack services | Redis 7 and PostgreSQL 15 |

## Run locally

### Prerequisites

Install Docker, Docker Compose, Go 1.23+, Node.js/npm, and Terraform. Install `psql` and the AWS CLI if you want to inspect PostgreSQL or MiniStack resources directly.

### Start the application

```bash
./dev.sh start
./dev.sh status
```

The control script starts MiniStack, the backend, and the frontend together. Use `./dev.sh restart` to restart them or `./dev.sh stop` to stop them. Logs are written to `.run/logs/`.

| Service | URL |
| --- | --- |
| Frontend | http://localhost:3000 |
| Backend | http://localhost:8080 |
| MiniStack | http://localhost:4566 |
| PostgreSQL | localhost:5432 |
| Redis | localhost:6379 |

## Credentials and configuration

The backend ensures these users exist at startup:

| Username | Password |
| --- | --- |
| `admin` | `admin` |
| `user1` | `password1` |

The admin account can be customized with `DEFAULT_USER_USERNAME` and `DEFAULT_USER_PASSWORD`. PostgreSQL defaults to `admin/password` on `localhost:5432`, database `mydb`; set `DATABASE_URL` to use another connection string.

For MiniStack AWS CLI commands:

```bash
source aws.env
aws ec2 describe-instances
aws rds describe-db-instances
```

Useful PostgreSQL inspection commands:

```bash
psql -U admin -d mydb -h localhost -p 5432
```

```sql
SELECT * FROM users;
SELECT * FROM deployments;
SELECT * FROM jobs;
```

## Repository guide

- [`docs/architecture.md`](docs/architecture.md) — application wire/flow diagram.
- [`docs/deployment-queue.md`](docs/deployment-queue.md) — queue behavior and failure handling.
- [`docs/ai-development.md`](docs/ai-development.md) — AI tools and development process.
- [`mission-statement.md`](mission-statement.md) — original project goals.
- [`CHAT_HISTORY.md`](CHAT_HISTORY.md) — conversation and development history.
- [`dev.sh`](dev.sh) — local service lifecycle script.

## Future work

- Add a signup flow.
- Stream Terraform logs and show each provisioning step.
- Add additional genuinely supported MiniStack services such as ECS and Lambda.
- Containerize the application and run it on MiniStack.
