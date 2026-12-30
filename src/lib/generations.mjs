// Shared by the server-rendered chart, keyboard controls and data tests.
export const policies = ['Reset', 'Fixed', 'Succession'];
export const metrics = ['Student score', 'Runnable', 'Eligible'];
const ids = ['reset', 'fixed', 'succession'];

export function chartData(report, csv) {
  const {roots,anchor,exposure} = report;
  if (report.note !== 'rsi-generations' || roots.length !== 12 || new Set(roots).size !== 12 ||
      report.policies.join('/') !== ids.join('/')) throw Error('Invalid generation study');
  // Numeric projection and fixed policy names. No free-text fields.
  const [header,...lines] = csv.trim().split(/\r?\n/).map(row=>row.split(','));
  const rows = new Map();
  for(const fields of lines) {
    if (fields.length !== header.length) throw Error('Unexpected CSV width');
    const r=Object.fromEntries(header.map((h,i)=>[h,fields[i]]));
    const key=[r.seed,r.generation,r.policy].join('/');
    if (rows.has(key)) throw Error('Duplicate fit');
    rows.set(key,r);
  }
  if (rows.size!==144) throw Error('Missing trial');
  const tracks = roots.map(s=>[1,2,3,4].map(g=>ids.map((a,j)=>{
    const key=[s,g,(g===1 && j===2) ? 'fixed' : a].join('/');
    const r=rows.get(key);
    if (!r || +r.score_pct!==anchor.per_root[s][g-1][j] || +r.attempts!==1200 ||
        +r.screened>96 || +r.eligible>+r.screened || +r.eligible<0 || +r.unique>1200 ||
        (+r.eligible>=6 ? +r.updates!==5 : +r.updates!==0)) throw Error('Inconsistent study metrics for '+key);
    return [+r.score_pct,+r.unique,+r.eligible,+r.updates,+r.screened,r.source];
  })));
  const mean = anchor.scores_pct.map((vals,g)=>vals.map((score,j)=>{
    const p=exposure.by_round[g][j];
    const all=tracks.map(track=>track[g][j]);
    const src=new Set(all.map(entry=>entry[5]));
    if (Math.abs(all.reduce((sum,t)=>sum+t[0],0)/roots.length-score)>1e-7 ||
        p.unique!==all.reduce((sum,t)=>sum+t[1],0) || p.eligible!==all.reduce((sum,t)=>sum+t[2],0))
      throw Error('Broken pairing between ledger and results');
    return [score,p.unique/roots.length,p.eligible/roots.length,p.updates,p.screened/roots.length,src.size===1 ? all[0][5] : 'mixed'];
  }));
  const bands = [1,2,3,4].map(g=>['reset','fixed'].map(k=>anchor.contrasts['g'+g+'_vs_'+k]));
  return {roots,tracks:[mean,...tracks],bands};
}

export function format(value,metric,individual=false){
  return metric===0 ? value.toFixed(3)+'%' : value.toFixed(individual ? 0 : 1);
}

export function signed(x,n=3){
  const y=Number(x.toFixed(n));
  return (y<0?'−':y>0?'+':'')+Math.abs(y).toFixed(n);
}

// Only compare scores within one root. A common G1 observation is used once.
export function rootEffects(grid) {
  const slope=x=>x.reduce((t,v,i)=>t+(v-x[0])*(i-1.5),0)/5;
  const columns=[0,1,2].map(k=>grid.map(row=>row[2]-(k===2?0:row[k])));
  const [reset,fixed,own]=columns;
  return [[fixed[3],reset[3],own[3]-own[0]],[slope(fixed),slope(reset),slope(own)]];
}

export function outcome(value){
  return value>1e-8?'gain':value< -1e-8?'loss':'tie';
}

export function effectLabel(value){
  if(outcome(value)==='tie')return '0.000';
  if(Math.abs(value)<.0005)return value>0?'+<0.001':'−<0.001';
  return signed(value);
}

export function axis(lines,metric){
  const values=lines.flat();
  if (!values.every(Number.isFinite)) throw Error('Invalid chart coordinates');
  const min=Math.min(...values),max=Math.max(...values);
  if(metric) {
    const step=metric===1 ? 25 : 2;
    return [0,Math.max(4*step,Math.ceil(max/(4*step))*4*step)];
  }
  const raw=Math.max((max-min)*1.32,.2);
  const step=[.05,.1,.15,.2,.25,.5,1,2,3,5,10,20,25].find(s=>4*s>=raw) || 25;
  const start=Math.min(Math.max(0,Math.floor(((max+min)/2-2*step)/step)*step),100-4*step);
  const lower=Math.min(min,start);
  return [lower,Math.min(100,Math.max(start+4*step,Math.ceil((max+step*.1)/step)*step))];
}

export function plot(data,selection=0,metric=0,current=3) {
  const track=data.tracks[selection];
  const lines=ids.map((id,i)=>track.map(cell=>cell[i][metric]));
  const [low,high]=axis(lines,metric);
  const unit=metric===0?'%':'';
  const ticks=Array.from({length:5},(_,i)=> {
    const y=low+(high-low)*(4-i)/4;
    return y.toFixed(metric===0 ? (Math.abs(y*100-Math.round(y*100))>1e-6 ? 3:2) : 0)+unit;
  });
  const points=lines.map(line=>line.map((v,i)=>[i*100+50,(high-v)/(high-low)*160]));
  const paths=points.map(a=>a.map(p=>p.join(',')).join(' '));
  const cell=track[current];
  const individual=selection!==0;
  const values=cell.map(c=>format(c[metric],metric,individual));
  const diff=(i)=>signed(cell[2][metric]-cell[i][metric],metric===0?3:individual?0:1)+(metric===0?' pp':'');
  const stage='G'+(current+1);
  const sources=cell.map(v=>{
    const x=v[5];
    if(x==='base')return 'Base model';
    if(x==='founder')return 'First teacher';
    if(x==='mixed')return 'Varies by seed';
    return x.replace(/^student-g([1-3])$/,'G$1 student');
  });
  const sentence=stage+' · '+(individual ? 'Seed '+data.roots[selection-1] : 'Mean of 12 seeds');
  const heading=metric===0?'Student score · zoomed scale':metric===1?'Distinct runnable puzzles per 1,200 attempts':'Eligible puzzles after screening up to 96';
  const notes=[];
  if(current===0)notes.push('Fixed and succession share one student per seed in G1.');
  if(metric===0&&!individual){
    const describe=i=>{
      const c=data.bands[current][i];
      return 'from '+signed(c.low)+' to '+signed(c.high)+' pp';
    };
    notes.push('The paired 95% interval runs '+describe(0)+' against reset'+(current===0?'':' and '+describe(1)+' against fixed')+'.');
  }else if(metric===1)notes.push('A puzzle must run and pass the duplicate filter. Its answer can still be wrong.');
  else if(metric===2)notes.push('Each student needs six eligible puzzles for five updates. A shortfall leaves the student untrained.');
  else notes.push('This is one training draw. Choose all seeds for intervals over both training draws and test questions.');
  const chosen=individual?[selection]:data.roots.map((_,i)=>i+1);
  for(const index of chosen){
    const group=data.tracks[index][current];
    for(const [a,t] of group.entries()){
      if(current===0&&a===2)continue;
      const label=policies[a]+(individual?'':' at seed '+data.roots[index-1]);
      if(t[4]<96)notes.push(label+' screened '+t[4]+' of 96 puzzles'+(t[3]===5?' and still completed all five updates.':'.'));
      if(t[3]===0)notes.push(label+' had only '+t[2]+' eligible puzzles. Its untrained '+stage+' student stays in the comparison.');
    }
  }
  return {ticks,paths,points,values,gaps:[diff(0),diff(1),'—'],sentence,stage,heading,
          caption:notes.join(' '),sources,lines,
          summary:sentence+'. '+heading+'. '+policies.map((a,i)=>a+' '+values[i]).join(', ')+'.'};
}

export function mountGenerationCharts(doc) {
  mountPairs(doc);
  for(const container of doc.querySelectorAll('[data-traces]')){
    const data=JSON.parse(container.dataset.traces);
    const element=(s)=>container.querySelector(s);
    const all=(s)=>Array.from(container.querySelectorAll(s));
    const picker=container.querySelector('select[data-seed]');
    const choices=all('[data-measure]');
    const buttons=all('[data-round]');
    const fill=(s,words)=>all(s).forEach((el,i)=>el.textContent=words[i]);
    let m=0, g=3;
    function refresh(announce=true){
      const v=plot(data, Number(picker.value),m,g);
      choices.forEach((el,i)=>el.setAttribute('aria-pressed',String(i===m)));
      buttons.forEach((el,i)=>el.setAttribute('aria-pressed',String(i===g)));
      fill('[data-axis]',v.ticks);
      fill('[data-source]',v.sources);
      fill('[data-reading]',v.values);
      fill('[data-gap]',v.gaps);
      all('[data-curve]').forEach((el,i)=>el.setAttribute('points',v.paths[i]));
      all('[data-point]').forEach(el=>{
        const [a,j]=el.dataset.point.split(',').map(Number);
        el.style.setProperty('--y',v.points[a][j][1]/1.6+'%');
      });
      element('[data-band]').style.setProperty('--slot',String(g));
      element('[data-current]').textContent=v.sentence;
      all('[data-trial]').forEach(t=>t.toggleAttribute('data-chosen',t.dataset.trial===picker.value));
      element('[data-caption]').textContent=v.caption;
      element('[data-heading]').textContent=v.heading;
      element('[data-stage]').textContent=v.stage;
      element('[data-value-label]').textContent=m===0?'Score':'Count';
      element('[data-gap-label]').textContent=m===0?'Gap (pp)':'Gap';
      element('[data-unit]').textContent=m===0?'A percentage point is abbreviated pp.':Number(picker.value)?'':'Counts are per seed.';
      if(announce)element('[data-update]').textContent=v.summary;
    }
    for(const [which,controls] of [choices,buttons].entries()) {
      controls.forEach((el,i)=>{
        el.removeAttribute('disabled');
        el.addEventListener('click',()=>{
          if(which===0)m=i;else g=i;
          refresh();
        });
        el.addEventListener('keydown',event=>{
          const k=event.key;
          if(!['ArrowLeft','ArrowRight','Home','End'].includes(k))return;
          event.preventDefault();
          const n=controls.length;
          const dest=k==='Home'?0:k==='End'?n-1:(i+(k==='ArrowRight'?1:-1)+n)%n;
          controls[dest].focus();
          controls[dest].click();
        });
      });
    }
    const groupButtons=all('[data-effect-choice]');
    const groups=all('[data-effect-group]');
    function showGroup(i){
      groups.forEach((t,k)=>{t.hidden=i!==k});
      groupButtons.forEach((b,k)=>b.setAttribute('aria-pressed',String(k===i)));
    }
    groupButtons.forEach((b,k)=>b.addEventListener('click',()=>showGroup(k)));
    showGroup(0);
    picker.addEventListener('change',()=>refresh());
    window.addEventListener('pageshow',()=>refresh(false));
    refresh(false);
    container.dataset.interactive='true';
  }
}

// These two descriptive tables live in the public methods appendix.
// The first-pass both-correct counts must agree with the independent replay.
export function pairDetails(methods,paired) {
  function table(name,n) {
    const first='| '+name+' | Repeated | Both right | Both wrong | Invalid | Single hits |';
    const sections=methods.split(first+'\n');
    if(sections.length!==2)throw Error('Missing paired diagnostic '+name);
    const rows=sections[1].split('\n\n')[0].split('\n').slice(1);
    return rows.map(line=>{
      const [label,...values]=line.split('|').slice(1,-1).map(s=>s.trim());
      if(!label||values.length!==5||values.some(k=>!/^\d+$/.test(k)))throw Error('Invalid pair counts');
      const [same,correct,reversed,invalid,hits]=values.map(Number);
      if(same+correct+reversed+invalid!==n||hits<2*correct+same||hits>2*correct+same+invalid)throw Error('Invalid pair budget');
      return {label,same,correct,reversed,invalid,hits,n};
    });
  }
  const endpoints=table('Student',6144);
  const families=table('Family',768);
  if(endpoints.length!==5||families.length!==8)throw Error('Incomplete pair breakdown');
  const values=[...paired.scores_pct[0].slice(0,2),...paired.scores_pct[1]];
  const verify=(r,v)=>{
    if(!Number.isFinite(v)||Math.abs(100*r.correct/r.n-v)>1e-7)throw Error('Pair totals differ from replay');
  };
  endpoints.forEach((r,i)=>verify(r,values[i]));
  families.forEach(r=>verify(r,paired.per_family[r.label.toLowerCase()]?.[1]?.[2]));
  const full=endpoints[4];
  for(const k of ['same','correct','reversed','invalid','hits','n']){
    if(families.reduce((sum,r)=>sum+r[k],0)!==full[k])throw Error('Family count mismatch');
  }
  return [{...full,label:'All eight families'},...families];
}

export const pairLabels=['Same choice','Both right','Both wrong','Invalid pair'];
export function describePair(row) {
  const {label,same,correct,reversed,invalid,hits,n}=row;
  const num=x=>x.toLocaleString('en-US');
  const percent=(x,total)=>total?(100*x/total).toFixed(2)+'%':'—';
  const parts=[same,correct,reversed,invalid];
  const rate=percent(correct,n);
  const validChanges=correct+reversed;
  return {
    total:num(n),rate,one:percent(hits,n*2),hits:num(hits),
    widths:parts.map(x=>100*x/n+'%'),counts:parts.map(num),shares:parts.map(x=>percent(x,n)),
    conditional:validChanges?num(correct)+' of '+num(validChanges)+' valid changes got both answers right ('+percent(correct,validChanges)+').':'There were no valid changes.',
    summary:label+'. The model repeated its choice on '+percent(same,n)+' of pairs and got both answers right on '+rate+'.'
  };
}
function mountPairs(doc) {
  for(const fig of doc.querySelectorAll('[data-pair-table]')){
    const rows=JSON.parse(fig.dataset.pairTable);
    const picker=fig.querySelector('select[data-family]');
    function update(){
      const v=describePair(rows[Number(picker.value)]);
      for(const key of ['total','rate','one','conditional','summary']){
        fig.querySelector('[data-pair-'+key+']').textContent=v[key];
      }
      for(const key of ['counts','shares','widths']){
        fig.querySelectorAll('[data-pair-'+key+']').forEach((e,i)=>{
          if(key==='widths')e.style.width=v.widths[i];
          else e.textContent=v[key][i];
        });
      }
    }
    picker.addEventListener('change',update);
    window.addEventListener('pageshow',update);
    update();
    fig.dataset.interactive='true';
  }
}
