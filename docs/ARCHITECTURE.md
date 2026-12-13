# Architecture and design notes

## System boundary
The current implementation is a Node.js HTTP process serving a static browser client and a JSON API. The `Cluster` class owns the in-memory model. This is intentionally a local simulation: region objects model independent sites but are not separate processes or cloud locations.

## State model
Each region has:
- `healthy`: whether it can receive traffic
- `role`: `primary` or `standby`
- `latency`: synthetic latency sample
- `load`: illustrative traffic share
- `replicas`: illustrative replica count

Cluster state includes availability, average healthy-region latency, request/error counters, incidents, and a bounded event history.

## Failover algorithm
When a region fails:
1. Mark it unhealthy and clear its illustrative load.
2. Record a critical event and open an incident.
3. If the failed region was primary, filter healthy regions.
4. Sort candidates by latency and promote the lowest-latency candidate.
5. Record the promotion event. If there is no candidate, report outage.

This is deterministic for the current sample state. It is **not consensus** and does not protect against split-brain in a real multi-node environment.

## Recovery
A restored region returns as `standby`; it does not automatically preempt the active primary. Its open incident is marked resolved.

## API behavior
The HTTP server uses Node built-ins only. Unknown regions return 404; invalid repeated state transitions return 409. Request bodies are size-limited. Static paths are normalized and served only from `public/`.

## Invariants and tests
- Initial state has three healthy regions and one primary.
- At most one region is designated primary at initialization and after normal failover.
- A primary failure promotes a healthy standby when one exists.
- Recovery rejoins as standby.
- Duplicate failure is rejected.
- Total regional failure produces an outage state.

## Production-grade next steps
A production design needs independent region processes, real health probes, fencing/leases or a consensus-backed leader-election mechanism, durable state, idempotent event ingestion, authenticated control-plane actions, audit trails, rate limits, and observability. Traffic shifting should be implemented by a real gateway or global load balancer, not by mutating a local `load` field.
