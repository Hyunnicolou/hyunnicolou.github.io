import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=file=>readFileSync('docs/'+file,'utf8');
const get=name=>read('data/rsi/'+name);
const study=JSON.parse(get('matched.json'));
const joint=JSON.parse(get('matched-patterns.json'));
const scores=study.primary.scores;
const near=(actual,expected,tol=1e-8)=>assert.ok(Number.isFinite(actual) && Math.abs(actual-expected)<tol,String(actual)+' vs '+expected);
const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;

test('Matched study accounts for every attempted pair and both stages of selection',()=>{
  assert.equal(study.suites.length,8);
  assert.equal(new Set(study.seeds).size,study.seeds.length);
  assert.deepEqual(study.runs.map(r=>r.seed),study.seeds);
  assert.deepEqual(study.runs.filter(r=>r.paired).map(r=>r.seed),study.paired);
  assert(study.paired.length>1);
  for(const run of study.runs){
    assert.equal(run.explore.attempts,560);
    if(!run.updated){assert(!run.paired && run.reason);continue}
    assert.equal(run.teacher_examples,run.teacher_train.examples);
    assert.equal(run.frozen.total.attempts,run.updated.total.attempts);
    for(const arm of ['frozen','updated']){
      const item=run[arm];
      assert.equal(item.first.attempts,400);
      for(const cut of ['first','total']){
        const row=item[cut];
        assert(row.unique<=row.passed && row.passed<=row.extracted && row.extracted<=row.attempts);
        assert(row.eligible<=row.solvable && row.screen_mixed<=row.solvable && row.solvable<=row.unique);
        assert.equal(row.duplicates+row.unique,row.passed);
        assert.equal(row.all_wrong_second+row.all_correct_second+row.eligible,row.solvable);
        assert.equal(row.mixed_twice+row.mixed_second_only,row.eligible);
        assert.equal(Object.values(row.failures).reduce((a,b)=>a+b,0)+row.unique,row.attempts);
      }
      assert(item.total.unique>=item.first.unique && item.total.eligible>=item.first.eligible);
    }
    assert.equal(run.paired,Math.min(run.frozen.total.eligible,run.updated.total.eligible)>=6);
    if(!run.paired){assert(run.reason);continue}
    assert.deepEqual(run.frozen.train.trace.map(t=>t.lr),run.updated.train.trace.map(t=>t.lr));
    for(const arm of ['frozen','updated']){
      const f=run[arm].train;
      assert.deepEqual([f.images,f.examples,f.epochs,f.grad_accum,f.trace.length],[6,12,5,12,5]);
      assert.equal(f.trace.reduce((a,b)=>a+b.n,0),60);
      f.trace.forEach((step,i)=>{
        assert.deepEqual([step.step,step.n,step.positive,step.negative],[i+1,12,6,6]);
        near(step.lr,1.2e-5*(.1+.45*(1+Math.cos(Math.PI*i/5))),1e-13);
        assert.equal(step.completion_tokens,f.completion_tokens);
        assert.equal(step.prompt_tokens,f.prompt_tokens);
      });
    }
  }
  for(const cut of ['first','total'])for(const key of ['unique','eligible','screen_mixed','passed','duplicates']){
    for(const arm of ['frozen','updated'])assert.equal(study.runs.reduce((s,r)=>s+(r[arm]?.[cut][key]??0),0),study.counts[cut][key][arm]);
  }
});

test('The published score pattern counts recover every table and paired win or loss',()=>{
  assert.deepEqual(joint.seeds,study.paired);
  assert.deepEqual(joint.suites,study.suites);
  assert.equal(joint.items_per_suite,study.eval.take);
  assert.equal(new Set(joint.models).size,4*joint.seeds.length+1);
  const cells=joint.suites.map((suite,i)=>{
    const raw=joint.profiles[suite];
    assert.equal(raw.reduce((n,r)=>n+r[0],0),joint.items_per_suite);
    for(const [n,...v]of raw){
      assert(n>0 && Number.isInteger(n) && v.length===joint.models.length);
      assert(v.every(s=>s>=0 && s<=1 && (suite==='DocVQA'|| s===0 || s===1)));
    }
    joint.models.forEach((label,j)=>{
      near(100*raw.reduce((s,r)=>s+r[0]*r[j+1],0)/joint.items_per_suite,scores[label].suites[i]);
    });
    return raw;
  });
  const total=joint.items_per_suite*joint.suites.length;
  for(const m of joint.models){
    near(scores[m].macro,mean(scores[m].suites));
    assert.equal(study.primary.checks[m].items,total);
  }
  for(const step of [2,5]){
    const diff=study.primary.comparisons['step'+step];
    const counts=[0,0,0];
    const bySuite=[];
    const bySeed=joint.seeds.map((seed,i)=>{
      const f=seed+'_frozen_'+step,u=seed+'_updated_'+step;
      const a=joint.models.indexOf(f)+1,b=joint.models.indexOf(u)+1;
      assert(a>0&&b>0);
      const row=[];
      cells.forEach((pool,k)=>{
        for(const r of pool)counts[Math.sign(r[b]-r[a])+1]+=r[0];
        const x=scores[u].suites[k]-scores[f].suites[k];
        near(x,study.primary[step===5?'paired_suites':'paired_suites2'][i][k]);
        row.push(x);
      });
      bySuite.push(row);
      near(mean(row),diff.seed_pp[i]);
      return mean(row);
    });
    assert.deepEqual(counts,[diff.losses,diff.ties,diff.wins]);
    near(mean(bySeed),diff.estimate_pp);
    diff.suite_pp.forEach((v,k)=>near(v,mean(bySuite.map(r=>r[k]))));
    const omit=(source,values)=>source.forEach((_,k)=>near(mean(source.filter((v,i)=>i!==k)),values[k]));
    omit(bySeed,diff.omit_seed_pp);
    omit(diff.suite_pp,diff.omit_suite_pp);
  }
  const {step2,step5,change}=study.primary.comparisons;
  near(step5.estimate_pp-step2.estimate_pp,change.estimate_pp);
  study.paired.forEach((_,k)=>near(step5.seed_pp[k]-step2.seed_pp[k],change.seed_pp[k]));
});

test('The matched view is navigable, and the pilot and replication retain distinct links',()=>{
  for(const path of ['rsi/index.html','notes/rsi-teacher/index.html']){
    const page=read(path);
    assert.equal((page.match(/id="matched"/g)||[]).length,1);
    for(const key of ['seeds','benchmarks','programs','groups']){
      assert(page.includes('id="mt-panel-'+key+'"'));
      assert(page.includes('aria-controls="mt-panel-'+key+'"'));
      assert(page.includes('for="mt-select-'+key+'"'));
    }
    for(const seed of study.paired)assert(page.includes('Seed '+seed));
    for(const file of ['matched.json','matched-seeds.csv','matched-suites.csv','paired.py','matched-patterns.json','teacher-funnel.csv']){
      assert(page.includes('href="/data/rsi/'+file+'"'),path+'/'+file);
      assert(get(file).trim().length>0);
    }
    assert(page.includes('href="/rsi-teacher-transfer.pdf"'));
  }
  assert.equal(get('matched-seeds.csv').trim().split('\n').length,1+study.seeds.length*2);
  assert.equal(get('matched-suites.csv').trim().split('\n').length,1+study.paired.length*8);
  for(const f of ['matched-patterns.json','matched.json','matched-seeds.csv','matched-suites.csv','visual-patterns.json','masked-review.json','stability.json']){
    assert(!/user_prompt|ground_truth|prediction_text|sample_id|raw_code|\w+_(?:path|uri|file|directory|token|secret|key|abs)\b|\/Users\/|\/content\/|https?:|@/i.test(get(f)));
  }
});
test('The visual check retains both counterfactuals as one scoring unit',()=>{
  const probe=study.visual;
  const cells=JSON.parse(get('visual-patterns.json'));
  const html=read('notes/rsi-teacher/index.html');
  assert.deepEqual(cells.seeds,joint.seeds);
  assert.deepEqual(cells.models,joint.models);
  assert.deepEqual(cells.suites,probe.families);
  assert.equal(cells.items_per_suite,probe.pairs_per_family);
  assert.equal(probe.families.length*probe.pairs_per_family,probe.items);
  assert.equal(probe.items,128);
  cells.models.forEach((m,j)=>{
    const counts=probe.counts[m];
    assert.equal(counts.both+counts.one+counts.neither,probe.items);
    assert.equal(counts.both*2+counts.one,counts.correct);
    assert.equal(counts.by_family.reduce((s,v)=>s+v,0),counts.both);
    cells.suites.forEach((suite,k)=>{
      const rows=cells.profiles[suite];
      assert.equal(rows.reduce((s,r)=>s+r[0],0),cells.items_per_suite);
      assert.equal(rows.reduce((s,r)=>s+r[0]*r[j+1],0),counts.by_family[k]);
    });
  });
  const stats=probe.estimates.comparisons;
  for(const k of [2,5]){
    const scores=study.paired.map(s=>100*(probe.counts[s+'_updated_'+k].both-probe.counts[s+'_frozen_'+k].both)/probe.items);
    near(mean(scores),stats['step'+k].estimate_pp);
  }
  for(const x of ['7 + 15 = 22','10 + 15 = 25','id="visual-pair"','id="vp-left"','id="vp-right"','id="vp-result"','href="/data/rsi/visual-patterns.json"'])assert(html.includes(x),x);
});
test('Both teacher sources have full signed batches and measured post-update shifts',()=>{
  for(const row of study.runs.filter(x=>x.paired)){
    for(const cond of ['frozen','updated']){
      const seq=row[cond].train.trace;
      for(const i of [1,4]){
        near(seq[i].post_correct-seq[i].post_incorrect,seq[i].post_margin);
        assert(seq[i].grad_norm>0);
      }
    }
  }
  assert(get('paired.py').includes('crossed_bootstrap'));
});

test('The three study views use the locked seed sets and share the same items',()=>{
  const attempted=[[1729,2268,3019,4272],[5021,6176,7547,8462]];
  const cohorts=[['primary','',attempted[0]],['validation','validation/',attempted[1]],['pooled','pooled/',attempted.flat()]];
  const all=[];
  const gaps=[];
  const exposure=JSON.parse(get('exposure-check.json'));
  const controls=JSON.parse(get('anchor-check.json'));
  assert.equal(exposure.checks.explore_attempts,4480);
  assert.equal(exposure.checks.frozen_attempts,9600);
  assert.equal(exposure.checks.updated_attempts,9600);
  assert.equal(exposure.checks.student_presentations,exposure.paired.length*120);
  assert.equal(exposure.checks.student_updates,exposure.paired.length*10);
  for(const [id,dir,seeds] of cohorts){
    const data=JSON.parse(get(dir+'matched.json'));
    all.push(data);
    assert.equal(data.cohort,id);
    assert.deepEqual(data.seeds,seeds);
    assert.deepEqual(data.paired,exposure.paired.filter(s=>seeds.includes(s)));
    assert.equal(data.eval.take,128);
    assert.equal(data.eval.cap,64);
    assert.equal(data.eval.mode,'direct');
    assert.equal(data.margin,0.5);
    assert.equal(data.visual.items,128);
    for(const file of ['matched-seeds.csv','matched-suites.csv','matched.json','matched-patterns.json','visual-patterns.json','masked-review.json','stability.json']){
      const s=get(dir+file);
      assert(!/user_prompt|ground_truth|prediction_text|sample_id|raw_code|\w+_(?:path|uri|file|directory|token|secret|key|abs)\b|\/Users\/|\/content\/|https?:|@/i.test(s));
    }
    for(const [kind,analysis,perSuite] of [['matched',data.primary,128],['visual',data.visual.estimates,16]]){
      const raw=JSON.parse(get(dir+kind+'-patterns.json'));
      assert.deepEqual(raw.seeds,data.paired);
      assert.equal(raw.items_per_suite,perSuite);
      assert.equal(raw.draws,20000);
      assert.equal(raw.resampling_seed,617451);
      const expected=['base',...raw.seeds.flatMap(s=>[2,5].flatMap(k=>['frozen','updated'].map(a=>[s,a,k].join('_'))))];
      assert.deepEqual(raw.models,expected);
      const n=perSuite*8;
      const sums=expected.map(()=>0);
      for(const name of raw.suites){
        const counts=raw.profiles[name];
        assert.equal(counts.reduce((sum,r)=>sum+r[0],0),perSuite);
        for(const [freq,...values] of counts){
          assert.equal(values.length,expected.length);
          values.forEach((value,i)=>sums[i]+=freq*value);
        }
      }
      near(100*sums[0]/n,analysis.means.base);
      for(const k of [2,5]){
        const pairs=raw.seeds.map(s=>['frozen','updated'].map(a=>100*sums[expected.indexOf([s,a,k].join('_'))]/n));
        const studentGap=mean(pairs.map(([f,u])=>u-f));
        near(studentGap,analysis.comparisons['step'+k].estimate_pp);
        near(studentGap,controls[kind].contrasts[id]['step'+k+'_pp']);
      }
      const count=JSON.parse(get(dir+'stability.json'))[kind].step5;
      assert.equal(count.items,n);
      assert.equal(count.no_change+count.positive_only+count.negative_only+count.both_signs,n);
    }
    const categories=new Set(['capped_syntax','permission_error_with_output_assignment','name_error','assertion','other']);
    for(const run of data.runs)for(const batch of ['first','total']){
      const pair=run.aligned[batch];
      for(const side of ['updated_only','frozen_only']){
        const routes=pair[side+'_routes'];
        let total=0;
        for(const [key,count] of Object.entries(routes)){
          assert(categories.has(key),key);
          assert(Number.isSafeInteger(count) && count>0);
          total+=count;
        }
        assert.equal(total,pair.passed[side]);
      }
    }
    const review=JSON.parse(get(dir+'masked-review.json'));
    assert.equal(review.pooled.count,6*data.paired.length);
    assert.equal(review.frozen.count,3*data.paired.length);
    assert.equal(review.updated.count,3*data.paired.length);
    gaps.push(data.primary.comparisons.step5.estimate_pp);
    for(const path of ['rsi/index.html','notes/rsi-teacher/index.html']){
      const page=read(path);
      assert.equal(page.split('id="mt-cohort-'+id+'"').length-1,1);
      assert.equal(page.split('data-cohort="'+id+'"').length-1,5);
      for(const file of ['matched.json','matched-seeds.csv','matched-suites.csv','matched-patterns.json','visual-patterns.json','stability.json','masked-review.json']){
        assert(page.includes('href="/data/rsi/'+dir+file+'"'),path+' '+dir+file);
      }
    }
  }
  assert.deepEqual(all[0].runs.concat(all[1].runs),all[2].runs);
  near((gaps[0]*all[0].paired.length+gaps[1]*all[1].paired.length)/all[2].paired.length,gaps[2]);
  assert.equal(controls.matched.rechecked_outputs,1024*(4*exposure.paired.length+4));
  assert.equal(controls.visual.rechecked_outputs,256*(4*exposure.paired.length+2));
  assert.equal(controls.selected_puzzle_outputs,48*exposure.paired.length);
  for(const pair of ['base_vs_base_3','base_vs_repeat','base_3_vs_repeat_3','repeat_vs_repeat_3']){
    const row=controls.matched.comparisons[pair];
    assert.equal(row.items,1024);
    assert(row.changed_score<=row.changed_text && row.changed_text<=row.items);
  }
});


test('Masked review, exposure totals and frozen patch counts agree across all fits',()=>{
  const exposure=JSON.parse(get('exposure-check.json'));
  const t=exposure.checks;
  const students=2*exposure.paired.length;
  assert.equal(t.student_updates,students*5);
  assert.equal(t.student_presentations,students*60);
  assert.equal(t.student_truncations,0);
  assert.equal(t.patch_reference_checks,students);
  assert.equal(t.patch_native_unique+t.patch_reuse,students*96);
  assert.equal(t.patch_native_unique,students*6);
  for(const r of [exposure.teacher_fit,exposure.student_fit]){
    assert.equal(r.exact_heldout_pixels,0);
    assert.equal(r.same_question_text,0);
    assert.equal(r.instances,r.distinct_pixels);
  }
  assert.equal(exposure.student_fit.instances,students*6);
  const [first,rep,all]=['','validation/','pooled/'].map(prefix=>JSON.parse(get(prefix+'masked-review.json')));
  assert.deepEqual(first.pairs.concat(rep.pairs),all.pairs);
  for(const r of [first,rep,all]){
    for(const label of ['frozen','updated','pooled']){
      const x=r[label];
      assert.equal(x.clear+x.ambiguous+x.insufficient+x.unreadable,x.count);
      assert.equal(x.count,r.pairs.length*(label==='pooled'?6:3));
      assert.equal(x.proposed,x.clear);
      assert.equal(x.agreed,x.clear_agreed);
      assert(x.agreed<=x.proposed);
      for(const field of Object.keys(x)){
        const count=label==='pooled'?r.frozen[field]+r.updated[field]:r.pairs.reduce((n,p)=>n+p[label][field],0);
        assert.equal(count,x[field]);
        if(r===all)assert.equal(first[label][field]+rep[label][field],count);
      }
    }
  }
  assert.deepEqual([all.pooled.clear,all.pooled.ambiguous,all.pooled.insufficient,all.pooled.unreadable],[28,13,3,4]);
  const report=read('notes/rsi-teacher/index.html');
  for(const part of [first,rep,all])for(const k of ['updated','frozen']){
    const a=part[k];
    assert(report.includes(a.clear+' of '+a.count));
  }
});

test('Distinct item changes preserve pairing and stay separate from the open-environment question',()=>{
  const page=read('notes/rsi-teacher/index.html');
  const research=read('research/index.html');
  const guide=read('rsi/index.html');
  assert(research.includes('id="self-evolution"'));
  assert(research.includes('id="rsi"'));
  assert(research.includes('Self-evolution'));
  const home=read('index.html');
  assert(home.includes('href="/research/#self-evolution">Self-evolution in open environments</a>'));
  assert(home.includes('href="/rsi/">Recursive self-improvement</a>'));
  const separate=research.split('id="self-evolution"')[1].split('</section>')[0];
  assert(separate.includes('open question'));
  assert(!separate.includes('matched.json') && !separate.includes('teacher-transfer.pdf'));
  for(const html of [guide,page]){
    assert(html.includes('href="/research/#self-evolution"'));
    for(const prefix of ['','validation/','pooled/']){
      const s=JSON.parse(get(prefix+'stability.json')).matched.step5;
      const expected=s.items-s.no_change;
      const count=s.negative_only+s.positive_only+s.both_signs;
      assert.equal(expected,count);
      assert.equal(s.single_fit+s.multi_fit,count);
      const el=html.split('data-affected="'+expected+'"')[1]?.split('</details>')[0];
      assert(el);
      for(const [key,n] of [['updated',s.positive_only],['both',s.both_signs],['frozen',s.negative_only]]){
        const bar=el.split('data-side="'+key+'"')[1].split('</div>')[0];
        assert.equal((bar.match(/<i(?:\s[^>]*)?>/g)||[]).length,n);
      }
    }
  }
  for(const prefix of ['','validation/','pooled/']){
    const d=JSON.parse(get(prefix+'matched.json')).primary.comparisons.step5;
    const signed=n=>(n<0?'−':'+')+Math.abs(n).toFixed(3);
    for(const x of [d.estimate_pp,...d.ci95_pp])assert(page.includes(signed(x)));
  }
});
