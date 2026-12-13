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

function shuffle(n,seed){
  const list = Array.from({length:n},(_,i)=>i);
  for(let i=n-1;i>0;i--){
    seed = (Math.imul(1664525,seed)+1013904223)>>>0;
    const j = Math.floor(seed/4294967296*(i+1));
    [list[i],list[j]]=[list[j],list[i]];
  }
  return list;
}
// Additions enter after their save date. Insert at the front of the
// remaining queue, leaving every earlier day's selection untouched.
const originalCount=books.length;
const firstDaySeed=2246822519;
const schedule=[];
let round=0;
function extend(){
  const start=schedule.length;
  const active=books.filter((b,i)=>i<originalCount || b.start<start);
  const queue=shuffle(active.length,Math.imul(round+19,2654435761));
  if(start && queue[0]===schedule[start-1].id) [queue[0],queue[1]]=[queue[1],queue[0]];
  let next=active.length;
  // An addition at the boundary gets a first review before the next shuffle.
  while(queue.length || (books[next] && books[next].start<=schedule.length)){
    if(books[next] && books[next].start<=schedule.length) queue.unshift(next++);
    const id=queue.shift(),book=books[id];
    if(book.firstRound===undefined){book.firstRound=round;book.firstDay=schedule.length}
    const turn=round-book.firstRound;
    const seed=Math.imul(id+11,firstDaySeed);
    const size=book.questions.length;
    const legacy=shuffle(6,seed);
    const pool=shuffle(size,seed+12345);
    // Preserve the launch review, including its existing note keys.
    if(id===5)pool.splice(0,size,...legacy.slice(0,3),...pool.filter(q=>!legacy.slice(0,3).includes(q)));
    const offset=turn*3;
    const questions=[0,1,2].map(i=>pool[(offset+i)%size]);
    const focus=size===3?null:id===5&&!turn?legacy[3]:pool[(offset+size-1)%size];
    schedule.push({id,book,questions,focus});
  }
  round++;
}
function draw(d){
  while(schedule.length<=d)extend();
  return schedule[d];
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
  const [topic,detail]=b.spotlight&&b.firstDay===d?['A detail to revisit',b.spotlight]:b.questions[focus]||(b.spotlight?['A detail to revisit',b.spotlight]:[]);
  const note=q=>key(d,b.start?encodeURIComponent(b.title+'|'+b.author)+'-'+q:q);
  const done=note('done');
  view.innerHTML=`<div class="meta"><span class="label">${d===day?'Book of the day':'Past review'}</span>${dateLabel(d)}</div>
    <h2>${b.title}</h2><p class="byline">${b.author} · ${b.genre}</p>
    ${topic?`<aside><div class="label">In focus</div><h3>${topic}</h3><p>${detail}</p></aside>`:''}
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
    const k=note(field.dataset.q);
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
      html:`<article><div class="meta">${dateLabel(d)}${read(key(d,b.start?encodeURIComponent(b.title+'|'+b.author)+'-done':'done'))?' · ✓ Reviewed':''}</div><h3><a href="#day-${d}">${b.title}</a></h3><div class="small">${b.questions[questions[0]][0]}</div></article>`};
  }):[...books].sort((a,b)=>a.title.localeCompare(b.title)).map(b=>({
    terms:[b.title,b.author,b.people,b.summary,b.genre,b.retain].join(' '),
    html:`<details class="entry"><summary>${b.title}<span class="small">${b.author} · ${b.genre} · ${b.questions.length} questions</span></summary>${profile(b)}</details>`
  }));
  search.oninput=()=>{
    const term=normalize(escapeText(search.value.trim()));
    const hits=rows.filter(r=>normalize(r.terms).includes(term));
    view.querySelector('[role=status]').textContent=hits.length+' of '+rows.length+(archive?' daily reviews':' titles');
    view.querySelector('#results').innerHTML=hits.map(r=>r.html).join('')||'<p>No matches. Try another search.</p>';
  };
  search.oninput();
}
function render(){
  const hash=location.hash.slice(1);
  const match=/^day-(\d+)$/.exec(hash);
  const tab=match?'archive':['archive','books','add'].includes(hash)?hash:'today';
  for(const a of document.querySelectorAll('nav a')){
    if(a.hash==='#'+tab)a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  }
  if(match && +match[1]<=day)review(+match[1]);
  else if(tab==='today')review(day);
  else if(tab==='add')addBook();
  else browse(tab==='archive');
  window.scrollTo(0,0);
}
function rollover(){if(day!==today()){day=today();if(location.hash!=="#add")render()}}
const storageKey='silent.library.additions.v1';
let shared=[],local=[],loadError=false;
const escapeText=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const fields={title:'Title',author:'Author or instructor',summary:'Short summary',people:'Characters, people or key ideas',retain:'What do you want to remember?'};
const signature=b=>[b.title,b.author].map(x=>x.trim().toLowerCase()).join('|');
const builtIn=new Set(books.map(signature));
function validate(list){
  if(!Array.isArray(list))throw Error('Expected a list of books.');
  for(const b of list){
    if(!Number.isSafeInteger(b.start)||b.start<1||!Object.keys(fields).every(k=>typeof b[k]==='string'&&b[k].trim())
      || !Array.isArray(b.questions)||b.questions.length<3||
      !b.questions.every(pair=>Array.isArray(pair)&&pair.length===2&&pair.every(x=>typeof x==='string'&&x.trim())))
      throw Error('Each title needs complete notes, a start day and at least three question and answer pairs.');
  }
  return list;
}
function rebuild(){
  books.length=originalCount;
  schedule.length=round=0;
  const seen=new Set(builtIn);
  for(const b of [...shared,...local].sort((a,b)=>a.start-b.start)){
    if(seen.has(signature(b)))continue;
    seen.add(signature(b));
    const item={start:b.start,genre:shared.includes(b)?'Published':'This browser',questions:b.questions.map(pair=>pair.map(escapeText))};
    for(const k of Object.keys(fields))item[k]=escapeText(b[k]);
    if(typeof b.spotlight==='string')item.spotlight=escapeText(b.spotlight);
    books.push(item);
  }
}
function persist(entries){
  const data=JSON.stringify(validate(entries));
  try{localStorage.setItem(storageKey,data)}
  catch{throw Error('Could not save books. Allow browser storage or free space and try again.')}
  local=entries;
  rebuild();
}
function saveFile(name,data){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}));
  const a=document.createElement('a');
  a.href=url;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),5000);
}
function addBook(){
  view.innerHTML=`<h2>Add a book</h2>
    <p class="small">Save a book or course here. It joins your rotation tomorrow. If you add several, you’ll see one each day.</p>
    <form id="bookform">${Object.entries(fields).map(([k,label],i)=>`<label>${label}${i<2?`<input name="${k}" required maxlength="250">`:`<textarea name="${k}" required rows="2" maxlength="4000"></textarea>`}</label>`).join('')}
    <label>Daily spotlight (optional)<textarea name="spotlight" rows="2" placeholder="A scene or idea separate from your three starter answers"></textarea></label>
    <fieldset><legend>Practice questions</legend>
    <p class="small">Your notes supply three starter prompts about the summary, people and takeaway. Add at least three custom questions to replace the starters. Larger sets last longer.</p>
    <details><summary>Paste a question bank</summary><label>One question and answer per line, separated by a vertical bar
    <textarea rows="5" name="bulk" placeholder="Who helps Edmond in prison? | Abbé Faria"></textarea></label></details>
    <div id="pairs"></div><button type="button" id="more">+ Add question</button></fieldset>
    <p class="small">Saves on this browser only. Clearing site data removes local titles. Use the backup or publishing options below to keep a copy.</p>
    <p role="alert" class="error"></p>
    <button type="submit" class="primary">Save to Library</button></form>
    <details id="transfer"><summary>Back up, restore or publish books</summary></details>`;
  const form=view.querySelector('form');
  const pairs=form.querySelector('#pairs');
  form.querySelector('#more').onclick=()=>{
    const row=document.createElement('article');
    row.innerHTML='<label>Question<input name="prompt" required></label><label>Reference answer<textarea name="solution" required></textarea></label><button type="button">Remove question</button>';
    row.querySelector('button').onclick=()=>row.remove();
    pairs.append(row);
    row.querySelector('input').focus();
  };
  form.onsubmit=e=>{
    e.preventDefault();
    try{
      const data=new FormData(form);
      const b=Object.fromEntries(Object.keys(fields).map(k=>[k,data.get(k).trim()]));
      b.start=today()+1;
      b.spotlight=data.get('spotlight').trim();
      const exists=[...shared,...local].some(x=>signature(x)===signature(b))||builtIn.has(signature(b));
      if(exists)throw Error('This title and author are already in your Library.');
      const custom=data.getAll('prompt').map((q,i)=>[q.trim(),data.getAll('solution')[i].trim()]);
      for(const line of data.get('bulk').split(/\r?\n/)){
        if(!line.trim())continue;
        const pair=line.split('|').map(s=>s.trim());
        if(pair.length!==2 || !pair.every(Boolean))throw Error('Use one question | answer pair on each line.');
        custom.push(pair);
      }
      if(new Set(custom.map(p=>p[0].toLowerCase())).size!==custom.length)throw Error('Use a different prompt for each question.');
      const starters=[['How would you summarize this work?',b.summary],['Which people or ideas are central to the work?',b.people],['What should you remember from this work?',b.retain]];
      b.questions=custom.length>=3?custom:[...custom,...starters];
      persist([...local,b]);
      const first=scheduleDate(books.find(x=>x.title===escapeText(b.title)&&x.author===escapeText(b.author)));
      form.innerHTML=`<aside role="status"><h3>${escapeText(b.title)} saved</h3><p>${b.questions.length} questions · First review ${first}</p><a href="#books">All books</a></aside><button type="button" id="again">Add another book</button>`;
      form.querySelector('#again').onclick=addBook;
      transfer();
      window.scrollTo(0,0);
    }catch(err){form.querySelector('[role=alert]').textContent=err.message}
  };
  transfer();
}
function scheduleDate(book){
  for(let i=book.start;i<=book.start+books.length;i++)if(draw(i).book===book)return dateLabel(i);
  return 'in the next rotation';
}
function transfer(){
  const box=view.querySelector('#transfer');
  const privateBooks=local.filter(b=>!shared.some(s=>signature(s)===signature(b)));
  box.innerHTML=`<summary>Back up, restore or publish books</summary>
    <p class="small">Transfer your added titles and question sets. Your typed practice responses stay private on this device.</p>
    <button id="backup" ${local.length?'':'disabled'}>Download backup</button>
    <label class="small">Restore a backup<input type="file" accept=".json" id="restore"></label>
    <p class="small" role="status"></p>
    ${privateBooks.length&&!loadError?`<h3>Publish through GitHub</h3>
    <p class="small">Select only the titles and study material you want everyone to see. The download includes existing published additions. Refresh this page before exporting if another device has published changes.</p>
    ${privateBooks.map((b,i)=>`<label class="small"><input type="checkbox" value="${i}">${escapeText(b.title)}</label>`).join('')}
    <button id="publish" disabled>Download additions.json</button>
    <p class="small">To publish, <a target="_blank" rel="noopener" href="https://github.com/rio-barnes/out-of-the-silent-planet/upload/main/library">open the GitHub upload page</a> as the repository owner, upload the file named additions.json and commit to main. A download alone keeps it private. The public rotation uses the original start dates.</p>`:''}`;
  box.querySelector('#backup').onclick=()=>saveFile('library-backup.json',local);
  box.querySelector('#restore').onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    const msg=box.querySelector('[role=status]');
    try{
      const incoming=validate(JSON.parse(await file.text()));
      const seen=new Set([...builtIn,...[...shared,...local].map(signature)]);
      const fresh=incoming.filter(b=>{const k=signature(b);if(seen.has(k))return false;seen.add(k);return true});
      persist([...local,...fresh]);
      transfer();
      box.querySelector('[role=status]').textContent=fresh.length+' restored. Existing titles were left alone.';
    }catch(err){msg.textContent='Could not restore this backup. '+err.message}
  };
  const publish=box.querySelector('#publish');
  if(publish){
    const selected=()=>Array.from(box.querySelectorAll('input:checked'),el=>privateBooks[+el.value]);
    box.onchange=()=>{publish.disabled=!selected().length};
    publish.onclick=()=>saveFile('additions.json',[...shared,...selected()]);
  }
}
async function init(){
  try{
    const response=await fetch('additions.json',{cache:'no-cache'});
    if(!response.ok)throw Error();
    shared=validate(await response.json());
  }catch{
    loadError=true;
    document.querySelector('#alert').textContent='Could not load published additions. Refresh before reviewing or publishing.';
  }
  try{local=validate(JSON.parse(localStorage.getItem(storageKey)||'[]'))}
  catch{document.querySelector('#alert').textContent='Could not read local books. Check browser storage.'}
  rebuild();
  render();
}
window.addEventListener('hashchange',render);
document.addEventListener('visibilitychange',rollover);
setInterval(rollover,30000);
init();
