const TODAY=new Date();TODAY.setHours(12,0,0,0);
// the page's two look-ahead windows: end of next year, and the year build_page.py carries loans through (WIN_HI)
const WYEAR=TODAY.getFullYear()+1,HYEAR=TODAY.getFullYear()+2;
const STAGES={
  0:{n:"Performing, watch",c:"var(--gulf)",clock:"No distress is on record. The pressure point is when the loan resets or comes due: if the building can't carry a new loan at today's rates, the owner needs equity, a buyer or an extension. Call 6 to 12 months ahead, while the owner still has time to choose."},
  1:{n:"Tax lien / city enforcement",c:"var(--s1)",clock:"The city is already pressing: unpaid property tax or water charges on the lien sale list, a large tax balance more than a year past due, an HPD Alternative Enforcement Program listing, a vacate order or a federal tax lien. No lender has sued, so the owner still controls a sale. A discreet, direct call works best now."},
  2:{n:"Special servicing / note sold",c:"var(--s2)",clock:"The loan has left its original lender's normal book: a CMBS special servicer is deciding between a modification, a note sale and foreclosure, or the bank sold the note to a buyer who wants a payoff. Borrowers often look for an exit at this stage."},
  3:{n:"Matured, unpaid",c:"var(--s3)",clock:"The loan is past due or past its likely term with other trouble stacking up. Expect a default notice and then a foreclosure filing. The owner has the most control before the suit is filed."},
  4:{n:"Foreclosure filed",c:"var(--s4)",clock:"New York foreclosure is judicial and slow: a contested commercial case often runs one to three years before a judgment of foreclosure and sale. The owner keeps title the whole time, so this is a long window for a negotiated sale."},
  5:{n:"Receiver / auction / Ch. 11",c:"var(--s5)",clock:"A court controls the timeline. A referee sells the property at the county courthouse after judgment. Deal with the receiver, referee or bankruptcy trustee, not the owner."},
  6:{n:"Lender-owned / foreclosure sale",c:"var(--s6)",clock:"A referee's deed has been recorded or the lender holds title. Lender REO desks and post-auction buyers want a clean, fast exit and rarely want to run a rent-stabilized building."}
};
// the stage name as shown for one building: "Matured, unpaid" is a fact only when a loan file reports the maturity
const stageName=d=>d.stageEst?"Likely matured, unpaid (estimated term)":STAGES[d.stage].n;
const STAT=["New","Researching","Contacted","In talks","Offer out","Pass"];
const BORO={1:"Manhattan",2:"Bronx",3:"Brooklyn",4:"Queens",5:"Staten Island"};
const BAB={1:"MN",2:"BX",3:"BK",4:"QN",5:"SI"};
const COUNTYOF={1:"New York County",2:"Bronx County",3:"Kings County",4:"Queens County",5:"Richmond County"};
const CDN={101:"Financial District / Battery Park City",102:"Greenwich Village / SoHo",103:"Lower East Side / Chinatown",104:"Chelsea / Clinton",105:"Midtown",106:"Murray Hill / Stuyvesant Town",107:"Upper West Side",108:"Upper East Side",109:"Morningside / Hamilton Heights",110:"Central Harlem",111:"East Harlem",112:"Washington Heights / Inwood",
 201:"Mott Haven / Melrose",202:"Hunts Point / Longwood",203:"Morrisania / Crotona",204:"Highbridge / Concourse",205:"Fordham / University Heights",206:"Belmont / East Tremont",207:"Kingsbridge Heights / Bedford",208:"Riverdale / Fieldston",209:"Parkchester / Soundview",210:"Throgs Neck / Co-op City",211:"Morris Park / Bronxdale",212:"Williamsbridge / Baychester",
 301:"Greenpoint / Williamsburg",302:"Fort Greene / Brooklyn Heights",303:"Bedford-Stuyvesant",304:"Bushwick",305:"East New York / Starrett City",306:"Park Slope / Carroll Gardens",307:"Sunset Park / Windsor Terrace",308:"Crown Heights / Prospect Heights",309:"South Crown Heights / Lefferts",310:"Bay Ridge / Dyker Heights",311:"Bensonhurst / Bath Beach",312:"Borough Park / Kensington",313:"Coney Island / Brighton Beach",314:"Flatbush / Midwood",315:"Sheepshead Bay / Gravesend",316:"Brownsville / Ocean Hill",317:"East Flatbush / Farragut",318:"Canarsie / Flatlands",
 401:"Astoria / Long Island City",402:"Sunnyside / Woodside",403:"Jackson Heights / North Corona",404:"Elmhurst / South Corona",405:"Ridgewood / Maspeth",406:"Rego Park / Forest Hills",407:"Flushing / Whitestone",408:"Hillcrest / Fresh Meadows",409:"Richmond Hill / Woodhaven",410:"South Ozone Park / Howard Beach",411:"Bayside / Little Neck",412:"Jamaica / Hollis",413:"Queens Village / Rosedale",414:"The Rockaways / Broad Channel",
 501:"St. George / Stapleton",502:"South Beach / Willowbrook",503:"Tottenville / Great Kills"};
const cdName=cd=>cd&&CDN[cd]?BAB[Math.floor(cd/100)]+" "+String(cd%100).padStart(2,"0")+" · "+CDN[cd]:"District unknown";
const CLS={C0:"3-family walk-up",C1:"Walk-up, 7+ units",C2:"Walk-up, 5-6 units",C3:"Walk-up, 4 units",C4:"Old-law tenement",C5:"Converted dwellings / rooming",C7:"Walk-up with stores",C9:"Garden apartments",CM:"Mobile homes",D1:"Elevator, semi-fireproof",D2:"Elevator, artists' lofts",D3:"Elevator, fireproof",D5:"Elevator, converted",D6:"Elevator with stores",D7:"Elevator, semi-fireproof with stores",D8:"Elevator, luxury",D9:"Elevator, miscellaneous",S3:"Mixed use, 3 units",S4:"Mixed use, 4 units",S5:"Mixed use, 5-6 units",S9:"Mixed use, multiple"};
const typeOf=c=>CLS[c]||(String(c||"").startsWith("D")?"Elevator apartments":String(c||"").startsWith("S")?"Mixed residential / retail":"Walk-up apartments");
const LIENCYC={1:"90-day notice",2:"60-day notice",3:"30-day notice",4:"10-day notice",5:"final sale list"};
/*MKT*/const MKT=DATA.meta.mkt;/*/MKT*/
const MKTRATE=MKT?Math.round((MKT.dgs10+MKT.spread)*100)/10000:null;
let RATE=MKTRATE||0.065;const RATES=[0.06,0.065,0.07,0.075];
let qtrFilter="";

// ---------- helpers ----------
const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const store={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const ACR=new Set(["LLC","LP","LLP","NA","FSB","USA","REIT","HDFC","NYC","NY","II","III","IV","TD","JPMORGAN","PNC","CPC","MT","LIHTC","SLA","USB","CRE","FNMA","FHLMC","NYCB"]);
const pretty=s=>String(s||"").toLowerCase().replace(/\b[a-z0-9']+\b/g,w=>{const u=w.toUpperCase();return (ACR.has(u)||(w.length<=4&&!/[aeiouy]/.test(w)&&/^[a-z]+$/.test(w)))?u:w[0].toUpperCase()+w.slice(1)}).replace(/\bMc([a-z])/g,(m,c)=>"Mc"+c.toUpperCase()).replace(/(.)\b(Of|The|And|For|At|In|As)\b/g,(m,p,w)=>p+w.toLowerCase()).replace(/\s+/g," ").trim();
const monthsAgo=s=>s?(TODAY-new Date(s+"T12:00:00"))/(864e5*30.44):999;
const monthsTo=s=>s?(new Date(s+"T12:00:00")-TODAY)/(864e5*30.44):999;
const daysAgo=s=>Math.round((TODAY-new Date(s+"T12:00:00"))/864e5);
const fmt=v=>v==null||v===""?"n/a":(v>=1000?"$"+(v/1000).toFixed(2).replace(/0$/,"")+"B":v>=100?"$"+Math.round(v)+"M":v>=1?"$"+(+v).toFixed(1).replace(/\.0$/,"")+"M":v>0?"$"+Math.round(v*1000)+"K":"$0");
const fdate=s=>s?new Date(s+"T12:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"}):"n/a";
const fmon=s=>s?new Date(s+"T12:00:00").toLocaleDateString("en-US",{month:"short",year:"numeric"}):"";
const fmtA=v=>v>=1e6?"$"+(v/1e6).toFixed(2)+"T":fmt(v);
const money=v=>v?"$"+Math.round(v).toLocaleString():"n/a";
const pct=v=>Math.round(v*100)+"%";
const addYears=(s,n)=>{const d=new Date(s+"T12:00:00");d.setFullYear(d.getFullYear()+n);return d.toISOString().slice(0,10)};
const hash=s=>{let h=0;for(const c of s)h=(h*31+c.charCodeAt(0))|0;return h};
const tg=t=>t==="e"?'<span class="tag est">Estimated</span>':t==="rep"?'<span class="tag rep">Reported</span>':t==="r"?'<span class="tag">Recorded</span>':t==="c"?'<span class="tag calc">Calculated</span>':"";
const splitBBL=b=>[+b[0],+b.slice(1,6),+b.slice(6)];

// ---------- lenders ----------
const BANKS=DATA.banks||{};
const AGENCYN={FHLMC:"Freddie Mac",FNMA:"Fannie Mae"};
const CONDUITRE=/CITI REAL ESTATE FUNDING|ARGENTIC|LADDER CAPITAL|GERMAN AMERICAN CAPITAL|STARWOOD MORTGAGE CAPITAL|3650 REIT|BENEFIT STREET|LMF COMMERCIAL|GOLDMAN SACHS MORTGAGE|MORGAN STANLEY MORTGAGE CAPITAL|JPMORGAN CHASE BANK.*COMMERCIAL|CANTOR COMMERCIAL|BARCLAYS CAPITAL REAL ESTATE|UBS AG|SOCIETE GENERALE|BANK OF MONTREAL|NATIXIS|COLUMN FINANCIAL|ROCKPOINT|KEYBANK.*COMMERCIAL/;
const PUBRE=/CITY OF NEW YORK|NEW YORK CITY HOUSING DEVELOPMENT|HOUSING DEVELOPMENT CORP|HOUSING PRESERVATION AND DEVELOPMENT|DEPARTMENT OF HOUSING|NEW YORK STATE HOUSING|HOUSING FINANCE AGENCY|HOUSING TRUST FUND|PEOPLE OF THE STATE OF NEW YORK|NYC HDC|\bHPD\b|\bHDC\b|\bHFA\b|DIVISION OF HOUSING|UNITED STATES OF AMERICA|SECRETARY OF HOUSING|\bHUD\b/;
const AGLEND=/GREYSTONE|WALKER & DUNLOP|WALKER AND DUNLOP|BERKADIA|ARBOR COMMERCIAL|CBRE MULTIFAMILY|NEWMARK|JLL REAL ESTATE CAPITAL|BELLWETHER ENTERPRISE|HUNT MORTGAGE|LUMENT|ORIX REAL ESTATE CAPITAL|PGIM REAL ESTATE AGENCY|GRANDBRIDGE|M&T REALTY CAPITAL|CAPITAL ONE MULTIFAMILY|PNC REAL ESTATE|KEYBANK.*REAL ESTATE CAPITAL|BASIS MULTIFAMILY/;
const INSRE=/INSURANCE|\bLIFE\b|ANNUITY|PRUDENTIAL|METLIFE|NEW YORK LIFE|PGIM|TEACHERS|TIAA|NATIONWIDE|PRINCIPAL|MASSACHUSETTS MUTUAL|GUARDIAN/;
const PRIVRE=/FUNDING|CAPITAL|LENDING|LENDER|LOAN|FINANC|MORTGAGE|REIT|CREDIT|\bFUND\b|PARTNERS|INVESTORS|HOLDINGS|ACQUISITION|ASSET/;
function bankKey(name){let u=String(name||"").toUpperCase().replace(/[.,]/g," ");u=u.replace(/\b(N ?A|NATIONAL ASSOCIATION|F ?S ?B|SSB|INC|THE|ITS SUCCESSORS.*|AS SUCCESSOR.*|SUCCESSOR.*|ISAOA.*|ATIMA.*)\b/g," ");return u.replace(/\s+/g," ").trim()}
function lenderInfo(raw,lk,agency){
  const u=String(raw||"").toUpperCase(),nm=pretty(raw);
  if(agency)return {kind:"agency",name:AGENCYN[agency]+(raw&&!/FEDERAL|FANNIE|FREDDIE/.test(u)?" (originated by "+nm+")":""),raw:nm};
  const b=lk&&BANKS[lk];
  if(b&&b.failed)return {kind:"failed",name:nm,note:b.failed,raw:nm};
  if(b)return {kind:"bank",name:b.name,fd:b,raw:nm};
  if(/CREDIT UNION|\bFCU\b/.test(u))return {kind:"cu",name:nm};
  if(/^MERS\b|MORTGAGE ELECTRONIC REGISTRATION/.test(u))return {kind:"mers",name:nm};
  if(PUBRE.test(u))return {kind:"public",name:nm};
  if(AGLEND.test(u))return {kind:"agency",name:nm+" (Fannie Mae / Freddie Mac lender)",raw:nm};
  if(/COMMUNITY PRESERVATION CORP|\bCPC\b/.test(u))return {kind:"cpc",name:nm};
  if(CONDUITRE.test(u))return {kind:"conduit",name:nm};
  if(/\bBANK\b|BANCO|SAVINGS|\bFSB\b|BANKING|TRUST COMPANY/.test(u))return {kind:"bank2",name:nm};
  if(INSRE.test(u))return {kind:"ins",name:nm};
  if(PRIVRE.test(u))return {kind:"priv",name:nm};
  return {kind:"ind",name:nm};
}
let TERMPICK="auto";
const TERMS={fha:35,bank:5,bank2:5,failed:5,cu:5,cpc:10,agency:10,conduit:10,ins:10,priv:3,ind:5,mers:5,public:30};
const TERMLBL={fha:"reported loan",bank:"bank: most NYC bank multifamily loans reset or mature at year 5",bank2:"bank",failed:"failed bank's loan",cu:"credit union",cpc:"CPC affordable-housing loan",agency:"Fannie Mae / Freddie Mac",conduit:"CMBS conduit",ins:"insurer",priv:"private lender or debt fund",ind:"private or seller note",mers:"lender not named (MERS)",public:"public subsidy loan (City, HDC, HPD or State), usually 30 years or more"};
const termFor=li=>TERMPICK==="auto"||li.kind==="public"?(TERMS[li.kind]||5):TERMPICK;
const termNote=(li,n)=>n+"-yr assumed term"+(TERMPICK==="auto"?", "+TERMLBL[li.kind]:"");

// ---------- CMBS tapes ----------
const PAYSEV={"0":0,"A":0,"B":1,"1":2,"2":3,"3":4,"4":3,"5":5,"6":5};
const PAYTXT={"B":"Late, under 30 days","1":"30 to 59 days delinquent","2":"60 to 89 days delinquent","3":"90+ days delinquent","4":"Matured, still paying","5":"Matured, not paying","6":"121+ days delinquent"};
const WORKOUT={"1":"Modification","2":"Foreclosure","3":"Bankruptcy","4":"Extension","5":"Note sale","6":"Discounted payoff","7":"REO","8":"Resolved","9":"Pending return to master servicer","10":"Deed in lieu","11":"Full payoff","12":"Repurchase","13":"Strategy to be decided","98":"Other"};
function refi(d,r=RATE){
  if(!d.tape||!(d.noi>0)||!(d.bal>0)||d.portfolio)return null;
  const m=r/12,n=360,pmt=m/(1-Math.pow(1+m,-n));const sup=d.noi/1.25/(pmt*12);
  const gap=d.bal-sup;return {sup,gap:Math.max(0,gap),ratio:Math.max(0,gap)/d.bal};
}
const TAPES=(DATA.tapes||[]).map((t,i)=>{
  const [trusts,ids,bal,amt0,rate,mat,orig,pay,ss,ssRet,mod,noi,noiDate,dscr,occ,val,valDate,units,pname,addr,nprops,nyc,bbl,servicer,wo,paid]=t;
  const codes=[...String(pay||"")];const worst=codes.reduce((a,c)=>PAYSEV[c]>(PAYSEV[a]??-1)?c:a,"0");
  const matured=mat&&new Date(mat+"T12:00:00")<TODAY;
  const ssOn=ss&&(!ssRet||ssRet<ss);
  let stage=0;
  if(["B","1","2","3","6"].includes(worst))stage=1;
  if(ssOn)stage=2;
  if(["4","5"].includes(worst)||(matured&&bal>0))stage=3;
  if(ssOn&&wo==="2")stage=4;
  if(ssOn&&(wo==="7"||wo==="10"))stage=6;
  let st=[];if(PAYTXT[worst])st.push(PAYTXT[worst]);if(ssOn)st.push("special servicing since "+fdate(ss)+(WORKOUT[wo]?" ("+WORKOUT[wo].toLowerCase()+")":""));if(!st.length)st.push(matured?"Past maturity":"Current");
  return {i,trusts,ids,bal,amt0,rate,mat,orig,pay:worst,ss:ssOn?ss:"",ssRet,mod,noi,noiDate,dscr,occ,val,valDate,units,pname,addr,nprops,nyc,bbl,servicer,wo,paid,stage,status:st.join("; "),portfolio:nprops>nyc||nprops>1};
});

// ---------- buildings ----------
const COLS=DATA.cols,CI=Object.fromEntries(COLS.map((c,i)=>[c,i]));
const ESTRE=/\b(ESTATE OF|EST OF|HEIRS?|DECEASED|DECD|EXECUT(OR|RIX)|ADMINISTRAT(OR|RIX))\b/i,TRUSTRE=/\b(TR|TRS|TRUST|TRUSTEE|TRUSTEES|REVOCABLE|IRREVOCABLE)\b/i,ENTRE=/\b(LLC|INC|CORP|CORPORATION|LP|LLP|LTD|CO|COMPANY|BANK|REIT|ASSOC|ASSOCIATES|REALTY|HOLDING|HOLDINGS|PROPERTIES|MANAGEMENT|HDFC)\b/i;
const NPRE=/HOUSING DEVELOPMENT FUND|\bHDFC\b|NEIGHBORHOOD|COMMUNITY|NONPROFIT|NOT-FOR-PROFIT|CHURCH|HABITAT|MUTUAL HOUSING|URBAN HOMESTEAD/i;
const INSTRE=/\b(REIT|BLACKSTONE|BROOKFIELD|STARWOOD|PROPERTY OWNER|OWNER LLC|PORTFOLIO|SPE)\b/i;
function famOwner(name){const n=String(name||"");
  if(ESTRE.test(n))return {p:15,t:"Owned by an estate or heirs: often a sale to settle it",k:"est"};
  if(TRUSTRE.test(n)&&!ENTRE.test(n))return {p:10,t:"Held in a personal or family trust: a succession sale is common",k:"trust"};
  return null}
function ownerType(d){
  const nm=String(d.owner||"")+" "+String(d.corp||"");
  if(NPRE.test(nm))return {t:"np",why:["nonprofit or HDFC owner"]};
  if(d.port>=50)return {t:"inst",why:["owner group runs "+d.port+" rental buildings in this data"]};
  if(INSTRE.test(nm))return {t:"inst",why:["institutional entity name"]};
  if(d.mv>40e6)return {t:"inst",why:["DOF market value over $40M"]};
  if(d.port>=4)return {t:"reg",why:["owner group runs "+d.port+" rental buildings"]};
  return {t:"mom",why:[d.port>1?"owner group runs "+d.port+" buildings":"single-building owner"]};
}
const OTYPE={mom:"Small owner",reg:"Mid-size owner",inst:"Institutional",np:"Nonprofit / HDFC",unk:"Unknown"};
const MANUAL=[["tax","Taxes or water charges confirmed in arrears"],["vac","High vacancy or warehoused units"],["estate","Owner is an estate, retiring or aging out"],["ext","Loan extended or in forbearance"],["court","Foreclosure filed (found on NYSCEF)"],["open","Owner said they would consider an offer"]];

function mkBuilding(r){
  const g=k=>r[CI[k]];
  const bbl=g("bbl"),boro=+bbl[0],cd=g("cd")||0,units=g("units")||0;
  const rs=g("rs")||null,rsu=rs?rs[0]:0,loan=g("loan")||null;
  const d={id:"b"+bbl,bbl,boro,cd,units,rsu,rsy:rs?rs[1]:null,rs18:rs?rs[2]:null,rsShare:units?Math.min(1,rsu/units):0,
    name:pretty(g("addr")),street:g("addr"),zip:g("zip"),addr:pretty(g("addr"))+", "+BORO[boro]+", NY "+(g("zip")||""),
    county:BORO[boro],metro:[BORO[boro]],cls:g("cls"),type:typeOf(g("cls")),yb:g("yb"),fl:g("fl"),sf:g("sf"),
    owner:g("own")||"",lat:g("lat"),lng:g("lng"),mv:g("mv")||0,port:g("port")||1,okey:g("okey")||"",
    lien:g("lien")||null,viol:g("viol")||null,lit:g("lit")||null,aep:g("aep")||null,vac:g("vac")||null,spec:g("spec")||null,
    arr:g("arr")||null,exm:g("exm")||null,pmt:g("pmt")||null,
    ecb:g("ecb")||null,evic:g("evic")||null,deed:g("deed")||null,xfer:g("xfer")||null,sold:g("sold")||[],rliens:g("rliens")||[],
    reg:g("reg")||null,ppl:[],docs:[],corp:g("corp")||"",rd:g("rd")||null,lk:g("lk")||"",rec:true};
  d.borrower=pretty(d.corp||d.owner);
  // loan from ACRIS
  if(loan){const [amt,fd,ln,blanket,agency,cmbs,holder,nfin]=loan;
    d.amt=amt||0;d.fdate=fd;d.lenderRaw=ln||"";d.blanket=blanket||0;d.agency=agency||"";d.cmbsTrust=cmbs||"";d.holder=holder||"";d.nfin=nfin||1;
    d.li=lenderInfo(ln,d.lk,agency);if(cmbs&&!agency&&d.li.kind!=="bank")d.li={kind:"conduit",name:pretty(ln)+" (now in a CMBS trust)"};
    d.hasMort=true}
  // reported loan terms (HUD / Fannie Mae / Freddie Mac): a real maturity date
  const fa=g("fact");if(fa){const [src,mat,orig,amt,bal,rate,holder,lid,prog,svc,faddr]=fa;d.fact={src,mat,orig,amt,bal,rate,holder,id:lid,prog,svc,addr:faddr||""};
    if(!d.hasMort){d.amt=amt||0;d.fdate=orig;d.lenderRaw=holder||"";d.nfin=1;d.hasMort=true}
    d.acrisLi=d.li||null;d.li={kind:"fha",name:src==="HUD"?"FHA-insured loan"+(holder?" held by "+pretty(holder):""):src+" loan"+(holder?" ("+pretty(holder)+")":"")}}
  // CMBS tape
  const ti=g("tape");if(ti!=null&&ti>=0&&TAPES[ti]){const t=TAPES[ti];d.tape=true;d.t=t;Object.assign(d,{bal:t.bal,rate:t.rate,mat:t.mat,orig:t.orig,noi:t.noi,dscr:t.dscr,occ:t.occ,value:t.val,ss:t.ss,portfolio:t.portfolio,trusts:t.trusts})}
  build(d);return d;
}
// who took the assignment: FDIC's Signature sale, custody / securitization / merger plumbing, another bank, or a real note buyer
const ASG_SKIP=/BRIDGE BANK|TRUST COMPANY|NATIONAL TRUST|TRUSTEE|, AS T|\bAS TR|DEPOSITOR|\b20\d\d-[A-Z]{1,5}\d|SAVINGS FUND SOCIETY|TERM FUNDING|FINANCE HOLDINGS|\bCREIT\b|MORTGAGE CAPITAL|GERMAN AMERICAN CAPITAL|GOLDMAN SACHS MORTGAGE|JPMORGAN CHASE BANK|COMPUTERSHARE|WARRANT|FEDERAL HOME LOAN|FEDERAL NATIONAL|PFP 20|\bREMIC\b|\bCLO\b|SECURITIZ|MERS\b|MORTGAGE ELECTRONIC/;
function assigneeKind(to){const u=String(to||"").toUpperCase();if(/^SIG\b.*2023 VENTURE/.test(u))return "fdic";if(!u||ASG_SKIP.test(u))return "skip";if(/\bBANK\b|BANCO|SAVINGS|\bFSB\b|CREDIT UNION/.test(u))return "bank";return "note"}
// Serious arrears: oldest bill over a year late, $10,000 or more owed, and at least $1,000 a unit.
function arrHard(d){const a=d.arr;return !!(a&&a[1]&&monthsAgo(a[1])>=12&&a[0]>=10000&&a[0]/Math.max(1,d.units)>=1000)}
function build(d){
  const gs=[];const u=Math.max(1,d.units);
  // city records
  if(d.lien){const [c,water,m]=d.lien;gs.push({k:"Tax lien sale list",t:`On DOF's ${m?m.slice(0,4):"2025"} tax lien sale list (${LIENCYC[c]||"notice"})${water?" for unpaid water and sewer charges":" for unpaid property tax"}`,p:water?10:18,h:1,date:m?m+"-01":null,src:"lien"})}
  if(d.arr&&!d.lien){const [bal,since]=d.arr;const old=arrHard(d);
    if(old||bal/u>=500||bal>=5000)gs.push({k:old?"Tax arrears":undefined,t:`${money(bal)} in property tax and city charges past due on DOF's books${since?", oldest bill due "+fdate(since):""}${old?": more than a year behind, and not yet on a lien sale list":""}`,p:old?14:6,h:old?1:0,date:since,src:"arr"})}
  (d.exm||[]).forEach(([prog,y0,y1])=>{if(y1>=TODAY.getFullYear()&&y1<=HYEAR)gs.push({t:`${prog} tax break started ${y0} and runs out around ${y1}: the tax bill steps up`,p:5,h:0,e:1,sell:1,src:"exm"})});
  if(d.aep){gs.push({k:"HPD AEP",t:"In HPD's Alternative Enforcement Program since "+fdate(d.aep)+": the city is forcing repairs and billing the owner",p:16,h:1,date:d.aep,src:"aep"})}
  if(d.vac){const [n,dt,why]=d.vac;gs.push({k:"Vacate order",t:"HPD vacate order in effect since "+fdate(dt)+(n?" ("+n+" unit"+(n>1?"s":"")+")":"")+(why?": "+pretty(why).toLowerCase():""),p:14,h:1,date:dt,src:"vac"})}
  if(d.lit){const [n,f,dt]=d.lit;const comp=f&1,har=f&2,heat=f&4;
    gs.push({k:"HPD litigation",t:n+" pending HPD housing court case"+(n>1?"s":"")+(comp?", including a comprehensive case":"")+(har?", including tenant harassment":"")+(heat&&!comp?", heat and hot water":"")+", latest opened "+fdate(dt),p:comp||har?10:6,h:comp||har?1:0,date:dt,src:"lit"})}
  if(d.viol){const [b,c,yr,last]=d.viol;const per=(b+c)/u;
    if(per>=3||c>=20)gs.push({k:"Heavy violations",t:`${(b+c).toLocaleString()} open HPD B and C violations (${per.toFixed(1)} per unit, ${c} class C immediately hazardous)`,p:12,h:1,date:last,src:"viol"});
    else if(per>=1)gs.push({t:`${b+c} open HPD B and C violations (${per.toFixed(1)} per unit)`,p:6,h:0,src:"viol"});
    if(yr&&yr/u>=1)gs.push({t:`${yr} new B and C violations in the last 12 months: conditions are getting worse`,p:5,h:0,src:"viol"})}
  if(d.ecb&&d.ecb[0]>=25000)gs.push({t:`${money(d.ecb[0])} owed on ${d.ecb[1]} DOB / ECB violation${d.ecb[1]>1?"s":""}`,p:6,h:0,src:"ecb"});
  if(d.evic&&d.evic[0]>=3)gs.push({t:`${d.evic[0]} residential evictions by city marshals in the last 12 months (latest ${fdate(d.evic[1])}): rent arrears`,p:5,h:0,sell:1,src:"evic"});
  if(d.spec){const [dt,p]=d.spec;gs.push({k:"Speculation watch list",t:`On HPD's speculation watch list: bought ${fmon(dt)}${p?" for "+money(p):""} at a cap rate well below the borough's`,p:8,h:0,date:dt,src:"spec"})}
  // ACRIS
  (d.sold||[]).forEach(([dt,to])=>{const a=monthsAgo(dt);if(a>48)return;const k=assigneeKind(to);if(k==="skip")return;
    if(k==="fdic")gs.push({k:"Signature loan sold",t:`Signature Bank loan sold by the FDIC in its 2023 portfolio sale, now held by ${pretty(to)} (assigned ${fdate(dt)}): a new owner of the debt with its own plan for payoff or restructuring`,p:7,h:0,date:dt,src:"fdic"});
    else if(k==="bank")gs.push({t:`Mortgage assigned to ${pretty(to)} on ${fdate(dt)} with no new loan beside it: moved to another bank`,p:4,h:0,date:dt,src:"asg"});
    else gs.push({k:"Loan sold",t:`Mortgage assigned to ${pretty(to)} on ${fdate(dt)} with no new loan beside it: the note was likely sold to a non-bank buyer`,p:a<=24?14:9,h:a<=36?1:0,date:dt,src:"note"})});
  (d.rliens||[]).forEach(([t,dt,amt,by])=>{const fed=t==="FTL"||/INTERNAL REVENUE|UNITED STATES/.test(String(by).toUpperCase());if(monthsAgo(dt)>60)return;
    gs.push({k:fed?"Federal tax lien":t==="JUDG"?"Judgment":"Lien",t:(fed?"Federal tax lien":t==="JUDG"?"Judgment":"Lien")+" recorded "+fdate(dt)+(amt?" for "+money(amt):"")+(by?" ("+pretty(by)+")":""),p:fed?12:6,h:fed?1:0,date:dt,src:"lien2"})});
  if(d.hasMort){
    const li=d.li,term=termFor(li);d.term=term;d.est=d.fact?d.fact.mat:d.fdate?addYears(d.fdate,term):"";
    if(li.kind==="failed")gs.push({t:li.name+": "+li.note,p:8,h:0,src:"fail"});
    if(li.kind==="bank"){const f=li.fd;
      if(f.nc>=2)gs.push({t:`${f.name} reports ${f.nc.toFixed(2)}% noncurrent loans (FDIC)`,p:8,h:0,src:"fail"});
      if(f.mfcap>=150)gs.push({t:`${f.name} holds multifamily loans at ${f.mfcap}% of its capital: heavy exposure to the same buildings (FDIC)`,p:6,h:0,src:"fail"});
      else if(f.crecap>=300)gs.push({t:`${f.name} holds CRE loans at ${f.crecap}% of capital, above the 300% regulator guideline: less room to extend (FDIC)`,p:5,h:0,src:"fail"})}
    if(li.kind==="priv")gs.push({t:"Private or non-bank lender, usually a 1 to 3 year term",p:4,h:0});
    if(d.fact&&!d.tape){const f=d.fact,mm=monthsTo(f.mat),who=f.src==="HUD"?"HUD's monthly insured-loan file":f.src+"'s loan file";
      if(mm<0){d.estPast=true;d.repPast=true;gs.push({k:"Matured loan",t:`Loan matured ${fdate(f.mat)} and is still listed as active in ${who}: past maturity, not paid off`,p:16,h:1,date:f.mat,src:"rep"})}
      else if(mm<=12)gs.push({t:`Loan comes due ${fdate(f.mat)} (reported in ${who})`,p:12,h:0});
      else if(mm<=24)gs.push({t:`Loan comes due ${fdate(f.mat)} (reported in ${who})`,p:6,h:0})}
    else if(d.est&&!d.tape){const mm=monthsTo(d.est);
      if(mm<0&&mm>-36){d.estPast=true;gs.push({t:"Estimated loan term ran out ~"+fmon(d.est)+" with no newer mortgage recorded",p:14,e:1,h:1})}
      else if(mm<=-36)d.estOld=true;
      else if(mm<=12)gs.push({t:"Loan likely resets or comes due within 12 months (~"+fmon(d.est)+")",p:10,e:1,h:0});
      else if(mm<=24)gs.push({t:"Loan likely resets or comes due within 24 months (~"+fmon(d.est)+")",p:5,e:1,h:0})}
    if(d.amt&&d.mv&&!d.blanket){const r=d.amt/d.mv;d.dofLTV=r;if(r>=2)gs.push({t:`Recorded mortgage is ${r.toFixed(1)}× the building's DOF market value`,p:8,h:0,c:1})}
  }
  const vint=d.deed&&d.deed[0]>="2014"&&d.deed[0]<="2019-06-14"&&d.deed[1]>0;
  if(vint&&d.rsShare>=.5)gs.push({t:`Bought ${d.deed[0].slice(0,4)} for ${money(d.deed[1])}, before the 2019 rent law cut what stabilized units can earn`,p:8,h:0,vint:1});
  if(d.rsShare>=.75&&d.units>=6)gs.push({t:`${d.rsu} of ${d.units} units rent-stabilized (DOF ${d.rsy} tax bill): NOI is capped while costs rise`,p:5,h:0});
  // tape
  if(d.tape){const t=d.t;
    if(t.stage>=1)gs.push({k:"CMBS",t:"CMBS loan: "+t.status,p:t.stage>=2?16:10,h:1,date:t.ss||null,src:"tape"});
    if(t.dscr&&t.dscr<1)gs.push({t:"Tape DSCR "+t.dscr.toFixed(2)+"x: the building doesn't cover its debt service",p:10,h:1,src:"tape"})}
  const hard=gs.filter(g=>g.h).length,bonus=hard>=2?Math.min(12,(hard-1)*5):0;
  d.gs=gs;d.hard=hard;d.sigPts=Math.min(50,gs.reduce((a,g)=>a+g.p,0)+bonus);
  // stage
  let stage=0;
  if(gs.some(g=>g.h&&/lien|aep|vac|lien2|arr/.test(g.src||"")&&!(g.src==="lien2"&&g.k!=="Federal tax lien")))stage=1;
  if(gs.some(g=>g.src==="note"&&g.h))stage=Math.max(stage,2);
  if(d.repPast)stage=Math.max(stage,3);
  // stage 3 reached only through an assumed loan term (no reported maturity, no tape): the label must say so
  let estStage=false;
  if(d.estPast&&gs.some(g=>g.h&&(g.src==="note"||(g.src==="lien"&&!d.lien[1])||(g.src==="lien2"&&g.k==="Federal tax lien")))){estStage=stage<3;stage=Math.max(stage,3)}
  if(d.tape){if(d.t.stage>=3)estStage=false;stage=Math.max(stage,d.t.stage)}
  const rd=d.rd&&monthsAgo(d.rd[0])<=24?d.rd:null;
  if(rd){stage=6;gs.unshift({k:"Referee's deed",t:"Referee's deed recorded "+fdate(rd[0])+(rd[1]?" to "+pretty(rd[1]):"")+": the building was sold at a foreclosure auction",p:20,h:1,date:rd[0],src:"rd"})}
  d.stage=stage;d.stageEst=estStage&&stage===3;
  // dates and status
  const ev=gs.filter(g=>g.date&&g.k).sort((a,b)=>a.date<b.date?1:-1)[0];
  d.evt=ev?{k:ev.k,date:ev.date}:d.fdate?{k:"Mortgage recorded",date:d.fdate}:d.xfer?{k:"Deed recorded",date:d.xfer}:null;
  d.date=d.evt?d.evt.date:"2000-01-01";
  const top=gs.filter(g=>g.h).slice(0,3).map(g=>g.t);
  d.status=top.length?top.join("; "):(d.hasMort?"Open mortgage to "+d.li.name+"; no distress on record":"No open mortgage found in ACRIS");
  // debt in $M
  d.debt=d.tape?d.bal/1e6:d.fact&&d.fact.bal?d.fact.bal/1e6:d.hasMort&&d.amt?d.amt/1e6:null;
  d.debtNote=d.tape?fmt(d.debt)+" balance on the CMBS tape":d.fact&&d.fact.bal?fmt(d.debt)+" balance reported by "+(d.fact.src==="HUD"?"HUD":d.fact.src):d.hasMort?(d.amt?fmt(d.amt/1e6)+" recorded"+(d.blanket?" (blanket over "+d.blanket+" lots)":""):"Amount not recorded"):"No open mortgage found";
  d.lender=d.tape?"CMBS: "+d.trusts:d.hasMort?d.li.name:"";
  d.maturity=d.tape?fdate(d.mat):d.fact?fdate(d.fact.mat)+" (reported by "+d.fact.src+")":d.hasMort&&d.est?"~"+fmon(d.est)+" (recorded "+fmon(d.fdate)+" + "+termNote(d.li,d.term)+")":"";
  const o=ownerType(d);d.otype=o.t;d.owhy=o.why;
  const s=sellScore(d);d.L=s.L;d.lw=s.lw;
  d.cats=[d.rsShare>=.5?"Mostly stabilized":d.rsu>0?"Partly stabilized":"Free market"];
}
function sellScore(d){
  let L=30;const lw=[];
  if(d.otype==="inst"){L-=25;lw.push("Institutional owner, rarely sells off-market")}
  if(d.otype==="np"){L-=20;lw.push("Nonprofit / HDFC owner: regulatory agreement limits a sale")}
  if(d.li&&d.li.kind==="public"&&d.otype!=="np"){L-=8;lw.push("City or State subsidy loan: a regulatory agreement limits rents and resale")}
  if(d.deed&&d.deed[0]){const y=(TODAY-new Date(d.deed[0]+"T12:00:00"))/(864e5*365.25);
    if(y>=10){L+=12;lw.push("Owner since "+d.deed[0].slice(0,4))}else if(y<=2){L-=12;lw.push("Bought "+d.deed[0].slice(0,4)+", recent")}}
  else if(!d.xfer||d.xfer<"2006"){L+=16;lw.push("No sale recorded since at least 2003: long hold")}
  if(d.reg&&d.reg[2]&&d.otype!=="inst"){L+=8;lw.push("Owner's business address is out of state")}
  const fam=famOwner(d.owner)||famOwner(d.corp);if(fam){L+=fam.p;lw.push(fam.t)}
  if(d.otype==="mom"){L+=6;lw.push("Small owner")}
  if(d.rsShare>=.6&&d.otype!=="inst"&&d.otype!=="np"){L+=6;lw.push("Mostly rent-stabilized: limited upside for this owner")}
  if(d.aep||d.vac||(d.viol&&(d.viol[0]+d.viol[1])/Math.max(1,d.units)>=3)){L+=6;lw.push("Building is a management burden")}
  if(d.gs.some(g=>g.sell)){L+=4;lw.push("Tenant arrears: evictions on record")}
  if(d.gs.some(g=>g.src==="note"&&g.h)){L+=8;lw.push("Lender sold the note")}
  if(d.estPast){L+=5;lw.push("Loan term likely up: refinance pressure")}
  if((d.lien&&!d.lien[1])||arrHard(d)){L+=5;lw.push("Behind on property tax")}
  return {L:Math.max(0,Math.min(100,L)),lw};
}

// ---------- state ----------
const DEFAULT_BOX={markets:["Manhattan","Bronx","Brooklyn","Queens","Staten Island"],cats:["any"],umin:5,umax:500,max:100};
let box=Object.assign({},DEFAULT_BOX,store.get("nyc-box",{}));
let custom=[],tracker={},db=null,me=null,canWrite=true;
let state={limit:50,sig:"",stages:new Set([0,1,2,3,4,5,6]),cat:"",metro:"",cd:"",sigf:"",pipe:"",src:"",sfMin:null,sfMax:null,otype:"noinst",due:"",dueEst:true,dueFrom:"",dueTo:"",signFrom:"",signTo:"",open:new Set(),q:"",sort:"prio",dir:-1,sel:null};
let BLD=[];const BYID={};
function buildAll(){BLD=DATA.rows.map(mkBuilding);BLD.forEach(d=>BYID[d.id]=d);
  // CMBS loans we couldn't pin to one building (portfolios, addresses that didn't geocode)
  TAPES.forEach(t=>{if(t.bbl&&DATA.tapeMatched&&DATA.tapeMatched[t.i])return;const d={id:"t"+t.i,tape:true,t,bal:t.bal,rate:t.rate,mat:t.mat,orig:t.orig,noi:t.noi,dscr:t.dscr,occ:t.occ,value:t.val,ss:t.ss,portfolio:t.portfolio,trusts:t.trusts,
    name:pretty(t.pname||t.addr),street:t.addr,addr:pretty(t.addr||"")+(t.nprops>1?" (+"+(t.nprops-1)+" more properties)":""),county:"",metro:[],boro:0,cd:0,units:t.units||0,rsu:0,rsShare:0,type:"Multifamily (CMBS)",
    owner:"",borrower:"",gs:[],hard:t.stage>=1?1:0,sigPts:0,stage:t.stage,status:t.status,date:t.ss||t.orig||"2000-01-01",evt:t.ss?{k:"Special servicing",date:t.ss}:null,
    debt:t.bal/1e6,debtNote:fmt(t.bal/1e6)+" balance on the CMBS tape",lender:"CMBS: "+t.trusts,maturity:fdate(t.mat),otype:"unk",owhy:[],L:35,lw:[],cats:["Unknown"],ppl:[],docs:[],sold:[],rliens:[]};
    if(t.stage>=1)d.gs.push({k:"CMBS",t:"CMBS loan: "+t.status,p:16,h:1});d.sigPts=d.gs.reduce((a,g)=>a+g.p,0);BLD.push(d);BYID[d.id]=d});
}
const all=()=>BLD.concat(custom);
// owner contacts and ACRIS document lists live in detail/N.json and load when a case is opened
const NSH=DATA.meta.shards||0,DET={},DETP={};
function loadShard(i){if(!DETP[i])DETP[i]=fetch("detail/"+i+".json").then(r=>r.ok?r.json():{}).catch(()=>({})).then(j=>(DET[i]=j));return DETP[i]}
async function ensureDetail(ds){if(!NSH)return;const need=ds.filter(d=>d&&d.bbl&&d.rec&&!d.detOK);
  await Promise.all([...new Set(need.map(d=>+d.bbl%NSH))].map(loadShard));
  need.forEach(d=>{const x=(DET[+d.bbl%NSH]||{})[d.bbl]||{};d.ppl=x.ppl||[];d.docs=x.docs||[];d.detOK=true})}
const unitsOf=d=>d.units||null;
function scores(d){
  let fit=0;const fw=[];
  if(!d.boro||box.markets.includes(d.county)){fit+=25;fw.push(d.boro?"Borough in buy box":"Borough unknown")}else fw.push("Outside your boroughs");
  if(d.units&&d.units>=box.umin&&d.units<=box.umax){fit+=20;fw.push(d.units+" units, in range")}else if(!d.units){fit+=10;fw.push("Units unknown")}else fw.push(d.units+" units, outside range");
  if(d.debt==null){fit+=8;fw.push("Loan size unknown")}else if(d.debt<=box.max){fit+=15;fw.push("Loan size in range")}else fw.push("Loan larger than your max");
  const pref=(box.cats||["any"])[0];
  if(pref==="any"){fit+=15}else if(pref==="fm"&&d.rsShare<.25){fit+=15;fw.push("Mostly free market")}else if(pref==="rs"&&d.rsShare>=.5){fit+=15;fw.push("Rent-stabilized, as you want")}else fw.push(pref==="fm"?"Rent-stabilized, outside your preference":"Free market, outside your preference");
  const ot=d.otype||"unk";fit+={mom:25,reg:15,unk:10,inst:0,np:5}[ot];fw.push(OTYPE[ot]);
  let mot={0:15,1:40,2:55,3:60,4:70,5:60,6:65}[d.stage]+d.sigPts;const mw=[stageName(d)];
  if(d.hard>=2)mw.push("Stacked hard signals: "+d.hard);
  d.gs.filter(g=>g.p>=5).sort((a,b)=>b.p-a.p).slice(0,4).forEach(g=>mw.push(g.t.length>72?g.t.slice(0,70)+"…":g.t));
  if(d.tape){const r=refi(d);const far=monthsTo(d.mat)>24,w=far?.5:1;
    if(r){if(r.ratio>=.25){mot+=Math.round(25*w);mw.push("Refi gap "+Math.round(r.ratio*100)+"% of balance")}else if(r.ratio>=.10){mot+=Math.round(15*w);mw.push("Refi gap "+Math.round(r.ratio*100)+"% of balance")}else if(r.gap>0){mot+=8;mw.push("Small refi gap")}else mw.push("Refinances at "+(RATE*100).toFixed(2)+"%")}
    const mo=monthsTo(d.mat);if(mo<=3&&mo>-1){mot+=12;mw.push("Matures within 3 months")}else if(mo<=6&&mo>0){mot+=8;mw.push("Matures within 6 months")}else if(mo<=12&&mo>0){mot+=4;mw.push("Matures within 12 months")}
    if(d.occ>0&&d.occ<.85){mot+=5;mw.push("Occupancy "+Math.round(d.occ*100)+"%")}}
  if(d.custom){const a=daysAgo(d.date);if(a<=30){mot+=10;mw.push("Event in last 30 days")}}
  const ck=T(d.id).checks||[];if(ck.length){mot+=Math.min(20,ck.length*5);mw.push(ck.length+" signal"+(ck.length>1?"s":"")+" you ticked")}
  mot=Math.max(0,Math.min(100,mot));
  const L=d.L!=null?d.L:35;
  return {fit,mot,L,prio:Math.round(.35*fit+.30*mot+.35*L),fw,mw,lw:d.lw||[]};
}
const T=id=>tracker[id]||{};
const isDue=id=>{const t=T(id);return t.next&&t.status!=="Pass"&&new Date(t.next+"T12:00:00")<=TODAY};
function loanDue(d){if(d.tape&&d.mat)return {date:d.mat,est:false};if(d.fact&&!d.tape)return {date:d.fact.mat,est:false,rep:d.fact.src};if(d.hasMort&&d.est&&!d.estOld)return {date:d.est,est:true};return null}
function loanSigned(d){if(d.tape&&d.orig)return d.orig;if(d.fact&&d.fact.orig)return d.fact.orig;if(d.hasMort)return d.fdate;return null}
const srcOf=d=>d.custom?"mine":d.tape?"tape":d.fact?"fact":"rec";
