const $ = (id) => document.getElementById(id);
const toastEl=$("toast"); let toastTimer;
function toast(message){toastEl.textContent=message;toastEl.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>toastEl.classList.remove("show"),2600)}
async function api(path,method="GET"){
  const res=await fetch(path,{method,headers:{"Content-Type":"application/json"}});
  const data=await res.json();
  if(!res.ok) throw new Error(data.error||`Request failed (${res.status})`);
  return data;
}
const icons={ "us-east":"◈","eu-west":"◇","ap-south":"✳" };
function render(state){
  $("availability").innerHTML=`${state.availability.toFixed(1)}<span>%</span>`;
  $("latency").innerHTML=`${state.avgLatencyMs}<span> ms</span>`;
  $("errorRate").innerHTML=`${state.errorRate}<span>%</span>`;
  $("incidents").textContent=state.incidents.filter(i=>i.status==="open").length;
  const badge=$("clusterBadge");
  badge.textContent=state.status==="healthy"?"● ALL SYSTEMS OPERATIONAL":state.status==="degraded"?"● DEGRADED — FAILOVER ACTIVE":"● SERVICE OUTAGE";
  badge.className=`badge ${state.status==="healthy"?"green":"badge"} ${state.status!=="healthy"?"red":""}`;
  $("regionList").innerHTML=state.regions.map(r=>`<div class="region ${r.healthy?"":"offline"}"><div class="region-icon">${icons[r.id]}</div><div class="region-name"><b>${r.name}</b><small>${r.location} · ${r.replicas} replicas</small></div><div class="loadbox"><div class="loadline"><span style="width:${r.load}%;background:${r.healthy?"var(--purple)":"var(--red)"}"></span></div><small>${r.healthy?`${r.load}% traffic load`:"OFFLINE"}</small></div><span class="region-state ${!r.healthy?"off":r.role==="primary"?"primary":""}">${!r.healthy?"OFFLINE":r.role.toUpperCase()}</span></div>`).join("");
  const primary=state.regions.find(r=>r.role==="primary"&&r.healthy);
  $("primaryNode").innerHTML=primary?`${primary.name.toUpperCase()}<small>PRIMARY</small>`:"NO PRIMARY<small>OUTAGE</small>";
  $("eventList").innerHTML=state.events.map(e=>`<div class="event"><div class="event-icon" style="background:${e.kind==="critical"?"var(--redbg)":e.kind==="failover"?"var(--purplebg)":e.kind==="recovery"?"var(--greenbg)":"var(--bluebg)"}">${e.kind==="critical"?"!":e.kind==="failover"?"⇄":e.kind==="recovery"?"↻":"✦"}</div><div class="event-text"><b>${escapeHtml(e.title)}</b><small>${escapeHtml(e.detail)} · ${new Date(e.at).toLocaleTimeString()}</small></div><span class="event-kind">${e.kind.toUpperCase()}</span></div>`).join("");
  $("regionSelect").querySelectorAll("option").forEach(opt=>{const r=state.regions.find(x=>x.id===opt.value);opt.disabled=!r.healthy});
}
function escapeHtml(value){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
async function refresh(){try{render(await api("/api/state"))}catch(e){toast(e.message)}}
async function action(path,label){try{render(await api(path,"POST"));toast(label)}catch(e){toast(e.message)}}
$("refresh").addEventListener("click",refresh);
$("reset").addEventListener("click",()=>action("/api/reset","Lab reset to a healthy baseline."));
$("traffic").addEventListener("click",()=>action("/api/traffic","Synthetic traffic sample generated."));
$("failBtn").addEventListener("click",()=>{const id=$("regionSelect").value;action(`/api/regions/${id}/fail`,"Failure injected. Inspect the failover event.")});
$("restoreBtn").addEventListener("click",()=>{const id=$("regionSelect").value;action(`/api/regions/${id}/restore`,"Region restored as a standby.")});
$("runDemo").addEventListener("click",async()=>{try{let state=await api("/api/state");let primary=state.regions.find(r=>r.role==="primary"&&r.healthy);if(!primary)throw new Error("No healthy primary to fail. Reset the lab first.");render(await api(`/api/regions/${primary.id}/fail`,"POST"));toast("Demo complete: standby promoted automatically.")}catch(e){toast(e.message)}});
refresh();
