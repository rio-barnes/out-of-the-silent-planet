let feed, treasuryObservations, curveDates, rates, overnight, brief, leadTitle
const curve = ['1M','3M','1Y','2Y','5Y','10Y','30Y']
function aligned(ids) {
 const maps = ids.map(id => new Map(feed.series[id].observations))
 return [...maps[0].keys()].filter(date => maps.every(map => map.has(date)))
   .map(date => [date, ...maps.map(map => map.get(date))])
}
function cutoffDate(iso, windowIndex) {
 const date = new Date(iso+'T00:00:00Z')
 if(windowIndex===1) date.setUTCDate(date.getUTCDate()-7)
 else {
   const day=date.getUTCDate()
   date.setUTCDate(1)
   date.setUTCMonth(date.getUTCMonth()-(windowIndex===2?1:12))
   const end=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate()
   date.setUTCDate(Math.min(day,end))
 }
 return date.toISOString().slice(0,10)
}
function marketWindow(index) {
 const market=markets[index], all=feed.series[market.id].observations, latest=all.at(-1)
 const start=period===0 ? all.length-2 : all.findLastIndex(([day])=>day<=cutoffDate(latest[0],period))
 const rows=start<0?[]:all.slice(start)
 const values=rows.map(row=>row[1])
 const move=latest[1]-(values[0]??latest[1])
 let delta=move
 if(market.change==='bp') delta=Math.round(move*100)
 if(market.change==='%') delta=move/values[0]*100
 const formatted=Number.isInteger(delta)?Math.abs(delta):Math.abs(delta).toFixed(2)
 return {values,rows,latest,delta:rows.length>1?sign(delta)+formatted+' '+market.change:'History unavailable',
   color:move>0?'var(--up)':move<0?'var(--down)':'var(--sub)'}
}
function prepareFeed(data) {
 feed=data
 treasuryObservations=aligned(['DGS10','DFII10'])
 const history=aligned(['DGS1MO','DGS3MO','DGS1','DGS2','DGS5','DGS10','DGS30'])
 const latest=history.at(-1),prior=history.at(-2),month=history.findLast(row=>row[0]<=cutoffDate(latest[0],2))
 const comparisons=[latest,prior,month]
 curveDates=comparisons.map(row=>row[0])
 rates=comparisons.map(row=>row.slice(1))
 overnight=aligned(['SOFR','IORB']).at(-1)
 const [date,yieldNow,realNow]=treasuryObservations.at(-1)
 const [,yieldBefore,realBefore]=treasuryObservations.at(-2)
 const nominal=Math.round((yieldNow-yieldBefore)*100),real=Math.round((realNow-realBefore)*100)
 leadTitle='The 10-year Treasury yield '+describeMove(nominal)
 brief=[
   'On '+displayDate(date)+', the 10-year Treasury closed at '+yieldNow.toFixed(2)+'%. The inflation-adjusted yield '+describeMove(real)+'.',
   'The ordinary Treasury pays fixed dollars. The inflation-protected Treasury adjusts its principal for changes in consumer prices. The gap between their yields '+describeMove(nominal-real)+' over the latest shared observation interval.',
   'The total change of '+nominal+' bp equals the real-yield change ('+real+' bp) plus the change in inflation compensation ('+(nominal-real)+' bp). The latter also reflects inflation risk and differences in bond liquidity.'
 ]
}
function sourcesPanel() {
 return '<section class="panel"><h2>Data sources</h2><p>Snapshot collected for '+feed.asOf+'. Each series lists its latest observation and publication frequency.</p><details><summary>View all series</summary>'+
 Object.entries(feed.series).map(([id,s])=>pair('<a href="'+s.source+'">'+s.name+' ('+id+')</a>',s.observations.at(-1)[1].toLocaleString('en-US')+' '+s.unit+'<br><small>'+s.observations.at(-1)[0]+' · '+s.frequency+' · '+(s.refreshStatus||'Checked')+'</small>')).join('')+
 '</details><p><a download href="watchfloor.json">Download observations (JSON)</a> · <a download href="downloads/collect_watchfloor.py">Download Python collector</a></p></section>'
}
async function startWatchfloor() {
 try {
   const response=await fetch('watchfloor.json',{cache:'no-cache'})
   if(!response.ok) throw new Error('Snapshot unavailable')
   prepareFeed(await response.json())
   document.querySelector('.tools span').textContent='Data checked · '+new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/New_York',timeZoneName:'short'}).format(new Date(feed.builtAt))
   render()
 } catch {
   main.innerHTML='<section class="panel"><h2>Data could not load</h2><p>Please reload to retrieve the published snapshot.</p></section>'
 }
}
