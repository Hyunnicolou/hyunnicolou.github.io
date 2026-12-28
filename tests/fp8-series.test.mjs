import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

const read=path=>readFileSync('docs/'+path,'utf8');
const data=JSON.parse(read('data/fp8.json'));
const host='https://hyunnicolou.github.io';
const ids=['sweep','load','capacity','first-token','attention','keys','calibration','scoring','tails'];
const index=JSON.parse(read('research-index.json'));
const html=key=>read('notes/fp8-'+key+'/index.html');
const link=key=>'/notes/fp8-'+key+'/';
const order=[5,4,4,3,2,4,2,3,3];

test('FP8 has one editorial sequence, complete entry points, backward links and single radio defaults',()=>{
  const guide=read('fp8/index.html'),home=read('index.html');
  assert.deepEqual(index.series.find(s=>s.id==='fp8').notes,ids.map(k=>'fp8-'+k));
  assert.deepEqual(index.notes.filter(n=>n.series==='fp8').map(n=>n.slug),ids.map(k=>'fp8-'+k));
  assert(guide.includes(host+'/share/fp8.jpg'));
  for(const page of [home,read('research/index.html'),read('about/index.html'),html('voxtral')]){
    assert(page.includes('href="/fp8/"'));
  }
  for(const path of ['fp8-research-brief.pdf','data/fp8.json','data/fp8/check.py']){
    assert(guide.includes('href="/'+path+'"'));
  }
  assert(read('sitemap.xml').includes('<loc>'+host+'/fp8/</loc>'));
  assert.equal(guide.match(/name="duration"/g).length,3);
  assert.equal(guide.match(/<input [^>]*name="duration"[^>]*checked/g).length,1);
  assert.equal(read('fp8-research-brief.pdf').slice(0,4),'%PDF');
  assert(html('voxtral').includes('href="'+link('capacity')+'"'));
  ids.forEach((key,i)=>{
    const doc=html(key);
    assert.equal(home.split('href="'+link(key)+'"').length-1,1,key);
    assert(doc.includes('data-fp8="'+key+'"'));
    assert(doc.includes('href="/fp8/#evidence"'));
    assert(doc.includes('href="/fp8/#notes"'));
    assert(doc.includes(host+'/share/fp8-'+key+'.jpg'));
    assert.equal(doc.match(/name="fp8-view"/g).length,order[i]);
    assert.equal(doc.match(/<input [^>]*type="radio"[^>]*checked/g).length,1);
    assert.equal(doc.match(/class="rs-panel"/g).length,order[i]);
    for(let j=0;j<order[i];j++){
      assert(doc.includes('aria-controls="view-'+j+'"'));
      assert(doc.includes('id="view-'+j+'"'));
    }
    assert(doc.split('class="after"').at(-1).includes('href="'+link(ids[i+1]??'voxtral')+'"'));
  });
});

test('H100 sweep retains every original rate. The short benchmark is separate from load and queue data',()=>{
  const original=JSON.parse(readFileSync('src/data/voxtral.json','utf8'));
  assert.deepEqual(data,JSON.parse(readFileSync('src/data/fp8.json','utf8')));
  for(const sample of data.h100.sweep){
    for(const format of ['bf16','fp8']){
      assert.deepEqual(sample[format],original.voxtral[format][String(sample.clients)].runs);
    }
  }
  assert.equal(data.load.runs.length*data.load.requestsPerPass,2688);
  assert.equal(data.load.runs.filter(v=>v.format==='F'&&v.burst===8&&v.sampledPreemptions===19).length,3);
  assert.deepEqual(data.load.runs.filter(v=>v.format==='F'&&v.burst===64).map(v=>v.passCount),[7,7,7]);
  assert.equal(data.load.uniqueRecordings,60);
  assert(data.credit.source.startsWith('https://github.com/Hyunnicolou/fp8-kv-audio-llm/'));
  assert(read('fp8/index.html').includes(data.credit.license));
  assert.equal(read('data/fp8/check.py'),readFileSync('public/data/fp8/check.py','utf8'));
});

test('Changing the byte budget recovers both capacity matches without pooling repeat observations',()=>{
  assert.equal(data.capacity.natural.filter(v=>v.duration!=='all').reduce((s,v)=>s+v.n,0),432);
  const t=data.capacity.natural.filter(x=>x.duration===180&&x.round==='repeat');
  const rows=['B1024','F512','B2048','F1024'].map(id=>t.find(v=>v.mode===id));
  assert.deepEqual(rows.map(v=>v.blocks),[546,546,1092,1092]);
  assert.deepEqual(rows.map(v=>v.wait95.toFixed(3)),['19.423','20.039','0.061','0.061']);
  for(const v of rows){
    assert.equal(v.inputBlocks,990);
    assert.equal(v.durations.length,3);
    assert(Math.abs(v.elapsed-v.durations.reduce((s,x)=>s+x))<.000003);
  }
  assert(html('capacity').includes('19.423'));
  assert(read('fp8/index.html').includes('19.423'));
});

test('The mixed-load counterexample uses separate request clocks and the full matched denominator',()=>{
  const v=data.mixed.bursts.filter(x=>x.inputBlocks===709);
  assert.equal(v.length,3);
  for(const r of v)assert(r.wait95<0.04);
  const small=v.find(x=>x.mode==='B1024');
  assert(Math.abs(small.post95-(small.ttft95-small.wait95))>0.02);
  assert.equal(small.post95.toFixed(3),'11.107');
  assert.equal(small.postOver8,2);
  const q=data.mixed.bursts.filter(x=>x.tier==='all');
  assert.deepEqual(q.map(x=>x.passCount),[39,51,51]);
  assert(q.every(x=>x.n===54&&x.words===21680&&x.errors===2834));
  assert(q[0].ttft50<q[1].ttft50 && q[0].ttft95>q[1].ttft95);
});

test('Drift, words, intervals and channel comparisons retain their respective denominators',()=>{
  assert.equal(data.protection.earlier.n,50);
  const m=data.protection.matched;
  assert.equal(m.nPerLayer,8);
  assert.deepEqual(m.layers.map(x=>x.wins),[[8,0,0],[0,4,4],[0,0,8]]);
  assert(html('attention').includes('68.9%') && html('attention').includes('48.9%'));
  const c=data.calibration.arms.find(v=>v.component==='kv'&&v.split==='clean');
  assert.deepEqual([c.textsChanged,c.unit,c.calibrated,c.extra,c.avoided],[77,1330,1330,42,42]);
  const q=data.scoring.rows.filter(v=>v.split==='clean');
  assert.deepEqual(q.map(x=>x.fp-x.bf),[267,-31,-5,-1]);
  assert.deepEqual(data.tails.capped.I,[3315,3315]);
  assert.equal(data.tails.passSensitivity.length,16);
  assert(html('tails').includes('id="limits"'));
  assert(html('tails').includes('33 / 45'));
  assert.equal(data.tails.all.words-data.tails.stopped.words,1414);
  assert.equal(data.tails.talks.n,30);
  assert.equal(data.tails.h100All.n,11);
});

test('Downloaded checker verifies nine summaries and rejects altered results offline',()=>{
  const dir=mkdtempSync(join(tmpdir(),'journal-fp8-'));
  const run=d=>{
    writeFileSync(join(dir,'fp8.json'),JSON.stringify(d));
    return spawnSync('python3',['-I','-B','check.py','fp8.json'],{cwd:dir,encoding:'utf8'});
  };
  try{
    writeFileSync(join(dir,'check.py'),read('data/fp8/check.py'));
    const good=run(data);
    assert.equal(good.status,0,good.stderr);
    assert.equal(good.stdout.trim().split('\n').length,9);
    for(const mutate of [
      d=>d.h100.sweep.at(-1).fp8[0]=13,
      d=>d.load.runs.pop(),
      d=>d.capacity.natural[0].elapsed*=6,
      d=>d.mixed.passChanges.lost++,
      d=>d.attention.crossover12x3.voxtral[0]=0.05,
      d=>d.protection.matched.layers[0].wins.reverse(),
      d=>d.calibration.arms[2].avoided++,
      d=>d.scoring.rows[0].words++,
      d=>d.tails.capped.I[0]++
    ]){
      const bad=structuredClone(data);
      mutate(bad);
      const result=run(bad);
      assert.notEqual(result.status,0);
      assert.match(result.stderr,/Check failed/);
    }
  }finally{rmSync(dir,{recursive:true,force:true})}
});
