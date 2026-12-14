const $=s=>document.querySelector(s), main=$('main'),modal=$('dialog')
const pages={brief:'Morning Brief',rates:'Interest Rates',economy:'Economic Indicators',analysis:'Market Analysis',sim:'Scenario Simulator',library:'Reference Library'}
let page,period=0,depth=0,selected=0,comparison=1
const periods=['1D','1W','1M','1Y'],levels=['Quick','Explain it','Technical']
$('#links').innerHTML=Object.entries(pages).map(([id,title])=>'<a href="#'+id+'">'+title+'</a>').join('')
function theme(dark){
 document.body.classList.toggle('dark',dark)
 $('#theme').innerHTML='<svg viewBox="0 0 24 24" width="21" height="21" stroke="currentColor" stroke-width="1.5" fill="none">'+(dark?'<circle cx="12" cy="12" r="5"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4M4 4l3 3m10 10 3 3M4 20l3 -3M17 7l3 -3"/>':'<path d="M21 14A9.3 9.3 0 0 1 10 3a8 8 0 0 0 11 11Z"/>')+'</svg>'
}
theme(localStorage.theme==='dark')
$('#theme').onclick=()=>{theme(!document.body.classList.contains('dark'));localStorage.theme=document.body.classList.contains('dark')?'dark':'light'}
$('#menu').onclick=()=>$('nav').classList.toggle('open')
$('#links').onclick=()=>$('nav').classList.remove('open')
$('#close').onclick=()=>modal.close()
modal.onclick=e=>{if(e.target===modal && (e.clientX<modal.offsetLeft||e.clientX>modal.offsetLeft+modal.offsetWidth||e.clientY<modal.offsetTop||e.clientY>modal.offsetTop+modal.offsetHeight))modal.close()}
const tabs=(list,index,fn)=>'<div class="tabs">'+list.map((s,i)=>'<button aria-pressed="'+(i===index)+'" class="'+(i===index?'on':'')+'" onclick="'+fn+'('+i+')">'+s+'</button>').join('')+'</div>'
const pair=(x,y)=>'<div class="pair"><span>'+x+'</span><span>'+y+'</span></div>'
const fmt=(m,v)=>(m.unit==='$'?'$':'')+v.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})+(m.unit==='%'?'%':'')
const sign=n=>n>0?'+':n<0?'−':''
function card(m,i){
 const {values,delta,color,latest}=marketWindow(i),lo=Math.min(...values),range=Math.max(...values)-lo
 const points=values.map((v,k)=>(256*k/Math.max(1,values.length-1))+','+(range?43-39*(v-lo)/range:24)).join(' ')
 return `<button class="metric" style="--tone:${color}" onclick="detail(${i})"><div class="row">${m.name}<span class="chev">›</span></div><div class="row"><span class="num">${fmt(m,latest[1])}</span><span class="delta">${delta}</span></div><small>As of ${latest[0]}</small><svg class="spark" viewBox="0 0 256 50" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="g${i}" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".19"/><stop offset="1" stop-color="currentColor" stop-opacity=".01"/></linearGradient></defs><polygon points="0,50 ${points} 256,50" fill="url(#g${i})"/><polyline points="${points}" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round"/></svg></button>`
}
function snapshot(n=4){return '<div class="section row"><h2>Market snapshot</h2>'+tabs(periods,period,'changePeriod')+'</div><div class="grid">'+markets.slice(0,n).map(card).join('')+'</div>'}
function changePeriod(i){period=i;render();if(modal.open)detail(selected)}
function explain(i){depth=i;if(modal.open)detail(selected);if(page==='brief')$('.copy p').textContent=brief[i];if(page==='brief')$('.copy .tabs').outerHTML=tabs(levels,i,'explain')}
function detail(i){
 selected=i
 const m=markets[i],s=marketWindow(i),latest=s.latest
 $('article').innerHTML=`<h2>${m.name}</h2><small>FRED · <a href="${feed.series[m.id].source}">${m.id}</a> · ${latest[0]}</small><div class="row section"><div class="num">${fmt(m,latest[1])} <span style="color:${s.color}" class="delta">${s.delta}</span></div>${tabs(periods,period,'changePeriod')}</div><div class="chart" id="history"></div>${tabs(levels,depth,'explain')}<p>${m.notes[depth]}</p>${pair('Start of period',s.rows.length?s.rows[0][0]+' · '+fmt(m,s.values[0]):'Unavailable')}${pair('End of period',fmt(m,latest[1]))}`
 if(!modal.open)modal.showModal()
 draw()
}
function plot(el,series,labels,format,color,options={}){
 const w=el.clientWidth,h=222,l=62,r=w-24,all=series.flat(),min=Math.min(...all),max=Math.max(...all),pad=(max-min)*.12||.1
 const x=k=>l+(r-l)*k/(labels.length-1),y=v=>12+173*(max+pad-v)/(max-min+2*pad)
 let html='<svg role="img" aria-label="Interactive line chart" viewBox="0 0 '+w+' '+h+'">'
 for(let j=0;j<5;j++){
 const v=max+pad-j*(max-min+2*pad)/4
 html+='<path stroke="var(--edge)" stroke-dasharray="4 4" d="M'+l+' '+y(v)+'H'+r+'"/><text x="0" y="'+(y(v)+4)+'">'+format(v)+'</text>'
 }
 if(options.band){
 const points=series.map(values=>values.map((v,k)=>x(k)+','+y(v)))
 html+='<polygon points="'+points[0].concat(points[1].reverse()).join(' ')+'" fill="#bb9043" opacity=".19"/>'
 }
 labels.forEach((a,k)=>{if(a && (!options.ticks || options.ticks.includes(k)))html+='<text x="'+x(k)+'" y="210" text-anchor="'+(labels.length>10?(k?'end':'start'):'middle')+'">'+a+'</text>'})
 series.forEach((s,j)=>{
 const c=j?'#bb9043':color
 html+='<polyline fill="none" stroke="'+c+'" stroke-width="2.6" points="'+s.map((v,k)=>x(k)+','+y(v)).join(' ')+'"/>'
 if(s.length<10)s.forEach((v,k)=>html+='<circle cx="'+x(k)+'" cy="'+y(v)+'" r="4" fill="'+c+'"/>')
 })
 el.innerHTML=html+'<path class="guide" stroke="var(--sub)" stroke-dasharray="3 3"/></svg><div class="tip" hidden></div>'
 const tip=el.lastChild,guide=el.querySelector('.guide')
 el.onpointermove=el.onpointerdown=e=>{
 const k=Math.max(0,Math.min(labels.length-1,Math.round((e.clientX-el.getBoundingClientRect().left-l)/(r-l)*(labels.length-1))))
 guide.setAttribute('d','M'+x(k)+' 12V185');tip.hidden=false;tip.textContent=options.tooltip ? options.tooltip(k) : (labels[k]||'')+' '+series.map(a=>format(a[k])).join(' / ');tip.style.left=Math.max(0,Math.min(w-tip.offsetWidth,x(k)-60))+'px'
 }
 el.onpointerleave=()=>{tip.hidden=true;guide.removeAttribute('d')}
}
function draw(){
 if(page==="analysis")drawResearch()
 drawTreasuryBreakdown()
 if($('#curve'))plot($('#curve'),[rates[0],rates[comparison]],curve,v=>v.toFixed(2)+'%','var(--ink)')
 if(modal.open){
   const s=marketWindow(selected)
   if(s.rows.length>1){
     const labels=s.rows.map(row=>displayDate(row[0]))
     plot($('#history'),[s.values],labels,v=>fmt(markets[selected],v),s.color,{ticks:[0,s.rows.length-1],tooltip:i=>s.rows[i][0]+' · '+fmt(markets[selected],s.values[i])})
   } else $('#history').textContent='This snapshot has insufficient history for this window.'
 }
}
window.onresize=draw
function compare(n){comparison=n+1;render()}
function treasury(){return `<section class="panel"><div class="row"><h2>Treasury yield curve</h2>${tabs(['1 day ago','1 month ago'],comparison-1,'compare')}</div><p><span style="color:var(--ink)">━ ${curveDates[0]}</span> &nbsp; <span style="color:var(--gold)">━ ${curveDates[comparison]}</span></p><div class="chart" id="curve"></div><p>The 10-year minus the 2-year spread is ${Math.round((rates[0][5]-rates[0][3])*100)} bp. It was ${Math.round((rates[comparison][5]-rates[comparison][3])*100)} bp on ${curveDates[comparison]}.</p><details><summary>View exact yields</summary>${curve.map((s,i)=>pair(s,rates[0][i].toFixed(2)+'% vs. '+rates[comparison][i].toFixed(2)+'%')).join('')}</details></section>`}
function calendar(){
 const parts = new Intl.DateTimeFormat('en-US', {timeZone:'America/New_York', year:'numeric', month:'2-digit'}).formatToParts(new Date())
 const part = type => parts.find(p => p.type === type).value
 const url = 'https://www.bls.gov/schedule/'+part('year')+'/'+part('month')+'_sched.htm'
 const upcoming = (feed.calendar || []).filter(event => Date.parse(event.at) >= Date.now()).slice(0,3)
 const format = new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
 const rows = upcoming.map(event => {
   const label = document.createElement('span')
   label.textContent = event.title
   return pair(format.format(new Date(event.at)), label.innerHTML)
 }).join('')
 return '<section class="panel"><h2>What to watch</h2><p>Upcoming releases · Eastern time</p>'+rows+'<p><a href="'+url+'">This month at BLS</a></p><a href="https://www.bea.gov/news/schedule">BEA release schedule</a></section>'
}
function home(){return `<section class="hero"><img src="treasury.svg" alt=""><div class="copy"><div class="kicker">Treasury briefing</div><h2>${leadTitle}</h2><p>${brief[depth]}</p>${tabs(levels,depth,'explain')}</div></section>`+snapshot()+interpretationPanel()+'<div class="columns">'+treasury()+calendar()+'</div>'}
function ratePage(){
 const [date,sofr,iorb]=overnight
 return '<div class="columns">'+treasury()+'<section class="panel"><h2>Overnight borrowing</h2><p>Latest shared observation · '+date+'</p>'+pair('SOFR',sofr.toFixed(2)+'%')+pair('IORB',iorb.toFixed(2)+'%')+pair('SOFR minus IORB',Math.round((sofr-iorb)*100)+' bp')+'<p>This gap compares secured overnight borrowing costs with the rate eligible banks earn on reserves.</p><button class="primary" onclick="detail(4)">Explore SOFR</button></section></div>'
}
function economy(){
 const rows = reports.map(report => `
   <section class="report">
     <div class="row"><h3>${report.indicator}</h3><strong>${report.value}</strong></div>
     <a href="${report.url}">${report.agency} · ${report.title}</a>
     <small>Released ${report.date} · Covers ${report.period}</small>
     <p>${report.description}</p>
   </section>`).join('')
 const payroll = feed.series.PAYEMS.observations
 const [month, jobs] = payroll.at(-1)
 const change = Math.round((jobs - payroll.at(-2)[1]) * 1000)
 const [joblessMonth, unemployment] = feed.series.UNRATE.observations.at(-1)
 const periodLabel = iso => new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(iso+'T00:00:00Z'))
 return `<section class="panel"><h2>Latest labor readings</h2>
   <p>In ${periodLabel(month)}, employers ${change === 0 ? 'reported no net change in payrolls' : (change > 0 ? 'added ' : 'shed ')+Math.abs(change).toLocaleString('en-US')+' jobs compared with the prior month'}. The unemployment rate for ${periodLabel(joblessMonth)} was ${unemployment.toFixed(1)}%.</p>
   <p>Calculated from the latest seasonally adjusted readings, including revisions. <a href="https://www.bls.gov/news.release/empsit.htm">Latest BLS employment report and release date</a></p></section>
   <section class="panel"><h2>Archived report summaries</h2>
   <p>Each figure below comes from the dated release linked on its card.</p>
   <div class="reports">${rows}</div></section>
   ${treasuryBreakdown()}${snapshot(8)}`
}
const shortDate = new Intl.DateTimeFormat('en-US', {month:'short', day:'numeric', timeZone:'UTC'})
function displayDate(iso) {
 return shortDate.format(new Date(iso + 'T00:00:00Z'))
}
function breakdownRows() {
 const latest = treasuryObservations.at(-1)[0]
 const target = new Date(latest + 'T00:00:00Z')
 target.setUTCMonth(target.getUTCMonth() - 1)
 const cutoff = target.toISOString().slice(0,10)
 const start = treasuryObservations.findLastIndex(row => row[0] <= cutoff)
 return treasuryObservations.slice(Math.max(start, 0))
}
function treasuryBreakdown() {
 return `<section class="panel rate-comparison">
 <div class="row"><h2>What moved the 10-year Treasury yield?</h2><span class="tag">FRED · Dated snapshot</span></div>
 <p>The upper line shows the ordinary Treasury yield. The lower line shows the real yield on inflation-protected Treasuries (TIPS). The shaded distance between them measures inflation compensation.</p>
 <h3>Past month</h3>
 <p><span style="color:var(--ink)">━ Treasury yield</span> &nbsp; <span style="color:var(--gold)">━ Real yield</span> &nbsp; ▧ Inflation compensation</p>
 <div class="chart" id="treasury-breakdown-chart"></div>
 <p id="breakdown-reading"></p>
 <p id="breakdown-shape"></p>
 <details><summary>View daily observations</summary><table><thead><tr><th>Observation date</th><th>Treasury</th><th>Real yield</th><th>Inflation compensation</th></tr></thead><tbody id="breakdown-table"></tbody></table></details>
 <details><summary>Sources and interpretation</summary><p>Both yields have a 10-year maturity. Subtracting the real yield from the ordinary Treasury yield gives the breakeven inflation rate. It reflects expected inflation, the price of inflation risk, and differences in bond liquidity. Each point represents a day with both readings. One basis point equals 0.01 percentage point.</p><p>Federal Reserve H.15 via FRED · <a href="https://fred.stlouisfed.org/series/DGS10">Treasury yield</a> · <a href="https://fred.stlouisfed.org/series/DFII10">TIPS yield</a> · <a href="https://fred.stlouisfed.org/series/T10YIE">Breakeven inflation</a></p></details></section>`
}
function describeMove(delta) {
 if (!delta) return 'was unchanged'
 return (delta > 0 ? 'rose ' : 'fell ') + Math.abs(delta) + (Math.abs(delta) === 1 ? ' basis point' : ' basis points')
}
function drawTreasuryBreakdown() {
 const el = $('#treasury-breakdown-chart')
 if (!el) return
 const rows = breakdownRows()
 const dates = rows.map(row => displayDate(row[0]))
 const nominal = rows.map(row => row[1])
 const real = rows.map(row => row[2])
 const last = rows.length - 1
 const nominalMove = Math.round((nominal[last]-nominal[0])*100)
 const realMove = Math.round((real[last]-real[0])*100)
 const percent = value => value.toFixed(2) + '%'
 const gap = i => percent(nominal[i] - real[i])
 plot(el,[nominal,real],dates,percent,'var(--ink)',{
   band:true, ticks: rows.length > 2 ? [0, Math.floor(last/2), last] : [0,last],
   tooltip:i => `${dates[i]} · Treasury ${percent(nominal[i])} · Real ${percent(real[i])} · Gap ${gap(i)}`
 })
 $('#breakdown-reading').textContent = `${dates[0]}–${dates[last]}, ${rows.at(-1)[0].slice(0,4)} · The 10-year yield ${describeMove(nominalMove)}. The real yield ${describeMove(realMove)}, and inflation compensation ${describeMove(nominalMove-realMove)}.`
 const high = nominal.indexOf(Math.max(...nominal))
 const low = nominal.indexOf(Math.min(...nominal))
 const first = Math.min(high, low)
 const second = Math.max(high, low)
 const swing = Math.round((nominal[second] - nominal[first]) * 100)
 $('#breakdown-shape').textContent = swing === 0
   ? 'The Treasury yield held steady throughout the month.'
   : `Within the month, the Treasury yield ${describeMove(swing)} from ${percent(nominal[first])} on ${dates[first]} to ${percent(nominal[second])} on ${dates[second]}.`
 $('#breakdown-table').innerHTML = rows.map((row,i)=>`<tr><td>${row[0]}</td><td>${percent(nominal[i])}</td><td>${percent(real[i])}</td><td>${gap(i)}</td></tr>`).join('')
}
function simulate(n){
 $('#move').textContent=sign(n)+Math.abs(n)+' basis points'
 $('#result').innerHTML=pair('Interest on reserves',(overnight[2]+n/100).toFixed(2)+'%')+pair('Overnight borrowing rate',(overnight[1]+n/100).toFixed(2)+'%')+'<p>'+(n?'If both rates move by the full amount, borrowing overnight becomes '+(n>0?'more expensive. This can slow spending and ease inflation pressure.':'cheaper. That may encourage borrowing and spending.'):'Both rates stay at their starting values.')+' The 10-year yield could move either way depending on the inflation outlook and how much investors anticipated.</p>'
}
function sim(){return '<section class="panel"><h2>What if the Fed changes rates?</h2><p>Starting rates as of '+overnight[0]+'. Assume that interest on reserves and overnight borrowing costs move together. Actual market rates can respond differently.</p><label for="slider">Change in policy rate &nbsp; <b id="move"></b></label><input id="slider" type="range" min="-100" max="100" step="25" value="25" oninput="simulate(+this.value)"><div class="row"><small>−1 percentage point</small><small>+1 percentage point</small></div><div class="section" id="result"></div></section>'}
function library(){return '<section class="panel"><input type="search" placeholder="Search terms and explanations" aria-label="Search terms" oninput="filterTerms(this.value)">'+markets.map((m,i)=>'<details><summary>'+m.name+'</summary><p>'+m.notes.join(' ')+'</p><button class="primary" onclick="detail('+i+')">View chart</button></details>').join('')+'<p id="empty" hidden>No matching terms. Try “yield” or “oil”.</p></section>'+sourcesPanel()}
function filterTerms(term){document.querySelectorAll('main > section:first-child details').forEach(el=>el.hidden=!el.textContent.toLowerCase().includes(term.toLowerCase()));$('#empty').hidden=!!$('main > section:first-child details:not([hidden])')}
function render(){
 page=Object.hasOwn(pages,location.hash.slice(1))?location.hash.slice(1):'brief'
 document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('active',a.hash==='#'+page))
 main.innerHTML='<div class="heading"><h1>'+pages[page]+'</h1><span class="tag"><svg width="15" height="15" viewBox="0 0 16 16" stroke="currentColor" fill="none"><circle cx="8" cy="8" r="7"/><path d="M8 7v5M8 4v1" stroke-width="1.6"/></svg>'+(page==='sim'?'Hypothetical scenario':'Published observations')+'</span></div>'+({brief:home,rates:ratePage,economy,analysis:researchPage,sim,library})[page]()
 if(page==='sim')simulate(25)
 draw()
}
window.onhashchange=()=>{modal.close();if(feed)render();scrollTo(0,0)}
startWatchfloor()
