export class Cluster {
  constructor() {
    this.regions = [
      { id: "us-east", name: "US East", location: "Virginia", healthy: true, role: "primary", latency: 42, capacity: 100, load: 61, requests: 12840, replicas: 3 },
      { id: "eu-west", name: "EU West", location: "Ireland", healthy: true, role: "standby", latency: 68, capacity: 100, load: 38, requests: 8240, replicas: 3 },
      { id: "ap-south", name: "Asia South", location: "Mumbai", healthy: true, role: "standby", latency: 91, capacity: 100, load: 27, requests: 5190, replicas: 2 }
    ];
    this.events = [];
    this.incidents = [];
    this.startedAt = Date.now();
    this.totalRequests = 26270;
    this.totalErrors = 19;
    this.nextIncident = 1;
    this.record("system", "Cluster initialized", "All regions are healthy. Traffic is routed to the primary region.");
  }
  record(kind, title, detail) {
    this.events.unshift({ id: `${Date.now()}-${Math.random().toString(16).slice(2,7)}`, at: new Date().toISOString(), kind, title, detail });
    this.events = this.events.slice(0, 40);
  }
  snapshot() {
    const healthy = this.regions.filter(r => r.healthy);
    const primary = this.regions.find(r => r.role === "primary");
    const avgLatency = healthy.length ? Math.round(healthy.reduce((n,r)=>n+r.latency,0)/healthy.length) : 0;
    return {
      status: healthy.length === this.regions.length ? "healthy" : healthy.length ? "degraded" : "outage",
      regions: this.regions.map(r => ({...r})),
      primaryRegion: primary?.id ?? null,
      availability: Number((healthy.length / this.regions.length * 100).toFixed(1)),
      avgLatencyMs: avgLatency,
      totalRequests: this.totalRequests,
      totalErrors: this.totalErrors,
      errorRate: Number((this.totalErrors / Math.max(1,this.totalRequests) * 100).toFixed(3)),
      uptimeSeconds: Math.floor((Date.now()-this.startedAt)/1000),
      // Copies, not references: callers must not be able to mutate
      // cluster internals through a snapshot.
      events: this.events.map(e => ({...e})),
      incidents: this.incidents.map(i => ({...i}))
    };
  }
  failRegion(id) {
    const region=this.regions.find(r=>r.id===id);
    if(!region) throw Object.assign(new Error("Unknown region"),{status:404});
    if(!region.healthy) throw Object.assign(new Error("Region is already offline"),{status:409});
    region.healthy=false; region.load=0;
    this.record("critical", `${region.name} became unavailable`, "Health checks failed. Traffic redistribution started.");
    const incident={id:`INC-${String(this.nextIncident++).padStart(3,"0")}`,region:id,status:"open",openedAt:new Date().toISOString(),summary:`Regional outage in ${region.name}`};
    this.incidents.unshift(incident);
    this.incidents = this.incidents.slice(0, 40);
    if(region.role==="primary") {
      region.role="standby";
      const candidate=this.regions.filter(r=>r.healthy).sort((a,b)=>a.latency-b.latency)[0];
      if(candidate) {
        candidate.role="primary";
        candidate.load=Math.min(90,candidate.load+24);
        this.record("failover", `Automatic failover → ${candidate.name}`, "Health-based promotion completed. Traffic shifted to the lowest-latency healthy region.");
      } else this.record("critical","No healthy region available","The cluster has no eligible failover target.");
    }
    return this.snapshot();
  }
  restoreRegion(id) {
    const region=this.regions.find(r=>r.id===id);
    if(!region) throw Object.assign(new Error("Unknown region"),{status:404});
    if(region.healthy) throw Object.assign(new Error("Region is already healthy"),{status:409});
    region.healthy=true; region.role="standby"; region.load=18;
    const incident=this.incidents.find(i=>i.region===id && i.status==="open");
    if(incident){incident.status="resolved";incident.resolvedAt=new Date().toISOString();}
    this.record("recovery", `${region.name} restored`, "Region passed health checks and rejoined as a standby replica.");
    return this.snapshot();
  }
  simulateTraffic() {
    if (!this.regions.some(r => r.healthy)) {
      throw Object.assign(new Error("No healthy region can serve traffic"), {status: 409});
    }
    this.totalRequests += 180 + Math.floor(Math.random()*320);
    this.totalErrors += Math.floor(Math.random()*3);
    for(const r of this.regions) if(r.healthy) {
      r.requests += Math.floor(50+Math.random()*180);
      r.latency = Math.max(20,Math.min(180,r.latency+Math.floor(Math.random()*13)-6));
    }
    this.record("traffic","Traffic sample ingested","Synthetic request counters and latency samples updated.");
    return this.snapshot();
  }
  reset() {
    const fresh=new Cluster();
    this.regions=fresh.regions; this.events=fresh.events; this.incidents=[];
    this.startedAt=Date.now(); this.totalRequests=26270; this.totalErrors=19; this.nextIncident=1;
    this.record("system","Lab reset","All regions restored to the initial healthy state.");
    return this.snapshot();
  }
}
