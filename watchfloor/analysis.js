const researchSeries = {
  DGS2:'2-year Treasury', DGS10:'10-year Treasury', DFII10:'10-year real yield',
  SOFR:'SOFR', DGS3MO:'3-month Treasury', DCOILWTICO:'WTI oil', VIXCLS:'VIX'
}
const researchState = { first:'DGS2', second:'DGS10', intervals:63, view:'moves', spread:'funding' }
const average = values => values.reduce((sum,value) => sum+value,0)/values.length
function standardized(values) {
  const mean = average(values)
  const deviation = Math.sqrt(average(values.map(value => (value-mean)**2)))
  return deviation ? values.map(value => (value-mean)/deviation) : null
}
function correlation(a,b) {
  const x=standardized(a), y=standardized(b)
  return x && y ? Math.max(-1,Math.min(1,average(x.map((value,i)=>value*y[i])))) : null
}
function intervalMove(id,before,after) {
  if (['SP500','DCOILWTICO'].includes(id)) return (after/before-1)*100
  return (after-before)*(id==='VIXCLS'?1:100)
}
function moveUnit(id) {
  return ['SP500','DCOILWTICO'].includes(id)?'%':id==='VIXCLS'?' points':' bp'
}
function choices(options,selected) {
  return Object.entries(options).map(([value,label])=>`<option value="${value}" ${String(selected)===value?'selected':''}>${label}</option>`).join('')
}
function researchSelect(label,key,options) {
  return `<label>${label}<select onchange="researchState['${key}']=this.value;drawResearch()">${choices(options,researchState[key])}</select></label>`
}
function researchPage() {
  return `<section class="panel"><h2>Which markets move together?</h2>
  <p>Compare changes between successive shared observation dates. Select two markets and a lookback.</p>
  <div class="research-inputs">${researchSelect('First market','first',researchSeries)}${researchSelect('Second market','second',researchSeries)}${researchSelect('Lookback','intervals',{21:'21 intervals',63:'63 intervals',252:'252 intervals'})}${researchSelect('Chart','view',{moves:'Compare moves',rolling:'Rolling correlation'})}</div>
  <p id="comparison-reading"></p><div class="chart" id="research-chart"></div><small id="research-note"></small>
  <details><summary>How to read this chart</summary><p>The comparison expresses each change in standard deviations from its own average over the selected sample. Hover or tap for the original units. The rolling chart calculates the correlation of the last 20 paired changes at each point. A value near +1 indicates a strong positive relationship, near −1 a strong inverse relationship, and near zero little linear relationship. Correlation alone cannot establish cause.</p></details></section>
  <div class="columns"><section class="panel"><h2>How unusual is the spread?</h2>
  <div class="research-inputs">${researchSelect('Spread','spread',{funding:'SOFR minus IORB',curve:'10-year minus 2-year Treasury'})}</div><p id="spread-reading"></p><small id="spread-history"></small></section>
  <section class="panel"><h2>What would a yield change do to a bond?</h2><p>Model a $1,000 Treasury issued at par. Its fixed coupon equals the latest published yield for the selected maturity.</p>
  <div class="research-inputs"><label>Maturity<select id="bond-years" onchange="drawBond()"><option>2</option><option>5</option><option selected>10</option><option>30</option></select></label>
  <label>Yield change (bp)<input type="number" id="bond-shift" min="-300" max="300" step="1" value="25" oninput="drawBond()"></label></div><p id="bond-reading"></p><small id="bond-method"></small></section></div>`
}
function drawResearch() {
  const el=$('#research-chart')
  if (!el) return
  const {first,second,intervals,view,spread}=researchState
  const all=aligned([first,second])
  const rows=all.slice(-Number(intervals)-1)
  const changes=rows.slice(1).map((row,i)=>[row[0],intervalMove(first,rows[i][1],row[1]),intervalMove(second,rows[i][2],row[2])])
  const a=changes.map(row=>row[1]), b=changes.map(row=>row[2])
  const r=changes.length>1?correlation(a,b):null
  el.innerHTML=''
  el.onpointerdown=el.onpointermove=el.onpointerleave=null
  $('#research-note').textContent=''
  if (first===second || r===null) {
    $('#comparison-reading').textContent=first===second?'Choose two different markets.':'Correlation requires variation in both series and at least two paired changes.'
  } else {
    $('#comparison-reading').textContent=`${rows[0][0]} to ${rows.at(-1)[0]} · ${changes.length} paired changes · Correlation ${r.toFixed(2)}. ${researchSeries[first]} and ${researchSeries[second]} showed ${Math.abs(r)<0.2?'little linear relationship':r>0?'a positive relationship':'an inverse relationship'} over this sample.`
    let dates=changes.map(row=>row[0]), lines, tip
    if(view==='moves') {
      lines=[standardized(a),standardized(b)]
      tip=i=>dates[i]+' · '+researchSeries[first]+' '+a[i].toFixed(2)+moveUnit(first)+' · '+researchSeries[second]+' '+b[i].toFixed(2)+moveUnit(second)
      $('#research-note').innerHTML='<span style="color:var(--ink)">━ '+researchSeries[first]+'</span> &nbsp; <span style="color:var(--gold)">━ '+researchSeries[second]+'</span> · Standard deviations'
    } else {
      const rolling=dates.slice(19).map((date,i)=>[date,correlation(a.slice(i,i+20),b.slice(i,i+20))])
      if(rolling.length<2 || rolling.some(row=>row[1]===null)) {
        lines=null
        $('#research-note').textContent='This sample has insufficient variation or history for a continuous 20-interval rolling chart.'
      } else {
        dates=rolling.map(row=>row[0]); lines=[rolling.map(row=>row[1])]
        tip=i=>dates[i]+' · Correlation '+lines[0][i].toFixed(2)
        $('#research-note').textContent='Each point uses 20 paired changes through the displayed date.'
      }
    }
    if(lines) plot(el,lines,dates.map(displayDate),value=>value.toFixed(2),'var(--ink)',{ticks:[0,dates.length-1],tooltip:tip})
  }
  const isFunding=spread==='funding'
  const pairs=aligned(isFunding?['SOFR','IORB']:['DGS10','DGS2']).slice(-253)
  const gaps=pairs.map(row=>Math.round((row[1]-row[2])*100))
  const today=gaps.at(-1), previous=gaps.slice(0,-1)
  $('#spread-reading').textContent=`On ${pairs.at(-1)[0]}, the spread was ${today} bp. `+(previous.length>=20?`It was higher than ${previous.filter(gap=>gap<today).length} of the prior ${previous.length} readings and tied with ${previous.filter(gap=>gap===today).length}. Its percentile rank was ${(100*previous.filter(gap=>gap<=today).length/previous.length).toFixed(1)} (share at or below today's spread).`:'The snapshot contains '+previous.length+' earlier paired readings. The historical ranking appears once 20 are available.')
  $('#spread-history').textContent=`Shared dates from ${pairs[0][0]} through ${pairs.at(-1)[0]}. Comparison uses up to 252 previous readings.`
  drawBond()
}
function bondEstimate(years,coupon,shift) {
  const periods=2*years, base=1+coupon/2, shock=shift/10000
  let exact=0, duration=0, convexity=0
  for(let t=1;t<=periods;t++){
    const payment=1000*coupon/2+(t===periods?1000:0)
    const pv=payment/base**t
    exact+=payment/(base+shock/2)**t
    duration+=t*pv/(2*base*1000)
    convexity+=t*(t+1)*pv/(4*base**2*1000)
  }
  return {exact,duration,approx:1000*(1-duration*shock+convexity*shock*shock/2)}
}
function drawBond(){
  const input=$('#bond-shift')
  if(!input) return
  if(input.value==='' || !input.validity.valid){
    $('#bond-reading').textContent='Enter a whole-number change between −300 and +300 basis points.'
    $('#bond-method').textContent=''
    return
  }
  const years=Number($('#bond-years').value)
  const [day,yieldPct]=feed.series['DGS'+years].observations.at(-1)
  const shift=Number(input.value), {exact,duration,approx}=bondEstimate(years,yieldPct/100,shift)
  $('#bond-reading').textContent=`At a yield of ${(yieldPct+shift/100).toFixed(2)}%, the bond is worth $${exact.toFixed(2)}. Its price changes by ${(100*(exact/1000-1)).toFixed(2)}%.`
  $('#bond-method').textContent=`Starting yield ${yieldPct.toFixed(2)}% on ${day}. Modified duration ${duration.toFixed(2)} years. Duration and convexity estimate $${approx.toFixed(2)}. Exact price discounts semiannual payments at the new yield, assuming an immediate shift on a coupon date.`
}
