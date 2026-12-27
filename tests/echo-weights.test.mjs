import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync,readFileSync } from 'node:fs';
import {pairedEcho} from '../src/lib/paired-echo.mjs';

function caseData() {
  // Equal speakers favor the scaled delay, pooled recordings favor gain.
  const group=(lag,gain)=>({lag:Array(6).fill(lag),gain:Array(6).fill(gain)});
  return {study:'matched-residual-v1',corpus:{block_sizes:[1,4,1]},
    blocks:[group('y','x'),group('xaxx','yyxx'),group('x','x')],
    scores:{blocks:3,recording_pairs:6,primary:{difference:1/6,
      paired:{gains:6,losses:12,denominator:36},
      per_block:[{net:6,denominator:6,difference:1},
                 {net:-12,denominator:24,difference:-.5},
                 {net:0,denominator:6,difference:0}]}}};
}

test('Bar height preserves the paired effect while area changes with weighting',()=>{
  const {panels,limit}=pairedEcho(caseData());
  const [a,b]=panels;
  assert.equal(limit,100);
  assert.equal(a.rate,1/6);
  assert.equal(b.rate,-1/6);
  assert.equal(a.bars[1].width,a.bars[0].width);
  assert(Math.abs(b.bars[1].width-4*b.bars[0].width)<.0001);
  assert.deepEqual(a.bars.map(v=>v.y),[8,90,90]);
  assert.deepEqual(a.bars.map(v=>v.height),[82,41,0]);
  assert.deepEqual(b.bars.map(v=>v.height),[82,41,0]);
  for (const group of panels) {
    const area=group.bars.reduce((a,b)=>a+b.width*b.height*Math.sign(b.net),0);
    assert(Math.abs(area/(500*82)-group.rate)<1e-6);
  }
});

test('Reject malformed decisions and mixed weighting rules',()=>{
  for (const swap of [
    d=>d.blocks[1].gain[2]='yxxx',d=>d.blocks[0].lag[3]='n',
    d=>d.blocks[0].gain.pop(),d=>d.scores.primary.paired.gains++,
    d=>d.scores.primary.difference*=-1,d=>d.scores.primary.per_block[1].net=0,
    d=>d.corpus.block_sizes[1]++,d=>d.scores.primary.difference=NaN,
    d=>d.scores.primary.per_block[1].difference=NaN,d=>d.scores.primary.per_block.pop()
  ]){
    const fixture=caseData();
    swap(fixture);
    assert.throws(()=>pairedEcho(fixture));
  }
});

test('A published comparison renders each measured speaker pair under both rules',()=>{
  const base='docs/experiments/matched-residual-v1';
  if (!existsSync(base)){
    assert(!existsSync('docs/notes/same-energy-different-echo'));
    return;
  }
  const data=JSON.parse(readFileSync(base+'/results.json','utf8'));
  const view=pairedEcho(data);
  assert.equal(view.rows.length,35);
  assert.equal(view.pairs,304);
  const html=readFileSync('docs/notes/same-energy-different-echo/index.html','utf8');
  assert(html.includes('id="pair-weights"'));
  for(const p of view.panels){
    const doc=html.split('id="bars-'+p.id+'"')[1].split('</svg>')[0];
    const bars=[...doc.matchAll(/<rect data-pair="(\d+)" x="([.0-9]+)" y="([.0-9]+)" width="([.0-9]+)" height="([.0-9]+)"/g)];
    assert.equal(bars.length,35);
    for(const [i,r] of bars.entries()){
      const b=p.bars[i];
      assert.deepEqual(r.slice(1).map(Number),[b.id,b.x,b.net===0?88.5:b.y,b.width,b.net===0?3:b.height]);
    }
    assert(doc.includes((100*Math.abs(p.rate)).toFixed(2)+' pp'));
  }
});
