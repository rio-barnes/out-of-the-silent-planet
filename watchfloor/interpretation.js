// Each rule compares two consecutive observations available for both series.
function curveReading(previous, latest) {
  const shortMove = Math.round((latest[1] - previous[1]) * 100)
  const longMove = Math.round((latest[2] - previous[2]) * 100)
  const gapMove = longMove - shortMove
  const spread = Math.round((latest[2] - latest[1]) * 100)
  return {
    title: gapMove > 0 ? 'The yield curve steepened' : gapMove < 0 ? 'The yield curve flattened' : 'The yield curve kept its slope',
    reading: `The 2-year yield ${describeMove(shortMove)} and the 10-year yield ${describeMove(longMove)}. The 10-year ended ${Math.abs(spread)} bp ${spread < 0 ? 'below' : 'above'} the 2-year.`.replace('ended 0 bp above the 2-year','ended level with the 2-year'),
    meaning: gapMove === 0 ? 'The two maturities moved in step.' : Math.abs(shortMove) > Math.abs(longMove) ? 'The larger move came at the short end, where changes in the expected Fed policy path can have more influence.' : Math.abs(longMove) > Math.abs(shortMove) ? 'The larger move came at the long end, where both the real yield and inflation compensation can change.' : 'The two yields moved in opposite directions by equal amounts.',
    watch: 'Check the monthly 10-year breakdown to see how real yields and inflation compensation contributed.',
    rule: 'Subtract the 2-year yield from the 10-year yield on each date. A rising difference means steepening. A falling difference means flattening.'
  }
}
function fundingReading(previous, latest) {
  const gap = row => Math.round((row[1] - row[2]) * 100)
  const spread = gap(latest)
  return {
    title: spread === 0 ? 'Overnight borrowing matched the reserve rate' : `Overnight borrowing cost ${Math.abs(spread)} bp ${spread > 0 ? 'more' : 'less'} than the reserve rate`,
    reading: `SOFR was ${latest[1].toFixed(2)}% and IORB was ${latest[2].toFixed(2)}%. The difference ${describeMove(spread-gap(previous))}.`,
    meaning: spread > 0 ? 'Cash borrowers using Treasury collateral paid a premium over the rate eligible banks earned on reserves. Demand for cash is one possible explanation.' : spread < 0 ? 'Borrowers could raise cash against Treasuries below the rate eligible banks earned on reserves. Access to reserve accounts and the cost of intermediating can help explain the gap.' : 'At the reported precision, the typical rate paid to borrow against Treasuries equaled the rate eligible banks earned on reserves.',
    watch: 'Watch whether a premium persists over several sessions or fades after a single day.',
    rule: 'Subtract IORB from SOFR on the same effective date. A positive difference is a premium to the reserve rate.'
  }
}
function equityReading(previous, latest) {
  const equity = (latest[1]/previous[1]-1)*100
  const volatility = Math.round((latest[2]-previous[2])*100)/100
  const direction = value => value===0?'held steady':value>0?'rose':'fell'
  const meaning = volatility===0 ? 'Options prices implied broadly steady volatility over the coming month.' : `Options prices implied ${volatility>0?'larger':'smaller'} swings over the coming month, even as the stock index ${direction(equity)}.`
  return {
    title: `Stocks ${direction(equity)} and expected volatility ${direction(volatility)}`,
    reading: `The S&P 500 moved ${equity>=0?'+':''}${equity.toFixed(2)}%. The VIX moved ${volatility>=0?'+':''}${volatility.toFixed(2)} points to ${latest[2].toFixed(2)}.`,
    meaning, watch: 'Compare S&P 500 and VIX changes in Market Analysis to see how closely they have moved over a longer window.',
    rule: 'Calculate the percentage change in the S&P 500 and the point change in the VIX between the same two closes. The VIX measures the size of expected swings in either direction.'
  }
}
function interpretationPanel() {
  const groups = [
    ['Treasury curve',['DGS2','DGS10'],curveReading,'#economy'],
    ['Overnight funding',['SOFR','IORB'],fundingReading,'#rates'],

  ]
  const cards = groups.map(([label,ids,interpret,target])=>{
    const rows=aligned(ids).slice(-2)
    if(rows.length<2) return `<section class="panel"><h3>${label}</h3><p>Two shared observation dates are needed for this comparison.</p></section>`
    const [previous,latest]=rows
    const item=interpret(previous,latest)
    const sources=ids.map(id=>`<a href="${feed.series[id].source}">${id}</a>`).join(' · ')
    return `<section class="panel"><small>${label} · ${latest[0]}</small><h3>${item.title}</h3><p>${item.reading}</p>
      <details><summary>Interpretation and next check</summary><p>${item.meaning}</p><p>${item.watch} <a href="${target}">Explore</a></p></details>
      <details><summary>Dates, rule, and sources</summary><p>${previous[0]} to ${latest[0]}. ${item.rule}</p>${sources}</details></section>`
  })
  return '<section class="interpretation"><h2>What the moves mean</h2><div>'+cards.join('')+'<section class="panel"><h3>Stocks and volatility</h3><p>View the S&amp;P 500 at its source, then compare the move with the VIX reading in the market snapshot.</p><a href="https://fred.stlouisfed.org/series/SP500">S&amp;P 500 on FRED</a></section>'+'</div></section>'
}
