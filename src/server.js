import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { Cluster } from "./cluster.js";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const publicDir = join(__dirname, "..", "public");
const cluster = new Cluster();
const port = Number(process.env.PORT || 4173);
const mime = { ".html":"text/html; charset=utf-8", ".css":"text/css; charset=utf-8", ".js":"text/javascript; charset=utf-8", ".json":"application/json; charset=utf-8", ".svg":"image/svg+xml" };

function send(res,status,body,type="application/json; charset=utf-8") {
  res.writeHead(status,{"Content-Type":type,"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});
  res.end(type.startsWith("application/json") ? JSON.stringify(body) : body);
}
async function body(req) {
  let raw="";
  for await (const chunk of req) { raw+=chunk; if(raw.length>4096) throw Object.assign(new Error("Request body too large"),{status:413}); }
  return raw ? JSON.parse(raw) : {};
}
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,"http://localhost");
  try {
    if(req.method==="GET" && url.pathname==="/api/health") return send(res,200,{ok:true,service:"aurora-control-plane",version:"1.0.0"});
    if(req.method==="GET" && url.pathname==="/api/state") return send(res,200,cluster.snapshot());
    if(req.method==="POST" && url.pathname==="/api/traffic") return send(res,200,cluster.simulateTraffic());
    if(req.method==="POST" && url.pathname==="/api/reset") return send(res,200,cluster.reset());
    const fail=url.pathname.match(/^\/api\/regions\/([a-z-]+)\/fail$/);
    if(req.method==="POST" && fail) return send(res,200,cluster.failRegion(fail[1]));
    const restore=url.pathname.match(/^\/api\/regions\/([a-z-]+)\/restore$/);
    if(req.method==="POST" && restore) return send(res,200,cluster.restoreRegion(restore[1]));
    if(req.method==="GET") {
      const requested=url.pathname==="/" ? "index.html" : decodeURIComponent(url.pathname.slice(1));
      const safe=normalize(requested).replace(/^(\.\.(\/|\\|$))+/, "");
      const path=join(publicDir,safe);
      if(!path.startsWith(publicDir)) return send(res,403,{error:"Forbidden"});
      try { const data=await readFile(path); return send(res,200,data,mime[extname(path)]||"application/octet-stream"); }
      catch { return send(res,404,{error:"Not found"}); }
    }
    return send(res,404,{error:"Route not found"});
  } catch(err) {
    return send(res,err.status||400,{error:err.message||"Bad request"});
  }
});
server.listen(port,"0.0.0.0",()=>console.log(`AURORA listening on http://localhost:${port}`));
