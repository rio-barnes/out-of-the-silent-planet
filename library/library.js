'use strict';
const view = document.querySelector('#view');
const epoch = Date.UTC(2026,11,13);
const dayMs = 86400000;
const eastern = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'});
const dateLabel = day => new Date(epoch+day*dayMs).toLocaleDateString('en-US',{
  weekday:'short',month:'short',day:'numeric',year:'numeric',timeZone:'UTC'
});
const today = () => Math.max(0,(Date.parse(eastern.format(new Date()))-epoch)/dayMs);
let day = today();

// Keep existing records in order. Add a new era on a round boundary
// when expanding the catalog so earlier dates keep their original draw.
const eras = [{start:0,count:27,round:0}];
function shuffle(n,seed){
  const list = Array.from({length:n},(_,i)=>i);
  for(let i=n-1;i>0;i--){
    seed = (Math.imul(1664525,seed)+1013904223)>>>0;
    const j = Math.floor(seed/4294967296*(i+1));
    [list[i],list[j]]=[list[j],list[i]];
  }
  return list;
}
function draw(d){
  const era = eras.filter(e=>e.start<=d).pop();
  const n=era.count, round=era.round+Math.floor((d-era.start)/n);
  const order = r=>shuffle(n,Math.imul(r+19,2654435761));
  const deck=order(round);
  if(round && deck[0]===order(round-1)[n-1]) [deck[0],deck[1]]=[deck[1],deck[0]];
  const id=deck[(d-era.start)%n];
  const pool=shuffle(6,Math.imul(id+11,2246822519)+Math.imul(round>>1,3266489917));
  const half=round%2*3;
  return {id,book:books[id],questions:pool.slice(half,half+3),focus:pool[3-half]};
}
const key=(d,q)=>'silent.library.v1.'+d+'.'+q;
const memory=new Map();
let temporary=false;
function read(k){
  if(memory.has(k)) return memory.get(k);
  try{return localStorage.getItem(k)||''}catch{return ''}
}
function save(k,value){
  memory.set(k,value);
  try{localStorage.setItem(k,value)}catch{
    temporary=true;
    document.querySelector('#notice').textContent=notice();
  }
}
function notice(){
  return temporary?'Storage unavailable. Notes will disappear when you reload.':'Optional notes save only in this browser. Clearing site data removes them.';
}
function profile(b){
  return `<p>${b.summary}</p><p><b>People</b> · ${b.people}</p><p><b>Remember</b> · ${b.retain}</p>`;
}
function review(d){
  const {book:b,focus,questions}=draw(d);
  const [topic,detail]=b.questions[focus];
  const done=key(d,'done');
  view.innerHTML=`<div class="meta"><span class="label">${d===day?'Book of the day':'Past review'}</span>${dateLabel(d)}</div>
    <h2>${b.title}</h2><p class="byline">${b.author} · ${b.genre}</p>
    <aside><div class="label">In focus</div><h3>${topic}</h3><p>${detail}</p></aside>
    <div class="bar"><h3>From memory</h3><span class="small" id="count" aria-live="polite"></span></div>
    <p class="small" id="notice" role="status">${notice()}</p>
    ${questions.map((q,i)=>`<article class="q"><span class="label">0${i+1}</span><div>
      <p id="q${i}">${b.questions[q][0]}</p>
      <textarea rows="1" aria-labelledby="q${i}" placeholder="Your answer (optional)" data-q="${q}"></textarea>
      <details class="answer"><summary>Show answer</summary><p>${b.questions[q][1]}</p></details>
    </div></article>`).join('')}
    <div class="bar"><button class="primary" id="finish" aria-pressed="${!!read(done)}"></button>
    <a class="small" href="#archive">Review archive →</a></div>
    <details class="entry"><summary>Book notes</summary>${profile(b)}</details>`;
  for(const field of view.querySelectorAll('textarea')){
    const k=key(d,field.dataset.q);
    const grow=()=>{field.style.height='auto';field.style.height=field.scrollHeight+3+'px'};
    field.value=read(k);grow();
    field.oninput=()=>{grow();save(k,field.value)};
  }
  function count(){
    view.querySelector('#count').textContent=view.querySelectorAll('.answer[open]').length+' of 3 revealed';
  }
  count();
  for(const item of view.querySelectorAll('.answer')) item.ontoggle=()=>{
    item.querySelector('summary').textContent=item.open?'Hide answer':'Show answer';count();
  };
  const finish=view.querySelector('#finish');
  function status(){
    finish.textContent=read(done)?'✓ Reviewed · Undo':'Mark as reviewed';
    finish.setAttribute('aria-pressed',!!read(done));
  }
  status();
  finish.onclick=()=>{save(done,read(done)?'':'1');status()};
}
function browse(archive){
  const title=archive?'Review archive':'All books';
  view.innerHTML=`<h2>${title}</h2><p class="small">${archive?'Every daily selection since Dec 13, 2026, including missed days. Open a review to see its questions and answers.':'Select a title for its summary, people and key ideas.'}</p>
    <input type="search" aria-label="Search ${title}" placeholder="${archive?'Search dates, books or questions':'Search titles, authors or people'}">
    <p class="small" role="status"></p><div id="results"></div>`;
  const search=view.querySelector('input');
  const normalize=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’']/g,'');
  const rows=archive?Array.from({length:day+1},(_,i)=>{
    const d=day-i,{book:b,questions}=draw(d);
    return {terms:[dateLabel(d),b.title,b.author,...questions.map(q=>b.questions[q].join(' '))].join(' '),
      html:`<article><div class="meta">${dateLabel(d)}${read(key(d,'done'))?' · ✓ Reviewed':''}</div><h3><a href="#day-${d}">${b.title}</a></h3><div class="small">${b.questions[questions[0]][0]}</div></article>`};
  }):[...books].sort((a,b)=>a.title.localeCompare(b.title)).map(b=>({
    terms:[b.title,b.author,b.people,b.summary,b.genre,b.retain].join(' '),
    html:`<details class="entry"><summary>${b.title}<span class="small">${b.author} · ${b.genre}</span></summary>${profile(b)}</details>`
  }));
  search.oninput=()=>{
    const term=normalize(search.value.trim());
    const hits=rows.filter(r=>normalize(r.terms).includes(term));
    view.querySelector('[role=status]').textContent=hits.length+' of '+rows.length+(archive?' daily reviews':' titles');
    view.querySelector('#results').innerHTML=hits.map(r=>r.html).join('')||'<p>No matches. Try another search.</p>';
  };
  search.oninput();
}
function render(){
  const hash=location.hash.slice(1);
  const match=/^day-(\d+)$/.exec(hash);
  const tab=match?'archive':['archive','books'].includes(hash)?hash:'today';
  for(const a of document.querySelectorAll('nav a')){
    if(a.hash==='#'+tab)a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  }
  if(match && +match[1]<=day)review(+match[1]);
  else if(tab==='today')review(day);
  else browse(tab==='archive');
  window.scrollTo(0,0);
}
function rollover(){if(day!==today()){day=today();render()}}
window.addEventListener('hashchange',render);
document.addEventListener('visibilitychange',rollover);
setInterval(rollover,30000);
render();
