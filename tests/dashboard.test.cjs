const test=require('node:test');
const assert=require('node:assert/strict');
const Study=require('../dashboard/model.js');
global.Study=Study;
const {parseExport,pollSheet,demoResponses}=require('../dashboard/source.js');
const base={
  b1_photoset:'set_b',b1_viz_type:'grid',b1_target_photo_id:5,b1_search_selected_id:5,
  b1_search_time_ms:8000,b1_sort_order_user:'1,2,3,4,5,6,7,8,9',b1_q5:6,
  received_at:'2026-12-12T21:03:00.000Z',occupation:'test',final_comment:'test'
};
test('CSV из Google, дата по Москве, скрытые поля и кавычки',()=>{
  const csv='\uFEFF'+Object.keys(base).join(',')+'\r\n'+Object.values(base).map(x=>'"'+x+'"').join(',')+'\r\n';
  const result=parseExport(csv);
  assert.equal(result.rows[0].day,'2026-12-13');
  assert.equal(result.rows[0].rho,1);
  assert.equal(result.rows[0].q[4],6);
  assert(!JSON.stringify(result).includes('test'));
  assert.deepEqual(parseExport(JSON.stringify(base)),result);
  assert.deepEqual(Study.sheet([['payload'],[JSON.stringify(base)]]),result);
  assert.throws(()=>parseExport('incorrect,format'));
});
test('Проверка серии, однозначного порядка и повторов',()=>{
  const ok={...base,session_id:'x'};
  const a=Study.prepare([ok,ok,{...base,b1_photoset:'set_a'},{...base,b2_photoset:'set_c'},
    {...base,b1_target_photo_id:3},{...base,b1_sort_order_user:'1,1,1,4,5,6,7,8,9'}]);
  assert.deepEqual([a.rows.length,a.duplicates,a.skipped],[2,1,3]);
  assert.equal(a.rows[1].multi,true);
  assert(!('session_id' in a.rows[0]));
});
test('Хронология, медиана только верных, корреляция и матрица',()=>{
  const {rows}=Study.prepare([{...base,received_at:'2026-12-14',b1_search_time_ms:12000},
    {...base,b1_search_selected_id:1,b1_search_time_ms:60000,b1_sort_order_user:[9,8,7,6,5,4,3,2,1]},base]);
  assert.equal(rows[0].rho,-1);
  assert.equal(rows[0].exact,1);
  assert.equal(Study.summarize(rows).time,10);
  assert.equal(Study.summarize(rows).accuracy,2/3);
  assert.equal(Study.summarize([]).accuracy,null);
  assert.equal(Study.summarize([rows[0]]).time,null);
  const c=Study.matrix(rows);
  assert.equal(c[4][4],3);
  assert.equal(c[0][8],1);
  assert(c.every(row=>row.reduce((a,b)=>a+b)===3));
  assert.deepEqual(Study.series(rows,'accuracy')[0].points,[[1,0],[2,.5],[3,2/3]]);
});
test('Демо сохраняет предыдущие анкеты',()=>{
  assert.deepEqual(demoResponses(20).rows,demoResponses(21).rows.slice(0,20));
});
test('Автообновление, повтор после сбоя, пауза и возврат',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  let visibility, attempts=0, errors=0, shown=0;
  global.document={hidden:false,addEventListener:(event,fn)=>{visibility=fn;}};
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  const refresh=pollSheet(async()=>{
    attempts++;
    if(attempts===2) throw Error('offline');
    return demoResponses(attempts);
  },d=>{shown=d.rows.length;},()=>{errors++;});
  refresh();
  await flush();
  assert.equal(attempts,1);
  t.mock.timers.tick(15000); await flush();
  assert.equal(errors,1);assert.equal(shown,1);
  t.mock.timers.tick(15000); await flush();
  assert.equal(shown,3);
  document.hidden=true;visibility(); t.mock.timers.tick(60000);await flush();
  assert.equal(attempts,3);
  document.hidden=false;visibility();t.mock.timers.tick(0);await flush();
  assert.equal(shown,4);
});
test('Данные участников, дробные часы и пропуски',()=>{
  const {rows}=Study.prepare([
    {...base,age:24,gender:'female',sleep_hours:'9,5',awake_hours:'0'},
    {...base,age:25,gender:'male',sleep_hours:0,awake_hours:24},
    {...base,age:'',gender:'other',sleep_hours:'',awake_hours:null},
    {...base,age:134,gender:'',sleep_hours:12.1,awake_hours:-1}
  ]);
  assert.deepEqual(rows.map(r=>r.ageBand),['18–24','25–34',null,null]);
  assert.deepEqual(rows.map(r=>r.gender),['female','male',null,null]);
  assert.deepEqual(rows.map(r=>r.sleep),[9.5,0,null,null]);
  assert.deepEqual(rows.map(r=>r.awake),[0,24,null,null]);
  assert.equal(Study.median(rows.map(r=>r.sleep)),4.75);
  assert.equal(Study.median([null,undefined]),null);
  assert(!('age' in rows[0]));
});
test('Граница сна включается в верхнюю группу, шкалы и время имеют свои знаменатели',()=>{
  const {rows}=Study.prepare([
    {...base,sleep_hours:6.5,b1_q3:2,b1_q6:1,b1_q7:3},
    {...base,sleep_hours:7,b1_q3:6,b1_q6:7,b1_q7:4},
    {...base,sleep_hours:8,b1_q3:4,b1_search_selected_id:2},base
  ]);
  const {missing,groups}=Study.compareHours(rows,'sleep',7);
  assert.equal(missing,1);
  assert.deepEqual(groups.map(g=>g.n),[1,2]);
  assert.deepEqual(groups[1].metrics,[
    {value:9,n:2},{value:.5,n:2},{value:8,n:1},{value:5,n:2},{value:7,n:1},{value:4,n:1}
  ]);
  assert.deepEqual(Study.compareHours(rows,'sleep',8).groups.map(g=>g.n),[2,1]);
  assert(Study.compareHours(rows,'awake',8).groups.every(g=>!g.n&&g.metrics.every(m=>m.value===null)));
});

test('Сон и бодрствование по анкетам, выбор точного значения и страницы',()=>{
  const fs=require('node:fs'), vm=require('node:vm');
  const html=fs.readFileSync(require.resolve('../dashboard.html'),'utf8');
  const tags=Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(m=>[m[1],{value:'',setAttribute(){}}]));
  const context={Study,document:{getElementById:id=>tags[id]}};
  const view=vm.runInNewContext(fs.readFileSync(require.resolve('../dashboard/participants.js'),'utf8')+';Participants',context);
  const {rows}=Study.prepare([9,9.5,7,7,7,7,null,0].map((h,i)=>({...base,sleep_hours:h,awake_hours:i})));
  view.render(rows);
  const picker=tags['sleep-filter'], lines=tags['sleep-lines'];
  assert.match(picker.innerHTML,/7 ч \(4\)/);
  assert.match(picker.innerHTML,/9,5 ч \(1\)/);
  assert.match(lines.innerHTML,/№8.*0 ч.*7 ч/);
  assert.equal(tags['sleep-page'].textContent,'1 из 2');
  tags['sleep-next'].onclick();
  assert.match(lines.innerHTML,/№2.*9,5 ч.*1 ч/);
  assert.equal(tags['sleep-next'].disabled,true);
  picker.value='9.5';picker.onchange();
  assert.equal(tags['sleep-pages'].hidden,true);
  assert.match(tags['sleep-count'].textContent,/1 из 8/);
  assert.doesNotMatch(lines.innerHTML,/№1/);
  picker.value='missing';picker.onchange();
  assert.match(lines.innerHTML,/№7.*—.*6 ч/);
  picker.value='7';picker.onchange();
  view.render([...rows,rows[2]]);
  assert.match(tags['sleep-count'].textContent,/5 из 9/);
});
test('Корреляции Спирмена между участниками, средние ранги и попарные пропуски',()=>{
  const coefficient=pairs=>Study.spearman(pairs,p=>p[0],p=>p[1]);
  assert.deepEqual(coefficient([[2,6],[1,1],[3,7],[4,null],[null,0]]),{rho:1,n:3});
  assert.deepEqual(coefficient([[0,5],[1,2],[2,1]]),{rho:-1,n:3});
  assert.deepEqual(coefficient([[1,1],[2,1],[3,1]]),{rho:null,n:3});
  assert.deepEqual(coefficient([[0,1],[1,0]]),{rho:null,n:2});
  assert(Math.abs(coefficient([[1,3],[1,2],[2,1]]).rho+Math.sqrt(3)/2)<1e-10);
});
test('Семь совпадений при разных расстояниях между переставленными кадрами',()=>{
  const {rows}=Study.prepare(['2,1,3,4,5,6,7,8,9','9,2,3,4,5,6,7,8,1'].map(b1_sort_order_user=>({...base,b1_sort_order_user})));
  assert.deepEqual(rows.map(r=>[r.exact,r.rho.toFixed(2)]),[[7,'0.98'],[7,'-0.07']]);
});
test('Поиск во всех сериях, первый блок, фильтр по набору',()=>{
  const {rows}=Study.prepare(['a','b','c','d','e','f'].map((id,i)=>({
    ...base,b1_photoset:'set_'+id,b1_target_photo_id:[8,5,8,5,2,4][i],
    b1_search_selected_id:[8,5,8,5,2,5][i],b2_photoset:i===3?'set_e':''
  })));
  assert.equal(rows.length,6);
  assert.equal(Study.summarize(rows).found,5);
  assert.equal(Study.series(rows,'accuracy')[0].points.at(-1)[1],5/6);
  assert.equal(Study.filterRows(rows,{set:'set_e'}).length,1);
  assert.equal(Study.summarize(Study.filterRows(rows,{set:'set_f'})).time,null);
});
test('Москва, границы включительно, день и отсутствие даты',()=>{
  const {rows}=Study.prepare(['2026-12-12T20:59:59Z','2026-12-12T21:00:00Z','13.12.2026 23:59:59',
    '2026-12-13T21:00:00Z',null].map(received_at=>({...base,received_at})));
  assert.equal(Study.filterRows(rows).length,5);
  assert.equal(Study.filterRows(rows,{since:'2026-12-13',until:'2026-12-13'}).length,2);
  assert.equal(Study.filterRows(rows,{since:'2026-12-13'}).length,3);
  assert.equal(Study.filterRows(rows,{until:'2026-12-13'}).length,3);
  assert.equal(Study.filterRows(rows,{since:'2026-12-14',until:'2026-12-13'}).length,0);
  assert.equal(Study.prepare([{...base,received_at:'bad',completed_at:'2026-05-29T22:01:00Z'}]).rows[0].day,'2026-05-30');
});
