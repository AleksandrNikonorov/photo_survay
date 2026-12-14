const Participants=(()=>{
  const get=id=>document.getElementById(id);
  const thresholds={sleep:7,awake:8};
  let field='sleep', sample=[];
  const num=v=>v==null?'—':v.toLocaleString('ru-RU',{maximumFractionDigits:2});
  const below='var(--early)',above='var(--teal)';
  const pageSize=6;
  let page=0;
  const duration=value=>Number.isFinite(value)?num(value)+' ч':'—';

  function sleepOptions() {
    const picker=get('sleep-filter'), current=picker.value;
    const counts=new Map();
    for(const {sleep} of sample) counts.set(sleep,(counts.get(sleep)||0)+1);
    const sorted=[...counts].sort(([a],[b])=>(a??Infinity)-(b??Infinity));
    picker.innerHTML='<option value="">Все ответы ('+sample.length+')</option>'+
      sorted.map(([h,n])=>'<option value="'+(h??'missing')+'">'+
        (h===null?'Нет данных':duration(h))+' ('+n+')</option>').join('');
    if(current && counts.has(current==='missing'?null:Number(current))) picker.value=current;
    showHours();
  }
  function showHours() {
    const selected=get('sleep-filter').value;
    const entries=sample.map((r,i)=>({index:i+1,sleep:r.sleep,awake:r.awake}))
      .filter(r=>!selected || r.sleep===(selected==='missing'?null:Number(selected))).reverse();
    const pages=Math.ceil(entries.length/pageSize);
    page=Math.min(page,Math.max(0,pages-1));
    const awakeMedian=Study.median(entries.map(r=>r.awake));
    get('sleep-count').textContent='Анкет — '+entries.length+' из '+sample.length+
      '. Медиана времени после пробуждения — '+duration(awakeMedian)+'.';
    get('sleep-lines').innerHTML=entries.slice(page*pageSize,(page+1)*pageSize).map(r=>
      '<div class="sleep-line"><small>№'+r.index+'</small>'+
      '<div class="sleep-time"><b>'+duration(r.sleep)+'</b><span><i style="width:'+(r.sleep||0)/24*100+'%"></i></span></div>'+
      '<div class="wake-time"><span><i style="width:'+(r.awake||0)/24*100+'%"></i></span><b>'+duration(r.awake)+'</b></div></div>'
    ).join('');
    get('sleep-pages').hidden=pages<=1;
    get('sleep-prev').disabled=page===0;
    get('sleep-next').disabled=page>=pages-1;
    get('sleep-page').textContent=(page+1)+' из '+pages;
  }
  get('sleep-filter').onchange=()=>{page=0;showHours();};
  get('sleep-prev').onclick=()=>{page--;showHours();};
  get('sleep-next').onclick=()=>{page++;showHours();};

  function distribution(title, key, categories) {
    const groups=categories.map(([code,label])=>[label,sample.filter(r=>r[key]===code).length]);
    const missing=sample.length-groups.reduce((sum,[,n])=>sum+n,0);
    if(missing) groups.push(['Нет данных',missing]);
    return '<div><h3>'+title+'<span data-tip="'+key+'"></span></h3>'+groups.map(([name,n])=>{
      const share=100*n/sample.length;
      return '<div class="population"><span>'+name+'</span><div class="track"><div style="width:'+share+'%"></div></div>'+
        '<b>'+n+'</b><small>'+Math.round(share)+'%</small></div>';
    }).join('')+'</div>';
  }
  function associations(rows) {
    const outcomes=[
      ['Кадры на своих местах, из 9',r=>r.exact],
      ['Сходство с исходным порядком, ρ',r=>r.rho],
      ['Легко сосредоточиться, Q3',r=>r.q[2]],
      ['Умственные усилия, Q6',r=>r.q[5]],
      ['Раздражение, Q7',r=>r.q[6]],
      ['Время верного поиска, с',r=>Study.correct(r)?r.seconds:null]
    ];
    function show({rho,n}) {
      const score=rho==null?'—':(Math.abs(rho)<.005?'0,00':(rho>0?'+':'−')+Math.abs(rho).toFixed(2).replace('.',','));
      return score+' <small>n = '+n+'</small>';
    }
    get('correlations').innerHTML='<table><thead><tr><th scope="col">Показатель</th><th scope="col">Сон прошлой ночью, ч<span data-tip="sleep"></span></th><th scope="col">После пробуждения, ч<span data-tip="awake"></span></th></tr></thead><tbody>'+
      outcomes.map(([label,value],i)=>'<tr><th scope="row">'+label+'</th>'+
        ['sleep','awake'].map(key=>'<td>'+show(Study.spearman(rows,r=>r[key],value))+'<span data-tip="'+key+i+'"></span></td>').join('')+'</tr>').join('')+
      '</tbody></table>';
    get('sleep-awake').innerHTML='Часы сна и часы после пробуждения между собой — '+show(Study.spearman(rows,r=>r.sleep,r=>r.awake))+'<span data-tip="pair"></span>';
  }
  function render(rows) {
    sample=rows;
    sleepOptions();
    associations(rows);
    get('people-total').textContent='Анкет в выборке · '+rows.length;
    get('profile').innerHTML=distribution('Возраст','ageBand',Study.ageBands.map(name=>[name,name]))+
      distribution('Пол','gender',[['female','Женский'],['male','Мужской']])+
      distribution('Устройство','device',[['mobile','Телефон'],['desktop','Компьютер']]);
    get('medians').innerHTML=['sleep','awake'].map((key,i)=>{
      const values=rows.map(r=>r[key]).filter(Number.isFinite);
      const value=Study.median(values);
      return '<div><span>'+(i?'После пробуждения':'Сон прошлой ночью')+'<span data-tip="median-'+key+'"></span></span><strong>'+
        num(value)+(value==null?'':' ч')+'</strong><small>Медиана · n = '+values.length+'</small></div>';
    }).join('');
    compare();
  }
  function plot(cut,max,missing) {
    const counts=Array(max+1).fill(0);
    sample.forEach(r=>{if(Number.isFinite(r[field])) counts[Math.floor(r[field])]++;});
    const high=Math.max(1,...counts);
    get('hours-plot').innerHTML=counts.map((n,i)=>{
      const title=(i===max?i+' ч':'От '+i+' до '+(i+1)+' ч, не включая '+(i+1))+' — анкет '+n;
      const label=i% (max===12?2:4)===0?i:'';
      return '<div class="hour-bin" role="img" aria-label="'+title+'" title="'+title+'">'+
        '<div style="height:'+100*n/high+'%;background:'+(i<cut?below:above)+'"><b>'+(n||'')+'</b></div><small>'+label+'</small></div>';
    }).join('');
    get('plot-description').textContent='Число анкет по полным часам. Сдвигайте границу, чтобы сравнить группы.'+
      (missing?' Без данных — '+missing+' из '+sample.length+'.':'');
  }
  const metrics=[
    ['На месте',9,' из 9'],['Верный поиск',1,'%'],['Время поиска',null,' с'],
    ['Концентрация',7,' из 7'],['Усилия',7,' из 7'],['Раздражение',7,' из 7']
  ];
  function compare() {
    const cut=thresholds[field], sleep=field==='sleep', max=sleep?12:24;
    get('by-sleep').setAttribute('aria-pressed',sleep);
    get('by-awake').setAttribute('aria-pressed',!sleep);
    get('hour-label').textContent=sleep?'Граница по длительности сна':'Часов после пробуждения';
    get('cut').max=max;
    get('cut').value=cut;
    get('cut-value').textContent=cut+' ч';
    const {groups,missing}=Study.compareHours(sample,field,cut);
    plot(cut,max,missing);
    const descriptions=['Менее '+cut+' ч',cut+' ч и более'];
    get('cohorts').innerHTML='<span>Группы<span data-tip="split"></span></span>'+groups.map((g,i)=>
      '<div><span class="dot" style="--color:'+(i?above:below)+'"></span>'+descriptions[i]+
      '<small>n = '+g.n+'</small></div>').join('');
    get('cohort-metrics').innerHTML=metrics.map(([label,limit,unit],i)=>{
      const peak=limit??Math.max(...groups.map(g=>g.metrics[i].value||0),1);
      const cells=groups.map((g,j)=>{
        const {value,n}=g.metrics[i];
        const width=value===null?0:value*100/peak;
        const s=value==null?'—':(unit==='%'?Math.round(value*100):num(+value.toFixed(1)))+unit;
        return '<div aria-label="'+descriptions[j]+', '+label+' — '+s+', n = '+n+'">'+s+
          (n!==g.n?' <small>n='+n+'</small>':'')+
          '<div class="track"><div style="width:'+width+'%;background:'+(j?above:below)+'"></div></div></div>';
      });
      return '<div class="metric-pair"><span>'+label+'<span data-tip="'+['exact','accuracy','time','q3','q6','q7'][i]+'"></span></span>'+cells.join('')+'</div>';
    }).join('');
  }
  for(const key of ['sleep','awake']) get('by-'+key).onclick=()=>{field=key;compare();Help.sync();};
  get('cut').oninput=e=>{thresholds[field]=+e.target.value;compare();Help.sync();};
  function resetPage(clear=false){
    page=0;
    if(clear) {
      get('sleep-filter').value='';
      field='sleep';
      thresholds.sleep=7;
      thresholds.awake=8;
    }
  }
  return {render,resetPage};
})();
