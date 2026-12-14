// Также используется на стороне Apps Script. Одна анкета — один первый блок.
const Study = (() => {
  const modes = ['grid', 'scroll_h', 'scroll_v'];
  const targets = {set_a:8,set_b:5,set_c:8,set_d:5,set_e:2,set_f:4};
  const correct = r => r.pick===r.target;
  function timestamp(p) {
    for (const raw of [p.received_at,p.completed_at]) {
      if(raw instanceof Date && Number.isFinite(+raw)) return +raw;
      if(typeof raw!=='string' || !raw.trim()) continue;
      const iso=raw.trim().replace(/^(\d{2})\.(\d{2})\.(\d{4})/, '$3-$2-$1')
        .replace(/^(\d{4}-\d{2}-\d{2})[, ]+/, '$1T');
      const ts=Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso+'T00:00:00+03:00'
        : /T.*(?:Z|[+-]\d\d:?\d\d)$/i.test(iso) ? iso : iso+'+03:00');
      if(Number.isFinite(ts)) return ts;
    }
    return null;
  }
  function filterRows(rows,{since='',until='',set='all',mode=-1,device='all'}={}) {
    return rows.filter(r=>(mode===-1||mode===r.mode) && (device==='all'||device===r.device) &&
      (set==='all'||set===r.set) && (!(since||until) || (r.day && (!since||r.day>=since) && (!until||r.day<=until))));
  }
  const photos = [1,2,3,4,5,6,7,8,9];
  const number = x => {
    if (typeof x === 'string') x = x.trim().replace(',', '.');
    if (typeof x !== 'number' && typeof x !== 'string') return null;
    return x !== '' && Number.isFinite(+x) ? +x : null;
  };
  const bounded = (value, min, max) => {
    const n = number(value);
    return n !== null && n >= min && n <= max ? n : null;
  };
  const ageBands = ['До 18','18–24','25–34','35–44','45+'];
  function array(x) {
    if (typeof x === 'string') {
      try { x = JSON.parse(x); } catch { x = x.split(/[,;|\s]+/); }
    }
    return Array.isArray(x) ? x.map(number) : [];
  }
  function normalize(p,ts) {
    const mode = modes.indexOf(p.b1_viz_type);
    const order = array(p.b1_sort_order_user);
    const pick = number(p.b1_search_selected_id);
    const original = p.b1_original_order ? array(p.b1_original_order) : photos;
    const set=p.b1_photoset, target=targets[set];
    if (!Number.isInteger(target) || mode < 0 ||
        (p.b1_target_photo_id!=null && p.b1_target_photo_id!=='' && number(p.b1_target_photo_id) !== target) ||
        original.join() !== photos.join() || !photos.includes(pick) ||
        order.length !== 9 || !photos.every(x => order.includes(x))) return null;
    const seconds = number(p.b1_search_time_ms) / 1000;
    const q = photos.slice(0,7).map(i => {
      const value = number(p['b1_q'+i]);
      return Number.isInteger(value) && value >= 1 && value <= 7 ? value : null;
    });
    const device = ['mobile','desktop'].includes(p.device_type) ? p.device_type : 'unknown';
    const exact = order.filter((x,i) => x === i+1).length;
    const rho = 1 - order.reduce((sum,x,i) => sum + (x-i-1)**2, 0) / 120;
    const day = Number.isFinite(ts) ? new Date(ts+3*3600000).toISOString().slice(0,10) : '';
    const age = bounded(p.age,10,99);
    const ageBand = Number.isInteger(age) ? ageBands[[18,25,35,45,100].findIndex(limit=>age<limit)] : null;
    const gender = ['male','female'].includes(p.gender) ? p.gender : null;
    const sleep = bounded(p.sleep_hours,0,12), awake = bounded(p.awake_hours,0,24);
    return {set, target, multi:!!(p.b2_photoset||p.b3_photoset), mode, device, pick, order, exact, rho, day, seconds: seconds > 0 ? seconds : null, q,
      ageBand, gender, sleep, awake};
  }
  function prepare(records) {
    const seen = new Set(), rows = [];
    let skipped = 0, duplicates = 0;
    for (let p of records) {
      if (p?.payload) {
        try { p = typeof p.payload === 'string' ? JSON.parse(p.payload) : p.payload; }
        catch { skipped++; continue; }
      }
      const ts=p && timestamp(p);
      const r = p && normalize(p,ts);
      if (!r) { skipped++; continue; }
      if (p.session_id && seen.has(p.session_id)) { duplicates++; continue; }
      if (p.session_id) seen.add(p.session_id);
      rows.push({r, ts:ts??0});
    }
    rows.sort((a,b)=>a.ts-b.ts);
    return {rows:rows.map(item=>item.r), skipped, duplicates};
  }
  function sheet(values) {
    const headers = (values[0] || []).map(x=>String(x).trim().toLowerCase());
    if (!headers.includes('payload') &&
        !['b1_photoset','b1_viz_type','b1_sort_order_user','b1_search_selected_id'].every(x=>headers.includes(x))) {
      throw new Error('Проверьте заголовки первой строки. Ожидаются поля b1_… или payload.');
    }
    return prepare(values.slice(1).filter(row=>row.some(x=>x!=='' && x!=null))
      .map(row=>Object.fromEntries(headers.map((name,i)=>[name,row[i]]))));
  }
  const mean = a => a.length ? a.reduce((s,x)=>s+x,0)/a.length : null;
  function median(values) {
    const sorted=values.filter(Number.isFinite).sort((a,b)=>a-b);
    const mid=sorted.length>>1;
    return sorted.length ? (sorted[mid]+sorted[(sorted.length-1)>>1])/2 : null;
  }
  // Одинаковые значения получают средний ранг занятых ими мест.
  function ranks(values) {
    const order=values.map((v,i)=>i).sort((a,b)=>values[a]-values[b]);
    const result=[];
    for(let i=0;i<order.length;){
      let end=i+1;
      while(end<order.length && values[order[end]]===values[order[i]]) end++;
      for(let j=i;j<end;j++) result[order[j]]=(i+1+end)/2;
      i=end;
    }
    return result;
  }
  function spearman(rows, first, second) {
    const pairs=rows.map(r=>[first(r),second(r)]).filter(pair=>pair.every(Number.isFinite));
    const n=pairs.length;
    if(n<3) return {n,rho:null};
    const x=ranks(pairs.map(pair=>pair[0])), y=ranks(pairs.map(pair=>pair[1]));
    const center=(n+1)/2;
    let xy=0,xx=0,yy=0;
    for(let i=0;i<n;i++) {
      const a=x[i]-center, b=y[i]-center;
      xy+=a*b; xx+=a*a; yy+=b*b;
    }
    return {n,rho:xx && yy ? xy/Math.sqrt(xx*yy) : null};
  }
  function summarize(rows) {
    const n = rows.length;
    const hits = rows.filter(correct);
    const times = hits.map(r=>r.seconds).filter(Number.isFinite);
    return {
      n, found: hits.length, accuracy: n ? hits.length/n : null,
      time: median(times),
      timed: times.length, exact: mean(rows.map(r=>r.exact)), rho: mean(rows.map(r=>r.rho))
    };
  }
  function compareHours(rows,field,cut) {
    const known=rows.filter(r=>Number.isFinite(r[field]));
    const groups=[known.filter(r=>r[field]<cut),known.filter(r=>r[field]>=cut)];
    return {
      missing:rows.length-known.length,
      groups:groups.map(group=>{
        const stats=summarize(group);
        const score=i=>{
          const values=group.map(r=>r.q[i]).filter(Number.isFinite);
          return {value:mean(values),n:values.length};
        };
        return {n:stats.n, metrics:[
          {value:stats.exact,n:stats.n}, {value:stats.accuracy,n:stats.n},
          {value:stats.time,n:stats.timed}, score(2), score(5), score(6)
        ]};
      })
    };
  }
  function matrix(rows) {
    const counts = photos.map(()=>Array(9).fill(0));
    for (const r of rows) r.order.forEach((id,pos)=>counts[id-1][pos]++);
    return counts;
  }
  // Горизонтальная ось — номер анкеты во всей отфильтрованной выборке.
  function series(rows, key) {
    const stats = modes.map(()=>({sum:0, n:0, points:[]}));
    rows.forEach((r,i)=>{
      const s = stats[r.mode], value = key==='accuracy' ? Number(correct(r)) : r[key];
      s.n++;
      s.sum += value;
      s.points.push([i+1,s.sum/s.n]);
    });
    return stats;
  }
  return {photos, modes, targets, correct, filterRows, prepare, sheet, mean, median, summarize, matrix, series, ageBands, compareHours, spearman};
})();
if (typeof module !== 'undefined') module.exports = Study;
