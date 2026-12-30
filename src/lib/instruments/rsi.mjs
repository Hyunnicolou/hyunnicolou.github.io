import {frame,series,sub,mean,pct,pp,fmt,esc,hit,plate,art,arrow,label,strip,note,bars,cap,matrix,dots,process as device,A,B,I,M,P} from './format.mjs';
import {icon,path,box,circle,each} from './plates.mjs';

const lesson=(id,tab,q,n,src,...args)=>series(id,tab,q,'rsi-'+n,src,...args);
const total=(rows,key)=>rows.reduce((a,s)=>a+s[key],0);

export function rsi(data){
  const {suites,teacher_checks:checks,student_training:train}=data.teacher;
  const student=m=>mean(suites.map(s=>s.means[m]));
  function teacher(key){
    const base=key==='base',u=train.updated,t=train[key];
    const gap=student('updated')-student(key);
    const who=base?'Untuned model':key==='static'?'Original teacher':'Second update';
    const branch=(k,name,y,ink)=>icon(k==='base'?'ledger':'press',277,y-39,78)+
      label(130,y-12,name,18,ink,600,'start')+
      label(130,y+13,k==='base'?'No fine-tuning':checks[k].solved+' puzzles',16,I,400,'start')+
      arrow(362,416,y,ink)+label(434,y+5,k==='base'?'0 steps':train[k].steps+' steps',17,I,500,'start')+
      label(627,y+6,pct(student(k),3),20,ink,600,'end');
    const row=(k,name,y,ink)=>icon(k==='base'?'ledger':'press',0,y-37,75)+
      label(83,y-5,name,16.5,ink,600,'start')+
      label(83,y+19,k==='base'?'No fine-tuning':checks[k].solved+' puzzles · '+train[k].steps+' steps',14,I,400,'start')+
      label(361,y+2,pct(student(k),3),19,ink,600,'end');
    const hero=plate([196,icon('book',0,41,110)+
      path('M103 96H115V41H122M115 96V151H122',A,2)+circle(115,96,3,'white',A)+
      path('M125 96H627','#c9d6e4',1,'none','stroke-dasharray="3 5"')+
      branch(key,who,41,'#465c76')+branch('updated','First update',151,A)],
      [161,row(key,who,38,'#465c76')+path('M7 80H359','#d1deea',1)+row('updated','First update',122,A)],
      who+' student score '+pct(student(key),3)+'. First update '+pct(student('updated'),3)+'.');
    const contrast=suites.map(s=>({name:s.suite,d:s.means.updated-s.means[key]}));
    const scale=Math.max(.03,...contrast.map(s=>Math.abs(s.d)));
    const chart=cap('Student score difference by benchmark · percentage points')+
      `<div class="gi-deltas">`+contrast.map(({name,d})=>`<div><span>${esc(name.replace('ScienceQA_IMG','ScienceQA'))}</span><div aria-hidden="true"><i style="left:${fmt(50+Math.min(0,d/scale)*50)}%;width:${fmt(50*Math.abs(d)/scale)}%;background:${d<0?B:A}"></i></div><b>${pp(d).replace(' pp','')}</b></div>`).join('')+'</div>';
    return frame(hero+chart+note('In the original pilot, the two teachers supplied different training budgets. I average eight score differences before rounding.'),
      pp(gap),'Mean difference from the selected baseline',
      base?'The student improved on the untuned model. That comparison includes the effect of training a student at all. Switch to the original teacher to compare two trained students.':
      key==='static'?`The updated teacher produced ${checks.updated.solved} solvable puzzles, up from ${checks.static.solved}. Its student improved on ${total(suites,'improved')} items and got worse on ${total(suites,'worse')}. Equal counts can still carry different weights.`:
      'The second update produced more usable puzzles. The students also received different amounts of training, so a score difference mixes several changes.',
      base?'The untuned baseline never saw the generated examples.':`Pilot with one student fit per teacher. The comparison used ${u.steps} and ${t.steps} optimizer steps. These runs cannot establish a repeatable recursive gain.`);
  }
  const labels={router_first:'Clue first',router_last:'Clue last',renamed:'Renamed'};
  function ask(key){
    const x=data['two-questions'],r=x.conditions[key];
    return frame(device('book','press',r.router_first+' of '+x.groups,'Asked for the routing clue first',labels[key])+
      bars([['Clue first',r.router_first,r.router_first+' / '+x.groups],['Correct answer',r.correct,r.correct+' / '+x.groups,'slate'] ],x.groups,'Same task groups')+
      note('In the paired check, only the routing clue changes. Eligibility depends on the first question.'),
      r.both_routes_correct+' / '+r.paired_flip_tests,'Correct on both routes when tested',
      'I kept the 8B model frozen. Moving a clue in the menu changed how often the model asked for it. Following an available clue and choosing to ask for it are separate abilities.',
      'The paired score is conditional on asking first. Comparing those rates directly would compare different subsets.');
  }
  function editor(key){
    const same=key==='cue',raw=data['fixed-editor'].handwritten;
    const rows=Object.values(raw);const n=total(rows,'blocks'),matched=total(rows,same?'cue_matches':'ignore_matches');
    return frame(device('book','press',matched+' matches','Same starting program',same?'Read the cue':'Ignore the cue')+
      matrix(['Generation','A','B','Controls'],[
        ['First',...rows.slice(0,2).map(x=>x[same?'cue_matches':'ignore_matches']+' / 12'),'—'],
        ['Second',...rows.slice(2,4).map(x=>x[same?'cue_matches':'ignore_matches']+' / 12'),total(rows.slice(4),same?'cue_matches':'ignore_matches')+' / 24']])+
      note('The match requires every field of the winning program to agree. Each of 12 blocks contributes six comparisons.'),
      matched+' / '+n,'Program matches with the fixed editor',
      same?`In ${total(rows.slice(0,2),'blocks')-total(rows.slice(0,2),'cue_same_reads')} of the 24 first-generation comparisons, a different set of readings led to exactly the same program. Exhaustive search and tie order erased the difference.`:
      'Ignoring the cue keeps the first-generation winners but changes later programs. The comparison separates the value of a cue from the value of inheriting an editor.',
      'I designed this control after seeing the sandbox. The 72 comparisons share 12 histories.');
  }
  function memory(k){
    const row=data.memory.retrieval[k],change=row.real-data.memory.retrieval['0'].real;
    return frame(device('book','ledger',row.route_correct+' / '+row.total,'Correct routing decisions',k+' labels shown')+
      bars([['Own labels',row.real,pct(row.real)],['Donor labels',row.donor,pct(row.donor),'slate'],['Opposite',row.opposite,pct(row.opposite),'warm']],1,'Digit accuracy · same two frozen classifiers')+
      note('The pixels are unchanged. The task determines which label mapping to use.'),
      pct(row.real),'Accuracy with the task’s own labels',
      `Relative to zero labels, the difference is ${pp(change)}. The selector can recover an existing skill without updating either classifier. The donor control tests whether the labels identify the current task.`,
      'This is retrieval among known mappings. It does not show a new learning procedure emerging.');
  }
  function bits(...values){
    const code=values.join(''),ranks=data['two-bits'].rankings;
    const item=ranks.mean.find(r=>r[0]===code);
    const all=['cpython','email','numpy'].map(k=>ranks[k].find(r=>r[0]===code)[1]);
    const better=ranks.mean.filter(r=>r[1]>item[1]+1e-10).length;
    const switches=(compact)=>each(4,i=>{
      const on=values[i]==='1',x=(i+.5)*(compact?91.5:160),c=on?A:'#567391';
      return label(x,21,['00','01','10','11'][i],compact?16:18,I,600)+path('M'+x+' 31v22',c,2)+circle(x,49,4,'white',c)+
        path('M'+x+' 49l'+(on?26:-26)+' 22',c,3)+circle(x-26,73,4,on?'white':c,c)+circle(x+26,73,4,on?c:'white',c)+label(x,109,on?'Switch':'Keep',compact?16:19,c,600)+
        hit(i,on?'0':'1',x-(compact?42:60),1,compact?84:120,116);
    });
    return frame(plate([121,switches(false)],[119,switches(true)],'Four decisions encode rule '+code)+bars(['CPython','Email','NumPy'].map((n,i)=>[n,all[i],pct(all[i])]),1,'Accuracy for rule '+code)+
      note('A 1 in a probe history means disagreement with the old version. Choose Keep or Switch for each history. The bars use the same rule on all three projects.'),
      pct(item[1]),'Mean accuracy · rule '+code,`Of the 16 possible rules, ${better} score higher. Relative to keeping every answer, this rule repairs ${pct(item[2])} of all decisions and breaks ${pct(item[3])}.`,
      'Exact calculation under the pilot’s assumed frequencies. A fixed truth table reaches the ceiling on these three tasks.');
  }
  function transfer(k){
    const x=data['when-to-edit'],s=x.by_budget.first[k],fixed=x.fixed[k],f=s.feedback;
    const compact=[f.corrected,f.broken].map((p,i)=>{
      const y=12+i*58,ink=i?B:A;
      return label(5,y+5,i?'Broken':'Corrected',16,ink,600,'start')+
        box(5,y+16,349,12,1,'#e7edf3','none')+box(5,y+16,p*349/.3,12,1,ink,'none')+label(354,y+5,pct(p),16,ink,600,'end');
    }).join('');
    return frame(plate([123,icon('press',12,0,112)+
      label(144,30,'Corrected',17,A,600,'start')+label(144,93,'Broken',17,B,600,'start')+
      [f.corrected,f.broken].map((p,i)=>box(146,40+63*i,360,12,1,'#e7edf3','none')+box(146,40+63*i,p*1200,12,1,i?B:A,'none')+label(620,53+63*i,pct(p),20,i?B:A,600,'end')).join('')],[110,compact],
      'Corrected '+pct(f.corrected)+' and broke '+pct(f.broken)+' of all answers.')+
      bars([['Keep every answer',fixed.keep,pct(fixed.keep),'slate'],['Labeled feedback',f.acc,pct(f.acc)],['Masked feedback',s.masked.acc,pct(s.masked.acc),'warm'],['Fixed tree',fixed.tree,pct(fixed.tree),'slate']],1,'First-draw accuracy')+
      note('The upper bars span 0 to 30% of all decisions. Each of three pilot projects has equal weight.'),
      pp(f.acc-fixed.keep),'Change from keeping every old answer',
      +k?`The labeled editor scored ${pp(f.acc-s.masked.acc)} relative to the masked control. Every change can also overwrite a correct answer. The policy that never edits exposes that cost.`:
      'No discrepancy is visible. The editing interface forces all rules to keep the original prediction, so the agreement is built in.',
      'Two probes were the planned comparison. Probe count measures a budget, not elapsed time or successive retraining.');
  }
  return [
    lesson('teacher','Teacher','What did the original teacher pilot show?','teacher','4B training pilot',[sub('compare','Compare with',[['base','Untuned model'],['static','Original teacher'],['second','Second update']])],['static'],teacher,['base']),
    lesson('inquiry','Inquiry','Can it ask for the clue it knows how to use?','two-questions','Frozen 8B model',[sub('menu','Clue menu',Object.entries(labels).map(([k,v])=>[k.replace('_','-'),v]))],['router-last'],k=>ask(k.replace('-','_')),['router-first']),
    lesson('inheritance','Inheritance','Could a fixed editor reproduce the winners?','fixed-editor','Program comparison',[sub('cue','Control',[['cue','Read cue'],['ignore','Ignore cue']])],['cue'],editor,['ignore']),
    lesson('memory','Memory','How much can a selector recover?','memory','Frozen classifiers',[sub('labels','Labels',[0,1,2,4,8,16])],['4'],memory,['0']),
    lesson('rules','16 rules','Choose a response to each two-probe history','two-bits','Exact enumeration',['00','01','10','11'].map(k=>sub('h'+k,k,[['0','Keep'],['1','Switch']])),['0','1','1','1'],bits,['0','0','0','0']),
    lesson('transfer','Edits','When does fixing answers do more harm?','when-to-edit','Transfer pilot',[sub('budget','Probes',[0,1,2,4])],['2'],transfer,['4'])
  ];
}
