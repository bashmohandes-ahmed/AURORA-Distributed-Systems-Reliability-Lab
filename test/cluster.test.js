import test from "node:test";
import assert from "node:assert/strict";
import { Cluster } from "../src/cluster.js";

test("starts with three healthy regions and one primary",()=>{
  const c=new Cluster(), s=c.snapshot();
  assert.equal(s.status,"healthy"); assert.equal(s.availability,100);
  assert.equal(s.regions.filter(r=>r.role==="primary").length,1);
});
test("primary failure promotes the lowest-latency healthy standby",()=>{
  const c=new Cluster(); c.failRegion("us-east"); const s=c.snapshot();
  assert.equal(s.status,"degraded");
  assert.equal(s.primaryRegion,"eu-west");
  assert.equal(s.incidents.filter(i=>i.status==="open").length,1);
  assert.equal(s.regions.find(r=>r.id==="us-east").healthy,false);
});
test("restored region rejoins as standby and resolves incident",()=>{
  const c=new Cluster(); c.failRegion("us-east"); c.restoreRegion("us-east"); const s=c.snapshot();
  assert.equal(s.regions.find(r=>r.id==="us-east").healthy,true);
  assert.equal(s.regions.find(r=>r.id==="us-east").role,"standby");
  assert.equal(s.incidents[0].status,"resolved");
});
test("rejects duplicate failure and unknown region",()=>{
  const c=new Cluster(); c.failRegion("us-east");
  assert.throws(()=>c.failRegion("us-east"),/already offline/);
  assert.throws(()=>c.failRegion("moon-base"),/Unknown region/);
});
test("reset returns cluster to healthy baseline",()=>{
  const c=new Cluster(); c.failRegion("us-east"); c.reset();
  assert.equal(c.snapshot().status,"healthy");
  assert.equal(c.snapshot().primaryRegion,"us-east");
  assert.equal(c.snapshot().incidents.length,0);
});
test("all regions can fail and cluster reports outage",()=>{
  const c=new Cluster(); c.failRegion("us-east"); c.failRegion("eu-west"); c.failRegion("ap-south");
  assert.equal(c.snapshot().status,"outage");
  assert.equal(c.snapshot().availability,0);
});
