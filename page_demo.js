// ---------- presentation walkthrough ----------
// Open the page with ?demo at the end of the address (or press Shift+D). Space, Right arrow or Page Down moves to
// the next talking section; Left arrow or Page Up goes back; H or the corner button hides the cue card; Esc leaves the walkthrough.
(function(){
  const DEMO_ID="b4098020058",DEMO_Q="90-38 170";            // 90-38 170 Street, Jamaica
  const q=s=>document.querySelector(s);
  const press=(sel)=>{const b=q(sel);if(b&&b.getAttribute("aria-pressed")!=="true")b.click()};
  const top=()=>window.scrollTo({top:0,behavior:"smooth"});
  // put an element just under the sticky header, so nothing is cut off at the top
  const mast=()=>{const h=q("header.mast");return h?Math.max(0,h.getBoundingClientRect().bottom):0};
  const toY=(el,gap)=>window.scrollTo({top:Math.max(0,el.getBoundingClientRect().top+window.scrollY-mast()-(gap||12)),behavior:"smooth"});
  let timers=[];
  const later=(f,ms)=>timers.push(setTimeout(f,ms));
  function pulse(el){if(!el)return;el.classList.remove("demo-pulse");void el.offsetWidth;el.classList.add("demo-pulse")}
  function setSearch(v){const i=q("#f-q");if(!i)return;i.value=v;["input","change"].forEach(t=>i.dispatchEvent(new Event(t,{bubbles:true})))}
  function typeSearch(v){for(let k=1;k<=v.length;k++)later(()=>setSearch(v.slice(0,k)),70*k)}
  function skyline(mode){showTab("skyline",true);press(`#sk-mode button[data-v="${mode}"]`);top()}
  function callList(){showTab("calls",true);setSearch("");
    const box=q("#bb-umin")&&q("#bb-umin").closest("details");
    if(box){box.open=true;box.scrollIntoView({behavior:"smooth",block:"center"});pulse(box)}
    later(()=>{const i=q("#f-q");if(i){i.scrollIntoView({behavior:"smooth",block:"center"});pulse(i)}typeSearch(DEMO_Q)},1600);
    const t=1600+70*DEMO_Q.length+900;
    later(()=>{const r=q(`#tab-calls tr[data-id="${DEMO_ID}"]`);if(r){toY(r,60);pulse(r)}},t);
    later(()=>{const b=q(`#tab-calls [data-x="${DEMO_ID}"]`);if(b&&b.getAttribute("aria-expanded")!=="true")b.click();
      later(()=>{const r=q(`#tab-calls tr[data-id="${DEMO_ID}"]`);if(r)toY(r,60)},350)},t+1100)}
  // open the case file the way a user would: the "Open full case file" button inside the drop-down
  function caseFromList(){const b=!q("#tab-calls").hidden&&q(`#tab-calls [data-open="${DEMO_ID}"]`);
    if(!b){caseTop();return}
    b.scrollIntoView({behavior:"smooth",block:"center"});pulse(b);later(()=>{b.click();later(()=>{const c=q("#case");if(c)toY(c)},400)},1100)}
  function caseTop(){if(q("#f-q")&&q("#f-q").value!==DEMO_Q)setSearch(DEMO_Q);openCase(DEMO_ID)}
  // scroll the case file to the card whose heading starts with one of these labels
  function caseAt(...labels){const go=n=>{const c=q("#case");
      const hs=c?[...c.querySelectorAll("h4,.eyebrow")]:[];
      const hit=labels.map(l=>hs.find(h=>h.textContent.trim().startsWith(l))).filter(Boolean);
      if(!hit.length){if(n>0)later(()=>go(n-1),300);return}
      toY(hit[0].parentElement);hit.forEach(h=>pulse(h.parentElement))};
    if(!q("#tab-case")||q("#tab-case").hidden||selectedId()!==DEMO_ID){caseTop();later(()=>go(8),500)}else go(8)}
  function selectedId(){const v=q("#case .pv[data-pid]");return v?v.dataset.pid:""}

  const STEPS=[
    ["Presenters 1, 2, 3","Introduction","The opportunity, why it matters, the problem and our solution",()=>skyline("debt")],
    ["Presenter 1","Transition to demo","",()=>skyline("debt")],
    ["Presenter 2","Understanding the market","Skyline, column height set to Priority",()=>skyline("prio")],
    ["Presenter 3","The intelligence behind the platform","Stay on the skyline",()=>skyline("prio")],
    ["Presenter 1","Identifying target markets","Neighborhoods tab",()=>{showTab("counties",true);top()}],
    ["Presenter 2","Turning data into opportunities","Call List, buy box, search 90-38 170, open the drop-down",callList],
    ["Presenter 3","A real acquisition opportunity","Open full case file: 90-38 170 Street",caseFromList],
    ["Presenter 3","A real acquisition opportunity","Why it's on the list",()=>caseAt("Why it's on the list")],
    ["Presenter 3","A real acquisition opportunity","Loan · ACRIS",()=>caseAt("Loan")],
    ["Presenter 3","A real acquisition opportunity","Owner and Who to call",()=>caseAt("Owner","Who to call")],
    ["Presenter 1","Closing","Where every fact comes from",()=>caseAt("Where every fact comes from")],
  ];
  let on=false,at=0,hud=null,body=null,tog=null;
  function setHud(show){hud.hidden=!show;tog.textContent=show?"Hide cues":"Show cues";tog.setAttribute("aria-pressed",String(show));tog.classList.toggle("lone",!show)}
  function draw(){if(!hud)return;const s=STEPS[at],nx=STEPS[at+1];
    body.innerHTML=`<b>${s[0]}</b><span>${s[1]}</span>${s[2]?`<small>${s[2]}</small>`:""}<em>${at+1} / ${STEPS.length}${nx?` · next: ${nx[0]}${nx[0]===s[0]?" (same section)":""}`:" · end"}</em>`}
  function go(n){at=Math.max(0,Math.min(STEPS.length-1,n));timers.forEach(clearTimeout);timers=[];
    try{STEPS[at][3]()}catch(e){console.error("demo step",at,e)}draw();place()}
  function start(){if(on)return;on=true;
    const st=document.createElement("style");st.id="demo-style";
    st.textContent=`.demo-hud{position:fixed;left:14px;bottom:14px;z-index:9999;max-width:300px;padding:10px 14px;background:rgba(8,14,17,.92);border:1px solid #ffd166;color:#f3efe6;font:13px/1.35 system-ui,sans-serif;display:flex;flex-direction:column;gap:2px;pointer-events:none}
.demo-hud b{font-size:17px;color:#ffd166}.demo-hud small{color:#9fd3c7}.demo-hud em{font-style:normal;font-size:11px;color:#9aa6ab;margin-top:3px}
.demo-hud[hidden]{display:none}
.demo-tog{position:fixed;left:14px;bottom:14px;z-index:10000;transform:translateY(-100%);margin:0;padding:3px 9px;background:#ffd166;color:#08100f;border:0;font:600 11px system-ui,sans-serif;letter-spacing:.04em;text-transform:uppercase;cursor:pointer;opacity:.85}
.demo-tog:hover{opacity:1}
.demo-tog.lone{transform:none;opacity:.55}
@keyframes demoPulse{0%{box-shadow:0 0 0 0 rgba(255,209,102,.9)}100%{box-shadow:0 0 0 14px rgba(255,209,102,0)}}
.demo-pulse{outline:2px solid #ffd166;outline-offset:3px;animation:demoPulse .9s ease-out 2}`;
    document.head.appendChild(st);
    hud=document.createElement("div");hud.className="demo-hud";hud.setAttribute("aria-live","polite");
    body=document.createElement("div");body.style.cssText="display:flex;flex-direction:column;gap:2px";hud.appendChild(body);document.body.appendChild(hud);
    tog=document.createElement("button");tog.type="button";tog.className="demo-tog";tog.tabIndex=-1;
    tog.addEventListener("click",()=>{setHud(hud.hidden);tog.blur();place()});document.body.appendChild(tog);
    go(0);setHud(true);place()}
  // the button sits on top of the cue card while it shows, and alone in the corner when it is hidden
  function place(){if(!tog||!hud)return;tog.style.bottom=(hud.hidden?14:14+hud.getBoundingClientRect().height)+"px";tog.style.transform="none"}
  function stop(){on=false;timers.forEach(clearTimeout);if(hud)hud.remove();hud=null;if(tog)tog.remove();tog=null;const st=q("#demo-style");if(st)st.remove();
    document.querySelectorAll(".demo-pulse").forEach(e=>e.classList.remove("demo-pulse"))}
  document.addEventListener("keydown",e=>{
    const typing=/^(INPUT|TEXTAREA|SELECT)$/.test((e.target&&e.target.tagName)||"")||(e.target&&e.target.isContentEditable);
    if(!on){if(e.key==="D"&&e.shiftKey&&!typing){e.preventDefault();start()}return}
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    if(typing&&e.key!=="Escape")return;
    if(e.key===" "||e.key==="ArrowRight"||e.key==="PageDown"){e.preventDefault();if(at<STEPS.length-1)go(at+1)}
    else if(e.key==="ArrowLeft"||e.key==="PageUp"){e.preventDefault();if(at>0)go(at-1)}
    else if(e.key==="Home"){e.preventDefault();go(0)}
    else if(e.key==="h"||e.key==="H"){setHud(hud.hidden);place()}
    else if(e.key==="Escape"){stop()}
  },true);
  if(/[?&]demo\b/.test(location.search))(document.readyState==="complete"?setTimeout(start,400):window.addEventListener("load",()=>setTimeout(start,400)));
})();
