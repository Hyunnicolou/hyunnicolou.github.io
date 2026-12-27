import { test } from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {records} from '../src/lib/experiments.mjs';

const get=f=>readFileSync('docs/'+f,'utf8');
const home=get('index.html'), research=get('research/index.html');
const links=html=>[...html.matchAll(/\bhref="([^"]+)"/g)].map(m=>m[1]);
const primary=home.slice(0,home.indexOf('id="notebook"'));
const notes=readdirSync('docs/notes');
const lab=records('docs');

test('The home page gives direct technical entry points and a public PDF',()=>{
  assert(primary.includes('Jiaqi Guo'));
  assert(links(primary).includes('/jiaqi-guo-research.pdf'));
  assert(links(primary).includes('#open-lab'));
  assert(links(primary).includes('/notes/full-duplex-speech/'));
  for (const h of ['what-gets-a-gradient','does-the-decoder-read-speech-as-language',
    'where-a-fast-implementation-can-change-the-answer','deployment-ends-at-the-player']) {
    const location='/notes/full-duplex-speech/#'+h;
    assert(links(primary).includes(location));
    assert(get('notes/full-duplex-speech/index.html').includes('id="'+h+'"'));
  }
});
test('Each published note is indexed, and all studies keep their three public links',()=>{
  const articles=[...home.matchAll(/<article data-topic="([^"]+)"[^>]*>([\s\S]*?)<\/article>/g)];
  const paths=articles.map(x=>links(x[2])[0]);
  assert.equal(paths.length,notes.length-1);
  assert.equal(new Set(paths).size,paths.length);
  assert.equal((home.match(/ data-index="/g)||[]).length,notes.length);
  for(const slug of notes){
    assert(links(home).includes('/notes/'+slug+'/'),slug);
    const record=lab.get(slug);
    if(record){
      const row=articles.find(r=>links(r[2])[0]==='/notes/'+slug+'/');
      assert.deepEqual(links(row[2]).slice(1),[record.plan,record.code,record.results]);
    }
  }
  for(const topic of new Set(articles.map(x=>x[1]))) assert(home.includes('data-filter="'+topic+'"'));
  assert(home.includes('id="note-query"'));
  assert(home.includes('id="open-search"'));
  assert(!home.includes('<form'));
});
test('The two papers precede the lab in the portfolio and keep their publication status',()=>{
  const profile=JSON.parse(readFileSync('src/data/links.json','utf8'));
  for(const key of ['repo','dataset','doi','tb']){
    assert(links(home).includes(profile[key]),key);
    assert(links(research).includes(profile[key]),key);
  }
  assert(home.includes('First-author manuscript'));
  assert(home.includes('Electronics, 2021'));
  const sections=['speech','audio-inference','computer-vision','research-agents','open-lab'].map(
    x=>research.indexOf('id="'+x+'"'));
  assert(sections.every((x,i)=>x>0&&(!i||sections[i-1]<x)));
});
test('Cover audio is opt-in, with the existing published envelope and no microphone',()=>{
  assert(primary.includes('hidden data-cover-listen'));
  const wave=JSON.parse(get('experiments/full-duplex-speech/envelopes.json'));
  const bars=primary.match(/<svg[^>]*class="envelope"[\s\S]*?<\/svg>/);
  assert(bars);
  assert.equal((bars[0].match(/<path /g)||[]).length,wave.traces.up.microphone.length);
  assert(!home.includes('getUserMedia'));
  assert(!/<audio|<video|\bautoplay\b|rel="preload"[^>]*\.wav/i.test(home));
});
