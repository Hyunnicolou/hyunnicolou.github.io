import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chartData, plot, format, signed, policies, metrics, rootEffects, outcome, effectLabel, pairDetails, describePair} from '../src/lib/generations.mjs';

const read=file=>readFileSync('docs/'+file,'utf8');
const get=name=>read('data/rsi/'+name);
const report=JSON.parse(get('generations.json'));
const profiles=JSON.parse(get('generation-counts.json'));
const csv=get('generations.csv');
const [heading,...lines]=csv.trim().split(/\r?\n/);
const fields=heading.split(',');
const records=lines.map(row=>Object.fromEntries(row.split(',').map((v,i)=>[fields[i],v])));
const home=read('index.html'),paper=read('notes/rsi-generations/index.html'),guide=read('rsi/index.html');
const {roots,anchor,paired,audit,exposure}=report;
const ids=['reset','fixed','succession'];
const generations=[1,2,3,4];
const near=(a,b)=>assert(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-7,a+' != '+b);
const avg=A=>A.reduce((s,v)=>s+v,0)/A.length;
const ckey=(s,g,k)=>s+'-g'+g+'-'+(g===1&&k===2?'fixed':ids[k]);
const index=new Map(records.map(row=>[[row.seed,row.generation,row.policy].join('/'),row]));
const entry=(s,g,k)=>index.get([s,g,g===0?'founder':g===1&&k===2?'fixed':ids[k]].join('/'));

function reconstruct(data,n){
  const {columns,profiles}=data;
  assert.equal(new Set(columns).size,columns.length);
  const totals=Array(columns.length).fill(0);
  const groups=Object.values(profiles);
  assert.equal(groups.length,8);
  for(const group of groups){
    let count=0;
    for(const [rep,...values] of group){
      assert(Number.isInteger(rep)&&rep>0);
      assert.equal(values.length,columns.length);
      count+=rep;
      values.forEach((v,i)=>{assert(Number.isFinite(v)&&v>=0&&v<=1);totals[i]+=v*rep});
    }
    assert.equal(count,n);
  }
  const all=new Map(columns.map((key,i)=>[key,100*totals[i]/(n*8)]));
  return (s,g,k)=>all.get(ckey(s,g,k));
}

test('Every advertised student and teacher has one source and an accounted budget',()=>{
  assert.deepEqual(roots,[11003,11213,12409,13001,14011,15013,16001,17011,18013,19001,20011,21013]);
  assert.deepEqual(profiles.roots,roots);
  assert.deepEqual(report.policies,ids);
  assert.equal(lines.length,144);
  assert.equal(index.size,144);
  let trained=0,handovers=0,examples=0,attempts=0,samples=0;
  const complete=[];
  for(const s of roots){
    const founder=entry(s,0,0);
    assert.equal(founder.source,'base');
    assert.equal(+founder.attempts,560);
    assert.equal(+founder.screened,Math.min(+founder.unique,64));
    assert.equal(+founder.used,Math.min(12,+founder.eligible));
    assert.equal(+founder.updates,Math.ceil(+founder.used/4));
    assert.equal(founder.score_pct,'');
    let supported=+founder.updates>0;
    for(const g of generations)for(const k of (g===1?[0,1]:[0,1,2])){
      const row=entry(s,g,k);
      const parent=k===0?null:k===1?founder:entry(s,g-1,2);
      const tag=(!parent||+parent.updates===0)?'base':k===1?'founder':'student-g'+(g-1);
      assert.equal(row.source,tag);
      if(k===2&&tag!=='base')handovers++;
      assert.equal(+row.attempts,1200);
      assert(+row.runnable>=+row.unique&&+row.runnable<=1200&&+row.unique>=+row.first400&&+row.first400<=400);
      assert.equal(+row.screened,Math.min(+row.unique,96));
      assert(+row.eligible<=+row.solvable&&+row.solvable<=+row.screened);
      assert.equal(+row.samples,12*+row.screened);
      for(const j of [0,1]){
        const ref=entry(s,g,j);
        const same=+row['identical_'+ids[j]],kept=+row['both_kept_'+ids[j]],used=+row['shared_used_'+ids[j]];
        assert(same>=0&&same<=1200&&kept>=0&&kept<=Math.min(+ref.unique,+row.unique));
        assert(used>=0&&used<=Math.min(+ref.used,+row.used));
        if(k===j)assert.deepEqual([same,kept,used],[1200,+row.unique,+row.used]);
        if(k===0&&j===1)assert.deepEqual([same,kept,used],[+ref.identical_reset,+ref.both_kept_reset,+ref.shared_used_reset]);
      }
      const fitted=+row.eligible>=6;
      assert.equal(+row.used,fitted?6:0);
      assert.equal(+row.examples,fitted?12:0);
      assert.equal(+row.updates,fitted?5:0);
      assert.equal(+row.exposures,fitted?60:0);
      assert.equal(row.margin!=='',fitted);
      if(fitted)trained++;
      else supported=false;
      examples+=+row.exposures;
    }
    if(supported)complete.push(s);
  }
  for(const r of records){attempts+=+r.attempts;samples+=+r.samples}
  assert.equal(attempts,165120);
  assert.equal(audit.proposals,attempts);
  assert.equal(audit.answers_rechecked,samples);
  assert.equal(audit.student_pool_slots,132);
  assert.equal(audit.solved_curricula,trained);
  assert.equal(audit.student_updates,trained*5);
  assert.equal(audit.student_presentations,examples);
  assert.equal(audit.handoffs,handovers);
  assert.equal(audit.outputs_rescored,258048);
  assert.equal(audit.same_pixels,0);
  assert.deepEqual(audit.pair_redraws,[2,6,4,6]);
  assert.deepEqual(exposure.complete_roots,complete);
  assert.deepEqual(profiles.complete_roots,complete);
  assert.deepEqual(report.complete.roots,complete);
  assert.deepEqual([report.complete.seed,report.complete.pair_seed],[913059,913060]);
  assert(complete.length>=2);
  for (const [name,panel] of [['anchor',anchor],['paired',paired]]){
    const effects=complete.map(s=>{
      const grid=panel.per_root[s];
      return panel===anchor?rootEffects(grid).flat():[grid[1][2]-grid[1][1],grid[1][2]-grid[1][0],grid[1][2]-grid[0][2]];
    });
    const subset=report.complete[name],keys=anchor.decision.criteria.slice(0,effects[0].length);
    assert.deepEqual(Object.keys(subset),keys);
    for(const [i,key] of keys.entries()){
      const vals=effects.map(x=>x[i]),v=subset[key];
      near(avg(vals),v.pp);
      if(name==='anchor')near(v.pp,exposure.complete_contrasts[key]);
      assert.equal(v.wins,vals.filter(x=>outcome(x)==='gain').length);
      assert.equal(v.losses,vals.filter(x=>outcome(x)==='loss').length);
      assert.equal(v.wins+v.ties+v.losses,complete.length);
      assert(Number.isFinite(v.low)&&Number.isFinite(v.high)&&v.low<=v.high);
    }
  }
});

test('Complete screening histories match solver, puzzle and update counts in every round',()=>{
  const keep=exposure.complete_roots.filter(s=>records.filter(r=>+r.seed===s && +r.generation>0).every(r=>+r.screened===96));
  assert.deepEqual(keep,roots.filter(s=>![14011,19001,21013].includes(s)));
  assert.deepEqual(keep,exposure.screened_roots);
  assert.deepEqual(keep,profiles.screened_roots);
  const study=report.screened;
  assert.deepEqual(study.roots,keep);
  assert.deepEqual([study.seed,study.pair_seed],[913061,913062]);
  for(const s of keep)for(const g of generations)for(const k of [0,1,2]){
    const r=entry(s,g,k);
    assert.deepEqual([+r.attempts,+r.screened,+r.samples,+r.used,+r.updates],[1200,96,1152,6,5]);
  }
  for(const [name,panel] of [['anchor',anchor],['paired',paired]]){
    const values=keep.map(s=>{
      const a=panel.per_root[s];
      return panel===anchor?rootEffects(a).flat():[a[1][2]-a[1][1],a[1][2]-a[1][0],a[1][2]-a[0][2]];
    });
    assert.deepEqual(Object.keys(study[name]),anchor.decision.criteria.slice(0,values[0].length));
    for(const [i,c] of Object.values(study[name]).entries()){
      const v=values.map(row=>row[i]);
      near(avg(v),c.pp);
      assert.equal(c.wins,v.filter(x=>outcome(x)==='gain').length);
      assert.equal(c.ties,v.filter(x=>outcome(x)==='tie').length);
      assert.equal(c.losses,v.filter(x=>outcome(x)==='loss').length);
      assert(Number.isFinite(c.low)&&Number.isFinite(c.high)&&c.low<=c.high);
    }
  }
  const data=chartData(report,csv);
  assert.match(plot(data,roots.indexOf(14011)+1,1,2).caption,/screened 90 of 96/);
  assert.match(plot(data,roots.indexOf(19001)+1,0,3).caption,/screened 93 of 96/);
  assert.match(plot(data,roots.indexOf(21013)+1,2,1).caption,/untrained G2 student/);
});

test('Question counts independently reconstruct every fit and both common-form endpoints',()=>{
  assert.equal(profiles.anchor.columns.length,172);
  const common=reconstruct(profiles.anchor,128);
  const forms=generations.map(g=>{
    const x=profiles.forms[g];
    assert.equal(x.columns.length,(g===2||g===3)?96:60);
    return reconstruct(x,16);
  });
  for(const s of roots)for(const g of generations)for(let k=0;k<3;k++){
    const row=entry(s,g,k);
    near(common(s,g,k),+row.score_pct);
    near(common(s,g,k),anchor.per_root[s][g-1][k]);
    near(forms[g-1](s,g,k),+row.same_form_pct);
    near(forms[g-1](s,g,k),paired.same_round[g-1].per_root[roots.indexOf(s)][k]);
    if(g===1||g===4)near(avg(forms.map(evalForm=>evalForm(s,g,k))),paired.per_root[s][g===1?0:1][k]);
  }
  for(const panel of [anchor,paired]){
    for(const [i,row] of panel.scores_pct.entries())for(let k=0;k<3;k++){
      near(avg(roots.map(s=>panel.per_root[s][i][k])),row[k]);
    }
    assert.equal(panel.scores_pct[0][1],panel.scores_pct[0][2]);
    assert.equal(panel.movement.g4_vs_reset.all_cells,(panel===anchor?1024:512)*12);
    assert.equal(panel.movement.g4_vs_fixed.questions,(panel===anchor?1024:512));
    for(const values of Object.values(panel.movement)){
      assert.equal(values.unchanged+values.better_only+values.worse_only+values.both_signs,values.questions);
    }
  }
});

test('The six-way decision and the G2 follow-up use separate criteria',()=>{
  assert.deepEqual(report.bootstrap,{draws:20000,seed:913057,pair_seed:913058});
  const keys=['g4_vs_fixed','g4_vs_reset','g4_vs_g1','trend_vs_fixed','trend_vs_reset','trend'];
  assert.deepEqual(anchor.decision.criteria,keys);
  function deltas(rows){
    const end=rows.at(-1);
    const v={g4_vs_fixed:end[2]-end[1],g4_vs_reset:end[2]-end[0],g4_vs_g1:end[2]-rows[0][2]};
    if(rows.length===4){
      for(const [suffix,k] of [['_vs_reset',0],['_vs_fixed',1],['',-1]]){
        const vals=rows.map(a=>a[2]-(k<0?0:a[k]));
        v['trend'+suffix]=vals.reduce((sum,t,i)=>sum+(i-1.5)*t,0)/5;
        v['post_switch'+suffix]=vals.at(-1)-vals[1];
      }
    }
    return v;
  }
  for(const panel of [anchor,paired]){
    const check=deltas(panel.scores_pct);
    for(const [key,v] of Object.entries(check)){
      const m=panel.contrasts[key];
      near(m.pp,v);
      const trials=roots.map(s=>deltas(panel.per_root[s])[key]);
      assert.equal(m.wins,trials.filter(x=>x>1e-8).length);
      assert.equal(m.losses,trials.filter(x=>x< -1e-8).length);
      assert.equal(m.wins+m.ties+m.losses,12);
      assert(Number.isFinite(m.low)&&Number.isFinite(m.high)&&m.low<=m.high);
    }
  }
  const passes=keys.every(k=>anchor.contrasts[k].low>0);
  assert.equal(anchor.decision.progressive,passes);
  assert.equal(anchor.decision.material,passes&&keys.slice(0,3).every(k=>anchor.contrasts[k].low>.5));
  assert.equal(anchor.stability.comparisons,36*1024);
  assert.equal(anchor.contrasts.g1_vs_fixed.ties,12);
});

test('The two seed tables contain every paired effect and use the same ties as the analysis',()=>{
  const keys=anchor.decision.criteria;
  assert.equal(keys.length,6);
  const from=data=>rootEffects(data).flat();
  const effects=roots.map(s=>from(anchor.per_root[s]));
  const flat=Array(4).fill([60,60,60]);
  assert.deepEqual(from(flat),[0,0,0,0,0,0]);
  const rising=generations.map((g,i)=>[32,32+i,32+2*i]);
  const falling=generations.map((g,i)=>[32,32-i,32-2*i]);
  assert.deepEqual(from(rising),[3,6,6,1,2,2]);
  assert.deepEqual(from(falling),[-3,-6,-6,-1,-2,-2]);
  for(const [i,key] of keys.entries()){
    const stats=anchor.contrasts[key];
    const values=effects.map(row=>row[i]);
    near(avg(values),stats.pp);
    for(const [kind,total] of [['gain',stats.wins],['tie',stats.ties],['loss',stats.losses]]){
      assert.equal(values.filter(x=>outcome(x)===kind).length,total);
    }
  }
  for(const source of [guide,paper]){
    const rows=[...source.matchAll(/<tr data-trial="(\d+)"[^>]*>([\s\S]*?)<\/tr>/g)];
    assert.equal(rows.length,24);
    rows.forEach(([,idx,contents],j)=>{
      const k=j%12;
      assert.equal(Number(idx),k+1);
      assert(contents.includes('>'+roots[k]+'</th>'));
      const cells=[...contents.matchAll(/data-direction="(gain|tie|loss)"[^>]*>([^<]*)<\/td>/g)];
      assert.equal(cells.length,3);
      cells.forEach(([,kind,label],q)=>{
        const x=effects[k][q+3*Math.floor(j/12)];
        assert.equal(kind,outcome(x));
        assert.equal(label.replaceAll('&lt;','<'),effectLabel(x));
      });
    });
  }
});

test('The explorer covers all seed, metric and generation choices, including unavailable fits',()=>{
  const data=chartData(report,csv);
  assert.equal(data.tracks.length,13);
  assert.deepEqual(policies,['Reset','Fixed','Succession']);
  assert.equal(metrics.length,3);
  for(let i=0;i<=12;i++)for(let m=0;m<3;m++)for(let g=0;g<4;g++){
    const v=plot(data,i,m,g);
    assert.equal(v.values.length,3);
    assert.equal(v.points.length,3);
    assert.equal(v.ticks.length,5);
    assert.equal(v.caption.includes('95%'),i===0&&m===0);
    assert.equal(v.stage,'G'+(g+1));
    assert(!/undefined|NaN|Infinity/.test(JSON.stringify(v)));
    for(let k=0;k<3;k++){
      const values=roots.map(s=>Number(entry(s,g+1,k)[['score_pct','unique','eligible'][m]]));
      near(v.lines[k][g],i?values[i-1]:avg(values));
      assert.equal(v.values[k],format(v.lines[k][g],m,i!==0));
      assert(v.points[k].every(([x,y])=>x>0&&x<400&&y>=-1e-8&&y<=160+1e-8));
    }
    if(g===0)assert.equal(v.values[1],v.values[2]);
  }
  assert.throws(()=>chartData(report,[heading,...lines.slice(1)].join('\n')));
  assert.throws(()=>chartData(report,[heading,...lines,lines[0]].join('\n')));
});

test('The public report is linked, aggregate-only and consistent with the tabulated estimates',()=>{
  const slug='/notes/rsi-generations/';
  for(const f of [home,guide,read('about/index.html'),read('research/index.html'),read('rss.xml'),read('sitemap.xml')]){
    assert(f.includes(slug));
  }
  assert(home.includes('href="/rsi-generations.pdf"'));
  for(const [page,slug] of [[paper,'rsi-generations'],[guide,'rsi']]){
    assert(page.includes('property="og:image" content="https://hyunnicolou.github.io/share/'+slug+'.jpg"'));
    const bytes=readFileSync('docs/share/'+slug+'.jpg');
    assert.equal(bytes.readUInt16BE(0),0xffd8);
    assert.deepEqual(bytes,readFileSync('public/share/'+slug+'.jpg'));
  }
  const info=JSON.parse(read('research-index.json'));
  const section=info.series.find(p=>p.id==='rsi');
  assert.equal(section.notes[0],'rsi-generations');
  assert(section.latestStudy.article.endsWith(slug));
  assert(info.notes.find(n=>n.slug==='rsi-generations').series==='rsi');
  assert(read('rsi-generations.pdf').startsWith('%PDF-'));
  for(const f of [paper,guide]){
    assert.equal(f.match(/data-rsi="rsi-generations"/g)?.length,1);
    assert(f.includes('href="/rsi-generations.pdf"'));
    assert(f.includes('href="/research/#self-evolution"'));
    assert(f.includes('href="/data/rsi/generations.csv"'));
    assert(f.includes('href="/data/rsi/generations.json"'));
    for(const s of roots)assert(f.includes('Seed '+s));
    for(const row of anchor.scores_pct)for(const v of row)assert(f.includes(format(v,0)));
  }
  for(const k of anchor.decision.criteria){
    const x=anchor.contrasts[k];
    for(const y of [x.pp,x.low,x.high])assert(paper.includes(signed(y)),k+' '+y);
  }
  for(const file of ['generations.json','generations.csv','generation-counts.json','generation-methods.md','replay_generations.py']){
    assert(guide.includes('href="/data/rsi/'+file+'"'));
    assert.equal(get(file),readFileSync('public/data/rsi/'+file,'utf8'));
  }
  for(const file of ['generations.json','generations.csv','generation-counts.json']){
    assert(!/https?:|\/Users\/|\/home\/|@|raw_id|pixel_id|image_abs|ground_truth|user_prompt|adapter_model|\.safetensors|transcript|credential|server|company|api_key/i.test(get(file)));
  }
});

test('The answer-change panel preserves denominators and the same paired scores',()=>{
  const methods=get('generation-methods.md');
  const a=pairDetails(methods,paired);
  assert.equal(a.length,9);
  for(const row of a){
    const v=describePair(row);
    near(v.widths.map(parseFloat).reduce((x,y)=>x+y),100);
    assert(v.conditional.includes((row.correct+row.reversed).toLocaleString('en-US')+' valid changes'));
    assert.equal(v.rate,(100*row.correct/row.n).toFixed(2)+'%');
    assert.equal(v.one,(50*row.hits/row.n).toFixed(2)+'%');
    assert(paper.includes(row.label));
  }
  assert.equal(describePair(a[0]).rate,'14.84%');
  assert.equal(describePair(a[0]).one,'56.67%');
  assert.equal(describePair(a[0]).shares[0],'83.24%');
  assert.equal(a[0].correct+a[0].reversed,1005);
  assert.equal(a[0].n,6144);
  assert.equal(a[5].label,'Set regions');
  assert.match(describePair(a[5]).conditional,/40 of 88/);
  assert.throws(()=>pairDetails(methods.replace('611 | 144','612 | 144'),paired));
  assert.throws(()=>pairDetails(methods.replace('683 | 58 | 27','683 | 57 | 28'),paired));
  assert(paper.includes('id="pair-responses"')&&guide.includes('href="/notes/rsi-generations/#pair-responses"'));
});

test('First and repeat differences are paired by seed, suite and question',()=>{
  for(const [control,expected] of [['fixed',[55,61,37,3]],['reset',[71,58,43,5]]]){
    const found=[0,0,0,0];
    const {columns,profiles:rows}=profiles.anchor;
    for(const seed of roots){
      const idx=['succession',control].flatMap(arm=>['','-repeat'].map(s=>columns.indexOf(seed+'-g4-'+arm+s)));
      assert(idx.every(i=>i>=0));
      for(const group of Object.values(rows))for(const [n,...v] of group){
        const [s,t,c,d]=idx.map(i=>v[i]);
        const first=s-c,again=t-d;
        if(first)found[0]+=n;
        if(again)found[1]+=n;
        if(first&&again)found[2]+=n;
        if(first*again<0)found[3]+=n;
      }
    }
    assert.deepEqual(found,expected);
  }
});

test('The report links directly to the evidence and keeps the two research questions separate',()=>{
  for (const id of ['generations','what-happens-when-a-teacher-runs-short','pair-responses','check-my-numbers']) {
    assert(paper.includes('href="#'+id+'"'));
    assert.equal(paper.split('id="'+id+'"').length,2);
  }
  const selected=home.split('id="work-title"')[1].split('</ul>')[0];
  const first=selected.split('</li>')[0];
  for(const url of ['/rsi/','/notes/rsi-generations/','/rsi/#generations','/notes/rsi-teacher/','/rsi-generations.pdf']) {
    assert(first.includes('href="'+url+'"'));
  }
  assert(!first.includes('self-evolution'));
  assert(paper.includes('data-report="succession"'));
  assert(!read('notes/rsi-teacher/index.html').includes('data-report="succession"'));
});
