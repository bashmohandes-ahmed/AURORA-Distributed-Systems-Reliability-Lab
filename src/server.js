import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Cluster } from "./cluster.js";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const publicDir = join(__dirname, "..", "public");
const mime = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml" };

const securityHeaders = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy":
    "default-src 'self'; style-src 'self' https://fonts.googleapis.com; " +
    "font-src https://fonts.gstatic.com; img-src 'self' data:; " +
    "script-src 'self'; connect-src 'self'; frame-ancestors 'none'"
};

function send(res, status, body, type = "application/json; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store", ...securityHeaders });
  res.end(type.startsWith("application/json") ? JSON.stringify(body) : body);
}

// Drain and size-cap a request body. POST routes take no payload, but an
// unread body can poison keep-alive connections, so always consume it.
async function drainBody(req) {
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 4096) throw Object.assign(new Error("Request body too large"), { status: 413 });
  }
}

export function createServer(cluster = new Cluster()) {
  return http.createServer(async (req, res) => {
    let url;
    try {
      url = new URL(req.url, "http://localhost");
    } catch {
      return send(res, 400, { error: "Malformed URL" });
    }
    try {
      if (req.method === "POST") await drainBody(req);

      if (url.pathname === "/api/health") {
        if (req.method !== "GET") return send(res, 405, { error: "Method not allowed" });
        return send(res, 200, { ok: true, service: "aurora-control-plane", version: "1.0.0" });
      }
      if (url.pathname === "/api/state") {
        if (req.method !== "GET") return send(res, 405, { error: "Method not allowed" });
        return send(res, 200, cluster.snapshot());
      }
      const postRoutes = {
        "/api/traffic": () => cluster.simulateTraffic(),
        "/api/reset": () => cluster.reset()
      };
      if (url.pathname in postRoutes) {
        if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
        return send(res, 200, postRoutes[url.pathname]());
      }
      const fail = url.pathname.match(/^\/api\/regions\/([a-z-]+)\/fail$/);
      const restore = url.pathname.match(/^\/api\/regions\/([a-z-]+)\/restore$/);
      if (fail || restore) {
        if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
        return send(res, 200, fail ? cluster.failRegion(fail[1]) : cluster.restoreRegion(restore[1]));
      }
      if (url.pathname.startsWith("/api/")) return send(res, 404, { error: "Route not found" });

      if (req.method !== "GET" && req.method !== "HEAD") {
        return send(res, 405, { error: "Method not allowed" });
      }
      let requested;
      try {
        requested = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname.slice(1));
      } catch {
        return send(res, 400, { error: "Malformed path" });
      }
      const path = join(publicDir, normalize(requested));
      // Reject anything that resolves outside public/ (a plain startsWith
      // check would also accept a sibling like public-evil/).
      const rel = relative(publicDir, path);
      if (rel.startsWith(".." + sep) || rel === "..") return send(res, 403, { error: "Forbidden" });
      try {
        const data = await readFile(path);
        if (req.method === "HEAD") {
          res.writeHead(200, { "Content-Type": mime[extname(path)] || "application/octet-stream", "Cache-Control": "no-store", ...securityHeaders });
          return res.end();
        }
        return send(res, 200, data, mime[extname(path)] || "application/octet-stream");
      } catch {
        return send(res, 404, { error: "Not found" });
      }
    } catch (err) {
      return send(res, err.status || 400, { error: err.message || "Bad request" });
    }
  });
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const port = Number(process.env.PORT || 4173);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error(`Invalid PORT: ${process.env.PORT}`);
    process.exit(1);
  }
  createServer().listen(port, "0.0.0.0", () => console.log(`AURORA listening on http://localhost:${port}`));
}
