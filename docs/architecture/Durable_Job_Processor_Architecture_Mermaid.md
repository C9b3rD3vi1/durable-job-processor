# Durable Job Processor — Mermaid architecture source

This is the authoritative architecture diagram source. The DOCX, SVG and PNG
files in this directory are design-only presentation copies from an earlier
revision and may lag the code; do not use them as the current contract.

```mermaid
flowchart TB
  C[Client / Scheduler] -->|HTTPS| EDGE[DNS + TLS + Reverse Proxy]
  EDGE --> API[Go API Service]
  API -->|transactional create / query| DB[(PostgreSQL)]
  ADMIN[Admin / Operator] -->|health, metrics, controlled replay| API

  subgraph CORE[Durable Processing Core]
    API --> LIFE[Job Lifecycle API]
    LIFE -->|atomic state changes| DB
    CLAIM[Claim / Lease Coordinator] -->|FOR UPDATE SKIP LOCKED| DB
    CLAIM --> WORKERS[Bounded Go Worker Pool]
    WORKERS -->|heartbeat / complete / fail| DB
    REC[Recovery + Retry Loop] -->|expired lease recovery| DB
    REC -->|requeue or dead-letter| DB
    WORKERS --> HANDLERS[Typed Job Handlers]
    HANDLERS --> EXT[External APIs / Email / Webhooks]
  end

  WORKERS --> OBS[Prometheus + Structured Logs]
  API --> OBS
  REC --> OBS
  OBS --> GRAF[Grafana + Alerts]

  subgraph DELIVERY[Build and Delivery]
    SRC[Git Repository] --> CI[GitHub Actions]
    CI --> REG[Container Image Registry]
    TF[Terraform] --> INFRA[Network + Compute + IAM + Secrets]
    REG --> RUN[Docker Compose / AWS EC2 / kind or minikube]
    INFRA --> RUN
  end
  RUN --> API
  RUN --> WORKERS
  RUN --> DB
```

> Build delivery (`Git Repository → GitHub Actions → registry → Docker Compose`)
> and the local Compose runtime are represented in this repository. The
> Terraform, AWS EC2 and kind/minikube branches are design targets only; no
> corresponding manifests are present. See the
> [delivery roadmap](../ROADMAP.md) for current scope.
