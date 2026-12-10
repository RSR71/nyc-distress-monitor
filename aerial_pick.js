// Runs the page's own scoring (page_app.js) under Node and lists the buildings that get an aerial photo:
// every building at stage 1 or worse, plus the top N by default priority.  Usage: node aerial_pick.js site/data.js 1500 > .cache/aerial_pick.json
const fs=require("fs"),vm=require("vm");
const ctx={console,Math,Date,JSON,Set,Map,Object,Array,String,Number,RegExp,Promise,isFinite,parseInt,parseFloat,encodeURIComponent,
  localStorage:{getItem:()=>null,setItem(){}},document:{querySelector:()=>null},fetch:()=>Promise.reject()};
ctx.window=ctx;vm.createContext(ctx);
vm.runInContext(fs.readFileSync(process.argv[2],"utf8")+"\n"+fs.readFileSync(__dirname+"/page_app.js","utf8")+
  `\nbuildAll();const R=BLD.filter(d=>d.bbl&&d.lat).map(d=>({d,p:scores(d).prio})).sort((a,b)=>b.p-a.p);
   const m=new Map();R.slice(0,${+process.argv[3]||1500}).forEach(x=>m.set(x.d.bbl,x.d));R.forEach(x=>{if(x.d.stage>=1)m.set(x.d.bbl,x.d)});
   this.OUT=[...m.values()].map(d=>[d.bbl,d.lat,d.lng]);`,ctx);
process.stdout.write(JSON.stringify(ctx.OUT));
