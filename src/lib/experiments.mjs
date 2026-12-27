import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const read = path => JSON.parse(readFileSync(path,'utf8'));
const count = n => {
  if(!Number.isSafeInteger(n)) throw Error('A published count must be an integer');
  return n.toLocaleString('en-US');
};
const percent = x => {
  if(!Number.isFinite(x)) throw Error('Missing percentage');
  return (x * 100).toFixed(1) + '%';
};

// Only immutable, already published measurements enter this public index.
export function finding(v) {
  switch(v.study){
    case 'reference-delay-v1': {
      const trial=v.conditions.find(r=>r.delay_samples===160 && r.gain===1);
      return 'A 10 ms timing error left more energy than the original echo on '+count(trial.worse)+' of '+count(v.n_clips)+' recordings in a digital mixer.';
    }
    case 'delay-recovery-v1': {
      const fit=tag=>percent(v.conditions.find(r=>r.condition===tag).fitted_ratio);
      return 'After calibration the residual energy was '+fit('constant')+' of untreated echo energy on stable paths and '+fit('jump')+' after a sudden 3 ms shift.';
    }
    case 'refresh-policy-v1': {
      const p=v.primary;
      return 'The proposed rule gained '+count(p.candidate_only)+' cases and lost '+count(p.unconditional_only)+' against always replacing the estimate in '+count(p.trials)+' paired trials.';
    }
    case 'prefix-identity-v1': {
      const p=v.conditions.find(r=>r.condition==='other_class_same_vectors').probes[0];
      return 'Swapping the cached state in a small untrained network changed the scores on '+count(p.mismatches)+' of '+count(p.n)+' first probes. Only '+count(p.top1_changes)+' top choices changed.';
    }
    case 'overlap-placement-v1': {
      const a=v.selected.scores.ordered;
      return 'With the same interference early or late, the classifier got '+count(a.early)+' versus '+count(a.late)+' digits right across '+count(a.n)+' matched trials using six voices.';
    }
    case 'matched-residual-v1': {
      const {blocks,conditions,primary}=v.scores;
      const [a,b]=[conditions.lag.strict,conditions.gain.strict];
      if(![a,b].every(x=>Number.isFinite(x)&&x>=0&&x<=1)||
          !Number.isFinite(primary.difference)||Math.abs(a-b-primary.difference)>1.51e-8)
        throw Error('Inconsistent paired speech rates');
      const rate=x=>(100*x).toFixed(2)+'%';
      return 'With equal residual energy, the reader got both words right '+rate(a)+' of the time for a scaled delay error and '+rate(b)+' for a gain error, weighting '+count(blocks)+' speaker pairs equally.';
    }
    case 'room-memory-v1': {
      const p=v.primary;
      return 'On '+count(p.n)+' paired timing tests across three rooms, the selected layout solved '+count(p.selected)+' versus '+count(p.contiguous)+' for one continuous block. It gained '+count(p.gains)+' and lost '+count(p.losses)+'.';
    }
    case 'feedback-transfer-v2': {
      const p=v.primary, d=p.numerator;
      if(d===0) return 'Both feedback conditions yielded the same number of missed deadlines across six simulated worlds, with '+count(p.denominator)+' evaluations per arm.';
      const phrase=count(Math.abs(d))+(d>0?' fewer':' more');
      return 'Across six simulated worlds, policies selected with correctly assigned feedback had '+phrase+' missed deadlines than those using shuffled feedback, over '+count(p.denominator)+' evaluations per arm.';
    }
    default: {
      if(!/^retrieval-panel-[0-9]{4}$/.test(v.study)) throw Error('Missing study summary');
      const score=method=>{
        const [a,b]=v.summary.scores[method].short.top1;
        return percent(a/b);
      };
      return 'On '+count(v.summary.queries)+' three-word queries, first-place credit averaged '+score('proposal')+' for the proposed rule and '+score('equal')+' for the fixed blend.';
    }
  }
}

export function records(root=join(process.cwd(),'public')) {
  const folder=join(root,'experiments');
  const map=new Map();
  for(const key of readdirSync(folder)){
    const base=join(folder,key);
    if(!existsSync(join(base,'plan.json')))continue;
    const plan=read(join(base,'plan.json'));
    const data=read(join(base,'results.json'));
    if(!/^[a-z][a-z0-9-]+$/.test(key) || key!==plan.id || key!==data.study ||
       !/^[a-z][a-z0-9-]+$/.test(plan.slug) || map.has(plan.slug) ||
       !/^[a-z][a-z0-9_]+\.py$/.test(plan.script) ||
       !existsSync(join(root,'examples',plan.script)))throw Error('Unmatched public study');
    if(key==='matched-residual-v1'){
      const dependencies=['paired_audio.py','paired_corpus.py','paired_scores.py','refit_speech.py'];
      if(plan.shared!=='duplex_lab.py' || JSON.stringify(plan.dependencies)!==JSON.stringify(dependencies) ||
         ![...dependencies,plan.shared].every(name=>existsSync(join(root,'examples',name))))
        throw Error('Missing speech comparison program');
    }
    const prefix='/experiments/'+key+'/';
    map.set(plan.slug,{summary:finding(data),code:'/examples/'+plan.script,plan:prefix+'plan.json',results:prefix+'results.json'});
  }
  return map;
}
