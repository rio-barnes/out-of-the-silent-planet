'use strict';

const byId = id => document.getElementById(id);
const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const money = value => dollars.format(value);
const assumptions = {
  financing: 'conventional', years: 7, term: 30, down: 20, closing: 3, selling: 6,
  tax: 1.1, insurance: 1800, maintenance: 1, hoa: 0, utilities: 100, pmi: 0.5,
  renterInsurance: 20, rentFees: 0, repairs: 0, appreciation: 3, rentGrowth: 3,
  expenseGrowth: 2.5, invest: 5, savingsShare: 100, shock: 0, shockYear: 3
};

function duration(yieldPercent) {
  const halfYield = yieldPercent / 200;
  let price = 0;
  let weightedTime = 0;
  for (let period = 1; period <= 20; period++) {
    const cashFlow = period === 20 ? 1020 : 20;
    const presentValue = cashFlow / (1 + halfYield) ** period;
    price += presentValue;
    weightedTime += period / 2 * presentValue;
  }
  return weightedTime / price / (1 + halfYield);
}

function previousMonth(month) {
  const date = new Date(month + '-01T00:00:00Z');
  date.setUTCMonth(date.getUTCMonth() - 1);
  return date.toISOString().slice(0, 7);
}

function advantage(row, rate = row.mortgage) {
  const result = HousingModel.calculate({
    ...assumptions, price: row.price, rent: row.rent, rate, deposit: row.rent
  }, assumptions.years).selected;
  return result.rent - result.buy;
}

function replay(treasury, snapshot, market) {
  const prices = new Map(market.home.map(([date, value]) => [date.slice(0, 7), value]));
  const rents = new Map(market.rent.map(([date, value]) => [date.slice(0, 7), value]));
  const rows = [];
  for (const row of treasury) {
    if (row.month >= snapshot.retrieved.slice(0, 7)) continue;
    const housingMonth = previousMonth(row.month);
    const price = prices.get(housingMonth);
    const rent = rents.get(housingMonth);
    const rate = snapshot.rates.findLast(([date]) => date.slice(0, 7) === row.month);
    if (!(price > 0 && rent > 0 && rate?.[1] > 0)) continue;
    const observation = {...row, housingMonth, price, rent, mortgage: rate[1], mortgageDate: rate[0]};
    observation.advantage = advantage(observation);
    rows.push(observation);
  }
  return rows;
}

function bounds(values) {
  const low = Math.min(...values);
  const high = Math.max(...values);
  const pad = (high - low || 1) * 0.09;
  return [low - pad, high + pad];
}

function chart(target, series, options) {
  if (!series[0].points.length) {
    byId(target).textContent = 'Insufficient overlapping observations.';
    return;
  }
  const width = 920, height = 300, left = 92, right = 828, top = 43, bottom = 242;
  const domain = bounds(series.flatMap(s => s.points.map(p => p[0])));
  const x = value => left + (right - left) * (value - domain[0]) / (domain[1] - domain[0]);
  const scales = series.map(s => bounds(s.points.map(p => p[1]).concat(s.zero ? [0] : [])));
  const y = (value, axis) => bottom - (bottom - top) * (value - scales[axis][0]) / (scales[axis][1] - scales[axis][0]);
  const fmt = (value, axis) => series[axis].format(value);
  let svg = '<svg viewBox="0 0 920 300" role="img" aria-label="' + options.label + '">';
  for (let i = 0; i <= 4; i++) {
    const position = top + (bottom - top) * i / 4;
    svg += '<path d="M'+left+' '+position+'H'+right+'" stroke="#dfe7df"/>';
    const tick = axis => scales[axis][1] - (scales[axis][1] - scales[axis][0]) * i / 4;
    svg += '<text x="'+(left-10)+'" y="'+(position+4)+'" text-anchor="end" fill="'+series[0].color+'">'+fmt(tick(0),0)+'</text>';
    if (options.dual) svg += '<text x="'+(right+10)+'" y="'+(position+4)+'" fill="'+series[1].color+'">'+fmt(tick(1),1)+'</text>';
  }
  if (series[0].zero) svg += '<path d="M'+left+' '+y(0,0)+'H'+right+'" stroke="#87998b" stroke-dasharray="4 4"/>';
  const ticks = options.time ? series[0].points.filter(([date], i) => i === 0 || (new Date(date).getUTCMonth() === 0 && i >= 7)).map(p => p[0]) : Array.from({length:5}, (_,i) => domain[0] + (domain[1]-domain[0])*i/4);
  for (const value of ticks) svg += '<text x="'+x(value)+'" y="267" text-anchor="middle" fill="currentColor">'+(options.time ? new Date(value).getUTCFullYear() : value.toFixed(2))+'</text>';
  svg += '<text x="'+left+'" y="25" fill="'+series[0].color+'">'+options.left+'</text>';
  if (options.dual) svg += '<text x="'+right+'" y="25" text-anchor="end" fill="'+series[1].color+'">'+options.right+'</text>';
  if (options.x) svg += '<text x="460" y="291" text-anchor="middle" fill="currentColor">'+options.x+'</text>';
  for (const [i, s] of series.entries()) {
    const axis = options.dual ? i : 0;
    if (!s.scatter) svg += '<polyline fill="none" stroke="'+s.color+'" stroke-width="2.5" points="'+s.points.map(([a,b]) => x(a)+','+y(b,axis)).join(' ')+'"/>';
    for (const [a,b,label] of s.points) {
      if (label) svg += '<circle cx="'+x(a)+'" cy="'+y(b,axis)+'" r="'+(s.scatter ? 3.5 : 5)+'" fill="'+(s.scatter ? s.color : 'transparent')+'"><title>'+label+': '+s.format(b)+'</title></circle>';
    }
  }
  svg += '</svg>';
  byId(target).innerHTML = svg + '<div class="research-legend">'+series.map(s => '<span style="--series:'+s.color+'">'+s.label+'</span>').join('')+'</div>';
}

const green = '#256553';
const copper = '#9b4d21';
const pp = x => x.toFixed(2) + ' pp';
const timePoints = (rows, field) => rows.map(row => [Date.parse(row.month+'-01'), row[field], row.month]);
const signed = (number, digits = 0) => (number >= 0 ? '+' : '−') + Math.abs(number).toFixed(digits);

function fit(rows) {
  const pairs = [];
  for (let i = 1; i < rows.length; i++) {
    const current = rows[i], prior = rows[i-1];
    if (previousMonth(current.month) === prior.month) {
      pairs.push([current.premium-prior.premium, current.advantage-prior.advantage, current.month]);
    }
  }
  if (pairs.length < 3) return null;
  const mean = axis => pairs.reduce((sum, pair) => sum+pair[axis],0)/pairs.length;
  const mx = mean(0), my = mean(1);
  const xx = pairs.reduce((sum,[x]) => sum+(x-mx)**2,0);
  const yy = pairs.reduce((sum,[,y]) => sum+(y-my)**2,0);
  if (!xx || !yy) return null;
  const xy = pairs.reduce((sum,[x,y]) => sum+(x-mx)*(y-my),0);
  return {pairs, slope: xy/xx, intercept: my-xy/xx*mx, r2: xy**2/(xx*yy)};
}

function renderWindow(rows) {
  const a = rows.find(row => row.month === byId('research-from').value);
  const b = rows.find(row => row.month === byId('research-to').value);
  if (!a || !b || a.month >= b.month) {
    byId('window-claim').textContent = 'Choose an ending month after the starting month.';
    byId('window-counter').textContent = '';
    return;
  }
  byId('window-claim').textContent = 'In the U.S. conventional mortgage market from '+a.month+' to '+b.month+
    ', the 10-year term premium moved '+signed((b.premium-a.premium)*100)+' bp ('+pp(a.premium)+' to '+pp(b.premium)+
    '). The observed 30-year mortgage rate moved '+signed((b.mortgage-a.mortgage)*100)+' bp ('+a.mortgage.toFixed(2)+'% to '+b.mortgage.toFixed(2)+
    '%). The projected seven-year renter advantage moved from '+money(a.advantage)+' to '+money(b.advantage)+'.';
  const counter = advantage(b, a.mortgage);
  byId('window-counter').textContent = 'At the ending date, keeping the starting mortgage rate would put the renter advantage at '+money(counter)+
    '. The mortgage-rate change accounts for '+money(b.advantage-counter)+' of the difference between those two ending-date projections, with other ending-date inputs held fixed.';
}

async function loadResearch() {
  const [macro, snapshot] = await Promise.all(['treasury-data.json','market-data.json'].map(async file => {
    const response = await fetch(file);
    if (!response.ok) throw new Error(file + ': ' + response.status);
    return response.json();
  }));
  const treasury = macro.map(([month,yield10,premium]) => ({month,yield10,premium,duration:duration(yield10)}));
  chart('treasury-chart', [
    {points:timePoints(treasury,'duration'), color:green, label:'Modified duration', format:x=>x.toFixed(2)+' yr'},
    {points:timePoints(treasury,'premium'), color:copper, label:'10-year term premium',format:pp}
  ], {time:true,dual:true,left:'Modified duration (years)',right:'10-year term premium (pp)',label:'Monthly Treasury duration and term premium history'});
  const marketSelect = byId('research-market');
  for (const market of snapshot.markets) marketSelect.add(new Option(market.name,market.name));
  marketSelect.value = 'United States';
  byId('research-assumptions').textContent = 'Buying and selling costs are 3% and 6% of the purchase and sale prices respectively. Annual property tax is 1.1% of home value, insurance starts at $1,800, maintenance is 1%, and incremental utilities start at $100/month. Renters insurance starts at $20/month, and the refundable deposit equals one month of initial rent. Expense growth is 2.5%. Other optional costs and credits are set to zero.';
  function render() {
    const market = snapshot.markets.find(m => m.name === marketSelect.value);
    const rows = replay(treasury,snapshot,market);
    byId('load-status').textContent = 'Treasury data: '+treasury[0].month+' to '+treasury.at(-1).month+
      (rows.length ? ' · Housing overlap: '+rows[0].month+' to '+rows.at(-1).month : ' · Housing data unavailable for this market');
    chart('housing-chart',[
      {points:timePoints(rows,'advantage'),color:green,label:'Projected renter advantage',format:money,zero:true},
      {points:timePoints(rows,'premium'),color:copper,label:'10-year term premium',format:pp}
    ],{time:true,dual:true,left:'Renter advantage ($)',right:'10-year term premium (pp)',label:'Historical projected renter advantage and term premium'});
    for (const [id,preferred,fallback] of [['research-from','2024-09',0],['research-to','2025-01',rows.length-1]]) {
      const select = byId(id);
      const prior = select.value;
      select.replaceChildren(...rows.map(row => new Option(row.month,row.month)));
      select.value = rows.some(row=>row.month===prior) ? prior : rows.some(row=>row.month===preferred) ? preferred : rows[fallback]?.month || '';
      select.onchange = () => renderWindow(rows);
    }
    renderWindow(rows);
    const model = fit(rows);
    byId('fit-summary').textContent = model ? 'Slope '+money(model.slope)+' per percentage point · R² '+model.r2.toFixed(3)+' · '+model.pairs.length+' monthly changes' : 'Insufficient variation or observations for a fit.';
    if (model) {
      const limits = [Math.min(...model.pairs.map(p=>p[0])),Math.max(...model.pairs.map(p=>p[0]))];
      chart('fit-chart',[
        {points:model.pairs,color:green,label:'Monthly changes',format:money,scatter:true},
        {points:limits.map(x=>[x,model.intercept+model.slope*x]),color:copper,label:'Fitted line',format:money}
      ],{left:'Change in renter advantage ($)',x:'Change in 10-year term premium (percentage points)',label:'Scatterplot with fitted line for monthly changes'});
    } else byId('fit-chart').replaceChildren();
    byId('research-export').onclick = () => {
      const header = 'month,treasury_yield_pct,term_premium_pp,modified_duration_years,housing_observation_month,home_value,rent,mortgage_observation_date,mortgage_rate_pct,renter_advantage';
      const housing = new Map(rows.map(row=>[row.month,row]));
      const lines = treasury.map(row=>{
        const h = housing.get(row.month);
        return [row.month,row.yield10,row.premium,row.duration,h?.housingMonth,h?.price,h?.rent,h?.mortgageDate,h?.mortgage,h?.advantage].join(',');
      });
      const url = URL.createObjectURL(new Blob([[header,...lines].join('\n')],{type:'text/csv'}));
      const link = document.createElement('a');
      link.href=url; link.download='housing-compass-ps3.csv'; link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    };
  }
  marketSelect.onchange = render;
  render();
}

loadResearch().catch(error => {
  console.error(error);
  byId('load-status').textContent = 'The historical data could not load. Refresh the page to retry.';
});
