function demoResponses(n) {
  let seed = 98;
  let profileSeed = 231;
  const profileRandom=()=>(profileSeed=profileSeed*16807%2147483647)/2147483647;
  const random = () => (seed=seed*16807%2147483647)/2147483647;
  return Study.prepare(Array.from({length:n},()=>{
    const mode = Math.floor(random()*3), order = Study.photos.slice();
    const swaps = Math.floor(random()*6)+(mode===0 ? 2 : 1);
    for(let i=0;i<swaps;i++){
      const a = Math.floor(random()*8), b = random()<.68 ? a+1 : Math.floor(random()*9);
      [order[a],order[b]] = [order[b],order[a]];
    }
    const exact = order.filter((x,i)=>x===i+1).length;
    const p = {
      age:18+Math.floor(profileRandom()*37), gender:profileRandom()<.55?'female':'male',
      sleep_hours:4+Math.floor(profileRandom()*14)/2,awake_hours:Math.floor(profileRandom()*18),
      b1_photoset:'set_b', b1_viz_type:Study.modes[mode], device_type:random()<.57?'mobile':'desktop',
      b1_sort_order_user:order, b1_search_time_ms:Math.round(4800+13000*random()+mode*1550),
      b1_search_selected_id:random()<.81 ? 5 : [1,2,3,3,3,4,6,7,8,8,9][Math.floor(random()*11)]
    };
    for (let i=1;i<=7;i++) {
      const center = i===5 ? 4+(exact-4)*.42 : i>=6 ? 3 : 4.6;
      p['b1_q'+i]=Math.max(1, Math.min(7, Math.round(center+(random()-.5)*6)));
    }
    return p;
  }));
}

function parseExport(text) {
  text=text.replace(/^\uFEFF/,'').trim();
  if (!text) throw new Error('Файл пуст.');
  if (/^[\[{]/.test(text)) {
    const data=JSON.parse(text);
    return Study.prepare(Array.isArray(data) ? data : [data]);
  }
  const delimiter = text.split(/[\r\n]/)[0].match(/[,;\t]/)?.[0] || ',';
  const rows=[];
  let row=[], field='', quoted=false;
  for(let i=0;i<=text.length;i++){
    const c=text[i];
    if(c==='"') {
      if(quoted && text[i+1]==='"') { field+='"'; i++; }
      else quoted=!quoted;
    } else if(!quoted && (c===delimiter || c==='\n' || c==='\r' || c===undefined)){
      row.push(field);
      field='';
      if(c!==delimiter){
        rows.push(row);
        row=[];
        if(c==='\r' && text[i+1]==='\n') i++;
      }
    } else field+=c;
  }
  if(quoted) throw new Error('Незакрытые кавычки в CSV.');
  return Study.sheet(rows);
}

// Один запрос за раз. После ошибки показываем прежний результат до успешной проверки.
function pollSheet(read, onData, onError, interval=15000) {
  let busy=false, timer;
  function schedule(delay) {
    clearTimeout(timer);
    if(!document.hidden) timer=setTimeout(()=>{if(!document.hidden) refresh();},delay);
  }
  async function refresh() {
    if(busy) return;
    busy=true;
    clearTimeout(timer);
    let timeout;
    try {
      const limit=new Promise((_,reject)=>{
        timeout=setTimeout(()=>reject(new Error('Таблица долго не отвечает.')),45000);
      });
      const data=await Promise.race([read(),limit]);
      if(!Array.isArray(data?.rows)) throw new Error('Неожиданный формат ответа.');
      onData(data);
    } catch(error) {
      onError(error);
    } finally {
      clearTimeout(timeout);
      busy=false;
      schedule(interval);
    }
  }
  document.addEventListener('visibilitychange',()=>schedule(0));
  refresh();
  return refresh;
}
if(typeof module!=='undefined') module.exports={demoResponses,parseExport,pollSheet};

// Выбираем только показатели эксперимента. Повторные session_id отсекает doPost.
async function readGoogle(id) {
  if(!/^[A-Za-z0-9_-]{20,}$/.test(id)) throw new Error('Неверный адрес таблицы.');
  const url=new URL('https://docs.google.com/spreadsheets/d/'+id+'/gviz/tq');
  url.search=new URLSearchParams({
    sheet:'responses', headers:'1', tqx:'out:csv',
    tq:"select C,D,E,G,H,I,T,U,Z,AA,AB,AD,AE,AI,AK,AM,AO,AQ,AS,AU,AW,BZ,DD"
  });
  const res=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(30000)});
  if(!res.ok || !res.headers.get('content-type')?.includes('text/csv')) {
    throw new Error('Таблица недоступна. Проверьте ссылку и права чтения.');
  }
  const csv=await res.text();
  if(!csv.split('\n',1)[0].includes('received_at')) throw new Error('Столбцы responses отличаются от ожидаемых.');
  return parseExport(csv);
}
