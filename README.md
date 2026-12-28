# AURORA — Distributed Systems Reliability Lab

A hands-on, locally runnable reliability lab. Inject a regional failure, observe health-based failover, restore the failed region, and inspect the control-plane event stream.

> **Scope honesty:** This is a single-process educational simulation of distributed-systems control-plane behavior. It does not create real cloud regions, replicate production data, route real user traffic, or provide production-grade consensus/failure detection. The API and state transitions are real; the regional infrastructure is simulated.

## Run locally

Requirements: Node.js 20+

```bash
npm test        # 15 tests: cluster unit tests + HTTP integration tests
npm run check   # syntax-check server, cluster and browser code
npm start
```

Open http://localhost:4173.

No third-party npm dependencies are required.

## Run with Docker

```bash
docker build -t aurora-reliability-lab .
docker run --rm -p 4173:4173 aurora-reliability-lab
```

## Experiments
1. Click **Run failover demo** to fail the current primary.
2. The control plane selects the lowest-latency healthy standby and promotes it.
3. Inspect the incident and event stream.
4. Select the failed region and restore it; it rejoins as standby.
5. Generate synthetic traffic or reset the lab.

## API

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Process health |
| GET | `/api/state` | Cluster state and events |
| POST | `/api/regions/:id/fail` | Inject a regional failure |
| POST | `/api/regions/:id/restore` | Restore a region |
| POST | `/api/traffic` | Generate synthetic traffic sample |
| POST | `/api/reset` | Reset experiment state |

Errors are JSON (`{"error": "..."}`) with meaningful statuses: `404`
unknown region/route, `405` wrong method on a known route, `409`
invalid state transition (e.g. failing an already-offline region, or
generating traffic during a full outage), `413` oversized body.

## Engineering concepts
- Health-state transitions and failure injection
- Primary/standby roles and deterministic failover selection
- Incident lifecycle and recovery
- Operational metrics and event history
- API error semantics and automated tests
- Containerization (Dockerfile)

## Architecture
See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for design choices, invariants, limitations, and a production evolution plan.

## Portfolio presentation
A useful demo walkthrough:
- Explain the state model and invariant: at most one healthy primary.
- Trigger primary failure and explain deterministic candidate selection.
- Restore the region and show why it rejoins as standby.
- Run the test suite and discuss failure-path coverage.
- Clearly distinguish simulation from production distributed infrastructure.

## Roadmap
- Persist events and incidents with PostgreSQL.
- Add idempotency keys and durable event processing.
- Add real health probes and configurable thresholds.
- Add OpenTelemetry metrics/traces and SLO burn-rate alerts.
- Add authentication, authorization, audit logs, and multi-tenant isolation.
- Add Kubernetes deployment and integration tests.
