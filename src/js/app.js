
(function(){
"use strict";
var $=function(s){return document.querySelector(s)};
var $$=function(s){return [].slice.call(document.querySelectorAll(s))};
function fmt(x,d){d=d==null?1:d;return Number(x).toLocaleString("en-GB",{minimumFractionDigits:d,maximumFractionDigits:d})}
function sgn(x,d){if(x==null||isNaN(x))return "n/a";var r=+fmt(Math.abs(x),d==null?1:d).replace(/,/g,"");if(r===0)return fmt(0,d);return (x>0?"+":"−")+fmt(Math.abs(x),d)}
function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;"}[c]})}
var BY={};DATA.forEach(function(r){BY[r.c]=r});
var SORTED=DATA.slice().sort(function(a,b){return a.n.localeCompare(b.n)});

/* ================= PARAMETERS ================= */
var DEF={kfx:1.5,pifx:0.2,mAgri:0.5,mMin:0.25,mOil:0.25,tauOil:0.45,tauMin:0.2,tauAgri:0.08,jobEl:0.5,fuelW:0.05,pumpShare:0.6,second:0.5,mOilImp:0.3,foodShare:0.3,linkage:0.2,foodW:0.35,foodPrice:1.0,importRepl:0.5,rollover:0.25,crowd:0.05,extShare:0.5};
var PDESC={kfx:["Currency sensitivity","% depreciation per 1% of GDP current-account loss (floating currencies)"],pifx:["Exchange-rate pass-through","pp inflation per 1% depreciation"],mAgri:["Income multiplier, crops","GDP pp per 1% of GDP lost crop export income"],mMin:["Income multiplier, minerals","GDP pp per 1% of GDP lost mineral export income"],mOil:["Income multiplier, oil exports","GDP pp per 1% of GDP oil export income"],tauOil:["Revenue share, oil","Share of oil export value that is government revenue"],tauMin:["Revenue share, minerals","Royalties and taxes"],tauAgri:["Revenue share, crops","Export levies and taxes"],jobEl:["Employment elasticity","% change in jobs per 1% change in GDP"],fuelW:["Fuel weight in CPI","Direct fuel share of consumer basket"],pumpShare:["Landed-cost share of pump price",""],second:["Second-round effects, fuel","Fares, haulage, food"],mOilImp:["Demand multiplier, fuel import bill","GDP pp per 1% of GDP rise in the net fuel import bill"],foodShare:["Food crops share of agriculture",""],linkage:["Agri linkages","Extra GDP loss via processing, transport, trade"],foodW:["Food weight in CPI",""],foodPrice:["Food price response","% price rise per 1% output loss"],importRepl:["Imports replacing lost output",""],rollover:["Debt repricing per year","Share of debt refinanced at new rates each year"],crowd:["Crowding-out","GDP pp per 1pp higher sovereign rates"],extShare:["External share of debt","For valuation and external interest"]};
var PAR=Object.assign({},DEF);
try{var sp=JSON.parse(localStorage.getItem("aspo-par-v2")||"null");if(sp)Object.keys(DEF).forEach(function(k){if(typeof sp[k]==="number")PAR[k]=sp[k]})}catch(e){}

/* ================= COMMODITIES ================= */
var GROUPS={metals:{n:"Metals and minerals",f:"mm",t:"min"},food:{n:"Food, cash crops and fish",f:"fd",t:"agri"},agraw:{n:"Agricultural raw materials",f:"ag",t:"agri"},oilx:{n:"Oil and gas",f:"net",t:"oil"}};
var FLAGTYPE={cocoa:"agri",cashew:"agri",coffee:"agri",cotton:"agri",tobacco:"agri",timber:"agri",copper:"min",gold:"min",pgm:"min",iron:"min",diamonds:"min",manganese:"min",uranium:"min",coal:"oil",crude:"oil",gas:"oil"};
var FLAGGROUP={cocoa:"food",cashew:"food",coffee:"food",tobacco:"food",cotton:"agraw",timber:"agraw",copper:"metals",gold:"metals",pgm:"metals",iron:"metals",diamonds:"metals",manganese:"metals",uranium:"metals",coal:"oilx",crude:"oilx",gas:"oilx"};
function commodities(r){
  var out=[];(r.flag||[]).forEach(function(f){out.push({k:f.k,n:f.n,e:f.e,t:FLAGTYPE[f.k],src:"UN Comtrade "+f.y+", HS "+f.hs+" ("+fmt(f.sh,0)+"% of exports) ÷ IMF GDP"})});
  Object.keys(GROUPS).forEach(function(k){var g=GROUPS[k],v=r[g.f];if(k==="oilx")v=(r.net!=null&&r.net>0)?r.net:null;if(v!=null&&v>=0.3)out.push({k:k,n:g.n,e:v,t:g.t,src:k==="oilx"?"World Bank WDI net fuel trade":"World Bank WDI, "+(r.ty||"latest")})});
  return out;
}

/* ================= ENGINE ================= */
var TYPES={
 commodity:{n:"Export price",unit:"%",min:-50,max:50,step:5,def:-30,mid:"0 = no change",lab:"Change in export value",dur:[3,6,12],ddef:12},
 oil:{n:"Oil price",unit:"$",min:50,max:150,step:1,def:105,mid:"$87 before shock · $105 now",lab:"Brent crude, US$ per barrel",dur:[3,6,12],ddef:12},
 harvest:{n:"Harvest loss",unit:"%",min:5,max:50,step:5,def:20,mid:"",lab:"Fall in staple food output",dur:[12],ddef:12},
 rates:{n:"Interest rates",unit:"pp",min:0.5,max:6,step:0.5,def:2,mid:"",lab:"Rise in government borrowing rates",dur:[12,24,36],ddef:12}
};
function simulate(s){
  var r=BY[s.c],P=PAR,mult=s.mult||1,kfx=P.kfx*(s.fxMult||1)*(r.peg?0:1),months=s.months,d=months/12;
  var o={type:s.type,c:s.c,ok:true,msg:"",x:0,exportsUsd:null,dCA:0,dep:0,infD:0,dGDP:0,dFB:0,dDebtX:0,dInt:0,res:null,extra:{}};
  var com=null;
  if(s.type==="commodity"){
    com=commodities(r).filter(function(q){return q.k===s.com})[0]||commodities(r)[0];
    if(!com){o.ok=false;o.msg="No commodity export exposure recorded for this country.";return o}
    var m=com.t==="agri"?P.mAgri:com.t==="oil"?P.mOil:P.mMin,tau=com.t==="agri"?P.tauAgri:com.t==="oil"?P.tauOil:P.tauMin;
    o.com=com;o.x=com.e*s.size/100*d*mult;o.dCA=o.x;o.dGDP=m*o.x;o.dFB=tau*o.x;o.exportsUsd=o.x*r.gdp/100;
  }else if(s.type==="oil"){
    var b=(s.size/87.16-1)*mult;o.b=b;
    if(r.net==null){o.ok=false;o.msg=r.st==="exp"?"Oil exporter, but recent fuel trade data are missing, so no estimate is made.":"Recent fuel trade data are missing, so no estimate is made.";return o}
    o.x=r.net*b*d;o.dCA=o.x;o.exportsUsd=o.x*r.gdp/100;
    if(r.net<0){o.infD=P.fuelW*P.pumpShare*b*100*(1+P.second)*Math.min(1,months/6);o.dGDP=P.mOilImp*o.x;o.dFB=0;o.importer=true}
    else{o.dGDP=P.mOil*o.x;o.dFB=P.tauOil*o.x;o.importer=false}
  }else if(s.type==="harvest"){
    if(r.agr==null){o.ok=false;o.msg="No agriculture data.";return o}
    var lost=r.agr*P.foodShare*s.size/100*mult;o.lost=lost;
    o.dGDP=-lost*(1+P.linkage);o.foodP=P.foodPrice*s.size*mult*(1-P.importRepl);o.infD=P.foodW*o.foodP;o.dCA=-lost*P.importRepl;o.dFB=o.dGDP*(r.rev||15)/100;
    o.farmWorkers=(r.lf!=null&&r.aemp!=null)?r.lf*r.aemp/100:null;
  }else if(s.type==="rates"){
    if(r.debt26==null){o.ok=false;o.msg="No government debt data.";return o}
    var yrs=months/12;o.dInt=r.debt26*Math.min(1,P.rollover*yrs)*s.size/100*mult;o.dFB=-o.dInt;o.dGDP=-P.crowd*s.size*mult;o.dCA=-o.dInt*P.extShare;
    o.intRev0=(r.int!=null&&r.rev)?r.int/r.rev*100:null;o.intRev1=(r.int!=null&&r.rev)?(r.int+o.dInt)/r.rev*100:null;
  }
  o.dep=-kfx*o.dCA;
  return o;
}
var POLICIES={
 none:{n:"No action",d:"Let the shock pass through.",types:["commodity","oil","harvest","rates"]},
 windfall:{n:"Save the windfall",d:"Save half of the extra revenue and buy foreign currency to build reserves, limiting appreciation.",types:["commodity","oil"]},
 exportSupport:{n:"Producer support",d:"Pay producers 30% of lost export income (stabilisation fund or temporary price support).",types:["commodity"]},
 subsidy:{n:"Temporary subsidy",d:"Absorb half of the price increase for fuel (oil) or food and farm inputs (harvest).",types:["oil","harvest"]},
 fx:{n:"FX intervention",d:"Sell reserves to halve the depreciation.",types:["commodity","oil","harvest"]},
 tighten:{n:"Monetary tightening",d:"Raise the policy rate by 2 pp.",types:["commodity","oil","harvest"]},
 transfers:{n:"Tax relief + targeted transfers",d:"0.3% of GDP to poor households through cash transfers and lower taxes on basics.",types:["commodity","oil","harvest"]},
 consolidate:{n:"Fiscal consolidation",d:"Cut development spending to fully offset the higher interest bill.",types:["rates"]},
 refinance:{n:"Concessional refinancing",d:"Replace market borrowing with concessional and liability-management deals, halving the rate rise.",types:["rates"]}
};
function finish(o,s,pol){
  var r=BY[s.c],P=PAR,res={pol:pol,ok:o.ok,msg:o.msg};if(!o.ok)return res;
  var dGDP=o.dGDP,infD=o.infD,dep=o.dep,dFB=o.dFB,dDebtExtra=0,resUsed=0,rhiBoost=0,dInt=o.dInt,dCA=o.dCA,notes=[];
  if(pol==="exportSupport"){if(o.x<0){var c=0.3*Math.abs(o.x);dGDP=dGDP*0.7;dFB-=c;notes.push("Fiscal cost "+fmt(c,2)+"% of GDP")}else notes.push("Not needed: export income rises")}
  if(pol==="subsidy"){if(s.type==="oil"&&o.importer){var cs=0.5*Math.abs(o.x);infD*=0.5;dFB-=cs;dGDP*=0.85}else if(s.type==="harvest"){var ch=0.5*Math.abs(o.dCA);infD*=0.6;dFB-=ch;dGDP*=0.9}else notes.push("No subsidy applied: exporter gains")}
  if(pol==="fx"){if(!r.peg&&dep>0){resUsed=-0.5*Math.abs(dCA)*r.gdp/100;dep*=0.5}else notes.push(r.peg?"Not available: currency peg":"No depreciation to resist")}
  if(pol==="windfall"){if(o.x>0){var sv=0.5*Math.max(0,dFB);dGDP*=0.8;resUsed=0.4*Math.abs(dCA)*r.gdp/100;if(!r.peg)dep*=0.6;notes.push("Saves "+fmt(sv,2)+"% of GDP; reserves rise")}else notes.push("Not relevant: no windfall")}
  if(pol==="tighten"){if(!r.peg){infD-=0.4;dGDP-=0.3;dep*=0.7}else notes.push("Not available: currency peg")}
  if(pol==="transfers"){dGDP+=0.3*0.6;infD+=0.05;dFB-=0.3;rhiBoost=0.6}
  if(pol==="consolidate"){dGDP-=0.8*dInt;dFB+=dInt;dInt=dInt}
  if(pol==="refinance"){var half=dInt*0.5;dFB+=half;dCA+=half*P.extShare;dep=-(PAR.kfx*(r.peg?0:1))*dCA;dInt=half;dGDP*=0.5}
  var inf=infD+P.pifx*dep;
  var debtVal=r.peg||r.debt27==null?0:P.extShare*r.debt27*dep/100;
  var dDebt=-dFB+debtVal;
  var jobs=(r.lf!=null)?r.lf*1000*P.jobEl*dGDP/100:null;
  res.dGDP=dGDP;res.inf=inf;res.dep=dep;res.dCA=dCA;res.dFB=dFB;res.dDebt=dDebt;res.jobs=jobs;res.rhi=dGDP-inf+rhiBoost;res.resUsed=resUsed;res.dInt=dInt;res.notes=notes;res.exportsUsd=o.exportsUsd;
  res.base={g:r.g27,i:r.i27,ca:r.ca27,fb:r.fb27,debt:r.debt27};
  return res;
}
function run(s,pol){var o=simulate(s);var f=finish(o,s,pol||"none");f.raw=o;return f}
var CAP=["foodShare","importRepl","rollover","extShare","pumpShare","tauOil","tauMin","tauAgri"];
function scaledPar(m){var o={};Object.keys(PAR).forEach(function(k){var v=PAR[k]*m;if(CAP.indexOf(k)>=0)v=Math.min(v,1);o[k]=v});return o}
function runWith(p,s,pol){var old=PAR;PAR=p;try{return run(s,pol)}finally{PAR=old}}
var RK=["dGDP","inf","dep","dCA","dFB","dDebt","jobs","rhi"];
function runRange(s,pol){var c=run(s,pol);if(!c.ok)return c;var lo=runWith(scaledPar(0.65),s,pol),hi=runWith(scaledPar(1.4),s,pol);c.rg={};RK.forEach(function(k){var v=[c[k],lo[k],hi[k]].filter(function(x){return x!=null});c.rg[k]=[Math.min.apply(null,v),Math.max.apply(null,v)]});return c}
function rgTxt(f,k,d,suf){if(!f.rg||!f.rg[k])return "";var a=f.rg[k];if(Math.abs(a[1]-a[0])<Math.pow(10,-(d==null?1:d)))return "";return "range "+sgn(a[0],d)+(suf||"")+" to "+sgn(a[1],d)+(suf||"")}

/* ================= STATE ================= */
var S={type:"commodity",c:"CIV",com:"cocoa",size:-30,months:12,mult:1,fxMult:1,pols:["none","exportSupport","fx","transfers"]};
try{var ss=JSON.parse(localStorage.getItem("aspo-state-v2")||"null");if(ss&&BY[ss.c]&&TYPES[ss.type])S=Object.assign(S,ss)}catch(e){}
function save(){try{localStorage.setItem("aspo-state-v2",JSON.stringify(S));localStorage.setItem("aspo-par-v2",JSON.stringify(PAR))}catch(e){}}
function shockTitle(s){s=s||S;var r=BY[s.c];
  if(s.type==="commodity"){var c=commodities(r).filter(function(q){return q.k===s.com})[0];return (c?c.n:"Exports")+" export value "+sgn(s.size,0)+"% · "+r.n}
  if(s.type==="oil")return "Brent crude at $"+s.size+" · "+r.n;
  if(s.type==="harvest")return "Staple harvest −"+s.size+"% · "+r.n;
  return "Borrowing rates +"+fmt(s.size,1)+" pp · "+r.n}
function durTxt(s){return s.type==="harvest"?"one season":(s.months>=24?(s.months/12)+" years":s.months+" months")}

/* ================= ALERTS (real, sourced) ================= */
var nInt=DATA.filter(function(r){return r.int!=null&&r.rev&&r.int/r.rev>0.2}).length;
var ALERTS=[
 {sev:"crit",sevT:"Alert",type:"Commodity · energy",title:"Global oil price surge",date:"Aug–Sep 2026",
  obs:"World Bank: Brent averaged $90.9 a barrel in August 2026, up from $83.4 in July (2025 average: $69.0). Market prices then rose about 20% more, to $105 by 25 September; market reports link this to Middle East supply risks.",
  trace:["Oil price ↑","Fuel import bill ↑","Currency","Pump prices","Transport and food","Inflation","Monetary policy"],
  src:[["World Bank Pink Sheet, 2 Sep","https://thedocs.worldbank.org/en/doc/74e8be41ceb20fa0da750cda2f6b9e4e-0050012026/related/CMO-Pink-Sheet-September-2026.pdf"],["Market reports, 10–25 Sep","https://finance.yahoo.com/energy/articles/current-price-oil-september-10-123000544.html"]],
  sim:{type:"oil",c:"ETH",size:105,months:12},simT:"Ethiopia, Brent $105 for 12 months"},
 {sev:"crit",sevT:"Alert",type:"Climate",title:"Wetter-than-normal rains forecast across the Greater Horn",date:"18 Aug 2026",
  obs:"ICPAC (IGAD's climate centre) forecasts wetter-than-normal October–December rains in all ten Greater Horn countries as El Niño strengthens and the Indian Ocean Dipole turns positive, with a 90% chance of enhanced rainfall in southern Ethiopia, central-southern Somalia and neighbouring areas.",
  interp:"Interpretation: heavy seasonal rains raise the risk of flooding, crop and road damage.",
  trace:["Heavy rainfall","Flooding","Crop and transport losses","Food supply","Food prices","Household welfare","Inflation","Monetary policy"],
  src:[["ICPAC, GHACOF74","https://www.icpac.net/news/the-greater-horn-of-africa-is-expected-to-experience-a-wetter-than-normal-october-december-ond-2026-season-as-el-ni%C3%B1o-strengthens/"]],
  sim:{type:"harvest",c:"SOM",size:15,months:12},simT:"Somalia, staple harvest −15%"},
 {sev:"warn",sevT:"Warning",type:"Commodity · export price",title:"Cocoa price fall hits West African farm incomes",date:"Aug–Sep 2026",
  obs:"World Bank: cocoa averaged $5.95 a kg in August 2026, 19% below July–September 2025 ($7.33) and 24% below the 2025 average ($7.80). Côte d'Ivoire cut the 2026/27 farmgate price by 57%, to 1,200 CFA francs per kg (1 Sep).",
  trace:["Cocoa price ↓","Export earnings ↓","Farm incomes ↓","Rural spending ↓","Revenue ↓","GDP"],
  src:[["World Bank Pink Sheet, 2 Sep","https://thedocs.worldbank.org/en/doc/74e8be41ceb20fa0da750cda2f6b9e4e-0050012026/related/CMO-Pink-Sheet-September-2026.pdf"],["Farmgate decision (Ecofin, 1 Sep)","https://www.ecofinagency.com/news-agriculture/0209-58534-ivory-coast-cuts-cocoa-farmgate-price-57-for-2026/27-crop"]],
  sim:{type:"commodity",c:"CIV",com:"cocoa",size:-30,months:12},simT:"Côte d'Ivoire, cocoa export value −30%"},
 {sev:"warn",sevT:"Warning",type:"Geopolitical · trade",title:"Houthis take control of the Bab al-Mandeb strait",date:"11–13 Sep 2026",
  obs:"The Houthis captured Mocha and Mayyun island, giving them control of the strait that carries about 12% of global trade. Earlier attacks cut Egypt's Suez Canal revenue by about $7 billion in 2023–24.",
  trace:["Shipping risk ↑","Rerouting via the Cape","Freight costs and delays","Export volumes ↓ and import prices ↑","Suez revenue ↓ (Egypt)","Currency","Inflation"],
  src:[["Al Jazeera, 13 Sep (news report; institutional source pending)","https://www.aljazeera.com/economy/2026/9/13/red-sea-nations-watch-as-houthis-seize-bab-al-mandeb-strait"]],
  sim:null,simT:"Shipping and Suez channels are not yet in the rapid engine"},
 {sev:"warn",sevT:"Warning",type:"Fiscal",title:"Interest bills are squeezing budgets",date:"IMF, Apr 2026",
  obs:"IMF Fiscal Monitor: interest takes more than 20% of government revenue in "+nInt+" African economies in 2026; in Egypt it takes 89% and in Malawi 44%.",
  trace:["Borrowing rates ↑","Interest bill ↑","Fiscal space ↓","Development spending ↓","Infrastructure","GDP"],
  src:[["IMF Fiscal Monitor, Apr 2026","https://www.imf.org/external/datamapper/datasets/FM"]],
  sim:{type:"rates",c:"EGY",size:2,months:24},simT:"Egypt, borrowing rates +2 pp over 2 years"},
 {sev:"ok",sevT:"Opportunity",type:"Commodity · windfall",title:"Copper up 46% in a year",date:"Aug 2026",
  obs:"World Bank: copper averaged $14,326 a tonne in August 2026, 46% above July–September 2025 ($9,808). Copper exports are worth about "+Math.round((BY.ZMB.flag.filter(function(f){return f.k==="copper"})[0]||{e:30}).e)+"% of Zambia's GDP (UN Comtrade).",
  trace:["Copper price ↑","Export earnings ↑","FX inflows","Currency","Royalties and revenue","Debt sustainability"],
  src:[["World Bank Pink Sheet, 2 Sep","https://thedocs.worldbank.org/en/doc/74e8be41ceb20fa0da750cda2f6b9e4e-0050012026/related/CMO-Pink-Sheet-September-2026.pdf"],["UN Comtrade","https://comtradeplus.un.org/"]],
  sim:{type:"commodity",c:"ZMB",com:"copper",size:20,months:12},simT:"Zambia, copper export value +20%"},
 {sev:"warn",sevT:"Warning",type:"Commodity · food imports",title:"Wheat and maize import prices rising",date:"Aug 2026",
  obs:"World Bank: wheat (US hard red winter) averaged $330 a tonne in August 2026, 41% above July–September 2025 ($233); maize averaged $224, up 17%. Economies that import much of their food face higher bills.",
  trace:["Grain prices ↑","Food import bill ↑","Currency","Flour and bread prices","Food inflation","Household welfare","Monetary policy"],
  src:[["World Bank Pink Sheet, 2 Sep","https://thedocs.worldbank.org/en/doc/74e8be41ceb20fa0da750cda2f6b9e4e-0050012026/related/CMO-Pink-Sheet-September-2026.pdf"]],
  sim:null,simT:"Food import-price model in development"}
];
/* ================= BUILDER ================= */
$("#bCountry").innerHTML=SORTED.map(function(r){return '<option value="'+r.c+'">'+esc(r.n)+'</option>'}).join("");
function syncBuilder(){
  var T=TYPES[S.type];
  $$("#bType button").forEach(function(b){b.setAttribute("aria-pressed",String(b.getAttribute("data-v")===S.type))});
  setTimeout(renderWhatIf,0);
  $("#bCountry").value=S.c;
  var cs=commodities(BY[S.c]);$("#fCom").hidden=S.type!=="commodity";
  $("#bCom").innerHTML=cs.length?cs.map(function(q){return '<option value="'+q.k+'">'+esc(q.n)+' · '+fmt(q.e,1)+'% of GDP</option>'}).join(""):'<option value="">No exposure data</option>';
  if(S.type==="commodity"){if(!cs.some(function(q){return q.k===S.com}))S.com=cs.length?cs[0].k:"";$("#bCom").value=S.com}
  var sz=$("#bSize");sz.min=T.min;sz.max=T.max;sz.step=T.step;if(S.size<T.min||S.size>T.max)S.size=T.def;sz.value=S.size;
  $("#lSize").textContent=T.lab;$("#eMin").textContent=(T.unit==="$"?"$":"")+T.min+(T.unit!=="$"?T.unit.replace("pp"," pp"):"");$("#eMax").textContent=(T.unit==="$"?"$":"")+(T.max>0&&T.unit==="%"&&S.type==="commodity"?"+":"")+T.max+(T.unit!=="$"?T.unit.replace("pp"," pp"):"");$("#eMid").textContent=T.mid;
  $("#oSize").textContent=S.type==="oil"?"$"+S.size:S.type==="rates"?"+"+fmt(S.size,1)+" pp":S.type==="harvest"?"−"+S.size+"%":sgn(S.size,0)+"%";
  if(T.dur.indexOf(S.months)<0)S.months=T.ddef;
  $("#bDur").innerHTML=T.dur.map(function(m){return '<button type="button" data-v="'+m+'" aria-pressed="'+(m===S.months)+'">'+(S.type==="harvest"?"One season":m>=24?(m/12)+" years":m+" months")+'</button>'}).join("");
  var r=BY[S.c],h={commodity:"Export value can fall through price or volume. "+(r.peg?r.n+" has a currency peg, so the exchange-rate channel is switched off.":""),oil:r.net==null?"No recent fuel trade data for "+r.n+".":(r.net<0?r.n+" is a net fuel importer ("+fmt(r.net,1)+"% of GDP).":r.n+" is a net fuel exporter (+"+fmt(r.net,1)+"% of GDP)."),harvest:"Agriculture is "+(r.agr==null?"n/a":fmt(r.agr,1)+"%")+" of GDP in "+r.n+"; "+(r.aemp==null?"n/a":fmt(r.aemp,0)+"%")+" of workers are in farming.",rates:"Government debt is "+(r.debt26==null?"n/a":fmt(r.debt26,0)+"%")+" of GDP; interest takes "+(r.int!=null&&r.rev?fmt(r.int/r.rev*100,0)+"%":"n/a")+" of revenue."}[S.type];
  $("#bHint").textContent=h;
}
$("#bType").addEventListener("click",function(e){var b=e.target.closest("button");if(!b)return;S.type=b.getAttribute("data-v");S.size=TYPES[S.type].def;S.months=TYPES[S.type].ddef;syncBuilder();save();refreshBar()});
$("#bCountry").addEventListener("change",function(){S.c=this.value;syncBuilder();save();refreshBar()});
$("#bCom").addEventListener("change",function(){S.com=this.value;save();refreshBar()});
$("#bSize").addEventListener("input",function(){S.size=+this.value;syncBuilder();save();refreshBar()});
$("#bDur").addEventListener("click",function(e){var b=e.target.closest("button");if(!b)return;S.months=+b.getAttribute("data-v");syncBuilder();save();refreshBar()});
$("#bRun").addEventListener("click",function(){S.mult=1;S.fxMult=1;save();location.hash="transmission"});
function renderWhatIf(){
  var f=runRange(Object.assign({},S,{mult:1,fxMult:1}),"none"),r=BY[S.c];
  if(!f.ok){$("#wiKpis").innerHTML='<p class="muted" style="grid-column:1/-1">'+esc(f.msg)+'</p>';$("#wiWhy").innerHTML="";return}
  function k(t,v,rg,cls,base){return '<div class="kpi '+cls+'"><span class="k">'+t+'</span><span class="v">'+v+'</span><span class="rg">'+(rg||"&nbsp;")+'</span><span class="d">'+(base||"")+'</span></div>'}
  $("#wiKpis").innerHTML=k("GDP growth",sgn(f.dGDP,2)+" pp",rgTxt(f,"dGDP",2),nodeCls(f.dGDP,true),f.base.g!=null?"2027: "+fmt(f.base.g,1)+"% → "+fmt(f.base.g+f.dGDP,1)+"%":"")+
   k("Inflation",sgn(f.inf,2)+" pp",rgTxt(f,"inf",2),nodeCls(-f.inf,true),f.base.i!=null?"2027: "+fmt(f.base.i,1)+"% → "+fmt(f.base.i+f.inf,1)+"%":"")+
   k("Exchange rate",r.peg?"Pegged":fmt(Math.abs(f.dep),1)+"% "+(f.dep>0?"weaker":"stronger"),r.peg?"":rgTxt(f,"dep",1,"%"),r.peg?"":nodeCls(-f.dep,true),r.peg?"No FX channel":"+ = weaker currency")+
   k("Fiscal balance",sgn(f.dFB,2)+"% GDP",rgTxt(f,"dFB",2),nodeCls(f.dFB,true),"Jobs: "+(f.jobs==null?"n/a":sgn(f.jobs,0)+"k"));
  $("#wiWhy").innerHTML=chainFor(f).map(function(n,j){return (j?'<span class="a">→</span>':'')+'<span class="s">'+esc(n[0])+' <b class="mono">'+esc(n[1])+'</b></span>'}).join("");
}

/* ================= AI helper ================= */
var AI_OK=null;
function callAI(task,payload){return fetch("/api/analyst",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({task:task,payload:payload})}).then(function(r){if(r.status===501||r.status===404||r.status===405){AI_OK=false;throw {code:"off"}}return r.json().then(function(j){if(!r.ok)throw {code:"err",message:j.error||("HTTP "+r.status)};AI_OK=true;return j})})}
function aiOffNote(){return '<p class="note">The AI layer is not switched on for this site yet, so the built-in rules and templates are used instead. See Methods &amp; Transparency → AI layer.</p>'}

/* rule-based classifier */
var KW=[["climate",/flood|rainfall|heavy rain|drought|el ni|la ni|cyclone|heatwave|locust|harvest failure|poor harvest|dry spell/i],["fiscal",/debt|eurobond|bond|yield|interest|imf programme|imf program|default|deficit|budget|tax|revenue|rating/i],["commodity",/oil|brent|fuel|petrol|diesel|cocoa|tea|coffee|copper|gold|cotton|price fall|prices fall|commodity|farmgate/i],["trade",/tariff|shipping|red sea|suez|port|export ban|freight|agoa|trade/i],["financial",/shilling|naira|cedi|rand|kwacha|currency|exchange rate|bank|liquidity|reserves/i],["governance",/coup|election|protest|unrest|corruption|sanction/i],["geopolitical",/war|conflict|houthi|attack|strait|militar/i],["health",/outbreak|cholera|ebola|mpox|pandemic|epidemic/i]];
var COMKW={cocoa:/cocoa/i,coffee:/coffee/i,copper:/copper/i,gold:/gold/i,cotton:/cotton/i,tobacco:/tobacco/i,diamonds:/diamond/i,cashew:/cashew/i,uranium:/uranium/i,iron:/iron ore/i,manganese:/manganese/i};
function ruleClassify(t){
  if(/export ban|bans? [a-z ]*exports?|export restriction/i.test(t)){var cc=DATA.filter(function(r){return new RegExp("\\b"+r.n+"\\b","i").test(t)}).map(function(r){return r.c});return {type:"trade",title:t.slice(0,80),countries:cc,channels:["Export ban","Regional supply ↓","Import prices in neighbours ↑","Food prices","Inflation","Household welfare","Monetary policy"],simulate:null,confidence:"medium",summary:"Classified by keyword rules as a trade and food-security shock"+(cc.length?" originating in "+cc.map(function(c){return BY[c].n}).join(", "):"")+". The rule-based tracer cannot size cross-border effects; use the Harvest simulator for an importing neighbour, or switch on the AI layer."}}
  var hits=KW.filter(function(k){return k[1].test(t)}).map(function(k){return k[0]});var type=hits[0]||"trade";
  var ctry=DATA.filter(function(r){var nm=r.n.replace("Côte d'Ivoire","Ivory Coast|Côte d'Ivoire|Cote d'Ivoire").replace("DR Congo","DR Congo|Democratic Republic of the Congo|DRC");return new RegExp("\\b("+nm+")\\b","i").test(t)}).map(function(r){return r.c});
  var sim=null,c=ctry[0]||S.c;
  if(/oil|brent|fuel|petrol|diesel/i.test(t))sim={shock:"oil",country:c,size:105};
  else{for(var k in COMKW){if(COMKW[k].test(t)){var cc=DATA.filter(function(r){return (r.flag||[]).some(function(f){return f.k===k})}).map(function(r){return r.c});var pick=ctry.filter(function(x){return cc.indexOf(x)>=0})[0]||cc[0];if(pick){sim={shock:"commodity",country:pick,com:k,size:/rise|up|surge|jump|high/i.test(t)&&!/fall|cut|drop|down|decline|slump/i.test(t)?20:-30}}break}}}
  if(!sim&&type==="climate")sim={shock:"harvest",country:c,size:20};
  if(!sim&&type==="fiscal")sim={shock:"rates",country:c,size:2};
  var CH={climate:["Weather event","Crop and infrastructure damage","Food supply","Food prices","Household welfare","Inflation","Monetary policy"],fiscal:["Borrowing costs","Interest bill","Fiscal space","Development spending","Investment","GDP"],commodity:["Commodity price","Export earnings or import bill","Current account","Exchange rate","Inflation","Revenue","GDP"],trade:["Trade disruption","Freight costs and delays","Export volumes","Import prices","Exchange rate","Inflation"],financial:["Market pressure","Exchange rate","Imported inflation","Interest rates","Credit","GDP"],governance:["Political event","Confidence and risk premium","Capital flows","Exchange rate","Investment","GDP"],geopolitical:["Security event","Trade routes and energy","Prices","Exchange rate","Inflation","GDP"],health:["Outbreak","Labour supply and mobility","Services and trade","Health spending","Fiscal balance","GDP"]};
  return {type:type,title:t.slice(0,80),countries:ctry.slice(0,6),channels:CH[type],simulate:sim,confidence:hits.length?"medium":"low",summary:"Classified by keyword rules as a "+type+" shock. "+(ctry.length?"Countries named: "+ctry.map(function(x){return BY[x].n}).join(", ")+".":"No African country was named, so exposure is assessed across the continent.")};
}
function renderScan(res,ai){
  var sim=res.simulate||null,btn="";
  if(sim&&sim.shock&&BY[sim.country]){btn='<button class="btn primary" id="scanSim" type="button">Run suggested simulation →</button>';window.__scanSim=sim}
  $("#scanOut").innerHTML='<div class="panel" style="background:var(--surface2)"><div class="meta" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px"><span class="pill info">'+esc(res.type)+'</span><span class="pill off">Confidence: '+esc(res.confidence||"n/a")+'</span>'+(ai?'<span class="ai">AI</span>':'<span class="pill off">Rule-based</span>')+'</div><p style="margin-bottom:8px">'+esc(res.summary||"")+'</p><div class="lab" style="margin-bottom:4px">Traced channels</div><div class="trace">'+(res.channels||[]).map(function(t,j){return (j?'<span class="a">→</span>':'')+'<span class="s">'+esc(t)+'</span>'}).join("")+'</div>'+((res.countries||[]).length?'<p class="small" style="margin-top:8px">Most exposed: '+res.countries.filter(function(c){return BY[c]}).map(function(c){return esc(BY[c].n)}).join(", ")+'</p>':'')+(btn?'<div style="margin-top:10px">'+btn+'</div>':'')+'</div>'+(ai?'':aiOffNote());
}
$("#scanBtn").addEventListener("click",function(){
  var t=$("#scanIn").value.trim();if(!t)return;var b=this;b.disabled=true;b.textContent="Scanning…";
  callAI("classify",{text:t.slice(0,4000)}).then(function(j){if(j.result)renderScan(j.result,true);else renderScan(ruleClassify(t),false)}).catch(function(e){renderScan(ruleClassify(t),false);if(e&&e.code==="err")$("#scanOut").insertAdjacentHTML("beforeend",'<p class="note">AI error: '+esc(e.message)+'</p>')}).then(function(){b.disabled=false;b.textContent="Classify and trace"});
});
$("#scanOut").addEventListener("click",function(e){if(!e.target.closest("#scanSim"))return;var q=window.__scanSim;S.type=q.shock;S.c=q.country;S.size=+q.size||TYPES[q.shock].def;S.months=TYPES[q.shock].ddef;if(q.com)S.com=q.com;else if(q.shock==="commodity"){var cs=commodities(BY[S.c]);S.com=cs.length?cs[0].k:""}S.mult=1;S.fxMult=1;save();syncBuilder();location.hash="transmission"});

/* ================= MAP ================= */
var ISL=["CPV","MUS","SYC","COM","STP"];
function drawMap(el,fillFn,tipFn,onClick,sel){
  var g='<defs><pattern id="h-'+el.id+'" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="var(--nodata)"/><line x1="0" y1="0" x2="0" y2="6" stroke="var(--base)" stroke-width="1.5"/></pattern></defs>';
  Object.keys(MAP.shapes).forEach(function(c){var f=c==="ESH"?"var(--nodata)":fillFn(BY[c]);if(f==="hatch")f="url(#h-"+el.id+")";g+='<path d="'+MAP.shapes[c]+'" fill="'+(f||"var(--nodata)")+'" data-c="'+c+'"'+(c===sel?' class="sel"':'')+'/>'});
  ISL.forEach(function(c){var p=MAP.small[c];var f=fillFn(BY[c]);if(f==="hatch")f="url(#h-"+el.id+")";g+='<circle cx="'+p[0]+'" cy="'+p[1]+'" r="6" fill="'+(f||"var(--nodata)")+'" data-c="'+c+'"'+(c===sel?' stroke-width="2"':'')+'/>'});
  el.innerHTML='<svg viewBox="0 0 '+MAP.W+' '+MAP.H+'" role="img" aria-label="Map of Africa">'+g+'</svg><div class="tip" hidden></div>';
  var svg=el.querySelector("svg"),tip=el.querySelector(".tip");
  svg.addEventListener("pointermove",function(ev){var t=ev.target.closest("[data-c]");if(!t||t.getAttribute("data-c")==="ESH"){tip.hidden=true;return}var r=BY[t.getAttribute("data-c")],box=el.getBoundingClientRect();tip.hidden=false;tip.innerHTML='<b>'+esc(r.n)+'</b><br>'+tipFn(r);tip.style.left=(ev.clientX-box.left)+"px";tip.style.top=(ev.clientY-box.top)+"px"});
  svg.addEventListener("pointerleave",function(){tip.hidden=true});
  svg.addEventListener("click",function(ev){var t=ev.target.closest("[data-c]");if(t&&t.getAttribute("data-c")!=="ESH")onClick(t.getAttribute("data-c"))});
}
var NEG=["#8E2C1F","#C4553A","#E89A7A","#F6D2C2"],POS=["#D2E6EE","#8CC0D4","#3E8FAE","#1B5E7A"],MID="#E7EAE9",SEQ=["#FBEAD6","#F4C48E","#E08E45","#B85A1E","#7E3510"];
function bin(bins,cols,v){if(v==null)return null;for(var i=0;i<bins.length;i++)if(v<bins[i])return cols[i];return cols[cols.length-1]}
var IMPB={bins:[-2,-1,-0.5,-0.1,0.1,0.5,1,2],cols:NEG.concat([MID]).concat(POS),lab:["below −2","−2 to −1","−1 to −0.5","−0.5 to −0.1","little change","0.1 to 0.5","0.5 to 1","1 to 2","above 2"]};

/* ================= EXPOSURE ================= */
function expMetric(){
  if(S.type==="commodity"){var com=commodities(BY[S.c]).filter(function(q){return q.k===S.com})[0];var gk=com?(GROUPS[com.k]?com.k:FLAGGROUP[com.k]):"food";var g=GROUPS[gk];
    if(com&&FLAGTYPE[com.k]){var kk=com.k;return {name:com.n+" exports, % of GDP (UN Comtrade)",get:function(r){var f=(r.flag||[]).filter(function(q){return q.k===kk})[0];return f?f.e:null},group:gk,t:FLAGTYPE[kk],flag:kk}}
    return {name:g.n+" exports, % of GDP",get:function(r){if(gk==="oilx")return r.net!=null&&r.net>0?r.net:0;return r[g.f]},group:gk,t:g.t}}
  if(S.type==="oil")return {name:"Net fuel trade, % of GDP",get:function(r){return r.net},signed:true};
  if(S.type==="harvest")return {name:"Agriculture, % of GDP",get:function(r){return r.agr}};
  return {name:"Interest, % of government revenue (2026)",get:function(r){return r.int!=null&&r.rev?r.int/r.rev*100:null}};
}
function contImpact(r){ // same shock applied to every country
  var s=Object.assign({},S,{c:r.c,mult:1,fxMult:1});
  if(S.type==="commodity"&&expMetric().flag){if(!(r.flag||[]).some(function(q){return q.k===S.com}))return null;var ff=run(s,"none");return ff.ok?ff.dGDP:null}
  if(S.type==="commodity"){var M=expMetric(),e=M.get(r);if(e==null||e<=0)return null;var fake={k:"__g",n:"g",e:e,t:M.t};
    var P=PAR,m=fake.t==="agri"?P.mAgri:fake.t==="oil"?P.mOil:P.mMin,x=e*S.size/100*S.months/12;return m*x}
  var f=run(s,"none");return f.ok?f.dGDP:null;
}
$("#expRank").addEventListener("click",function(e){var b=e.target.closest("[data-c]");if(!b)return;S.c=b.getAttribute("data-c");if(S.type==="commodity"&&!commodities(BY[S.c]).some(function(q){return q.k===S.com})){var cs=commodities(BY[S.c]);var gk=expMetric().group;var m=cs.filter(function(q){return q.k===gk||FLAGGROUP[q.k]===gk})[0]||cs[0];S.com=m?m.k:""}save();syncBuilder();refreshBar();renderProfile();renderExposure()});

/* ================= TRANSMISSION ================= */
function nodeCls(v,good){if(v==null||Math.abs(v)<0.005)return "flat";return (good?v>0:v<0)?"pos":"neg"}
function chainFor(f){
  var o=f.raw,r=BY[S.c],N=[];
  function n(k,v,note,cls){N.push([k,v,note,cls])}
  var fx=r.peg?"Pegged":fmt(Math.abs(f.dep),1)+"% "+(f.dep>0?"weaker":"stronger");
  if(S.type==="commodity"){n(o.com.n+" exports",sgn(S.size,0)+"%","Value change, "+durTxt(S),S.size<0?"neg":"pos");n("Export earnings",(o.exportsUsd<0?"−$":"+$")+fmt(Math.abs(o.exportsUsd),2)+" bn",sgn(o.x,2)+"% of GDP",nodeCls(o.x,true));n("Current account",sgn(f.dCA,2)+"%","of GDP",nodeCls(f.dCA,true));n("Exchange rate",fx,r.peg?"No FX channel":(f.dep>0?"Depreciation":"Appreciation"),r.peg?"flat":nodeCls(-f.dep,true));n("Imported inflation",sgn(f.inf,2)+" pp","via the currency",nodeCls(-f.inf,true));n("Household income",sgn(f.rhi,2)+" pp","real, rough",nodeCls(f.rhi,true));n("Government revenue",sgn(f.dFB,2)+"%","of GDP",nodeCls(f.dFB,true));n("GDP growth",sgn(f.dGDP,2)+" pp","vs IMF baseline",nodeCls(f.dGDP,true))}
  else if(S.type==="oil"){n("Oil price","$"+S.size,sgn(o.b*100,0)+"% vs $87 before the shock",o.b>0?"neg":"pos");if(o.importer){n("Fuel import bill",(o.exportsUsd<0?"+$":"−$")+fmt(Math.abs(o.exportsUsd),2)+" bn",sgn(-o.x,2)+"% of GDP",nodeCls(o.x,true))}else{n("Oil export earnings",(o.exportsUsd<0?"−$":"+$")+fmt(Math.abs(o.exportsUsd),2)+" bn",sgn(o.x,2)+"% of GDP",nodeCls(o.x,true))}n("Exchange rate",fx,r.peg?"No FX channel":(f.dep>0?"Depreciation":"Appreciation"),r.peg?"flat":nodeCls(-f.dep,true));n("Pump and transport prices",o.importer?sgn(o.b*PAR.pumpShare*100,1)+"%":"Limited","Pump price change",o.importer?nodeCls(-o.b,true):"flat");n("Inflation",sgn(f.inf,2)+" pp","incl. second-round",nodeCls(-f.inf,true));n("Household income",sgn(f.rhi,2)+" pp","real, rough",nodeCls(f.rhi,true));n("Monetary policy",f.inf>0.5?"Pressure to tighten":f.inf<-0.3?"Room to ease":"Little pressure","",f.inf>0.5?"neg":"flat");n("GDP growth",sgn(f.dGDP,2)+" pp","vs IMF baseline",nodeCls(f.dGDP,true))}
  else if(S.type==="harvest"){n("Staple harvest","−"+S.size+"%","One season","neg");n("Farm output",sgn(-o.lost,2)+"%","of GDP","neg");n("Food imports",sgn(-f.dCA,2)+"%","of GDP more imports","neg");n("Food prices",sgn(o.foodP,0)+"%","staples",nodeCls(-o.foodP,true));n("Inflation",sgn(f.inf,2)+" pp","food weight "+fmt(PAR.foodW*100,0)+"%",nodeCls(-f.inf,true));n("Household welfare",sgn(f.rhi,2)+" pp","real income",nodeCls(f.rhi,true));n("Monetary policy",f.inf>0.5?"Pressure to tighten":"Little pressure","",f.inf>0.5?"neg":"flat");n("GDP growth",sgn(f.dGDP,2)+" pp","incl. linkages",nodeCls(f.dGDP,true))}
  else{n("Borrowing rates","+"+fmt(S.size,1)+" pp","on new and refinanced debt","neg");n("Interest bill",sgn(o.dInt,2)+"%","of GDP after "+durTxt(S),"neg");n("Interest / revenue",o.intRev0==null?"n/a":fmt(o.intRev0,0)+"% → "+fmt(o.intRev1,0)+"%","",o.intRev1>o.intRev0?"neg":"flat");n("Fiscal space",sgn(f.dFB,2)+"%","fiscal balance, % of GDP",nodeCls(f.dFB,true));n("Development spending","At risk","if deficit targets hold","neg");n("Debt",sgn(f.dDebt,2)+"%","of GDP",nodeCls(-f.dDebt,true));n("GDP growth",sgn(f.dGDP,2)+" pp","crowding-out",nodeCls(f.dGDP,true))}
  return N;
}
function chainHTML(N){return N.map(function(x,i){return (i?'<span class="arrow" aria-hidden="true">→</span>':'')+'<div class="node '+x[3]+'"><span class="nk">'+esc(x[0])+'</span><span class="nv">'+esc(x[1])+'</span><span class="nn">'+esc(x[2])+'</span></div>'}).join("")}
var SECT={commodity:[["Agriculture",3,"Farm incomes and export crops"],["Industry",1,"Processing and inputs"],["Energy",1,"Little direct effect"],["Trade",3,"Export earnings, current account"],["Finance",2,"Currency, bank exposure to exporters"],["Government",2,"Export levies, royalties"],["Households",2,"Rural incomes, imported prices"],["Employment",2,"Farm and processing jobs"]],
 oil:[["Agriculture",2,"Fuel and fertiliser costs"],["Industry",2,"Energy and transport costs"],["Energy",3,"Fuel import bill, pump prices"],["Trade",3,"Import bill, current account"],["Finance",2,"Currency and interest rates"],["Government",2,"Subsidies or VAT revenue"],["Households",3,"Fares and food prices"],["Employment",1,"Transport and logistics"]],
 harvest:[["Agriculture",3,"Output and farm incomes"],["Industry",2,"Food processing, milling"],["Energy",1,"Little direct effect"],["Trade",2,"Food imports"],["Finance",1,"Farm credit"],["Government",2,"Revenue, relief spending"],["Households",3,"Food prices, poverty"],["Employment",3,"Farm labour income"]],
 rates:[["Agriculture",1,"Indirect"],["Industry",2,"Credit costs"],["Energy",1,"Indirect"],["Trade",1,"External interest"],["Finance",3,"Bond yields, banks' holdings"],["Government",3,"Interest bill, fiscal space"],["Households",2,"Services if spending is cut"],["Employment",2,"Public investment"]]};
var MODELS={
 commodity:[["Terms-of-trade and export model","live"],["Exchange-rate pass-through","live"],["Fiscal revenue model","live"],["Input–output sector model","dev"],["CGE model","plan"],["Household microsimulation","plan"]],
 oil:[["Oil import-bill model","live"],["Pump-price and inflation model","live"],["Exchange-rate pass-through","live"],["VAR / ARDL inflation model","dev"],["CGE model","plan"]],
 harvest:[["Agricultural output model","live"],["Food price and inflation model","live"],["Climate exposure layer","dev"],["Input–output sector model","dev"],["Household microsimulation","plan"]],
 rates:[["Debt-service model","live"],["Fiscal space model","live"],["Debt sustainability analysis","dev"],["CGE model","plan"]]};
var STATUS={live:["Live","ok"],proto:["Prototype","acc"],dev:["In development","warn"],plan:["Planned","off"]};
function narrative(f){
  var r=BY[S.c],o=f.raw;
  if(!f.ok)return f.msg;
  var base="Under the baseline, the IMF projected "+(r.g27!=null?fmt(r.g27,1)+"% growth and "+fmt(r.i27,1)+"% inflation in 2027":"no 2027 figures")+" for "+r.n+". ";
  if(S.type==="commodity")return base+"A "+Math.abs(S.size)+"% "+(S.size<0?"fall":"rise")+" in "+o.com.n.toLowerCase()+" export value for "+durTxt(S)+" "+(S.size<0?"removes":"adds")+" about $"+fmt(Math.abs(o.exportsUsd),2)+" billion ("+fmt(Math.abs(o.x),2)+"% of GDP). "+(r.peg?"Because the currency is pegged, the exchange rate does not adjust, so the shock falls on incomes and the balance of payments rather than prices. ":"The currency "+(f.dep>0?"weakens":"strengthens")+" by about "+fmt(Math.abs(f.dep),1)+"%, changing inflation by "+sgn(f.inf,2)+" pp. ")+"Growth changes by "+sgn(f.dGDP,2)+" pp and the fiscal balance by "+sgn(f.dFB,2)+"% of GDP. These are first-round estimates from the live reduced-form models.";
  if(S.type==="oil")return base+(o.importer?r.n+" imports more fuel than it exports. At $"+S.size+" a barrel for "+durTxt(S)+", the fuel bill rises by about $"+fmt(Math.abs(o.exportsUsd),2)+" billion, inflation by "+sgn(f.inf,2)+" pp and growth changes by "+sgn(f.dGDP,2)+" pp.":r.n+" is a net fuel exporter, so higher prices add about $"+fmt(Math.abs(o.exportsUsd),2)+" billion in earnings and "+sgn(f.dFB,2)+"% of GDP to the budget.")+" Estimates hold volumes constant.";
  if(S.type==="harvest")return base+"A "+S.size+"% fall in staple output cuts farm output by about "+fmt(o.lost,2)+"% of GDP. Staple prices rise by about "+fmt(o.foodP,0)+"%, adding "+sgn(f.inf,2)+" pp to inflation, and growth changes by "+sgn(f.dGDP,2)+" pp including knock-on effects in processing and trade."+(o.farmWorkers!=null?" About "+fmt(o.farmWorkers,1)+" million people work in farming.":"");
  return base+"If borrowing rates rise by "+fmt(S.size,1)+" pp, repricing "+fmt(Math.min(1,PAR.rollover*S.months/12)*100,0)+"% of debt over "+durTxt(S)+" adds about "+fmt(o.dInt,2)+"% of GDP to the interest bill"+(o.intRev0!=null?", taking interest from "+fmt(o.intRev0,0)+"% to "+fmt(o.intRev1,0)+"% of revenue":"")+". If deficits are not allowed to widen, development spending has to give way.";
}
function renderTransmission(){
  var f=run(S,"none");
  renderTMap();
  if(!f.ok){$("#trSectors").innerHTML="";$("#trModels").innerHTML="";$("#trText").textContent="";return}
  $("#trSectors").innerHTML=SECT[S.type].map(function(s){return '<div class="sec"><b>'+s[0]+'</b><span class="lvl l'+s[1]+'"><i></i><i></i><i></i></span><span class="why">'+s[2]+'</span></div>'}).join("");
  $("#trModels").innerHTML='<div class="models">'+MODELS[S.type].map(function(m){var st=STATUS[m[1]];return '<span class="model '+m[1]+'">'+esc(m[0])+' <span class="pill '+st[1]+'">'+st[0]+'</span></span>'}).join("")+'</div><p class="small" style="margin-top:10px"><b>Level 1 estimate complete.</b> '+esc(ESC[S.type])+'</p><p class="note" style="margin-top:4px">Numbers on this page come from the live Level 1 models only.</p>';
  $("#trText").textContent=narrative(f);
}

/* ================= IMPACT ================= */
function kpi(k,v,d,cls){return '<div class="kpi '+(cls||"")+'"><span class="k">'+k+'</span><span class="v">'+v+'</span><span class="d">'+d+'</span></div>'}
function lvl(b,dv,dg){return b==null?'<span class="muted">n/a</span>':fmt(b+dv,dg==null?1:dg)}
function renderImpact(){
  var f=runRange(S,"none"),r=BY[S.c];
  if(!f.ok){$("#impKpis").innerHTML="";$("#impTable").innerHTML='<tbody><tr><td>'+esc(f.msg)+'</td></tr></tbody>';$("#impText").textContent="";return}
  var b=f.base;
  $("#impKpis").innerHTML=[kpi("GDP growth",sgn(f.dGDP,2)+" pp",(b.g!=null?fmt(b.g,1)+"% → "+fmt(b.g+f.dGDP,1)+"%":"")+'<br><span class="rg">'+rgTxt(f,"dGDP",2)+'</span>',nodeCls(f.dGDP,true)),kpi("Inflation",sgn(f.inf,2)+" pp",(b.i!=null?fmt(b.i,1)+"% → "+fmt(b.i+f.inf,1)+"%":"")+'<br><span class="rg">'+rgTxt(f,"inf",2)+'</span>',nodeCls(-f.inf,true)),kpi("Jobs",f.jobs==null?"n/a":sgn(f.jobs,0)+"k",'employment change, rough<br><span class="rg">'+rgTxt(f,"jobs",0,"k")+'</span>',f.jobs==null?"":nodeCls(f.jobs,true)),kpi("Fiscal balance",sgn(f.dFB,2)+"%",'of GDP<br><span class="rg">'+rgTxt(f,"dFB",2)+'</span>',nodeCls(f.dFB,true))].join("");
  $("#impStamp").textContent=stamp();
  var rows=[["GDP growth, %",b.g,f.dGDP,1,true],["Inflation, %",b.i,f.inf,1,false],["Current account, % of GDP",b.ca,f.dCA,1,true],["Fiscal balance, % of GDP",b.fb,f.dFB,1,true],["Government debt, % of GDP",b.debt,f.dDebt,1,false]];
  var html='<thead><tr><th>Indicator</th><th class="n">Baseline 2027</th><th class="n">Shock scenario</th><th class="n">Change</th><th class="n">Range</th></tr></thead><tbody>'+rows.map(function(x){var key={"GDP growth, %":"dGDP","Inflation, %":"inf","Current account, % of GDP":"dCA","Fiscal balance, % of GDP":"dFB","Government debt, % of GDP":"dDebt"}[x[0]];var g=f.rg&&f.rg[key];return '<tr><td>'+x[0]+'</td><td class="n">'+(x[1]==null?'<span class="muted">n/a</span>':fmt(x[1],x[3]))+'</td><td class="n">'+lvl(x[1],x[2],x[3])+'</td><td class="n '+(Math.abs(x[2])<0.005?"":((x[4]?x[2]>0:x[2]<0)?"pos":"neg"))+'">'+sgn(x[2],2)+'</td><td class="n muted">'+(g&&Math.abs(g[1]-g[0])>=0.005?sgn(g[0],2)+" to "+sgn(g[1],2):"")+'</td></tr>'}).join("")+
   '<tr><td>'+(S.type==="oil"&&f.raw.importer?"Fuel import bill, US$ bn":"Export earnings, US$ bn")+'</td><td class="n muted">—</td><td class="n muted">—</td><td class="n '+(f.exportsUsd==null?"":f.exportsUsd<0?"neg":"pos")+'">'+(f.exportsUsd==null?'<span class="muted">not estimated</span>':(S.type==="oil"&&f.raw.importer?sgn(-f.exportsUsd,2):sgn(f.exportsUsd,2)))+'</td></tr>'+
   '<tr><td>Exchange rate, % change (+ = weaker)</td><td class="n muted">—</td><td class="n muted">—</td><td class="n">'+(r.peg?"Pegged":sgn(f.dep,1))+'</td></tr>'+
   '<tr><td>Jobs, thousands</td><td class="n muted">—</td><td class="n muted">—</td><td class="n '+(f.jobs<0?"neg":f.jobs>0?"pos":"")+'">'+(f.jobs==null?'<span class="muted">n/a</span>':sgn(f.jobs,0))+'</td></tr>'+
   '<tr><td>Household real income, pp (welfare proxy)</td><td class="n muted">—</td><td class="n muted">—</td><td class="n '+(f.rhi<0?"neg":f.rhi>0?"pos":"")+'">'+sgn(f.rhi,2)+'</td></tr>'+
   (S.type==="harvest"&&f.raw.farmWorkers!=null?'<tr><td>People working in farming, millions (exposed)</td><td class="n">'+fmt(f.raw.farmWorkers,1)+'</td><td class="n muted">—</td><td class="n muted">—</td></tr>':'')+
   (S.type==="rates"&&f.raw.intRev0!=null?'<tr><td>Interest, % of revenue</td><td class="n">'+fmt(f.raw.intRev0,0)+'</td><td class="n">'+fmt(f.raw.intRev1,0)+'</td><td class="n neg">'+sgn(f.raw.intRev1-f.raw.intRev0,1)+'</td></tr>':'')+'</tbody>';
  $("#impTable").innerHTML=html;$$("#impTable tbody tr").forEach(function(tr){while(tr.children.length<5){var td=document.createElement("td");tr.appendChild(td)}});
  $("#impText").textContent=narrative(f);$("#impAi").innerHTML="";
}
function simPayload(){var f=run(S,"none"),r=BY[S.c];var pols={};POLICIES_FOR().forEach(function(p){var q=run(S,p);if(q.ok)pols[POLICIES[p].n]={gdp_pp:+q.dGDP.toFixed(2),inflation_pp:+q.inf.toFixed(2),fiscal_balance_pct_gdp:+q.dFB.toFixed(2),debt_pct_gdp:+q.dDebt.toFixed(2),jobs_thousands:q.jobs==null?null:Math.round(q.jobs),household_real_income_pp:+q.rhi.toFixed(2),reserves_change_usd_bn:+q.resUsed.toFixed(2),notes:q.notes}});
  return {shock:shockTitle(S),duration:durTxt(S),country:r.n,currency_peg:r.peg,baseline_2027:f.base,impact_no_action:f.ok?{gdp_pp:+f.dGDP.toFixed(2),inflation_pp:+f.inf.toFixed(2),current_account_pct_gdp:+f.dCA.toFixed(2),fiscal_balance_pct_gdp:+f.dFB.toFixed(2),debt_pct_gdp:+f.dDebt.toFixed(2),exchange_rate_pct:+f.dep.toFixed(2),jobs_thousands:f.jobs==null?null:Math.round(f.jobs),household_real_income_pp:+f.rhi.toFixed(2),export_or_import_change_usd_bn:f.exportsUsd==null?null:+f.exportsUsd.toFixed(2)}:f.msg,policies:pols,channels:f.ok?chainFor(f).map(function(n){return n[0]+": "+n[1]}):[],assumptions:PAR,models_used:MODELS[S.type].filter(function(m){return m[1]==="live"}).map(function(m){return m[0]}),data:"IMF WEO/Fiscal Monitor Apr 2026; World Bank WDI; UN Comtrade"}}
$("#explainBtn").addEventListener("click",function(){var b=this;b.disabled=true;$("#impAi").innerHTML='<p class="muted">Asking the analyst…</p>';
  callAI("explain",{sim:simPayload()}).then(function(j){$("#impAi").innerHTML='<div class="outbox"><div class="ai" style="margin-bottom:6px">AI explanation · check against the table</div><div class="out">'+esc(j.text||"")+'</div></div>'}).catch(function(e){$("#impAi").innerHTML=e&&e.code==="err"?'<p class="note">AI error: '+esc(e.message)+'</p>':aiOffNote()}).then(function(){b.disabled=false})});

/* ================= SCENARIOS ================= */
function cl(v,up){if(v==null||Math.abs(v)<0.005)return "";return (up?v>0:v<0)?"pos":"neg"}
function barRows(el,items){var max=Math.max.apply(null,items.map(function(x){return Math.abs(x[1])}).concat([0.01]));el.innerHTML=items.map(function(x){var w=Math.abs(x[1])/max*48;return '<div class="brow"><span>'+esc(x[0])+'</span><span class="btrack"><span class="z" style="left:50%"></span><span class="f" style="'+(x[1]<0?'right:50%':'left:50%')+';width:'+w.toFixed(1)+'%;background:'+(x[2]?(x[1]<0?"var(--ok)":"var(--crit)"):(x[1]<0?"var(--crit)":"var(--ok)"))+'"></span></span><span class="v">'+sgn(x[1],2)+'</span></div>'}).join("")}
function renderScenarios(){
  var r=BY[S.c],T=TYPES[S.type],dmin=T.dur[0],dmax=T.dur[T.dur.length-1],peg=r.peg;
  $("#scnSub").textContent="Four assumption sets for the same shock in "+r.n+", plus every current warning combined. Levels are 2027 outcomes against the IMF baseline; ranges show parameter uncertainty."+(peg?" "+r.n+"'s currency is pegged in every scenario, so there is no exchange-rate adjustment; stress scenarios do not relax the peg.":"");
  var V=[
   {n:"Mild",mult:0.5,months:Math.max(dmin,Math.min(S.months,Math.round(S.months/2))),k:0.8,fx:1,a:["shock ×0.5","shorter",("pass-through and multipliers −20%")]},
   {n:"Moderate",mult:1,months:S.months,k:1,fx:1,a:["as simulated","central parameters"]},
   {n:"Severe",mult:1.5,months:dmax,k:1.25,fx:1.25,a:["shock ×1.5","lasts "+(dmax>=24?dmax/12+" years":dmax+" months"),"pass-through and multipliers +25%",peg?"peg holds":"currency reacts ×1.25"]},
   {n:"Extreme",mult:2,months:dmax,k:1.4,fx:1.5,a:["shock ×2","lasts "+(dmax>=24?dmax/12+" years":dmax+" months"),"pass-through and multipliers +40%",peg?"peg holds":"currency reacts ×1.5"]}];
  if(S.type==="harvest")V.forEach(function(v){v.a=v.a.filter(function(x){return !/lasts|shorter/.test(x)})});
  V.forEach(function(v){var s=Object.assign({},S,{mult:v.mult,fxMult:v.fx,months:v.months});v.f=runWith(scaledPar(v.k),s,"none");v.lo=runWith(scaledPar(v.k*0.65),s,"none");v.hi=runWith(scaledPar(Math.min(v.k*1.4,2)),s,"none")});
  if(!V[1].f.ok){$("#scnTable").innerHTML='<tbody><tr><td>'+esc(V[1].f.msg)+'</td></tr></tbody>';$("#scnGdp").innerHTML="";$("#scnInf").innerHTML="";$("#durTable").innerHTML="";$("#scnTag").innerHTML="";return}
  // combined: current simulation + every other modelled active warning for this country
  var others=EWS.filter(function(w){return w.sim&&w.cls!=="opp"&&w.stage>=2&&w.list.some(function(q){return q.c===S.c})&&!(w.sim.type===S.type&&(w.sim.type!=="commodity"||w.sim.com===S.com))});
  var comb=null;if(others.length){comb={dGDP:V[1].f.dGDP,inf:V[1].f.inf,dCA:V[1].f.dCA,dFB:V[1].f.dFB,dDebt:V[1].f.dDebt,jobs:V[1].f.jobs};others.forEach(function(w){var g=run(simFor(w,S.c),"none");if(!g.ok)return;["dGDP","inf","dCA","dFB","dDebt"].forEach(function(k){comb[k]+=g[k]});if(comb.jobs!=null&&g.jobs!=null)comb.jobs+=g.jobs})}
  var b=V[1].f.base;
  var lvl=function(base,d){return base==null?'<span class="muted">n/a</span>':fmt(base+d,1)+'%'};
  var cell=function(base,d,dd,lo,hi,up){var c=Math.abs(d)<0.005?"":((up?d>0:d<0)?"pos":"neg");return '<td class="n"><b>'+lvl(base,d)+'</b><br><span class="small '+c+'">'+sgn(d,dd)+(lo!=null&&Math.abs(hi-lo)>=0.01?' <span class="muted">('+sgn(Math.min(lo,hi),dd)+' to '+sgn(Math.max(lo,hi),dd)+')</span>':'')+'</span></td>'};
  // warning tag
  var match=EWS.filter(function(w){return w.sim&&w.sim.type===S.type&&(S.type!=="commodity"||w.sim.com===S.com)&&w.list.some(function(q){return q.c===S.c})})[0];
  var sig=match?simFor(match,S.c):null,asSig=sig&&Math.abs(sig.size-S.size)<1e-9&&sig.months===S.months;
  var mst=match?(match.stage==null?["Opportunity","info"]:STAGE[match.stage]):null;
  $("#scnTag").innerHTML=match?'<span class="pill '+mst[1]+'">'+mst[0]+'</span> Matches the current '+(match.stage==null?'opportunity':'warning')+' <a href="#shock/'+match.id+'">'+esc(match.title)+'</a>. '+(asSig?'The <b>Moderate</b> row is the shock as signalled.':'Your simulation differs from the signalled shock ('+esc(shockTitle(sig).split(" · ")[0])+').'):'<span class="pill off">Hypothetical</span> No current warning matches this shock for '+esc(r.n)+'; treat it as a what-if.';
  var head='<thead><tr><th>Scenario</th><th class="asm">Assumptions</th><th class="n">GDP growth 2027</th><th class="n">Inflation 2027</th><th class="n">Current account</th><th class="n">Fiscal balance</th><th class="n">Debt</th><th class="n">Jobs, k</th></tr></thead>';
  var baseRow='<tr class="base"><td><b>Baseline</b><div class="small muted mob">IMF, April 2026</div></td><td class="small asm">IMF World Economic Outlook, April 2026</td><td class="n"><b>'+(b.g==null?"n/a":fmt(b.g,1)+"%")+'</b></td><td class="n"><b>'+(b.i==null?"n/a":fmt(b.i,1)+"%")+'</b></td><td class="n"><b>'+(b.ca==null?"n/a":fmt(b.ca,1)+"%")+'</b></td><td class="n"><b>'+(b.fb==null?"n/a":fmt(b.fb,1)+"%")+'</b></td><td class="n"><b>'+(b.debt==null?"n/a":fmt(b.debt,0)+"%")+'</b></td><td class="n muted">—</td></tr>';
  var rows=V.map(function(v){var f=v.f;return '<tr class="'+(v.n==="Moderate"?"hl":"")+'"><td><b>'+v.n+'</b>'+(v.n==="Moderate"&&asSig?'<br><span class="pill '+mst[1]+'" style="margin-top:4px">as signalled</span>':'')+'<div class="small muted mob">'+v.a.join(" · ")+'</div></td><td class="small asm">'+v.a.join(" · ")+'</td>'+cell(b.g,f.dGDP,2,v.lo.dGDP,v.hi.dGDP,true)+cell(b.i,f.inf,2,v.lo.inf,v.hi.inf,false)+cell(b.ca,f.dCA,2,null,null,true)+cell(b.fb,f.dFB,2,v.lo.dFB,v.hi.dFB,true)+cell(b.debt,f.dDebt,1,null,null,false).replace(/%<\/b>/,'%</b>')+'<td class="n">'+(f.jobs==null?"n/a":sgn(f.jobs,0))+'</td></tr>'}).join("");
  var cRow=comb?'<tr class="comb"><td><b>Combined</b><br><span class="small muted">all current warnings</span><div class="small muted mob">+ '+others.map(function(w){return esc(w.cat)}).join(", ")+'; effects added</div></td><td class="small asm">Moderate row + '+others.map(function(w){return esc(w.title.charAt(0).toLowerCase()+w.title.slice(1))}).join(" + ")+'. Effects added; interactions between shocks are not modelled.</td>'+cell(b.g,comb.dGDP,2,null,null,true)+cell(b.i,comb.inf,2,null,null,false)+cell(b.ca,comb.dCA,2,null,null,true)+cell(b.fb,comb.dFB,2,null,null,true)+cell(b.debt,comb.dDebt,1,null,null,false)+'<td class="n">'+(comb.jobs==null?"n/a":sgn(comb.jobs,0))+'</td></tr>':'<tr class="comb"><td><b>Combined</b></td><td colspan="7" class="small muted">No other modelled warning currently affects '+esc(r.n)+'.</td></tr>';
  $("#scnTable").innerHTML=head+'<tbody>'+baseRow+rows+cRow+'</tbody>';
  var items=V.map(function(v){return [v.n,v.f.dGDP]});if(comb)items.push(["Combined",comb.dGDP]);
  barRows($("#scnGdp"),items.map(function(x){return [x[0],x[1],false]}));
  var infZero=V.every(function(v){return Math.abs(v.f.inf)<0.005})&&(!comb||Math.abs(comb.inf)<0.005);
  if(infZero){$("#scnInfT").textContent="Current account, change in % of GDP";barRows($("#scnInf"),V.map(function(v){return [v.n,v.f.dCA,false]}).concat(comb?[["Combined",comb.dCA,false]]:[]));$("#scnInfN").textContent="Inflation does not move in any scenario ("+(peg?"currency peg":"no price channel")+"), so the external balance is shown instead."}
  else{$("#scnInfT").textContent="Inflation, change in pp";barRows($("#scnInf"),V.map(function(v){return [v.n,v.f.inf,true]}).concat(comb?[["Combined",comb.inf,true]]:[]));$("#scnInfN").textContent=""}
  var D=T.dur.length>1?T.dur:[12];
  $("#durTable").innerHTML='<thead><tr><th>Duration</th><th class="n">GDP growth, pp</th><th class="n">Inflation, pp</th><th class="n">Fiscal balance, % GDP</th><th class="n">Debt, % GDP</th></tr></thead><tbody>'+D.map(function(m){var f=run(Object.assign({},S,{months:m}),"none");return '<tr class="'+(m===S.months?"hl":"")+'"><td>'+(S.type==="harvest"?"One season":m>=24?(m/12)+" years":m+" months")+'</td><td class="n">'+sgn(f.dGDP,2)+'</td><td class="n">'+sgn(f.inf,2)+'</td><td class="n">'+sgn(f.dFB,2)+'</td><td class="n">'+sgn(f.dDebt,2)+'</td></tr>'}).join("")+'</tbody>';
  renderSaved();
}
/* saved scenarios and shareable links */
var SAVEKEY="mo-saved-scn";
function savedList(){try{return JSON.parse(localStorage.getItem(SAVEKEY)||"[]")}catch(e){return []}}
function setSaved(a){try{localStorage.setItem(SAVEKEY,JSON.stringify(a))}catch(e){}}
function scnCode(s){return [s.type,s.c,s.type==="commodity"?s.com:"",s.size,s.months].join(",")}
function scnParse(code){var p=decodeURIComponent(code).split(",");if(p.length<5||!TYPES[p[0]]||!BY[p[1]])return null;var s={type:p[0],c:p[1],size:+p[3],months:+p[4],mult:1,fxMult:1};if(p[0]==="commodity"){if(!commodities(BY[p[1]]).some(function(q){return q.k===p[2]}))return null;s.com=p[2]}if(isNaN(s.size)||isNaN(s.months))return null;return s}
function scnLink(s){return location.origin+location.pathname+"#scenarios?sc="+encodeURIComponent(scnCode(s))}
function renderSaved(){
  var L=savedList();
  var cols=L.map(function(x){var s=scnParse(x.code),f=s?run(s,"none"):null;return {x:x,s:s,f:f}}).filter(function(o){return o.s});
  $("#scnSaved").innerHTML=cols.length?'<div class="tw" style="border:0"><table style="min-width:0"><thead><tr><th><span class="sr">Measure</span></th>'+cols.map(function(o,i){return '<th class="n">'+String.fromCharCode(65+i)+'</th>'}).join("")+'</tr></thead><tbody>'+
   '<tr><td>Shock</td>'+cols.map(function(o){return '<td class="n small">'+esc(shockTitle(o.s))+'<br><span class="muted">'+esc(durTxt(o.s))+'</span></td>'}).join("")+'</tr>'+
   [["GDP growth, pp","dGDP",2],["Inflation, pp","inf",2],["Fiscal balance, % GDP","dFB",2],["Jobs, thousands","jobs",0]].map(function(m){return '<tr><td>'+m[0]+'</td>'+cols.map(function(o){var v=o.f.ok?o.f[m[1]]:null;return '<td class="n mono">'+(v==null?"n/a":sgn(v,m[2]))+'</td>'}).join("")+'</tr>'}).join("")+
   '<tr><td></td>'+cols.map(function(o,i){return '<td class="n"><button class="btn sm" data-sl="'+i+'" type="button">Load</button> <button class="btn sm" data-sk="'+i+'" type="button">Copy link</button> <button class="btn sm" data-sr="'+i+'" type="button" aria-label="Remove">✕</button></td>'}).join("")+'</tr></tbody></table></div><p class="note" style="margin-top:6px">Moderate case for each saved scenario. Saved in this browser only (up to three).</p>':'<p class="small muted">Save up to three scenarios to compare them side by side. Each can also be shared as a link.</p>';
}
document.addEventListener("click",function(e){
  var t=e.target;
  if(t.id==="scnSave"){var L=savedList(),code=scnCode(S);L=L.filter(function(x){return x.code!==code});L.push({code:code,t:Date.now()});while(L.length>3)L.shift();setSaved(L);renderSaved();$("#scnMsg").textContent="Saved: "+shockTitle(S)+".";return}
  if(t.id==="scnShare"){copyText(scnLink(S),"Link to this scenario copied.");return}
  var b;
  if((b=t.closest("[data-sl]"))){var s=scnParse(savedList()[+b.getAttribute("data-sl")].code);if(s){useSim(s);renderScenarios();$("#scnMsg").textContent="Loaded: "+shockTitle(S)+"."}return}
  if((b=t.closest("[data-sk]"))){var s2=scnParse(savedList()[+b.getAttribute("data-sk")].code);if(s2)copyText(scnLink(s2),"Link copied.");return}
  if((b=t.closest("[data-sr]"))){var L2=savedList();L2.splice(+b.getAttribute("data-sr"),1);setSaved(L2);renderSaved();return}
});
function copyText(txt,msg){var done=function(){$("#scnMsg").textContent=msg};if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(txt).then(done).catch(function(){$("#scnMsg").textContent=txt})}else $("#scnMsg").textContent=txt}

/* ================= POLICY LAB ================= */
function shockGain(){var r=BY[S.c];return (S.type==="commodity"&&S.size>0)||(S.type==="oil"&&r.net!=null&&r.net>0)}
function polWhyNot(k){var r=BY[S.c],g=shockGain();
  if(POLICIES[k].types.indexOf(S.type)<0)return "type";
  if(r.peg&&(k==="fx"||k==="tighten"))return "peg";
  if(k==="windfall"&&!g)return "nowindfall";
  if((k==="exportSupport"||k==="transfers"||k==="fx")&&g)return "gain";
  if(k==="subsidy"&&S.type==="oil"&&g)return "gain";
  return null}
function POLICIES_FOR(){return Object.keys(POLICIES).filter(function(k){return polWhyNot(k)===null})}
function polNA(){var r=BY[S.c],o={peg:[],nowindfall:[],gain:[]};Object.keys(POLICIES).forEach(function(k){var w=polWhyNot(k);if(o[w])o[w].push(POLICIES[k].n)});var t=[];if(o.peg.length)t.push("Not applicable under "+r.n+"'s currency peg: "+o.peg.join(", ")+".");if(o.nowindfall.length)t.push("Not relevant to a loss: "+o.nowindfall.join(", ")+".");if(o.gain.length)t.push("Not relevant to a gain: "+o.gain.join(", ")+".");return t.join(" ")}
function noneTrade(f){var quiet=BY[S.c].peg||Math.abs(f.inf)<0.05;return ["No fiscal cost.",quiet?"The shock falls mainly on household incomes, firms and the balance of payments; prices barely move in the model.":"The full shock falls on household incomes, firms and prices."]}
var TRADE={exportSupport:["Protects farm and mining incomes and rural demand.","Costs the budget; hard to target; can delay adjustment to lower prices."],subsidy:["Cushions prices for households and firms quickly.","Expensive and hard to exit; benefits better-off fuel users; prices tend to jump when subsidies end."],windfall:["Builds buffers for the next downturn and limits currency appreciation that hurts other exporters.","Less spending now; needs rules so savings are not raided."],fx:["Slows depreciation and imported inflation.","Uses reserves that may be needed later; cannot hold if the shock persists."],tighten:["Anchors inflation expectations and supports the currency.","Slows growth and credit; raises the government's own borrowing costs."],transfers:["Protects the poorest directly; small effect on prices.","Needs delivery systems (registries, mobile money); adds to the deficit."],consolidate:["Keeps the deficit and debt on track.","Cuts investment and services; lowers growth."],refinance:["Halves the rise in interest costs.","Depends on lenders' willingness; can come with conditions; takes time."],none:["No fiscal cost.","The full shock falls on households, firms and prices."]};
function renderPolicy(){
  var avail=POLICIES_FOR(),r=BY[S.c];
  S.pols=(S.pols||[]).filter(function(p){return avail.indexOf(p)>=0});if(S.pols.indexOf("none")<0)S.pols.unshift("none");if(S.pols.length<2)S.pols=avail.slice(0,Math.min(3,avail.length));
  $("#polOpts").innerHTML=avail.map(function(k){var P=POLICIES[k],dis=false;return '<label class="polopt" aria-disabled="'+dis+'"><input type="checkbox" data-p="'+k+'" '+(S.pols.indexOf(k)>=0&&!dis?"checked":"")+(k==="none"||dis?" disabled":"")+'><span><span class="t">'+String.fromCharCode(65+avail.indexOf(k))+' · '+esc(P.n)+'</span><br><span class="d">'+esc(P.d)+(dis?" Not available: "+esc(r.n)+" has a currency peg.":"")+'</span></span></label>'}).join("")+(polNA()?'<p class="note" style="margin-top:6px">'+esc(polNA())+'</p>':'');
  var sel=S.pols.slice();
  var R=sel.map(function(p){return [p,run(S,p)]});
  if(!R[0][1].ok){$("#polTree").innerHTML='<p class="muted">'+esc(R[0][1].msg)+'</p>';$("#polTable").innerHTML="";$("#polNotes").innerHTML="";return}
  $("#polTree").innerHTML='<div class="root">SHOCK<br><span style="font-weight:500">'+esc(shockTitle(S))+'</span></div><div class="branches">'+R.map(function(x){var f=x[1];return '<div class="leaf"><b>'+esc(POLICIES[x[0]].n)+'</b><div class="kvs"><span>GDP</span><span>'+sgn(f.dGDP,2)+' pp</span><span>Inflation</span><span>'+sgn(f.inf,2)+' pp</span><span>Jobs</span><span>'+(f.jobs==null?"n/a":sgn(f.jobs,0)+"k")+'</span><span>Debt</span><span>'+sgn(f.dDebt,2)+'%</span></div></div>'}).join("")+'</div>';
  var rows=[["GDP growth, pp","dGDP",2,true],["Inflation, pp","inf",2,false],["Jobs, thousands","jobs",0,true],["Household real income, pp","rhi",2,true],["Fiscal balance, % of GDP","dFB",2,true],["Government debt, % of GDP","dDebt",2,false],["Exchange rate, % (+ = weaker)","dep",1,false],["Change in reserves, US$ bn","resUsed",2,true]];
  $("#polTable").innerHTML='<thead><tr><th>Outcome vs baseline</th>'+R.map(function(x){return '<th class="n">'+esc(POLICIES[x[0]].n)+'</th>'}).join("")+'</tr></thead><tbody>'+rows.map(function(row){return '<tr><td>'+row[0]+'</td>'+R.map(function(x){var v=x[1][row[1]];if(row[1]==="dep"&&r.peg)return '<td class="n muted">Pegged</td>';if(v==null)return '<td class="n muted">n/a</td>';var good=row[3]?v>0.005:v<-0.005,bad=row[3]?v<-0.005:v>0.005;return '<td class="n '+(good?"pos":bad?"neg":"")+'">'+sgn(v,row[2])+'</td>'}).join("")+'</tr>'}).join("")+'</tbody>';
  $("#polNotes").innerHTML=R.map(function(x){var t=x[0]==="none"?noneTrade(x[1]):TRADE[x[0]];return '<div><b>'+esc(POLICIES[x[0]].n)+'</b><p class="small" style="margin-top:4px"><span class="pos">For:</span> '+esc(t[0])+'<br><span class="neg">Against:</span> '+esc(t[1])+'</p>'+(x[1].notes&&x[1].notes.length?'<p class="note">'+esc(x[1].notes.join("; "))+'</p>':'')+'</div>'}).join("");
}
$("#polOpts").addEventListener("change",function(e){var c=e.target.closest("[data-p]");if(!c)return;var p=c.getAttribute("data-p");if(c.checked){if(S.pols.indexOf(p)<0)S.pols.push(p)}else S.pols=S.pols.filter(function(x){return x!==p});save();renderPolicy()});

/* ================= DATA & MODELS ================= */
var ARCH=[["AI layer","Rule-based today; AI-assisted classification, model choice and explanation as a prototype; continuous automated scanning in development",[["Signal classifier (Claude)","proto"],["AI-assisted orchestration","proto"],["Rule-based fallback tracer","live"],["Early-warning rules (thresholds on leading signals)","live"],["Automated news and data scanning","dev"],["Back-tested shock probabilities","plan"]]],
 ["Econometric layer","ARDL / VAR / forecasting / causal analysis",[["VAR / ARDL inflation and FX","dev"],["ML nowcasts","plan"]]],
 ["CGE layer","Economy-wide sectoral effects",[["Country CGE (SAM-based)","plan"]]],
 ["Input–output layer","Sector transmission",[["National SAM multipliers","dev"],["Regional input–output tables","plan"]]],
 ["Fiscal layer","Revenue, debt and debt-service effects",[["Debt-service model","live"],["Fiscal revenue model","live"],["Debt sustainability analysis","dev"]]],
 ["Trade and prices layer","Terms of trade, import bills, exchange-rate pass-through",[["Terms-of-trade model","live"],["Oil import-bill model","live"],["Exchange-rate pass-through","live"],["Food price model","live"]]],
 ["Climate layer","Physical shock to economic exposure",[["Agricultural output model","live"],["Rainfall and flood exposure (ICPAC, satellite)","dev"]]],
 ["Microsimulation","Households, poverty, welfare, employment",[["Employment elasticity","live"],["Household survey microsimulation","plan"]]],
 ["Institutional review and learning","Review, approval, decision tracking, outcome scoring and learning memory",[["Review workflow, roles and decision tracker","proto"],["Warning outcome log with resolution rules","live"],["Weekly signal refresh (human-approved)","live"],["Shared sign-in and database","plan"]]],
 ["Dashboard","Communicates everything",[["This site","live"]]]];
$("#arch").innerHTML=ARCH.map(function(a){return '<div class="layer"><div><div class="ln">'+esc(a[0])+'</div><div class="small muted">'+esc(a[1])+'</div></div><div class="models">'+a[2].map(function(m){var st=STATUS[m[1]];return '<span class="model '+m[1]+'">'+esc(m[0])+' <span class="pill '+st[1]+'">'+st[0]+'</span></span>'}).join("")+'</div></div>'}).join("");
$("#formulas").textContent=[
"EXPORT PRICE   x = exposure (% GDP) × change (%) × months/12",
"               ΔCA = x;  depreciation = −k_fx × ΔCA (0 if pegged);  Δinflation = pass-through × depreciation",
"               ΔGDP = income multiplier × x;  Δfiscal = revenue share × x",
"OIL PRICE      b = Brent/87.16 − 1;  ΔCA = net fuel trade (% GDP) × b × months/12",
"               importers: Δinflation = fuel weight × pump share × b × (1 + second round) + pass-through × depreciation",
"                          ΔGDP = demand multiplier × ΔCA (scales with each country's fuel import dependence)",
"               exporters: ΔGDP = multiplier × ΔCA;  Δfiscal = revenue share × ΔCA",
"HARVEST LOSS   lost = agriculture (% GDP) × food-crop share × loss;  ΔGDP = −lost × (1 + linkages)",
"               food prices = response × loss × (1 − import replacement);  Δinflation = food weight × food prices + pass-through × depreciation",
"               ΔCA = −lost × import replacement;  Δfiscal = ΔGDP × revenue (% GDP)",
"INTEREST RATE  Δinterest = debt (% GDP) × min(1, repricing × years) × Δrate;  Δfiscal = −Δinterest",
"               ΔGDP = −crowding-out × Δrate;  ΔCA = −Δinterest × external share",
"ALL            Δdebt = −Δfiscal + external share × debt × depreciation;  jobs = labour force × elasticity × ΔGDP",
"               household real income ≈ ΔGDP − Δinflation (+ transfers)",
"POLICIES       export support 30% of lost income; subsidy absorbs 50% of price rise; FX intervention halves depreciation;",
"               tightening −0.4 pp inflation, −0.3 pp GDP; transfers 0.3% GDP; consolidation offsets interest; refinancing halves Δrate;",
"               saving a windfall: 20% smaller GDP boost, 40% of the export gain added to reserves, appreciation cut by 40%"].join("\n");
function renderParams(){$("#params").innerHTML=Object.keys(DEF).map(function(k){return '<label>'+esc(PDESC[k][0])+'<span>'+esc(PDESC[k][1])+'</span><input type="number" step="0.01" data-k="'+k+'" value="'+PAR[k]+'"></label>'}).join("")}
renderParams();
$("#params").addEventListener("input",function(e){var i=e.target.closest("[data-k]");if(!i)return;var v=parseFloat(i.value);if(!isNaN(v)){PAR[i.getAttribute("data-k")]=v;save()}});
$("#resetParams").addEventListener("click",function(){PAR=Object.assign({},DEF);save();renderParams()});
$("#dataTable").innerHTML='<thead><tr><th>Data</th><th>Source</th><th>Period</th></tr></thead><tbody>'+[
 ["Growth, inflation, current account, fiscal balance, debt, GDP, population","<a href='https://www.imf.org/external/datamapper/datasets/WEO' target='_blank' rel='noopener'>IMF World Economic Outlook, April 2026</a>","2025–2027"],
 ["Interest and revenue","<a href='https://www.imf.org/external/datamapper/datasets/FM' target='_blank' rel='noopener'>IMF Fiscal Monitor, April 2026</a>","2026"],
 ["Fuel, metals, food and agricultural trade; agriculture share; farm employment; labour force","<a href='https://data.worldbank.org/' target='_blank' rel='noopener'>World Bank WDI</a>","Latest year, mostly 2023–25"],
 ["Main commodity exports (cocoa, coffee, copper, gold, crude oil, diamonds and others)","<a href=\'https://comtradeplus.un.org/\' target=\'_blank\' rel=\'noopener\'>UN Comtrade</a> (direct, HS codes)","Latest year reported, mostly 2023–25"],
 ["Commodity prices","<a href=\'https://www.worldbank.org/en/research/commodity-markets\' target=\'_blank\' rel=\'noopener\'>World Bank Pink Sheet</a>","Monthly to Aug 2026"],
 ["Human development","<a href=\'https://hdr.undp.org/data-center\' target=\'_blank\' rel=\'noopener\'>UNDP Human Development Report</a>","2023 (HDR 2025)"],
 ["Exchange-rate regimes","Observatory classification following the IMF AREAER: CFA franc zones, Common Monetary Area, euro and dollar pegs","2026"],
 ["Early warnings","World Bank, IMF, ICPAC (IGAD); news reports only where marked (see each alert)","Aug–Sep 2026"]].map(function(x){return '<tr><td>'+x[0]+'</td><td>'+x[1]+'</td><td>'+x[2]+'</td></tr>'}).join("")+'</tbody>';

/* ================= REPORTS ================= */
function templateBrief(){
  var f=run(S,"none"),r=BY[S.c];if(!f.ok)return f.msg;
  var P=POLICIES_FOR().filter(function(p){return p!=="none"}).map(function(p){var q=run(S,p);return "• "+POLICIES[p].n+": GDP "+sgn(q.dGDP,2)+" pp, inflation "+sgn(q.inf,2)+" pp, fiscal balance "+sgn(q.dFB,2)+"% of GDP. For: "+TRADE[p][0]+" Against: "+TRADE[p][1]}).join("\n");
  return "RAPID SHOCK BRIEF · "+$("#rAud").value+"\n"+shockTitle(S)+" · "+durTxt(S)+"\nDraft for senior review\n\nHeadline\n"+narrative(f).split(". ").slice(1,3).join(". ")+".\n\nHow it spreads\n"+chainFor(f).map(function(n){return n[0]+" ("+n[1]+")"}).join(" → ")+"\n\nEstimated impact (no policy response)\n• GDP growth: "+sgn(f.dGDP,2)+" pp"+(f.base.g!=null?" (2027 baseline "+fmt(f.base.g,1)+"%)":"")+"\n• Inflation: "+sgn(f.inf,2)+" pp"+(f.base.i!=null?" (baseline "+fmt(f.base.i,1)+"%)":"")+"\n• Current account: "+sgn(f.dCA,2)+"% of GDP\n• Fiscal balance: "+sgn(f.dFB,2)+"% of GDP; debt "+sgn(f.dDebt,2)+"% of GDP\n• Jobs: "+(f.jobs==null?"n/a":sgn(f.jobs,0)+" thousand")+"\n\nPolicy options and trade-offs\n"+P+(polNA()?"\n"+polNA():"")+"\n\nAssumptions\nFirst-round estimates from the Observatory's live reduced-form models, IMF April 2026 baseline, World Bank and Comtrade exposure data. "+(r.peg?r.n+"'s currency is pegged, so no exchange-rate channel in any scenario. ":"")+"This is a scenario estimate, not a forecast: early warnings identify emerging risks; scenario models estimate their potential consequences if the shock occurs.";
}
$("#rTpl").addEventListener("click",function(){$("#rOut").textContent=templateBrief();$("#rStatus").textContent="Template brief built from the current simulation."});
$("#rAi").addEventListener("click",function(){var b=this;b.disabled=true;$("#rStatus").textContent="Drafting…";callAI("brief",{audience:$("#rAud").value,sim:simPayload()}).then(function(j){$("#rOut").textContent=j.text||"";$("#rStatus").textContent="AI draft ready. Check every number against the Impact and Policy Lab tables."}).catch(function(e){$("#rOut").textContent=templateBrief();$("#rStatus").innerHTML=e&&e.code==="err"?"AI error: "+esc(e.message)+". Showing the template brief.":"The AI layer is not switched on yet, so this is the template brief."}).then(function(){b.disabled=false})});
$("#rCopy").addEventListener("click",function(){var t=$("#rOut").textContent;if(!navigator.clipboard){return}navigator.clipboard.writeText(t).then(function(){$("#rStatus").textContent="Copied."}).catch(function(){var rg=document.createRange();rg.selectNodeContents($("#rOut"));var s=getSelection();s.removeAllRanges();s.addRange(rg);$("#rStatus").textContent="Selected. Press Ctrl/Cmd+C to copy."})});

/* ================= VERSIONING ================= */
var VERSION={engine:"Rapid shock engine 1.3",site:"Observatory 1.4",data:"IMF WEO and Fiscal Monitor (Apr 2026); World Bank WDI and Pink Sheet (Sep 2026); UN Comtrade; UNDP HDR (retrieved 26 Sep 2026)",signals:SIGNALS.asof,build:"26 Sep 2026"};
function stamp(){var d=new Date();return VERSION.engine+" · data: IMF Apr 2026, WDI · signals to "+VERSION.signals+" · run "+d.toLocaleString("en-GB",{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"})}
function renderVersions(){$("#versions").innerHTML=[["Site",VERSION.site],["Model",VERSION.engine],["Data",VERSION.data],["Signals",VERSION.signals],["Build",VERSION.build],["This page opened",new Date().toLocaleString("en-GB")]].map(function(x){return '<span>'+x[0]+'</span><span>'+esc(x[1])+'</span>'}).join("")}

/* ================= SHOCK MONITOR ================= */
var SEVN={3:"High exposure",2:"Medium exposure",1:"Low exposure",0:"Not exposed to current warnings"};
var SEVC={3:"#B3392C",2:"#E07B39",1:"#E8C547",0:"var(--nodata)",opp:"#8CC0D4"};
var SEVP={3:"crit",2:"warn",1:"warn",0:"off"};
var GHA_ALL=["BDI","DJI","ETH","KEN","RWA","SOM","SSD","SDN","TZA","UGA"],HOT=["SOM","ETH","KEN"];
function signals(r){
  var out=[];
  if(r.net!=null&&r.net<=-2)out.push({lv:r.net<=-10?3:r.net<=-5?2:1,a:0,t:"Oil price surge",w:"Net fuel importer: "+fmt(r.net,1)+"% of GDP",sim:{type:"oil",size:105,months:12}});
  if(r.net!=null&&r.net>0.5||(r.net==null&&r.st==="exp"))out.push({opp:true,a:0,t:"Oil price windfall",w:r.net!=null?"Net fuel exporter: +"+fmt(r.net,1)+"% of GDP":"Oil exporter; no recent trade data",sim:r.net!=null?{type:"oil",size:105,months:12}:null});
  if(GHA_ALL.indexOf(r.c)>=0)out.push({lv:HOT.indexOf(r.c)>=0?2:1,a:1,t:"Wetter-than-normal Oct–Dec rains",w:HOT.indexOf(r.c)>=0?"In ICPAC's 90%-probability area":"Wetter than normal forecast",sim:{type:"harvest",size:HOT.indexOf(r.c)>=0?15:10,months:12}});
  if(r.c==="CIV")out.push({lv:3,a:2,t:"Cocoa price fall",w:"Farmgate price cut 57%; cocoa exports 12% of GDP",sim:{type:"commodity",com:"cocoa",size:-30,months:12}});
  if(r.c==="GHA")out.push({lv:2,a:2,t:"Cocoa price fall",w:"Cocoa exports 3.9% of GDP; output expected to fall",sim:{type:"commodity",com:"cocoa",size:-25,months:12}});
  if(r.c==="EGY")out.push({lv:2,a:3,t:"Red Sea shipping disruption",w:"Suez Canal revenue at risk (not yet modelled)",sim:null});
  if(["DJI","ERI","SDN","SOM"].indexOf(r.c)>=0)out.push({lv:1,a:3,t:"Red Sea shipping disruption",w:"Bordering the Bab al-Mandeb strait",sim:null});
    if(r.int!=null&&r.rev){var ir=r.int/r.rev*100;if(ir>=15)out.push({lv:ir>=30?3:ir>=20?2:1,a:4,t:"Debt-service pressure",w:"Interest takes "+fmt(ir,0)+"% of revenue",sim:{type:"rates",size:2,months:24}})}
  if(r.fi!=null&&r.fi>=5)out.push({lv:r.fi>=10?2:1,a:6,t:"Rising wheat and maize prices",w:"Food imports "+fmt(r.fi,1)+"% of GDP (World Bank)",sim:null});
  if(r.c==="ZMB"||r.c==="COD")out.push({opp:true,a:5,t:"Copper price windfall",w:"Copper exports "+fmt(r.flag[0].e,0)+"% of GDP",sim:{type:"commodity",com:"copper",size:20,months:12}});
  return out;
}
var SIG={};DATA.forEach(function(r){SIG[r.c]=signals(r)});
function level(c){var l=0;SIG[c].forEach(function(x){if(!x.opp&&x.lv>l)l=x.lv});return l}
function hasOpp(c){return SIG[c].some(function(x){return x.opp})}
var monSel=null;
var ovMode="exposure";
var STC={4:"#A51C1C",3:"#E0452B",2:"#F08C2E",1:"#F2C94C",opp:"#4FA3C7"};
function cStage(c){var st=-1;EWS.forEach(function(w){if(w.cls!=="opp"&&w.stage&&w.list.some(function(q){return q.c===c})&&w.stage>st)st=w.stage});if(st<0&&EWS.some(function(w){return w.cls==="opp"&&w.list.some(function(q){return q.c===c})}))return "opp";return st<0?null:st}
function drawStageMap(){
  var cnt={4:0,3:0,2:0,1:0,opp:0};DATA.forEach(function(r){var k=cStage(r.c);if(k!=null)cnt[k]++});
  $("#monSub").textContent=cnt[4]+" confirmed · "+cnt[3]+" imminent · "+cnt[2]+" warning · "+cnt[1]+" watch · "+cnt.opp+" opportunity only";
  drawMap($("#monMap"),function(r){var k=cStage(r.c);return k==null?null:STC[k]},function(r){var cs=countryShocks(r.c);return cs.length?cs.map(function(w){return (w.stage==null?"Opportunity":STAGE[w.stage][0])+": "+esc(w.title)}).join("<br>"):"No current shock"},function(c){monSel=c;renderMonitor()},monSel);
  $("#monLeg").innerHTML=[4,3,2,1].map(function(k){return '<span><i style="background:'+STC[k]+'"></i>'+STAGE[k][0]+'</span>'}).join("")+'<span><i style="background:'+STC.opp+'"></i>Opportunity only</span><span><i style="background:var(--nodata)"></i>No current shock</span>';
  $("#ovNote").textContent="Each country takes the colour of the most serious shock affecting it; the energy-price shock alone covers most fuel importers. Click a country.";
}
$("#ovMode").addEventListener("click",function(e){var b=e.target.closest("[data-om]");if(!b)return;ovMode=b.getAttribute("data-om");renderMonitor()});
function renderMonitor(){$("#ovNote").textContent="Exposure levels follow published rules applied to sourced signals (see Methods). Click a country.";
  var cnt={3:0,2:0,1:0,0:0},opp=0;DATA.forEach(function(r){cnt[level(r.c)]++;if(hasOpp(r.c))opp++});
  $("#monSub").textContent=cnt[3]+" high · "+cnt[2]+" medium · "+cnt[1]+" low exposure · "+opp+" with opportunities · signals to "+VERSION.signals;
  if(!monSel)monSel=S.c;
  drawMap($("#monMap"),function(r){var l=level(r.c);if(l===0&&hasOpp(r.c))return SEVC.opp;return SEVC[l]},function(r){var l=level(r.c),s=SIG[r.c].map(function(x){return x.t}).join(", ");return (l?SEVN[l]:(hasOpp(r.c)?"Opportunity only":SEVN[0]))+(s?"<br>"+esc(s):"")},function(c){monSel=c;renderMonitor()},monSel);
  $("#monLeg").innerHTML=[3,2,1,0].map(function(l){return '<span><i style="background:'+SEVC[l]+'"></i>'+SEVN[l]+'</span>'}).join("")+'<span><i style="background:'+SEVC.opp+'"></i>Opportunity only</span>';
  var r=BY[monSel],l=level(monSel),sg=SIG[monSel].slice().sort(function(a,b){return (b.opp?0:b.lv)-(a.opp?0:a.lv)});
  $("#monPanel").innerHTML='<div class="eyebrow">'+esc(r.r)+' Africa</div><h3 style="font-family:var(--serif);font-size:22px;margin:2px 0 6px">'+esc(r.n)+'</h3><div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px"><span class="pill '+SEVP[l]+'">'+SEVN[l]+'</span>'+(hasOpp(monSel)?'<span class="pill info">Opportunity</span>':'')+(r.peg?'<span class="pill off">Currency peg</span>':'')+'</div>'+
   (sg.length?sg.map(function(x,i){var al=ALERTS[x.a];return '<div class="sig"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span class="t">'+esc(x.t)+'</span><span class="pill '+(x.opp?"info":SEVP[x.lv])+'">'+(x.opp?"Opportunity":SEVN[x.lv].split(" ")[0])+'</span></div><span class="small">'+esc(x.w)+'</span><span class="small muted">Source: '+al.src.map(function(s){return '<a href="'+s[1]+'" target="_blank" rel="noopener">'+esc(s[0])+'</a>'}).join("; ")+'</span>'+(x.sim?'<div><button class="btn" data-msim="'+i+'" type="button">Simulate for '+esc(r.n)+' →</button></div>':'<span class="note">This channel is not yet in the rapid engine.</span>')+'</div>'}).join(""):'<p class="muted">No significant signal among the tracked shocks.</p>')+
   '<div class="kv small" style="margin-top:14px"><span>Growth 2026 (IMF)</span><span>'+(r.g26==null?"n/a":fmt(r.g26,1)+"%")+'</span><span>Inflation 2026</span><span>'+(r.i26==null?"n/a":fmt(r.i26,1)+"%")+'</span><span>Debt, % of GDP</span><span>'+(r.debt26==null?"n/a":fmt(r.debt26,0))+'</span><span>Reserves, months of imports</span><span>'+(r.res==null?"n/a":fmt(r.res,1))+'</span><span>Human Development Index (UNDP)</span><span>'+(r.hdi==null?"n/a":fmt(r.hdi,3))+'</span></div>';
  var cs=countryShocks(monSel);if(cs.length)$("#monPanel").insertAdjacentHTML("beforeend",'<div class="cshk"><div class="lab" style="margin-top:12px">Open a shock for '+esc(r.n)+'</div>'+cs.map(function(w){var st=w.stage==null?["Opportunity","info"]:STAGE[w.stage];return '<a class="hrisk" href="#shock/'+w.id+'" data-cc="'+r.c+'"><span class="pill '+st[1]+'">'+st[0]+'</span><b>'+esc(w.title)+'</b><span class="go">→</span></a>'}).join("")+'</div>');
  window.__monSig=sg;$$("#ovMode button").forEach(function(b){b.setAttribute("aria-selected",String(b.getAttribute("data-om")===ovMode))});if(ovMode==="stage")drawStageMap();
}
$("#monPanel").addEventListener("click",function(e){var cc=e.target.closest("[data-cc]");if(cc){storyC[cc.getAttribute("href").split("/")[1]]=cc.getAttribute("data-cc");CTX=null;return}var b=e.target.closest("[data-msim]");if(!b)return;var x=window.__monSig[+b.getAttribute("data-msim")];S=Object.assign(S,x.sim,{c:monSel,mult:1,fxMult:1});if(S.type==="commodity"&&!x.sim.com){var cs=commodities(BY[S.c]);S.com=cs.length?cs[0].k:""}save();syncBuilder();refreshBar();$("#shocks-builder").scrollIntoView({behavior:"smooth",block:"start"})});

/* ================= HISTORY & LIBRARY ================= */
var HIST=[
 {t:"Horn of Africa drought, 2011",d:"The UN declared famine in two regions of southern Somalia on 20 July 2011; 11 million people across the Horn needed assistance.",src:["UN News","https://news.un.org/en/story/2011/07/382072"],sim:{type:"harvest",c:"SOM",size:40,months:12}},
 {t:"Oil price collapse, 2014–16",d:"Oil prices more than halved. Nigeria's GDP contracted 1.51% in 2016, its worst year since 1987.",src:["Nigeria National Bureau of Statistics (via TheCable)","https://www.thecable.ng/just-2016-recession-officially-nigerias-worst-decline-since-1987/"],sim:{type:"oil",c:"NGA",size:45,months:12}},
 {t:"COVID-19, 2020",d:"In October 2020 the IMF projected sub-Saharan Africa's output to contract 3.0%, the worst outcome on record.",src:["IMF Regional Economic Outlook, Oct 2020","https://www.imf.org/en/publications/reo/ssa/issues/2020/10/22/regional-economic-outlook-sub-saharan-africa"],sim:null},
 {t:"Zambia's sovereign default, 2020",d:"Zambia missed a Eurobond payment in November 2020, the first African default of the pandemic.",src:["Georgetown Journal of International Affairs","https://gjia.georgetown.edu/business-economics/the-zambian-debt-default-a-structuralist-perspective/"],sim:{type:"rates",c:"ZMB",size:4,months:24}},
 {t:"Global food price spike, 2022",d:"FAO's Food Price Index hit an all-time high of 159.3 in March 2022 after Russia invaded Ukraine.",src:["UN News / FAO","https://news.un.org/en/story/2022/04/1115852"],sim:null},
 {t:"Cocoa boom and bust, 2023–26",d:"Cocoa averaged $3.28 a kg in 2023, $7.80 in 2025 and $3.93 in January–March 2026.",src:["World Bank Pink Sheet","https://thedocs.worldbank.org/en/doc/74e8be41ceb20fa0da750cda2f6b9e4e-0050012026/related/CMO-Pink-Sheet-September-2026.pdf"],sim:{type:"commodity",c:"CIV",com:"cocoa",size:-50,months:12}}];
$("#history").innerHTML='<div class="hist">'+HIST.map(function(h,i){return '<div class="h"><b>'+esc(h.t)+'</b><span class="small muted">'+esc(h.d)+' <a href="'+h.src[1]+'" target="_blank" rel="noopener">'+esc(h.src[0])+'</a></span>'+(h.sim?'<div style="margin-top:4px"><button class="btn" data-hist="'+i+'" type="button">Replay as a simulation →</button></div>':'<div class="note">Not replayable in the rapid engine.</div>')+'</div>'}).join("")+'</div>';
$("#history").addEventListener("click",function(e){var b=e.target.closest("[data-hist]");if(!b)return;S=Object.assign(S,HIST[+b.getAttribute("data-hist")].sim,{mult:1,fxMult:1});save();syncBuilder();refreshBar();$("#shocks-builder").scrollIntoView({behavior:"smooth",block:"start"})});
var LIB=[
 ["Global",[["Oil price shock","Brent to $120 for 6 months",{type:"oil",size:120,months:6}],["Interest-rate shock","Borrowing costs +3 pp",{type:"rates",size:3,months:12}],["China slowdown","Simulated as a 20% fall in metals export value",{type:"commodity",com:"metals",size:-20,months:12}],["Shipping disruption","Simulated as 15% lower export value for 6 months",{type:"commodity",com:"*",size:-15,months:6}],["Global food price shock","Import-price model in development",null],["Global recession","Multi-channel model in development",null]]],
 ["Climate",[["Drought","Staple harvest −25%",{type:"harvest",size:25,months:12}],["Flood","Staple harvest −10%",{type:"harvest",size:10,months:12}],["Cyclone","Infrastructure damage model in development",null],["Heatwave","Labour productivity model in development",null]]],
 ["Fiscal",[["Debt refinancing shock","Rates +3 pp over 2 years",{type:"rates",size:3,months:24}],["Commodity revenue collapse","Main export value −40%",{type:"commodity",com:"*",size:-40,months:12}],["Revenue shortfall","Tax revenue model in development",null]]],
 ["Trade",[["Commodity price collapse","Main export value −40%",{type:"commodity",com:"*",size:-40,months:12}],["Tariff increase on exports","Simulated as 10% lower export value",{type:"commodity",com:"*",size:-10,months:12}],["Export restriction by a neighbour","Cross-border food model in development",null],["Border closure","Trade-flow model in development",null]]],
 ["Governance and political economy",[["Public investment disruption","In development",null],["Fiscal rule breach","In development",null],["Procurement shock","In development",null]]]];
$("#library").innerHTML=LIB.map(function(c,ci){return '<div class="libcat">'+esc(c[0])+'</div>'+c[1].map(function(x,xi){return '<div class="libitem"><b>'+esc(x[0])+'</b><span class="d">'+esc(x[1])+'</span><div class="row">'+(x[2]?'<span class="pill ok">Rapid engine</span><button class="btn" data-lib="'+ci+'.'+xi+'" type="button">Simulate →</button>':'<span class="pill off">In development</span>')+'</div></div>'}).join("")}).join("");
$("#library").addEventListener("click",function(e){var b=e.target.closest("[data-lib]");if(!b)return;var p=b.getAttribute("data-lib").split("."),x=LIB[+p[0]][1][+p[1]][2];var sim=Object.assign({},x);
  if(sim.type==="commodity"){var cs=commodities(BY[S.c]);if(sim.com==="metals"){var m=cs.filter(function(q){return q.t==="min"})[0];if(!m){cs=[];}sim.com=m?m.k:""}else sim.com=cs.length?cs[0].k:"";if(!sim.com){alertMsg("No matching export exposure for "+BY[S.c].n+". Choose another country in the simulator.");$("#shocks-builder").scrollIntoView({behavior:"smooth",block:"start"});return}}
  S=Object.assign(S,sim,{mult:1,fxMult:1});save();syncBuilder();refreshBar();$("#shocks-builder").scrollIntoView({behavior:"smooth",block:"start"})});
function alertMsg(t){$("#bHint").textContent=t}
$("#scanEx").addEventListener("click",function(){$("#scanIn").value="Tanzania bans maize exports following a poor harvest.";$("#scanBtn").click()});

/* ================= EXPOSURE PROFILE ================= */
function prow(k,v,w){return '<div class="prow"><span>'+k+'</span><span class="v">'+v+'</span>'+(w?'<span class="w">'+w+'</span>':'')+'</div>'}

/* ================= LEVELS / RULES / AUTO BRIEFS ================= */
var LEVELS=[["Level 1","Rapid shock engine","Elasticities, exposure coefficients, reduced-form equations. Seconds.","live"],["Level 2","Econometric models","ARDL, VAR/SVAR, panel models, local projections for pass-through and forecasting. Minutes.","dev"],["Level 3","Sectoral models","Input–output from national Social Accounting Matrices; agriculture, energy, manufacturing, transport, trade. Minutes to hours.","dev"],["Level 4","CGE","Economy-wide reallocation across sectors, prices and factors. Deep scenario analysis.","plan"],["Level 5","Microsimulation","Households, firms, jobs and distributional effects from survey data.","plan"]];
$("#levels").innerHTML=LEVELS.map(function(l){var st=STATUS[l[3]];return '<div class="lv"><span class="l">'+l[0]+'</span><span><b>'+l[1]+'</b><br><span class="d">'+l[2]+'</span></span><span class="pill '+st[1]+'">'+st[0]+'</span></div>'}).join("");
var ESC={commodity:"Next step: Level 3 sector model (agriculture or mining) for jobs by sector, then Level 4 CGE for reallocation.",oil:"Next step: Level 2 pass-through estimates (ARDL/VAR) for inflation, and Level 3 for transport and power.",harvest:"Next step: Level 3 agriculture and food-price model, and Level 5 microsimulation for poverty.",rates:"Next step: Level 2 debt dynamics and a full debt sustainability analysis."};
$("#sevRules").innerHTML='<thead><tr><th>Signal</th><th>High exposure</th><th>Medium exposure</th><th>Low exposure</th></tr></thead><tbody>'+[["Oil price surge (Brent $"+SIGNALS.brentSpot.value+", "+SIGNALS.brentSpot.date+")","Net fuel imports ≥ 10% of GDP","5–10% of GDP","2–5% of GDP"],["Greater Horn rains (ICPAC GHACOF74)","—","In the 90%-probability area","Rest of the Greater Horn"],["Cocoa price fall","Côte d'Ivoire (farmgate −57%, exports 12% of GDP)","Ghana (exports 3.9% of GDP)","—"],["Red Sea disruption (Bab al-Mandeb)","—","Egypt (Suez revenue)","Djibouti, Eritrea, Sudan, Somalia"],["Debt-service pressure (IMF Fiscal Monitor)","Interest ≥ 30% of revenue","20–30%","15–20%"],["Grain price rise (World Bank Pink Sheet)","—","Food imports ≥ 10% of GDP","5–10% of GDP"],["Opportunities","Net oil exporters; copper exporters (Zambia, DR Congo)","",""]].map(function(x){return '<tr><td>'+x[0]+'</td><td>'+x[1]+'</td><td>'+x[2]+'</td><td>'+x[3]+'</td></tr>'}).join("")+'</tbody>';
function renderAutoBriefs(){$("#autoBriefs").innerHTML=EWS.map(function(w,i){if(!w.sim||w.stage==null)return "";var r=w.list[0];var sim=Object.assign({},S,w.sim,{c:r.c,mult:1,fxMult:1});if(sim.type==="harvest"&&HOT.indexOf(r.c)<0)sim.size=10;var f=runRange(sim,"none");var rp=(typeof HUB!=="undefined")&&HUB.reports.filter(function(x){return x.ew===w.id})[0];
  return '<div class="libitem"><span class="small muted"><span class="pill '+STAGE[w.stage][1]+'">'+STAGE[w.stage][0]+'</span> '+esc(w.cat)+'</span><b>'+esc(w.title)+'</b><span class="d">Most exposed: '+esc(r.n)+'</span>'+(f.ok?'<span class="small mono">GDP '+sgn(f.dGDP,2)+' pp · inflation '+sgn(f.inf,2)+' pp</span>':'')+'<div class="row">'+(rp?'<a class="small" href="#review" data-rep="'+rp.id+'">'+rp.id+' · '+WF[rp.status]+'</a>':'<span class="pill off">Not yet in review</span>')+'<button class="btn" data-ab="'+i+'" type="button">Open brief</button></div></div>'}).join("")}
$("#autoBriefs").addEventListener("click",function(e){var b=e.target.closest("[data-ab]");if(!b)return;var w=EWS[+b.getAttribute("data-ab")];var r=w.list[0];S=Object.assign(S,w.sim,{c:r.c,mult:1,fxMult:1});if(S.type==="harvest"&&HOT.indexOf(r.c)<0)S.size=10;if(S.type==="commodity"&&!commodities(BY[S.c]).some(function(q){return q.k===S.com}))S.com=commodities(BY[S.c])[0].k;save();syncBuilder();refreshBar();$("#rOut").textContent=templateBrief();$("#rStatus").textContent="Automatic brief for: "+w.title+" ("+r.n+")";window.scrollTo({top:0,behavior:"smooth"})});

/* ================= THEME ================= */
function applyTheme(t){if(t==="dark")document.documentElement.setAttribute("data-theme","dark");else document.documentElement.removeAttribute("data-theme");var b=$("#themeBtn");b.setAttribute("aria-pressed",String(t==="dark"));b.querySelector("span").textContent=t==="dark"?"Light mode":"Dark mode";try{localStorage.setItem("mo-theme",t)}catch(e){}}
applyTheme(document.documentElement.getAttribute("data-theme")==="dark"?"dark":"light");
$("#themeBtn").addEventListener("click",function(){applyTheme(document.documentElement.getAttribute("data-theme")==="dark"?"light":"dark");if(!$("#tab-shocks").hidden)renderMonitor();if(!$("#tab-exposure").hidden)renderExposure()});
/* ================= TRANSMISSION MAP ================= */
var TIERS=["Shock","Direct exposure","First-round effects","Macro channels","Fiscal channel","Final impact"];
var CONFN={H:"High",M:"Medium",L:"Low",NA:"Not applicable"};
function dataGrade(y){return y==null?"L":y>=2022?"H":y>=2018?"M":"L"}
function topExposed(n){var M=expMetric();return DATA.map(function(r){return {r:r,v:M.get(r)}}).filter(function(x){return x.v!=null}).sort(function(a,b){return S.type==="oil"?a.v-b.v:b.v-a.v}).slice(0,n).map(function(x){return x.r.n+" ("+fmt(x.v,1)+")"}).join(", ")}
function cls(v,good){return nodeCls(v,good)}
function buildGraph(f){
  var r=BY[S.c],o=f.raw,P=PAR,N=[],E=[],peg=r.peg;
  function n(id,t,label,val,note,c,conf,info){N.push({id:id,t:t,label:label,val:val,note:note,c:c,conf:conf,info:info})}
  function e(a,b){E.push([a,b])}
  var g=function(k,d,suf){return f.rg&&f.rg[k]?"Range "+sgn(f.rg[k][0],d)+(suf||"")+" to "+sgn(f.rg[k][1],d)+(suf||""):"No parameter range"};
  var jobsTxt=f.jobs==null?"n/a":sgn(f.jobs,0)+"k";
  var finals=function(){
    n("gdp",5,"GDP growth",sgn(f.dGDP,2)+" pp","vs IMF 2027 baseline",cls(f.dGDP,true),"L",{what:"Change in real GDP growth in the first year.",how:S.type==="oil"&&f.raw.importer?"Demand multiplier "+fmt(P.mOilImp,2)+" × rise in the fuel import bill ("+sgn(-f.raw.x,2)+"% of GDP).":S.type==="harvest"?"Lost output × (1 + linkage "+fmt(P.linkage,2)+").":S.type==="rates"?"Crowding-out "+fmt(P.crowd,2)+" × rate rise.":"Income multiplier × export change.",param:g("dGDP",2),data:"IMF WEO April 2026 baseline: "+(f.base.g==null?"n/a":fmt(f.base.g,1)+"%"),model:"Rapid shock engine (Level 1, live)"});
    n("inf",5,"Inflation",sgn(f.inf,2)+" pp",peg?"no FX pass-through (peg)":"incl. currency effect",cls(-f.inf,true),S.type==="harvest"||S.type==="oil"?"M":peg?"M":"M",{what:"Change in average consumer price inflation.",how:"Direct price effect + pass-through × depreciation ("+fmt(P.pifx,2)+" × "+(peg?"0 (peg)":sgn(f.dep,1)+"%")+").",param:g("inf",2),data:"IMF WEO baseline: "+(f.base.i==null?"n/a":fmt(f.base.i,1)+"%"),model:"Exchange-rate pass-through and price models (Level 1, live)"});
    n("jobs",5,"Jobs",jobsTxt,"employment change",cls(f.jobs||0,true),"L",{what:"Approximate change in employment consistent with the growth change.",how:"Labour force ("+(r.lf==null?"n/a":fmt(r.lf,1)+" m")+") × employment elasticity "+fmt(P.jobEl,2)+" × GDP change.",param:g("jobs",0,"k"),data:"World Bank WDI labour force",model:"Employment elasticity (Level 1, live); microsimulation planned (Level 5)"});
    n("fb",5,"Fiscal balance",sgn(f.dFB,2)+"% GDP","",cls(f.dFB,true),S.type==="rates"?"H":"M",{what:"Change in the government's overall balance, % of GDP.",how:"Revenue and spending effects from the fiscal channel above.",param:g("dFB",2),data:"IMF Fiscal Monitor April 2026: revenue "+(r.rev==null?"n/a":fmt(r.rev,1)+"% of GDP"),model:"Fiscal revenue and debt-service models (Level 1, live)"});
  };
  if(S.type==="commodity"){
    var com=o.com,m=com.t==="agri"?P.mAgri:com.t==="oil"?P.mOil:P.mMin,tau=com.t==="agri"?P.tauAgri:com.t==="oil"?P.tauOil:P.tauMin;
    var cy=(r.flag||[]).filter(function(q){return q.k===com.k})[0];
    n("shock",0,com.n+" export value",sgn(S.size,0)+"%",durTxt(S),S.size<0?"neg":"pos","NA",{what:"The shock as specified: change in the value of "+com.n.toLowerCase()+" exports (price or volume).",how:"User input or alert preset.",param:"—",data:"Price context: World Bank Pink Sheet",model:"—"});
    n("exp",1,com.n+" exports",fmt(com.e,1)+"% of GDP",cy?"UN Comtrade "+cy.y:"World Bank WDI",null,dataGrade(cy?cy.y:r.ty),{what:"How much of the economy depends on this export.",how:"Export value ÷ GDP.",param:"—",data:com.src,model:"Exposure engine (live)",countries:"Most exposed in this product group: "+topExposed(5)});
    n("rec",2,"Export receipts",(o.exportsUsd<0?"−$":"+$")+fmt(Math.abs(o.exportsUsd),2)+" bn",sgn(o.x,2)+"% of GDP",cls(o.x,true),"H",{what:"Change in foreign-currency earnings from this export.",how:"Exposure "+fmt(com.e,1)+"% × change "+sgn(S.size,0)+"% × "+S.months+"/12 months.",param:"Arithmetic; volumes and other prices held constant",data:com.src,model:"Terms-of-trade model (live)"});
    n("fxs",2,"FX supply",o.x<0?"Falls":"Rises",peg?"reserves absorb it (peg)":"pressure on the currency",cls(o.x,true),"M",{what:"Dollars coming into the economy from exports.",how:"Moves one-for-one with export receipts in the first year.",param:"—",data:"—",model:"Balance-of-payments identity"});
    n("inc",2,"Direct export-income loss".replace("loss",o.x<0?"loss":"gain"),sgn(o.x,2)+"% GDP",com.t==="agri"?"to farm households, before multipliers":"to producers, before multipliers",cls(o.x,true),com.t==="agri"?"M":"L",{what:com.t==="agri"?"Income of farm households and traders who grow and sell the crop.":"Income of mining or oil firms; much of it may leave the country as profits.",how:"Initial income change equals the export value change.",param:"—",data:com.t==="agri"&&r.aemp!=null?"Farm employment: "+fmt(r.aemp,0)+"% of jobs (World Bank)":"—",model:"Terms-of-trade model (live)"});
    n("ca",3,"Current account",sgn(f.dCA,2)+"% GDP","",cls(f.dCA,true),"H",{what:"The external balance absorbs the change in export earnings.",how:"ΔCA = export change (import response not modelled).",param:"—",data:"IMF baseline "+(f.base.ca==null?"n/a":fmt(f.base.ca,1)+"% of GDP"),model:"Balance-of-payments identity"});
    n("fx",3,"Exchange rate",peg?"Pegged":fmt(Math.abs(f.dep),1)+"% "+(f.dep>0?"weaker":"stronger"),peg?"no adjustment":(f.dep>0?"depreciation":"appreciation"),peg?"flat":cls(-f.dep,true),peg?"NA":"M",{what:peg?r.n+" has a currency peg, so the exchange rate does not move; pressure falls on reserves and incomes.":"How much the currency moves as export dollars change.",how:peg?"Channel switched off.":"Depreciation = "+fmt(P.kfx,2)+" × current-account change.",param:peg?"—":g("dep",1,"%"),data:"Regime: IMF AREAER classification",model:"Exchange-rate model (live)"});
    n("dem",3,"Income and spending effect",sgn(f.dGDP,2)+" pp","after multiplier "+fmt(m,2),cls(f.dGDP,true),"L",{what:"Lower (or higher) incomes change spending across the economy.",how:"GDP effect = income multiplier "+fmt(m,2)+" × export change.",param:g("dGDP",2)+". Multiplier is a rule of thumb, not estimated.",data:"—",model:"Income multiplier (live); input–output multipliers in development (Level 3)"});
    n("rev",4,"Export-related revenue",sgn(f.dFB,2)+"% GDP",com.t==="agri"?"levies and taxes":"royalties and taxes",cls(f.dFB,true),com.t==="agri"?"L":"M",{what:"Government revenue linked to the export.",how:"Revenue share "+fmt(tau,2)+" × export change.",param:"Revenue share is a general assumption for "+(com.t==="agri"?"crops":com.t==="oil"?"oil":"minerals"),data:"IMF Fiscal Monitor (revenue level)",model:"Fiscal revenue model (live)"});
    finals();
    e("shock","exp");e("exp","rec");e("exp","fxs");e("exp","inc");e("rec","ca");e("fxs","fx");e("ca","fx");e("inc","dem");e("rec","rev");e("fx","inf");e("dem","gdp");e("dem","jobs");e("rev","fb");e("gdp","jobs");
  } else if(S.type==="oil"){
    var imp=o.importer;
    n("shock",0,"Brent crude","$"+S.size,sgn(o.b*100,0)+"% vs $87 pre-shock",o.b>0?"neg":"pos","NA",{what:"The oil price path assumed for the shock.",how:"User input or alert preset.",param:"—",data:"World Bank Pink Sheet: Brent $90.9 in Aug 2026",model:"—"});
    n("exp",1,imp?"Net fuel imports":"Net fuel exports",fmt(Math.abs(r.net),1)+"% of GDP","World Bank WDI "+(r.fy||""),null,dataGrade(r.fy),{what:"The size of the country's fuel trade relative to its economy.",how:"(fuel exports − fuel imports) ÷ GDP.",param:"—",data:"World Bank WDI fuel trade shares, "+(r.fy||"n/a"),model:"Exposure engine (live)",countries:"Most exposed importers: "+topExposed(5)});
    if(imp){
      n("bill",2,"Fuel import bill","+$"+fmt(Math.abs(o.exportsUsd),2)+" bn",sgn(-o.x,2)+"% of GDP","neg","H",{what:"Extra foreign currency needed to buy fuel.",how:"Net imports "+fmt(-r.net,1)+"% × oil change "+sgn(o.b*100,0)+"% × "+S.months+"/12.",param:"Volumes held constant",data:"World Bank WDI",model:"Oil import-bill model (live)"});
      n("pump",2,"Pump prices",sgn(o.b*P.pumpShare*100,1)+"%","if passed through",cls(-o.b,true),"M",{what:"Retail fuel price change if landed costs pass through.",how:"Landed-cost share "+fmt(P.pumpShare,2)+" × oil change.",param:"Share varies with taxes and margins by country",data:"—",model:"Pump-price model (live)"});
      n("fxd",2,"FX demand","Rises","more dollars for fuel","neg","M",{what:"Importers need more foreign currency.",how:"Moves with the import bill.",param:"—",data:"—",model:"Balance-of-payments identity"});
      n("fx",3,"Exchange rate",peg?"Pegged":fmt(Math.abs(f.dep),1)+"% "+(f.dep>0?"weaker":"stronger"),peg?"no adjustment":"depreciation",peg?"flat":cls(-f.dep,true),peg?"NA":"M",{what:peg?"Pegged currency: reserves absorb the pressure.":"Currency weakens as the import bill rises.",how:peg?"Switched off.":"Depreciation = "+fmt(P.kfx,2)+" × current-account change.",param:peg?"—":g("dep",1,"%"),data:"IMF AREAER",model:"Exchange-rate model (live)"});
      n("sec",3,"Transport and food costs",sgn(P.second*P.fuelW*P.pumpShare*o.b*100*Math.min(1,S.months/6),2)+" pp","second-round",cls(-o.b,true),"L",{what:"Fares, haulage and food distribution costs rise with diesel.",how:"Second-round multiplier "+fmt(P.second,2)+" on the direct fuel effect.",param:"Rule of thumb, not estimated",data:"—",model:"Price model (live); VAR/ARDL pass-through in development (Level 2)"});
      n("rhi",3,"Household real income",sgn(f.rhi,2)+" pp","",cls(f.rhi,true),"L",{what:"Purchasing power of households.",how:"≈ GDP change − inflation change.",param:"Rough welfare proxy",data:"—",model:"Welfare proxy (live); microsimulation planned"});
      n("fis",4,"Subsidies or fuel taxes","No cost","if prices pass through","flat","M",{what:"If government holds pump prices, the budget pays the gap; if not, fuel VAT rises.",how:"Test subsidies in the Policy Lab.",param:"—",data:"—",model:"Fiscal model (live)"});
      finals();
      e("shock","exp");e("exp","bill");e("exp","pump");e("exp","fxd");e("bill","fx");e("fxd","fx");e("pump","sec");e("pump","rhi");e("fx","inf");e("sec","inf");e("rhi","gdp");e("bill","fis");e("fis","fb");e("gdp","jobs");
    } else {
      n("earn",2,"Oil export earnings","+$"+fmt(Math.abs(o.exportsUsd),2)+" bn",sgn(o.x,2)+"% of GDP",cls(o.x,true),"H",{what:"Extra export revenue.",how:"Net exports × oil change × months/12.",param:"Volumes held constant",data:"World Bank WDI",model:"Terms-of-trade model (live)"});
      n("fxs",2,"FX inflows","Rise","",cls(o.x,true),"M",{what:"More dollars enter the economy.",how:"Moves with earnings.",param:"—",data:"—",model:"Balance-of-payments identity"});
      n("orev",2,"Oil revenue",sgn(f.dFB,2)+"% GDP","royalties and taxes",cls(f.dFB,true),"M",{what:"Government's share of oil earnings.",how:"Revenue share "+fmt(P.tauOil,2)+" × earnings.",param:"General assumption",data:"—",model:"Fiscal revenue model (live)"});
      n("fx",3,"Exchange rate",peg?"Pegged":fmt(Math.abs(f.dep),1)+"% "+(f.dep>0?"weaker":"stronger"),peg?"no adjustment":"appreciation",peg?"flat":cls(-f.dep,true),peg?"NA":"M",{what:"Currency strengthens with oil inflows.",how:"= "+fmt(P.kfx,2)+" × current-account change.",param:peg?"—":g("dep",1,"%"),data:"IMF AREAER",model:"Exchange-rate model (live)"});
      n("ca",3,"Current account",sgn(f.dCA,2)+"% GDP","",cls(f.dCA,true),"H",{what:"External balance improves.",how:"= earnings change.",param:"—",data:"IMF baseline",model:"Balance-of-payments identity"});
      n("dem",3,"Demand",sgn(f.dGDP,2)+" pp","",cls(f.dGDP,true),"L",{what:"Spending out of oil income.",how:"Multiplier "+fmt(P.mOil,2)+" × earnings.",param:"Rule of thumb",data:"—",model:"Income multiplier (live)"});
      n("fis",4,"Budget","Stronger","",cls(f.dFB,true),"M",{what:"Higher revenue; watch refined-fuel subsidies.",how:"From oil revenue.",param:"—",data:"—",model:"Fiscal model (live)"});
      finals();
      e("shock","exp");e("exp","earn");e("exp","fxs");e("exp","orev");e("earn","ca");e("fxs","fx");e("ca","fx");e("earn","dem");e("fx","inf");e("orev","fis");e("fis","fb");e("dem","gdp");e("gdp","jobs");
    }
  } else if(S.type==="harvest"){
    n("shock",0,"Staple harvest","−"+S.size+"%","one season","neg","NA",{what:"Loss of staple food output from drought, floods or pests.",how:"User input or alert preset.",param:"—",data:"Climate context: ICPAC (IGAD)",model:"—"});
    n("exp",1,"Agriculture",fmt(r.agr,1)+"% of GDP",r.aemp==null?"":fmt(r.aemp,0)+"% of jobs",null,"H",{what:"Weight of farming in output and jobs.",how:"World Bank shares.",param:"—",data:"World Bank WDI",model:"Exposure engine (live)",countries:"Most agriculture-dependent: "+topExposed(5)});
    n("out",2,"Farm output",sgn(-o.lost,2)+"% GDP","staples",cls(-o.lost,true),"M",{what:"Lost staple production.",how:"Agriculture × food-crop share "+fmt(P.foodShare,2)+" × loss.",param:"Food-crop share is a general assumption",data:"World Bank WDI",model:"Agricultural output model (live)"});
    n("fp",2,"Food prices","+"+fmt(o.foodP,0)+"%","staples",cls(-o.foodP,true),"L",{what:"Scarcity raises staple prices.",how:"Price response "+fmt(P.foodPrice,2)+" × loss × (1 − import replacement "+fmt(P.importRepl,2)+").",param:"Rule of thumb; depends on trade openness",data:"Planned: FAO GIEWS prices",model:"Food price model (live)"});
    n("finc",2,"Farm incomes","Fall",r.lf!=null&&r.aemp!=null?fmt(r.lf*r.aemp/100,1)+" m people in farming":"","neg","M",{what:"Farm households lose output and income.",how:"Proportional to output loss.",param:"—",data:"World Bank WDI",model:"Agricultural output model (live)"});
    n("fimp",3,"Food imports",sgn(-f.dCA,2)+"% GDP","more imports",cls(f.dCA,true),"M",{what:"Part of the lost output is replaced by imports.",how:"Replacement share "+fmt(P.importRepl,2)+".",param:"General assumption",data:"World Bank food imports "+(r.fi==null?"n/a":fmt(r.fi,1)+"% of GDP"),model:"Trade model (live)"});
    n("fx",3,"Exchange rate",peg?"Pegged":fmt(Math.abs(f.dep),1)+"% "+(f.dep>0?"weaker":"stronger"),"",peg?"flat":cls(-f.dep,true),peg?"NA":"M",{what:"More food imports weigh on the currency.",how:peg?"Switched off.":"= "+fmt(P.kfx,2)+" × current-account change.",param:peg?"—":g("dep",1,"%"),data:"IMF AREAER",model:"Exchange-rate model (live)"});
    n("hh",3,"Household welfare",sgn(f.rhi,2)+" pp","real income",cls(f.rhi,true),"L",{what:"Food is a large share of poor households' spending.",how:"≈ GDP change − inflation change.",param:"Rough proxy; HDI "+(r.hdi==null?"n/a":fmt(r.hdi,3)),data:"UNDP HDI",model:"Welfare proxy (live); microsimulation planned"});
    n("rev",4,"Revenue and relief",sgn(f.dFB,2)+"% GDP","",cls(f.dFB,true),"M",{what:"Lower activity cuts revenue; relief spending may be needed.",how:"GDP change × revenue share.",param:"—",data:"IMF Fiscal Monitor",model:"Fiscal model (live)"});
    finals();
    e("shock","exp");e("exp","out");e("exp","fp");e("exp","finc");e("out","fimp");e("fimp","fx");e("fp","hh");e("finc","hh");e("fx","inf");e("fp","inf");e("out","gdp");e("hh","gdp");e("gdp","rev");e("rev","fb");e("gdp","jobs");
  } else {
    var ir0=o.intRev0,ir1=o.intRev1;
    n("shock",0,"Borrowing rates","+"+fmt(S.size,1)+" pp",durTxt(S),"neg","NA",{what:"Higher yields on new and refinanced government debt.",how:"User input or alert preset.",param:"—",data:"Context: IMF Fiscal Monitor",model:"—"});
    n("exp",1,"Government debt",fmt(r.debt26,0)+"% of GDP",ir0==null?"":"interest "+fmt(ir0,0)+"% of revenue",null,"H",{what:"The stock of debt that can be repriced.",how:"IMF data.",param:"—",data:"IMF WEO and Fiscal Monitor April 2026",model:"Exposure engine (live)",countries:"Highest interest burden (% of revenue): "+topExposed(5)});
    n("rep",2,"Debt repriced",fmt(Math.min(1,P.rollover*S.months/12)*100,0)+"%","of the stock","flat","L",{what:"Share of debt refinanced at the new rates over the period.",how:"Repricing "+fmt(P.rollover,2)+" a year × years.",param:"General assumption; depends on maturity profile",data:"Planned: debt maturity data",model:"Debt-service model (live)"});
    n("int",2,"Interest bill",sgn(o.dInt,2)+"% GDP","",cls(-o.dInt,true),"M",{what:"Extra interest payments.",how:"Debt × repriced share × rate rise.",param:"—",data:"IMF",model:"Debt-service model (live)"});
    n("yld",2,"Domestic yields and banks","Pressure","banks hold government debt","neg","L",{what:"Higher yields spill into bank funding and credit.",how:"Not yet quantified.",param:"—",data:"—",model:"Financial-sector model planned"});
    n("fs",3,"Fiscal space",ir1==null?"n/a":fmt(ir0,0)+"% → "+fmt(ir1,0)+"%","interest / revenue","neg","H",{what:"Share of revenue taken by interest.",how:"(Interest + extra) ÷ revenue.",param:"—",data:"IMF Fiscal Monitor",model:"Fiscal space model (live)"});
    n("crd",3,"Private credit",sgn(f.dGDP,2)+" pp","crowding-out",cls(f.dGDP,true),"L",{what:"Government borrowing competes with firms for credit.",how:"Crowding-out "+fmt(P.crowd,2)+" × rate rise.",param:"Rule of thumb",data:"—",model:"Crowding-out rule (live)"});
    n("ext",3,"External interest",sgn(f.dCA,2)+"% GDP","current account",cls(f.dCA,true),"M",{what:"Interest paid abroad worsens the current account.",how:"External share "+fmt(P.extShare,2)+" × extra interest.",param:"General assumption",data:"—",model:"Balance-of-payments identity"});
    n("dev",4,"Development spending","At risk","if deficit targets hold","neg","M",{what:"If the deficit may not widen, investment gives way.",how:"Test consolidation in the Policy Lab.",param:"—",data:"—",model:"Fiscal model (live)"});
    finals();
    e("shock","exp");e("exp","rep");e("exp","int");e("exp","yld");e("rep","int");e("int","fs");e("yld","crd");e("int","ext");e("fs","dev");e("ext","inf");e("crd","gdp");e("dev","fb");e("dev","gdp");e("gdp","jobs");
  }
  return {nodes:N,edges:E};
}
function evidence(f){
  var r=BY[S.c],o=f.raw,rows=[];
  var expY=S.type==="commodity"?((r.flag||[]).filter(function(q){return q.k===o.com.k})[0]||{y:r.ty}).y:S.type==="oil"?r.fy:S.type==="harvest"?2023:2026;
  rows.push(["Exposure data",dataGrade(expY),S.type==="commodity"?o.com.src:S.type==="oil"?"World Bank WDI fuel trade, "+(r.fy||"n/a"):S.type==="harvest"?"World Bank WDI":"IMF WEO and Fiscal Monitor 2026"]);
  rows.push(["Exchange-rate pass-through",r.peg?"NA":"M",r.peg?"Currency peg: channel switched off":"Common range 0.1–0.3; not estimated for "+r.n]);
  if(S.type==="commodity"||S.type==="oil")rows.push(["Income and demand multiplier","L","Rule of thumb; country input–output multipliers in development"]);
  if(S.type==="oil")rows.push(["Pump-price and second-round effects","M","Landed-cost share and second-round factor are general assumptions"]);
  if(S.type==="harvest")rows.push(["Food price response","L","Rule of thumb; FAO price data planned"]);
  if(S.type==="rates")rows.push(["Debt repricing speed","L","General assumption; maturity data planned"]);
  rows.push(["Fiscal elasticity",S.type==="rates"?"H":S.type==="commodity"&&o.com.t==="agri"?"L":"M",S.type==="rates"?"Arithmetic on IMF debt and revenue":"General revenue shares by product type"]);
  rows.push(["Employment effect","L","Employment elasticity applied to growth; not a count of job losses"]);
  var sc={H:3,M:2,L:1},v=rows.filter(function(x){return x[1]!=="NA"}).map(function(x){return sc[x[1]]});
  var mean=v.reduce(function(a,b){return a+b},0)/v.length,min=Math.min.apply(null,v);var ov=Math.max(1,Math.min(Math.round(mean-0.01),min+1));
  return {rows:rows,overall:["","L","M","H"][ov]};
}
var TSEL=null;
function renderTMap(){
  var f=runRange(S,"none");
  if(!f.ok){$("#tmap").innerHTML='<p class="muted">'+esc(f.msg)+'</p>';$("#tdet").innerHTML="";return}
  var G=buildGraph(f);window.__G=G;
  if(!TSEL||!G.nodes.some(function(x){return x.id===TSEL}))TSEL="exp";
  var html='<svg class="tlines" aria-hidden="true"></svg>';
  for(var t=0;t<TIERS.length;t++){var ns=G.nodes.filter(function(x){return x.t===t});if(!ns.length)continue;
    html+='<div class="trow"><div class="tlab">'+TIERS[t]+'</div><div class="tnodes">'+ns.map(function(x){return '<button type="button" class="tnode '+(x.c||"")+(x.id===TSEL?" sel":"")+(t===0?" root":"")+'" data-n="'+x.id+'"><span class="tl">'+esc(x.label)+'</span><span class="tv">'+esc(x.val)+'</span>'+(x.note?'<span class="tn">'+esc(x.note)+'</span>':'')+(x.conf&&x.conf!=="NA"?'<span class="cf c'+x.conf+'" title="Confidence: '+CONFN[x.conf]+'">'+x.conf+'</span>':'')+'</button>'}).join("")+'</div></div>'}
  $("#tmap").innerHTML=html;
  drawTLines();renderTDet();
  var ev=evidence(f);
  $("#tconf").innerHTML='<span class="pill '+({H:"ok",M:"warn",L:"crit"})[ev.overall]+'">Transmission confidence: '+CONFN[ev.overall]+'</span>';
  $("#tevid").innerHTML='<table style="min-width:0"><thead><tr><th>Evidence</th><th>Grade</th><th>Basis</th></tr></thead><tbody>'+ev.rows.map(function(x){return '<tr><td>'+esc(x[0])+'</td><td><span class="cf c'+x[1]+' big">'+CONFN[x[1]]+'</span></td><td class="small">'+esc(x[2])+'</td></tr>'}).join("")+'</tbody></table><p class="note" style="margin-top:8px">High: official data or arithmetic identity. Medium: common ranges from the literature, not estimated for this country. Low: rules of thumb. Overall grade is the average (ties round down), capped one step above the weakest link.</p>';
  var r=BY[S.c],o=f.raw,live=MODELS[S.type].filter(function(m){return m[1]==="live"}).map(function(m){return m[0]});
  var steps=[["Classify",shockTitle(S).split(" · ")[0]+" → "+{commodity:"commodity export shock",oil:"energy import-price shock",harvest:"climate and food-supply shock",rates:"fiscal and financial shock"}[S.type]],
   ["Locate exposure",G.nodes.filter(function(x){return x.id==="exp"})[0].label+": "+G.nodes.filter(function(x){return x.id==="exp"})[0].val+" in "+r.n],
   ["Trace channels",G.edges.length+" links across "+G.nodes.length+" nodes"+(r.peg?"; exchange-rate channel switched off (currency peg)":"")],
   ["Select models",live.join(", ")],
   ["Run",VERSION.engine+", with low and high parameter sets for ranges"],
   ["Escalate",ESC[S.type]],
   ["Explain","Plain-language summary below"+(AI_OK===true?" (AI layer on)":"; AI explanation available on the Impact tab when switched on")]];
  $("#torch").innerHTML='<ol class="orch">'+steps.map(function(s,i){return '<li><b>'+(i+1)+'. '+s[0]+'</b><span>'+esc(s[1])+'</span></li>'}).join("")+'</ol><p class="note">Orchestration follows fixed rules today; with the AI layer on, the AI proposes the classification and model choice, and the models still produce every number.</p>';
}
function drawTLines(){
  var wrap=$("#tmap"),svg=wrap.querySelector(".tlines");if(!svg||!window.__G)return;var b=wrap.getBoundingClientRect();svg.setAttribute("width",b.width);svg.setAttribute("height",b.height);
  var pos={};$$("#tmap .tnode").forEach(function(el){var q=el.getBoundingClientRect();pos[el.getAttribute("data-n")]={x:q.left-b.left+q.width/2,t:q.top-b.top,btm:q.bottom-b.top}});
  var rel={};window.__G.edges.forEach(function(e){if(e[0]===TSEL||e[1]===TSEL){rel[e[0]]=1;rel[e[1]]=1}});
  svg.innerHTML='<defs><marker id="tar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="var(--base)"/></marker><marker id="tarh" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="var(--accent)"/></marker></defs>'+window.__G.edges.map(function(e){var a=pos[e[0]],c=pos[e[1]];if(!a||!c)return "";var hl=(e[0]===TSEL||e[1]===TSEL);var y1=a.btm,y2=c.t-2;if(y2<=y1){return ""}var my=(y1+y2)/2;return '<path d="M'+a.x+','+y1+' C'+a.x+','+my+' '+c.x+','+my+' '+c.x+','+y2+'" class="tedge'+(hl?" hl":"")+'" marker-end="url(#'+(hl?"tarh":"tar")+')"/>'}).join("");
}
function renderTDet(){
  var x=window.__G.nodes.filter(function(n){return n.id===TSEL})[0];if(!x)return;var i=x.info;
  var up=window.__G.edges.filter(function(e){return e[1]===x.id}).map(function(e){return window.__G.nodes.filter(function(n){return n.id===e[0]})[0].label}),dn=window.__G.edges.filter(function(e){return e[0]===x.id}).map(function(e){return window.__G.nodes.filter(function(n){return n.id===e[1]})[0].label});
  $("#tdet").innerHTML='<div class="eyebrow">'+TIERS[x.t]+'</div><h3 style="font-size:18px;margin:2px 0 4px">'+esc(x.label)+'</h3><div class="tv big">'+esc(x.val)+'</div>'+(x.note?'<div class="small muted">'+esc(x.note)+'</div>':'')+
   (x.conf?'<div style="margin:8px 0"><span class="cf c'+x.conf+' big">Confidence: '+CONFN[x.conf]+'</span></div>':'')+
   '<dl class="tdl"><dt>What it is</dt><dd>'+esc(i.what)+'</dd><dt>How it is estimated</dt><dd>'+esc(i.how)+'</dd><dt>Uncertainty</dt><dd>'+esc(i.param)+'</dd><dt>Data source</dt><dd>'+esc(i.data)+'</dd><dt>Model</dt><dd>'+esc(i.model)+'</dd>'+(i.countries?'<dt>Across Africa</dt><dd>'+esc(i.countries)+'</dd>':'')+(up.length?'<dt>Driven by</dt><dd>'+esc(up.join(", "))+'</dd>':'')+(dn.length?'<dt>Feeds into</dt><dd>'+esc(dn.join(", "))+'</dd>':'')+'</dl>';
}
$("#tmap").addEventListener("click",function(e){var b=e.target.closest("[data-n]");if(!b)return;TSEL=b.getAttribute("data-n");$$("#tmap .tnode").forEach(function(el){el.classList.toggle("sel",el.getAttribute("data-n")===TSEL)});drawTLines();renderTDet()});
window.addEventListener("resize",function(){if(!$("#tab-transmission").hidden)drawTLines()});

/* ================= EARLY WARNING SYSTEM ================= */
var STAGE={0:["Normal","ok","No material deviation from historical patterns."],1:["Watch","watch","One leading signal has crossed its threshold; the chance of a shock is rising."],2:["Warning","hi","Two or more signals confirm an emerging shock."],3:["Imminent","crit","All signals confirm it and the shock is expected within about a month."],4:["Confirmed","conf","The shock is under way and visible in observed data."]};
var LIKE={1:"Weak",2:"Moderate",3:"Strong",4:"Strong (observed)"};
function intRev(r){return r.int!=null&&r.rev?r.int/r.rev*100:null}
function byDesc(f){return function(a,b){return f(b)-f(a)}}
var EWS=[
 {id:"energy",cls:"confirmed",cat:"Energy",title:"Energy-price shock for fuel importers",status:"Under way",horizon:"0–3 months",conf:"H",a:0,
  sig:[["Brent, August average vs 2025 average","+32% ($90.9 vs $69.0)","≥ +20%",1,"World Bank Pink Sheet"],["Brent, August vs July","+9% ($90.9 vs $83.4)","≥ +5%",1,"World Bank Pink Sheet"],["Brent, 25 Sep vs August average","+15% ($105)","≥ +10%",1,"Market reports"]],
  mat:true,exposed:function(){return DATA.filter(function(r){return r.net!=null&&r.net<=-2}).sort(function(a,b){return a.net-b.net})},why:function(r){return "net fuel imports "+fmt(-r.net,1)+"% of GDP"},
  trans:["Oil price ↑","Fuel import bill ↑","Currency","Pump and transport prices","Inflation","Household income"],sim:{type:"oil",size:105,months:12}},
 {id:"cocoa",cls:"confirmed",cat:"Commodity",title:"Export-income shock for cocoa producers",status:"Under way",horizon:"0–12 months",conf:"H",a:2,
  sig:[["Cocoa, August vs Jul–Sep 2025","−19% ($5.95 vs $7.33 a kg)","≤ −15%",1,"World Bank Pink Sheet"],["Cocoa, August vs 2025 average","−24%","≤ −15%",1,"World Bank Pink Sheet"],["Côte d'Ivoire farmgate price, 2026/27","−57%","Policy cut",1,"Ecofin, 1 Sep"]],
  mat:true,exposed:function(){return DATA.filter(function(r){return (r.flag||[]).some(function(f){return f.k==="cocoa"&&f.e>=1})}).sort(byDesc(function(r){return r.flag.filter(function(f){return f.k==="cocoa"})[0].e}))},why:function(r){return "cocoa exports "+fmt(r.flag.filter(function(f){return f.k==="cocoa"})[0].e,1)+"% of GDP"},
  trans:["Cocoa price ↓","Export earnings ↓","Farm incomes ↓","Rural spending ↓","Revenue ↓","GDP"],sim:{type:"commodity",com:"cocoa",size:-30,months:12}},
 {id:"flood",cls:"emerging",cat:"Climate",title:"Flood and crop-loss risk in the Greater Horn",status:"Forecast",horizon:"1–3 months (Oct–Dec rains)",conf:"M",a:1,soon:true,
  sig:[["ICPAC chance of above-normal rain, hotspot areas","90%","≥ 60%",1,"ICPAC GHACOF74"],["El Niño","Strengthening","Active",1,"ICPAC"],["Indian Ocean Dipole","Turning positive","Positive",1,"ICPAC"]],
  mat:false,exposed:function(){return GHA_ALL.map(function(c){return BY[c]}).sort(function(a,b){return (HOT.indexOf(b.c)>=0)-(HOT.indexOf(a.c)>=0)||(b.agr||0)-(a.agr||0)})},why:function(r){return (HOT.indexOf(r.c)>=0?"in the 90% hotspot; ":"")+"agriculture "+fmt(r.agr,0)+"% of GDP"},
  trans:["Heavy rainfall","Flooding","Crop and road losses","Food supply ↓","Food prices ↑","Household welfare"],sim:{type:"harvest",size:15,months:12}},
 {id:"fiscal",cls:"emerging",cat:"Fiscal",title:"Fiscal-space stress increasing",status:"Building",horizon:"6–18 months",conf:"M",a:4,
  sig:[["Economies where interest takes ≥ 20% of revenue",""+nInt,"≥ 5",1,"IMF Fiscal Monitor, Apr 2026"],["Oil-driven inflation raising pressure on interest rates","Energy shock: Confirmed","Energy stage ≥ Warning",1,"Observatory"],["Market borrowing costs (spreads)","Not yet ingested","Widening",0,"Planned: IMF, central banks"]],
  mat:false,exposed:function(){return DATA.filter(function(r){var x=intRev(r);return x!=null&&x>=20}).sort(byDesc(intRev))},why:function(r){return "interest "+fmt(intRev(r),0)+"% of revenue"},
  trans:["Borrowing rates ↑","Interest bill ↑","Fiscal space ↓","Development spending ↓","GDP"],sim:{type:"rates",size:2,months:24}},
 {id:"food",cls:"emerging",cat:"Food",title:"Food import-price shock building",status:"Building",horizon:"1–6 months",conf:"M",a:6,
  sig:[["Wheat, August vs Jul–Sep 2025","+41% ($330 vs $233 a tonne)","≥ +20%",1,"World Bank Pink Sheet"],["Maize, August vs Jul–Sep 2025","+17% ($224 vs $192)","≥ +20%",0,"World Bank Pink Sheet"],["Fuel and freight costs","Energy shock: Confirmed","Energy stage ≥ Warning",1,"Observatory"]],
  mat:false,exposed:function(){return DATA.filter(function(r){return r.fi!=null&&r.fi>=5}).sort(byDesc(function(r){return r.fi}))},why:function(r){return "food imports "+fmt(r.fi,1)+"% of GDP"},
  trans:["Grain prices ↑","Food import bill ↑","Currency","Flour and bread prices","Food inflation","Household welfare"],sim:null,simT:"Food import-price model in development"},
 {id:"redsea",cls:"emerging",cat:"Trade",title:"Red Sea trade disruption",status:"Reported",horizon:"1–6 months",conf:"L",a:3,cap:1,
  sig:[["Control of the Bab al-Mandeb strait","Houthis reported in control (11–13 Sep)","Reported event",1,"Al Jazeera (news only)"],["Freight rates and Suez transits","Not yet ingested","Rising / falling",0,"Planned: IMF PortWatch, UNCTAD"]],
  mat:false,exposed:function(){return ["EGY","DJI","ERI","SDN","SOM"].map(function(c){return BY[c]})},why:function(r){return r.c==="EGY"?"Suez Canal revenue":"borders the strait"},
  trans:["Shipping risk ↑","Rerouting via the Cape","Freight costs and delays","Import prices ↑","Suez revenue ↓","Currency"],sim:null,simT:"Shipping and Suez channels not yet in the rapid engine"},
 {id:"fx",cls:"emerging",cat:"FX",title:"External financing and currency pressure",status:"Building",horizon:"1–6 months",conf:"L",a:0,cap:1,
  sig:[["Floating-currency economies with reserves < 3 months of imports and a current-account deficit > 3% of GDP",null,"≥ 3 economies",1,"World Bank WDI; IMF WEO"],["Rising fuel import bills","Energy shock: Confirmed","Energy stage ≥ Warning",1,"Observatory"],["Exchange-rate and parallel-market movements","Not yet ingested","Depreciation > 5% in a month",0,"Planned: central banks, IMF IFS"]],
  mat:false,exposed:function(){return DATA.filter(function(r){return !r.peg&&r.res!=null&&r.res<3&&r.ca26!=null&&r.ca26<-3}).sort(function(a,b){return a.res-b.res})},why:function(r){return "reserves "+fmt(r.res,1)+" months; current account "+fmt(r.ca26,1)+"% of GDP"},
  trans:["Import bill ↑","Reserves ↓","Currency pressure","Imported inflation","Debt service in foreign currency ↑"],sim:{type:"oil",size:105,months:12},simNote:"stress test with the oil trigger"},
 {id:"copper",cls:"opp",cat:"Commodity",title:"Copper windfall",status:"Under way",horizon:"0–12 months",conf:"H",a:5,
  sig:[["Copper, August vs Jul–Sep 2025","+46% ($14,326 vs $9,808 a tonne)","≥ +20%",1,"World Bank Pink Sheet"]],
  mat:true,exposed:function(){return ["ZMB","COD"].map(function(c){return BY[c]})},why:function(r){return "copper exports "+fmt(r.flag[0].e,0)+"% of GDP"},
  trans:["Copper price ↑","Export earnings ↑","FX inflows","Royalties and revenue","Debt sustainability"],sim:{type:"commodity",com:"copper",size:20,months:12}},
 {id:"oilx",cls:"opp",cat:"Energy",title:"Oil-price windfall for exporters",status:"Under way",horizon:"0–12 months",conf:"H",a:0,
  sig:[["Brent, August average vs 2025 average","+32%","≥ +20%",1,"World Bank Pink Sheet"]],
  mat:true,exposed:function(){return DATA.filter(function(r){return r.net!=null&&r.net>0.5}).sort(byDesc(function(r){return r.net}))},why:function(r){return "net fuel exports "+fmt(r.net,1)+"% of GDP"},
  trans:["Oil price ↑","Export earnings ↑","Oil revenue ↑","Currency","Budget"],sim:{type:"oil",size:105,months:12}}
];
var PS=SIGNALS.pinkSheet;
function pcx(a,b){return (a/b-1)*100}
function sgp(v){return (v>=0?"+":"−")+Math.abs(v).toFixed(0)+"%"}
function money(v){return "$"+(v>=1000?Math.round(v).toLocaleString("en-US"):(+v).toFixed(v<20?2:1).replace(/\.0+$/,""))}
var PSsrc="World Bank Pink Sheet, "+PS.issue;
var SIGBUILD={
 energy:function(){var b=PS.brent,a=pcx(b.m,b.y2025),m=pcx(b.m,b.pm),sp=SIGNALS.brentSpot,x=pcx(sp.value,b.m);return [["Brent, "+PS.month+" average vs 2025 average",sgp(a)+" ("+money(b.m)+" vs "+money(b.y2025)+")","≥ +20%",a>=20?1:0,PSsrc],["Brent, "+PS.month+" vs "+PS.prevMonth,sgp(m)+" ("+money(b.m)+" vs "+money(b.pm)+")","≥ +5%",m>=5?1:0,PSsrc],["Brent, "+sp.date+" vs "+PS.month+" average",sgp(x)+" ("+money(sp.value)+")","≥ +10%",x>=10?1:0,sp.src]]},
 cocoa:function(){var c=PS.cocoa,a=pcx(c.m,c.yago),y=pcx(c.m,c.y2025),e=SIGNALS.events.cocoaFarmgate;return [["Cocoa, "+PS.month+" vs "+PS.yagoLabel,sgp(a)+" ("+money(c.m)+" vs "+money(c.yago)+" a kg)","≤ −15%",a<=-15?1:0,PSsrc],["Cocoa, "+PS.month+" vs 2025 average",sgp(y),"≤ −15%",y<=-15?1:0,PSsrc],[e.label,sgp(e.value),"Policy cut",e.value<0?1:0,e.src]]},
 flood:function(){var i=SIGNALS.icpac;return [["ICPAC chance of above-normal rain, hotspot areas",i.prob+"%","≥ 60%",i.prob>=60?1:0,i.src],["El Niño",i.enso,"Active",/strength|active|develop/i.test(i.enso)?1:0,"ICPAC"],["Indian Ocean Dipole",i.iod,"Positive",/positive/i.test(i.iod)?1:0,"ICPAC"]]},
 food:function(){var w=PS.wheat,m=PS.maize,a=pcx(w.m,w.yago),b=pcx(m.m,m.yago);return [["Wheat, "+PS.month+" vs "+PS.yagoLabel,sgp(a)+" ("+money(w.m)+" vs "+money(w.yago)+" a tonne)","≥ +20%",a>=20?1:0,PSsrc],["Maize, "+PS.month+" vs "+PS.yagoLabel,sgp(b)+" ("+money(m.m)+" vs "+money(m.yago)+")","≥ +20%",b>=20?1:0,PSsrc],["Fuel and freight costs","@energy","Energy stage ≥ Warning",0,"Observatory"]]},
 copper:function(){var c=PS.copper,a=pcx(c.m,c.yago);return [["Copper, "+PS.month+" vs "+PS.yagoLabel,sgp(a)+" ("+money(c.m)+" vs "+money(c.yago)+" a tonne)","≥ +20%",a>=20?1:0,PSsrc]]},
 oilx:function(){var b=PS.brent,a=pcx(b.m,b.y2025);return [["Brent, "+PS.month+" average vs 2025 average",sgp(a),"≥ +20%",a>=20?1:0,PSsrc]]},
 redsea:function(){var e=SIGNALS.events.redsea;return [["Control of the Bab al-Mandeb strait",e.text,"Reported event",1,e.src],["Freight rates and Suez transits","Not yet ingested","Rising / falling",0,"Planned: IMF PortWatch, UNCTAD"]]}
};
EWS.forEach(function(w){if(SIGBUILD[w.id])w.sig=SIGBUILD[w.id]();if(w.id==="redsea"&&SIGNALS.events.redsea.confirmed)w.cap=null});
EWS.forEach(function(w){
  var list=w.exposed();w.list=list;
  var en=EWS[0];w.sig.forEach(function(g){if(g[1]==="@energy"||/^Energy shock:/.test(g[1])){g[1]="Energy shock: "+STAGE[en.stage][0];g[3]=en.stage>=2?1:0}});
  if(w.id==="fx")w.sig[0][1]=list.length+" economies";
  var met=w.sig.filter(function(s){return s[3]}).length;w.met=met;
  var st=met===0?0:met===1?1:w.mat?4:(w.soon&&met===w.sig.length)?3:2;if(w.cap)st=Math.min(st,w.cap);w.stage=w.cls==="opp"?null:st;
  if(w.sim){var vals=list.slice(0,5).map(function(r){var s=Object.assign({mult:1,fxMult:1},w.sim,{c:r.c});if(s.type==="commodity"&&!commodities(r).some(function(q){return q.k===s.com}))return null;if(s.type==="harvest"&&HOT.indexOf(r.c)<0)s.size=10;var f=run(s,"none");return f.ok?f.dGDP:null}).filter(function(v){return v!=null});
    if(vals.length){w.lo=Math.min.apply(null,vals);w.hi=Math.max.apply(null,vals)}}
});
var ewsTab="all";
function ewsCard(w,i){
  var st=w.stage==null?null:STAGE[w.stage],c=w.cls==="opp"?"info":st[1];
  var top=w.list.slice(0,5).map(function(r){return '<a href="#" data-ec="'+r.c+'" data-ew="'+i+'" title="'+esc(w.why(r))+'">'+esc(r.n)+'</a>'}).join(", ")+(w.list.length>5?' <span class="muted">+'+(w.list.length-5)+' more</span>':'');
  var a=w.lo,b=w.hi;if(a!=null&&Math.abs(a)>Math.abs(b)){var t=a;a=b;b=t}
  var imp=w.lo==null?'<span class="muted">Not yet modelled</span>':'<b class="mono">'+sgn(a,1)+(Math.abs(b-a)>=0.05?' to '+sgn(b,1):'')+' pp</b> <span class="muted">GDP growth, first year, across the five most exposed</span>';
  var al=ALERTS[w.a];
  return '<article class="ew '+c+'"><div class="ewh"><span class="pill '+c+'">'+(w.cls==="opp"?"Opportunity":st[0])+'</span><span class="small muted">'+esc(w.cat)+' · '+esc(w.status)+'</span></div>'+
   '<h3>'+esc(w.title)+'</h3>'+
   '<dl class="ewk"><dt>Horizon</dt><dd>'+esc(w.horizon)+'</dd>'+(w.stage!=null?'<dt>Signal strength</dt><dd>'+(w.stage?LIKE[w.stage]:"None")+' <span class="muted small">(rule-based assessment, not a statistical probability)</span></dd>':'')+'<dt>Confidence</dt><dd><span class="cf c'+w.conf+' big">'+CONFN[w.conf]+'</span></dd></dl>'+
   '<div><div class="lab">Leading signals <span class="muted">· observed</span></div><ul class="lsig">'+w.sig.map(function(s){return '<li class="'+(s[3]?"on":"off")+'"><i></i><span>'+esc(s[0])+': <b>'+esc(s[1])+'</b> <span class="muted small">(threshold '+esc(s[2])+'; '+esc(s[4])+')</span></span></li>'}).join("")+'</ul></div>'+
   '<div><div class="lab">'+(w.cls==="opp"?"Who gains":"Countries exposed")+' <span class="muted">· '+w.list.length+'</span></div><div class="small">'+top+'</div></div>'+
   '<div><div class="lab">Potential transmission</div><div class="trace">'+w.trans.map(function(t,j){return (j?'<span class="a">→</span>':'')+'<span class="s">'+esc(t)+'</span>'}).join("")+'</div></div>'+
   '<div><div class="lab">Potential impact <span class="muted">· modelled</span></div><div class="small">'+imp+'</div></div>'+
   '<div class="src">Sources: '+al.src.map(function(s){return '<a href="'+s[1]+'" target="_blank" rel="noopener">'+esc(s[0])+'</a>'}).join("; ")+'</div>'+
   '<div class="ewf">'+(w.sim?'<button class="btn primary" data-ews="'+i+'" type="button">Run scenario for '+esc(w.list[0].n)+' →</button>'+(w.simNote?'<span class="small muted">'+esc(w.simNote)+'</span>':''):'<span class="pill off">'+esc(w.simT)+'</span>')+'</div></article>';
}
function renderEWS(){
  var risks=EWS.filter(function(w){return w.cls!=="opp"}),n={1:0,2:0,3:0,4:0};risks.forEach(function(w){if(w.stage)n[w.stage]++});
  var near=risks.filter(function(w){return /^0|^1/.test(w.horizon)}).length;
  var cats=[];EWS.forEach(function(w){if(cats.indexOf(w.cat)<0)cats.push(w.cat)});
  var cnt={emerging:0,confirmed:0,opp:0};EWS.forEach(function(w){cnt[w.cls]++});
  var list=EWS.map(function(w,i){return [w,i]}).filter(function(x){return ewsTab==="all"||x[0].cls===ewsTab}).sort(function(a,b){return (b[0].stage||0)-(a[0].stage||0)});
  $("#ews").innerHTML='<div class="ewtop"><div class="ewsum"><div class="eyebrow" style="color:var(--accent)">Africa early warning</div><div class="ewbig"><b>'+risks.length+'</b> shock risks tracked</div><div class="small">'+cnt.emerging+' emerging · '+cnt.confirmed+' confirmed</div>'+
   '<div class="ewcounts"><span class="pill conf">'+n[4]+' confirmed</span><span class="pill crit">'+n[3]+' imminent</span><span class="pill hi">'+n[2]+' warning</span><span class="pill watch">'+n[1]+' watch</span><span class="pill info">'+cnt.opp+' opportunities</span></div>'+
   '<div class="small muted">'+near+' of '+risks.length+' could hit within the next 90 days · signals to '+VERSION.signals+'</div><div class="ewcats">'+cats.map(function(c){return '<span>'+esc(c)+'</span>'}).join("")+'</div></div>'+
   '<div class="ewexp"><h3 style="font-size:15px">Which shocks are forming before they become crises?</h3><p class="small">The Observatory scans commodity, climate, fiscal, trade and financial signals, flags movements that cross published thresholds, and estimates where an emerging shock would hit and how hard. It then lets you simulate the response before the shock fully arrives.</p>'+
   '<ul class="stages">'+[1,2,3,4].map(function(k){return '<li><span class="pill '+STAGE[k][1]+'">'+STAGE[k][0]+'</span><span class="small">'+STAGE[k][2]+'</span></li>'}).join("")+'</ul>'+
   '<p class="note"><b>Observed ≠ predicted.</b> Early warnings identify emerging risks; scenario models estimate their potential economic consequences if the shock occurs. Signals are observed and dated. Stages and signal strength are the Observatory\'s rule-based assessment, not statistical probabilities; numeric probabilities will be published once the rules are back-tested against past African shocks. Impacts are model estimates.</p></div></div>'+
   '<div class="seg ewseg" role="tablist" aria-label="Filter warnings">'+[["all","All",EWS.length],["emerging","Emerging risks",cnt.emerging],["confirmed","Confirmed shocks",cnt.confirmed],["opp","Opportunities",cnt.opp]].map(function(t){return '<button type="button" role="tab" aria-selected="'+(ewsTab===t[0])+'" data-et="'+t[0]+'">'+t[1]+' <span class="muted">'+t[2]+'</span></button>'}).join("")+'</div>'+
   '<div class="alerts">'+list.map(function(x){return ewsCard(x[0],x[1])}).join("")+'</div>';
}
renderEWS();
$("#ews").addEventListener("click",function(e){
  var t=e.target.closest("[data-et]");if(t){ewsTab=t.getAttribute("data-et");renderEWS();return}
  var c=e.target.closest("[data-ec]");if(c){e.preventDefault();monSel=c.getAttribute("data-ec");location.hash="overview-map";return}
  var b=e.target.closest("[data-ews]");if(!b)return;var w=EWS[+b.getAttribute("data-ews")];var s=Object.assign({},w.sim,{c:w.list[0].c});S=Object.assign(S,s);if(s.type==="commodity"&&!commodities(BY[S.c]).some(function(q){return q.k===S.com}))S.com=commodities(BY[S.c])[0].k;if(s.type==="harvest"&&HOT.indexOf(S.c)<0)S.size=10;save();syncBuilder();location.hash="transmission"});

$("#ewRules").innerHTML='<thead><tr><th>Risk</th><th>Leading signal</th><th>Threshold</th><th>Now</th><th>Stage</th></tr></thead><tbody>'+EWS.filter(function(w){return w.cls!=="opp"}).map(function(w){return w.sig.map(function(g,j){return '<tr><td>'+(j?"":"<b>"+esc(w.title)+"</b>")+'</td><td>'+esc(g[0])+'</td><td>'+esc(g[2])+'</td><td>'+(g[3]?"● ":"○ ")+esc(g[1])+'</td><td>'+(j?"":'<span class="pill '+STAGE[w.stage][1]+'">'+STAGE[w.stage][0]+'</span>')+'</td></tr>'}).join("")}).join("")+'</tbody>';
/* ================= EXPOSURE 2.0 ================= */
function clamp01(v){return Math.max(0,Math.min(100,v))}
function lin(v,a,b){return v==null?null:clamp01((v-a)/(b-a)*100)}
function directExp(r){ // shock-specific direct exposure: {v,unit,label,src,gain,group}
  if(S.type==="commodity"){var k=S.com,fl=(r.flag||[]).filter(function(f){return f.k===k})[0];var cm=commodities(BY[S.c]).filter(function(q){return q.k===k})[0];var nm=cm?cm.n:"Commodity";
    if(fl)return {v:fl.e,sh:fl.sh,y:fl.y,label:nm+" exports",unit:"% of GDP",src:"UN Comtrade "+fl.y+" ÷ IMF GDP"};
    if(FLAGTYPE[k]&&r.flag&&r.flag.length)return {v:0,label:nm+" exports",unit:"% of GDP",src:"Not among main exports (UN Comtrade)"};
    if(FLAGTYPE[k])return null;
    var M=expMetric(),g=M.get(r);return g==null?null:{v:g,label:GROUPS[M.group].n+" exports",unit:"% of GDP",src:"World Bank WDI product group (no product-level data)",group:true}}
  if(S.type==="oil"){if(r.net==null)return null;return r.net>0?{v:0,gain:true,label:"Net fuel exports",unit:"% of GDP",raw:r.net,src:"World Bank WDI"}:{v:-r.net,label:"Net fuel imports",unit:"% of GDP",src:"World Bank WDI "+(r.fy||"")}}
  if(S.type==="harvest")return r.agr==null?null:{v:r.agr,label:"Agriculture",unit:"% of GDP",src:"World Bank WDI"};
  var x=intRev(r);return x==null?null:{v:x,label:"Interest",unit:"% of revenue",src:"IMF Fiscal Monitor, Apr 2026"};
}
var DANCH={commodity:15,oil:15,harvest:40,rates:40};
function expIndex(r){
  var d=directExp(r);if(!d)return null;
  var agriShock=S.type==="harvest"||(S.type==="commodity"&&(FLAGTYPE[S.com]||(commodities(BY[S.c]).filter(function(q){return q.k===S.com})[0]||{}).t)==="agri");
  var ir=intRev(r);
  var C=[
   {k:"Direct exposure",w:40,s:lin(d.v,0,DANCH[S.type]),raw:d.gain?"Gains ("+sgn(d.raw,1)+"% of GDP)":fmt(d.v,1)+" "+d.unit,anch:"0 → 0; "+DANCH[S.type]+" "+d.unit+" → 100",src:d.src},
   {k:"Employment exposure",w:15,s:agriShock?lin(r.aemp,0,80):null,raw:r.aemp==null?"n/a":fmt(r.aemp,0)+"% of jobs in farming",anch:"0% → 0; 80% → 100",src:"World Bank WDI",na:agriShock?"":"Not a farm-based shock"},
   {k:"Fiscal exposure",w:15,s:(function(){var a=S.type==="rates"?lin(r.debt26,0,100):lin(ir,0,40),b=r.fb26==null?null:lin(-r.fb26,0,8);var v=[a,b].filter(function(x){return x!=null});return v.length?v.reduce(function(p,q){return p+q},0)/v.length:null})(),raw:(S.type==="rates"?"debt "+(r.debt26==null?"n/a":fmt(r.debt26,0)+"% of GDP"):"interest "+(ir==null?"n/a":fmt(ir,0)+"% of revenue"))+"; balance "+(r.fb26==null?"n/a":sgn(r.fb26,1)+"% of GDP"),anch:(S.type==="rates"?"debt 0 → 0, 100% → 100":"interest/revenue 0 → 0, 40% → 100")+"; deficit 0 → 0, 8% → 100 (average)",src:"IMF WEO and Fiscal Monitor"},
   {k:"External vulnerability",w:15,s:r.ca26==null?null:lin(-r.ca26,0,10),raw:r.ca26==null?"n/a":"current account "+sgn(r.ca26,1)+"% of GDP",anch:"deficit 0 → 0; 10% → 100",src:"IMF WEO 2026"},
   {k:"Weak buffers",w:15,s:r.res==null?null:clamp01((8-r.res)/8*100),raw:r.res==null?(r.peg?"n/a: reserves pooled at the regional central bank":"n/a"):fmt(r.res,1)+" months of import cover",anch:"8+ months → 0; 0 months → 100",src:"World Bank WDI"}];
  if(d.gain)return {gain:true,C:C,d:d};
  var tw=0,ts=0;C.forEach(function(c){if(c.s!=null){tw+=c.w;ts+=c.w*c.s}});
  var sc=Math.round(ts/tw),capped=false;if(C[0].s<5&&sc>20){sc=20;capped=true}return {score:sc,band:sc>=70?["High","crit"]:sc>=50?["Elevated","hi"]:sc>=30?["Moderate","watch"]:["Low","ok"],C:C,d:d,cov:tw,capped:capped};
}
var XL="index";
var LAYERS={
 index:{n:function(){return "Combined exposure to this shock (index 0–100)"},get:function(r){var x=expIndex(r);return x&&!x.gain?x.score:null},bins:[30,50,70],cols:["#F2E6C2","#E8C547","#E07B39","#B3392C"],labs:["Low (<30)","Moderate 30–50","Elevated 50–70","High ≥70"],u:"",src:"Observatory index; components below"},
 shock:{n:function(){var M=expMetric();return "Direct exposure: "+M.name},direct:true},
 ew:{n:function(){return "Exposure to current early warnings"},get:function(r){var l=level(r.c);return l},cat:true},
 expo:{n:function(){return "Commodity export dependence, % of GDP"},get:function(r){var v=[r.mm,r.fd,r.ag].filter(function(x){return x!=null});if(!v.length)return null;return v.reduce(function(a,b){return a+b},0)+(r.net>0?r.net:0)},bins:[5,10,20,30],u:"% of GDP",src:"World Bank WDI (metals, food, agricultural raw materials, net fuel)"},
 fuel:{n:function(){return "Net fuel imports, % of GDP"},get:function(r){return r.net==null?null:Math.max(0,-r.net)},bins:[2,5,10,15],u:"% of GDP",src:"World Bank WDI"},
 food:{n:function(){return "Food imports, % of GDP"},get:function(r){return r.fi},bins:[2,5,10,15],u:"% of GDP",src:"World Bank WDI"},
 climate:{n:function(){return "Agriculture, % of GDP (climate-sensitive output)"},get:function(r){return r.agr},bins:[5,10,20,30],u:"% of GDP",src:"World Bank WDI"},
 fx:{n:function(){return "Reserves, months of imports (fewer = more vulnerable)"},get:function(r){return r.res},bins:[1.5,3,5,8],rev:true,u:"months",src:"World Bank WDI"},
 debt:{n:function(){return "Interest, % of government revenue"},get:intRev,bins:[10,15,20,30],u:"% of revenue",src:"IMF Fiscal Monitor, Apr 2026"},
 fiscal:{n:function(){return "Fiscal deficit 2026, % of GDP"},get:function(r){return r.fb26==null?null:-r.fb26},bins:[1,3,5,8],u:"% of GDP (deficit)",src:"IMF WEO, Apr 2026"}
};
var LNAMES=[["index","Combined exposure"],["shock","Direct exposure"],["ew","Early-warning exposure"],["expo","Export exposure"],["fuel","Fuel import exposure"],["food","Food vulnerability"],["climate","Climate exposure"],["fx","FX vulnerability"],["debt","Debt vulnerability"],["fiscal","Fiscal vulnerability"]];
var PRESETS=[["","Current simulation"],["oil","Oil price +20% (Brent $105)",{type:"oil",size:105,months:12}],["cocoa","Cocoa export value −30%",{type:"commodity",com:"cocoa",size:-30,months:12}],["copper","Copper export value −20%",{type:"commodity",com:"copper",size:-20,months:12}],["gold","Gold export value −20%",{type:"commodity",com:"gold",size:-20,months:12}],["drought","Drought: staple harvest −20%",{type:"harvest",size:20,months:12}],["rates","Global interest rates +3 pp",{type:"rates",size:3,months:24}]];
var EW2L={energy:"fuel",cocoa:"index",flood:"climate",fiscal:"debt",food:"food",redsea:"ew",fx:"fx",copper:"index",oilx:"expo"};
function applyShock(sim){S=Object.assign(S,{mult:1,fxMult:1},sim);
  if(S.type==="commodity"){var has=function(c){return commodities(BY[c]).some(function(q){return q.k===S.com})};if(!has(S.c)){var best=DATA.filter(function(r){return (r.flag||[]).some(function(f){return f.k===S.com})}).sort(function(a,b){return b.flag.filter(function(f){return f.k===S.com})[0].e-a.flag.filter(function(f){return f.k===S.com})[0].e})[0];if(best)S.c=best.c}}
  save();syncBuilder();refreshBar();renderProfile();renderExposure()}
function renderEarlyExp(){
  var ws=EWS.slice().sort(function(a,b){return (b.stage==null?-1:b.stage)-(a.stage==null?-1:a.stage)});
  $("#eeTable").innerHTML='<thead><tr><th>Emerging shock</th><th>Stage</th><th>Highest exposure</th><th>Exposed</th><th>Horizon</th><th><span class="sr">Action</span></th></tr></thead><tbody>'+ws.map(function(w){var i=EWS.indexOf(w),st=w.stage==null?["Opportunity","info"]:STAGE[w.stage];return '<tr><td><b>'+esc(w.title)+'</b><br><span class="small muted">'+esc(w.cat)+'</span></td><td><span class="pill '+st[1]+'">'+st[0]+'</span></td><td class="small">'+w.list.slice(0,3).map(function(r){return esc(r.n)}).join(", ")+'</td><td class="mono">'+w.list.length+'</td><td class="small">'+esc(w.horizon)+'</td><td><button class="btn" type="button" data-ee="'+i+'">Map it →</button></td></tr>'}).join("")+'</tbody>';
}
function renderProfile(){
  var r=BY[S.c],f=runRange(S,"none"),o=f.raw||{},X=expIndex(r),d=X?X.d:null,ir=intRev(r);
  $("#profT").textContent=r.n+": exposure to "+shockTitle(S).split(" · ")[0].replace(/^(Cocoa|Copper|Gold|Staple|Borrowing|Coffee|Cotton)/,function(m){return m.toLowerCase()});
  $("#profLvl").innerHTML=X==null?'<span class="pill off">No data</span>':X.gain?'<span class="pill info">Gains from this shock</span>':'<span class="pill '+X.band[1]+'">'+X.band[0]+' exposure</span>';
  // index card
  var idx='';
  if(X){idx='<div class="xidx"><div class="xs"><div class="eyebrow">Exposure index</div>'+(X.gain?'<div class="xn">—</div><div class="small">Net exporter: this shock raises income. See Impact.</div>':'<div class="xn">'+X.score+'<span>/100</span></div><span class="pill '+X.band[1]+'">'+X.band[0]+'</span><div class="small muted">'+(X.capped?"Capped at 20: little direct exposure. ":"")+'Covers '+X.cov+'% of the index weight; missing parts are left out, not guessed.</div>')+'</div><div class="xbars">'+X.C.map(function(c){return '<div class="xb"><span class="xk">'+c.k+' <span class="muted">· '+c.w+'%</span></span><span class="xt"><i style="width:'+(c.s==null?0:c.s.toFixed(0))+'%"></i></span><span class="xv mono">'+(c.s==null?"—":Math.round(c.s))+'</span><span class="xr small muted">'+esc(c.s==null&&c.na?c.na:c.raw)+'</span></div>'}).join("")+
   '<details class="xhow"><summary>How is this calculated?</summary><p class="small">Each component is scaled from 0 to 100 between two published anchors, then weighted: direct exposure 40%, the other four 15% each. Components without data are dropped and the weights re-scaled. If direct exposure scores below 5, the index is capped at 20: weak buffers without exposure to the shock are not exposure. The index ranks vulnerability; it is not a forecast of damage (see Potential impact).</p><div class="tw" style="border:0"><table style="min-width:0"><thead><tr><th>Component</th><th>Value</th><th>Scale</th><th>Source</th></tr></thead><tbody>'+X.C.map(function(c){return '<tr><td>'+c.k+'</td><td class="small">'+esc(c.raw)+'</td><td class="small">'+esc(c.anch)+'</td><td class="small">'+esc(c.src)+'</td></tr>'}).join("")+'</tbody></table></div></details></div></div>'}
  // exposure column (structural only)
  var E='';
  if(d)E+=prow(d.label,d.gain?sgn(d.raw,1)+"% GDP":fmt(d.v,1)+" "+d.unit,d.src);
  if(S.type==="commodity"&&d&&d.sh!=null)E+=prow("Share of merchandise exports",fmt(d.sh,0)+"%",d.sh>=40?"High concentration":d.sh>=20?"Medium concentration":"Low concentration");
  if(S.type==="commodity"&&r.flag&&r.flag.length){var tot=r.flag.reduce(function(a,q){return a+q.sh},0);E+=prow("Top listed exports",fmt(Math.min(100,tot),0)+"% of exports",r.flag.slice(0,3).map(function(q){return q.n}).join(", "))}
  if(S.type==="oil")E+=prow("Fuel share of imports",r.fm==null?"n/a":fmt(r.fm,1)+"%",r.fy?"World Bank, "+r.fy:"");
  if(S.type==="harvest")E+=prow("Food imports",r.fi==null?"n/a":fmt(r.fi,1)+"% GDP","Existing import dependence")+prow("Greater Horn forecast",GHA_ALL.indexOf(r.c)<0?"Outside the area":HOT.indexOf(r.c)>=0?"90% hotspot":"Wetter than normal","ICPAC, Oct–Dec 2026");
  if(S.type==="rates")E+=prow("Government debt",r.debt26==null?"n/a":fmt(r.debt26,0)+"% GDP","IMF, 2026")+prow("Interest bill",r.int==null?"n/a":fmt(r.int,1)+"% GDP","IMF Fiscal Monitor");
  E+=prow("Farm employment",r.aemp==null?"n/a":fmt(r.aemp,0)+"% of jobs",r.lf!=null&&r.aemp!=null?fmt(r.lf*r.aemp/100,1)+" million people":"");
  // transmission channels (names only)
  var CH={commodity:["Export earnings","Farm or mine incomes","Government revenue","FX and reserves"],oil:["Fuel import bill","Exchange rate","Pump and transport prices","Food distribution costs"],harvest:["Farm output","Food prices","Food imports and FX","Household real income"],rates:["Interest bill","Fiscal space","Private credit","External interest payments"]}[S.type];
  var T=CH.map(function(c){return '<li>'+esc(c)+(c==="Exchange rate"||c==="FX and reserves"?(r.peg?' <span class="small muted">(peg: no exchange-rate adjustment)</span>':''):'')+'</li>'}).join("");
  // potential impact
  var P=f.ok?prow("GDP growth",sgn(f.dGDP,2)+" pp",rgTxt(f,"dGDP",2))+prow("Inflation",sgn(f.inf,2)+" pp",rgTxt(f,"inf",2))+prow("Fiscal balance",sgn(f.dFB,2)+"% GDP",rgTxt(f,"dFB",2))+prow("Employment",f.jobs==null?"n/a":sgn(f.jobs,0)+"k",rgTxt(f,"jobs",0,"k"))+prow("Household real income",sgn(f.rhi,2)+" pp","Rough welfare proxy")+(o.exportsUsd!=null?prow(S.type==="oil"&&o.importer?"Fuel import bill":"Export earnings",(o.exportsUsd<0?"−$":"+$")+fmt(Math.abs(o.exportsUsd),2)+" bn",""):""):'<p class="muted small">'+esc(f.msg||"No estimate")+'</p>';
  // buffers
  var B=prow("Reserves",r.res==null?(r.peg?"Pooled":"n/a"):fmt(r.res,1)+" months",r.res==null?(r.peg?"Held at the regional central bank (e.g. BCEAO, BEAC)":""):r.res>=5?"Comfortable cover":r.res>=3?"Adequate but thin":"Weak buffer")+prow("Currency regime",r.peg?"Peg":"Floating or managed",r.peg?"Protects prices; shock falls on reserves and output":"Currency absorbs part of the shock")+prow("Fiscal balance 2026",r.fb26==null?"n/a":sgn(r.fb26,1)+"% GDP",r.fb26!=null&&r.fb26<-5?"Little room for support":"")+prow("Debt 2026",r.debt26==null?"n/a":fmt(r.debt26,0)+"% GDP",r.debt26!=null&&r.debt26>70?"High":"")+prow("Interest / revenue",ir==null?"n/a":fmt(ir,0)+"%","")+prow("Human development",r.hdi==null?"n/a":fmt(r.hdi,3),r.hdi==null?"":"UNDP HDI 2023: "+(r.hdi<0.55?"low, households have little cushion":r.hdi<0.7?"medium":"high"));
  $("#profile").innerHTML=idx+'<div class="xflow"><div class="pcol"><h4><span class="xstep">1</span>Exposure <span class="muted">· structural, observed</span></h4>'+E+'</div><div class="xarr" aria-hidden="true">→</div><div class="pcol"><h4><span class="xstep">2</span>Transmission</h4><ul class="xch">'+T+'</ul><a class="small" href="#transmission">Open the transmission map →</a></div><div class="xarr" aria-hidden="true">→</div><div class="pcol"><h4><span class="xstep">3</span>Potential impact <span class="muted">· modelled, first year</span></h4>'+P+'</div></div><div class="pcol xbuf"><h4>Buffers</h4><div class="bufgrid">'+B+'</div></div>';
  // why this country
  var W=[];
  if(X&&!X.gain){
    if(d)W.push([X.C[0].s,S.type==="commodity"?"Export concentration":S.type==="oil"?"Fuel import dependence":S.type==="harvest"?"Dependence on farming":"Debt-service burden",d.label+" = "+fmt(d.v,1)+" "+d.unit+(d.sh!=null?" ("+fmt(d.sh,0)+"% of merchandise exports)":"")+"."]);
    if(X.C[1].s!=null)W.push([X.C[1].s,"Employment concentration","Agriculture employs "+fmt(r.aemp,0)+"% of workers, so the shock reaches many households."]);
    if(S.type==="commodity"||S.type==="oil")W.push([S.type==="oil"&&o.importer?40:(o.com&&o.com.t==="agri"?30:60),"Fiscal transmission",S.type==="oil"?"Budget carries the cost if pump prices are held; otherwise households pay.":(o.com&&o.com.t==="agri"?"Crop levies and taxes move with export value (revenue "+(f.ok?sgn(f.dFB,2)+"% of GDP":"n/a")+").":"Royalties and taxes move with export value (revenue "+(f.ok?sgn(f.dFB,2)+"% of GDP":"n/a")+").")]);
    W.push([r.peg?55:35,r.peg?"Limited adjustment through the exchange rate":"Currency adjustment",r.peg?"The currency is pegged, so the shock falls on incomes, reserves and output rather than the exchange rate.":"A floating or managed currency absorbs part of the shock but passes it into prices."]);
    if(X.C[2].s!=null)W.push([X.C[2].s,"Existing fiscal constraints","Debt "+(r.debt26==null?"n/a":fmt(r.debt26,0)+"% of GDP")+"; interest "+(ir==null?"n/a":fmt(ir,0)+"% of revenue")+"; 2026 balance "+(r.fb26==null?"n/a":sgn(r.fb26,1)+"% of GDP")+"."]);
    if(X.C[4].s!=null)W.push([X.C[4].s,r.res<3?"Thin reserve buffer":"Reserve buffer",fmt(r.res,1)+" months of import cover."]);
    if(X.C[3].s!=null&&X.C[3].s>=30)W.push([X.C[3].s,"External financing need","Current-account deficit of "+fmt(-r.ca26,1)+"% of GDP."]);
    W.sort(function(a,b){return b[0]-a[0]});
  }
  $("#whyT").textContent=X&&!X.gain?"Why is "+r.n+"'s exposure "+X.band[0].toLowerCase()+"?":"Why is "+r.n+" exposed?";
  $("#why").innerHTML=W.length?'<ol class="why">'+W.slice(0,5).map(function(w){return '<li><b>'+esc(w[1])+'</b><span>'+esc(w[2])+'</span></li>'}).join("")+'</ol><p class="note">Ordered by each factor\'s score in the index.</p>':'<p class="muted small">'+(X&&X.gain?r.n+" gains from this shock: it is a net exporter.":"Not enough data to explain exposure.")+'</p>';
  // propagation
  var others=DATA.filter(function(q){return q.c!==r.c}).map(function(q){var e=directExp(q);return {r:q,v:e&&!e.gain&&!e.group?e.v:null}}).filter(function(x){return x.v!=null&&x.v>0}).sort(function(a,b){return b.v-a.v}).slice(0,4);
  var chain=[[r.n,"origin · "+(d?fmt(d.v,1)+" "+d.unit:"")],["Next most exposed",others.length?others.map(function(x){return x.r.n+" ("+fmt(x.v,1)+")"}).join(", "):"No other economy with comparable data"],[esc(r.r)+" Africa","regional trade and remittance spillovers · not yet modelled"]].concat({commodity:[["Export earnings ↓",""],["Farm and mine incomes ↓",""],["Government revenue ↓",""],["Household consumption ↓",""]],oil:[["Oil import bill ↑",""],["FX pressure",r.peg?"absorbed by reserves (peg)":""],["Fuel and transport prices ↑",""],["Food prices ↑",""],["Inflation ↑",""]],harvest:[["Food supply ↓",""],["Food prices ↑",""],["Food imports ↑",""],["Household welfare ↓",""]],rates:[["Interest bill ↑",""],["Fiscal space ↓",""],["Development spending ↓",""],["Growth ↓",""]]}[S.type]);
  $("#prop").innerHTML='<ol class="prop">'+chain.map(function(c,i){return '<li class="'+(i<3?"geo":"")+'"><b>'+c[0]+'</b>'+(c[1]?'<span class="small muted">'+c[1]+'</span>':'')+'</li>'}).join("")+'</ol>';
  // size comparison
  var ks=[0.5,1,1.5],sims=ks.map(function(k){var s=Object.assign({},S);if(S.type==="oil")s.size=Math.round(87.16+(S.size-87.16)*k);else s.size=S.size*k;return {s:s,f:run(s,"none")}});
  var lbl=function(s){return S.type==="oil"?"$"+s.size:S.type==="rates"?"+"+fmt(s.size,1)+" pp":S.type==="harvest"?"−"+fmt(s.size,0)+"%":sgn(s.size,0)+"%"};
  $("#sizes").innerHTML='<div class="tw" style="border:0"><table style="min-width:0"><thead><tr><th><span class="sr">Indicator</span></th>'+sims.map(function(x,i){return '<th>'+(i===1?"<b>"+lbl(x.s)+"</b> (current)":lbl(x.s))+'</th>'}).join("")+'</tr></thead><tbody>'+[["GDP growth, pp","dGDP",2],["Inflation, pp","inf",2],["Fiscal balance, % GDP","dFB",2],["Jobs, thousands","jobs",0]].map(function(m){return '<tr><td>'+m[0]+'</td>'+sims.map(function(x){var v=x.f.ok?x.f[m[1]]:null;return '<td class="mono">'+(v==null?"n/a":sgn(v,m[2]))+'</td>'}).join("")+'</tr>'}).join("")+'</tbody></table></div><p class="note" style="margin-top:6px">Half, current and one-and-a-half times the shock'+(S.type==="oil"?" (price change from $87)":"")+'. Level 1 effects scale roughly in proportion.</p>';
}
function renderExposure(){
  $("#expSub").textContent="Selected shock: "+shockTitle(S).split(" · ")[0]+" ("+durTxt(S)+")";
  renderEarlyExp();
  $("#xLayer").innerHTML=LNAMES.map(function(l){return '<option value="'+l[0]+'"'+(l[0]===XL?" selected":"")+'>'+l[1]+'</option>'}).join("");
  var L=LAYERS[XL],M=expMetric(),get,bins,cols,labs,u="",tipx;
  if(L.direct){get=M.get;u=S.type==="rates"?"% of revenue":"% of GDP";
    if(M.signed){bins=[-10,-5,-2,-0.5,0.5,2,10];cols=NEG.concat([MID]).concat(POS.slice(1));labs=["below −10","−10 to −5","−5 to −2","−2 to −0.5","balanced","0.5 to 2","2 to 10","above 10"]}
    else if(S.type==="rates"){bins=[10,15,20,30];cols=SEQ;labs=["below 10%","10–15%","15–20%","20–30%","above 30%"]}
    else if(S.type==="harvest"){bins=[5,10,20,30];cols=SEQ;labs=["below 5%","5–10%","10–20%","20–30%","above 30%"]}
    else{bins=[0.5,2,5,10];cols=SEQ;labs=["below 0.5%","0.5–2%","2–5%","5–10%","above 10%"]}}
  else if(L.cat){get=L.get;bins=[1,2,3];cols=[SEVC[0],SEVC[1],SEVC[2],SEVC[3]];labs=[SEVN[0],SEVN[1],SEVN[2],SEVN[3]]}
  else{get=L.get;bins=L.bins;u=L.u;cols=L.cols||(L.rev?SEQ.slice().reverse():SEQ);labs=L.labs||(function(){var b=L.bins;return ["below "+b[0]].concat(b.slice(1).map(function(x,i){return b[i]+"–"+x})).concat(["above "+b[b.length-1]])})()}
  $("#expMapT").textContent=L.n();
  drawMap($("#expMap"),function(r){var v=get(r);if(v==null)return (L.direct&&S.type==="oil"&&r.st)?"hatch":null;return bin(bins,cols,v)},function(r){var v=get(r),ci=contImpact(r),X=expIndex(r);return (v==null?"No data":L.cat?SEVN[v]:fmt(v,1)+(u?" "+u:""))+(X&&!X.gain&&XL!=="index"?"<br>Exposure index: "+X.score:"")+(X&&X.gain?"<br>Gains from this shock":"")+(ci!=null?"<br>GDP impact: "+sgn(ci,2)+" pp":"")},function(c){S.c=c;if(S.type==="commodity"&&!commodities(BY[c]).some(function(q){return q.k===S.com})){var cs=commodities(BY[c]);var gk=expMetric().group;var m=cs.filter(function(q){return q.k===gk||FLAGGROUP[q.k]===gk})[0]||cs[0];S.com=m?m.k:""}save();syncBuilder();refreshBar();renderProfile();renderExposure()},S.c);
  $("#expLeg").innerHTML=labs.map(function(t,i){return '<span><i style="background:'+cols[i]+'"></i>'+t+'</span>'}).join("")+'<span><i style="background:var(--nodata)"></i>no data</span>';
  $("#expNote").textContent="Source: "+(L.direct?(S.type==="commodity"?"UN Comtrade for product-level exports where available; the map shows the broader World Bank product group.":S.type==="rates"?"IMF Fiscal Monitor.":"World Bank WDI."):L.cat?"Early-warning rules (Methods).":L.src)+" Click a country to profile it."+(XL==="index"||L.direct?" Changes with the selected shock.":"");
  var rows=DATA.map(function(r){return {r:r,v:contImpact(r)}}).filter(function(x){return x.v!=null&&Math.abs(x.v)>0.0005}).sort(function(a,b){return a.v-b.v});
  var max=Math.max.apply(null,rows.map(function(x){return Math.abs(x.v)}).concat([0.01]));
  $("#expRankT").textContent="If this shock hit every country";
  $("#expRankS").textContent="GDP growth impact in pp, same size and duration everywhere. "+rows.length+" economies affected"+(S.type==="commodity"&&expMetric().flag?" (economies where UN Comtrade lists this product among the main exports; product data cover 25 countries).":".");
  $("#expRank").innerHTML=rows.map(function(x){return '<li class="'+(x.r.c===S.c?"sel":"")+'"><button data-c="'+x.r.c+'" type="button">'+esc(x.r.n)+'</button><span class="b'+(x.v>0?" p":"")+'" style="width:'+(Math.abs(x.v)/max*100).toFixed(1)+'%"></span><span class="v">'+sgn(x.v,2)+'</span></li>'}).join("")||'<li class="muted">No economies with data for this shock.</li>';
  var ps=$("#xShock");ps.innerHTML=PRESETS.map(function(p){return '<option value="'+p[0]+'">'+esc(p[1])+'</option>'}).join("");ps.value="";
}
$("#xLayer").addEventListener("change",function(){XL=this.value;renderExposure()});
$("#xShock").addEventListener("change",function(){var p=PRESETS.filter(function(x){return x[0]===this.value},this)[0];if(p&&p[2]){if(["index","shock"].indexOf(XL)<0)XL="index";applyShock(p[2])}});
$("#eeTable").addEventListener("click",function(e){var b=e.target.closest("[data-ee]");if(!b)return;var w=EWS[+b.getAttribute("data-ee")];XL=EW2L[w.id]||"index";if(w.sim){var sim=Object.assign({},w.sim,{c:w.list[0].c});if(sim.type==="harvest"&&HOT.indexOf(sim.c)<0)sim.size=10;S.c=sim.c;applyShock(sim)}else{renderExposure();$("#expNote").textContent="“"+w.title+"” is not yet in the rapid engine, so the map shows structural exposure only and the profile keeps the current simulation. Most exposed: "+w.list.slice(0,5).map(function(r){return r.n}).join(", ")+"."}$("#expMap").scrollIntoView({behavior:"smooth",block:"start"})});

/* ================= DECISION & LEARNING HUB (prototype) ================= */
var ROLES=[["public","Public"],["reviewer","Reviewer"],["tech","Technical reviewer"],["approver","Institutional approver"],["admin","Observatory administrator"]];
var RANK={public:0,reviewer:1,tech:2,approver:3,admin:4};
var CAN={comment:function(r){return RANK[r]>=1},validate:function(r){return r==="tech"||r==="admin"},approve:function(r){return r==="approver"||r==="admin"},decide:function(r){return r==="approver"||r==="admin"},generate:function(r){return r==="admin"},audit:function(r){return r==="admin"||r==="approver"}};
var PERMS=[["View published reports, alerts, public scenarios and data",1,1,1,1,1],["Comment, challenge assumptions, suggest sources, flag data, request revision",0,1,1,1,1],["Accept or reject corrections, mark assumptions, validate methodology, submit revisions",0,0,1,0,1],["Approve, reject or return reports; publish institutional response; update decisions",0,0,0,1,1],["Generate reports, manage institutions and reviewers, version models, audit",0,0,0,0,1]];
var WF=["Draft generated","Technical review","Institutional comments","Revision","Published"];
var DSTAT=[["notstarted","Not started","crit"],["pending","Pending","watch"],["progress","In progress","info"],["addressed","Addressed","ok"],["closed","Closed / no longer relevant","off"]];
var RCODE={energy:"ENE",cocoa:"COC",flood:"FLD",fiscal:"FIS",food:"FOD",fx:"FXP",copper:"CUW",oilx:"OXW"};
var HUBKEY="mo-hub-v1";
function today(){return new Date().toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"})}
function nowS(){return new Date().toLocaleString("en-GB",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}
function ewById(id){return EWS.filter(function(w){return w.id===id})[0]}
function repFor(w,seed){var r=w.list[0];var sim=Object.assign({mult:1,fxMult:1},w.sim,{c:r.c});if(sim.type==="harvest"&&HOT.indexOf(r.c)<0)sim.size=10;if(sim.type==="commodity"&&!commodities(r).some(function(q){return q.k===sim.com}))sim.com=commodities(r)[0].k;
  return Object.assign({id:"MOA-"+r.c+"-"+RCODE[w.id]+"-2026-001",ew:w.id,country:r.c,title:r.n+": "+w.title.charAt(0).toLowerCase()+w.title.slice(1),sim:sim,generated:"26 Sep 2026",horizon:w.horizon,conf:w.conf,status:0,versions:[{v:"0.1",date:"26 Sep 2026",by:"Observatory (rule-based engine, AI-assisted draft)",note:"Draft generated from the early warning and the rapid shock engine."}],comments:[],decisions:[],assump:{},demo:true},seed||{})}
function seedHub(){
  var H={role:"public",sel:null,reports:[],audit:[],learn:[]};
  var add=function(id,x){var w=ewById(id);if(w&&w.sim)H.reports.push(repFor(w,x))};
  add("cocoa",{status:2,versions:[{v:"0.1",date:"26 Sep 2026",by:"Observatory (rule-based engine, AI-assisted draft)",note:"Draft generated from the early warning and the rapid shock engine."},{v:"0.2",date:"26 Sep 2026",by:"Technical reviewer (demo)",note:"Revenue-share assumption for cocoa flagged for review; Comtrade year confirmed."}],
    comments:[{id:1,role:"Technical reviewer",inst:"National statistics office (demo role)",type:"Challenge assumption",text:"The 8% revenue share used for crop exports looks low for cocoa, where export levies are a large share of the export price.",why:"Budget documents show export levies and taxes on cocoa; a share closer to 15–20% would be more realistic.",status:"accepted",rationale:"Accepted for testing: raise the cocoa-specific revenue share and back-test on 2017 and 2024 price swings before changing the default.",date:"26 Sep 2026"},
      {id:2,role:"Reviewer",inst:"University research team (demo role)",type:"Suggest source",text:"Add monthly port arrivals as a leading indicator of export volumes.",why:"Arrivals data are published weekly by exporters' associations and lead customs data by 1–2 months.",status:"open",date:"26 Sep 2026"}],
    decisions:[{a:"Assess producer price support options and their fiscal cost",inst:"Ministry of agriculture",s:"pending",due:"15 Oct 2026"},{a:"Revise 2027 revenue projections for export levies",inst:"Ministry of finance",s:"progress",due:"20 Oct 2026"},{a:"Publish monthly farm-income and price indicators",inst:"National statistics office",s:"notstarted",due:"31 Oct 2026"},{a:"Review regional cocoa marketing arrangements with Ghana",inst:"Ministry of trade",s:"addressed",due:"30 Sep 2026"}],assump:{tauAgri:"challenged"}});
  add("flood",{status:1,comments:[{id:3,role:"Reviewer",inst:"Disaster management agency (demo role)",type:"Flag incorrect data",text:"The 15% harvest loss applies to the hotspot only; the rest of the country should use a lower figure.",why:"ICPAC's 90% probability covers central and southern areas; the north is drier.",status:"open",date:"26 Sep 2026"}],
    decisions:[{a:"Pre-position food and seed reserves in flood-prone districts",inst:"Disaster management agency",s:"pending",due:"10 Oct 2026"},{a:"Prepare contingency financing for flood response",inst:"Ministry of finance",s:"notstarted",due:"20 Oct 2026"},{a:"Issue weekly rainfall and river-level bulletins",inst:"Meteorological service",s:"addressed",due:"1 Oct 2026"}]});
  add("energy",{status:0,decisions:[{a:"Review the fuel price adjustment formula and subsidy exposure",inst:"Energy regulator",s:"notstarted",due:"15 Oct 2026"},{a:"Estimate the 2027 fuel import bill under $90–110 Brent",inst:"Central bank",s:"pending",due:"20 Oct 2026"}]});
  add("fiscal",{status:4,versions:[{v:"0.1",date:"20 Sep 2026",by:"Observatory (rule-based engine, AI-assisted draft)",note:"Draft generated."},{v:"0.2",date:"22 Sep 2026",by:"Technical reviewer (demo)",note:"Repricing speed assumption documented; debt data checked against IMF Fiscal Monitor."},{v:"1.0",date:"24 Sep 2026",by:"Institutional approver (demo)",note:"Approved and published."}],
    comments:[{id:4,role:"Technical reviewer",inst:"Central bank research unit (demo role)",type:"Challenge assumption",text:"25% annual repricing is too fast for a debt stock with long average maturity.",why:"Most external debt is concessional with long maturities; domestic bills reprice faster.",status:"rejected",rationale:"Rejected for this country: short-term domestic debt is a large share, so 25% is within the plausible range. Kept as a country-specific note.",date:"22 Sep 2026"}],
    decisions:[{a:"Update the medium-term debt strategy for higher rates",inst:"Ministry of finance",s:"progress",due:"31 Oct 2026"},{a:"Publish a debt-service outlook",inst:"Ministry of finance",s:"addressed",due:"25 Sep 2026"},{a:"Explore concessional refinancing options",inst:"Ministry of finance",s:"pending",due:"30 Nov 2026"}]});
  H.reports.forEach(function(r){r.comments.forEach(function(c){if(c.status!=="open")H.learn.push(learnRec(r,c,true))})});
  H.audit.push({t:"26 Sep 2026",role:"System",act:"Demo records created",ref:"—"});
  H.sel=H.reports[0].id;return H;
}
function learnRec(r,c,demo){return {rep:r.id,date:c.date||today(),assumption:c.text,by:c.role+" · "+c.inst,why:c.why,decision:c.status,rationale:c.rationale||"",change:c.status==="accepted"?"Candidate parameter or data change, versioned":"None (kept as country note)",stage:c.status==="accepted"?"Backtest pending":"Closed",demo:!!demo}}
var HUB;try{HUB=JSON.parse(localStorage.getItem(HUBKEY)||"null")}catch(e){HUB=null}
if(!HUB||!HUB.reports)HUB=seedHub();
function hubSave(){try{localStorage.setItem(HUBKEY,JSON.stringify(HUB))}catch(e){}}
function audit(act,ref){HUB.audit.unshift({t:nowS(),role:ROLES.filter(function(x){return x[0]===HUB.role})[0][1],act:act,ref:ref||"—"});hubSave()}
function curRep(){return HUB.reports.filter(function(r){return r.id===HUB.sel})[0]}
function visible(r){return HUB.role!=="public"||r.status===4}
function roleBar(el){$(el).innerHTML='<div class="rolebar"><span class="small"><b>Viewing as</b></span>'+ROLES.map(function(x){return '<button type="button" data-role="'+x[0]+'" aria-pressed="'+(HUB.role===x[0])+'">'+x[1]+'</button>'}).join("")+'<button type="button" class="btn" data-hubreset="1" style="margin-left:auto">Reset demo</button></div><p class="note" style="margin-top:6px">Prototype: role switching stands in for sign-in, and every change is stored in this browser only. Institutions are shown by type; no institution has reviewed or endorsed these reports.</p>'}
function pillD(s){var d=DSTAT.filter(function(x){return x[0]===s})[0];return '<span class="pill '+d[2]+'">'+d[1]+'</span>'}
function ASSUMP(sim){var r=BY[sim.c],P=PAR,t=sim.type,L=[];
  if(t==="commodity"){var cm=commodities(r).filter(function(q){return q.k===sim.com})[0]||{};var ag=cm.t==="agri";L.push([ag?"mAgri":cm.t==="oil"?"mOil":"mMin","Income multiplier",ag?P.mAgri:cm.t==="oil"?P.mOil:P.mMin]);L.push([ag?"tauAgri":cm.t==="oil"?"tauOil":"tauMin","Revenue share of export value",ag?P.tauAgri:cm.t==="oil"?P.tauOil:P.tauMin])}
  if(t==="oil"){L.push(["pumpShare","Landed-cost share of pump prices",P.pumpShare]);L.push(["second","Second-round price factor",P.second]);L.push(["mOilImp","Demand multiplier on the fuel import bill",P.mOilImp])}
  if(t==="harvest"){L.push(["foodShare","Food-crop share of agriculture",P.foodShare]);L.push(["foodPrice","Food price response",P.foodPrice]);L.push(["importRepl","Share of loss replaced by imports",P.importRepl])}
  if(t==="rates"){L.push(["rollover","Share of debt repriced each year",P.rollover]);L.push(["crowd","Crowding-out per pp",P.crowd])}
  if(!r.peg&&t!=="rates"){L.push(["kfx","Currency response to current account",P.kfx]);L.push(["pifx","Exchange-rate pass-through",P.pifx])}
  L.push(["jobEl","Employment elasticity",P.jobEl]);return L}
function renderReview(){
  roleBar("#rvRole");
  var R=HUB.reports,vis=R.filter(visible),hid=R.length-vis.length;
  if(!vis.some(function(r){return r.id===HUB.sel}))HUB.sel=vis.length?vis[0].id:null;
  var gen=CAN.generate(HUB.role)?EWS.filter(function(w){return w.sim&&w.stage>=2&&!R.some(function(r){return r.ew===w.id})}):[];
  $("#rvList").innerHTML=vis.map(function(r){return '<button type="button" class="rvitem'+(r.id===HUB.sel?" sel":"")+'" data-rep="'+r.id+'"><span class="mono small">'+r.id+'</span><b>'+esc(r.title)+'</b><span class="small muted">v'+r.versions[r.versions.length-1].v+' · '+WF[r.status]+'</span></button>'}).join("")+(hid?'<p class="note">'+hid+' report'+(hid>1?"s are":" is")+' in review and visible only to invited reviewers.</p>':'')+(gen.length?'<div style="margin-top:8px"><div class="lab">Generate from early warnings</div>'+gen.map(function(w){return '<button type="button" class="btn" data-gen="'+w.id+'" style="margin:0 6px 6px 0">'+esc(w.title)+'</button>'}).join("")+'</div>':'');
  var r=curRep();if(!r){$("#rvDet").innerHTML='<p class="muted">No published reports yet.</p>';return}
  var oldS=S;S=Object.assign({},S,r.sim);var f,chain;try{f=runRange(S,"none");chain=f.ok?chainFor(f).map(function(n){return esc(n[0])}).join(" → "):""}finally{S=oldS}
  var w=ewById(r.ew),v=r.versions[r.versions.length-1];
  var steps=WF.map(function(s,i){return '<li class="'+(i<r.status?"done":i===r.status?"now":"")+'">'+s+'</li>'}).join("");
  var nums=f.ok?[["GDP growth",sgn(f.dGDP,2)+" pp",rgTxt(f,"dGDP",2)],["Inflation",sgn(f.inf,2)+" pp",rgTxt(f,"inf",2)],["Fiscal balance",sgn(f.dFB,2)+"% GDP",rgTxt(f,"dFB",2)],["Jobs",f.jobs==null?"n/a":sgn(f.jobs,0)+"k",""]].map(function(x){return '<div class="kpi"><span class="k">'+x[0]+'</span><span class="v">'+x[1]+'</span><span class="small muted">'+x[2]+'</span></div>'}).join(""):'';
  var A=ASSUMP(r.sim).map(function(a){var st=r.assump[a[0]]||"unreviewed";return '<tr><td>'+esc(a[1])+'</td><td class="mono">'+fmt(a[2],2)+'</td><td><span class="pill '+({accepted:"ok",rejected:"crit",challenged:"watch",unreviewed:"off"})[st]+'">'+st+'</span></td><td>'+(CAN.validate(HUB.role)?'<button class="btn sm" data-as="'+a[0]+'" data-av="accepted">Accept</button> <button class="btn sm" data-as="'+a[0]+'" data-av="rejected">Reject</button>':'')+'</td></tr>'}).join("");
  var C=r.comments.map(function(c){return '<div class="cmt"><div class="small"><b>'+esc(c.role)+'</b> · '+esc(c.inst)+' · '+esc(c.date)+' <span class="pill '+(c.status==="open"?"watch":c.status==="accepted"?"ok":"crit")+'">'+c.status+'</span> <span class="pill off">'+esc(c.type)+'</span></div><p>'+esc(c.text)+'</p><p class="small"><b>Why:</b> '+esc(c.why||"—")+'</p>'+(c.rationale?'<p class="small muted"><b>Decision:</b> '+esc(c.rationale)+'</p>':'')+(c.status==="open"&&CAN.validate(HUB.role)?'<div class="cact"><input type="text" placeholder="Rationale (required)" data-rat="'+c.id+'"><button class="btn sm" data-cv="'+c.id+'" data-cs="accepted">Accept</button><button class="btn sm" data-cv="'+c.id+'" data-cs="rejected">Reject</button></div>':'')+'</div>'}).join("")||'<p class="muted small">No comments yet.</p>';
  var form=CAN.comment(HUB.role)&&r.status<4?'<div class="cform"><select id="cType"><option>Comment</option><option>Challenge assumption</option><option>Suggest source</option><option>Flag incorrect data</option><option>Request revision</option></select><input id="cInst" type="text" placeholder="Institution (type)"><textarea id="cText" rows="2" placeholder="What should change?"></textarea><textarea id="cWhy" rows="2" placeholder="Why? Evidence or source (required, so the system can learn from it)"></textarea><button class="btn primary" id="cAdd" type="button">Add comment</button></div>':(r.status===4?'<p class="note">Published: comments are closed. Start a new version to reopen review.</p>':'<p class="note">Switch to a reviewer role to comment.</p>');
  var acts='';
  if(CAN.validate(HUB.role)&&r.status<2)acts+='<button class="btn" data-wf="'+(r.status+1)+'" type="button">Send to '+WF[r.status+1].toLowerCase()+' →</button>';
  if(CAN.validate(HUB.role)&&r.status===3)acts+='<button class="btn" data-wf="rev" type="button">Submit revised version</button>';
  if(CAN.approve(HUB.role)&&(r.status===2||r.status===3))acts+='<button class="btn primary" data-wf="approve" type="button">Approve and publish</button><button class="btn" data-wf="return" type="button">Request revision</button><button class="btn" data-wf="reject" type="button">Reject</button>';
  if(CAN.approve(HUB.role)&&r.status===4)acts+='<button class="btn" data-wf="reopen" type="button">Start new version</button>';
  $("#rvDet").innerHTML='<div class="head" style="margin-bottom:6px"><div><div class="mono small muted">'+r.id+' · v'+v.v+'</div><h3 style="font-size:19px;margin-top:2px">'+esc(r.title)+'</h3></div><span class="pill '+(r.status===4?"ok":"watch")+'">'+WF[r.status]+'</span></div>'+
   '<div class="small muted">Generated '+r.generated+' · horizon '+esc(r.horizon)+' · confidence '+CONFN[r.conf]+' · warning stage '+(w&&w.stage!=null?STAGE[w.stage][0]:"—")+(r.demo?' · <b>demo record</b>':'')+'</div>'+
   '<ol class="wf">'+steps+'</ol>'+(acts?'<div class="wfacts">'+acts+'</div>':'')+
   '<div class="kpis" style="margin:12px 0">'+nums+'</div>'+
   '<div class="small"><b>Channels:</b> '+chain+' <a href="#transmission" data-open="'+r.id+'">Open in the transmission map →</a></div>'+
   '<h4 class="h4">Assumptions under review</h4><div class="tw" style="border:0"><table style="min-width:0"><thead><tr><th>Assumption</th><th>Value</th><th>Status</th><th><span class="sr">Action</span></th></tr></thead><tbody>'+A+'</tbody></table></div>'+
   '<h4 class="h4">Review comments</h4>'+C+form+
   '<h4 class="h4">Version history</h4><ul class="vers">'+r.versions.slice().reverse().map(function(x){return '<li><span class="mono">v'+x.v+'</span> <span class="small muted">'+x.date+' · '+esc(x.by)+'</span><br><span class="small">'+esc(x.note)+'</span></li>'}).join("")+'</ul>';
  $("#rvPerm").innerHTML='<thead><tr><th>Permission</th>'+ROLES.map(function(x){return '<th>'+x[1]+'</th>'}).join("")+'</tr></thead><tbody>'+PERMS.map(function(p){return '<tr><td class="small">'+p[0]+'</td>'+p.slice(1).map(function(b){return '<td style="text-align:center">'+(b?"●":"<span class=\"muted\">—</span>")+'</td>'}).join("")+'</tr>'}).join("")+'</tbody>';
}
function bump(r,major,by,note){var v=r.versions[r.versions.length-1].v.split(".").map(Number);var nv=major?(v[0]+1)+".0":v[0]+"."+(v[1]+1);r.versions.push({v:nv,date:today(),by:by,note:note});return nv}
document.addEventListener("click",function(e){
  var b;
  if((b=e.target.closest("[data-role]"))){HUB.role=b.getAttribute("data-role");hubSave();rerenderHub();return}
  if(e.target.closest("[data-hubreset]")){HUB=seedHub();hubSave();rerenderHub();return}
  if((b=e.target.closest("[data-rep]"))){HUB.sel=b.getAttribute("data-rep");hubSave();renderReview();return}
  if((b=e.target.closest("[data-open]"))){var r0=HUB.reports.filter(function(x){return x.id===b.getAttribute("data-open")})[0];S=Object.assign(S,r0.sim);save();syncBuilder();return}
  if((b=e.target.closest("[data-gen]"))){var w=ewById(b.getAttribute("data-gen"));var nr=repFor(w,{demo:false,generated:today(),versions:[{v:"0.1",date:today(),by:"Observatory (rule-based engine, AI-assisted draft)",note:"Draft generated from the early warning and the rapid shock engine."}]});HUB.reports.push(nr);HUB.sel=nr.id;audit("Generated report",nr.id);renderReview();return}
  var r=curRep();if(!r)return;
  if((b=e.target.closest("[data-as]"))){r.assump[b.getAttribute("data-as")]=b.getAttribute("data-av");audit("Assumption "+b.getAttribute("data-as")+" marked "+b.getAttribute("data-av"),r.id);renderReview();return}
  if((b=e.target.closest("[data-cv]"))){var id=+b.getAttribute("data-cv"),inp=document.querySelector('[data-rat="'+id+'"]');if(!inp.value.trim()){inp.focus();inp.setAttribute("aria-invalid","true");return}var c=r.comments.filter(function(x){return x.id===id})[0];c.status=b.getAttribute("data-cs");c.rationale=inp.value.trim();HUB.learn.unshift(learnRec(r,c,false));audit("Comment "+c.status,r.id);renderReview();return}
  if(e.target.id==="cAdd"){var t=$("#cText").value.trim(),wy=$("#cWhy").value.trim();if(!t||!wy){($("#cText").value.trim()?$("#cWhy"):$("#cText")).focus();return}var nid=Date.now();r.comments.push({id:nid,role:ROLES.filter(function(x){return x[0]===HUB.role})[0][1],inst:$("#cInst").value.trim()||"Not stated",type:$("#cType").value,text:t,why:wy,status:"open",date:today()});if($("#cType").value==="Request revision"&&r.status<3)r.status=3;audit("Added "+$("#cType").value.toLowerCase(),r.id);renderReview();return}
  if((b=e.target.closest("[data-wf]"))){var a=b.getAttribute("data-wf"),who=ROLES.filter(function(x){return x[0]===HUB.role})[0][1];
    if(a==="approve"){r.status=4;var nv=bump(r,true,who,"Approved and published.");audit("Approved and published v"+nv,r.id)}
    else if(a==="return"){r.status=3;audit("Requested revision",r.id)}
    else if(a==="reject"){r.status=0;audit("Rejected; returned to draft",r.id)}
    else if(a==="rev"){r.status=2;var nv2=bump(r,false,who,"Revised after review: "+r.comments.filter(function(c){return c.status==="accepted"}).length+" accepted corrections applied.");audit("Submitted revision v"+nv2,r.id)}
    else if(a==="reopen"){r.status=1;var nv3=bump(r,false,who,"New version opened for review.");audit("Opened v"+nv3,r.id)}
    else{r.status=+a;audit("Moved to "+WF[r.status],r.id)}
    renderReview();return}
});
function renderDecisions(){
  roleBar("#dcRole");
  var R=HUB.reports.filter(visible);
  $("#dcCards").innerHTML=R.map(function(r){var w=ewById(r.ew),cnt={};DSTAT.forEach(function(d){cnt[d[0]]=0});r.decisions.forEach(function(d){cnt[d.s]++});var last=HUB.audit.filter(function(a){return a.ref===r.id})[0];
    return '<article class="ew '+(w&&w.stage!=null?STAGE[w.stage][1]:"")+'"><div class="ewh"><span class="pill '+(w&&w.stage!=null?STAGE[w.stage][1]:"off")+'">'+(w&&w.stage!=null?STAGE[w.stage][0]:"—")+'</span><span class="mono small muted">'+r.id+'</span></div><h3>'+esc(r.title)+'</h3><div class="small muted">Horizon '+esc(r.horizon)+' · report '+WF[r.status].toLowerCase()+'</div><div class="small"><b>'+r.decisions.length+'</b> recommended actions</div><div class="ewcounts">'+DSTAT.filter(function(d){return cnt[d[0]]}).map(function(d){return '<span class="pill '+d[2]+'">'+cnt[d[0]]+' '+d[1].toLowerCase()+'</span>'}).join("")+'</div><div class="small muted">Last activity: '+(last?last.t+" ("+esc(last.act)+")":r.versions[r.versions.length-1].date)+'</div></article>'}).join("")||'<p class="muted">No published reports yet.</p>';
  var rows=[];R.forEach(function(r){r.decisions.forEach(function(d,i){rows.push([r,d,i])})});
  var ed=CAN.decide(HUB.role);
  $("#dcTable").innerHTML='<thead><tr><th>Decision</th><th>Institution</th><th>Report</th><th>Status</th><th>Deadline</th></tr></thead><tbody>'+rows.map(function(x){var r=x[0],d=x[1];return '<tr><td>'+esc(d.a)+'</td><td class="small">'+esc(d.inst)+'</td><td class="mono small">'+r.id+'</td><td>'+(ed?'<select data-dr="'+r.id+'" data-di="'+x[2]+'">'+DSTAT.map(function(s){return '<option value="'+s[0]+'"'+(s[0]===d.s?" selected":"")+'>'+s[1]+'</option>'}).join("")+'</select>':pillD(d.s))+'</td><td class="small">'+esc(d.due)+'</td></tr>'}).join("")+'</tbody>';
  $("#dcAdd").innerHTML=ed?'<div class="cform row"><select id="dRep">'+R.map(function(r){return '<option>'+r.id+'</option>'}).join("")+'</select><input id="dA" placeholder="Recommended action"><input id="dI" placeholder="Institution (type)"><input id="dD" placeholder="Deadline, e.g. 31 Oct 2026"><button class="btn primary" id="dGo" type="button">Add action</button></div>':'<p class="note">Institutional approvers and administrators can add actions and update their status.</p>';
}
document.addEventListener("change",function(e){var s=e.target.closest("[data-dr]");if(!s)return;var r=HUB.reports.filter(function(x){return x.id===s.getAttribute("data-dr")})[0],d=r.decisions[+s.getAttribute("data-di")];d.s=s.value;audit("Action status: "+d.a.slice(0,40)+"… → "+DSTAT.filter(function(x){return x[0]===d.s})[0][1],r.id);renderDecisions()});
document.addEventListener("click",function(e){if(e.target.id!=="dGo")return;var a=$("#dA").value.trim();if(!a){$("#dA").focus();return}var r=HUB.reports.filter(function(x){return x.id===$("#dRep").value})[0];r.decisions.push({a:a,inst:$("#dI").value.trim()||"Not stated",s:"notstarted",due:$("#dD").value.trim()||"—"});audit("Added action",r.id);renderDecisions()});
function renderMemory(){
  roleBar("#mmRole");
  var L=HUB.learn,wl=SIGNALS.warnLog,res=wl.filter(function(x){return x.outcome!=="pending"}),hit=res.filter(function(x){return x.outcome==="hit"}).length,fa=res.filter(function(x){return x.outcome==="false alarm"}).length,ms=res.filter(function(x){return x.outcome==="missed"}).length;
  var lt=res.filter(function(x){return x.leadWeeks!=null}).map(function(x){return x.leadWeeks});
  $("#mmKpi").innerHTML=[["Warnings logged",wl.length,""],["Resolved",res.length,res.length?"":"first checks from Jan 2027"],["Hit rate",res.length?Math.round(hit/res.length*100)+"%":"—",res.length<10?"needs 10+ resolved warnings":""],["False-alarm rate",res.length?Math.round(fa/res.length*100)+"%":"—",""],["Missed shocks",res.length?ms:"—",""],["Mean lead time",lt.length?Math.round(lt.reduce(function(a,b){return a+b},0)/lt.length)+" weeks":"—",""]].map(function(x){return '<div class="kpi"><span class="k">'+x[0]+'</span><span class="v">'+x[1]+'</span><span class="small muted">'+x[2]+'</span></div>'}).join("");
  $("#mmWarn").innerHTML='<thead><tr><th>Warning</th><th>Issued</th><th>What counts as a hit</th><th>Predicted at issue</th><th>Observed</th><th>Check</th><th>Outcome</th></tr></thead><tbody>'+wl.map(function(x){var w=ewById(x.id);return '<tr><td><b>'+esc(w?w.title:x.id)+'</b><br><span class="small muted">stage at issue: '+(w&&w.stage!=null?STAGE[w.stage][0]:"—")+'</span></td><td class="small">'+esc(x.issued)+'</td><td class="small">'+esc(x.criterion)+'</td><td class="small">'+(x.predicted?'<b>'+esc(x.predicted.name)+'</b>: GDP '+sgn(x.predicted.gdp_pp,2)+' pp, inflation '+sgn(x.predicted.inflation_pp,2)+' pp<br><span class="muted">'+esc(x.predicted.model)+', '+esc(x.predicted.recorded)+'</span>':'<span class="muted">Not modelled</span>')+'</td><td class="small">'+(x.actual?esc(x.actual.text||""):'<span class="muted">Awaiting data</span>')+'</td><td class="small">'+esc(x.check)+'</td><td><span class="pill '+({pending:"off",hit:"ok","false alarm":"crit",missed:"crit",partial:"watch"})[x.outcome]+'">'+esc(x.outcome)+'</span>'+(x.note?'<div class="small muted">'+esc(x.note)+'</div>':'')+'</td></tr>'}).join("")+'</tbody>';
  var stages=["Reviewer feedback","Structured evidence","Validation","Accepted / rejected","Versioned knowledge","Candidate model, data or rule change","Backtest passed","Deployed"];
  var nAcc=L.filter(function(x){return x.decision==="accepted"}).length,nRej=L.filter(function(x){return x.decision==="rejected"}).length,nOpen=HUB.reports.reduce(function(a,r){return a+r.comments.filter(function(c){return c.status==="open"}).length},0);
  var cnt=[nOpen+L.length,nOpen+L.length,L.length,nAcc+" / "+nRej,nAcc,nAcc,0,0];
  $("#mmPipe").innerHTML=stages.map(function(s,i){return '<li><span class="mono">'+cnt[i]+'</span><span class="small">'+s+'</span></li>'}).join("");
  $("#mmLearn").innerHTML='<thead><tr><th>Report</th><th>What the system assumed</th><th>Expert correction and evidence</th><th>Decision</th><th>Next step</th></tr></thead><tbody>'+(L.map(function(x){return '<tr><td class="mono small">'+x.rep+(x.demo?'<br><span class="pill off">demo</span>':'')+'</td><td class="small">'+esc(x.assumption)+'</td><td class="small"><b>'+esc(x.by)+'</b><br>'+esc(x.why)+'</td><td><span class="pill '+(x.decision==="accepted"?"ok":"crit")+'">'+x.decision+'</span><div class="small muted">'+esc(x.rationale)+'</div></td><td class="small">'+esc(x.stage)+'</td></tr>'}).join("")||'<tr><td colspan="5" class="muted">No validated corrections yet.</td></tr>')+'</tbody>';
  $("#mmChanges").innerHTML=SIGNALS.changes.map(function(c){return '<li><span class="mono small">'+esc(c.date)+'</span> <span class="small muted">'+esc(c.by)+'</span><br><span class="small">'+esc(c.text)+'</span></li>'}).join("");
  $("#mmAudit").innerHTML=CAN.audit(HUB.role)?'<table style="min-width:0"><thead><tr><th>When</th><th>Role</th><th>Action</th><th>Report</th></tr></thead><tbody>'+HUB.audit.slice(0,40).map(function(a){return '<tr><td class="small">'+esc(a.t)+'</td><td class="small">'+esc(a.role)+'</td><td class="small">'+esc(a.act)+'</td><td class="mono small">'+esc(a.ref)+'</td></tr>'}).join("")+'</tbody></table>':'<p class="note">'+HUB.audit.length+' logged actions. The full audit trail is visible to approvers and administrators.</p>';
}
function rerenderHub(){var t=(location.hash||"").slice(1);if(t==="review")renderReview();if(t==="decisions")renderDecisions();if(t==="memory")renderMemory()}

/* ================= SHOCK MAPS ================= */
var POS5=["#D2E6EE","#A8D0DF","#7FB8CF","#3E8FAE","#1B5E7A"];
var EXPM={
 energy:{v:function(r){return r.net!=null&&r.net<0?-r.net:null},u:"net fuel imports, % of GDP",b:[2,5,10,15]},
 cocoa:{v:function(r){var f=(r.flag||[]).filter(function(q){return q.k==="cocoa"})[0];return f?f.e:null},u:"cocoa exports, % of GDP",b:[1,2,5,10]},
 flood:{v:function(r){return GHA_ALL.indexOf(r.c)>=0?r.agr:null},u:"agriculture, % of GDP",b:[10,20,30,40]},
 fiscal:{v:function(r){return intRev(r)},u:"interest, % of government revenue",b:[25,30,40,60]},
 food:{v:function(r){return r.fi},u:"food imports, % of GDP",b:[6,8,10,14]},
 redsea:{v:function(r){return r.c==="EGY"?2:1},u:"exposure to Bab al-Mandeb disruption",b:[1.5],cols:["#F4C48E","#B85A1E"],labs:["borders the strait","Suez Canal revenue"]},
 fx:{v:function(r){return r.res},u:"reserves, months of imports (fewer = more exposed)",b:[1,1.5,2,2.5],rev:true},
 copper:{v:function(r){var f=(r.flag||[]).filter(function(q){return q.k==="copper"})[0];return f?f.e:null},u:"copper exports, % of GDP",b:[5,10,20,30],pos:true},
 oilx:{v:function(r){return r.net>0?r.net:null},u:"net fuel exports, % of GDP",b:[2,5,10,20],pos:true}
};
function shkCols(m){if(m.cols)return m.cols;var c=m.pos?POS5:SEQ;return m.rev?c.slice().reverse():c}
function shkFill(w,r){if(!w.list.some(function(q){return q.c===r.c}))return null;var m=EXPM[w.id];if(!m)return SEQ[2];var v=m.v(r);if(v==null)return SEQ[1];return bin(m.b,shkCols(m),v)}
function shkLabs(m){if(m.labs)return m.labs;var b=m.b;return ["below "+b[0]].concat(b.slice(1).map(function(x,i){return b[i]+"–"+x})).concat([b[b.length-1]+"+"])}
function miniMap(w){var g='';Object.keys(MAP.shapes).forEach(function(c){var f=c==="ESH"?null:shkFill(w,BY[c]);g+='<use href="#mp-'+c+'" fill="'+(f||"var(--nodata)")+'"/>'});ISL.forEach(function(c){var p=MAP.small[c],f=shkFill(w,BY[c]);if(f)g+='<circle cx="'+p[0]+'" cy="'+p[1]+'" r="11" fill="'+f+'"/>'});return '<svg class="mini" viewBox="0 0 '+MAP.W+' '+MAP.H+'" aria-hidden="true">'+g+'</svg>'}
(function(){if(document.getElementById('mp-DZA'))return;var d='';Object.keys(MAP.shapes).forEach(function(c){d+='<path id="mp-'+c+'" d="'+MAP.shapes[c]+'"/>'});document.body.insertAdjacentHTML("afterbegin",'<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>'+d+'</defs></svg>')})();
var shkSel=null,shkSelC={};
function miniCard(w){var st=w.stage==null?["Opportunity","info"]:STAGE[w.stage];return '<a class="mcard '+st[1]+(shkSel===w.id?" sel":"")+'" href="#shocks/'+w.id+'">'+miniMap(w)+'<div class="mbody"><div class="ewh"><span class="pill '+st[1]+'">'+st[0]+'</span><span class="small muted">'+esc(w.horizon)+'</span></div><b>'+esc(w.title)+'</b><span class="small muted">'+w.list.length+' '+(w.list.length===1?"country":"countries")+' · '+esc(MAINEXP[w.id]||"")+'</span></div></a>'}
function renderShkPanel(){
  var w=ewById(shkSel);if(!w){$("#shkBig").hidden=true;return}$("#shkBig").hidden=false;
  var m=EXPM[w.id],st=w.stage==null?["Opportunity","info"]:STAGE[w.stage],c=shkSelC[w.id]||w.list[0].c;
  $("#shkHead").innerHTML='<div><div class="ewh"><span class="pill '+st[1]+'">'+st[0]+'</span><span class="small muted">'+esc(w.cat)+' · '+esc(w.horizon)+' · confidence '+CONFN[w.conf]+'</span></div><h3 style="font-size:20px;margin-top:4px">'+esc(w.title)+'</h3><p class="small muted">Shaded: '+esc(m?m.u:"exposure")+'. '+w.list.length+' countries in the footprint. Click a country.</p></div><div class="acts"><a class="btn primary" href="#shock/'+w.id+'">View full shock →</a><a class="btn" href="#shocks">Close map</a></div>';
  drawMap($("#shkMap"),function(r){return shkFill(w,r)},function(r){var inL=w.list.some(function(q){return q.c===r.c});return inL?esc(w.why(r)):"Not in this shock's footprint"},function(cc){shkSelC[w.id]=cc;renderShkPanel()},c);
  $("#shkLeg").innerHTML=(m?shkLabs(m).map(function(t,i){return '<span><i style="background:'+shkCols(m)[i]+'"></i>'+esc(t)+'</span>'}).join(""):'')+'<span><i style="background:var(--nodata)"></i>outside the footprint</span>';
  var r=BY[c],inL=w.list.some(function(q){return q.c===c}),v=m?m.v(r):null,det='';
  if(inL&&w.sim){var f=run(simFor(w,c),"none");if(f.ok)det='<div class="kv small" style="margin-top:8px"><span>GDP growth, first year</span><span>'+sgn(f.dGDP,2)+' pp</span><span>Inflation</span><span>'+sgn(f.inf,2)+' pp</span><span>Fiscal balance</span><span>'+sgn(f.dFB,2)+'% of GDP</span></div><p class="note">Moderate scenario, no policy response.</p>'}
  $("#shkSide").innerHTML='<div class="eyebrow">'+esc(r.r)+' Africa</div><h3 style="font-family:var(--serif);font-size:22px;margin:2px 0 6px">'+esc(r.n)+'</h3>'+(inL?'<p class="small">'+esc(w.why(r).charAt(0).toUpperCase()+w.why(r).slice(1))+'.</p>'+det+'<div class="wi-acts" style="margin-top:10px"><a class="btn primary" href="#shock/'+w.id+'" data-shc="'+c+'">Open '+esc(r.n)+' → this shock</a>'+(w.sim?'<a class="btn" href="#shock/'+w.id+'/exposure" data-shc="'+c+'">Exposure detail</a>':'')+'</div>':'<p class="small muted">'+esc(r.n)+' is not among the countries exposed to this shock.</p>'+(countryShocks(c).length?'<div class="lab" style="margin-top:10px">Shocks that do affect '+esc(r.n)+'</div><div class="cshk">'+countryShocks(c).map(function(x){var s2=x.stage==null?["Opportunity","info"]:STAGE[x.stage];return '<a class="hrisk" href="#shocks/'+x.id+'" data-shc2="'+c+'"><span class="pill '+s2[1]+'">'+s2[0]+'</span><b>'+esc(x.title)+'</b><span class="go">→</span></a>'}).join("")+'</div>':''));
}
$("#shkSide").addEventListener("click",function(e){var a=e.target.closest("[data-shc]");if(a){storyC[shkSel]=a.getAttribute("data-shc");CTX=null;return}var b=e.target.closest("[data-shc2]");if(b){shkSelC[b.getAttribute("href").split("/")[1]]=b.getAttribute("data-shc2")}});
function renderShocks(){
  var cnt={all:EWS.length,emerging:0,confirmed:0,opp:0};EWS.forEach(function(w){cnt[w.cls]++});
  $("#shkFilter").innerHTML=[["all","All"],["emerging","Emerging risks"],["confirmed","Confirmed shocks"],["opp","Opportunities"]].map(function(t){return '<button type="button" aria-selected="'+(shkF===t[0])+'" data-sf="'+t[0]+'">'+t[1]+' <span class="muted">'+cnt[t[0]]+'</span></button>'}).join("");
  $("#shkList").innerHTML=EWS.filter(function(w){return shkF==="all"||w.cls===shkF}).sort(function(a,b){return (b.stage==null?-1:b.stage)-(a.stage==null?-1:a.stage)}).map(miniCard).join("");
  renderShkPanel();
}

/* ================= ROUTING ================= */
var TABQ={};
var TABS=["ksam","overview","shocks","story","exposure","transmission","impact","scenarios","policy","reports","review","decisions","memory","methods","about"];
var GRP={ksam:"ksam",overview:"overview",shocks:"shocks",story:"shocks",exposure:"shocks",transmission:"shocks",impact:"shocks",scenarios:"scenarios",policy:"policy",reports:"policy",review:"policy",decisions:"decisions",memory:"decisions",methods:"",about:""};
var SUB={policy:[["policy","Policy Lab"],["reports","AI analysis & briefs"],["review","Institutional review"]],decisions:[["decisions","Actions & implementation"],["memory","Outcomes & lessons"]],tech:[["methods","Methods & data"],["about","About"]]};
var CTXT=[["","Shock"],["exposure","Exposure"],["transmission","Transmission"],["impact","Impact"],["scenarios","Scenarios"],["policy","Response"]];
var NEXT={exposure:["transmission","Trace channels →"],transmission:["impact","See impact →"],impact:["scenarios","Compare scenarios →"],scenarios:["policy","Test policies →"],policy:["reports","Draft a brief →"],reports:["review","Send to review →"]};
var MAINEXP={energy:"Fuel import bills",cocoa:"Cocoa exports and farm incomes",flood:"Agriculture and food supply",fiscal:"Interest bills and budgets",food:"Food imports",redsea:"Shipping and Suez revenue",fx:"Reserves and currencies",copper:"Copper exports",oilx:"Oil exports"};
var IMPTXT={energy:"Inflation ↑ · GDP ↓ · currency pressure ↑",cocoa:"Farm incomes ↓ · GDP ↓ · revenue ↓",flood:"Food prices ↑ · GDP ↓ · fiscal pressure ↑",fiscal:"Fiscal space ↓ · development spending ↓",food:"Food prices ↑ · import bill ↑ · household welfare ↓",redsea:"Freight costs ↑ · Suez revenue ↓",fx:"Currency ↓ · imported inflation ↑",copper:"Export earnings ↑ · revenue ↑",oilx:"Export earnings ↑ · revenue ↑"};
function refreshBar(){$("#simTitle").textContent=shockTitle(S);$("#simSub").textContent=durTxt(S)}
function simFor(w,c){var r=BY[c];var s=Object.assign({mult:1,fxMult:1},w.sim,{c:c});if(s.type==="harvest"&&HOT.indexOf(c)<0)s.size=10;if(s.type==="commodity"&&!commodities(r).some(function(q){return q.k===s.com})){var cs=commodities(r);s.com=cs.length?cs[0].k:s.com}return s}
function useSim(s){S=Object.assign(S,s);save();syncBuilder();refreshBar()}
function activeRisks(){return EWS.filter(function(w){return w.cls!=="opp"&&w.stage>=2}).sort(function(a,b){return b.stage-a.stage})}
var storyC={},CTX=null;
function renderOverview(){
  var act=activeRisks(),opp=EWS.filter(function(w){return w.cls==="opp"}),watch=EWS.filter(function(w){return w.cls!=="opp"&&w.stage===1}).length,hc={};
  DATA.forEach(function(r){if(level(r.c)>=3)hc[r.c]=1});
  $("#ovSub").textContent="Early-warning signals to "+VERSION.signals+". Click a country on the map, or open a shock.";
  var risks=EWS.filter(function(w){return w.cls!=="opp"}),conf=risks.filter(function(w){return w.stage===4}).length,near=risks.filter(function(w){return /^[01]/.test(w.horizon)}).length;
  $("#homeCards").innerHTML=[["base",54,"countries monitored","IMF, World Bank, UN data","#overview-map"],["hi",risks.length,"shock risks",act.length+" at Warning or above","#shocks"],["crit",conf,"confirmed shocks","under way in observed data","#shocks"],["hi",near,"could hit within 90 days","of "+risks.length+" risks","#shocks"],["ok",opp.length,"opportunities",opp.map(function(w){return w.title.toLowerCase()}).join(", "),"#shocks"]].map(function(c){return '<a class="hcard '+c[0]+'" href="'+c[4]+'"><span class="hn">'+c[1]+'</span><span class="hl">'+c[2]+'</span><span class="small muted">'+esc(c[3])+'</span></a>'}).join("");
  renderOvWhat();renderOvPolicy();
  $("#homeRisks").innerHTML=act.concat(EWS.filter(function(w){return w.cls!=="opp"&&w.stage<2})).map(function(w){var st=STAGE[w.stage];return '<a class="hrisk" href="#shock/'+w.id+'"><span class="pill '+st[1]+'">'+st[0]+'</span><b>'+esc(w.title)+'</b><span class="small muted">'+w.list.length+' countries · '+esc(w.horizon)+'</span><span class="go">→</span></a>'}).join("");
  renderMonitor();
}
function renderOvWhat(){var f=runRange(S,"none");var mt=EWS.filter(function(w){return w.sim&&w.sim.type===S.type&&(S.type!=="commodity"||w.sim.com===S.com)&&w.list.some(function(q){return q.c===S.c})})[0];
  $("#ovWhat").innerHTML='<p><b>'+esc(BY[S.c].n)+'</b> · '+esc(shockTitle(S).split(" · ")[0])+' <span class="small muted">('+esc(durTxt(S))+')</span></p>'+(f.ok?'<div class="ovk"><div><span class="k">GDP growth</span><span class="v neg">'+sgn(f.dGDP,2)+' pp</span></div><div><span class="k">Inflation</span><span class="v">'+sgn(f.inf,2)+' pp</span></div><div><span class="k">Fiscal balance</span><span class="v">'+sgn(f.dFB,2)+'%</span></div><div><span class="k">Jobs</span><span class="v">'+(f.jobs==null?"n/a":sgn(f.jobs,0)+"k")+'</span></div></div><p class="note">First year, no policy response, current simulation.</p>':'<p class="muted small">'+esc(f.msg)+'</p>')+'<div class="wi-acts" style="margin-top:10px"><a class="btn primary" href="#scenarios">Simulate →</a>'+(mt?'<a class="btn" href="#shock/'+mt.id+'">Trace this shock</a>':'')+'</div>'}
function renderOvPolicy(){var R=HUB.reports,inRev=R.filter(function(r){return r.status<4}).length,pub=R.length-inRev,A=[];R.forEach(function(r){A=A.concat(r.decisions)});var c=function(k){return A.filter(function(d){return d.s===k}).length},sv=savedList().length;
  $("#ovPolicy").innerHTML='<ul class="pw2"><li><span class="n">'+inRev+'</span><span>reports in institutional review · '+pub+' published</span><a href="#review">Review →</a></li><li><span class="n">'+A.length+'</span><span>recommended actions: '+c("addressed")+' addressed, '+c("progress")+' in progress, '+(c("pending")+c("notstarted"))+' pending or not started</span><a href="#decisions">Track →</a></li><li><span class="n">'+sv+'</span><span>scenarios saved for comparison</span><a href="#scenarios">Compare →</a></li></ul><p class="note">Review and decision records are demonstration data in this prototype.</p>'}
function countryShocks(c){return EWS.filter(function(w){return w.list.some(function(r){return r.c===c})})}
var shkF="all";
function shkCard(w){var st=w.stage==null?["Opportunity","info"]:STAGE[w.stage];return '<article class="shk '+st[1]+'"><div class="ewh"><span class="pill '+st[1]+'">'+st[0]+'</span><span class="small muted">'+esc(w.cat)+' · '+esc(w.horizon)+'</span></div><h3>'+esc(w.title)+'</h3><dl class="ewk"><dt>Countries</dt><dd>'+w.list.slice(0,4).map(function(r){return esc(r.n)}).join(" · ")+(w.list.length>4?' <span class="muted">+'+(w.list.length-4)+'</span>':'')+'</dd><dt>Main exposure</dt><dd>'+esc(MAINEXP[w.id]||"")+'</dd><dt>'+(w.cls==="opp"?"Potential gain":"Potential impact")+'</dt><dd>'+esc(IMPTXT[w.id]||"")+'</dd></dl><a class="btn primary" href="#shock/'+w.id+'">View shock →</a></article>'}
$("#shkFilter").addEventListener("click",function(e){var b=e.target.closest("[data-sf]");if(!b)return;shkF=b.getAttribute("data-sf");renderShocks()});
function renderCtx(w,sub){
  var c=storyC[w.id]||w.list[0].c,st=w.stage==null?["Opportunity","info"]:STAGE[w.stage];
  var steps=CTXT.map(function(x,i){var dis=!w.sim&&i>0;return dis?'<span class="cstep off">'+x[1]+'</span>':'<a class="cstep'+(x[0]===sub?" on":"")+'" href="#shock/'+w.id+(x[0]?"/"+x[0]:"")+'">'+x[1]+'</a>'}).join('<span class="car">→</span>')+'<span class="car">→</span><a class="cstep" href="#decisions">Decision</a><span class="car">→</span><a class="cstep" href="#memory">Outcome &amp; learning</a>';
  $("#ctxbar").innerHTML='<div class="ctxh"><a class="small" href="#shocks">Shocks</a><span class="muted"> / </span><b>'+esc(BY[c].n)+'</b><span class="muted"> → </span><b>'+esc(w.title)+'</b> <span class="pill '+st[1]+'">'+st[0]+'</span>'+(w.list.length>1?'<label class="small ctxc">Country <select id="ctxC">'+w.list.map(function(r){return '<option value="'+r.c+'"'+(r.c===c?" selected":"")+'>'+esc(r.n)+'</option>'}).join("")+'</select></label>':'')+'</div><nav class="csteps" aria-label="Shock workflow">'+steps+'</nav>';
}
$("#ctxbar").addEventListener("change",function(e){if(e.target.id!=="ctxC"||!CTX)return;var w=ewById(CTX);storyC[w.id]=e.target.value;if(w.sim)useSim(simFor(w,e.target.value));route()});
function renderStory(w){
  var opp=w.cls==="opp",c=storyC[w.id]||w.list[0].c,r=BY[c];
  var met=w.sig.filter(function(g){return g[3]}),first=met[0]||w.sig[0];
  var happen=esc(first[0])+': <b>'+esc(first[1])+'</b>'+(met.length?', past its threshold ('+esc(first[2])+').':'.')+' <span class="muted">'+met.length+' of '+w.sig.length+' leading signals have crossed their thresholds.</span>';
  var where=w.list.map(function(q){return '<button type="button" class="chip'+(q.c===c?" sel":"")+'" data-sc="'+q.c+'" title="'+esc(w.why(q))+'">'+esc(q.n)+'</button>'}).join("");
  var chain='<div class="chain2">'+w.trans.map(function(t,i){return (i?'<span class="ar">→</span>':'')+'<span class="lk">'+esc(t)+'</span>'}).join("")+'</div>';
  var tbl;
  if(w.sim){var base=simFor(w,c);var rows=[["Mild",0.5],["Moderate",1],["Severe",1.5]].map(function(v){var f=run(Object.assign({},base,{mult:v[1]}),"none");return '<tr'+(v[1]===1?' class="hl"':'')+'><td><b>'+v[0]+'</b><br><span class="small muted">'+(v[1]===1?"as signalled":"shock ×"+v[1])+'</span></td><td class="n">'+(f.ok?sgn(f.dGDP,2)+" pp":"n/a")+'</td><td class="n">'+(f.ok?sgn(f.inf,2)+" pp":"n/a")+'</td><td class="n">'+(f.ok?sgn(f.dFB,2)+"% of GDP":"n/a")+'</td></tr>'}).join("");
    tbl='<p class="small muted" style="margin-bottom:6px">'+esc(r.n)+', first year, no policy response.</p><div class="tw" style="border:0"><table style="min-width:0"><thead><tr><th>Scenario</th><th class="n">GDP growth</th><th class="n">Inflation</th><th class="n">Fiscal balance</th></tr></thead><tbody>'+rows+'</tbody></table></div>'}
  else tbl='<p class="small">Not yet in the rapid engine ('+esc(w.simT||"")+'). The countries above are those most exposed on structural data.</p>';
  $("#story").innerHTML='<ol class="story">'+
   '<li><h3>What\'s happening?</h3><p>'+happen+'</p><p class="small muted">'+esc(w.cat)+' · horizon '+esc(w.horizon)+' · confidence '+CONFN[w.conf]+'</p></li>'+
   '<li><h3>Where?</h3><div class="chips">'+where+'</div><p class="small muted" style="margin-top:6px">'+esc(r.n)+': '+esc(w.why(r))+'.</p></li>'+
   '<li><h3>How does it spread?</h3>'+chain+(w.sim?'<p class="small" style="margin-top:8px"><a href="#shock/'+w.id+'/transmission">Open the transmission map →</a></p>':'')+'</li>'+
   '<li><h3>What could happen?</h3>'+tbl+(w.sim?'<p class="small" style="margin-top:6px"><a href="#shock/'+w.id+'/impact">Full impact table →</a> · <a href="#shock/'+w.id+'/scenarios">More scenarios →</a></p>':'')+'</li>'+
   '<li><h3>What can government do?</h3>'+(w.sim?'<a class="btn primary" href="#shock/'+w.id+'/policy">Test policy responses →</a>':'<p class="small">Policy testing needs a model for this channel.</p>')+'</li>'+
   '</ol><details class="tech"><summary>Technical details: signals, thresholds and stage rule</summary><div class="tw" style="border:0;margin-top:8px"><table style="min-width:0"><thead><tr><th>Leading signal</th><th>Now</th><th>Threshold</th><th>Source</th></tr></thead><tbody>'+w.sig.map(function(g){return '<tr><td>'+(g[3]?"● ":"○ ")+esc(g[0])+'</td><td>'+esc(g[1])+'</td><td>'+esc(g[2])+'</td><td class="small">'+esc(g[4])+'</td></tr>'}).join("")+'</tbody></table></div><p class="note" style="margin-top:6px">Stage rule: one signal = Watch; two or more = Warning; all signals and due within a month = Imminent; under way in observed data = Confirmed. Rule-based, not calibrated probabilities. <a href="#methods">Methods</a></p></details>';
}
$("#story").addEventListener("click",function(e){var b=e.target.closest("[data-sc]");if(!b||!CTX)return;var w=ewById(CTX);storyC[w.id]=b.getAttribute("data-sc");if(w.sim)useSim(simFor(w,storyC[w.id]));route()});
function route(){
  $("#verTop").innerHTML=activeRisks().length+" active warnings · 54 countries · signals to "+VERSION.signals+" <span class=\"live\" title=\"Signals are refreshed weekly and published after human review\"><i></i>live · weekly refresh</span>";
  var h=(location.hash||"#overview").slice(1),t=h,scroll=null,sub=null;
  if(h.indexOf("?")>=0){var q=h.split("?");h=q[0];t=h;var m=/(?:^|&)sc=([^&]+)/.exec(q[1]);if(m){var ps=scnParse(m[1]);if(ps)useSim(ps)}history.replaceState(null,"","#"+h)}
  if(h==="shocks-builder"){t="scenarios";scroll="#shocks-builder"}
  if(h==="shocks-scan"){t="shocks";scroll="#shocks-scan"}
  if(h==="overview-map"){t="overview";scroll="#monMap"}
  if(h==="home")t="overview";
  if(h==="kenya-sam")t="ksam";
  if(h.indexOf("shocks/")===0){shkSel=h.slice(7);t="shocks";scroll="#tab-shocks"}else if(h==="shocks")shkSel=null;
  if(h.indexOf("shock/")===0){var p=h.split("/"),w=ewById(p[1]);if(w){sub=p[2]||"";if(sub==="response")sub="policy";if(CTX!==w.id||!storyC[w.id]){storyC[w.id]=storyC[w.id]||w.list[0].c}if(w.sim&&(CTX!==w.id||sub))useSim(simFor(w,storyC[w.id]));CTX=w.id;t=sub||"story"}else t="shocks"}
  else if(["exposure","transmission","impact"].indexOf(t)<0)CTX=null;
  if(TABS.indexOf(t)<0)t="overview";
  TABS.forEach(function(x){$("#tab-"+x).hidden=x!==t});
  var inCtx=!!CTX&&(t==="story"||sub!==null||["exposure","transmission","impact"].indexOf(t)>=0);
  var g=inCtx?"shocks":GRP[t];$$("nav.tabs a").forEach(function(a){if(a.getAttribute("data-grp")===g)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current")});
  document.body.classList.toggle("inctx",inCtx);
  $("#ctxbar").hidden=!inCtx;if(inCtx)renderCtx(ewById(CTX),t==="story"?"":t);
  var sb=inCtx?null:(SUB[GRP[t]]||((t==="methods"||t==="about")?SUB.tech:null));$("#subnav").hidden=!sb;if(sb)$("#subnav").innerHTML=sb.map(function(x){return '<a href="#'+x[0]+'"'+(x[0]===t?' aria-current="page"':'')+'>'+esc(x[1])+'</a>'}).join("");
  var showBar=!inCtx&&["exposure","transmission","impact","scenarios","policy","reports"].indexOf(t)>=0;$("#simbar").hidden=!showBar;
  if(showBar){refreshBar();var nx=NEXT[t];$("#simNext").href="#"+nx[0];$("#simNext").textContent=nx[1]}
  if(t==="overview")renderOverview();if(t==="shocks")renderShocks();if(t==="story")renderStory(ewById(CTX));
  if(t==="exposure"){renderProfile();renderExposure()}if(t==="transmission")renderTransmission();if(t==="impact")renderImpact();if(t==="scenarios")renderScenarios();if(t==="policy")renderPolicy();
  if(t==="reports"){renderAutoBriefs();if(!$("#rOut").textContent)$("#rOut").textContent=templateBrief()}
  if(t==="ksam"&&window.renderKSAM)window.renderKSAM();
  if(t==="review")renderReview();if(t==="decisions")renderDecisions();if(t==="memory")renderMemory();
  if(t==="methods"){renderVersions();$("#aiStatus").textContent=AI_OK===true?"switched on":AI_OK===false?"not switched on (no API key on the server)":"checked when you first use an AI feature"}
  if(scroll){setTimeout(function(){$(scroll).scrollIntoView({block:"start"})},0)}else window.scrollTo(0,0);
}
window.addEventListener("hashchange",route);
syncBuilder();route();
})();
