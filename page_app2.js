
// ---------- map ----------
const GEO=DATA.geo;
const KM=11.6,proj=(lat,lng)=>[8+(lng+74.265)*84.4*KM,6+(40.918-lat)*111*KM];
const MAPW=600,MAPH=560,ZMAX=24;
let view={x:0,y:0,w:MAPW,h:MAPH};
const mapEl=()=>$("#map");
let mapSet=new Set();
function mapPins(){const top=all().filter(d=>d.lat&&d.stage<1).map(d=>({d,p:scores(d).prio})).sort((a,b)=>b.p-a.p).slice(0,1500).map(x=>x.d);
  return all().filter(d=>d.lat&&d.stage>=1).concat(top)}
function drawMap(){
  let s=`<rect class="water" x="0" y="0" width="${MAPW}" height="${MAPH}"/>`;
  s+=`<defs><filter id="glow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;
  Object.entries(GEO).forEach(([cd,rings])=>{const dd=rings.map(r=>"M"+r.map(p=>proj(p[0],p[1]).map(n=>n.toFixed(1)).join(",")).join("L")+"Z").join("");s+=`<path class="land cty-shape" data-cty="${cd}" d="${dd}"><title>${esc(cdName(+cd))}</title></path>`});
  [["MANHATTAN",40.79,-73.965],["BRONX",40.85,-73.87],["BROOKLYN",40.65,-73.95],["QUEENS",40.71,-73.80],["STATEN ISLAND",40.58,-74.15]].forEach(([n,la,ln])=>{const [x,y]=proj(la,ln);s+=`<text class="city" x="${x.toFixed(0)}" y="${y.toFixed(0)}" text-anchor="middle">${n}</text>`});
  const pins=mapPins();mapSet=new Set(pins.map(d=>d.id));
  pins.sort((a,b)=>(b.debt||1)-(a.debt||1));
  pins.forEach(d=>{const [x,y]=proj(d.lat,d.lng);const r=Math.max(1.6,Math.min(7,Math.sqrt(d.debt||1)*1.1));
    s+=`<circle class="mk${d.custom?" own":""}" data-id="${d.id}" data-r="${r.toFixed(2)}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${STAGES[d.stage].c}" tabindex="-1"><title>${esc(d.name)} · ${STAGES[d.stage].n}</title></circle>`});
  $("#map").innerHTML=s;applyView();
  $("#map").onclick=e=>{const m=e.target.closest(".mk");if(m)select(m.dataset.id)};
}
function clampView(){view.w=Math.min(MAPW,Math.max(MAPW/ZMAX,view.w));view.h=view.w*MAPH/MAPW;view.x=Math.min(MAPW-view.w,Math.max(0,view.x));view.y=Math.min(MAPH-view.h,Math.max(0,view.y))}
function pinXYof(d){return d&&d.lat?proj(d.lat,d.lng):null}
function drawSel(){
  const m=$("#map");if(!m)return;m.querySelectorAll(".selmark").forEach(n=>n.remove());
  const d=state.sel&&BYID[state.sel];const p=pinXYof(d);if(!p)return;const [px,py]=p;
  const r=m.getBoundingClientRect();const u=r.width?view.w/r.width:1;const f=v=>(v*u).toFixed(2);const nm=d.name.length>34?d.name.slice(0,33)+"…":d.name;
  const ns="http://www.w3.org/2000/svg";const g=document.createElementNS(ns,"g");g.setAttribute("class","selmark");g.setAttribute("pointer-events","none");const tw=nm.length*7.4+16;
  g.innerHTML=`<circle class="selpulse" cx="${px}" cy="${py}" r="${f(12)}"><animate attributeName="r" values="${f(12)};${f(34)}" dur="1.8s" repeatCount="indefinite"/><animate attributeName="stroke-opacity" values=".9;0" dur="1.8s" repeatCount="indefinite"/></circle>
    <circle class="selring" cx="${px}" cy="${py}" r="${f(11)}"/><circle class="seldot" cx="${px}" cy="${py}" r="${f(3.5)}"/>
    <line class="selleader" x1="${px}" y1="${py}" x2="${(px+ +f(26)).toFixed(2)}" y2="${(py- +f(26)).toFixed(2)}"/>
    <rect class="selbox" x="${(px+ +f(26)).toFixed(2)}" y="${(py- +f(38)).toFixed(2)}" width="${f(tw)}" height="${f(22)}"/>
    <text class="sellab" x="${(px+ +f(34)).toFixed(2)}" y="${(py- +f(23)).toFixed(2)}" style="font-size:${f(12)}px">${esc(nm)}</text>`;
  m.appendChild(g);
}
function applyView(){
  clampView();const m=mapEl();const z=MAPW/view.w;
  m.setAttribute("viewBox",`${view.x.toFixed(2)} ${view.y.toFixed(2)} ${view.w.toFixed(2)} ${view.h.toFixed(2)}`);m.style.setProperty("--z",z.toFixed(3));
  const k=Math.pow(z,0.3);m.querySelectorAll(".mk").forEach(c=>c.setAttribute("r",(+c.dataset.r*k/z).toFixed(3)));
  drawSel();m.classList.toggle("zoomed",z>1.01);m.classList.toggle("near",z>=2.5);
  $("#z-lvl").textContent=(z<1.01?"1x · scroll or pinch to zoom · drag to move":(z<10?z.toFixed(1):Math.round(z))+"x");
  $("#z-in").disabled=z>=ZMAX-0.01;$("#z-out").disabled=$("#z-reset").disabled=z<=1.01;
}
let animRaf=0;
function animView(to,ms=260){cancelAnimationFrame(animRaf);const from={...view},t0=performance.now();
  if(window.matchMedia("(prefers-reduced-motion: reduce)").matches){view={...to};applyView();return}
  const step=()=>{const t=Math.min(1,(performance.now()-t0)/ms),e=1-Math.pow(1-t,3);["x","y","w","h"].forEach(k=>view[k]=from[k]+(to[k]-from[k])*e);applyView();if(t<1)animRaf=requestAnimationFrame(step)};step()}
function zoomTo(f,cx,cy){const nw=Math.min(MAPW,Math.max(MAPW/ZMAX,view.w/f));const s=nw/view.w;let to={x:cx-(cx-view.x)*s,y:cy-(cy-view.y)*s,w:nw,h:nw*MAPH/MAPW};to.x=Math.min(MAPW-to.w,Math.max(0,to.x));to.y=Math.min(MAPH-to.h,Math.max(0,to.y));animView(to)}
function zoomAt(f,cx,cy){const nw=Math.min(MAPW,Math.max(MAPW/ZMAX,view.w/f));const s=nw/view.w;view.x=cx-(cx-view.x)*s;view.y=cy-(cy-view.y)*s;view.w=nw;applyView()}
function toMap(cx,cy){const r=mapEl().getBoundingClientRect();return [view.x+(cx-r.left)/r.width*view.w,view.y+(cy-r.top)/r.height*view.h]}
function centerOn(x,y,minZ){const z=MAPW/view.w;if(minZ&&z<minZ){view.w=MAPW/minZ;view.h=view.w*MAPH/MAPW}view.x=x-view.w/2;view.y=y-view.h/2;applyView()}
(function initZoom(){
  const m=mapEl();
  $("#z-in").onclick=()=>zoomTo(2,view.x+view.w/2,view.y+view.h/2);
  $("#z-out").onclick=()=>zoomTo(1/2,view.x+view.w/2,view.y+view.h/2);
  $("#z-reset").onclick=()=>animView({x:0,y:0,w:MAPW,h:MAPH});
  $("#z-sel").onclick=()=>{const p=pinXYof(BYID[state.sel]);if(!p)return;const w=MAPW/10;animView({x:p[0]-w/2,y:p[1]-w*MAPH/MAPW/2,w,h:w*MAPH/MAPW})};
  m.addEventListener("wheel",e=>{e.preventDefault();const [x,y]=toMap(e.clientX,e.clientY);const k=e.ctrlKey?0.012:(e.deltaMode===1?0.09:0.004);zoomAt(Math.exp(-Math.max(-120,Math.min(120,e.deltaY))*k),x,y)},{passive:false});
  m.addEventListener("dblclick",e=>{if(e.target.classList.contains("mk"))return;const [x,y]=toMap(e.clientX,e.clientY);zoomTo(e.shiftKey?1/2:2,x,y)});
  const pts=new Map();let last=null,moved=0,pinch=null;
  m.addEventListener("pointerdown",e=>{if(e.pointerType==="mouse"&&e.button!==0)return;pts.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pts.size===1){last={x:e.clientX,y:e.clientY};moved=0}if(pts.size===2){const [a,b]=[...pts.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y)}}});
  m.addEventListener("pointermove",e=>{if(!pts.has(e.pointerId))return;pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pts.size===2&&pinch){const [a,b]=[...pts.values()];const d=Math.hypot(a.x-b.x,a.y-b.y);if(d>0){const [cx,cy]=toMap((a.x+b.x)/2,(a.y+b.y)/2);zoomAt(d/pinch.d,cx,cy);pinch.d=d}moved=99;return}
    if(pts.size===1&&last){const dx=e.clientX-last.x,dy=e.clientY-last.y;moved+=Math.abs(dx)+Math.abs(dy);
      if(MAPW/view.w>1.01&&moved>3){if(!m.classList.contains("dragging")){m.classList.add("dragging");try{m.setPointerCapture(e.pointerId)}catch(_){}}const r=m.getBoundingClientRect();view.x-=dx/r.width*view.w;view.y-=dy/r.height*view.h;applyView()}
      last={x:e.clientX,y:e.clientY}}});
  const end=e=>{pts.delete(e.pointerId);if(pts.size<2)pinch=null;if(!pts.size){last=null;m.classList.remove("dragging")}};
  m.addEventListener("pointerup",end);m.addEventListener("pointercancel",end);
  m.addEventListener("click",e=>{if(moved>6){e.stopPropagation();e.preventDefault()}},true);
})();
$("#legend").innerHTML=Object.entries(STAGES).map(([k,v])=>`<span><i class="dot" style="background:${v.c}"></i>${k} · ${v.n}</span>`).join("");

// ---------- list ----------
const SIGF={hard:d=>d.hard>0,lien:d=>!!d.lien,aep:d=>!!d.aep,vac:d=>!!d.vac,lit:d=>!!d.lit,viol:d=>d.gs.some(g=>g.k==="Heavy violations"),note:d=>d.gs.some(g=>g.src==="note"),fail:d=>d.gs.some(g=>g.src==="fail"),spec:d=>!!d.spec};
const CATF={rs75:d=>d.rsShare>=.75,rs50:d=>d.rsShare>=.5,rsany:d=>d.rsu>0,fm:d=>!d.rsu&&!d.tape};
function otypeMatch(d){const t=d.otype||"unk";if(!state.otype)return true;if(state.otype==="noinst")return t!=="inst";return t===state.otype}
function srcMatch(d){if(!state.src)return true;if(state.src==="agency")return d.li&&d.li.kind==="agency";return srcOf(d)===state.src}
function signMatch(d){if(!state.signFrom&&!state.signTo)return true;const s=loanSigned(d);if(!s)return false;const y=+s.slice(0,4);return (!state.signFrom||y>=+state.signFrom)&&(!state.signTo||y<=+state.signTo)}
function dueMatch(d){if(!state.due)return true;const ld=loanDue(d);if(!ld)return false;if(ld.est&&!state.dueEst)return false;
  if(state.due==="custom"){const f=state.dueFrom?state.dueFrom+"-01":"0000",t=state.dueTo?state.dueTo+"-31":"9999";return ld.date>=f&&ld.date<=t}
  const m=monthsTo(ld.date);if(state.due==="past")return m<0;const n=+state.due;return m>=0&&m<=n}
function monOf(d){const l=loanDue(d);if(!l||l.date>WEND)return "";if(new Date(l.date+"T12:00:00")<TODAY)return "P";return l.date.slice(0,7)}
function visible(){
  const q=state.q.toLowerCase();
  return all().filter(d=>state.stages.has(d.stage)&&(!qtrFilter||monOf(d)===qtrFilter)&&(!state.cat||(CATF[state.cat]||(()=>true))(d))&&(!state.metro||d.county===state.metro)&&(!state.cd||String(d.cd)===state.cd)&&
    (!state.sigf||(SIGF[state.sigf]||(()=>true))(d))&&(!state.pipe||(T(d.id).status||"Not started")===state.pipe)&&srcMatch(d)&&dueMatch(d)&&signMatch(d)&&otypeMatch(d)&&
    ((state.sfMin==null&&state.sfMax==null)||(d.units&&(state.sfMin==null||d.units>=state.sfMin)&&(state.sfMax==null||d.units<=state.sfMax)))&&
    (!q||[d.name,d.addr,d.lender,d.borrower,d.owner,d.bbl,d.cd?cdName(d.cd):"",d.holder||""].join(" ").toLowerCase().includes(q)));
}
function rsCell(d){if(d.tape&&!d.bbl)return '<span class="sub">n/a</span>';if(!d.rsu)return '<span class="sub">Free market</span>';return `<span class="num">${d.rsu}</span> <span class="sub">stab.</span><span class="rsbar"><i style="width:${Math.round(d.rsShare*100)}%"></i></span>`}
function dueCell(d){
  const ld=loanDue(d);
  if(!ld){if(d.estOld)return `<span class="sub" style="white-space:normal">Recorded ${fmon(d.fdate)}; term long past, likely extended</span>`;return `<span class="sub">${d.hasMort?"n/a":"No open mortgage found"}</span>`}
  const m=monthsTo(ld.date),sg=loanSigned(d);
  return `<span class="num">${ld.est?"~"+fmon(ld.date):fdate(ld.date)}</span><div class="sub">${m<0?"past due "+Math.max(1,Math.round(-m))+" mo":"in "+Math.max(1,Math.round(m))+" mo"}</div>${sg?`<div class="sub">signed ${fmon(sg)}</div>`:""}${ld.est?tg("e"):tg("rep")}`;
}
function eventCell(d,a){const e=d.evt;
  if(d.tape&&!d.bbl)return `<span style="white-space:normal">${esc(d.status)}</span>`;
  return e?`<span style="white-space:normal">${esc(e.k)}</span><div class="num">${fdate(e.date)}</div><div class="sub">${a>=0?a+" days ago":"upcoming"}</div>`:'<span class="sub">No filings found</span>'}
function flagsHTML(d){const f=[];if(d.lien)f.push(["Lien list",1]);else if(d.gs.some(g=>g.k==="Tax arrears"))f.push(["Tax arrears",1]);if(d.aep)f.push(["AEP",1]);if(d.vac)f.push(["Vacate",1]);if(d.lit)f.push(["Litigation",d.lit[1]&3]);if(d.gs.some(g=>g.k==="Heavy violations"))f.push(["Violations",1]);if(d.gs.some(g=>g.src==="note"))f.push(["Note sold",1]);if(d.spec)f.push(["Spec watch",0]);if(d.li&&d.li.kind==="agency")f.push([AGENCYN[d.agency]||"Agency",0]);if(d.tape)f.push(["CMBS",d.stage>=1]);if(weakMatch(d))f.push(["Check loan match",0]);
  return f.length?`<div class="nyc-flags">${f.map(([t,h])=>`<span class="${h?"h":""}">${t}</span>`).join("")}</div>`:""}
function render(){
  const v=visible().map(d=>({d,s:scores(d)}));const k=state.sort;
  const val=x=>{if(k==="prio")return x.s.prio;if(k==="debt")return x.d.debt||0;if(k==="sf")return x.d.units||0;if(k==="stage")return x.d.stage;if(k==="sell")return x.s.L;if(k==="due"){const l=loanDue(x.d);return l?l.date:(state.dir<0?"0000":"9999")}return x.d.date};
  v.sort((a,b)=>{const x=val(a),y=val(b);if(x<y)return -state.dir;if(x>y)return state.dir;return b.s.prio-a.s.prio});
  document.querySelectorAll("th button[data-sort]").forEach(b=>b.dataset.sort===k?b.setAttribute("aria-sort",state.dir<0?"descending":"ascending"):b.removeAttribute("aria-sort"));
  const sig=JSON.stringify([state.otype,state.q,state.cat,state.metro,state.cd,state.sigf,state.pipe,state.src,state.due,state.dueEst,state.dueFrom,state.dueTo,state.sfMin,state.sfMax,[...state.stages],qtrFilter,state.sort,state.dir,state.signFrom,state.signTo]);
  if(sig!==state.sig){state.sig=sig;state.limit=50}
  const shown=v.slice(0,state.limit);
  $("#rows").innerHTML=shown.map(({d,s})=>{const t=T(d.id);const a=daysAgo(d.date);const isNew=d.evt&&a<=30&&a>=0;const op=state.open.has(d.id);return `<tr data-id="${d.id}" tabindex="0" class="${d.id===state.sel?"sel":""}${op?" open":""}">
    <td><button class="xbtn" type="button" data-x="${d.id}" aria-expanded="${op}" aria-label="Show details for ${esc(d.name)}">&#9656;</button></td>
    <td><div class="prio"><b class="num">${s.prio}</b><span class="bar"><i style="width:${s.prio}%"></i></span></div></td>
    <td class="r num">${s.L}</td>
    <td><div class="pname">${esc(d.name)}${d.custom?'<span class="mine">Your lead</span>':""}${d.otype&&d.otype!=="unk"?`<span class="ot ot-${d.otype==="np"?"reg":d.otype}">${OTYPE[d.otype]}</span>`:""}${isNew?'<span class="fresh">New</span>':""}</div><div class="addr-line">${esc(d.borrower||d.addr)}</div><div class="sub">${esc(d.cd?cdName(d.cd):d.county||"")}</div>${flagsHTML(d)}</td>
    <td class="r num">${d.units||'<span class="sub">n/a</span>'}</td>
    <td>${rsCell(d)}</td>
    <td class="r num">${fmt(d.debt)}${d.blanket?'<div class="sub">blanket</div>':""}${d.li&&d.li.kind==="agency"?'<div class="sub">agency</div>':""}</td>
    <td style="white-space:nowrap">${dueCell(d)}</td>
    <td>${eventCell(d,a)}</td>
    <td style="white-space:nowrap"><span class="stripe" style="background:${STAGES[d.stage].c}"></span><span class="num">${d.stage}</span> <span class="sub">${esc(stageName(d))}</span></td>
    <td>${t.status?`<span class="pstat${isDue(d.id)?" due":""}">${esc(t.status)}</span>${t.next?`<div class="sub">Next ${fdate(t.next)}</div>`:""}`:'<span class="sub">Not started</span>'}${lastOutcome(d.id)?`<div class="sub">Last call: ${esc(OUTL[lastOutcome(d.id).o])}</div>`:""}</td></tr>${op?`<tr class="detail" data-detail="${d.id}"><td colspan="11">${detailHTML(d,true)}</td></tr>`:""}`}).join("")
    ||`<tr><td colspan="11" class="sub">No buildings match these filters. Widen the loan-due window, turn a stage back on or reset the filters.</td></tr>`;
  if(v.length>shown.length)$("#rows").insertAdjacentHTML("beforeend",`<tr class="detail"><td colspan="11" style="text-align:center;background:var(--panel)"><button class="btn ghost" type="button" id="more">Show ${Math.min(50,v.length-shown.length)} more (${(v.length-shown.length).toLocaleString()} left)</button></td></tr>`);
  if($("#more"))$("#more").onclick=()=>{state.limit+=50;render()};
  const rows=$("#rows");
  rows.querySelectorAll("tr[data-id]").forEach(r=>{r.onclick=e=>{if(e.target.closest(".xbtn"))return;openCase(r.dataset.id)};r.onkeydown=e=>{if(e.key==="Enter"&&!e.target.closest(".xbtn"))openCase(r.dataset.id)}});
  rows.querySelectorAll(".xbtn").forEach(b=>b.onclick=e=>{e.stopPropagation();const id=b.dataset.x;state.open.has(id)?state.open.delete(id):state.open.add(id);render();if(state.open.has(id)&&BYID[id]&&!BYID[id].detOK)ensureDetail([BYID[id]]).then(render)});
  wireOutcomes(rows);
  rows.querySelectorAll("[data-open]").forEach(b=>b.onclick=()=>openCase(b.dataset.open));
  rows.querySelectorAll("[data-folio]").forEach(b=>b.onclick=async()=>{try{await navigator.clipboard.writeText(b.dataset.folio);b.textContent="Copied"}catch(e){b.textContent=b.dataset.folio}});
  const nf=[state.q,state.cat,state.metro,state.cd,state.sigf,state.pipe,state.src,state.due,state.otype&&state.otype!=="noinst"?"x":"",state.sfMin!=null||state.sfMax!=null?"x":"",state.signFrom||state.signTo?"x":""].filter(Boolean).length+(state.stages.size<7?1:0);
  $("#count").textContent=`${v.length>shown.length?"Showing "+shown.length+" of "+v.length.toLocaleString()+" matches":v.length.toLocaleString()+" matches"} · ${all().length.toLocaleString()} buildings total${nf?" · "+nf+" filter"+(nf>1?"s":"")+" on":""}`;
  const ids=new Set(v.map(x=>x.d.id));
  $("#map").querySelectorAll(".mk").forEach(m=>{m.classList.toggle("dim",!ids.has(m.dataset.id));m.classList.toggle("sel",m.dataset.id===state.sel)});
  renderToday();
}
function renderToday(){
  const ranked=all().filter(d=>T(d.id).status!=="Pass").map(d=>({d,s:scores(d)})).sort((a,b)=>b.s.prio-a.s.prio).slice(0,3);
  $("#top3").innerHTML=ranked.map(({d,s})=>`<li><button class="linkbtn" data-id="${d.id}">${esc(d.name)}</button> <span class="sub">· priority ${s.prio}</span><div class="sub">${esc(d.cd?cdName(d.cd):d.addr)}</div></li>`).join("");
  const due=all().filter(d=>isDue(d.id));$("#due-n").textContent=due.length;
  $("#due-list").innerHTML=due.length?due.map(d=>`<button class="linkbtn" data-id="${d.id}">${esc(d.name)}</button>`).join(", "):(db?"Set a next follow-up date on any case to see it here.":"Pipeline tracking needs you signed in to claude.ai.");
  const working=all().filter(d=>T(d.id).status&&T(d.id).status!=="Pass");$("#pipe-n").textContent=working.length;
  const by={};working.forEach(d=>{const s=T(d.id).status;by[s]=(by[s]||0)+1});
  $("#pipe-list").textContent=working.length?STAT.filter(s=>by[s]).map(s=>`${by[s]} ${s.toLowerCase()}`).join(" · "):"Cases you have started working.";
  document.querySelectorAll(".today .linkbtn").forEach(b=>b.onclick=()=>openCase(b.dataset.id));
}

// ---------- outcomes ----------
const OUTC=[["na","No answer"],["vm","Left message"],["wrong","Wrong contact"],["no","Not selling"],["later","Maybe later"],["open","Open to talk"],["uw","Sent to underwriting"]];
const OUTL=Object.fromEntries(OUTC);
function lastOutcome(id){const o=T(id).outcomes||[];return o.length?o[o.length-1]:null}
function outcomeBar(id){const o=T(id).outcomes||[];const last=o.length?o[o.length-1]:null;
  return `<div class="outbar" data-oid="${id}"><span class="eyebrow">Called? Pick the outcome</span>${OUTC.map(([k,l])=>`<button type="button" class="obtn${last&&last.o===k?" on":""}" data-o="${k}"${db&&canWrite?"":" disabled"}>${l}</button>`).join("")}<button type="button" class="obtn notes" data-callnote="${id}"${db&&canWrite?"":" disabled"}>Called + notes</button><span class="sub">${o.length?o.length+" logged · last: "+esc(OUTL[last.o])+", "+new Date(last.at).toLocaleDateString("en-US",{month:"short",day:"numeric"}):(db?"Nothing logged yet"+(db.local?LOCALNOTE:""):"Sign in to claude.ai to log calls")}</span></div>`}
function wireOutcomes(root){root.querySelectorAll(".outbar").forEach(b=>b.querySelectorAll(".obtn").forEach(x=>x.onclick=e=>{e.stopPropagation();if(x.dataset.callnote){openCallForm(x.dataset.callnote);return}openCallForm(b.dataset.oid,null,x.dataset.o)}))}

// ---------- case file ----------
const gmaps=a=>"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(a);
function links(d){if(!d.bbl)return {};const [b,bl,lt]=splitBBL(d.bbl);return {
  acris:`https://a836-acris.nyc.gov/bblsearch/bblsearch.asp?borough=${b}&block=${bl}&lot=${lt}`,
  zola:`https://zola.planning.nyc.gov/l/lot/${b}/${bl}/${lt}`,
  dob:`https://a810-bisweb.nyc.gov/bisweb/PropertyBrowseByBBLServlet?allborough=${b}&allblock=${bl}&alllot=${lt}&go5=+GO+&requestid=0`,
  wow:`https://whoownswhat.justfix.org/bbl/${d.bbl}`,
  hpd:"https://hpdonline.nyc.gov/hpdonline/",
  dof:"https://a836-pts-access.nyc.gov/care/search/commonsearch.aspx?mode=persprop",
  sat:d.lat?`https://www.google.com/maps/@${d.lat},${d.lng},120m/data=!3m1!1e3`:gmaps(d.addr),
  street:d.lat?`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${d.lat},${d.lng}`:gmaps(d.addr)}}
let pvMode=store.get("nyc-pv","p");
// Aerial photos ship with the page in aer/N.bin (live Google frames don't load inside claude.ai); DATA.aer[bbl]=[shard,offset,length,year]
const AERI=DATA.aer||{},AERS={};
// photos ship as 5x5 contact sheets (aer/N.jpg, 2000x1500); a[1]=column, a[2]=row of this building's tile
function aerSheet(n){return AERS[n]||(AERS[n]=new Promise(res=>{const im=new Image();im.onload=()=>res("aer/"+n+".jpg");im.onerror=()=>res(null);im.src="aer/"+n+".jpg"}))}
function fillAer(){document.querySelectorAll(".pv-img[data-aer]:not([data-done])").forEach(box=>{box.dataset.done="1";const a=AERI[box.dataset.aer];
  if(!a)return;aerSheet(a[0]).then(u=>{const t=box.querySelector(".pv-tile");
    if(u&&t){t.style.backgroundImage=`url("${u}")`;t.style.backgroundPosition=`${a[1]*25}% ${a[2]*25}%`}
    else box.innerHTML='<p class="pv-none">The photo file did not load. Use the Google Maps link below.</p>'})})}
// Four views: satellite, lot outline, street map, street photo. Google frames only load outside claude.ai,
// so there the satellite view is the saved aerial photo and the map and street photo are links.
function pvPhoto(d,a,outline){
  const pts=outline&&a[4]?a[4]:null;
  const mark=pts?`<svg class="pv-ol" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><polygon points="${pts.join(" ")}"/></svg>`:'<span class="pv-x" aria-hidden="true"></span>';
  setTimeout(fillAer,0);
  return `<div class="pv-img" data-aer="${esc(d.bbl)}" role="img" aria-label="${pts?"Tax lot outline":"Aerial photo"} of ${esc(d.name)}"><div class="pv-tile">${mark}</div></div>`}
function propView(d){
  const live=typeof window.claude==="undefined",L=links(d),a=d.bbl&&AERI[d.bbl],q=d.lat?d.lat+","+d.lng:(d.addr||"");
  if(!a&&!q)return "";
  const modes=(live&&q||a?[["k","Satellite"]]:[]).concat(a&&a[4]?[["o","Lot outline"]]:[],live&&q?[["m","Map"]]:[],live&&d.lat?[["s","Street photo"]]:[]);
  const want=pvMode==="p"?"k":pvMode,mode=modes.some(m=>m[0]===want)?want:(modes[0]||[""])[0];
  const seg=modes.length>1?`<div class="seg pv-seg" role="group" aria-label="Property view">${modes.map(([k,l])=>`<button type="button" data-pv="${k}" aria-pressed="${mode===k}">${l}</button>`).join("")}</div>`:"";
  const gl=`<a href="${esc(L.sat)}" target="_blank" rel="noopener">Google Maps satellite ↗</a> · <a href="${esc(L.street)}" target="_blank" rel="noopener">Street View ↗</a>`;
  const nys=a?`New York State aerial photo, ${a[3]} flight (NYS GIS Program Office).`:"";
  const frame=(t,src)=>`<iframe class="pv-frame" title="${t} of ${esc(d.name)}" loading="lazy" allowfullscreen referrerpolicy="no-referrer-when-downgrade" src="${src}"></iframe>`;
  const gm=t=>`https://maps.google.com/maps?q=${encodeURIComponent(q)}&t=${t}&z=19&output=embed`;
  let body,cap;
  if(mode==="o"){body=pvPhoto(d,a,true);cap=`Tax lot boundary from City Planning's MapPLUTO, drawn over the ${nys.replace("New York State","state")} ${gl}`}
  else if(mode==="k"&&live&&q){body=frame("Satellite view",gm("k"));cap=`Google satellite, pinned to the tax lot. ${gl}`}
  else if(mode==="k"){body=pvPhoto(d,a,false);cap=`${nys} The circle marks the center of the tax lot. ${gl}`}
  else if(mode==="m"){body=frame("Map",gm("m"));cap=`Google map, pinned to the tax lot. ${gl}`}
  else if(mode==="s"){body=frame("Street photo",`https://maps.google.com/maps?layer=c&cbll=${d.lat},${d.lng}&cbp=12,0,,0,0&output=svembed`);
    cap=`Google Street View from the nearest street to the tax lot. Drag to turn toward the building. ${gl}`}
  else{body=`<p class="pv-none">No aerial photo is saved for this building (photos cover every distressed building and the top 1,500 by priority), and live Google maps don't load inside claude.ai. ${gl}</p>`;cap=""}
  return `<div class="pv" data-pid="${esc(d.id)}"><div class="pv-top"><span class="eyebrow">Property view</span>${seg}</div>${body}${cap?`<div class="sub pv-cap">${cap}</div>`:""}</div>`;
}
document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-pv]");if(!b)return;pvMode=b.dataset.pv;store.set("nyc-pv",pvMode);document.querySelectorAll(".pv[data-pid]").forEach(v=>{const d=BYID[v.dataset.pid];if(d)v.outerHTML=propView(d)})});
function dl(rows){return "<dl>"+rows.filter(r=>r&&r[1]!=null&&r[1]!=="").map(([k,v])=>`<dt>${k}</dt><dd>${v}</dd>`).join("")+"</dl>"}
const DOCN={MTGE:"Mortgage","M&CON":"Consolidation (CEMA)",AGMT:"Loan agreement / modification",ASST:"Assignment of mortgage",ASPM:"Assignment, partial",SAT:"Satisfaction",PSAT:"Partial satisfaction",SPRD:"Spreader",DEED:"Deed",DEEDO:"Deed, other",IDED:"In rem deed",RDED:"Referee's deed","DEED, TS":"Deed",FL:"Lien",FTL:"Federal tax lien",JUDG:"Judgment",CMTG:"Collateral mortgage",MCON:"Consolidation",CORRD:"Correction deed"};
function lenderHealth(li){if(!li)return "";if(li.kind==="bank"){const f=li.fd;return `${f.via?esc(f.via)+". ":""}${esc(f.name)} (${esc(f.city)}, ${esc(f.st)}) · ${fmtA(f.assets)} assets · noncurrent loans ${f.nc.toFixed(2)}% · Tier 1 leverage ${f.t1}%${f.mfcap!=null?` · multifamily loans ${f.mfcap}% of capital`:""}${f.crecap!=null?` · all CRE ${f.crecap}% of capital${f.crecap>=300?" (above the 300% guideline)":""}`:""} · FDIC call report ${esc(String(f.rep).replace(/(\d{4})(\d\d)(\d\d)/,"$1-$2-$3"))}`}
  return {public:"Public subsidy loan from the City, HDC, HPD or the State. These run 30 years or more and come with a regulatory agreement that limits rents and resale.",agency:"Agency loan: Fannie Mae or Freddie Mac holds the credit. The servicer (often the originator) handles workouts.",failed:esc(li.note||"Lender failed."),cu:"Credit union. Not in FDIC data.",bank2:"A bank with no active FDIC match, likely merged since the loan.",ins:"Insurance or institutional lender.",conduit:"CMBS conduit lender: the loan was likely securitized. Check the Wall for a tape match.",cpc:"Community Preservation Corp., an affordable-housing lender.",priv:"Private or non-bank lender. No public health data.",ind:"Individual, seller or private note.",mers:"Lender not named on the record (MERS)."}[li.kind]||""}
function detailHTML(d,withPhoto){
  const cards=[];const L=links(d);
  cards.push(["Building",dl([["Address",esc(d.addr)],d.bbl?["BBL",esc(d.bbl)+tg("r")]:null,d.units?["Units",d.units+tg("r")]:null,d.rsu?["Rent-stabilized",`${d.rsu} units (${pct(d.rsShare)}) on the ${d.rsy} DOF tax bill${d.rs18!=null&&d.rs18!==d.rsu?` · ${d.rs18} in 2018`:""}`+tg("r")]:d.bbl?["Rent-stabilized","None on the DOF tax bill"]:null,d.yb?["Built",d.yb+(d.fl?" · "+d.fl+" floors":"")]:null,d.sf?["Building SF",d.sf.toLocaleString()]:null,d.cls?["Class",esc(d.cls)+" · "+esc(d.type)]:null,d.mv?["DOF market value",money(d.mv)+tg("r")+'<div class="sub">FY'+(DATA.meta.rollYear||2027)+' final roll; DOF values rentals off income, usually below sale prices</div>']:null,d.tape&&d.occ>0?["Occupancy",pct(d.occ)+" (CMBS tape)"]:null])]);
  cards.push(["Owner",dl([["Owner of record",esc(pretty(d.owner)||"n/a")+(d.owner?tg("r"):"")],d.corp&&d.corp.toUpperCase()!==String(d.owner).toUpperCase()?["HPD registered owner",esc(pretty(d.corp))]:null,["Owner type",`<b>${OTYPE[d.otype]||"Unknown"}</b><div class="sub">${esc((d.owhy||[]).join("; "))}</div>`],portfolioRow(d),d.deed?["Bought",fdate(d.deed[0])+(d.deed[1]?" · "+money(d.deed[1]):"")+tg("r")]:d.xfer?["Last deed",fdate(d.xfer)]:["Last deed","None since 2003 in ACRIS"],d.reg?["HPD registration","Last registered "+fdate(d.reg[0])+(d.reg[1]&&d.reg[1]<TODAY.toISOString().slice(0,10)?' · <span style="color:var(--s3)">expired '+fdate(d.reg[1])+"</span>":"")]:d.bbl?["HPD registration","None on file"]:null])]);
  cards.push(["Who to call",d.ppl&&d.ppl.length?`<ul class="ppl">${d.ppl.map(p=>`<li><b>${esc(p[1]||pretty(p[2]))}</b> <small>${esc(p[0].replace(/([a-z])([A-Z])/g,"$1 $2"))}${p[1]&&p[2]?" · "+esc(pretty(p[2])):""}${p[3]?" · "+esc(p[3]):""}</small></li>`).join("")}</ul><p class="sub" style="margin:6px 0 0">From the owner's HPD registration. Phone numbers aren't public; run the names through a skip-trace or NYS DOS.</p>`:'<p style="margin:0;font-size:13px">No HPD registration contacts. Look the owner LLC up on NYS DOS.</p>']);
  const ld=loanDue(d);
  if(d.tape){cards.push(["Loan · CMBS tape",dl([["Trust",esc(d.trusts)],["Balance",fmt(d.debt)+" at "+(d.rate*100).toFixed(2)+"%"+tg("rep")],["Matures",fdate(d.mat)+tg("rep")],d.noi?["NOI",money(d.noi)+(d.t.noiDate?" · "+fdate(d.t.noiDate):"")]:null,d.dscr?["DSCR",d.dscr.toFixed(2)+"x"]:null,["Status",esc(d.status)],matchRow(d)])])}
  else if(d.fact){const f=d.fact,hud=f.src==="HUD";cards.push([hud?"Loan · HUD (FHA-insured)":"Loan · "+f.src,dl([
      ["Holder",esc(pretty(f.holder)||"n/a")+tg("rep")+(f.svc&&f.svc!==f.holder?`<div class="sub">serviced by ${esc(pretty(f.svc))}</div>`:"")],
      [hud?"Endorsed":"Signed",f.orig?fdate(f.orig)+tg("rep"):"n/a"],
      ["Original amount",f.amt?money(f.amt)+tg("rep"):"n/a"],
      f.bal?["Balance now",money(f.bal)+(f.rate?" at "+(+f.rate).toFixed(2)+"%":"")+tg("rep")]:null,
      ["Matures",fdate(f.mat)+tg("rep")+`<div class="sub">${monthsTo(f.mat)<0?"past maturity":"in "+Math.round(monthsTo(f.mat)/12*10)/10+" years"}</div>`],
      f.prog?[hud?"HUD program":"Status",esc(f.prog)]:null,
      f.id?[hud?"FHA number":"Loan ID",esc(f.id)]:null,
      d.lenderRaw&&d.acrisLi?["Latest mortgage in ACRIS",esc(d.acrisLi.name)+" · "+fdate(d.fdate)+(d.amt?" · "+money(d.amt):"")+tg("r")]:null,matchRow(d)])])}
  else if(d.hasMort){const li=d.li;cards.push(["Loan · ACRIS",dl([["Lender",esc(li.name)+tg("r")],d.holder&&d.holder!==d.lenderRaw?["Note now held by",esc(pretty(d.holder))+tg("r")]:null,["Recorded",fdate(d.fdate)+tg("r")],["Amount",d.amt?money(d.amt)+tg("r")+(d.blanket?`<div class="sub">blanket loan over ${d.blanket} lots; not this building alone</div>`:""):"Not recorded"],["Due",ld?"~"+fmon(ld.date)+tg("e")+`<div class="sub">${esc(termNote(li,d.term))}</div>`:d.estOld?`Term ran out ~${fmon(d.est)}; likely extended or modified off-record`:"n/a"],["Lender health",lenderHealth(li)]])])}
  else cards.push(["Loan",'<p style="margin:0;font-size:13px">No open mortgage found in ACRIS since 2003. Possibly free and clear, or the loan predates the electronic index.</p>']);
  const vc=valueCard(d);if(vc)cards.push(vc);
  const cc=cityCard(d);if(cc)cards.push(cc);
  const sellBox=d.lw&&d.lw.length?`<div style="margin-top:10px"><div class="eyebrow" style="margin-bottom:4px">Likely to sell? ${d.L}/100</div><ul class="siglist">${d.lw.map(w=>`<li>${esc(w)}</li>`).join("")}</ul></div>`:"";
  const sigs=d.gs.length?`<div style="margin-top:10px"><div class="eyebrow" style="margin-bottom:4px">Why it's on the list</div><ul class="siglist">${d.gs.slice(0,8).map(g=>`<li>${esc(g.t)}${g.e?tg("e"):g.c?tg("c"):tg("r")}</li>`).join("")}</ul></div>`:"";
  const pv=withPhoto&&!d.custom?propView(d):"";   // the case file shows the photo itself
  return `${pv?`<div style="max-width:460px;margin:0 0 12px">${pv}</div>`:""}<div class="dgrid">${cards.map(([h,b])=>`<div class="dcard"><h4>${h}</h4>${b}</div>`).join("")}</div>${sellBox}${sigs}${outcomeBar(d.id)}<div class="dfoot"><button class="btn" type="button" data-open="${d.id}">Open full case file</button>${d.bbl?`<button class="btn ghost" type="button" data-folio="${esc(d.bbl)}">Copy BBL</button>`:""}</div>`;
}
function srcTable(d){
  const A=(u,t)=>`<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`;const R=tg("r"),E=tg("e"),K=tg("c");const rows=[];const Lk=links(d);
  if(d.custom){rows.push(["Everything on this lead","Entered by you",d.srcText?(/^https?:\/\//.test(d.srcText)?A(d.srcText,"Your source"):esc(d.srcText)):"No source entered",""])}
  else{
    if(d.bbl){rows.push(["Address, units, year built, building class, owner of record, map point",`NYC Planning MapPLUTO ${esc(String(DATA.meta.pluto||"").replace(/^MapPLUTO\s*/,""))}, tax lot ${esc(d.bbl)}`,A(Lk.zola,"ZoLa lot page"),R]);
      if(d.rsu)rows.push(["Rent-stabilized unit count",`Printed on the building's DOF property tax bill (${d.rsy}), compiled by JustFix (rentstab_v2)`,A(Lk.wow,"Who Owns What"),R]);
      if(d.mv)rows.push(["DOF market value","NYC Department of Finance FY"+(DATA.meta.rollYear||2027)+" final assessment roll",A(Lk.dof,"DOF property tax lookup")+` · BBL <b>${esc(d.bbl)}</b>`,R]);
      if(d.lien)rows.push(["Tax lien sale list","NYC Department of Finance tax lien sale lists, 2025 cycle (NYC Open Data 9rz4-mjek)",A("https://www.nyc.gov/site/finance/property/lien-sale.page","DOF lien sale page"),R]);
      if(d.arr)rows.push(["Past-due tax and city charges",`NYC Department of Finance Property Charges Balance (NYC Open Data scjx-j6np), extract of ${fdate(DATA.meta.arrearsAsOf)}: open charges due before that date`,A(Lk.dof,"DOF property tax lookup")+` · BBL <b>${esc(d.bbl)}</b>`,R]);
      if(d.exm)rows.push(["J-51 and 421-a tax breaks",`NYC Department of Finance Property Exemption Detail (muvi-b6kx), FY${esc(DATA.meta.exemptYear||"")} final roll. The file gives a start year and a number of years, not an end date, so the last year is worked out`,A(Lk.dof,"DOF property tax lookup"),E]);
      if(d.pmt)rows.push(["DOB permits",`DOB permit issuance (ipu4-2q9a) and DOB NOW approved permits (rbx6-tga4), issued since ${DATA.meta.permitsSince||""}`,A(Lk.dob,"DOB BIS property profile"),R]);
      if(d.viol||d.aep||d.vac||d.lit)rows.push(["HPD violations, AEP, vacate orders, litigation","NYC HPD open data (wvxf-dwi5, hcir-3275, tb8q-a3ar, 59kj-x8nc), pulled "+fdate(DATA.meta.built),A(Lk.hpd,"HPD Online")+` · search <b>${esc(d.street||"")}</b>`,R]);
      if(d.ecb)rows.push(["DOB / ECB balance due","DOB ECB violations (6bgk-3dad)",A(Lk.dob,"DOB BIS property profile"),R]);
      if(d.evic)rows.push(["Marshal evictions","NYC marshal evictions (6z8x-wfk4), last 12 months","",R]);
      if(d.spec)rows.push(["Speculation watch list","HPD speculation watch list (adax-9mit)","",R]);
      if(d.ppl&&d.ppl.length)rows.push(["Owner contacts","HPD multiple dwelling registration (tesw-yqqr, feu5-w2e2)",A(Lk.wow,"Who Owns What portfolio"),R]);
      rows.push(["Deeds, mortgages, assignments, liens",`ACRIS, NYC Department of Finance City Register, through ${fdate(DATA.meta.acrisThrough)}`,A(Lk.acris,"ACRIS documents for this lot"),R]);
      if(d.fact&&!d.tape)rows.push(["Loan maturity, balance, rate and holder",d.fact.src==="HUD"?"HUD Active Multifamily Insured Mortgages (FHA Subsidiary Ledger), monthly, matched by street address":d.fact.src+" loan-level disclosure file, matched by street address",d.fact.src==="HUD"?A("https://www.hud.gov/hud-partners/multifamily-fhasl-active","HUD insured mortgages"):"",tg("rep")]);
      else if(d.hasMort&&!d.tape)rows.push(["Loan due date",`Not in any public record. Recorded date plus an assumed ${d.term}-year term for this kind of lender (see Method)`,"",E]);
      if(d.li&&d.li.kind==="bank")rows.push(["Lender health","FDIC call report via BankFind",A("https://banks.fdic.gov/bankfind-suite/bankfind","FDIC BankFind")+` · cert <b>${esc(d.li.fd.cert)}</b>`,R]);
    }
    if(d.tape)rows.push(["Loan balance, rate, maturity, payment status, special servicing, NOI, DSCR, occupancy",`Monthly CMBS loan tape (SEC Form ABS-EE) filed by ${esc(d.trusts)}`,A("https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&type=ABS-EE&company="+encodeURIComponent(String(d.trusts).split(";")[0].trim()),"SEC EDGAR"),R]);
    if(valueCheck(d))rows.push(["Value check",`${DATA.comps.src||"NYC DOF sales"}: median and middle-half price per unit for the community district (the borough when the district has under 5 sales), times this building's units`,`<a href="#counties">Neighborhoods</a>`,K]);
    rows.push(["Owner type and portfolio size","Worked out by this page from HPD registrations and owner names across every rental building in the city","",K]);
  }
  rows.push(["Priority, fit, distress and sell likelihood scores","Worked out by this page; the formula is on the Method tab",`<a href="#method">Method</a>`,K]);
  return `<div class="srct"><div class="eyebrow">Where every fact comes from</div><ul>${rows.map(r=>`<li><div class="f">${r[0]}${r[3]?" "+r[3]:""}</div><div class="s"><span>Source</span>${r[1]}</div>${r[2]?`<div class="s"><span>Check</span>${r[2]}</div>`:""}</li>`).join("")}</ul></div>`;
}
function docsBlock(d){if(!d.docs||!d.docs.length)return "";
  return `<details class="panel"><summary>Recent ACRIS documents <span class="sub">newest first</span></summary><div class="pbody"><table class="docs"><tbody>${d.docs.map(x=>`<tr><td class="num" style="white-space:nowrap">${fdate(x[1])}</td><td>${esc(DOCN[x[0]]||x[0])}</td><td class="num">${x[2]?money(x[2]):""}</td><td>${esc(pretty(x[3]))}${x[4]?" → "+esc(pretty(x[4])):""}</td></tr>`).join("")}</tbody></table></div></details>`}
function caseAngle(d){
  if(d.stage===6)return "The building already changed hands through a foreclosure sale. Call the new owner or the lender's REO desk: a buyer at auction often wants a quick resale, especially of a rent-stabilized building.";
  if(d.stage>=4)return "A foreclosure is filed. Pull the NYSCEF docket for the index number, the referee and any sale date. Lead with a fast, certain close.";
  if(d.stage===3)return "The loan looks past due and other filings are stacking up. Ask about the payoff plan: an owner who has to refinance or sell is the likeliest seller.";
  if(d.stage===2)return d.tape?"In special servicing. The servicer decides between a modification, a note sale and foreclosure; an owner facing that choice is often open to a sale.":"The bank sold the note. The new holder bought it at a discount and wants a payoff or the building. Call both: the owner for a sale, the note holder for a loan purchase or a deed in lieu.";
  if(d.stage===1&&!d.lien&&!d.aep&&!d.vac&&d.gs.some(g=>g.k==="Tax arrears"))return "More than a year behind on property tax, and not yet on a lien sale list. Check the DOF balance before calling, and lead with a quick close that clears the arrears.";
  if(d.stage===1)return d.lien?"Unpaid "+(d.lien[1]?"water and sewer charges":"property tax")+" put this building on the lien sale list. Check the DOF balance before calling, and lead with a quick close that clears the arrears.":"The city is forcing repairs. An owner who can't fund them is a natural seller; lead with taking the building and its violations off their hands.";
  if(d.tape){const r=refi(d);if(r&&r.ratio>=.1)return `Refinancing at ${(RATE*100).toFixed(2)}% leaves a ${fmt(r.gap/1e6)} hole. Reach the owner 6 to 12 months before maturity, when they are choosing between new equity and a sale.`;return "Securitized loan that covers its debt today. A known owner, loan size and maturity date make it a clean relationship call."}
  if(d.estPast)return "The estimated loan term has passed with no newer mortgage on record. The owner either refinanced elsewhere, paid off, or is on an extension. A short, direct call settles which.";
  if(!d.hasMort)return "No open mortgage in ACRIS, so no lender is forcing a sale. Treat it as a relationship call to a long-time owner.";
  return "No distress filings found. This is a relationship lead: the lender and loan date tell you roughly when the owner next faces a reset or refinance (~"+fmon(d.est)+", estimated).";
}
function checkBlock(d){const ck=new Set(T(d.id).checks||[]);
  return `<div class="sigchk"><div class="eyebrow" style="margin-bottom:6px">Stack your own signals · each adds 5 to distress</div>${MANUAL.map(([k,l])=>`<label><input type="checkbox" data-k="${k}"${ck.has(k)?" checked":""}>${l}</label>`).join("")}<div class="sub" style="margin-top:6px">Ticks save with the pipeline note.</div></div>`}
function stampText(d){return stageName(d)}
function select(id){
  state.sel=id;const d=BYID[id]||all().find(x=>x.id===id);if(!d)return;
  if(NSH&&d.rec&&d.bbl&&!d.detOK)ensureDetail([d]).then(()=>{if(state.sel===id)select(id);if(state.open.has(id))render()});
  if(!mapSet.has(id)&&d.lat){drawMap()}else drawSel();
  if($("#gmbar"))$("#gmbar").hidden=true;
  document.querySelectorAll("#map .cty-shape.on").forEach(p=>p.classList.remove("on"));const cp=document.querySelector(`#map .cty-shape[data-cty="${d.cd||""}"]`);if(cp)cp.classList.add("on");
  const pinXY=pinXYof(d);
  if(pinXY&&MAPW/view.w>1.01){const [px,py]=pinXY;if(px<view.x||px>view.x+view.w||py<view.y||py>view.y+view.h)centerOn(px,py)}
  const st=STAGES[d.stage],s=scores(d),t=T(id),Lk=links(d);
  const owner=pretty(d.corp||d.owner);
  const research=[
    Lk.acris?`<a class="tool" target="_blank" rel="noopener" href="${Lk.acris}">ACRIS documents</a>`:"",
    Lk.wow?`<a class="tool" target="_blank" rel="noopener" href="${Lk.wow}">Who Owns What</a>`:"",
    Lk.hpd?`<a class="tool" target="_blank" rel="noopener" href="${Lk.hpd}">HPD Online</a>`:"",
    Lk.dob?`<a class="tool" target="_blank" rel="noopener" href="${Lk.dob}">DOB BIS</a>`:"",
    Lk.zola?`<a class="tool" target="_blank" rel="noopener" href="${Lk.zola}">ZoLa</a>`:"",
    `<a class="tool" target="_blank" rel="noopener" href="https://iapps.courts.state.ny.us/nyscef/CaseSearch?TAB=name">NYSCEF (foreclosures)</a>`,
    owner?`<a class="tool" target="_blank" rel="noopener" href="https://apps.dos.ny.gov/publicInquiry/">NYS DOS entity search</a>`:"",
    d.bbl?`<button class="tool" type="button" id="copyfolio">Copy BBL ${esc(d.bbl)}</button>`:"",
    pinXY?`<button class="tool" type="button" id="showmap">Zoom to on map</button>`:"",
    `<button class="tool" type="button" id="copyname">Copy owner name</button>`].join("");
  const c=$("#case");c.style.borderTopColor=st.c;
  c.innerHTML=`<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center">
      <span class="eyebrow">Case file · ${esc(d.cd?cdName(d.cd):d.county||"NYC")}${d.custom?" · your lead":""}</span>
      ${d.stage>=1?`<span class="stamp" style="color:${st.c}"><small>Stage ${d.stage}</small>${esc(stampText(d))}</span>`:`<span class="chip" style="color:${st.c}">Stage ${d.stage} · ${st.n}</span>`}</div>
    <div><h3>${esc(d.name)}</h3><div class="addr">${esc(d.addr||"Address not entered")}${d.units?" · "+d.units+" units":""}${d.rsu?" · "+d.rsu+" rent-stabilized":""}</div></div>
    ${propView(d)}
    <div class="scores">
      <div class="score"><div class="eyebrow">Priority</div><div class="v num">${s.prio}</div></div>
      <div class="score"><div class="eyebrow">Fit</div><div class="v num">${s.fit}</div></div>
      <div class="score"><div class="eyebrow">Distress</div><div class="v num">${s.mot}</div></div>
      <div class="score"><div class="eyebrow">Sell likelihood</div><div class="v num">${s.L}</div></div>
    </div>
    <div class="why">${s.fw.concat(s.mw).map(w=>`<span>${esc(w)}</span>`).join("")}${s.lw.map(w=>`<span class="lw">${esc(w)}</span>`).join("")}</div>
    ${d.custom?`<dl class="kv"><dt>Debt</dt><dd>${esc(d.debtNote)}</dd><dt>Lender</dt><dd>${esc(d.lender||"Not entered")}</dd><dt>Owner</dt><dd>${esc(d.borrower||"Not entered")}</dd><dt>Status</dt><dd>${esc(d.status)}</dd></dl>${d.detail?`<p style="margin:0;font-size:14px">${esc(d.detail)}</p>`:""}`:detailHTML(d).replace(/<div class="outbar"[\s\S]*$/,"")}
    ${d.tape?tapeBlock(d):""}
    ${docsBlock(d)}
    ${d.custom?"":portfolioBlock(d)}
    <div class="clock"><b>Where the clock is</b>${esc(d.stage===0?(d.hasMort&&loanDue(d)?`No distress is on record. The pressure point is when the loan resets or comes due, estimated ~${fmon(loanDue(d).date)}. Call 6 to 12 months ahead, while the owner still has time to choose between refinancing and selling.`:"No open loan and no distress filings on record, so nothing forces a sale. Any deal here starts as a relationship."):st.clock)}</div>
    <div class="angle"><b>Sourcing angle</b>${esc(d.custom?"Your lead. Check NYSCEF and ACRIS for the latest filings before calling.":caseAngle(d))}</div>
    <div><div class="eyebrow" style="margin-bottom:6px">Research the owner</div><div class="tools">${research}</div></div>
    ${srcTable(d)}
    ${outcomeBar(d.id)}
    ${checkBlock(d)}
    <form class="track" id="trackform">
      <div class="full eyebrow" style="color:var(--ink)">Pipeline</div>
      <label>Status<select id="tr-status"><option value="">Not started</option>${STAT.map(x=>`<option${t.status===x?" selected":""}>${x}</option>`).join("")}</select></label>
      <label>Next follow-up<input id="tr-next" type="date" value="${esc(t.next||"")}"></label>
      <label class="full">Notes<textarea id="tr-notes" placeholder="Who you spoke with, what they said, next step">${esc(t.notes||"")}</textarea></label>
      <div class="full" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
        <button class="btn" type="submit" id="tr-save"${db&&canWrite?"":" disabled"}>Save to pipeline</button>
        ${d.custom&&db&&canWrite?`<button class="btn ghost" type="button" id="tr-del">Delete lead</button>`:""}
        <span class="msg" id="tr-msg">${db?(canWrite?(t.updatedAt?"Last saved "+new Date(t.updatedAt).toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}):""):"View only. Ask the owner for edit access to track cases."):"Sign in to claude.ai to save pipeline notes."}</span>
      </div>
    </form>`;
  if($("#showmap"))$("#showmap").onclick=()=>{centerOn(pinXY[0],pinXY[1],6);$("#map").scrollIntoView({behavior:"smooth",block:"center"})};
  wireOutcomes($("#case"));
  if($("#copyfolio"))$("#copyfolio").onclick=async()=>{try{await navigator.clipboard.writeText(d.bbl);$("#copyfolio").textContent="Copied"}catch(e){$("#copyfolio").textContent=d.bbl}};
  document.querySelectorAll(".sigchk input").forEach(i=>i.onchange=()=>{const ks=[...document.querySelectorAll(".sigchk input:checked")].map(x=>x.dataset.k);tracker[id]=Object.assign({},T(id),{checks:ks});
    const s2=scores(d),v=document.querySelectorAll("#case .score .v");if(v.length>=3){v[0].textContent=s2.prio;v[1].textContent=s2.fit;v[2].textContent=s2.mot;if(v[3])v[3].textContent=s2.L}render()});
  $("#copyname").onclick=async()=>{try{await navigator.clipboard.writeText(owner||d.name);$("#copyname").textContent="Copied"}catch(e){$("#copyname").textContent=owner||d.name}};
  $("#trackform").onsubmit=async e=>{e.preventDefault();await saveTrack(id)};
  if($("#tr-del"))$("#tr-del").onclick=()=>delLead(id);
  render();
}
function tapeBlock(d){
  const r=refi(d);const ltv=d.value>0?d.bal/d.value:0;
  const rows=[["NOI",d.noi?"$"+Math.round(d.noi).toLocaleString()+(d.t.noiDate?" · as of "+fdate(d.t.noiDate):""):"Not reported"],["DSCR",d.dscr?d.dscr.toFixed(2)+"x":"n/a"],["Occupancy",d.occ>0?pct(d.occ):"n/a"],["Value / LTV",d.value>0?fmt(d.value/1e6)+" · "+pct(ltv)+" LTV":"n/a"],
    ["Refi at "+(RATE*100).toFixed(2)+"%",d.portfolio?`Portfolio loan: ${d.t.nprops} properties, ${d.t.nyc} in NYC. Balance covers the whole portfolio.`:r?(r.gap>0?`Supports about ${fmt(r.sup/1e6)}. Gap ${fmt(r.gap/1e6)} (${pct(r.ratio)} of balance)`:`Supports about ${fmt(r.sup/1e6)}. Refinances without new equity`):"No cash flow reported"],
    ["Servicer",d.t.servicer||"n/a"],["Paid through",d.t.paid?fdate(d.t.paid):"n/a"]];
  return `<div><div class="eyebrow" style="margin-bottom:6px">CMBS loan tape · ${esc(d.trusts)}</div><dl class="kv" style="border:1px solid var(--line);padding:10px 12px">${rows.map(([k,v])=>`<dt>${k}</dt><dd class="num">${esc(v)}</dd>`).join("")}</dl></div>`;
}
async function saveTrack(id){
  if(!db)return;const msg=$("#tr-msg"),btn=$("#tr-save");btn.disabled=true;msg.className="msg";msg.textContent="Saving…";
  const body={status:$("#tr-status").value,next:$("#tr-next").value,notes:$("#tr-notes").value.slice(0,4000),updatedAt:Date.now(),by:me||null,checks:T(id).checks||[],outcomes:T(id).outcomes||[]};
  try{await db.doc("tracker/"+id).set(body);tracker[id]=body;msg.textContent="Saved";render()}
  catch(e){msg.className="msg err";if(e&&e.code==="invalid_argument"){canWrite=false;msg.textContent="You have view access only, so this can't be saved."}else msg.textContent="Couldn't save. Try again in a moment."}
  finally{btn.disabled=!canWrite}
}
let delArmed=null;
async function delLead(id){const b=$("#tr-del");if(delArmed!==id){delArmed=id;b.textContent="Click again to delete";return}
  try{await db.doc("leads/"+id).delete();await db.doc("tracker/"+id).delete();state.sel=null;delArmed=null}catch(e){$("#tr-msg").className="msg err";$("#tr-msg").textContent="Couldn't delete. Try again."}}

// ---------- add lead ----------
const BORO_LL={Manhattan:[40.78,-73.97],Bronx:[40.84,-73.88],Brooklyn:[40.65,-73.95],Queens:[40.72,-73.83],"Staten Island":[40.59,-74.14]};
function fillForm(){
  $("#a-county").innerHTML=Object.values(BORO).map(c=>`<option${c==="Brooklyn"?" selected":""}>${c}</option>`).join("");
  $("#a-stage").innerHTML=Object.entries(STAGES).map(([k,v])=>`<option value="${k}"${k==="4"?" selected":""}>${k} · ${v.n}</option>`).join("");
  $("#a-date").value=TODAY.toISOString().slice(0,10);
}
$("#addform").onsubmit=async e=>{
  e.preventDefault();const msg=$("#a-msg");msg.className="msg";
  if(!db){msg.className="msg err";msg.textContent="Adding leads needs you signed in to claude.ai.";return}
  const name=$("#a-name").value.trim();if(!name){msg.className="msg err";msg.textContent="Enter a building or owner name.";$("#a-name").focus();return}
  const debt=parseFloat($("#a-debt").value);
  const body={name:name.slice(0,140),addr:$("#a-addr").value.trim().slice(0,200),county:$("#a-county").value,stage:+$("#a-stage").value,
    date:$("#a-date").value||TODAY.toISOString().slice(0,10),borrower:$("#a-owner").value.trim().slice(0,140),lender:$("#a-lender").value.trim().slice(0,140),
    debt:isNaN(debt)?null:debt,units:parseInt($("#a-sf").value)||null,bbl:$("#a-dor").value.replace(/\D/g,"").slice(0,10),srcText:$("#a-src").value.trim().slice(0,300),notes:$("#a-notes").value.slice(0,2000),
    createdAt:Date.now(),by:me||null,jx:Math.random()*.01-.005,jy:Math.random()*.01-.005};
  $("#a-save").disabled=true;msg.textContent="Adding…";
  try{const ref=db.collection("leads").doc();await ref.set(body);msg.textContent="Added. It's now on the map and in the call list.";$("#addform").reset();fillForm();state.sel=ref.id}
  catch(err){msg.className="msg err";msg.textContent=err&&err.code==="quota_exceeded"?"The lead list is full. Delete old leads to add new ones.":err&&err.code==="invalid_argument"?"You have view access only, so leads can't be added.":"Couldn't add the lead. Try again in a moment."}
  finally{$("#a-save").disabled=false}
};
function toLead(id,b){
  const base=b.bbl&&BYID["b"+b.bbl];const ll=base?[base.lat,base.lng]:(BORO_LL[b.county]||[40.72,-73.95]).map((v,i)=>v+(i?b.jx:b.jy)||v);
  const boro=+Object.keys(BORO).find(k=>BORO[k]===b.county)||0;
  return {id,custom:true,name:b.name,addr:b.addr,county:b.county,metro:[b.county],boro,cd:base?base.cd:0,bbl:b.bbl||"",units:b.units||0,rsu:base?base.rsu:0,rsShare:base?base.rsShare:0,type:"Your lead",cats:["Unknown"],
    debt:b.debt,debtNote:b.debt!=null?fmt(b.debt):"Not entered",lender:b.lender,borrower:b.borrower,owner:b.borrower,stage:b.stage??4,status:STAGES[b.stage??4].n+" (your lead)",date:b.date,evt:{k:"Your lead",date:b.date},
    detail:b.notes,srcText:b.srcText,lat:ll[0],lng:ll[1],gs:[],hard:0,sigPts:0,otype:"unk",owhy:[],L:40,lw:[],ppl:[],docs:[],sold:[],rliens:[]};
}

// ---------- buy box ----------
function renderBox(){
  $("#bb-markets").innerHTML=Object.values(BORO).map(m=>`<label><input type="checkbox" value="${m}"${box.markets.includes(m)?" checked":""}>${m}</label>`).join("");
  const pref=(box.cats||["any"])[0];
  $("#bb-types").innerHTML=[["any","Any"],["rs","Prefer rent-stabilized"],["fm","Prefer free market"]].map(([v,l])=>`<label><input type="radio" name="bbrs" value="${v}"${pref===v?" checked":""}>${l}</label>`).join("");
  $("#bb-max").value=box.max;$("#bb-umin").value=box.umin;$("#bb-umax").value=box.umax;
  const upd=()=>{box={markets:[...document.querySelectorAll("#bb-markets input:checked")].map(i=>i.value),cats:[(document.querySelector("#bb-types input:checked")||{}).value||"any"],max:+$("#bb-max").value||100,umin:+$("#bb-umin").value||5,umax:+$("#bb-umax").value||500};store.set("nyc-box",box);render();if(state.sel)select(state.sel)};
  document.querySelectorAll("#bb-markets input,#bb-types input").forEach(i=>i.onchange=upd);["#bb-max","#bb-umin","#bb-umax"].forEach(s=>$(s).onchange=upd);
}

// ---------- controls ----------
$("#stagebtns").innerHTML=Object.entries(STAGES).map(([k,v])=>`<button type="button" class="stagebtn" data-s="${k}" aria-pressed="true"><i class="dot" style="background:${v.c}"></i>${k} ${v.n}</button>`).join("");
$("#stagebtns").querySelectorAll("button").forEach(b=>b.onclick=()=>{const s=+b.dataset.s;state.stages.has(s)?state.stages.delete(s):state.stages.add(s);b.setAttribute("aria-pressed",state.stages.has(s));render()});
Object.values(BORO).forEach(t=>$("#f-metro").insertAdjacentHTML("beforeend",`<option>${t}</option>`));
Object.keys(CDN).forEach(cd=>$("#f-cd").insertAdjacentHTML("beforeend",`<option value="${cd}">${esc(cdName(+cd))}</option>`));
for(let y=TODAY.getFullYear();y>=2003;y--){$("#f-signfrom").insertAdjacentHTML("beforeend",`<option>${y}</option>`);$("#f-signto").insertAdjacentHTML("beforeend",`<option>${y}</option>`)}
["Not started"].concat(STAT).forEach(t=>$("#f-pipe").insertAdjacentHTML("beforeend",`<option>${t}</option>`));
$("#f-cat").onchange=e=>{state.cat=e.target.value;render()};
$("#f-metro").onchange=e=>{state.metro=e.target.value;render()};
$("#f-cd").onchange=e=>{state.cd=e.target.value;render()};
$("#f-sig").onchange=e=>{state.sigf=e.target.value;render()};
$("#f-pipe").onchange=e=>{state.pipe=e.target.value;render()};
$("#f-src").onchange=e=>{state.src=e.target.value;render()};
$("#f-due").onchange=e=>{state.due=e.target.value;$("#due-custom").hidden=state.due!=="custom";if(state.due==="custom"){state.dueFrom=$("#f-duefrom").value;state.dueTo=$("#f-dueto").value}render()};
$("#f-duefrom").onchange=$("#f-dueto").onchange=()=>{state.dueFrom=$("#f-duefrom").value;state.dueTo=$("#f-dueto").value;render()};
$("#f-otype").onchange=e=>{state.otype=e.target.value;render()};
$("#f-dueest").onchange=e=>{state.dueEst=e.target.checked;render()};
$("#f-signfrom").onchange=e=>{state.signFrom=e.target.value;render()};
$("#f-signto").onchange=e=>{state.signTo=e.target.value;render()};
$("#f-term").onchange=e=>{TERMPICK=e.target.value==="auto"?"auto":+e.target.value;store.set("nyc-term",TERMPICK);BLD.forEach(d=>{if(!d.custom&&d.bbl)build(d)});render();drawMap();renderWall();if(state.sel)select(state.sel)};
$("#f-reset").onclick=()=>{Object.assign(state,{cat:"",metro:"",cd:"",sigf:"",pipe:"",src:"",q:"",sfMin:null,sfMax:null,otype:"noinst",due:"",dueEst:true,dueFrom:"",dueTo:"",signFrom:"",signTo:""});state.stages=new Set([0,1,2,3,4,5,6]);qtrFilter="";
  ["#f-cat","#f-metro","#f-cd","#f-sig","#f-pipe","#f-src","#f-due","#f-sf"].forEach(s=>$(s).value="");$("#f-otype").value="noinst";["#f-q","#f-sfmin","#f-sfmax","#f-duefrom","#f-dueto","#f-signfrom","#f-signto"].forEach(s=>$(s).value="");$("#f-dueest").checked=true;$("#due-custom").hidden=true;$("#sf-custom").hidden=true;
  document.querySelectorAll("#stagebtns button").forEach(b=>b.setAttribute("aria-pressed","true"));renderWall();render()};
let qT=0;$("#f-q").oninput=e=>{clearTimeout(qT);qT=setTimeout(()=>{state.q=e.target.value;render()},160)};
const sfNum=v=>{const n=parseFloat(v);return isNaN(n)?null:n};
$("#f-sf").onchange=e=>{const v=e.target.value;$("#sf-custom").hidden=v!=="custom";if(v==="custom"){state.sfMin=sfNum($("#f-sfmin").value);state.sfMax=sfNum($("#f-sfmax").value)}else if(!v){state.sfMin=state.sfMax=null}else{const [a,b]=v.split("-");state.sfMin=sfNum(a);state.sfMax=sfNum(b)}render()};
$("#f-sfmin").oninput=$("#f-sfmax").oninput=()=>{state.sfMin=sfNum($("#f-sfmin").value);state.sfMax=sfNum($("#f-sfmax").value);render()};
document.querySelectorAll("th button[data-sort]").forEach(b=>b.onclick=()=>{const k=b.dataset.sort;state.dir=state.sort===k?-state.dir:-1;state.sort=k;render()});
async function letterCSV(){
  const L=visible().filter(d=>d.bbl&&d.otype!=="inst");await ensureDetail(L);
  const cols=["Owner of record","HPD owner / officer","Role","Business address","Building address","BBL","Units","Rent-stabilized units","Owner type","Why now","Sell likelihood"];
  const rows=L.map(d=>{const p=(d.ppl||[]).find(x=>/Head|Owner|Officer/.test(x[0]))||(d.ppl||[])[0]||["","","",""];const why=(d.gs.filter(g=>g.h).map(g=>g.t)[0])||(d.lw[0]||"");
    return [pretty(d.owner),p[1]||pretty(p[2]),p[0],p[3],d.addr,d.bbl,d.units,d.rsu,OTYPE[d.otype],why,d.L]});
  return [cols].concat(rows).map(r=>r.map(x=>`"${String(x??"").replace(/"/g,'""')}"`).join(",")).join("\n");
}
$("#letters").onclick=async()=>{$("#letters").textContent="Loading owner contacts…";const csv=await letterCSV();const n=csv.split("\n").length-1;const b=$("#letters");let ok=false;try{const dlx=window.claude&&await claude.use("downloads");if(dlx){await dlx.save({filename:"nyc-letter-list.csv",data:new Blob([csv],{type:"text/csv"})});ok=true;b.textContent=n+" owners saved"}}catch(e){if(e&&e.code==="declined"){b.textContent="Save cancelled";ok=true}}if(!ok){try{await navigator.clipboard.writeText(csv);b.textContent="Copied "+n+" rows"}catch(e){b.textContent="Couldn't save"}}setTimeout(()=>b.textContent="Letter list",2200)};
$("#copy").onclick=async()=>{
  const cols=["Priority","Fit","Distress","Sell","Address","Borough","District","BBL","Units","Rent-stabilized","Loan due","Loan due basis","Stage","Status","Debt","Lender","Owner","Event date","Pipeline","Next follow-up","Notes"];
  const rows=visible().map(d=>{const s=scores(d),t=T(d.id),l=loanDue(d);return [s.prio,s.fit,s.mot,s.L,d.addr,d.county,d.cd?cdName(d.cd):"",d.bbl||"",d.units||"",d.rsu||0,l?l.date:"",l?(l.est?"estimated":"reported"+(l.rep?" ("+l.rep+")":" (CMBS tape)")):"",d.stage+" "+stageName(d),d.status,d.debtNote,d.lender,d.borrower,d.date,t.status||"",t.next||"",t.notes||""]});
  const csv=[cols].concat(rows).map(r=>r.map(x=>`"${String(x??"").replace(/"/g,'""')}"`).join(",")).join("\n");
  const b=$("#copy");try{await navigator.clipboard.writeText(csv);b.textContent="Copied "+rows.length}catch(e){b.textContent="Copy blocked"}setTimeout(()=>b.textContent="Copy as CSV",1800)};
