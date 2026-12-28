import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "../src/server.js";

async function withServer(fn) {
  const server = createServer();
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try { await fn(base); } finally { server.close(); }
}

test("health endpoint reports ok with security headers", async () => {
  await withServer(async base => {
    const res = await fetch(`${base}/api/health`);
    assert.equal(res.status, 200);
    assert.equal((await res.json()).ok, true);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.match(res.headers.get("content-security-policy"), /default-src 'self'/);
  });
});

test("known routes reject the wrong method with 405", async () => {
  await withServer(async base => {
    assert.equal((await fetch(`${base}/api/state`, { method: "DELETE" })).status, 405);
    assert.equal((await fetch(`${base}/api/reset`)).status, 405);
    assert.equal((await fetch(`${base}/api/regions/us-east/fail`)).status, 405);
  });
});

test("unknown API route and unknown region are 404", async () => {
  await withServer(async base => {
    assert.equal((await fetch(`${base}/api/nope`)).status, 404);
    const res = await fetch(`${base}/api/regions/moon-base/fail`, { method: "POST" });
    assert.equal(res.status, 404);
  });
});

test("failover flow works over HTTP", async () => {
  await withServer(async base => {
    const res = await fetch(`${base}/api/regions/us-east/fail`, { method: "POST" });
    assert.equal(res.status, 200);
    const state = await res.json();
    assert.equal(state.status, "degraded");
    assert.equal(state.primaryRegion, "eu-west");
    const again = await fetch(`${base}/api/regions/us-east/fail`, { method: "POST" });
    assert.equal(again.status, 409);
  });
});

test("static files are served and traversal is refused", async () => {
  await withServer(async base => {
    const home = await fetch(`${base}/`);
    assert.equal(home.status, 200);
    assert.match(await home.text(), /AURORA/);
    const escape = await fetch(`${base}/..%2fsrc%2fserver.js`);
    assert.ok([403, 404].includes(escape.status));
    assert.equal((await fetch(`${base}/missing.css`)).status, 404);
  });
});
