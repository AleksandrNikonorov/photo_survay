'use strict';
const el = id => document.getElementById(id);
const names = ['Сетка','Горизонтально','Вертикально'];
const colors = ['var(--grid)','var(--horizontal)','var(--vertical)'];
const questions = ['Связность серии','Общее впечатление','Концентрация','Лёгкость поиска','Лёгкость запоминания','Умственное усилие','Раздражение'];
const image = (n,set=shownSet) => './photos/'+set+'/'+n+'.jpg';
const setName = id => 'Серия '+id.slice(-1).toUpperCase();
const dateLabel = day => day.split('-').reverse().join('.');
let shownSet='', photoRows=[], preferredSet='set_b';
const fmt = (v,d=1) => v == null ? '—' : v.toFixed(d).replace('.',',');
const pct = (v,n) => n ? fmt(v*100/n,0)+'%' : '—';
const label = m => '<span class="dot" style="--color:'+colors[m]+'"></span>'+names[m];
const {photos, mean, summarize} = Study;
let snapshot=null, rows=[], modes=[], counts=[];
let selected=5, position=5, search=false, trend=[], step=null;

function gallery() {
  el('gallery-title').textContent=search?'Какой кадр выбрали в поиске?':'Какие кадры вернули на своё место?';
  el('search').setAttribute('aria-pressed',search);
  el('recall').setAttribute('aria-pressed',!search);
  const values=photos.map(i=>search?photoRows.filter(r=>r.pick===i).length:counts[i-1][i-1]);
  photos.forEach((n,i)=>{
    const b=el('pictures').children[i];
    b.querySelector('b').textContent=pct(values[i],photoRows.length);
    b.setAttribute('aria-pressed',selected===n);
    b.setAttribute('aria-label','Кадр '+n+', '+values[i]+' из '+photoRows.length);
  });
  const k=values[selected-1];
  const detail=search?'выбрали '+k+' из '+photoRows.length+'. Верный ответ — №'+Study.targets[shownSet]+', больше всего людей.':
    'на своём месте у '+k+' из '+photoRows.length+'. '+confusions();
  el('detail').innerHTML='<strong>Кадр №'+selected+'</strong> '+detail;
  el('size').textContent=setName(shownSet)+' · '+photoRows.length+' из '+rows.length+' анкет';
}
function confusions() {
  const errors=counts[selected-1].map((v,i)=>i+1===selected?0:v);
  const max=Math.max(...errors);
  if(!max) return 'Ошибок нет.';
  return 'Чаще всего ошибались с местом №'+photos.filter(i=>errors[i-1]===max).join(', №')+'.';
}
function selectPhoto(n,pos=n) {
  selected=n;
  position=pos;
  gallery();
  describeCell();
}
function describeCell() {
  const n=counts[selected-1][position-1];
  el('cell').textContent='Кадр №'+selected+' поставили на '+position+'-е место в '+n+' из '+photoRows.length+' анкет ('+pct(n,photoRows.length)+').';
  for(const b of el('matrix').querySelectorAll('button')) b.setAttribute('aria-pressed',b.id==='cell-'+selected+'-'+position);
}
function buildPhotos() {
  el('pictures').replaceChildren();
  el('matrix').innerHTML='<span>№</span>'+photos.map(n=>'<span>'+n+'</span>').join('');
  for(const n of photos){
    const b=document.createElement('button');
    b.className='frame';
    b.innerHTML='<img alt="" src="'+image(n)+'"><span class="num">'+n+'</span><b></b>';
    b.onclick=()=>selectPhoto(n);
    el('pictures').append(b);
    const head=document.createElement('span');
    head.className='rowhead';
    head.innerHTML='<img alt="" src="'+image(n)+'">'+n;
    el('matrix').append(head);
    for(const j of photos){
      const cell=document.createElement('button');
      cell.id='cell-'+n+'-'+j;
      cell.onclick=()=>selectPhoto(n,j);
      el('matrix').append(cell);
    }
  }
}
function matrix() {
  for(const n of photos) for(const j of photos) {
    const cell=el('cell-'+n+'-'+j);
    const k=counts[n-1][j-1], value=k/photoRows.length;
    cell.style.background='rgba(1,105,111,'+(.045+.955*Math.sqrt(value))+')';
    cell.style.color=value>=.47?'white':'#102623';
    cell.textContent=fmt(value*100,0);
    cell.title='Кадр '+n+', место '+j+' — '+k+' из '+photoRows.length;
    cell.setAttribute('aria-label',cell.title);
  }
  describeCell();
}
function compare() {
  const groups=modes.map(m=>rows.filter(r=>r.mode===m));
  el('comparison').innerHTML='<table><thead><tr><th>Режим<span data-tip="modes"></span></th><th>Нашли<span data-tip="accuracy"></span></th><th>Время<span data-tip="time"></span></th><th>На месте<span data-tip="exact"></span></th><th>ρ<span data-tip="rho"></span></th></tr></thead><tbody>'+
    groups.map((g,i)=>{
      const s=summarize(g);
      return '<tr><th>'+label(modes[i])+'<small>n = '+s.n+'</small></th><td>'+pct(s.found,s.n)+'<small>'+s.found+' из '+s.n+'</small></td><td>'+fmt(s.time)+(s.timed?' с':'')+'<small>n = '+s.timed+'</small></td><td>'+fmt(s.exact)+'<small>из 9</small></td><td>'+fmt(s.rho,2)+'</td></tr>';
    }).join('')+'</tbody></table>';
  el('scales').innerHTML='<table><thead><tr><th>Оценка<span data-tip="scales"></span></th>'+modes.map(m=>'<th>'+label(m)+'</th>').join('')+'</tr></thead><tbody>'+
    questions.map((name,i)=>'<tr><th>'+name+'<span data-tip="q'+(i+1)+'"></span></th>'+groups.map((g,j)=>{
      const values=g.map(r=>r.q[i]).filter(Number.isFinite);
      return '<td style="--color:'+colors[modes[j]]+'">'+fmt(mean(values))+'<small>n = '+values.length+'</small></td>';
    }).join('')+'</tr>').join('')+'</tbody></table>';
  el('ratings').innerHTML=photos.slice(0,7).map(v=>{
    const g=rows.filter(r=>r.q[4]===v), score=mean(g.map(r=>r.exact));
    return '<div class="rating"><span>'+v+'</span><div class="track"><div style="width:'+100*score/9+'%"></div></div><b>'+fmt(score)+'</b><small>n = '+g.length+'</small></div>';
  }).join('');
  const r=rows.at(-1);
  el('last-meta').textContent=[setName(r.set), names[r.mode],{mobile:'Телефон',desktop:'Компьютер'}[r.device],r.day.split('-').reverse().join('.')].filter(Boolean).join(' · ');
  el('last').innerHTML=r.order.map((n,i)=>'<div class="'+(n===i+1?'hit':'')+'"><img src="'+image(n,r.set)+'" alt="">'+(n===i+1?'✓ ':'')+n+'</div>').join('');
  el('last-summary').textContent='На месте '+r.exact+' из 9. В поиске выбран №'+r.pick+' (цель №'+r.target+')'+(r.seconds?' за '+fmt(r.seconds)+' с':'')+'.';
  if(r.sleep!=null || r.awake!=null) {
    const hours=v=>v==null?'нет данных':v.toLocaleString('ru-RU')+' ч';
    el('last-summary').textContent+=' Сон — '+hours(r.sleep)+', после пробуждения — '+hours(r.awake)+'.';
  }
}
function draw() {
  if(!rows.length || el('results').hidden) return;
  const w=el('chart').clientWidth, n=rows.length, current=Math.min(step??n,n);
  const key=el('metric').value, low=key==='rho'?-1:0, high=key==='exact'?9:1;
  const x=i=>n===1?w/2:36+(w-50)*(i-1)/(n-1);
  const y=v=>12+144*(high-v)/(high-low);
  const value=v=>key==='accuracy'?pct(v,1):fmt(v,key==='rho'?2:1);
  const ticks=key==='exact'?[0,3,6,9]:[low,(low+high)/2,high];
  const grid=ticks.map(v=>'<line x1="36" x2="'+(w-14)+'" y1="'+y(v)+'" y2="'+y(v)+'" stroke="#dfe3dd"/><text x="30" y="'+(y(v)+4)+'" text-anchor="end">'+(key==='accuracy'?value(v):v)+'</text>').join('');
  let marks='', legend='';
  for(const m of modes) {
    const points=trend[m].points;
    const active=points.filter(p=>p[0]<=current);
    const v=active.at(-1)?.[1];
    legend+='<span>'+label(m)+' <strong>'+(v==null?'—':value(v))+'</strong> (n='+active.length+')</span>';
    if(!points.length) continue;
    const path=points.map(([i,v])=>'H'+x(i)+'V'+y(v)).slice(1).join('');
    marks+='<path d="M'+x(points[0][0])+' '+y(points[0][1])+path+'H'+x(n)+'" fill="none" stroke="'+colors[m]+'" stroke-width="2" stroke-linejoin="round"/>';
    if(v!=null) marks+='<circle cx="'+x(current)+'" cy="'+y(v)+'" r="4" fill="'+colors[m]+'" stroke="white"/>';
  }
  const axis=Array.from(new Set([1,Math.ceil(n/2),n])).map(i=>'<text x="'+x(i)+'" y="175" text-anchor="middle">'+i+'</text>').join('');
  el('chart').innerHTML='<svg role="img" aria-label="Динамика по режимам, '+el('metric').selectedOptions[0].textContent+'" width="'+w+'" height="180" font-size="11" fill="#586561">'+grid+axis+'<line x1="'+x(current)+'" x2="'+x(current)+'" y1="10" y2="156" stroke="#899793"/>'+marks+'</svg>';
  el('step').max=n;
  el('step').value=current;
  el('step-n').textContent=current+' / '+n;
  el('legend').innerHTML=legend;
}
function fillSelect(id,options,wanted) {
  const picker=el(id);
  picker.replaceChildren(...options.map(([value,label])=>new Option(label,value)));
  if(options.some(([value])=>value===wanted)) picker.value=wanted;
}
function seriesOptions(list) {
  return Object.keys(Study.targets).map(id=>{
    const count=list.filter(r=>r.set===id).length;
    return [id,setName(id)+' ('+count+')',count];
  }).filter(option=>option[2]);
}
function photoAnalysis() {
  const options=seriesOptions(rows);
  const set=options.some(([id])=>id===preferredSet)?preferredSet:options[0][0];
  fillSelect('gallery-set',options,set);
  el('gallery-set').hidden=options.length===1;
  if(set!==shownSet) {
    shownSet=set;
    selected=position=Study.targets[set];
    buildPhotos();
  }
  photoRows=rows.filter(r=>r.set===set);
  counts=Study.matrix(photoRows);
  el('matrix-set').textContent=setName(set)+' · анкет '+photoRows.length+' · Та же серия, что в галерее';
  gallery();
  matrix();
}
function dates() {
  const days=new Map();
  for(const r of snapshot.rows) if(r.day) days.set(r.day,(days.get(r.day)||0)+1);
  const options=[['','Весь период'],...Array.from(days,([day,n])=>[day,dateLabel(day)+' ('+n+')']).reverse(),['range','Свой период']];
  const from=el('since').value, to=el('until').value;
  fillSelect('day',options,from && from===to && days.has(from)?from:from||to?'range':'');
  el('date-filter').hidden=!days.size && !from && !to;
}
function render() {
  const mode=+el('mode').value, device=el('device').value, since=el('since').value;
  const until=el('until').value, set=el('set').value;
  const people=location.hash==='#participants';
  el('people-link').setAttribute('aria-current',people?'page':'false');
  el('results-link').setAttribute('aria-current',people?'false':'page');
  if(!snapshot) return;
  modes=mode<0?[0,1,2]:[mode];
  const badRange=since && until && since>until;
  rows=Study.filterRows(snapshot.rows,{mode,device,set,since,until});
  const multi=rows.filter(r=>r.multi).length;
  const total=snapshot.rows.length;
  el('quality').textContent='В выборке '+rows.length+' из '+total+' анкет'+(snapshot.skipped?' · Пропущено '+snapshot.skipped:'')+(snapshot.duplicates?' · Повторов '+snapshot.duplicates:'');
  const several=rows.some(r=>r.set!==rows[0].set);
  const notes=[];
  if(several) notes.push('Общие показатели по всем выбранным сериям. В галерее и матрице можно посмотреть одну серию.');
  if(rows.some(r=>r.day && r.day<'2026-12-13')) notes.push('В ранних анкетах отличались формулировки вопросов и распределение серий по устройствам.');
  if(multi) notes.push('Многосерийных анкет — '+multi+'. Учитываем только первый блок.');
  el('sample-note').textContent=notes.join(' ');
  el('sample-note').hidden=!notes.length;
  el('empty').hidden=!!rows.length;
  el('results').hidden=people||!rows.length;
  el('people-panel').hidden=!people||!rows.length;
  el('empty').textContent=badRange?'Дата «С» позже даты «По». Исправьте границы или выберите «Все даты».':total?'Нет подходящих анкет. Измените даты или сбросьте фильтры.':'Пока нет подходящих анкет.';
  if(!rows.length) return;
  if(people) Participants.render(rows);
  else {
    photoAnalysis();
    compare();
    trend=Study.series(rows,el('metric').value);
    draw();
  }
  Help.sync();
}
function changeFilters() {
  step=null;
  dates();
  Participants.resetPage();
  render();
}
function setDates(day='') {
  el('since').value=el('until').value=day;
  changeFilters();
}
el('day').onchange=e=>{
  if(e.target.value==='range') el('since').focus();
  else setDates(e.target.value);
};
el('all-days').onclick=()=>setDates();
el('reset').onclick=()=>{
  el('device').value=el('set').value='all';
  el('mode').value='-1';
  preferredSet='set_b';
  Participants.resetPage(true);
  setDates();
};
el('gallery-set').onchange=e=>{preferredSet=e.target.value;photoAnalysis();};
Help.sync();
render();
window.addEventListener('hashchange',render);
el('search').onclick=()=>{ search=true; gallery(); };
el('recall').onclick=()=>{ search=false; gallery(); };
for(const key of ['device','mode','metric','set','since','until']) el(key).onchange=changeFilters;
el('step').oninput=e=>{step=+e.target.value===rows.length?null:+e.target.value;draw();};
window.addEventListener('resize',draw);

function message(text='') {
  el('error').textContent=text;
  el('error').hidden=!text;
}
function setData(data) {
  message();
  snapshot=data;
  fillSelect('set',[['all','Все серии ('+data.rows.length+')'],...seriesOptions(data.rows)],el('set').value);
  dates();
  render();
}
function startLive(read, source) {
  el('live').hidden=false;

  let last='', previous='';
  el('status').textContent=source+' · Загрузка…';
  el('refresh').onclick=pollSheet(async()=>{
    el('refresh').disabled=true;
    return read();
  }, data=>{
    el('refresh').disabled=false;
    const signature=JSON.stringify(data);
    if(signature!==previous) {
      setData(data);
      previous=signature;
    }
    message();
    last=new Date().toLocaleTimeString('ru-RU');
    el('status').className='ok';
    el('status').textContent=source+' · Проверено в '+last;
  }, e=>{
    el('refresh').disabled=false;
    el('status').className='failed';
    el('status').textContent=source+(last?' · Данные на '+last:' · Нет соединения');
    message((e instanceof TypeError?'Не удалось прочитать таблицу. Проверьте подключение и доступ.':e.message)+' Повтор через 15 с.');
  });
}
function startLocal(){
  el('local').hidden=false;
  let n=72;
  function demo(){
    el('status').textContent='Демо · Условные ответы';
    el('more').hidden=false;
    el('demo').hidden=true;
    el('since').value=el('until').value='';
    setData(demoResponses(n));
  }
  el('demo').onclick=demo;
  el('more').onclick=()=>{n++;demo();};
  el('import').onclick=()=>el('file').click();
  el('file').onchange=async e=>{
    const file=e.target.files[0];
    if(!file) return;
    try {
      const data=parseExport(await file.text());
      el('status').textContent='Локальный файл · '+file.name;
      el('more').hidden=true;
      el('demo').hidden=false;
      el('since').value=el('until').value='';
      setData(data);
    } catch(err) {
      message('Файл не загружен. '+err.message);
    } finally {e.target.value='';}
  };
  demo();
}
async function start() {
  if(window.google?.script?.run) {
    startLive(()=>new Promise((resolve,reject)=>{
      window.google.script.run.withSuccessHandler(resolve).withFailureHandler(reject).getResponses();
    }),'Закрытая таблица');
    return;
  }
  const key='photo-study.sheet:'+location.pathname;
  const base='https://docs.google.com/spreadsheets/d/';
  if(['localhost','127.0.0.1','[::1]'].includes(location.hostname)||location.protocol==='file:'){
    await new Promise(done=>{
      const script=document.createElement('script');
      script.src='./dashboard.local.js';
      script.onload=script.onerror=done;
      document.head.append(script);
    });
  }
  let id=window.dashboardSheet || '';
  try { id=localStorage.getItem(key)??id; } catch {}
  function save(value) {
    try { localStorage.setItem(key,value); }
    catch { el('connection-error').textContent='Браузер запретил локальное хранилище.';return; }
    location.reload();
  }
  el('connect').hidden=false;
  el('connect').onclick=()=>{
    el('address').value=id?base+id+'/edit':'';
    el('forget').hidden=!id;
    el('connection-error').textContent='';
    el('settings').showModal();
  };
  el('cancel').onclick=()=>el('settings').close();
  el('forget').onclick=()=>save('');
  el('connection').onsubmit=async e=>{
    e.preventDefault();
    const value=el('address').value.trim();
    const next=value.startsWith(base) && value.slice(base.length).split(/[/?#]/)[0];
    if(!next) {el('connection-error').textContent='Нужна ссылка на docs.google.com/spreadsheets/d/…';return;}
    el('apply').disabled=true;
    el('connection-error').textContent='Проверяем доступ…';
    try {
      await readGoogle(next);
      if(el('settings').open && el('address').value.trim()===value) save(next);
    } catch {el('connection-error').textContent='Не удалось прочитать responses. Проверьте ссылку, доступ и формат листа.';}
    finally { el('apply').disabled=false; }
  };
  if(id) startLive(()=>readGoogle(id),'Google Таблицы');
  else startLocal();
}
start();
