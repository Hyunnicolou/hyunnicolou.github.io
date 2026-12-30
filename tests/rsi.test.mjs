import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';

const text=p=>readFileSync(join('docs',p),'utf8');
const bundle=JSON.parse(text('data/rsi.json'));
const slugs=['teacher','two-questions','fixed-editor','memory','two-bits','when-to-edit'];
const page=k=>text('notes/rsi-'+k+'/index.html');
const url=k=>'/notes/rsi-'+k+'/';
const values=rows=>rows.map(r=>r[1]);
const mean=rows=>rows.reduce((a,b)=>a+b,0)/rows.length;
const pp=n=>100*n;
const signed=(v,k=2)=>(v===0?'':v>0?'+':'−')+Math.abs(pp(v)).toFixed(k);

test('The RSI series is reachable from home, research, about, each chapter and the sitemap',()=>{
  const guide=text('rsi/index.html'),home=text('index.html');
  for(const source of [home,text('research/index.html'),text('about/index.html')]){
    assert(source.includes('href="/rsi/"'));
  }
  assert(text('sitemap.xml').includes('<loc>https://hyunnicolou.github.io/rsi/</loc>'));
  assert(home.includes('data-filter="RSI"'));
  assert.equal(home.match(/<article data-topic="RSI"/g).length,slugs.length+1);
  assert.equal(text('rss.xml').match(/<category>RSI<\/category>/g).length,slugs.length+1);
  assert.deepEqual(Object.keys(bundle),slugs);
  for(const [i,k] of slugs.entries()){
    const h=page(k),resource='/data/rsi/'+k+'.json';
    assert(guide.includes('href="'+url(k)+'"'));
    assert(guide.includes('href="'+resource+'"'));
    assert(h.includes('href="/rsi/#evidence"'));
    assert(h.includes('href="'+resource+'"'));
    assert(h.includes('data-rsi="rsi-'+k+'"'));
    assert(h.includes('https://hyunnicolou.github.io/share/rsi-'+k+'.jpg'));
    if(i+1<slugs.length)assert(h.split('class="after"').at(-1).includes('href="'+url(slugs[i+1])+'"'));
    assert.deepEqual(JSON.parse(text(resource)),bundle[k]);
    assert.equal(bundle[k].note,'rsi-'+k);
    assert.equal(text(resource),readFileSync('public'+resource,'utf8'));
  }
  assert(!/\w+_(?:text|path|id|truth|transcript|abs|secret|key|uri)|user_prompt|completion_tokens|\/Users\/|https?:|@/i.test(text('data/rsi.json')));
  assert(guide.includes('href="/data/rsi/check.py"'));
  assert(guide.includes('href="/data/rsi.json"'));
  assert(guide.includes('href="/rsi-research-brief.pdf"'));
  assert(existsSync('docs/rsi-research-brief.pdf'));
});

test('Published comparisons use the measured means, including fractional score credit',()=>{
  const suites=bundle.teacher.suites;
  const teacher=page('teacher');
  for(const key of ['base','static','handwritten']){
    const bySuite=suites.map(s=>s.means.updated-s.means[key]);
    assert(teacher.includes(signed(mean(bySuite),3)+' pp on average'));
  }
  const doc=suites.find(s=>s.suite==='DocVQA');
  assert(doc.positive_sum+doc.negative_sum<0 && doc.improved>doc.worse);
  assert(teacher.includes('3,036'));
  const q=bundle['two-questions'].paired_with_router_last;
  for(const code of ['fixed','commit','immediate']){
    const pair=q[code];
    assert(page('two-questions').includes((pair.wins-pair.losses)+' more right answers'));
  }
  for(const [k,expected] of [['teacher',3],['two-questions',3],['fixed-editor',3],['memory',6],['when-to-edit',4]]){
    const html=page(k);
    assert.equal(html.match(/id="choice-\d"/g).length,expected);
    assert.equal(html.match(/id="view-\d"/g).length,expected);
    const radios=html.match(/<input [^>]*type="radio"[^>]*>/g)||[];
    const groups=k==='teacher'?{'rsi-view':expected,'mt-cohort':3,'matched-view':4,club:2}:{'rsi-view':expected};
    assert.equal(radios.length,Object.values(groups).reduce((a,b)=>a+b,0));
    for(const [name,count] of Object.entries(groups)){
      const group=radios.filter(tag=>tag.includes('name="'+name+'"'));
      assert.equal(group.length,count,k+' '+name+' choices');
      assert.equal(group.filter(tag=>/\schecked(?:\s|=|\/?>)/.test(tag)).length,1,k+' '+name+' default');
    }
  }
  for(const scores of Object.values(bundle['when-to-edit'].by_budget.first)){
    assert(page('when-to-edit').includes(signed(scores.feedback.gain)+' pp vs.'));
  }
});
test('All 16 two-bit actions are represented in the policy picker and in the plain table',()=>{
  const rows=bundle['two-bits'].rankings.mean,h=page('two-bits');
  assert.deepEqual(values(rows),values(rows).toSorted((a,b)=>b-a));
  assert.equal(new Set(rows.map(row=>row[0])).size,16);
  assert.equal(h.match(/type="checkbox"/g).length,4);
  for(const [i,[bits,accuracy]] of rows.entries()){
    assert(h.includes('id="rule-'+bits+'"') && h.includes('<td>'+bits+'</td>'));
    assert(h.includes(pp(accuracy).toFixed(2)+'% accuracy · Rank '+(i+1)+' of 16'));
  }
  assert.equal(rows[0][0],'0111');
});
test('The reader check validates both distributions and rejects a damaged local copy',()=>{
  assert.equal(text('data/rsi/check.py'),readFileSync('public/data/rsi/check.py','utf8'));
  for(const extra of [[],['docs/data/rsi.json']]){
    const result=spawnSync('python3',['-B','docs/data/rsi/check.py',...extra],{encoding:'utf8'});
    assert.equal(result.status,0,result.stderr);
    assert(result.stdout.includes('All six arithmetic checks passed.'));
  }
  const data=structuredClone(bundle);
  data.teacher.suites[0].improved++;
  const script='import json,sys,runpy\nm=runpy.run_path("docs/data/rsi/check.py")\nm["teacher"](json.load(sys.stdin))';
  const failed=spawnSync('python3',['-B','-c',script],{input:JSON.stringify(data.teacher),encoding:'utf8'});
  assert.notEqual(failed.status,0);
  assert.match(failed.stderr,/ValueError: Mismatch/);
});
