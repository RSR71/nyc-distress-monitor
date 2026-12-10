
// ---------- static sections ----------
(function(){
  const steps=[[30,"Missed payment","Day 0","var(--s1)"],[180,"Default notice","after the cure period","var(--s1)"],[330,"Summons + lis pendens","filed with County Clerk","var(--s4)"],[510,"Referee to compute","months; years if contested","var(--s4)"],[690,"Judgment of sale","often 1 to 3 yrs in","var(--s5)"],[860,"Referee's deed","weeks after the auction","var(--s6)"]];
  let s=`<rect x="180" y="38" width="510" height="12" fill="var(--gulf-soft)"/><text class="cd" x="435" y="30" text-anchor="middle" style="fill:var(--gulf)">BEST CALL WINDOW: OWNER STILL HOLDS TITLE AND CAN SELL</text>`;
  s+=`<line x1="30" x2="860" y1="44" y2="44" stroke="var(--ink)" stroke-width="2"/>`;
  steps.forEach(([x,t,d,c],i)=>{const anchor=i===0?"start":i===steps.length-1?"end":"middle";s+=`<circle cx="${x}" cy="44" r="8" fill="${c}" stroke="var(--panel)" stroke-width="2"/><text class="ct" x="${x}" y="82" text-anchor="${anchor}">${t}</text><text class="cd" x="${x}" y="100" text-anchor="${anchor}">${d}</text>`});
  s+=`<text class="cd" x="30" y="136">New York foreclosure is judicial and among the slowest in the country. Positions are schematic; check the NYSCEF docket for the real dates.</text>`;
  $("#clock").innerHTML=s;
  const R=[["Manhattan","New York County"],["Bronx","Bronx County"],["Brooklyn","Kings County"],["Queens","Queens County"],["Staten Island","Richmond County"]];
  $("#counties").innerHTML=R.map(([b,c])=>`<tr><td class="pname">${b}</td><td class="sub">${c}</td><td><a href="https://iapps.courts.state.ny.us/nyscef/CaseSearch?TAB=name" target="_blank" rel="noopener">NYSCEF case search</a></td><td><a href="https://a836-acris.nyc.gov/CP/" target="_blank" rel="noopener">ACRIS</a> <span class="sub">deeds, mortgages, assignments</span></td><td><a href="https://hpdonline.nyc.gov/hpdonline/" target="_blank" rel="noopener">HPD Online</a> · <a href="https://zola.planning.nyc.gov/" target="_blank" rel="noopener">ZoLa</a></td></tr>`).join("")
   +`<tr><td class="pname">Citywide</td><td class="sub">All five boroughs</td><td colspan="3"><a href="https://www.nyc.gov/site/finance/property/lien-sale.page" target="_blank" rel="noopener">DOF tax lien sale</a> <span class="sub">who is on the list</span> · <a href="https://whoownswhat.justfix.org/" target="_blank" rel="noopener">Who Owns What</a> <span class="sub">landlord portfolios</span> · <a href="https://apps.dos.ny.gov/publicInquiry/" target="_blank" rel="noopener">NYS DOS</a> <span class="sub">who is behind an LLC</span> · <a href="https://banks.fdic.gov/bankfind-suite/bankfind" target="_blank" rel="noopener">FDIC BankFind</a> <span class="sub">lender health</span></td></tr>`;
})();

// ---------- the wall ----------
const WEND=WYEAR+"-12-31";
function wallMonths(){const out=[["P","TERM UP"]];const d=new Date(TODAY.getFullYear(),TODAY.getMonth(),1);
  while(true){const k=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");if(k>WEND.slice(0,7))break;out.push([k,d.toLocaleDateString("en-US",{month:"short"}).toUpperCase()+" "+String(d.getFullYear()).slice(2)]);d.setMonth(d.getMonth()+1)}return out}
let wallSrc="all",wallScale="usd",wallYaw=.7,wallHits=[],wallHover=null,wallT0=0,wallCounted=false;
function wallLeads(){return all().filter(d=>{const l=loanDue(d);if(!l||l.date>WEND)return false;if(wallSrc==="rec"&&d.tape)return false;if(wallSrc==="tape"&&!d.tape)return false;if(wallSrc==="dist"&&d.stage<1)return false;if(d.blanket)return false;return d.debt!=null&&d.debt>0})}
function slabColor(d){if(d.stage>=4)return "s4";if(d.stage===3)return "s3";if(d.stage===2)return "s2";if(d.stage===1)return "s1";return ""}
function renderWall(){
  const due=wallLeads();let tot=0,rec=0,est=0,gap=0;
  due.forEach(d=>{const v=d.debt*1e6;tot+=v;if(d.tape||d.fact)rec+=v;else est+=v;if(d.tape){const r=refi(d);if(r)gap+=r.gap}});
  $("#w-due").textContent="$"+Math.round(tot).toLocaleString();
  $("#w-sub").textContent=`term already up or due by 31 Dec ${WYEAR} · ${due.length.toLocaleString()} loans`;
  $("#w-gap").textContent="$"+Math.round(gap).toLocaleString();
  $("#w-gaplbl").textContent="CMBS refi gap at "+(RATE*100).toFixed(2)+"%";
  $("#w-split").textContent=`$${(rec/1e6).toFixed(0)}M with a reported maturity (CMBS tape, HUD, Fannie / Freddie) · $${(est/1e6).toFixed(0)}M recorded in ACRIS, due date estimated`;
  const mlab=Object.fromEntries(wallMonths());
  $("#w-filter").innerHTML=qtrFilter?`Call list set to ${esc(mlab[qtrFilter]||qtrFilter)} <button class="qchip" type="button" id="qclear">Clear</button>`:"Click a month to load it into the call list";
  if($("#qclear"))$("#qclear").onclick=()=>{qtrFilter="";renderWall();render()};
  const big=all().filter(d=>d.tape&&d.mat&&d.mat<=WEND).map(d=>({d,r:refi(d)})).filter(x=>x.r&&x.r.gap>0).sort((a,b)=>b.r.gap-a.r.gap).slice(0,6);
  $("#biggaps").innerHTML=big.map(({d,r})=>`<button type="button" data-id="${d.id}"><b class="num">${fmt(r.gap/1e6)}</b><span class="pname">${esc(d.name)}</span><span class="sub">${esc(d.county||"")} · due ${fdate(d.mat)}</span></button>`).join("")||'<span class="sub">No CMBS refi gaps at this rate among loans due by '+WYEAR+'.</span>';
  $("#biggaps").querySelectorAll("button").forEach(b=>b.onclick=()=>openCase(b.dataset.id));
  wallT0=performance.now();drawWall();
  if(!wallCounted){wallCounted=true;const el=$("#w-due"),t0=performance.now(),D=1300;
    if(!window.matchMedia("(prefers-reduced-motion: reduce)").matches){const step=()=>{const t=Math.min(1,(performance.now()-t0)/D),e=1-Math.pow(1-t,3);el.textContent="$"+Math.round(tot*e).toLocaleString();if(t<1)requestAnimationFrame(step)};step()}}
}
function cssv(n){return getComputedStyle(document.documentElement).getPropertyValue(n).trim()}
function niceTicks(mx){const raw=mx/4,p=Math.pow(10,Math.floor(Math.log10(raw))),s=[1,2,2.5,5,10].map(m=>m*p).find(v=>v>=raw)||raw;const out=[];for(let v=s;v<=mx*1.001;v+=s)out.push(v);return out}
function shade(hex,amt){const m=hex.replace("#","").match(/../g);if(!m)return hex;return "#"+m.map(h=>{let v=parseInt(h,16);v=amt>0?v+(255-v)*amt:v*(1+amt);return Math.round(Math.max(0,Math.min(255,v))).toString(16).padStart(2,"0")}).join("")}
function drawWall(){
  const cv=$("#wallcv");if(!cv||cv.offsetParent===null)return;
  const W=cv.clientWidth,Hh=cv.clientHeight,dpr=Math.min(2,window.devicePixelRatio||1);
  if(cv.width!==W*dpr||cv.height!==Hh*dpr){cv.width=W*dpr;cv.height=Hh*dpr}
  const g=cv.getContext("2d");g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,Hh);
  const C={ink:cssv("--ink"),muted:cssv("--muted"),line:cssv("--line"),panel:cssv("--panel"),slab:cssv("--slab"),top:cssv("--slab-top"),side:cssv("--slab-side"),s1:cssv("--s1"),s2:cssv("--s2"),s3:cssv("--s3"),s4:cssv("--s4")};
  const months=wallMonths(),leads=wallLeads(),B={};months.forEach(([k])=>B[k]=[]);
  leads.forEach(d=>{const k=monOf(d);if(B[k])B[k].push(d)});
  months.forEach(([k])=>B[k].sort((a,b)=>(b.debt||0)-(a.debt||0)));
  // many small loans per month: merge the smallest performing ones into one "other" slab so the canvas stays fast
  months.forEach(([k])=>{const L=B[k];if(L.length>140){const keep=L.filter((d,i)=>i<100||slabColor(d));const rest=L.filter((d,i)=>i>=100&&!slabColor(d));if(rest.length)keep.push({id:"rest-"+k,rest:true,n:rest.length,debt:rest.reduce((a,d)=>a+d.debt,0),stage:0,name:rest.length+" smaller loans"});B[k]=keep}});
  const dx=Math.round(24*wallYaw),dy=-Math.round(6+7*Math.abs(wallYaw));const adx=Math.abs(dx);
  const L=58+(dx<0?adx:0),R=40+(dx>0?adx:0),T=96,Bm=62,n=months.length,cw=(W-L-R)/n,bw=cw*.62,plotH=Hh-T-Bm;
  const val=d=>wallScale==="usd"?d.debt:(d.rest?d.n:1);
  const tots=months.map(([k])=>B[k].reduce((a,d)=>a+val(d),0));const mx=Math.max(...tots,1e-9);
  const maxN=Math.max(1,...months.map(([k])=>B[k].length));const minH=Math.min(wallScale==="usd"?1.2:2,plotH*.45/maxN);
  const need=k=>Math.max(...months.map(([m])=>B[m].reduce((a,d)=>a+Math.max(minH,k*val(d)),0)));
  let K=plotH/mx;if(need(K)>plotH){let lo=0,hi=K;for(let it=0;it<32;it++){const mid=(lo+hi)/2;if(need(mid)>plotH)hi=mid;else lo=mid}K=lo}
  const RM=window.matchMedia("(prefers-reduced-motion: reduce)").matches;const el=performance.now()-wallT0;
  const STAG=45,DUR=560;const towerE=i=>{if(RM)return 1;const t=Math.max(0,Math.min(1,(el-i*STAG)/DUR));return 1-Math.pow(1-t,3)};
  const done=RM||el>=(n-1)*STAG+DUR;
  g.font="11px "+cssv("--mono");g.textBaseline="middle";
  niceTicks(plotH/K).forEach(v=>{const y=T+plotH-K*v;g.strokeStyle=C.line;g.lineWidth=1;g.beginPath();g.moveTo(L,y);g.lineTo(W-R,y);g.lineTo(W-R+dx,y+dy);g.stroke();
    g.fillStyle=C.muted;g.textAlign="right";g.fillText(wallScale==="usd"?(v>=1000?"$"+(v/1000).toFixed(1)+"B":"$"+Math.round(v)+"M"):String(Math.round(v)),L-8-(dx<0?adx:0),y)});
  g.strokeStyle=C.muted;g.beginPath();g.moveTo(L,T+plotH);g.lineTo(L+dx,T+plotH+dy);g.lineTo(W-R+dx,T+plotH+dy);g.lineTo(W-R,T+plotH);g.closePath();g.stroke();
  const slab=(x,top,h,base,sc,est,hov)=>{g.globalAlpha=est&&!hov?.5:1;
    if(dx!==0||dy!==0){const sx=dx>0?x+bw:x;g.fillStyle=sc?shade(base,-.25):C.side;g.beginPath();g.moveTo(sx,top);g.lineTo(sx+dx,top+dy);g.lineTo(sx+dx,top+h+dy);g.lineTo(sx,top+h);g.closePath();g.fill();
      g.fillStyle=sc?shade(base,.18):C.top;g.beginPath();g.moveTo(x,top);g.lineTo(x+dx,top+dy);g.lineTo(x+bw+dx,top+dy);g.lineTo(x+bw,top);g.closePath();g.fill()}
    g.fillStyle=base;g.fillRect(x,top,bw,h);
    if(h>3){g.strokeStyle=hov?C.ink:C.panel;g.lineWidth=hov?1.4:.8;g.strokeRect(x+.4,top+.4,bw-.8,h-.8);if(h>9&&!sc){g.globalAlpha=(est&&!hov?.5:1)*.35;g.fillStyle=C.panel;for(let c=x+5;c<x+bw-4;c+=6)g.fillRect(c,top+3,1.6,h-6)}}
    g.globalAlpha=1};
  wallHits=[];let lifted=null;
  months.forEach(([k,lab],i)=>{
    const x=L+i*cw+(cw-bw)/2;let y=T+plotH;const sel=qtrFilter===k;const e=towerE(i);
    B[k].forEach(d=>{const h=Math.max(minH,K*val(d))*e;if(h<.2)return;const top=y-h;
      const sc=slabColor(d);const base=sc?C[sc]:C.slab;const est=!d.tape;
      if(wallHover===d.id&&done)lifted={x,top,h,base,sc,est};else slab(x,top,h,base,sc,est,false);
      wallHits.push({d,x0:Math.min(x,x+dx),x1:Math.max(x+bw,x+bw+dx),y0:top+Math.min(0,dy),y1:y,k});y=top});
    g.textAlign="center";g.fillStyle=sel?C.ink:C.muted;g.font=(sel?"bold ":"")+"11px "+cssv("--mono");
    const fit=(t,short)=>g.measureText(t).width<=cw-6?t:short;g.fillText(fit(lab,lab.split(" ")[0]),x+bw/2,T+plotH+18);
    const cnt=B[k].reduce((a,d)=>a+(d.rest?d.n:1),0);const tv=wallScale==="usd"?tots[i]:cnt;g.fillStyle=sel?C.ink:C.slab;g.font="bold 11px "+cssv("--mono");
    if(cnt)g.fillText(wallScale==="usd"?fmt(tv):fit(tv+" loans",String(tv)),x+bw/2,T+plotH+33);
    g.fillStyle=C.muted;g.font="10px "+cssv("--mono");if(cnt&&wallScale==="usd")g.fillText(fit(cnt+" loans",String(cnt)),x+bw/2,T+plotH+46);
    wallHits.push({month:k,x0:x-4,x1:x+bw+4,y0:T+plotH+8,y1:T+plotH+52});
    if(sel&&done){g.strokeStyle=C.ink;g.lineWidth=1.5;g.setLineDash([4,3]);g.strokeRect(Math.min(x,x+dx)-5,y-7+Math.min(0,dy),bw+adx+10,T+plotH-y+12);g.setLineDash([])}
  });
  if(lifted){const {x,top,h,base,sc,est}=lifted;g.save();g.shadowColor="rgba(0,0,0,.45)";g.shadowBlur=14;g.shadowOffsetY=6;g.translate(0,-7);slab(x,top,h,base,sc,est,true);g.restore()}
  if(done){
    const pool=leads.filter(d=>slabColor(d)&&monOf(d)).sort((a,b)=>b.debt-a.debt);
    const src=(pool.length>=3?pool:leads.slice().sort((a,b)=>b.debt-a.debt));const seen=new Set(),picks=[];
    for(const d of src){const m=monOf(d);if(seen.has(m))continue;seen.add(m);picks.push(d);if(picks.length===3)break}
    const mk=d=>{const m=monOf(d);return m==="P"?"0":m};picks.sort((a,b)=>mk(a)<mk(b)?-1:1);const slots=[.07,.40,.72];
    picks.forEach((d,i)=>{const h=wallHits.find(z=>z.d===d);if(!h)return;const ax=(h.x0+h.x1)/2,ay=h.y0+3;const tx=L+(W-L-R)*slots[i],ty=18+(i%2)*6;
      g.strokeStyle=C.slab;g.lineWidth=1;g.beginPath();g.moveTo(tx,ty+22);g.lineTo(tx,ty+30);g.lineTo(ax,Math.max(ty+30,ay-14));g.lineTo(ax,ay);g.stroke();
      g.fillStyle=C.slab;g.textAlign="left";g.font="italic 18px "+cssv("--hand");const nm=d.name.length>28?d.name.slice(0,27)+"…":d.name;g.fillText("#"+(i+1)+" "+nm,tx,ty);
      g.font="italic 14px "+cssv("--hand");const l=loanDue(d);g.fillText(fmt(d.debt)+(l?(l.est?", est. due ":", due ")+fmon(l.date):"")+" · "+STAGES[d.stage].n.toLowerCase(),tx,ty+16)})}
  if(!done)requestAnimationFrame(drawWall);
}
(function wireWall(){
  const cv=$("#wallcv"),tip=$("#wtip"),bx0=$("#wall3d");
  const at=e=>{const r=cv.getBoundingClientRect();const x=e.clientX-r.left,y=e.clientY-r.top;for(let i=wallHits.length-1;i>=0;i--){const h=wallHits[i];if(x>=h.x0&&x<=h.x1&&y>=h.y0&&y<=h.y1)return {h,x,y}}return null};
  let drag=null,moved=false;
  cv.addEventListener("mousemove",e=>{if(moved)return;const f=at(e);const id=f&&f.h.d?f.h.d.id:null;if(id!==wallHover){wallHover=id;drawWall()}
    if(f&&f.h.d){const d=f.h.d,l=loanDue(d);tip.hidden=false;tip.innerHTML=d.rest?`<b>${esc(d.name)}</b>${fmt(d.debt)} together · performing<br>Click the month to list them`:`<b>${esc(d.name)}</b>${esc(d.county||"")} · ${d.tape?"CMBS":"ACRIS"}<br>${fmt(d.debt)} · ${l?(l.est?"est. due ":"due ")+fmon(l.date):""}<br>${esc(STAGES[d.stage].n)}`;
      const bx=bx0.getBoundingClientRect();tip.style.left=Math.min(e.clientX-bx.left+bx0.scrollLeft+14,bx0.scrollWidth-270)+"px";tip.style.top=(e.clientY-bx.top+14)+"px"}
    else tip.hidden=true;cv.style.cursor=f?"pointer":"default"});
  cv.addEventListener("mouseleave",()=>{tip.hidden=true;if(wallHover){wallHover=null;drawWall()}});
  cv.addEventListener("click",e=>{if(moved)return;const f=at(e);if(!f)return;if(f.h.d&&!f.h.d.rest){openCase(f.h.d.id);return}
    qtrFilter=qtrFilter===(f.h.month||f.h.k)?"":(f.h.month||f.h.k);renderWall();render();if(qtrFilter)showTab("calls",true)});
  const seg=(id,set)=>$(id).querySelectorAll("button").forEach(b=>b.onclick=()=>{$(id).querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));set(b.dataset.v);renderWall()});
  seg("#w-src",v=>wallSrc=v);seg("#w-scale",v=>wallScale=v);
  cv.addEventListener("pointerdown",e=>{if(e.pointerType!=="mouse"||e.button!==0)return;drag={x:e.clientX,y0:wallYaw};moved=false});
  window.addEventListener("pointermove",e=>{if(!drag)return;const d=e.clientX-drag.x;if(Math.abs(d)>4){moved=true;tip.hidden=true;wallHover=null;cv.style.cursor="grabbing"}if(moved){wallYaw=Math.max(-1,Math.min(1,drag.y0+d/260));drawWall()}});
  window.addEventListener("pointerup",()=>{if(drag){drag=null;cv.style.cursor="";setTimeout(()=>moved=false,0)}});
  cv.addEventListener("dblclick",e=>{e.preventDefault();const from=wallYaw,t0=performance.now();const s=()=>{const t=Math.min(1,(performance.now()-t0)/350);wallYaw=from*(1-t);drawWall();if(t<1)requestAnimationFrame(s)};s()});
  let rz;window.addEventListener("resize",()=>{clearTimeout(rz);rz=setTimeout(drawWall,120)});
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>drawWall());
})();
$("#rates").innerHTML=(MKTRATE?`<button type="button" data-r="${MKTRATE}" aria-pressed="${MKTRATE===RATE}" title="10-yr Treasury ${MKT.dgs10.toFixed(2)}% on ${MKT.asof} (FRED) + ${MKT.spread.toFixed(2)}% multifamily lending spread">Market ${(MKTRATE*100).toFixed(2)}%</button>`:"")+RATES.map(r=>`<button type="button" data-r="${r}" aria-pressed="${r===RATE&&r!==MKTRATE}">${(r*100).toFixed(2)}%</button>`).join("");
$("#rates").querySelectorAll("button").forEach(b=>b.onclick=()=>{RATE=+b.dataset.r;$("#rates").querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",+x.dataset.r===RATE));renderWall();render();if(state.sel)select(state.sel)});

// ---------- backdrop ----------
function renderMacro(){
  const bx=$("#mdash");if(!bx||!MKT||!MKT.macro)return;
  const qid=/^(DRCRE|SUBLP|COMREP)/;
  const lab=(id,d)=>{const [y,m]=d.split("-").map(Number);return qid.test(id)?"Q"+(Math.floor((m-1)/3)+1)+" "+y:new Date(y,m-1,15).toLocaleDateString("en-US",{month:"short",year:"numeric"})};
  const val=(id,v)=>(id==="COMREPUSQ159N"&&v>0?"+":"")+v.toFixed(/SUBLP|URN|UR$/.test(id)?1:2)+"%";
  bx.innerHTML=MKT.macro.map((m,i)=>{const h=m.hist;if(!h||h.length<2)return "";let [ld,lv]=h[h.length-1];
    const yr=String(+ld.slice(0,4)-1)+ld.slice(4);const prev=[...h].reverse().find(x=>x[0]<=yr);let dv=prev?lv-prev[1]:null;
    const daily=m.id==="DGS10";if(daily){lv=MKT.dgs10;dv=MKT.dgs10-MKT.dgs10YearAgo}
    const W=240,H=54,vs=h.map(x=>x[1]),mn=Math.min(...vs,/SUBLP|COMREP/.test(m.id)?0:Infinity),mx=Math.max(...vs),sx=j=>j/(h.length-1)*W,sy=v=>H-4-(v-mn)/((mx-mn)||1)*(H-10);
    const zero=mn<0&&mx>0?`<line x1="0" x2="${W}" y1="${sy(0)}" y2="${sy(0)}" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 3"/>`:"";
    return `<div class="mtile"><h4>${esc(m.label)}</h4><div class="mv num">${val(m.id,lv)}</div><div class="md">${daily?esc(fdate(MKT.asof)):esc(lab(m.id,ld))}${dv!=null?` · ${dv>=0?"+":"−"}${Math.abs(dv).toFixed(2)} pts vs a year earlier`:""}</div>
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" data-i="${i}" role="img" aria-label="${esc(m.label)} since ${h[0][0].slice(0,4)}">${zero}<polyline fill="none" stroke="var(--accent)" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round" points="${h.map((x,j)=>sx(j).toFixed(1)+","+sy(x[1]).toFixed(1)).join(" ")}"/><line class="mx" x1="0" x2="0" y1="0" y2="${H}" stroke="var(--muted)" stroke-width="1" vector-effect="non-scaling-stroke" visibility="hidden"/></svg>
      <div class="mr">${esc(h[0][0].slice(0,4))} to now · hover the line</div><div class="mn">${esc(m.note)}</div></div>`}).join("");
  bx.querySelectorAll("svg[data-i]").forEach(sv=>{const m=MKT.macro[+sv.dataset.i],h=m.hist,rd=sv.parentNode.querySelector(".mr"),ln=sv.querySelector(".mx"),def=rd.textContent;
    sv.addEventListener("pointermove",e=>{const r=sv.getBoundingClientRect(),j=Math.round(Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*(h.length-1)),x=j/(h.length-1)*240;ln.setAttribute("x1",x);ln.setAttribute("x2",x);ln.setAttribute("visibility","visible");rd.textContent=lab(m.id,h[j][0])+": "+val(m.id,h[j][1])});
    sv.addEventListener("pointerleave",()=>{ln.setAttribute("visibility","hidden");rd.textContent=def})});
  $("#md-title").textContent=`Live market · FRED · pulled ${fdate(MKT.pulled||MKT.asof)}`;$("#mdwrap").hidden=false;
}
function renderFacts(){
  const S=Object.assign({},DATA.stats),n0=v=>Number(v).toLocaleString("en-US");
  S.estDue=0;S.estDueN=0;BLD.forEach(d=>{if(d.tape||d.fact||d.blanket||!d.amt)return;const l=loanDue(d);if(l&&l.est&&l.date<=WEND&&l.date>=TODAY.toISOString().slice(0,10)){S.estDue+=d.amt;S.estDueN++}});
  S.note=BLD.filter(d=>d.gs.some(g=>g.src==="note")).length;S.fdic=BLD.filter(d=>d.gs.some(g=>g.src==="fdic")).length;
  const tp=BLD.filter(d=>d.tape);S.tapeN=tp.length;S.tapeBal=tp.reduce((a,d)=>a+(d.bal||0),0);S.tapeDist=tp.filter(d=>d.stage>=1).length;
  const F=[[n0(DATA.meta.universe),"rental buildings with 5+ units in the five boroughs (co-ops, condos and public housing left out)"],
    [n0(S.rsUnits),`rent-stabilized units in ${n0(S.rsBldgs)} of those buildings, per DOF tax bills`],
    [n0(S.lien),"rental buildings on the 2025 tax lien sale lists"],
    [n0(S.aep),"buildings in HPD's Alternative Enforcement Program right now"],
    [n0(S.note),"buildings whose mortgage went to a non-bank buyer with no refinance in the last 4 years (likely note sales)"],[n0(S.fdic),"buildings with a Signature Bank loan the FDIC sold to its 2023 joint ventures"],
    [fmt(S.estDue/1e6),`of recorded mortgages likely to reset or come due by end of ${WYEAR} (${n0(S.estDueN)} loans, estimated)`],
    [n0(S.agency),"buildings with a Fannie Mae or Freddie Mac loan on record"],
    S.tapeN?[n0(S.tapeN),`NYC multifamily loans on CMBS tapes (${fmt(S.tapeBal/1e6)}); ${n0(S.tapeDist)} delinquent or in special servicing`]:["–","CMBS loan tapes not loaded in this build"]];
  $("#facts").innerHTML=F.map(([v,k])=>`<div><div class="v num">${esc(v)}</div><div class="k">${esc(k)}</div></div>`).join("");
  const L=(DATA.lenders||[]).slice(0,15);
  $("#banks").innerHTML=`<thead><tr><th>Lender (as recorded)</th><th class="r">Buildings</th><th class="r">Recorded $</th><th class="r">Assets</th><th class="r">Noncurrent</th><th class="r">Multifamily / capital</th><th class="r">CRE / capital</th><th>Note</th></tr></thead><tbody>`+L.map(([k,nb,amt])=>{const b=BANKS[k]||{};return `<tr><td>${esc(pretty(k))}${b.name&&b.name.toUpperCase()!==k?`<div class="sub">${esc(b.name)}</div>`:""}</td><td class="r num">${n0(nb)}</td><td class="r num">${fmt(amt/1e6)}</td><td class="r num">${b.assets?fmtA(b.assets):"–"}</td><td class="r num">${b.nc!=null?b.nc.toFixed(2)+"%":"–"}</td><td class="r num">${b.mfcap!=null?b.mfcap+"%":"–"}</td><td class="r num">${b.crecap!=null?b.crecap+"%":"–"}</td><td class="sub" style="white-space:normal">${b.failed?esc(b.failed):[b.via?esc(b.via.replace(/ \(FDIC\)/g,"")):"",b.crecap>=300?"CRE "+b.crecap+"% of capital, above the 300% guideline":""].filter(Boolean).join(". ")}</td></tr>`}).join("")+`</tbody><caption class="sub" style="caption-side:bottom;text-align:left;padding-top:6px">Open mortgages recorded in ACRIS on the buildings above, grouped by the lender named on the latest financing. Bank figures: latest FDIC call report.</caption>`;
  if(MKT){const md=fdate(MKT.asof),bp=Math.round((MKT.dgs10-MKT.dgs10YearAgo)*100);
    const f=$("#mkt-fact");f.hidden=false;f.innerHTML=`<span class="v num">${MKT.dgs10.toFixed(2)}%</span>10-year Treasury on ${md} (FRED), ${bp>=0?"up":"down"} ${Math.abs(bp)} bp from a year earlier. 5-year ${MKT.dgs5.toFixed(2)}%, SOFR ${MKT.sofr.toFixed(2)}%. Add a ${MKT.spread.toFixed(2)}% multifamily lending spread and a refinance today costs about ${(MKTRATE*100).toFixed(2)}%.`;
    const k=$("#sk-rate");if(k)k.innerHTML=`Market refi rate <b>${(MKTRATE*100).toFixed(2)}%</b> · 10-yr ${MKT.dgs10.toFixed(2)}% + ${MKT.spread.toFixed(2)}% · FRED ${md}${daysAgo(MKT.asof)>10?' · <span style="color:var(--warn)">stale: run refresh_nyc.py --only fred</span>':""}`}
}
function renderMethod(){
  const m=DATA.meta,S=DATA.stats;
  $("#method-notes").innerHTML=`<div><h3>How this works</h3><ul>
    <li><b>Which buildings.</b> Every rental building with 5+ residential units in all five boroughs from NYC Planning's MapPLUTO ${esc(String(m.pluto||"").replace(/^MapPLUTO\s*/,""))} (building classes C, D and S; co-ops C6, C8, D0, D4, condos and city- or publicly owned lots left out): ${Number(m.universe).toLocaleString()} buildings. This page carries the ${Number(DATA.rows.length).toLocaleString()} that show any distress signal, have a loan likely to reset or come due by ${HYEAR}, carry a Fannie Mae, Freddie Mac or CMBS loan, or sit on a CMBS tape. The rest are counted in the Neighborhoods tab.</li>
    <li><b>Fit</b> (0 to 100) checks borough, unit count, loan size and rent-regulation preference against your buy box, plus owner size. <b>Distress</b> (0 to 100) starts from the stage and adds points for every signal below, with a bonus when two or more hard signals stack. <b>Sell likelihood</b> (0 to 100) starts at 30 and moves with ownership: a long hold, a small or out-of-state owner, an estate or family trust, a mostly rent-stabilized building, a management burden or a sold note raise it; an institutional or nonprofit owner or a recent purchase lowers it. <b>Priority</b> blends all three: 35% fit, 30% distress, 35% sell likelihood.</li>
    <li><b>Stages.</b> 1: on the DOF tax lien sale list (non-water), seriously behind on property tax and city charges (see Signals), in HPD's AEP, under a vacate order, or a federal tax lien recorded. 2: CMBS special servicing, or in the last 3 years the mortgage was assigned to a non-bank buyer with no refinance within 30 days (a likely note sale). Assignments to trustees, securitization vehicles, Fannie Mae or Freddie Mac, and JPMorgan's takeover of First Republic are left out; Signature Bank loans the FDIC sold in 2023 to its joint ventures are a softer signal of their own. 3: CMBS matured or past maturity, a HUD / agency loan still active past its reported maturity date, or the estimated loan term ran out in the last 3 years and the building also owes property tax, has a sold note or a federal tax lien. 4 to 6: CMBS workout codes for foreclosure and REO, or a referee's deed recorded in ACRIS in the last 2 years.</li>
    <li><b>Signals, all from public records.</b> DOF tax lien sale lists (2025 cycle). DOF past-due property tax and city charges of $1,000 or more from the newest quarterly balance file: a hard signal when the oldest bill is more than a year late and the balance is at least $10,000 and $1,000 a unit. J-51 and 421-a tax breaks from the DOF exemption file, flagged when the last year falls inside the look-ahead window; the file has no end date, so the last year is the start year plus the number of years and is marked estimated. DOB permits issued in the last three years are shown on each building but do not move any score. HPD open B and C violations, violations opened in the last 12 months, Alternative Enforcement Program, vacate orders, pending housing litigation (comprehensive, harassment, heat and hot water), speculation watch list. DOB / ECB balances due. Marshal residential evictions in the last 12 months. ACRIS deeds, mortgages, consolidations, assignments, satisfactions, federal tax liens and judgments since 2003, through ${fdate(m.acrisThrough)}. Rent-stabilized unit counts from DOF tax bills (JustFix rentstab_v2). Owner contacts from HPD registrations. Market values from the DOF FY${m.rollYear||2027} final roll. All pulled ${fdate(m.built)} by refresh_nyc.py.</li>
    <li><b>Loans.</b> The open loan is the latest financing recorded after the last deed. A consolidation (CEMA) states the whole balance, so it is used when present; otherwise that day's mortgages are added up. A satisfaction recorded later marks the loan paid. If any of those documents covers several lots, the amount is a blanket loan and the building isn't counted on the Wall. An assignment to Fannie Mae or Freddie Mac marks an agency loan; to a trust with commercial mortgage pass-through certificates, a CMBS loan.</li>
    <li><b>What is estimated.</b> ACRIS shows no term, so the due date is the recorded date plus an assumed term: 5 years for a bank (most NYC bank multifamily loans reset their rate or mature at year 5), 10 for Fannie Mae, Freddie Mac, a CMBS conduit, an insurer or CPC, 3 for a private lender or debt fund. You can force one term in the filters. Loans whose estimated term ran out more than 3 years ago are treated as extended, not past due.</li>
    <li><b>CMBS tapes.</b> ${DATA.meta.trusts?`The newest monthly loan tape (SEC Form ABS-EE) from each of ${DATA.meta.trusts} CMBS trusts, pulled ${fdate(DATA.meta.tapesPulled)}: loans with a multifamily or mixed-use property in the five boroughs, matched to a tax lot with NYC Planning's GeoSearch. Refi gap = balance minus the loan the latest NOI supports at the chosen rate, a 30-year amortization and 1.25x DSCR.`:"Not loaded in this build: run cmbs_tapes.py (it needs a contact line in .sec_user_agent), then build_page.py."}</li>
    <li><b>Lender health.</b> Banks are matched to the FDIC by name and shown with their latest call report: noncurrent loans, Tier 1 leverage, and multifamily and total CRE loans as a share of Tier 1 capital (regulators look harder above 300% CRE). Signature Bank failed in March 2023 and First Republic in May 2023; their loans are flagged.</li>
    <li><b>Reported vs estimated maturities.</b> ACRIS records when a mortgage was signed, not when it is due. Where a loan-level filing exists, the page uses its real maturity and tags it <span class="tag rep">Reported</span>: CMBS loans from the monthly SEC loan tapes, FHA-insured loans from HUD's monthly Active Multifamily Insured Mortgages file (${Number((DATA.facts||{}).n||0).toLocaleString()} buildings here, matched by street address), and Fannie Mae (DUS Disclose) or Freddie Mac (K-Deal) loans once their loan files are added. Every other loan is a bank or private balance-sheet loan with no public maturity; its date is the recording date plus a typical term for that lender type and is tagged <span class="tag est">Estimated</span>. A HUD or agency loan still listed as active after its reported maturity date counts as stage 3.</li>
    <li><b>Property photos.</b> ${Number(Object.keys(DATA.aer||{}).length).toLocaleString()} buildings (every one at stage 1 or worse, plus the top 1,500 by priority) carry an aerial photo from New York State's orthoimagery (NYS GIS Program Office, 2024 flight, about 30 cm a pixel), saved with this page because live Google maps don't load inside claude.ai. Each case also links to Google Maps satellite and Street View; opened outside claude.ai, the case file can show the live Google satellite and map views too.</li>
    <li><b>Owner type.</b> Buildings are grouped by the HPD head officer or registered owner (or the MapPLUTO owner name when there is no registration). 1 to 3 buildings: small owner; 4 to 49: mid-size; 50+ or a market value over $40M: institutional. HDFC and nonprofit names are flagged separately.</li>
    <li><b>What is not covered.</b> Foreclosure filings (lis pendens) are with the County Clerk and on NYSCEF, not in ACRIS, so stage 4 comes only from CMBS tapes and your own leads: tick "Foreclosure filed" on a case after checking NYSCEF. Phone numbers are not public.</li>
    <li>Pipeline notes, call logs and added leads are saved with this page and shared with anyone you give edit access. Your buy box stays in your own browser.</li></ul></div>
    <div><h3>Coming next</h3><ul><li>A monthly refresh so new lien-list notices, HPD actions, note sales and CMBS delinquencies show up in What's new.</li><li>A weekly pull of new commercial foreclosure filings from NYSCEF.</li><li>Not investment advice. Verify every fact against ACRIS, HPD, the court docket or the servicer before acting.</li></ul></div>`;
}

// ---------- call log (Converting tab) ----------
let clEdit=null;
const OKIND={open:"good",uw:"good",later:"mid",vm:"mid",na:"mid",no:"bad",wrong:"bad"};
function leadLabel(d){return d.name+" · "+(d.cd?cdName(d.cd):d.county||"")}
function fillCallForm(){$("#cl-out").innerHTML=OUTC.map(([k,l])=>`<option value="${k}">${l}</option>`).join("");
  const pool=all().filter(d=>d.stage>=1||T(d.id).status||d.custom).concat(all().map(d=>({d,s:scores(d)})).sort((a,b)=>b.s.prio-a.s.prio).slice(0,600).map(x=>x.d));
  $("#cl-list").innerHTML=[...new Set(pool)].map(d=>`<option value="${esc(leadLabel(d))}"></option>`).join("")}
function openCallForm(id,idx,pre){
  if(!db||!canWrite){$("#cl-hint").textContent=db?"You have view access only, so calls can't be saved.":"Open this page signed in to claude.ai to save calls.";showTab("converting",true);return}
  showTab("converting",true);fillCallForm();const f=$("#cl-form");f.hidden=false;$("#cl-msg").textContent="";$("#cl-msg").className="msg";
  const today=new Date();const iso=new Date(today.getTime()-today.getTimezoneOffset()*6e4).toISOString().slice(0,10);
  clEdit=null;$("#cl-lead").value="";$("#cl-out").value="na";$("#cl-date").value=iso;$("#cl-who").value="";$("#cl-phone").value="";$("#cl-notes").value="";$("#cl-next").value="";
  if(id){const d=BYID[id]||all().find(x=>x.id===id);if(d)$("#cl-lead").value=leadLabel(d);
    if(idx!=null){const o=(T(id).outcomes||[])[idx];if(o){clEdit={id,idx};$("#cl-out").value=o.o;$("#cl-date").value=new Date(o.at).toISOString().slice(0,10);$("#cl-who").value=o.who||"";$("#cl-phone").value=o.phone||"";$("#cl-notes").value=o.note||""}}
    $("#cl-next").value=T(id).next||""}
  if(pre&&!clEdit)$("#cl-out").value=pre;
  $("#cl-save").textContent=clEdit?"Save changes":"Save call";(id?$("#cl-notes"):$("#cl-lead")).focus();f.scrollIntoView({block:"nearest"});
}
async function saveCall(e){
  e.preventDefault();const msg=$("#cl-msg");msg.className="msg";
  const txt=$("#cl-lead").value.trim();const d=all().find(x=>leadLabel(x)===txt)||all().find(x=>x.name.toLowerCase()===txt.toLowerCase());
  if(!d){msg.className="msg err";msg.textContent="Pick the building from the list as you type, so the call attaches to the right lead.";return}
  const date=$("#cl-date").value;if(!date){msg.className="msg err";msg.textContent="Add the date you called.";return}
  const o=$("#cl-out").value;const at=new Date(date+"T12:00:00").getTime();
  const entry={o,at,by:me||null,note:$("#cl-notes").value.trim(),who:$("#cl-who").value.trim(),phone:$("#cl-phone").value.trim()};
  const cur=T(d.id);let outs=(cur.outcomes||[]).slice();
  if(clEdit&&clEdit.id===d.id){outs[clEdit.idx]=Object.assign({},outs[clEdit.idx],entry,{by:outs[clEdit.idx].by||me||null})}
  else{if(clEdit){const old=T(clEdit.id);const oo=(old.outcomes||[]).slice();oo.splice(clEdit.idx,1);await db.doc("tracker/"+clEdit.id).set(Object.assign({},old,{outcomes:oo,updatedAt:Date.now()}));tracker[clEdit.id]=Object.assign({},old,{outcomes:oo})}outs.push(entry)}
  outs.sort((a,b)=>a.at-b.at);outs=outs.slice(-100);
  const map={open:"In talks",uw:"Offer out",no:"Pass",wrong:"Researching",na:"Contacted",vm:"Contacted",later:"Contacted"};
  const last=outs[outs.length-1].o;const nst=map[last]==="Pass"?"Pass":(cur.status&&STAT.indexOf(cur.status)>STAT.indexOf(map[last])?cur.status:map[last]);
  const body=Object.assign({},cur,{outcomes:outs,status:nst,updatedAt:Date.now(),by:me||null});const nx=$("#cl-next").value;if(nx)body.next=nx;
  $("#cl-save").disabled=true;
  try{await db.doc("tracker/"+d.id).set(body);tracker[d.id]=body;msg.textContent="Saved";$("#cl-form").hidden=true;clEdit=null;render();renderLearn();if(state.sel===d.id)select(d.id)}
  catch(err){msg.className="msg err";if(err&&err.code==="invalid_argument"){canWrite=false;msg.textContent="You have view access only, so this can't be saved."}else msg.textContent="Couldn't save. Try again in a moment."}
  finally{$("#cl-save").disabled=false}
}
async function deleteCall(id,idx,btn){
  if(btn.dataset.confirm!=="1"){btn.dataset.confirm="1";btn.textContent="Confirm";setTimeout(()=>{btn.dataset.confirm="";btn.textContent="Delete"},3000);return}
  const cur=T(id);const outs=(cur.outcomes||[]).slice();outs.splice(idx,1);const body=Object.assign({},cur,{outcomes:outs,updatedAt:Date.now()});
  try{await db.doc("tracker/"+id).set(body);tracker[id]=body;render();renderLearn()}catch(e){}
}
function renderCallLog(){
  const tb=$("#cl-rows");if(!tb)return;const q=($("#cl-q").value||"").toLowerCase();
  const rows=[];Object.keys(tracker).forEach(id=>{const d=BYID[id]||all().find(x=>x.id===id);if(!d)return;(T(id).outcomes||[]).forEach((o,idx)=>rows.push({d,o,idx}))});
  rows.sort((a,b)=>b.o.at-a.o.at);
  const f=rows.filter(r=>!q||(r.d.name+" "+r.d.addr+" "+(r.o.note||"")+" "+(r.o.who||"")).toLowerCase().includes(q));const can=db&&canWrite;
  tb.innerHTML=f.length?f.map(({d,o,idx})=>`<tr><td class="num" style="white-space:nowrap">${fdate(new Date(o.at).toISOString().slice(0,10))}</td><td><button class="linkbtn" type="button" data-case="${d.id}">${esc(d.name)}</button><div class="sub">${esc(d.addr)}</div></td><td><span class="ochip ${OKIND[o.o]||"mid"}">${esc(OUTL[o.o]||o.o)}</span></td><td>${esc(o.who||"")}${o.phone?`<div class="sub">${esc(o.phone)}</div>`:""}</td><td class="note">${o.note?esc(o.note):'<span class="sub">No notes</span>'}</td><td class="act">${can?`<button type="button" data-edit="${d.id}" data-i="${idx}">Edit</button><button type="button" data-del="${d.id}" data-i="${idx}">Delete</button>`:""}</td></tr>`).join("")
    :`<tr><td colspan="6" class="sub" style="padding:18px 12px">${rows.length?"No calls match that search.":"No calls logged yet. Press Called after you hang up and write down what happened."}</td></tr>`;
  tb.querySelectorAll("[data-case]").forEach(b=>b.onclick=()=>openCase(b.dataset.case));
  tb.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>openCallForm(b.dataset.edit,+b.dataset.i));
  tb.querySelectorAll("[data-del]").forEach(b=>b.onclick=()=>deleteCall(b.dataset.del,+b.dataset.i,b));
  $("#cl-open").disabled=!can;
  $("#cl-hint").textContent=!db?"Open this page signed in to claude.ai to log calls.":!canWrite?"You have view access only, so calls can't be saved.":"Log a call you made: who, how it went, and your notes.";
}
function renderLearn(){
  renderCallLog();const el=$("#learn");if(!el)return;
  const rows=Object.keys(tracker).map(id=>({d:BYID[id]||all().find(x=>x.id===id),o:T(id).outcomes||[]})).filter(x=>x.d&&x.o.length);
  const dials=rows.reduce((a,x)=>a+x.o.length,0),leads=rows.length;const conv=rows.filter(x=>x.o.some(o=>o.o==="open"||o.o==="uw"));
  if(!leads){el.innerHTML=`<p class="sub" style="margin:0">No calls logged yet. Use the outcome buttons on any case. After about 50 dials, this panel shows which signals actually produce conversations, and the score can be reweighted to match.</p>`;return}
  const feats=[["Small owner",d=>d.otype==="mom"],["Mid-size owner",d=>d.otype==="reg"],["Institutional",d=>d.otype==="inst"],["Mostly rent-stabilized",d=>d.rsShare>=.5],["Free market",d=>!d.rsu],["Held 10+ years",d=>(d.lw||[]).some(w=>/Owner since|long hold/.test(w))],["Out-of-state owner",d=>d.reg&&d.reg[2]],["Estate or family trust",d=>!!famOwner(d.owner)],["Tax lien list",d=>!!d.lien],["HPD AEP / vacate / litigation",d=>!!(d.aep||d.vac||d.lit)],["Note sold",d=>d.gs.some(g=>g.src==="note")],["Loan due within 12 months",d=>{const l=loanDue(d);return l&&monthsTo(l.date)<=12}],["Sell likelihood 60+",d=>d.L>=60],["Sell likelihood under 40",d=>d.L<40]];
  const tr=feats.map(([n,f])=>{const g=rows.filter(x=>f(x.d));const c=g.filter(x=>x.o.some(o=>o.o==="open"||o.o==="uw")).length;return `<tr><td>${n}</td><td class="r num">${g.length}</td><td class="r num">${c}</td><td class="r num">${g.length?Math.round(c/g.length*100)+"%":"n/a"}</td></tr>`}).join("");
  const oc={};rows.forEach(x=>x.o.forEach(o=>oc[o.o]=(oc[o.o]||0)+1));
  el.innerHTML=`<div class="frow" style="gap:18px;margin-bottom:8px"><span><b class="num">${dials}</b> calls logged</span><span><b class="num">${leads}</b> buildings touched</span><span><b class="num">${conv.length}</b> conversations (${Math.round(conv.length/leads*100)}%)</span>${OUTC.map(([k,l])=>oc[k]?`<span class="sub">${l}: ${oc[k]}</span>`:"").join("")}</div>
  <div class="tablewrap"><table style="min-width:0"><thead><tr><th>Building or owner trait</th><th class="r">Called</th><th class="r">Conversations</th><th class="r">Hit rate</th></tr></thead><tbody>${tr}</tbody></table></div>
  <p class="sub" style="margin:8px 0 0">${dials<50?"Early read: "+(50-dials)+" more calls before these rates mean much.":"Enough calls to reweight. Traits with the highest hit rate should carry more of the score."}</p>`;
}
$("#cl-open").onclick=()=>openCallForm(null);
$("#cl-cancel").onclick=()=>{$("#cl-form").hidden=true;clEdit=null};
$("#cl-form").addEventListener("submit",saveCall);
$("#cl-q").addEventListener("input",renderCallLog);

// ---------- tabs ----------
const TABS=["skyline","wall","counties","calls","case","converting","new","backdrop","playbook","method"];
function showTab(t,push){if(!TABS.includes(t))t="skyline";
  document.querySelectorAll(".tabpanel").forEach(p=>p.hidden=p.dataset.tab!==t);
  document.querySelectorAll(".tabs a").forEach(a=>{if(a.getAttribute("href")==="#"+t)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current")});
  if(push&&location.hash!=="#"+t){try{history.replaceState(null,"","#"+t)}catch(e){location.hash=t}}
  if(t==="wall")requestAnimationFrame(()=>drawWall());
  window.scrollTo({top:0});
}
window.addEventListener("hashchange",()=>showTab(location.hash.slice(1)));
function openCase(id){select(id);showTab("case",true);requestAnimationFrame(()=>{const c=$("#case");if(c)c.scrollIntoView({block:"start"})});const p=pinXYof(BYID[id]);if(p)centerOn(p[0],p[1],4)}

// ---------- boot ----------
TERMPICK=store.get("nyc-term","auto");if(![3,5,7,10,"auto"].includes(TERMPICK))TERMPICK="auto";$("#f-term").value=String(TERMPICK);
buildAll();
$("#t-count").textContent=BLD.length.toLocaleString();
$("#t-recs").textContent=BLD.filter(d=>d.hard>0).length.toLocaleString();
$("#t-lp").textContent=BLD.filter(d=>d.tape&&d.stage>=1).length.toLocaleString();
$("#w-dateline").textContent=`ACRIS through ${fdate(DATA.meta.acrisThrough)} · HPD, DOF and DOB open data · ${DATA.meta.trusts?DATA.meta.trusts+" CMBS loan tapes read · ":""}FDIC · FRED · built ${fdate(DATA.meta.built)}`;
fillForm();renderBox();drawMap();renderWall();renderMacro();renderFacts();renderMethod();renderLearn();
state.sel=all().map(d=>({d,s:scores(d)})).sort((a,b)=>b.s.prio-a.s.prio)[0].d.id;
select(state.sel);
showTab(location.hash.slice(1));
(async()=>{
  // Inside claude.ai the call log is shared with the team. Anywhere else (a local copy), or if the shared
  // store isn't switched on, it is kept in this browser so calls can still be logged.
  let dbns=null;
  if(window.claude&&window.claude.use){
    try{const [d,user]=await Promise.all([claude.use("db"),claude.use("user")]);dbns=d;
      if(user){me=await user.id();const cw=await user.can("data.write");if(cw===false)canWrite=false}}catch(e){}
  }
  if(!dbns){dbns=localDB();canWrite=true}
  db=dbns;
  db.collection("tracker").onSnapshot(snap=>{const t={};snap.docs.forEach(d=>{t[d.id]=d.data()});tracker=t;render();renderLearn()},()=>{});
  db.collection("leads").onSnapshot(snap=>{custom=snap.docs.map(d=>toLead(d.id,d.data()));custom.forEach(d=>BYID[d.id]=d);drawMap();
    if(state.sel&&(BYID[state.sel]))select(state.sel)},()=>{});
  select(state.sel);
})();
