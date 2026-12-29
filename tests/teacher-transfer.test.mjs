import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync('docs/'+p,'utf8');
const page=read('notes/rsi-teacher/index.html');
const study=JSON.parse(read('data/rsi/teacher.json'));
const [header,...lines]=read('data/rsi/teacher-funnel.csv').trim().split('\n');
const counts=Object.fromEntries(lines.map(line=>{
  const [stage,...values]=line.split(',');
  assert.match(stage,/^[a-z][a-z0-9_]*$/);
  assert.equal(values.length,3);
  assert(values.every(s=>/^-?(0|[1-9][0-9]*)$/.test(s)));
  const [f,u,d]=values.map(Number);
  assert.equal(d,u-f);
  return [stage,[f,u]];
}));

test('Both screening draws and the retained completions reconcile with the training table',()=>{
  assert.equal(header,'stage,frozen,updated,updated_minus_frozen');
  assert.equal(Object.keys(counts).length,lines.length);
  for(const [i,key] of ['static','updated'].entries()){
    const x=Object.fromEntries(Object.entries(counts).map(([k,v])=>[k,v[i]]));
    const screen=study.teacher_checks[key],student=study.student_training[key];
    assert.equal(x.attempts,screen.attempts);
    assert.equal(x.extracted,x.attempts);
    assert.equal(x.passed_execution_and_output_checks-x.removed_as_duplicates,screen.unique);
    assert.equal(x.distinct_runnable_puzzles,screen.unique);
    assert.equal(x.screen_all_wrong+x.mixed_in_screen+x.screen_all_correct,screen.unique);
    assert.equal(x.screen_all_correct+x.mixed_in_screen,screen.solved);
    assert.equal(x.mixed_in_screen,screen.mixed);
    assert.equal(x.mixed_both+x.mixed_only_screen,x.mixed_in_screen);
    assert.equal(x.mixed_both+x.mixed_only_training,x.mixed_at_training);
    assert.equal(x.mixed_only_training,x.screen_all_correct_then_five_of_six);
    assert.equal(x.mixed_both+x.mixed_neither+x.mixed_only_screen+x.mixed_only_training,screen.solved);
    assert.equal(x.solved_in_screen,screen.solved);
    assert.equal(x.solved_in_screen,student.tasks);
    assert.equal(x.all_correct_at_training,student.all_correct);
    assert.equal(x.all_wrong_at_training,student.all_wrong);
    assert.equal(x.mixed_at_training,student.mixed);
    assert.equal(x.student_positive_examples+x.student_negative_examples,student.examples);
    assert.equal(x.student_negative_examples,student.mixed);
    assert.equal(x.student_examples,student.examples);
    assert.equal(x.optimizer_steps,student.steps);
    assert.equal(Math.ceil(2*student.examples/12),student.steps);
    assert.equal(x.distinct_runnable_puzzles-x.repeated_question_in_86_pilot,x.distinct_after_text_exclusion);
    assert.equal(x.mixed_at_training-x.repeat_in_training_groups,x.mixed_after_text_exclusion);
    assert(page.includes((.000012*(.1+.45*(1+Math.cos(Math.PI/student.steps)))).toFixed(8)));
  }
  assert.deepEqual(counts.passed_execution_and_output_checks,[42,108]);
  assert.deepEqual(counts.mixed_both,[4,6]);
  assert.deepEqual(counts.mixed_after_text_exclusion,[3,6]);
});

test('The reported score balance and omission range follow from the eight paired totals',()=>{
  const totals=study.suites.map(s=>s.positive_sum+s.negative_sum);
  const mass=totals.reduce((a,b)=>a+b,0);
  assert.deepEqual(['improved','worse','equal'].map(k=>study.suites.reduce((a,b)=>a+b[k],0)),[82,82,3036]);
  assert(Math.abs(mass+1.1425)<1e-9);
  const omissions=totals.map(v=>100*(mass-v)/(7*400));
  assert.equal(Math.min(...omissions).toFixed(3),'-0.327');
  assert.equal(Math.max(...omissions).toFixed(3),'0.316');
  for(const value of ['−0.327','+0.316','−0.036','79.087%','79.123%','3,036','never ran','proposed experiment']){
    assert(page.includes(value),value);
  }
});

test('The transfer brief and evidence are reachable from the journal without changing the chapter date',()=>{
  const pdf='rsi-teacher-transfer.pdf';
  for(const p of ['index.html','research/index.html','rsi/index.html']){
    const html=read(p);
    assert(html.includes('href="/notes/rsi-teacher/"'),p);
    assert(html.includes('href="/'+pdf+'"'),p);
  }
  assert(page.includes('href="/'+pdf+'"'));
  assert(page.includes('href="/data/rsi/teacher-funnel.csv"'));
  assert(read(pdf).startsWith('%PDF-'));
  const hits=JSON.parse(read('research-index.json')).notes.filter(n=>n.slug==='rsi-teacher');
  assert.equal(hits.length,1);
  assert.equal(hits[0].date,'2026-12-27');
  assert.match(hits[0].summary,/71.*29/);
});

test('The two section labels use readable locators and link to the cited pages',()=>{
  for(const [label,target] of [
    ['Sundaram and colleagues, Section 5.2','2601.18778v3#page=9'],
    ['Enigmata, Section 5.4','2505.19914#page=8']
  ]){
    assert(page.includes('href="https://arxiv.org/pdf/'+target+'"'),target);
    assert(page.includes('>'+label+'</a>'),label);
  }
});
