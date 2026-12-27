import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = 'docs/experiments/full-duplex-speech/';
const load = name => JSON.parse(readFileSync(root+name+'.json','utf8'));
const data=load('results');
const article=readFileSync('docs/notes/full-duplex-speech/index.html','utf8');
const control=load('anchor-control');
const percentage=(n,N)=>(100*n/N).toFixed(1)+'%';

test('The nine fits use a shared test split and the earliest validation maximum',()=>{
  assert.equal(data.runs.length,6);
  assert.equal((article.match(/<figure [^>]*data-fit-view/g)||[]).length,1);
  assert(!article.includes('<!--training-->'));
  for(const seed of [11,29,47])assert(article.includes('id="fits-'+seed+'"'));
  assert.equal(control.runs.length,3);
  assert.deepEqual(data.splits,control.splits);
  assert.deepEqual(data.splits.map(x=>[x.speakers,x.clips]),[[1225,5585],[262,1247],[263,1168]]);
  const tasks=[data.runs.filter(r=>r.anchor_weight===0),data.runs.filter(r=>r.anchor_weight===1),control.runs];
  for (const group of tasks){
    assert.deepEqual(group.map(r=>r.seed),[11,29,47]);
    for (const r of group) {
      assert.equal(r.curve.length,18);
      const best=Math.max(...r.curve.map(x=>x.validation_copy_correct));
      assert.equal(r.epoch,r.curve.find(x=>x.validation_copy_correct===best).epoch);
      assert.equal(r.validation_copy_correct,best);
      assert(r.clean.both<=Math.min(r.clean.copy,r.clean.opposite));
      assert(r.clean.copy+r.clean.opposite-r.clean.both<=1168);
      for (const k of ['copy','opposite','both']) assert(article.includes(percentage(r.clean[k],1168)));
    }
  }
  assert(control.runs.every(r=>r.max_abs_gram_error<1e-10));
});

test('Held-out audio is grouped, checked for repeats and balanced over both roles',()=>{
  const audit=load('splits');
  assert.deepEqual(audit.splits,data.splits);
  assert.deepEqual(audit.words,data.words);
  assert.equal(audit.cross_split_repeated_pcm_groups,0);
  assert.equal(audit.repeated_pcm_groups,27);
  assert.equal(audit.conflicting_label_groups,0);
  for (const k of ['groups','extra_copies'])assert.deepEqual(audit.within_split_pcm.map(r=>r[k]),[21,2,4]);
  const roles=audit.roles;
  assert.deepEqual(roles.first_playback,data.example_reference);
  assert.deepEqual(roles.first_user,data.example_user);
  const cells=roles.cells_user_by_playback;
  assert.deepEqual(cells,Array(8).fill(Array(8).fill(14)));
  const diagonal=cells.map((row,i)=>row[i]).reduce((a,b)=>a+b);
  const all=cells.flat().reduce((a,b)=>a+b);
  const maximum=cells.map((_,j)=>Math.max(...cells.map(row=>row[j]))).reduce((a,b)=>a+b);
  assert.equal(all,roles.orientations);
  assert.equal(all,roles.distinct_pcm_pairs);
  assert.equal(roles.unique_selected_pcm,895);
  const residual=roles.different_word_residual;
  assert.equal(residual.n,all-diagonal);
  assert.deepEqual(residual.gain_error_fraction,[1,25]);
  assert.equal(residual.lag_samples,160);
  assert(article.includes(residual.late_above_no_reference+" of "+residual.n+" orientations"));
  assert(article.includes(residual.median_late_ratio.toFixed(2)));
  const late=data.runs.filter(r=>r.anchor_weight===1).map(r=>r.roles.late_10ms.different);
  assert(article.includes(late.reduce((v,r)=>v+r.changed,0)+" of the 1,176"));
  assert(article.includes("Only "+late.reduce((v,r)=>v+r.both,0)+" of those changes"));
  assert.equal((all+diagonal)/2,roles.microphone_only_upper_bound);
  assert.equal(maximum,roles.playback_word_only_max);
  assert(article.includes(roles.microphone_only_upper_bound+' of '+all));
  assert(article.includes(maximum+' of '+all));
  assert(article.includes('895 distinct waveforms'));
});

test('The stricter role-swap metric is bounded by changed decisions',()=>{
  for(const run of data.runs.filter(r=>r.anchor_weight===1)){
    assert.deepEqual(Object.keys(run.roles).sort(),['exact','gain_0.8','late_10ms','microphone']);
    assert.equal(run.roles.microphone.different.changed,0);
    for(const r of Object.values(run.roles)){
      const p=r.different;
      assert.equal(p.pairs,392);
      assert.equal(r.same.pairs,56);
      assert(p.both>=0 && p.both<=p.changed && p.changed<=p.pairs);
      assert(2*p.both<=p.correct && p.correct<=p.pairs+p.both);
      assert(article.includes('>'+p.both+'</td>'));
      assert(r.example.every(w=>data.words.includes(w)));
    }
  }
  assert.deepEqual(data.example_reference,['up','down']);
  assert.deepEqual(data.example_user,['down','up']);
  assert.equal((article.match(/<figure [^>]*data-role-test/g)||[]).length,1);
  assert(!article.includes('@@') && !article.includes('<!--speechlab-->'));
});

test('Both summaries and the attribution to individual words agree with the raw counts',()=>{
  const fits = data.runs.filter(r=>r.anchor_weight===1);
  const research = readFileSync('docs/research/index.html','utf8');
  for (const name of ['exact','late_10ms']){
    const counts = fits.map(r=>r.roles[name].different);
    const sum = key=>counts.reduce((n,v)=>n+v[key],0);
    const rate=percentage(sum('both'),sum('pairs'));
    assert(article.includes(rate) && research.includes(rate), rate);
  }
  const groups=[data.runs.filter(r=>r.anchor_weight===0),fits,control.runs];
  for(const group of groups){
    const total=k=>group.reduce((n,v)=>n+v.clean[k],0);
    const lost=total('copy')-total('both');
    const recovered=total('opposite')-total('both');
    assert(article.includes(lost+' / '+total('copy').toLocaleString('en-US')));
    assert(article.includes('>'+recovered+'</td>'));
    assert(article.includes(percentage(total('opposite'),3*1168)));
  }
  assert.deepEqual(fits.map((v,i)=>groups[0][i].clean.opposite-v.clean.opposite),[5,1,1]);
  assert.deepEqual(control.runs.map(v=>v.clean.copy-v.clean.both),[72,22,20]);
});

test('Gradient, cache, balanced batch and late player controls remain reproducible',()=>{
  const work=load('work');
  const {repeat,share_vector,share_prefix}=work.paths;
  assert(work.exact_logit_agreement);
  assert.equal(repeat.dense_macs-share_vector.dense_macs,6043136);
  assert.equal(share_vector.dense_macs-share_prefix.dense_macs,3*48*(32+48));
  for(const row of [repeat,share_vector,share_prefix]){
    assert.equal(Object.values(row.parts).reduce((a,b)=>a+b),row.dense_macs);
    assert(article.includes(row.dense_macs.toLocaleString('en-US')));
  }
  const slots=load('slots');
  assert.equal(slots.speech_rows_with_gradient,4);
  assert.equal(slots.speech_rows_if_hidden,0);
  const errors=slots.max_abs_logit_errors;
  assert(Object.values(errors.correct).flat().every(x=>x<1e-12));
  assert(errors.count_marker_once.prefill.every(x=>x<1e-12));
  assert(errors.count_marker_once.after_one_token.some(x=>x>1));
  for(const r of data.runs){
    assert.equal(r.parity.reused_correct_vs_recomputed,64);
    assert.equal(r.parity.batch_correct_vs_single,64);
  }
  const audit=load('batch-audit');
  assert.equal(audit.order_agreement,64);
  assert.deepEqual(Object.values(audit.clips_per_word),Array(8).fill(4));
  const player=load('history');
  for(const r of [player,player.extra_progress]){
    assert.equal(r.orders,r.correct_boundaries);
    assert.equal(r.orders,r.other_session_ok);
  }
  assert.equal(player.incorrect_if_last_event_wins,90);
  assert.equal(player.incorrect_if_last_player_position_wins,60);
  assert.equal(player.extra_progress.incorrect_if_last_player_position_wins,240);
  assert.equal(player.extra_progress.incorrect_if_last_event_wins,432);
  assert.equal(player.extra_progress.rejects_if_progress_must_arrive_in_order,120);
});
