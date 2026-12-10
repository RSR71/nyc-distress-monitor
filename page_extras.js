
// ---------- loan-to-building match check ----------
// CMBS and HUD / agency loans are tied to a tax lot by geocoding the address on the loan file.
// Compare that address with the tax lot's own, so a weak match is visible before anyone relies on it.
const AWORD={STREET:"ST",AVENUE:"AVE",BOULEVARD:"BLVD",PLACE:"PL",ROAD:"RD",DRIVE:"DR",PARKWAY:"PKWY",COURT:"CT",LANE:"LN",TERRACE:"TER",HIGHWAY:"HWY",EAST:"E",WEST:"W",NORTH:"N",SOUTH:"S",SAINT:"ST",FIRST:"1",SECOND:"2",THIRD:"3",FOURTH:"4",FIFTH:"5",SIXTH:"6",SEVENTH:"7",EIGHTH:"8",NINTH:"9",TENTH:"10"};
const addrTokens=a=>String(a||"").toUpperCase().replace(/A\/K\/A|\bAKA\b/g," ").replace(/[.,#&;()]/g," ").replace(/\b(\d+)(ST|ND|RD|TH)\b/g,"$1").split(/\s+/).filter(Boolean).map(w=>AWORD[w]||w);
const HOUSENO=/^\d+(-\d+)?[A-Z]?$/;
// "same" | "near" (same street, another house number) | "diff" | null (nothing to compare)
function matchKind(loanAddr,d){
  if(!loanAddr||!d.street)return null;
  const a=addrTokens(loanAddr),b=addrTokens(d.street);
  const bn=HOUSENO.test(b[0]||"")?b[0]:"",bs=b.slice(bn?1:0);if(!a.length||!bs.length)return null;
  // the lot's street must appear in the loan address, which may list several ("100 & 102 Forsyth St", "... a/k/a ...")
  const at=a.findIndex((_,i)=>bs.every((w,j)=>a[i+j]===w));
  const squash=bs.join(""),loose=squash.length>=8&&a.join("").includes(squash);   // "MACDOUGAL" vs "MAC DOUGAL"
  if(at<0&&!loose)return "diff";
  if(!bn)return "same";
  // Queens house numbers are hyphenated (222-12); elsewhere a hyphen is a range (97-99) and either end will do
  const nos=a.filter(w=>HOUSENO.test(w)).flatMap(w=>d.boro===4?[w.replace(/[A-Z]$/,"")]:w.replace(/[A-Z]$/,"").split("-"));
  const mine=d.boro===4?[bn.replace(/[A-Z]$/,"")]:bn.replace(/[A-Z]$/,"").split("-");
  return mine.some(n=>nos.includes(n))?"same":"near";
}
function loanAddrOf(d){return d.tape?(d.t&&!d.t.portfolio?d.t.addr:""):d.fact?d.fact.addr:""}
function matchRow(d){
  const la=loanAddrOf(d),k=matchKind(la,d);if(!k)return null;
  const file=d.tape?"tape":"loan file";
  if(k==="same")return ["Matched by","Street address, same as the tax lot"+tg("r")];
  if(k==="near")return ["Matched by",`Same street, another house number on the ${file}: <b>${esc(pretty(la))}</b>. Usually a second entrance of the same lot.`+tg("c")];
  return ["Matched by",`<span style="color:var(--warn)">Check this match.</span> The ${file} says <b>${esc(pretty(la))}</b>, not this tax lot's main address. It can be a second address of the same lot (a corner building); confirm before relying on the loan.`+tg("c")];
}
const weakMatch=d=>matchKind(loanAddrOf(d),d)==="diff";

// ---------- value check ----------
// What recent rental-building sales nearby imply for this one, set against its debt. A screen, not an appraisal.
function valueCheck(d){
  const C=DATA.comps;if(!C||!d.bbl||!d.units)return null;
  let c=C.cds&&C.cds[d.cd],scope=d.cd?cdName(d.cd):"";
  if(!c||c.n<5){c=C.boros&&C.boros[String(d.boro)];scope=BORO[d.boro]+" (too few sales in the district)"}
  if(!c||!c.ppu)return null;
  const [lo,mid,hi]=c.ppu;
  const debt=d.debt&&!d.blanket&&!d.portfolio?d.debt*1e6:null;
  return {lo:lo*d.units,mid:mid*d.units,hi:hi*d.units,ppu:c.ppu,n:c.n,scope,debt,ltv:debt?debt/(mid*d.units):null,ltvLo:debt?debt/(lo*d.units):null};
}
const kUnit=v=>v>=1e6?"$"+(v/1e6).toFixed(2)+"M":"$"+Math.round(v/1000)+"K";
function valueCard(d){
  const v=valueCheck(d);if(!v)return null;const C=DATA.comps,rng=C.range?`${fmon(C.range[0])} to ${fmon(C.range[1])}`:"the last year";
  const rows=[
    ["Sale comps",`${kUnit(v.ppu[1])} a unit, median of ${v.n} rental-building sales`+`<div class="sub">${esc(v.scope)} · middle half ${kUnit(v.ppu[0])} to ${kUnit(v.ppu[2])} · ${rng}</div>`],
    ["This building",`${money(v.mid)} at the median`+tg("c")+`<div class="sub">${money(v.lo)} to ${money(v.hi)} across the middle half, at ${d.units} units</div>`]];
  if(v.debt){const p=Math.round(v.ltv*100),pl=Math.round(v.ltvLo*100);
    rows.push(["Debt vs. value",`<b${p>=100?' style="color:var(--s3)"':p>=80?' style="color:var(--warn)"':""}>${p}%</b> of the median value`+tg("c")+`<div class="sub">${pl}% at the low end of the range${p>=100?": the debt is above what nearby sales support":p>=80?": little equity left at nearby prices":""}</div>`])}
  else if(d.debt)rows.push(["Debt vs. value",`<span class="sub">Not shown: the loan covers ${d.blanket?d.blanket+" lots":"more than one property"}, not this building alone</span>`]);
  const cav=`Every rental sale counts the same here, whatever its condition, size or rent regulation.${d.rsShare>=.5?" This building is mostly rent-stabilized, so expect the low end or below.":""}`;
  return ["Value check",dl(rows)+`<p class="sub" style="margin:6px 0 0">${cav}</p>`];
}

// ---------- taxes, tax breaks, permits ----------
function cityCard(d){
  const m=DATA.meta||{},rows=[],yr=TODAY.getFullYear();
  if(d.arr){const [bal,since,n]=d.arr;rows.push(["Past due to the city",`<b>${money(bal)}</b>`+tg("r")+`<div class="sub">${n} open charge${n>1?"s":""} on DOF's books as of ${fdate(m.arrearsAsOf)}${since?", oldest due "+fdate(since):""}. Property tax and other city charges; interest keeps running.</div>`])}
  else if(m.arrearsAsOf&&d.bbl)rows.push(["Past due to the city",`Under $1,000 as of ${fdate(m.arrearsAsOf)}`]);
  (d.exm||[]).forEach(([prog,y0,y1,val])=>rows.push([prog+" tax break",`${y0} to about ${y1}`+tg("e")+`<div class="sub">${y1<yr?"Past its worked-out last year but still on the roll":y1<=HYEAR?"Runs out inside the look-ahead window: the tax bill steps up":"About "+(y1-yr)+" years left"}${val?" · "+money(val)+" of assessed value exempt this year":""}</div>`]));
  if(m.permitsSince&&d.bbl)rows.push(["DOB permits since "+m.permitsSince,d.pmt?`${d.pmt[0]} issued`+tg("r")+(d.pmt[1]?`<div class="sub">latest DOB NOW permit ${fdate(d.pmt[1])}</div>`:""):`None issued<div class="sub">No permitted work in ${yr-m.permitsSince} years</div>`]);
  return rows.length?["Taxes and permits",dl(rows)]:null;
}

// ---------- call log kept in this browser ----------
// Stands in for the shared claude.ai store with the same few calls the page makes (collection().onSnapshot,
// collection().doc(), doc().set, doc().delete), saved in localStorage. One browser only: nobody else sees it.
function localDB(){
  const subs={},key=c=>"nyc-db-"+c,read=c=>store.get(key(c),{})||{};
  const emit=c=>{const all=read(c),snap={docs:Object.keys(all).map(id=>({id,data:()=>all[id]}))};(subs[c]||[]).forEach(f=>{try{f(snap)}catch(e){}})};
  const docRef=(c,id)=>({id,
    async set(body){const all=read(c);all[id]=JSON.parse(JSON.stringify(body));store.set(key(c),all);emit(c)},
    async delete(){const all=read(c);delete all[id];store.set(key(c),all);emit(c)}});
  return {local:true,
    collection:c=>({onSnapshot(f){(subs[c]=subs[c]||[]).push(f);setTimeout(()=>emit(c),0);return ()=>{subs[c]=subs[c].filter(x=>x!==f)}},
      doc:id=>docRef(c,id||"l"+Date.now().toString(36)+Math.random().toString(36).slice(2,6))}),
    doc:p=>{const i=p.indexOf("/");return docRef(p.slice(0,i),p.slice(i+1))}};
}
const LOCALNOTE=" · saved in this browser only";

// ---------- owner portfolio ----------
let OWNIDX=null;
function ownerGroup(d){
  if(!d.okey)return [];
  if(!OWNIDX){OWNIDX={};BLD.forEach(x=>{if(x.okey)(OWNIDX[x.okey]=OWNIDX[x.okey]||[]).push(x)})}
  return OWNIDX[d.okey]||[];
}
function portfolioRow(d){
  if(!(d.port>1))return null;const g=ownerGroup(d);
  return ["Owner group",`<b>${d.port}</b> rental buildings citywide`+tg("c")+(g.length>1?`<div class="sub">${g.length} of them are on this page: see the portfolio below the case file's loan details</div>`:`<div class="sub">the others show no signal, so they aren't carried on this page</div>`)];
}
function portfolioBlock(d){
  const g=ownerGroup(d);if(g.length<2)return "";
  const rows=g.map(x=>({x,s:scores(x)})).sort((a,b)=>b.x.stage-a.x.stage||b.s.prio-a.s.prio);
  const units=g.reduce((a,x)=>a+(x.units||0),0),dist=g.filter(x=>x.stage>=1).length;
  // a blanket loan repeats on every lot it covers: count each recorded loan once
  const seen=new Set();let debt=0;g.forEach(x=>{if(x.debt==null)return;const k=x.blanket?[x.lenderRaw,x.fdate,x.amt].join("|"):x.id;if(seen.has(k))return;seen.add(k);debt+=x.debt});
  const who=d.okey.slice(2),kind={P:"the same head officer or owner on the HPD registration",C:"the same registered company",O:"the same owner name on the tax roll"}[d.okey[0]]||"the same owner";
  const show=rows.slice(0,60);
  return `<details class="panel"${g.length<=12?" open":""}><summary>Owner's portfolio <span class="sub">${g.length} buildings here · ${units.toLocaleString()} units · ${fmt(debt)} debt · ${dist} in distress</span></summary><div class="pbody">
    <p class="sub" style="margin:0">Buildings grouped under <b>${esc(pretty(who))}</b> by ${kind}. This page carries ${g.length} of the group's ${d.port} rental buildings citywide; the rest show no signal. One call can cover all of them.</p>
    <div style="overflow-x:auto"><table class="docs" style="min-width:560px"><thead><tr><th style="text-align:left">Building</th><th style="text-align:right">Units</th><th style="text-align:right">Debt</th><th style="text-align:left">Loan due</th><th style="text-align:left">Stage</th><th style="text-align:right">Priority</th></tr></thead><tbody>${show.map(({x,s})=>{const l=loanDue(x);
      return `<tr${x.id===d.id?' style="background:var(--panel2,rgba(127,214,230,.06))"':""}><td>${x.id===d.id?`<b>${esc(x.name)}</b> <span class="sub">this building</span>`:`<button class="linkbtn" type="button" data-pfid="${x.id}">${esc(x.name)}</button>`}<div class="sub">${esc(x.cd?cdName(x.cd):x.county||"")}</div></td><td class="num" style="text-align:right">${x.units||""}</td><td class="num" style="text-align:right">${x.debt!=null?fmt(x.debt):""}${x.blanket?'<div class="sub">blanket</div>':""}</td><td class="num">${l?(l.est?"~"+fmon(l.date):fdate(l.date)):""}</td><td><span class="stripe" style="background:${STAGES[x.stage].c}"></span><span class="num">${x.stage}</span> <span class="sub">${esc(stageName(x))}</span></td><td class="num" style="text-align:right">${s.prio}</td></tr>`}).join("")}</tbody></table></div>
    ${rows.length>show.length?`<p class="sub" style="margin:0">Showing the top 60 of ${rows.length}. Search the Call List for "${esc(pretty(who))}" to see them all.</p>`:""}</div></details>`;
}
document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-pfid]");if(b)openCase(b.dataset.pfid)});

// ---------- skip-trace list ----------
// One row per person or company to trace, in the column layout skip-trace services take: a name and a mailing
// address, plus the property. Owners who appear on several buildings in view are listed once.
function splitName(n){const t=String(n||"").trim().split(/\s+/).filter(w=>!/^(JR|SR|II|III|IV)\.?$/i.test(w));if(t.length<2)return [t[0]||"",""];return [t.slice(0,-1).join(" "),t[t.length-1]]}
function splitMail(a){const p=String(a||"").split(",").map(s=>s.trim()).filter(Boolean);if(!p.length)return ["","","",""];
  const m=/^([A-Za-z]{2})\s+(\d{5})/.exec(p[p.length-1]||"");
  if(m&&p.length>=3)return [p.slice(0,-2).join(", "),p[p.length-2],m[1].toUpperCase(),m[2]];
  if(m)return [p[0],"",m[1].toUpperCase(),m[2]];
  return [p[0],p[1]||"","",""]}
const cityOf=d=>d.boro===1?"New York":BORO[d.boro]||"";
async function skipCSV(){
  const L=visible().filter(d=>d.bbl&&d.otype!=="inst").map(d=>({d,p:scores(d).prio})).sort((a,b)=>b.p-a.p).map(x=>x.d);await ensureDetail(L);
  const cols=["First Name","Last Name","Company","Mailing Address","Mailing City","Mailing State","Mailing Zip","Property Address","Property City","Property State","Property Zip","Role","BBL","Units","Buildings in this list","Why now"];
  const by=new Map();
  L.forEach(d=>{const p=(d.ppl||[]).find(x=>/Head|Owner|Officer/.test(x[0]))||(d.ppl||[])[0];
    const person=p&&p[1]?p[1]:"",co=pretty(p&&p[2]?p[2]:(d.corp||d.owner));const [fn,ln]=splitName(person);const [ma,mc,ms,mz]=splitMail(p?p[3]:"");
    const key=[fn,ln,co,ma,mz].join("|").toUpperCase();
    if(by.has(key)){by.get(key)[14]++;return}
    const why=(d.gs.filter(g=>g.h).map(g=>g.t)[0])||(d.lw[0]||"");
    by.set(key,[fn,ln,co,ma,mc,ms,mz,pretty(d.street),cityOf(d),"NY",d.zip||"",p?String(p[0]).replace(/([a-z])([A-Z])/g,"$1 $2"):"Owner of record",d.bbl,d.units,1,why])});
  return [cols].concat([...by.values()]).map(r=>r.map(x=>`"${String(x??"").replace(/"/g,'""')}"`).join(",")).join("\n");
}
async function saveCSV(csv,filename){
  try{const dlx=window.claude&&await claude.use("downloads");if(dlx){await dlx.save({filename,data:new Blob([csv],{type:"text/csv"})});return "saved"}}
  catch(e){if(e&&e.code==="declined")return "cancelled"}
  if(typeof window.claude==="undefined"){try{const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);return "saved"}catch(e){}}
  try{await navigator.clipboard.writeText(csv);return "copied"}catch(e){return "failed"}
}
if($("#skip"))$("#skip").onclick=async()=>{const b=$("#skip");b.textContent="Loading owner contacts…";const csv=await skipCSV();const n=csv.split("\n").length-1;const r=await saveCSV(csv,"nyc-skip-trace-list.csv");
  b.textContent={saved:n+" owners saved",copied:"Copied "+n+" rows",cancelled:"Save cancelled",failed:"Couldn't save"}[r];setTimeout(()=>b.textContent="Skip-trace list",2200)};

// ---------- data age ----------
// Each person builds from their own pull, so say how old every source is and flag the stale ones.
function dataAge(){
  const m=DATA.meta||{},F=DATA.facts||{},C=DATA.comps||{};
  const rows=[
    ["City records","HPD, DOB, DOF liens, marshals, owner registrations, market values",m.built,10],
    ["ACRIS","Deeds, mortgages, assignments and liens recorded through this date (the city's open data runs about a month behind)",m.acrisThrough,60],
    ["CMBS loan tapes",m.tapesPulled?`Newest monthly tape of ${m.trusts||"each"} trusts on SEC EDGAR`:"Not pulled: run cmbs_tapes.py",m.tapesPulled,35],
    ["HUD and agency loans",F.n?`${Number(F.n).toLocaleString()} buildings with a reported maturity (${(F.src||[]).join(", ")||"HUD"})`:"Not pulled: run loan_facts.py",F.pulled,35],
    ["Tax arrears",m.arrearsAsOf?"DOF Property Charges Balance, newest quarterly extract":"Not pulled: run refresh_nyc.py",m.arrearsAsOf,135],
    ["Sale comps","DOF rolling sales, used by the value check and Neighborhoods",C.pulled,45],
    ["Rates",MKT?"10-year Treasury from FRED":"No FRED key: the page uses its default refinance rate",MKT?MKT.asof:null,10]];
  return rows.map(([k,what,dt,max])=>{const age=dt?daysAgo(dt):null;return {k,what,dt,age,stale:age==null||age>max,max}});
}
(function renderAge(){
  const A=dataAge(),stale=A.filter(a=>a.stale),oldest=A.filter(a=>a.age!=null).sort((a,b)=>b.age-a.age)[0];
  const ms=document.querySelector(".mstat");
  if(ms)ms.insertAdjacentHTML("beforeend",` · <a href="#method" style="color:${stale.length?"var(--warn)":"inherit"}" title="${esc(A.map(a=>a.k+": "+(a.dt?fdate(a.dt):"not pulled")).join(" · "))}">data ${m0(DATA.meta.built)}${stale.length?" · "+stale.length+" stale":""}</a>`);
  const box=$("#data-age");if(!box)return;
  box.innerHTML=`<div><h3>How fresh this copy is</h3><p class="sub" style="margin:0 0 8px">Everyone builds this page from their own pull, so two copies can differ. This one was built ${fdate(DATA.meta.built)}${oldest?`; its oldest source is ${oldest.k.toLowerCase()}, ${oldest.age} days old`:""}.</p>
    <table class="docs"><tbody>${A.map(a=>`<tr><td style="white-space:nowrap"><b>${a.k}</b></td><td>${esc(a.what)}</td><td class="num" style="white-space:nowrap">${a.dt?fdate(a.dt):"n/a"}</td><td style="white-space:nowrap">${a.age==null?'<span style="color:var(--warn)">missing</span>':a.stale?`<span style="color:var(--warn)">${a.age} days old · refresh</span>`:`<span class="sub">${a.age} days old</span>`}</td></tr>`).join("")}</tbody></table></div>`;
  function m0(s){return s?new Date(s+"T12:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric"}):"n/a"}
})();
