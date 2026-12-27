import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCommand, modelInput } from '../src/lib/listening.mjs';

const root='public/experiments/full-duplex-speech/';
const data=JSON.parse(readFileSync(root+'envelopes.json','utf8'));
const bytes = name => Uint8Array.from(readFileSync(root+name+'.wav')).buffer;
const [down,up]=['down','up'].map(w=>parseCommand(bytes(w)));
const cases=['microphone','exact','gain_0.8','late_10ms'];
const make=(w,c)=>modelInput(down,up,w,c);

test('Role reversal keeps the observed waveform fixed and swaps the clean target',()=>{
  assert.notDeepEqual(down,up);
  assert.deepEqual(make('down','microphone'),make('up','microphone'));
  assert.deepEqual(make('down','exact'),up);
  assert.deepEqual(make('up','exact'),down);
  for(const word of ['up','down']) {
    const mix=make(word,'microphone');
    const late=make(word,'late_10ms');
    const ref=word==='down'?down:up;
    const weak=make(word,'gain_0.8');
    for(let i=0;i<16000;i++) {
      assert.equal(late[i],mix[i]-(i<160?0:ref[i-160]));
      assert.ok(Math.abs(weak[i]-(mix[i]-.8*ref[i]))<1.2e-7);
    }
  }
});

test('All 400 displayed RMS bins agree with the actual model inputs',()=>{
  const trials=[];
  for(const w of ['up','down']) for(const c of cases) {
    const x=make(w,c);
    assert.equal(x.length,16000);
    const values=Array.from({length:50},(_,i)=>Math.sqrt(
      x.subarray(i*320,(i+1)*320).reduce((acc,v)=>acc+v*v,0)/320));
    trials.push([values,data.traces[w][c]]);
  }
  const scale=Math.max(...trials.flatMap(([v])=>v));
  for(const [values,shown] of trials) {
    assert.equal(shown.length,50);
    values.forEach((v,i)=>assert.ok(Math.abs(v/scale-shown[i])<5.1e-6));
  }
});

test('The demo refuses damaged PCM, clipped signals and unknown controls',()=>{
  for(const i of [0,4,8,16,20,22,24,28,32,34,36,40]){
    const x=bytes('down');
    new Uint8Array(x)[i]^=1;
    assert.throws(()=>parseCommand(x));
  }
  assert.throws(()=>parseCommand(bytes('up').slice(1)));
  assert.throws(()=>modelInput(up.slice(1),down,'down','exact'));
  assert.throws(()=>make('stop','exact'));
  assert.throws(()=>make('down','later'));
  for (const v of [1,Infinity,NaN]){
    const x=new Float32Array(16000).fill(v);
    assert.throws(()=>modelInput(x,x,'up','microphone'));
  }
});
