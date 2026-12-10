
// ---------- 3D distress skyline ----------
// Hand-rolled perspective renderer on a 2D canvas: no libraries, no map tiles, works offline and inside a claude.ai artifact.
(()=>{
const cv=$("#skycv"),panel=$("#tab-skyline");if(!cv||!panel)return;
const g=cv.getContext("2d"),hcv=$("#sk-hist"),hg=hcv.getContext("2d");
// world units: 1 = 50 m, so the five boroughs span about 900 units
const LAT0=40.70,LNG0=-73.95,KX=111.32*Math.cos(LAT0*Math.PI/180)*20,KZ=110.57*20;
const W2=(lat,lng)=>[(lng-LNG0)*KX,(lat-LAT0)*KZ];
const HOME={tx:-10,tz:10,yaw:-0.5,pitch:0.95,D:1150};
const cam={...HOME};
const CAP=2200; // columns drawn at once; the rest of the Call List stays in the list
let CX=0,W=0,H=0,F=0,dpr=1,anim=null,hover=null,drag=null,items=[],full=[],picks=[],dirty=true,mode="debt",playing=0,lastStep=0,needHist=true,total=0;
const P2=Math.PI*2,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const MONTHS=[];{let y=TODAY.getFullYear(),m=TODAY.getMonth()-12;while(m<0){m+=12;y--}while(y<HYEAR||(y===HYEAR&&m<=11)){MONTHS.push(y+"-"+String(m+1).padStart(2,"0"));m++;if(m>11){m=0;y++}}}
const mlabel=k=>new Date(k+"-15T12:00:00").toLocaleDateString("en-US",{month:"short",year:"numeric"});
let tIdx=Math.max(0,MONTHS.indexOf(WYEAR+"-12"));
const slider=$("#sk-t");slider.max=MONTHS.length-1;slider.value=tIdx;
let COL=null,GLOW=null;
function colours(){
  const css=getComputedStyle(document.documentElement);
  const rgb=v=>{v=String(v).trim();const m=v.match(/^var\((--[\w-]+)\)$/);if(m)v=css.getPropertyValue(m[1]).trim();const n=parseInt(v.replace("#",""),16);return [n>>16&255,n>>8&255,n&255]};
  COL={};GLOW={};
  Object.keys(STAGES).forEach(k=>{const c=rgb(STAGES[k].c);COL[k]={c,top:`rgb(${c})`,a:`rgb(${c.map(x=>x*.66|0)})`,b:`rgb(${c.map(x=>x*.42|0)})`};
    const s=document.createElement("canvas");s.width=s.height=64;const x=s.getContext("2d");const gr=x.createRadialGradient(32,32,0,32,32,32);
    gr.addColorStop(0,`rgba(${c},.95)`);gr.addColorStop(.25,`rgba(${c},.35)`);gr.addColorStop(1,`rgba(${c},0)`);x.fillStyle=gr;x.fillRect(0,0,64,64);GLOW[k]=s});
  COL.land=css.getPropertyValue("--land").trim()||"#13242b";
}
function rebuild(){
  let v;try{v=visible()}catch(e){v=all()}
  const S=v.filter(d=>d.lat&&isFinite(d.lat)&&isFinite(d.lng)).map(d=>({d,s:scores(d)}));total=S.length;
  S.sort((a,b)=>(b.d.stage>=1)-(a.d.stage>=1)||b.s.prio-a.s.prio);
  const mk=({d,s})=>{const [x,z]=W2(d.lat,d.lng);const ld=loanDue(d);return {d,x,z,due:ld?ld.date.slice(0,7):"",est:ld&&ld.est,debt:+d.debt||0,prio:s.prio,stage:d.stage}};
  full=S.map(mk);items=full.slice(0,CAP);
  dirty=false;needHist=true;hud();list();
}
const zk=()=>clamp(cam.D/800,.22,1);
const HCAP=130,capH=h=>h<=HCAP?h:HCAP+28*Math.log(h/HCAP);
const rawDebtH=it=>it.debt>0?5+Math.sqrt(it.debt)*9:0;
const heightOf=it=>(mode==="debt"?capH(rawDebtH(it)):4+Math.pow(it.prio/100,2.2)*170)*zk();
const isLit=it=>it.stage>=1||(it.due&&it.due<=MONTHS[tIdx]);
let cy_,sy_,cp_,sp_;
function camPrep(){cy_=Math.cos(cam.yaw);sy_=Math.sin(cam.yaw);cp_=Math.cos(cam.pitch);sp_=Math.sin(cam.pitch)}
function rot(x,z){const dx=x-cam.tx,dz=z-cam.tz;return [dx*cy_-dz*sy_,dx*sy_+dz*cy_]}
function proj(x,y,z){const [x1,z1]=rot(x,z);const cz=cam.D+z1*cp_-y*sp_;if(cz<2)return null;const cyv=y*cp_+z1*sp_;return [CX+x1*F/cz,H*.56-cyv*F/cz,cz]}
function fly(to,dur=950){anim={from:{...cam},to:{...cam,...to},t0:performance.now(),dur}}
const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
const PLACES=[["Manhattan",40.785,-73.968],["Bronx",40.852,-73.872],["Brooklyn",40.645,-73.945],["Queens",40.715,-73.81],["Staten Island",40.58,-74.15]];
const CDW=Object.entries(GEO).map(([cd,rings])=>[+cd,rings.map(r=>r.map(p=>W2(p[0],p[1])))]);
function ringPath(r,y){let ok=false;g.beginPath();for(let i=0;i<r.length;i++){const q=proj(r[i][0],y,r[i][1]);if(!q)continue;if(!ok){g.moveTo(q[0],q[1]);ok=true}else g.lineTo(q[0],q[1])}g.closePath();return ok}
function draw(now){
  camPrep();CX=drawer.hidden?W/2:Math.max(160,(W-drawer.offsetWidth)/2);
  g.setTransform(dpr,0,0,dpr,0,0);
  const bg=g.createRadialGradient(W*.5,H*.42,0,W*.5,H*.5,Math.max(W,H)*.75);bg.addColorStop(0,"#0f1d24");bg.addColorStop(1,"#05090b");g.fillStyle=bg;g.fillRect(0,0,W,H);
  g.lineWidth=1;g.strokeStyle="rgba(127,214,230,.07)";
  for(let lat=40.48;lat<=40.94;lat+=.02){g.beginPath();let f=1;for(let lng=-74.28;lng<=-73.68;lng+=.02){const [x,z]=W2(lat,lng);const q=proj(x,-14,z);if(!q)continue;f?g.moveTo(q[0],q[1]):g.lineTo(q[0],q[1]);f=0}g.stroke()}
  for(let lng=-74.28;lng<=-73.68;lng+=.02){g.beginPath();let f=1;for(let lat=40.48;lat<=40.94;lat+=.02){const [x,z]=W2(lat,lng);const q=proj(x,-14,z);if(!q)continue;f?g.moveTo(q[0],q[1]):g.lineTo(q[0],q[1]);f=0}g.stroke()}
  g.fillStyle="#081216";g.strokeStyle="rgba(127,214,230,.22)";g.lineWidth=1;
  CDW.forEach(([,rs])=>rs.forEach(r=>{if(ringPath(r,-9)){g.fill();g.stroke()}}));
  const selD=state.sel&&BYID[state.sel],selC=selD&&selD.cd;
  CDW.forEach(([cd,rs])=>{const on=cd===selC;
    rs.forEach(r=>{if(!ringPath(r,0))return;g.fillStyle=on?"#1c3a44":COL.land;g.fill();g.strokeStyle=on?"rgba(127,214,230,.9)":"rgba(127,214,230,.28)";g.lineWidth=on?1.6:.7;g.stroke()})});
  g.font="600 10.5px 'Courier Prime',monospace";g.textAlign="center";
  PLACES.forEach(([n,la,ln])=>{const [x,z]=W2(la,ln);const q=proj(x,0,z);if(!q)return;g.fillStyle="rgba(232,238,240,.42)";g.fillText(n.toUpperCase(),q[0],q[1]+14)});
  const hs=clamp(cam.D/520,.35,2.4),camZ=-cam.D*cp_;
  const vis=[];
  for(const it of items){const [x1,z1]=rot(it.x,it.z);const cz=cam.D+z1*cp_;if(cz<4)continue;it._x1=x1;it._z1=z1;it._cz=cz;vis.push(it)}
  vis.sort((a,b)=>b._cz-a._cz);
  picks=[];const pulse=.55+.45*Math.sin(now/380);const glows=[];
  for(const it of vis){
    const h=heightOf(it),lit=isLit(it),C=COL[it.stage]||COL[0],hl=it.d.id===hover||it.d.id===state.sel;
    if(h<=0){const q=proj(it.x,0,it.z);if(!q)continue;const r=clamp(F/q[2]*1.3,1,4);
      g.fillStyle=lit?`rgba(${C.c},.75)`:"rgba(127,214,230,.32)";g.beginPath();g.arc(q[0],q[1],hl?r+2:r,0,P2);g.fill();
      if(hl){g.strokeStyle="#fff";g.lineWidth=1.2;g.stroke()}
      picks.push([it,q[0]-r-3,q[1]-r-3,q[0]+r+3,q[1]+r+3]);continue}
    const xs=[it.x-hs,it.x+hs],zs=[it.z-hs,it.z+hs];
    const B=[proj(xs[0],0,zs[0]),proj(xs[1],0,zs[0]),proj(xs[1],0,zs[1]),proj(xs[0],0,zs[1])];
    const T=[proj(xs[0],h,zs[0]),proj(xs[1],h,zs[0]),proj(xs[1],h,zs[1]),proj(xs[0],h,zs[1])];
    if(B.some(p=>!p)||T.some(p=>!p))continue;
    const toCx=-it._x1,toCz=camZ-it._z1;
    const sides=[[1,0,1,2],[-1,0,3,0],[0,1,2,3],[0,-1,0,1]];
    for(const [nx,nz,i,j] of sides){const n1x=nx*cy_-nz*sy_,n1z=nx*sy_+nz*cy_;if(n1x*toCx+n1z*toCz<=0)continue;
      g.beginPath();g.moveTo(B[i][0],B[i][1]);g.lineTo(B[j][0],B[j][1]);g.lineTo(T[j][0],T[j][1]);g.lineTo(T[i][0],T[i][1]);g.closePath();
      g.fillStyle=lit?(nz?C.b:C.a):(nz?"rgba(127,214,230,.07)":"rgba(127,214,230,.12)");g.fill();
      if(!lit){g.strokeStyle="rgba(127,214,230,.28)";g.lineWidth=.6;g.stroke()}}
    g.beginPath();g.moveTo(T[0][0],T[0][1]);for(let k=1;k<4;k++)g.lineTo(T[k][0],T[k][1]);g.closePath();
    g.fillStyle=lit?C.top:"rgba(127,214,230,.30)";g.fill();
    if(hl){g.strokeStyle="#fff";g.lineWidth=1.6;g.stroke();g.beginPath();for(let k=0;k<4;k++){g.moveTo(B[k][0],B[k][1]);g.lineTo(T[k][0],T[k][1])}g.stroke()}
    let mnx=1e9,mny=1e9,mxx=-1e9,mxy=-1e9;for(const p of B.concat(T)){if(p[0]<mnx)mnx=p[0];if(p[0]>mxx)mxx=p[0];if(p[1]<mny)mny=p[1];if(p[1]>mxy)mxy=p[1]}
    picks.push([it,mnx-2,mny-2,mxx+2,mxy+2]);
    if(lit&&it.stage>=2){const tc=proj(it.x,h,it.z);if(tc)glows.push([it,tc])}
  }
  g.globalCompositeOperation="lighter";
  for(const [it,tc] of glows){const sz=clamp(F/tc[2]*(8+Math.sqrt(it.debt||1)*2),8,80)*(it.stage>=4?.7+.5*pulse:1);g.globalAlpha=it.stage>=4?.55+.35*pulse:.38;g.drawImage(GLOW[it.stage],tc[0]-sz/2,tc[1]-sz/2,sz,sz)}
  g.globalAlpha=1;g.globalCompositeOperation="source-over";
  const nq=proj(cam.tx,0,cam.tz+60),cq=proj(cam.tx,0,cam.tz);
  if(nq&&cq){const a=Math.atan2(nq[1]-cq[1],nq[0]-cq[0]);const cx=W-38,cyy=H-118;g.strokeStyle="rgba(232,238,240,.45)";g.lineWidth=1;g.beginPath();g.arc(cx,cyy,15,0,P2);g.stroke();
    g.fillStyle="#7fd6e6";g.beginPath();g.moveTo(cx+Math.cos(a)*13,cyy+Math.sin(a)*13);g.lineTo(cx+Math.cos(a+2.6)*7,cyy+Math.sin(a+2.6)*7);g.lineTo(cx+Math.cos(a-2.6)*7,cyy+Math.sin(a-2.6)*7);g.fill();
    g.fillStyle="rgba(232,238,240,.7)";g.font="700 10px 'Courier Prime',monospace";g.textAlign="center";g.fillText("N",cx+Math.cos(a)*25,cyy+Math.sin(a)*25+3)}
}
function drawHist(){
  const w=hcv.clientWidth,h=hcv.clientHeight;if(!w)return;const r=devicePixelRatio||1;
  if(hcv.width!==Math.round(w*r)){hcv.width=Math.round(w*r);hcv.height=Math.round(h*r)}
  hg.setTransform(r,0,0,r,0,0);hg.clearRect(0,0,w,h);
  const sums=MONTHS.map(()=>[0,0]);
  full.forEach(it=>{if(!it.due||!it.debt||it.d.blanket)return;let i=MONTHS.indexOf(it.due);if(i<0){if(it.due<MONTHS[0])i=0;else return}sums[i][it.stage>=1?1:0]+=it.debt});
  const mx=Math.max(1,...sums.map(s=>s[0]+s[1])),bw=w/MONTHS.length;
  sums.forEach(([a,b],i)=>{const on=i<=tIdx;const ha=Math.sqrt(a/mx)*(h-14),hb=Math.sqrt(b/mx)*(h-14);
    hg.fillStyle=on?"#7fd6e6":"rgba(127,214,230,.22)";hg.fillRect(i*bw+1,h-ha,bw-2,ha);
    hg.fillStyle=on?"#ef7d5a":"rgba(239,125,90,.3)";hg.fillRect(i*bw+1,h-ha-hb,bw-2,hb)});
  hg.fillStyle="rgba(232,238,240,.5)";hg.font="700 9.5px 'Courier Prime',monospace";hg.textAlign="left";
  MONTHS.forEach((k,i)=>{if(k.endsWith("-01")){hg.fillRect(i*bw,0,1,h);hg.fillText(k.slice(0,4),i*bw+4,10)}});
  const ti=MONTHS.indexOf(TODAY.getFullYear()+"-"+String(TODAY.getMonth()+1).padStart(2,"0"));
  if(ti>=0){hg.fillStyle="#fff";hg.fillRect(ti*bw+bw/2,12,1.5,h-12);hg.fillText("TODAY",ti*bw+bw/2+4,22)}
  needHist=false;
}
function hud(){
  const cut=MONTHS[tIdx];let sum=0,n=0;const cnt={};
  full.forEach(it=>{cnt[it.stage]=(cnt[it.stage]||0)+1;if(it.due&&it.due<=cut&&it.debt&&!it.d.blanket){sum+=it.debt;n++}});
  $("#sk-due").textContent=fmt(sum);
  $("#sk-sub").textContent=`coming due by ${mlabel(cut)} · ${n.toLocaleString()} loans`;
  $("#sk-when").textContent=mlabel(cut);
  $("#sk-legend").innerHTML=[0,1,2,3,4,5,6].filter(k=>cnt[k]).map(k=>`<span><i style="background:${STAGES[k].c}"></i>${esc(k?STAGES[k].n:"Performing")} <b class="num">${cnt[k].toLocaleString()}</b></span>`).join("");
  $("#sk-n").textContent=`${items.length.toLocaleString()} buildings on the map`+(total>items.length?` (distressed first, then top priority, of ${total.toLocaleString()} in the Call List)`:"");
}
function list(){
  const top=[...items].sort((a,b)=>b.prio-a.prio).slice(0,8);
  $("#sk-list").innerHTML=`<div class="eyebrow">Call first</div><ol>${top.map(it=>`<li><button type="button" data-id="${it.d.id}"><i style="background:${STAGES[it.stage].c}"></i><span><b>${esc(it.d.name)}</b><small>${esc(it.d.cd?cdName(it.d.cd):it.d.county||"")} · ${it.d.units?it.d.units+" units · ":""}${it.debt?fmt(it.debt):"no loan found"} · priority ${it.prio}</small></span></button></li>`).join("")}</ol><div class="sub">Follows your Call List filters</div>`;
  $("#sk-list").querySelectorAll("button[data-id]").forEach(b=>{b.onclick=()=>focus(b.dataset.id);b.onmouseenter=()=>{hover=b.dataset.id};b.onmouseleave=()=>{hover=null}});
}
const caseEl=$("#case"),caseHome=caseEl.parentNode,drawer=$("#sk-drawer");
function openDrawer(id){select(id);if(caseEl.parentNode!==$("#sk-case-slot"))$("#sk-case-slot").appendChild(caseEl);drawer.hidden=false;drawer.scrollTop=0}
function closeDrawer(){drawer.hidden=true}
$("#sk-close").onclick=closeDrawer;
$("#sk-full").onclick=()=>{const id=state.sel;closeDrawer();openCase(id)};
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!drawer.hidden)closeDrawer()});
function focus(id){const it=items.find(x=>x.d.id===id);if(it)fly({tx:it.x,tz:it.z-10,D:180,pitch:.86});openDrawer(id)}
function pick(mx,my){for(let i=picks.length-1;i>=0;i--){const p=picks[i];if(mx>=p[1]&&mx<=p[3]&&my>=p[2]&&my<=p[4])return p[0]}return null}
const tip=$("#sk-tip");
cv.addEventListener("pointerdown",e=>{cv.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,moved:0,pan:e.shiftKey||e.button===2||e.button===1};anim=null});
cv.addEventListener("pointermove",e=>{const r=cv.getBoundingClientRect(),mx=e.clientX-r.left,my=e.clientY-r.top;
  if(drag){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;drag.moved+=Math.abs(dx)+Math.abs(dy);
    if(drag.pan){camPrep();const k=cam.D/F;const x1=-dx*k,z1=dy*k/Math.max(.35,sp_);cam.tx+=x1*cy_+z1*sy_;cam.tz+=-x1*sy_+z1*cy_}
    else{cam.yaw+=dx*.0055;cam.pitch=clamp(cam.pitch+dy*.004,.28,1.5)}
    tip.hidden=true;return}
  const it=pick(mx,my);hover=it?it.d.id:null;cv.style.cursor=it?"pointer":"grab";
  if(it){const d=it.d;tip.hidden=false;tip.style.left=Math.min(mx+16,W-250)+"px";tip.style.top=Math.max(8,my-12)+"px";
    tip.innerHTML=`<b>${esc(d.name)}</b><span>${esc(d.cd?cdName(d.cd):d.county||"")}</span><span>${d.units?d.units+" units":""}${d.rsu?" · "+d.rsu+" rent-stabilized":""}</span><span><i style="background:${STAGES[d.stage].c}"></i>${esc(STAGES[d.stage].n)}</span><span>${it.debt?fmt(it.debt):"No loan found"}${it.due?" · due "+(it.est?"~":"")+mlabel(it.due):""}</span><span>Priority ${it.prio}</span>${mode==="debt"&&rawDebtH(it)>HCAP?`<span>Column shortened to fit; true size ${fmt(it.debt)}</span>`:""}`}
  else tip.hidden=true});
cv.addEventListener("pointerup",e=>{const was=drag;drag=null;if(was&&was.moved<5){const r=cv.getBoundingClientRect();const it=pick(e.clientX-r.left,e.clientY-r.top);if(it)focus(it.d.id)}});
cv.addEventListener("pointerleave",()=>{hover=null;tip.hidden=true});
cv.addEventListener("contextmenu",e=>e.preventDefault());
cv.addEventListener("wheel",e=>{e.preventDefault();anim=null;cam.D=clamp(cam.D*Math.exp(e.deltaY*(e.ctrlKey?.01:.0012)),30,1900)},{passive:false});
cv.addEventListener("dblclick",()=>fly(HOME));
$("#sk-reset").onclick=()=>fly(HOME);
$("#sk-mode").querySelectorAll("button").forEach(b=>b.onclick=()=>{mode=b.dataset.v;$("#sk-mode").querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b))});
slider.addEventListener("input",()=>{tIdx=+slider.value;playing=0;$("#sk-play").textContent="▶ Play";needHist=true;hud()});
$("#sk-play").onclick=()=>{if(playing){playing=0;$("#sk-play").textContent="▶ Play";return}if(tIdx>=MONTHS.length-1)tIdx=0;playing=1;lastStep=0;$("#sk-play").textContent="❚❚ Pause"};
function resize(){const r=cv.getBoundingClientRect();dpr=Math.min(2,devicePixelRatio||1);W=r.width;H=r.height;cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);F=Math.min(W*1.05,H*1.25);needHist=true}
new ResizeObserver(resize).observe(cv);
function frame(now){
  if(!panel.hidden&&W){
    if(!COL)colours();
    if(dirty)rebuild();
    if(anim){const t=Math.min(1,(now-anim.t0)/anim.dur),k=ease(t);for(const key of ["tx","tz","pitch","D"])cam[key]=anim.from[key]+(anim.to[key]-anim.from[key])*k;
      let dy=anim.to.yaw-anim.from.yaw;dy=Math.atan2(Math.sin(dy),Math.cos(dy));cam.yaw=anim.from.yaw+dy*k;if(t>=1)anim=null}
    if(playing&&now-lastStep>140){lastStep=now;tIdx++;slider.value=tIdx;needHist=true;hud();if(tIdx>=MONTHS.length-1){playing=0;$("#sk-play").textContent="▶ Play"}}
    if(needHist)drawHist();
    draw(now);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
const _render=render;render=function(){const r=_render.apply(this,arguments);dirty=true;return r};
const _show=showTab;showTab=function(t,push){if(t==="case"||t!=="skyline"){closeDrawer();if(caseEl.parentNode!==caseHome)caseHome.appendChild(caseEl)}_show(t,push);if(t==="skyline"||(!TABS.includes(t)))requestAnimationFrame(resize)};
if(!panel.hidden)requestAnimationFrame(resize);
})();

// ---------- Neighborhoods tab: distress relative to how many rental buildings each community district has ----------
(function(){
  const CDU=DATA.cdu||{},CMP=DATA.comps;if(!Object.keys(CDU).length)return;
  const RAMP=["#1d4752","#2b7280","#45a3b3","#7fd6e6","#c9f4fa"],ZERO="#16282f",HOT="#ef7d5a";
  let metric="ind",hardOnly=false,sel=null,sortK="v",sortD=-1;
  const n0=v=>Number(v).toLocaleString("en-US");
  const fx=(v,d)=>v==null?"n/a":v===0?"0":v<.01?"<0.01":v.toFixed(d);
  const isDist=d=>d.stage>=1||d.hard>0||(!hardOnly&&d.sigPts>=15);
  const short=cd=>BAB[Math.floor(cd/100)]+" "+(cd%100);
  function agg(){
    const g={};for(const cd in CDU){const [mf,u,rsu]=CDU[cd];g[cd]={cd:+cd,n:cdName(+cd),mf,u,rsu,dist:[],rsD:0,tD:0,tX:0,tN:0,tXN:0}}
    all().forEach(d=>{const c=g[d.cd];if(!c)return;
      if(d.tape){c.tN++;c.tD+=+d.debt||0;if(d.stage>=1){c.tXN++;c.tX+=+d.debt||0}}
      if(d.tape&&!d.bbl)return;if(!isDist(d))return;c.dist.push(d);c.rsD+=d.rsu||0});
    return Object.values(g);
  }
  const M={
    ind:{h:"Distressed rental buildings per 100 rental buildings",u:"per 100 rental buildings",d:2,
      v:c=>c.mf?c.dist.length/c.mf*100:null,sum:L=>[L.reduce((a,c)=>a+c.dist.length,0),L.reduce((a,c)=>a+c.mf,0)],k:100,
      t:c=>`${n0(c.dist.length)} of ${n0(c.mf)} rental buildings`},
    pop:{h:"Share of the district's rent-stabilized units sitting in distressed buildings",u:"of rent-stabilized units",d:1,pct:1,
      v:c=>c.rsu?c.rsD/c.rsu*100:null,sum:L=>[L.reduce((a,c)=>a+c.rsD,0),L.reduce((a,c)=>a+c.rsu,0)],k:100,
      t:c=>c.rsu?`${n0(c.rsD)} of ${n0(c.rsu)} stabilized units`:"No rent-stabilized units on file"},
    cmbs:{h:"Share of each district's CMBS loan dollars in distress",u:"of CMBS debt",d:1,pct:1,
      v:c=>c.tD?c.tX/c.tD*100:null,sum:L=>[L.reduce((a,c)=>a+c.tX,0),L.reduce((a,c)=>a+c.tD,0)],k:100,
      t:c=>c.tN?`${fmt(c.tX)} of ${fmt(c.tD)} · ${c.tXN} of ${c.tN} loans`:"No CMBS loans on file"}
  };
  const show=(m,v)=>v==null?"n/a":fx(v,m.d)+(m.pct?"%":"");
  const k=Math.cos(40.7*Math.PI/180),P=([la,lo])=>[(lo+74.27)*k*1000,(40.925-la)*1000];
  const W=(74.27-73.68)*k*1000,H=(40.925-40.49)*1000;
  const paths={},cent={};
  Object.entries(GEO).forEach(([cd,rings])=>{let d="",sx=0,sy=0,n=0,big=0;rings.forEach(r=>{const pts=r.map(P);d+="M"+pts.map(p=>p[0].toFixed(1)+","+p[1].toFixed(1)).join("L")+"Z";if(r.length>big){big=r.length;sx=0;sy=0;n=0;pts.forEach(p=>{sx+=p[0];sy+=p[1];n++})}});paths[cd]=d;cent[cd]=[sx/n,sy/n]});
  function classes(vals){const nz=vals.filter(v=>v>0).sort((a,b)=>a-b);if(!nz.length)return[];
    const q=f=>nz[Math.min(nz.length-1,Math.floor(f*nz.length))];const b=[q(.25),q(.5),q(.75),q(.9)];return[...new Set(b)].sort((a,b)=>a-b)}
  const colorOf=(v,br)=>v==null?"url(#cy-hatch)":v<=0?ZERO:RAMP[br.filter(x=>v>x).length]||RAMP[RAMP.length-1];
  const tip=$("#cy-tip");
  function tipAt(e,c,m){const v=m.v(c);tip.innerHTML=`<b>${esc(c.n)}</b><span>${esc(show(m,v))} ${esc(m.u)}</span><span>${esc(m.t(c))}</span>`;tip.hidden=false;
    const x=Math.min(innerWidth-270,e.clientX+14),y=Math.min(innerHeight-90,e.clientY+14);tip.style.left=x+"px";tip.style.top=y+"px"}
  function render(){
    const L=agg(),m=M[metric],by={};L.forEach(c=>by[c.cd]=c);
    const vals=L.map(m.v),br=classes(vals);
    const [sn,sd]=m.sum(L),avg=sd?sn/sd*m.k:0;
    const ranked=L.filter(c=>m.v(c)>0).sort((a,b)=>m.v(b)-m.v(a));
    if(!sel||!by[sel])sel=ranked[0]?ranked[0].cd:L[0].cd;
    const top=ranked[0];
    $("#cy-lede").innerHTML=top?`Citywide: <b>${esc(show(m,avg))}</b> ${esc(m.u)}. <b>${esc(top.n)}</b> runs highest at <b>${esc(show(m,m.v(top)))}</b>${avg>0?`, about ${(m.v(top)/avg).toFixed(1)}× the city rate`:""}; ${ranked.length} of ${L.length} districts show any.`:"No distress found for this measure.";
    const svg=$("#cy-map");svg.setAttribute("viewBox",`-6 -6 ${(W+12).toFixed(0)} ${(H+12).toFixed(0)}`);
    svg.innerHTML=`<defs><pattern id="cy-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="${ZERO}"/><line x1="0" y1="0" x2="0" y2="6" stroke="#2f5965" stroke-width="2"/></pattern></defs>`+
      Object.keys(GEO).map(cd=>{const c=by[cd];const v=c?m.v(c):null;return `<path d="${paths[cd]}" data-n="${cd}" fill="${colorOf(v,br)}" class="${+cd===sel?"sel":""}"><title>${esc(cdName(+cd))}</title></path>`}).join("")+
      (()=>{const put=[];return ranked.slice(0,8).filter(c=>{const p=cent[c.cd];if(!p||put.some(q=>Math.abs(q[0]-p[0])<34&&Math.abs(q[1]-p[1])<12))return false;put.push(p);return true}).map(c=>`<text x="${cent[c.cd][0].toFixed(0)}" y="${cent[c.cd][1].toFixed(0)}" text-anchor="middle">${esc(short(c.cd))}</text>`).join("")})();
    svg.querySelectorAll("path").forEach(p=>{const c=by[p.dataset.n];if(!c)return;
      p.addEventListener("pointermove",e=>tipAt(e,c,m));p.addEventListener("pointerleave",()=>tip.hidden=true);
      p.addEventListener("click",()=>{sel=c.cd;render()})});
    const lab=i=>i===0?`above 0 to ${show(m,br[0])}`:i<br.length?`${show(m,br[i-1])} to ${show(m,br[i])}`:`above ${show(m,br[br.length-1])}`;
    $("#cy-legend").innerHTML=`<span><i style="background:${ZERO}"></i>None found</span>`+(br.length?RAMP.slice(0,br.length+1).map((col,i)=>`<span><i style="background:${col}"></i>${esc(lab(i))}</span>`).join(""):"")+(metric!=="ind"?`<span><i style="background:repeating-linear-gradient(45deg,${ZERO} 0 3px,#2f5965 3px 5px)"></i>${metric==="cmbs"?"No CMBS loans":"No stabilized units"}</span>`:"");
    $("#cy-rank-h").textContent=m.h;
    const mx=Math.max(avg,...ranked.map(m.v))||1;
    $("#cy-bars").innerHTML=ranked.map(c=>{const v=m.v(c);return `<li><button type="button" data-n="${c.cd}" aria-pressed="${c.cd===sel}"><span class="nm">${esc(c.n)}</span><span class="trk"><span class="bar" style="width:${(v/mx*100).toFixed(1)}%;background:${colorOf(v,br)}"></span><span class="avg" style="left:${(avg/mx*100).toFixed(1)}%"></span></span><span class="vl">${esc(show(m,v))}</span><small>${esc(m.t(c))}</small></button></li>`}).join("");
    $("#cy-bars").querySelectorAll("button").forEach(b=>{b.addEventListener("click",()=>{sel=+b.dataset.n;render()});b.addEventListener("pointermove",e=>tipAt(e,by[b.dataset.n],m));b.addEventListener("pointerleave",()=>tip.hidden=true)});
    const zero=L.filter(c=>m.v(c)===0).map(c=>short(c.cd)),none=L.filter(c=>m.v(c)==null).map(c=>short(c.cd));
    $("#cy-zero").innerHTML=(ranked.length?`Dashed line: city rate (${esc(show(m,avg))}). `:"")+(zero.length?`<b>None found</b> in ${zero.length} districts: ${esc(zero.join(", "))}.`:"")+(none.length?` <b>${metric==="cmbs"?"No CMBS loans":"No data"}</b> in ${none.length}: ${esc(none.join(", "))}.`:"");
    detail(by[sel],m,avg);table(L);
    $("#cy-note").innerHTML=`Rental buildings are every 5+ unit rental building in MapPLUTO ${esc(String(DATA.meta.pluto||"").replace(/^MapPLUTO\s*/,""))}; rent-stabilized units are from DOF tax bills via JustFix. Distressed means stage 1 or worse, or at least one hard signal (tax lien list, AEP, vacate order, litigation, note sale, federal tax lien)${hardOnly?"":", or a heavy load of soft signals (open B and C violations, ECB balances, evictions) adding up to 15+ distress points"}. CMBS loans count only where the tape address matched a tax lot. Sales are DOF rolling and annualized sales of 5+ unit rental buildings${CMP&&Array.isArray(CMP.range)?", "+esc(fdate(CMP.range[0])+" to "+fdate(CMP.range[1])):""}.`;
  }
  function detail(c,m,avg){if(!c){$("#cy-detail").innerHTML="";return}
    const v=m.v(c),mf=c.mf,dn=c.dist.length;
    const N=Math.min(1000,mf),per=mf/N,lit=dn?Math.max(1,Math.round(dn/per)):0,cols=40,rows=Math.ceil(N/cols),s=10,gp=2;
    const cells=[];for(let i=0;i<N;i++){const x=(i%cols)*(s+gp),y=Math.floor(i/cols)*(s+gp);cells.push(`<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="1.5" fill="${i<lit?HOT:"#1d343c"}"/>`)}
    const leads=(metric==="cmbs"?all().filter(d=>d.tape&&d.cd===c.cd&&d.stage>=1):c.dist).slice().sort((a,b)=>b.stage-a.stage||b.hard-a.hard||(b.debt||0)-(a.debt||0));
    $("#cy-detail").innerHTML=`<div><div class="eyebrow">Selected district</div><h3>${esc(c.n)}</h3>
      <div class="big num">${esc(show(m,v))}<small>${esc(m.u)}</small></div>
      <p>${esc(m.t(c))}.${avg>0&&v!=null?` That is ${v>avg?(v/avg).toFixed(1)+"× the":v===0?"below the":((v/avg)*100).toFixed(0)+"% of the"} city rate.`:""}</p>
      <p style="color:var(--muted);font-size:13px">${n0(mf)} rental buildings · ${n0(c.u)} units · ${n0(c.rsu)} rent-stabilized${c.tN?` · ${c.tN} CMBS loans, ${fmt(c.tD)}`:""}</p>
      ${leads.length?`<ul class="cy-leads">${leads.slice(0,8).map(d=>`<li><button type="button" data-id="${esc(d.id)}"><i style="background:${STAGES[d.stage].c}"></i><span><b>${esc(d.name)}</b><small>${esc(d.stage?STAGES[d.stage].n:(d.gs[0]&&d.gs[0].t)||"Signals")} · ${d.units} units${d.rsu?" ("+d.rsu+" RS)":""}${d.debt?" · "+fmt(d.debt):""}</small></span></button></li>`).join("")}</ul>${leads.length>8?`<p style="color:var(--muted);font-size:12px">and ${leads.length-8} more in the Call List (filter by this district).</p>`:""}`:`<p style="color:var(--muted)">No distressed buildings on file here.</p>`}</div>
      <div class="cy-waf"><div class="eyebrow">Every rental building in ${esc(short(c.cd))}</div>
      <svg viewBox="0 0 ${cols*(s+gp)-gp} ${rows*(s+gp)-gp}" role="img" aria-label="${N} squares, ${lit} highlighted as distressed">${cells.join("")}</svg>
      <div class="cap"><span><i style="background:#1d343c"></i>${per>1.05?`each square ≈ ${per.toFixed(1)} buildings`:"one square per building"}</span><span><i style="background:${HOT}"></i>distressed (${dn}${per>1.05&&dn?`, shown as ${lit}`:""})</span></div></div>`;
    if(CMP){const rng=Array.isArray(CMP.range)?fdate(CMP.range[0])+" to "+fdate(CMP.range[1]):String(CMP.range||""),cp=CMP.cds[c.cd],usd=v=>"$"+(v>=1e6?(v/1e6).toFixed(2)+"M":Math.round(v/1e3)+"K");
      $("#cy-detail").insertAdjacentHTML("beforeend",`<div class="cy-sales"><div class="eyebrow">Recent multifamily sales · ${esc(c.n)}</div>${cp&&cp.ppu?`<div class="cy-psf"><span class="big num">${usd(cp.ppu[1])}<small>per unit, median</small></span><span>${cp.n} sales · middle half ${usd(cp.ppu[0])}–${usd(cp.ppu[2])} per unit${CMP.city?` · citywide median ${usd(CMP.city[1])}`:""}</span></div>
        <table><thead><tr><th>Address</th><th>Sold</th><th>Units</th><th>Price</th><th>Per unit</th><th>Built</th></tr></thead><tbody>${cp.recent.slice(0,8).map(s=>`<tr><td>${esc(pretty(s[0]||""))}${s[1]?", "+esc(s[1]):""}</td><td>${fdate(s[5])}</td><td>${s[2]}</td><td>${usd(s[4])}</td><td>${usd(s[4]/s[2])}</td><td>${s[6]||""}</td></tr>`).join("")}</tbody></table>`:`<p style="color:var(--muted)">${cp?`Only ${cp.n} arm's-length sale${cp.n===1?"":"s"} here, too few for a price.`:"No 5+ unit rental sales recorded here in this period."}</p>`}
        <p class="sub" style="margin:6px 0 0">DOF rolling and annualized sales, ${esc(rng)}: rental walk-up and elevator buildings with 5+ units, $250K or more and $40K to $3M per unit. A portfolio sold for one price can appear on each of its lots. Pulled ${esc(fdate(CMP.pulled))}.</p></div>`)}
    $("#cy-detail").querySelectorAll("[data-id]").forEach(b=>b.addEventListener("click",()=>openCase(b.dataset.id)));
  }
  function table(L){
    const ppu=c=>CMP&&CMP.cds[c.cd]&&CMP.cds[c.cd].ppu?CMP.cds[c.cd].ppu[1]:null;
    const cols=[["District",c=>c.n],["Rental bldgs",c=>c.mf],["Units",c=>c.u],["Distressed",c=>c.dist.length],["Per 100",M.ind.v],["RS units",c=>c.rsu],["RS in distress",M.pop.v],["CMBS debt",c=>c.tD],["CMBS share",M.cmbs.v],["Median $/unit",ppu]];
    const key=sortK==="v"?{ind:4,pop:6,cmbs:8}[metric]:sortK;
    const rows=L.slice().sort((a,b)=>{const x=cols[key][1](a),y=cols[key][1](b);return typeof x==="string"?sortD*-1*x.localeCompare(y):sortD*((x??-1)-(y??-1))});
    const f=(i,v)=>v==null?"n/a":i===0?esc(v):i===4?fx(v,2):i===6||i===8?fx(v,1)+"%":i===7?(v?fmt(v):"–"):i===9?"$"+n0(Math.round(v/1e3))+"K":n0(v);
    $("#cy-table").innerHTML=`<table><thead><tr>${cols.map(([h],i)=>`<th data-i="${i}" aria-sort="${i===key?(sortD<0?"descending":"ascending"):"none"}">${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map(c=>`<tr>${cols.map(([,g],i)=>`<td>${f(i,g(c))}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    $("#cy-table").querySelectorAll("th").forEach(th=>th.addEventListener("click",()=>{const i=+th.dataset.i;sortD=key===i?-sortD:(i===0?1:-1);sortK=i;table(L)}));
  }
  document.querySelectorAll("#cy-metric button").forEach(b=>b.addEventListener("click",()=>{metric=b.dataset.v;document.querySelectorAll("#cy-metric button").forEach(x=>x.setAttribute("aria-pressed",x===b));sortK="v";render()}));
  $("#cy-nocourt").addEventListener("change",e=>{hardOnly=e.target.checked;render()});
  const isOn=()=>!$("#tab-counties").hidden;
  const st=showTab;showTab=function(t,p){st(t,p);if(t==="counties")render()};
  const r0=window.render;window.render=function(){const o=r0.apply(this,arguments);if(isOn())render();return o};
  if(isOn())render();
})();

// ---------- What's new: compare every building with the snapshot taken when you last cleared the list ----------
(function(){
  const KEY="nyc-seen-v1";
  const fp=d=>[d.stage|0,String(d.status||"").slice(0,80),Math.round((+d.debt||0)*10)/10,d.L==null?null:Math.round(d.L),(loanDue(d)||{}).date||null,String(d.name||"").slice(0,60),(d.gs||[]).filter(g=>g.h).map(g=>g.src).sort().join(",")];
  // only buildings with a stage, a hard signal or a tracked status are snapshotted, so the stored copy stays small
  const keep=d=>d.stage>=1||d.hard>0||d.tape||d.custom||T(d.id).status;
  const snapNow=()=>{const s={};all().forEach(d=>{if(keep(d))s[d.id]=fp(d)});return s};
  let seen=store.get(KEY,null);
  if(!seen||!seen.snap){seen={at:Date.now(),snap:snapNow(),first:true};store.set(KEY,seen)}
  const SRCN={lien:"tax lien list",aep:"AEP",vac:"vacate order",lit:"housing litigation",note:"note sale",fed:"federal tax lien",spec:"speculation watch list",rd:"referee's deed"};
  function diff(){
    const out={worse:[],newl:[],sig:[],status:[],sell:[],better:[],gone:[]},ids=new Set();
    all().forEach(d=>{if(!keep(d))return;ids.add(d.id);const o=seen.snap[d.id],n=fp(d);
      if(!o){out.newl.push({d,w:`New ${d.tape?"CMBS loan":d.custom?"lead":"case"} · ${d.stage?STAGES[d.stage].n:(d.gs.find(g=>g.h)||{t:"signal"}).t}`});return}
      if(n[0]>o[0])out.worse.push({d,w:`<s>${esc(STAGES[o[0]].n)}</s> → ${esc(STAGES[n[0]].n)}`,h:1});
      else if(n[0]<o[0])out.better.push({d,w:`<s>${esc(STAGES[o[0]].n)}</s> → ${esc(STAGES[n[0]].n)}`,h:1});
      else if(n[1]!==o[1])out.status.push({d,w:`<s>${esc(o[1])}</s> → ${esc(n[1])}`,h:1});
      const was=new Set((o[6]||"").split(",").filter(Boolean)),add=n[6].split(",").filter(x=>x&&!was.has(x));
      if(add.length)out.sig.push({d,w:"New: "+add.map(x=>SRCN[x]||x).join(", ")});
      if(n[3]!=null&&o[3]!=null&&n[3]-o[3]>=10)out.sell.push({d,w:`Sell likelihood ${o[3]} → ${n[3]}${(d.lw||[]).length?". "+esc(d.lw.slice(0,3).join("; ")):""}`,h:1});
      if(n[2]!==o[2]&&n[0]===o[0]&&n[1]===o[1]&&o[2]>0)out.status.push({d,w:`Debt ${fmt(o[2])} → ${fmt(n[2])}`,h:1});
    });
    Object.keys(seen.snap).forEach(id=>{if(!ids.has(id))out.gone.push({id,o:seen.snap[id]})});
    return out;
  }
  const G=[["worse","Got worse","moved to a more serious stage"],["newl","New on the radar",""],["sig","New hard signal","same stage"],["status","Status or debt changed","same stage"],["sell","More likely to sell","sell likelihood up 10+ points"],["better","Improved","cured, refinanced or off the list"],["gone","No longer flagged","paid, sold or dropped from the source"]];
  function render(){
    const D=diff(),n=G.reduce((a,[k])=>a+D[k].length,0);
    const a=document.querySelector('.tabs a[href="#new"]');if(a)a.innerHTML="What's new"+(n?`<span class="nwb">${n>99?"99+":n}</span>`:"");
    if($("#tab-new").hidden)return;
    $("#nw-since").textContent=(seen.first&&!n?"Baseline saved ":"Changes since ")+new Date(seen.at).toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"})+` · ${Object.keys(seen.snap).length.toLocaleString()} flagged buildings tracked`;
    if(!n){$("#nw-body").innerHTML=`<p class="nw-empty">${seen.first?"This is the first visit, so today's data is the baseline. After the next data refresh (a new lien list, HPD actions, ACRIS recordings or a CMBS tape), anything that moved shows up here.":"Nothing has changed since you last cleared this list."}</p>`;return}
    const row=x=>x.d?`<li><button type="button" data-id="${esc(x.d.id)}"><i style="background:${STAGES[x.d.stage].c}"></i><span><b>${esc(x.d.name)}</b><span class="c">${esc(x.d.cd?cdName(x.d.cd):x.d.county||"")}${x.d.units?" · "+x.d.units+" units":""}</span></span><span class="w">${x.h?x.w:esc(x.w)}</span><span class="d">${x.d.debt?fmt(x.d.debt):""}</span></button></li>`:
      `<li><button type="button" disabled><i style="background:var(--line)"></i><span><b>${esc(x.o[5]||x.id)}</b></span><span class="w">Last seen as ${esc(STAGES[x.o[0]].n)}${x.o[1]?" · "+esc(x.o[1]):""}</span><span class="d">${x.o[2]?fmt(x.o[2]):""}</span></button></li>`;
    $("#nw-body").innerHTML=G.filter(([k])=>D[k].length).map(([k,h,s])=>{const L=k==="newl"||k==="worse"?D[k].slice().sort((a,b)=>b.d.stage-a.d.stage||(b.d.debt||0)-(a.d.debt||0)):D[k];
      return `<div class="nw-grp"><h3>${h} · ${L.length}${s?`<small>${s}</small>`:""}</h3><ul>${L.slice(0,60).map(row).join("")}</ul>${L.length>60?`<p class="nw-empty">and ${L.length-60} more.</p>`:""}</div>`}).join("");
    $("#nw-body").querySelectorAll("button[data-id]").forEach(b=>b.addEventListener("click",()=>openCase(b.dataset.id)));
  }
  $("#nw-seen").addEventListener("click",()=>{seen={at:Date.now(),snap:snapNow()};store.set(KEY,seen);render()});
  const st=showTab;showTab=function(t,p){st(t,p);if(t==="new")render()};
  const r0=window.render;window.render=function(){const o=r0.apply(this,arguments);render();return o};
  render();
})();
