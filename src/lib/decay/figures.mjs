// Shared by the static render and the browser. All values come from the paired runs.
const ink='#18213c', blue='#203fa5', red='#b73f1d', grey='#59677c';
const fmt=(v,n=2)=>Math.abs(v).toFixed(n);
const num=(v,n=2)=>Math.abs(v)<.5*10**-n?fmt(0,n):(v<0?'−':'')+fmt(v,n);
const sign=(v,n=2)=>v>0&&Math.abs(v)>=.5*10**-n?'+'+fmt(v,n):num(v,n);
const pct=(v,n=2)=>num(v*100,n)+'%';
const pp=x=>sign(100*x)+' pp';
const bp=x=>sign(1e4*x)+' bp';
const unit=(x,m=100,d=2)=>num(x*m,d);
const bounds=([,a,b],m=100,d=2)=>`95% interval ${unit(a,m,d)} to ${unit(b,m,d)}`;
const ys=(v,min,max,t,h)=>t+h-h*(v-min)/(max-min);
const words=(x,y,t,anchor='middle',color=grey,size=16)=>`<text x="${x}" y="${y}" fill="${color}" font-size="${size}" text-anchor="${anchor}">${t}</text>`;
const rule=(a,b,c,d,col='#d4dae4',width=1,extra='')=>`<path d="M${a} ${b}L${c} ${d}" stroke="${col}" stroke-width="${width}" ${extra}/>`;
const mark=(x,y,c,r=5,fill='#fffefa')=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${c}" stroke-width="2.4"/>`;
const svg=(label,width,height,content)=>`<svg class="dc-chart" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${label}">${content}</svg>`;
const key=(caption,tone='navy')=>`<span class="dc-key dc-${tone}">${caption}</span>`;
const legend=(...items)=>`<div class="dc-legend">${items.join('')}</div>`;
const ledger=(...items)=>`<dl class="dc-ledger">${items.map(([label,v])=>`<div><dt>${label}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
const stat=(label,value,detail)=>`<div class="dc-stat"><span>${label}</span><strong>${value}</strong><span>${detail}</span></div>`;
const note=t=>`<p class="dc-explain">${t}</p>`;
function dataTable(caption,head,rows,selected=-1){
  const header=head.map(h=>`<th scope="col">${h}</th>`).join('');
  const body=rows.map(([label,...cells],i)=>
    `<tr${i===selected?' class="dc-mark"':''}><th scope="row">${label}</th>`+
    cells.map(value=>`<td>${value}</td>`).join('')+'</tr>').join('');
  return `<table><caption>${caption}</caption><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table>`;
}
const band=(v,m=100,d=2)=>unit(v[1],m,d)+' to '+unit(v[2],m,d);
function result(text,chart,message,caption,table){
  return {text,chart,message,caption,table};
}

export const defaults = {
  mechanisms:{world:'0',age:'4',reset:'-1'},
  replay:{model:'0',ticks:'0',subset:'all'},
  paths:{history:'own',turn:'8'},
  ranks:{period:'full',age:'6',signal:'credit'},
  alpha:{period:'full',bench:'freshMinusSix',cost:'10'}
};
const descriptions={
  mechanisms:'In each world one link weakens at the same rate. Switch the weak link, then restore just one link to its original strength.',
  replay:'Keep the latest request identical. Compare the controller’s actual earlier choice with a single X meaning “no choice recorded”.',
  paths:'Rotate the same questions through all eight turns. Keep scoring each path after its first error.',
  ranks:'Hold the outcome month fixed and move the eleven-month ranking window into the past. Age zero already skips one month.',
  alpha:'Compare monthly returns before expenses, after a hypothetical charge and after controlling for common exposures.'
};
const labels=['Relation','Signal','Execution'];
const periodOptions=[['full','1966–2025'],['early','1966–95'],['late','1996–2025']];
const opt=(name,title,rows,v)=>`<fieldset class="dc-choice"><legend>${title}</legend><div style="--cols:${rows.length}">${rows.map(([id,text])=>`<label><input type="radio" name="${name}" value="${id}"${String(id)===v?' checked':''}/><span>${text}</span></label>`).join('')}</div></fieldset>`;
const slider=(name,title,min,max,v)=>`<div class="dc-range"><label for="dc-${name}">${title} <output for="dc-${name}" data-meter="${name}">${v}</output></label>
<div><button type="button" data-step="-1" aria-label="Decrease ${title}">−</button><input id="dc-${name}" type="range" min="${min}" max="${max}" value="${v}" name="${name}"/><button type="button" data-step="1" aria-label="Increase ${title}">+</button></div></div>`;
export function controlHTML(k) {
  const d=defaults[k], field=(name,label,items)=>opt(k+'-'+name,label,items,d[name]);
  const groups={
    mechanisms:()=>field('world','Which link weakens?',labels.map((n,i)=>[i,n]))+slider('age','Age in steps',0,16,d.age)
      +field('reset','Restore one link',[[-1,'None'],[0,'Relation'],[1,'Signal'],[2,'Execution']]),
    replay:()=>field('model','Checkpoint',[[0,'Qwen2.5 1.5B'],[1,'Qwen2.5 0.5B'],[2,'SmolLM2 1.7B'],[3,'Qwen3 4B']])+
      '<p class="dc-instruction" data-extended hidden>Exploratory comparison on all 768 cases, without intervening turns. Each model uses its own chat template.</p>'+field('ticks','Intervening exchanges',[[0,'None'],[4,'Four status checks']])
      +field('subset','Best depot now',[['all','All cases'],['stable','Same'],['reversed','Changed']]),
    paths:()=>field('history','Previous turns',[['own','Keep replies'],['mask','Use X'],['fresh','Start fresh']])+slider('turn','Turn',1,8,d.turn),
    ranks:()=>field('period','Outcome months',periodOptions)+field('age','Compare age zero with',[0,1,3,6,12].map(i=>[i,i+' mo']))
      +field('signal','Measure',[['credit','Pair ordering'],['ic','Rank IC']]),
    alpha:()=>field('period','Outcome months',periodOptions)+field('bench','Compare the fresh ranking with',[['freshMinusSix','Six months old'],['freshMinusEqual','Equal weights'],['freshMinusDrift','No trade']])
      +field('cost','Cost per dollar bought or sold',[[0,'0 bp'],[10,'10 bp'],[50,'50 bp']])
  };
  return `<p class="dc-instruction">${descriptions[k]}</p>`+groups[k]();
}
function plot({label,xs,xticks=xs,lines,levels,selected,fmtY,baseline,topLabel}){
  const w=560,h=248,left=67,right=532,top=28,bottom=208;
  const project=x=>left+(x-xs[0])/(xs.at(-1)-xs[0])*(right-left);
  const y=v=>ys(v,levels[0],levels.at(-1),top,bottom-top);
  const X=project(selected);
  const grid=levels.map(v=>rule(left,y(v),right,y(v),v===baseline?'#75829b':'#dce2ed',v===baseline?1.4:1,'stroke-dasharray="'+(v===baseline?'5 4':'2 3')+'"')+words(left-12,y(v)+6,fmtY(v),'end')).join('');
  const axis=xticks.map(i=>words(project(i),236,i,'middle',i===selected?ink:grey,17)).join('');
  const paths=lines.map(({vals,color,dashed,points,intervals},index)=>{
    const data=vals.map((v,j)=>[project(xs[j]),y(v)]);
    const whisker=(a,low,high)=>rule(a,y(low),a,y(high),color,1.5)+rule(a-5,y(low),a+5,y(low),color,1.5)+rule(a-5,y(high),a+5,y(high),color,1.5);
    const bars=intervals?intervals.map((ci,j)=>whisker(project(xs[j]),ci[1],ci[2])).join(''):'';
    const curve=`<polyline points="${data.map(p=>p.join(',')).join(' ')}" stroke="${color}" stroke-width="${dashed?2.5:3.25}" ${dashed?'stroke-dasharray="6 5"':''} fill="none" stroke-linejoin="round"/>`;
    const dots=data.map(([x,v],j)=>xs[j]===selected?mark(x,v,color,6.5,color)+mark(x,v,'#fffefa',2.3):
      points?mark(x,v,color,4):'').join('');
    return bars+curve+dots;
  }).join('');
  return svg(label,w,h,grid+axis+rule(X,top,X,bottom,'#7888a3',1.3,'stroke-dasharray="4 4"')+paths+
     words(X,17,topLabel,X<118?'start':X>475?'end':'middle',ink,16));
}
function mechanisms(data,d){
  const {names,worlds,base}=data.channels, wi=+d.world, ri=+d.reset, t=+d.age;
  const series=worlds[names[wi]], row=series[t];
  const means=row.means.map((x,i)=>i===ri?base[i]:x);
  const after=ri===-1?row.edge:row.reset[ri];
  const heading=['The outcome is less predictable from the hidden state.','The signal is a less faithful reading of the hidden state.','The action departs more often from the signal.'][wi];
  const message=t===0?'At step zero every link is at its starting strength. Move the age slider to create a loss.':
    ri===-1?'Each of the three worlds gives this edge. Try restoring a link to see which one matters.':
    ri===wi?'This intervention restores the entire lost edge. The other two links stayed at their initial strength.':
    'This reset leaves the edge unchanged. The link you restored was already at its starting strength.';
  const lines=[{vals:series.map(r=>r.edge),color:blue}];
  if(ri!==-1) lines.push({vals:series.map(r=>r.reset[ri]),color:red,dashed:true});
  const fig=plot({label:'Directional edge, initially 0.684, halving every four steps. '+message,xs:series.map(r=>r.age),
    xticks:[0,2,4,6,8,10,12,14,16],lines,levels:[0,.18,.36,.54,.72],selected:t,fmtY:x=>num(x),topLabel:'Step '+t});
  return {...result(stat('Directional edge',num(after,3),'Choice accuracy '+pct((1+after)/2,1)),
    legend(key('Before reset'),ri===-1?'':key('After reset','rust'),'<span>Age in steps</span>')+fig+
    ledger(...labels.map((label,i)=>[label+' strength',num(means[i],3)])),message,
    heading+' '+message+' Edge equals twice the probability of a correct binary choice minus one.',
    dataTable('Signed agreements at step '+t+'. The hidden state is observable in this constructed example.',
      ['Comparison','Before reset','With settings'],[
        ['Signal vs. outcome',num(row.beforeAction,3),num(means[0]*means[1],3)],
        ['Signal vs. state',num(row.proxyFidelity,3),num(means[1],3)],
        ['Action vs. signal',num(row.actionFidelity,3),num(means[2],3)],
        ['Action vs. outcome',num(row.edge,3),num(after,3)]
      ])),
    means,wi,ri};
}

function replay(data,d){
  let a;
  const extra=+d.model>=2;
  if(extra) {
    const root=d.model==='2'?'HuggingFaceTB/SmolLM2-1.7B-Instruct':'Qwen/Qwen3-4B-Instruct-2507';
    const s=data.stress.models[root].original;
    a={n:s.n,gap:s.gap,repaired:s.repair,harmed:s.damage,opposesForced:s.maps.oppose,
       followsForced:s.maps.copy,firstTop:s.validTop.first,
       scores:{recorded:{correct:s.recorded,validTop:s.validTop.recorded},
       mask:{correct:s.mask,choseA:s.maskA,validTop:s.validTop.mask},fresh:{correct:s.fresh,validTop:s.validTop.fresh}}};
  }else a=data.agent.models[+d.model][d.ticks][d.subset];
  const n=a.n,old=a.scores.recorded, masked=a.scores.mask, same=old.correct-a.harmed;
  const groups=[['Right both times',same,'#627599','slate'],['Repaired',a.repaired,blue,'navy'],
    ['Damaged',a.harmed,red,'rust'],['Wrong both times',n-same-a.repaired-a.harmed,'#d3dbe7','mist']];
  let count=0;
  const dots=groups.map(([,n,color])=>`<g fill="${color}">`+Array.from({length:n},()=>{
    const i=count++, x=i%48, y=Math.floor(i/48);
    return `<rect x="${x*11+2}" y="${y*11+2}" width="8.6" height="8.6" rx="2"/>`;
  }).join('')+'</g>').join('');
  const matrix=svg(`${n} episodes. ${a.repaired} repairs and ${a.harmed} damaged decisions.`,529,n/48*11+2,dots);
  const text=`The masked policy chose A ${masked.choseA} times and B ${n-masked.choseA} times. On ${a.opposesForced} cases it always opposed the forced letter, and on ${a.followsForced} it always copied it.`;
  const net=a.repaired-a.harmed;
  return result(stat('Mask minus recorded',pp(a.gap[0]),bounds(a.gap)+' pp'),
     ledger(['Recorded reply',old.correct+' / '+n],['Masked with X',masked.correct+' / '+n],['Fresh prompt',a.scores.fresh.correct+' / '+n])+
     matrix+legend(...groups.map(([k,v,,c])=>key(k+' · '+v,c))),
     `${sign(net,0)} correct decisions out of ${n}. ${text}`,
     `Each square represents an episode, grouped by its two outcomes. ${text} The interval resamples 96 blocks. ${extra?a.firstTop+' of '+n+' initial top tokens were A or B before the constraint.':'The model must choose A or B.'}`,
     dataTable(`Counts out of ${n}. “Valid” counts how often A or B was the top token before enforcing the choice. A correct constrained choice can still have an invalid top token.`,
       ['History','Correct','Valid'],[['recorded','Recorded reply'],['mask','Masked with X'],['fresh','Fresh prompt']].map(
          ([k,name])=>[name,a.scores[k].correct,a.scores[k].validTop])));
}

function paths(data,d){
  const p=data.paths, q=p[d.history].rounds,t=+d.turn,v=q[t-1],n=p.paths;
  const surv=v.atRisk?`${v.perfect} / ${v.atRisk}`:'No survivors';
  const extra=v.atRisk?'Among paths still perfect at entry, '+v.perfect+' of '+v.atRisk+' stayed perfect.':'No path entered this turn with a perfect record. There is no conditional rate for this turn.';
  const fig=plot({label:`Turn ${t}. ${v.correct} correct now. ${v.perfect} perfect through this turn.`,
    xs:q.map((_,i)=>i+1),lines:[{color:blue,vals:q.map(a=>a.current[0]),points:true},
      {color:red,vals:q.map(a=>a.survival[0]),points:true,dashed:true}],
    levels:[0,.2,.4,.6,.8],selected:t,fmtY:x=>pct(x,0),topLabel:'Turn '+t});
  const text=`${v.topAB} of ${n} first choices were A or B before enforcing the two-action rule.`;
  return result(stat('Perfect through turn '+t,pct(v.perfect/n),'Current accuracy '+pct(v.correct/n)),
    legend(key('Correct this turn'),key('Perfect so far','rust'),'<span>Turn number</span>')+fig+
    ledger(['Current',v.correct+' / '+n],['Perfect so far',v.perfect+' / '+n],['Given no earlier error',surv]),
    extra+' '+text,`Every question appears at every turn. ${extra} ${text}`,
    dataTable(`Turn ${t}, in percent of all ${n} paths. Intervals resample 32 question sets.`+
        (t>1?` From the preceding turn, ${v.recovered} paths went from wrong to right and ${v.regressed} from right to wrong.`:''),
      ['Measure','Rate','95% interval'],[
        ['Correct now',unit(v.current[0]),band(v.current)],
        ['Perfect so far',unit(v.survival[0]),band(v.survival)]
      ]));
}

function ranks(data,d){
  const section=data.panel.periods[d.period],a=section.ages,r=a[d.age], ix=[0,1,3,6,12], ic=d.signal==='ic';
  const ci=ix.map(i=>a[i][d.signal]);
  const label=ic?'Mean Spearman rank IC':'Pair ordering credit';
  const f=v=>ic?num(v,3):pct(v);
  const first=a[0][d.signal][0], selected=r[d.signal], gap=r.creditGap;
  const fig=plot({label:label+' at ages 0, 1, 3, 6 and 12 extra months. '+ci.map(c=>f(c[0])).join(', ')+'.',
    xs:ix,lines:[{vals:ci.map(c=>c[0]),intervals:ci,points:true,color:blue}],
    selected:+d.age,levels:ic?[-.06,-.03,0,.03,.06,.09,.12]:[.48,.49,.50,.51,.52,.53,.54],
    baseline:ic?0:.5,fmtY:x=>ic?num(x):pct(x,0),topLabel:`${d.age} mo`});
  const desc=ic?'Ranks compare all 30 industries within a month. A rank correlation of zero is the reference.':
    `The paired difference uses the same ${section.months} months. The figure gives each tied outcome half credit.`;
  return result(ic?stat('Rank IC at age '+d.age,f(selected[0]),bounds(selected,1,3)):
                   stat('Fresh minus age '+d.age,pp(gap[0]),bounds(gap)+' pp'),
    legend(key(label),'<span>95% intervals</span>','<span>Extra months</span>')+fig+
    (ic?ledger(['Age zero',f(first)],['Age '+d.age,f(selected[0])],['Difference',sign(first-selected[0],3)]):
    ledger(['Fresh credit',f(first)],['Age '+d.age+' credit',f(selected[0])],['Decisions changed',pct(r.changes)])),
    desc,desc+(ic?' The whiskers show uncertainty at each age.':
      ' The vertical lines show intervals at individual ages. The headline uses paired monthly differences.')+
      ' A 24-month circular bootstrap preserves whole cross-sections.',
    dataTable((ic?'Mean rank correlations':'Ordering credit in percent')+' over '+section.months+' months. Each interval covers one age. The selected age is highlighted.',
      ['Age','Estimate','95% interval'],ix.map((age,i)=>[age+' mo',f(ci[i][0]),ic?band(ci[i],1,3):band(ci[i])]),ix.indexOf(+d.age)));
}

function forest(series){
  const lo=Math.min(0,...series.map(([,v])=>v[1]*1e4)),hi=Math.max(0,...series.map(([,v])=>v[2]*1e4));
  const span=Math.max(Math.abs(lo),Math.abs(hi));
  const step=span>20?15:span>10?10:span>6?5:3;
  const loc=x=>304+145*x/(step*2);
  const grid=[-2,-1,0,1,2].map(k=>rule(loc(step*k),10,loc(step*k),201,k===0?ink:'#d0dbea',1,k===0?'':'stroke-dasharray="2 3"')+
     words(loc(step*k),224,sign(k*step,0))).join('');
  const rows=series.map(([name,values],i)=>{
    const y=34+i*47,col=i===1?red:blue;
    const [a,l,h]=values.map(t=>loc(t*1e4));
    return words(1,y+5,name,'start',ink,17)+rule(l,y,h,y,col,2.5)+rule(l,y-6,l,y+6,col,2)+rule(h,y-6,h,y+6,col,2)
      +mark(a,y,col,5,col)+words(552,y+5,sign(values[0]*1e4),'end',col,18);
  }).join('');
  return svg('Estimates in basis points per month. '+series.map(([k,z])=>k+' '+bp(z[0])+', '+bounds(z,1e4)).join('. '),560,236,grid+rows);
}
function alpha(data,d) {
  const p=data.panel.periods[d.period], e=data.exposure.periods[d.period][d.bench];
  const six=d.bench==='freshMinusSix', trade=d.bench!=='freshMinusDrift';
  const c=six?p.ages['6'].netGap:trade?p.equalGap:p.driftGap;
  const exposure=six?p.ages['6'].turn:trade?p.equal.turn:0;
  const turn=p.ages['0'].turn-exposure;
  const shift=e.six.alpha, raw=c['0'],net=c[d.cost];
  const stats=[['Gross gap',raw],['After cost',net],['Five factors',e.five.alpha],['Plus momentum',shift]];
  const msg=trade?`Both portfolios trade. Fresh turnover is ${fmt(100*turn,3)} percentage points ${turn>=0?'higher':'lower'} each month.`:
    'Only the fresh portfolio trades. The alternative keeps last month’s fresh weights after their returns, for one more month.';
  return result(stat('After the charge',bp(net[0]),bounds(net,10000)+' bp'),
    legend(key('Gross and gross intercepts'),key('After cost','rust'),'<span>bp per month</span>')+
    forest(stats)+
    ledger(['Fresh turnover',pct(p.ages[0].turn)],['Other turnover',pct(exposure)],['Momentum loading',num(e.six.mom[0],3)]),
    msg+' Gross exposures do not change with the cost setting.',
    msg+' The lower two rows are separate regressions of the gross gap. Each line is a 95% block interval. One basis point (bp) is 0.01 percentage points.',
    dataTable('Basis points per month. Only the second row includes the selected charge of '+d.cost+' bp per dollar traded. Both intercepts use gross returns.',
      ['Contrast','Estimate','95% interval'],stats.map(([name,v])=>[name,sign(v[0]*1e4),band(v,1e4)])));
}
export function display(key,data,v){
  return ({mechanisms,replay,paths,ranks,alpha})[key](data,v);
}
export function summaryHTML(info){
  return info.text+note(info.caption);
}
