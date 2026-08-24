# Asynchronous Deployment Queue

## Flow

Deployment requests are accepted quickly and provisioned asynchronously:

1. The API authenticates the user and validates the quota.
2. A `deployments` row is inserted with `status = 'pending'`.
3. A matching `jobs` row is inserted with `status = 'pending'`.
4. Both rows commit in one PostgreSQL transaction.
5. A backend worker claims jobs using `SELECT ... FOR UPDATE SKIP LOCKED`.
6. The worker marks the deployment `provisioning`, runs Terraform, and stores the resource IDs.
7. Success changes the deployment to `running`; an unrecoverable error changes it to `failed`.
8. The frontend polls `GET /stacks` and displays the current deployment status.

## Tables

`deployments` is the user-facing source of truth. It stores ownership, requested configuration, lifecycle status, Terraform workspace, and resulting resource details.

`jobs` is the durable work queue. It stores the deployment ID, serialized request payload, retry count, lease information, and the last error. Jobs are retained after completion for operational history.

## Concurrency and failure handling

- **Duplicate requests:** A PostgreSQL advisory transaction lock serializes quota checks per user. The maximum of two active deployments and one active deployment per template is enforced before enqueueing.
- **Multiple workers:** `FOR UPDATE SKIP LOCKED` ensures each worker claims a different job.
- **Worker crash:** Claims have a lease. A later worker can reclaim a job whose lease expired.
- **Retries:** Failed jobs are retried with bounded backoff. After three attempts, the job and deployment become `failed`.
- **Terraform timeout:** Each provisioning attempt has a two-minute context timeout. The deployment is marked failed and the job is retried only if the worker can safely retry it.
- **Duplicate infrastructure:** The deployment ID and workspace ID are generated before enqueueing. A job is not re-run when its deployment is already `running`; retrying uses the same workspace so Terraform state remains authoritative.
- **Deletion during provisioning:** A pending deployment and its job are removed together through the deployment foreign-key cascade. Running deployments execute Terraform destroy before their database row is removed.
- **Database failure:** The API returns an error unless the deployment and job transaction commits. A request is never reported as pending without a durable job.
- **Status visibility:** The frontend does not infer success from the HTTP response. It refreshes from PostgreSQL-backed API state until the deployment reaches `running` or `failed`.

PostgreSQL is sufficient for this workload and avoids the dual-write consistency problem of writing deployment state to PostgreSQL and queue state to Redis separately.
