'use strict';
let months, monthlyRates;
function prepareHistory() {
  const b=data.benchmark;
  $('spread').textContent=b
    ? b[0]+' · 30-year fixed '+b[1].toFixed(2)+'% · Treasury '+b[2].toFixed(2)+'% · Spread '+Math.round((b[1]-b[2])*100)+' basis points. This compares national rates on the same day. Your loan quote may differ.'
    : 'No matching Treasury observation for the latest mortgage date.';
  const rents=new Map(market.rent);
  months=market.home.filter(([d])=>rents.has(d)).map(([date,home])=>({date:date.slice(0,7),home,rent:rents.get(date)}));
  // Only offer contiguous periods ending at the latest common observation.
  const monthNumber=d=>Number(d.slice(0,4))*12+Number(d.slice(5));
  const gap=months.findLastIndex((m,i)=>i>0&&monthNumber(m.date)!==monthNumber(months[i-1].date)+1);
  if(gap>0)months=months.slice(gap);
  monthlyRates=new Map(data.rates.map(([d,r])=>[d.slice(0,7),r]));
  const select=$('startMonth'), prior=select.value;
  select.replaceChildren(...months.slice(0,-1).map(m=>new Option(m.date,m.date)));
  select.value=months.slice(0,-1).some(m=>m.date===prior)?prior:months.at(-61)?.date||months[0]?.date||'';
  replayPast();
}
function replayPast(){
  if(!months)return;
  const start=$('startMonth').value, result=$('past');
  $('historyTitle').textContent='Replay a past purchase in '+market.name;
  const history=months.filter(m=>m.date>=start);
  const first=history[0], last=history.at(-1), rate=monthlyRates.get(start);
  const index=d=>Number(d.slice(0,4))*12+Number(d.slice(5));
  if(!start||!rate||history.length!==index(last.date)-index(start)+1){
    result.textContent='Incomplete monthly history. Choose another date or market.';return;
  }
  if(document.querySelector('input[type=number]:invalid')){
    result.textContent='Correct the comparison inputs to run the backtest.';return;
  }
  const years=(history.length-1)/12;
  const p={...parameters(),history,years,price:first.home,rent:first.rent,deposit:first.rent,rate,term:30};
  const {buy,rent}=HousingModel.calculate(p,Math.ceil(years)).selected;
  const diff=buy-rent;
  result.textContent='Starting at '+money(p.price)+(p.down===100?' in cash':' at '+rate.toFixed(2)+'%')+' versus '+money(p.rent)+'/month in rent, through '+last.date+' · '+(Math.abs(diff)<1?'Even':(diff>0?'Buying':'Renting')+' ahead by '+money(Math.abs(diff)))+'. Ending wealth after sale was '+money(buy)+' for the buyer and '+money(rent)+' for the renter.';
}
$('startMonth').onchange=replayPast;

$('backup').onclick=()=>{
  if(!saved.length)return toast('Save a scenario first.');
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([JSON.stringify(saved,null,2)],{type:'application/json'}));
  link.download='housing-scenarios.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
};
function fromReport(text){
  const lines=text.replaceAll('\r','').split('\n');
  const start=lines.lastIndexOf('INPUTS'), end=lines.lastIndexOf('RESULT AT SELECTED MOVE-OUT DATE');
  if(start<0||end<=start)throw Error();
  const entries=new Map(lines.slice(start+1,end).map(line=>line.split(': ')));
  const p={};
  for(const key of Object.keys(defaults)){
    const f=Object.values(fields).flat().find(x=>x[0]===key);
    const raw=entries.get(f?f[1]+' ('+f[2]+')':key);
    if(!raw)throw Error();
    p[key]=Number(raw);
  }
  for(const key of ['financing','vaStatus','vaFeePayment'])p[key]=entries.get(key);
  return [{p,name:lines[0].replace(/^HOUSING COMPASS — /,'').slice(0,60),location:lines[2].replace(/^Market: /,'')}];
}
function checkedScenario(s){
  const p={};
  for(const [key,,,min,max] of Object.values(fields).flat()){
    const v=s.p[key];
    if(!Number.isFinite(v)||v<min||v>max||(['years','term','repairYear'].includes(key)&&!Number.isInteger(v)))throw Error();
    p[key]=v;
  }
  for(const k of ['financing','vaStatus','vaFeePayment']){
    if(!Array.from($(k).options).some(o=>o.value===s.p[k]))throw Error();
    p[k]=s.p[k];
  }
  if((p.financing==='cash'&&p.down!==100)||s.p.shock!==0||s.p.shockYear!==3||typeof s.name!=='string'||typeof s.location!=='string')throw Error();
  return {name:s.name.slice(0,60),location:s.location,p:{...defaults,...p}};
}
$('restore').onclick=()=>$('upload').click();
$('upload').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';
  if(!file)return;
  try{
    if(file.size>100000)throw Error();
    const contents=await file.text();
    const list=contents.startsWith('HOUSING COMPASS — ')?fromReport(contents):JSON.parse(contents);
    if(!Array.isArray(list)||!list.length)throw Error();
    if(list.length+saved.length>6)return toast('Not enough room. This browser holds six scenarios.');
    const additions=list.map(checkedScenario);
    saved.push(...additions);
    if(!persistSaved()){saved.splice(-additions.length);return;}
    renderSaved();toast('Imported '+additions.length+'. Choose Load to compare.');
  }catch{toast('Invalid file. Use a Housing Compass backup or exported analysis.');}
};
initHousing();
