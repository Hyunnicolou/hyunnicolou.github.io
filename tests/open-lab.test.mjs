import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { records,finding } from '../src/lib/experiments.mjs';

test('Open lab links every experiment to a plan, runnable program and results',()=>{
  const index=readFileSync('docs/research/index.html','utf8');
  const articles=readdirSync('src/notes').filter(n=>{
    const text=readFileSync('src/notes/'+n,'utf8');
    return /^tags:.*"public experiment"/m.test(text) && !/^draft: true/m.test(text);
  }).map(n=>n.replace(/\.md$/,''));
  const items=records('docs');
  assert.deepEqual([...items.keys()].sort(),articles.sort());
  for(const [slug,entry] of items){
    assert(index.includes('href="/notes/'+slug+'/"'));
    assert(index.includes(entry.summary),slug);
    for(const link of [entry.plan,entry.code,entry.results]){
      assert(index.includes('href="'+link+'"'),link);
      assert(existsSync('docs'+link),link);
      assert.deepEqual(readFileSync('docs'+link),readFileSync('public'+link));
    }
  }
  assert(items.get('detecting-playback-delay-jumps').summary.includes('gained 10 cases and lost 45'));
  assert(items.get('moving-the-same-noise').summary.includes('4,131 versus 3,683'));
});

test('The acoustic summary shows the trade-off',()=>{
  const summary=finding({study:'room-memory-v1',primary:{n:1152,selected:990,contiguous:970,gains:65,losses:45}});
  assert.match(summary,/1,152.*990.*970.*gained 65 and lost 45/);
});

test('Feedback summaries retain signs and handle ties explicitly',()=>{
  const text=d=>finding({study:'feedback-transfer-v2',primary:{numerator:d,denominator:18432}});
  assert.match(text(3),/3 fewer/);
  assert.match(text(-4),/4 more/);
  assert.match(text(0),/same number/);
  assert.throws(()=>text(.5));
  assert.throws(()=>finding({study:'unknown'}));
});

test('Retrieval summaries read exact fractional credit',()=>{
  const phrase=finding({study:'retrieval-panel-0001',summary:{queries:144,
    scores:{proposal:{short:{top1:[3,4]}},equal:{short:{top1:[1,2]}}}}});
  assert.match(phrase,/75\.0%.*50\.0%/);
});
