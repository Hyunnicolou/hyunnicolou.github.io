import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {instrument,catalogs} from '../src/lib/instruments/catalog.mjs';
import {series,sub,frame,bars} from '../src/lib/instruments/format.mjs';

const read=k=>readFileSync('docs/'+k,'utf8');
const host='https://hyunnicolou.github.io';
const ids=Object.keys(catalogs);
const book=Object.fromEntries(ids.map(k=>[k,instrument(k)]));
const table=k=>JSON.parse(read('data/'+k+'.json'));
const chapter=(id,name)=>book[id].chapters.find(c=>c.id===name);
const get=(id,key)=>book[id].chapters.flatMap(c=>c.states).find(s=>s.token===key);
const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
const signed=(v,p=2)=>(v<0?'−':v>0?'+':'')+Math.abs(v).toFixed(p);

test('Four research guides and their labs are linked, self-contained and have distinct social previews',()=>{
  const links=new Set();
  for(const id of ids){
    const item=book[id],url=item.path,doc=read(id+'/lab/index.html'),inline=read(id+'/index.html');
    for(const from of [inline,read('index.html'),read('research/index.html')])assert(from.includes('href="'+url+'"'));
    assert(read('sitemap.xml').includes('<loc>'+host+url+'</loc>'));
    assert(doc.includes('property="og:image" content="'+host+'/share/'+id+'-lab.jpg"'));
    assert(doc.includes('href="/'+id+'/#evidence"'));
    const jpg=readFileSync('docs/share/'+id+'-lab.jpg');
    const mark=jpg.indexOf(Buffer.from([255,192]));
    assert(mark>1);
    assert.deepEqual([jpg.readUInt16BE(mark+7),jpg.readUInt16BE(mark+5)],[1200,630]);
    const states=item.chapters.flatMap(c=>c.states);
    for(const html of [doc,inline]){
      const anchors=[...html.matchAll(/\sid="([\w-]+)"/g)].map(m=>m[1]);
      assert.equal(anchors.length,new Set(anchors).size);
      for(const [,key] of html.matchAll(/(?:url\(|href=")#(gr-[\w-]+)/g))assert(anchors.includes(key));
      const rendered=[...html.matchAll(/<div class="gi-state" data-state="([a-z0-9-]+)"/g)].map(m=>m[1]);
      assert.deepEqual(rendered,states.map(s=>s.token));
      assert(html.includes('href="'+item.file+'"'));
      assert(html.includes('<noscript>'));
      for(const c of item.chapters){
        links.add(c.article);
        assert(html.includes('href="'+c.article+'"'));
        assert(read(c.article.slice(1)+'index.html').includes('<h1'));
      }
    }
    for(const other of ids.filter(k=>k!==id))assert(doc.includes('href="/'+other+'/lab/"'));
    assert(doc.includes('href="/factor-lab/"'));
  }
  assert.equal(links.size,26);
  assert(!read('rss.xml').includes('data-instrument='));
});

test('Every tour stop, diagram shortcut and choice resolves to one complete view',()=>{
  let panels=0,views=0,tours=0;
  for(const item of Object.values(book)){
    const ids=new Set();
    for(const c of item.chapters){
      panels++;
      assert.equal(c.states.length,c.groups.reduce((n,g)=>n*g.options.length,1));
      assert.equal(c.tour[0],c.initial);
      assert.equal(new Set(c.tour).size,2);
      for(const stop of c.tour){assert(c.states.some(s=>s.token===stop));tours++}
      for(const s of c.states){
        views++;
        assert(!ids.has(s.token));ids.add(s.token);
        assert.equal(s.token,[c.id,...s.keys].join('-'));
        assert.match(s.token,/^[a-z0-9-]+$/);
        for(const [i,k] of s.keys.entries())assert(c.groups[i].options.some(o=>o[0]===k));
        for(const [,i,k] of s.plot.matchAll(/data-hit="(\d+)" data-choice="([^"]+)"/g)){
          const dest=s.keys.with(+i,k);
          assert(c.states.some(t=>t.keys.join('/')===dest.join('/')),s.token+' → '+dest);
        }
        for(const key of ['plot','value','limit','meaning','explain'])assert(s[key].trim());
        assert.doesNotMatch(s.plot,/NaN|undefined|Infinity|<script|<iframe| on\w+=|(?:width|height)="-/i);
        if(s.plot.includes('<svg class="gi-art'))for(const type of ['wide','narrow'])assert(s.plot.includes('class="gi-art gi-'+type+'"'),s.token);
      }
    }
  }
  assert.deepEqual([panels,views,tours],[27,146,54]);
});

test('RSI gives every suite equal weight and keeps the fixed and no-edit controls',()=>{
  const d=table('rsi');
  for(const {keys:[k],value} of chapter('rsi','teacher').states){
    assert.equal(value,signed(100*mean(d.teacher.suites.map(r=>r.means.updated-r.means[k])))+' pp');
  }
  assert.equal(get('rsi','inheritance-cue').value,'72 / 72');
  for(const r of chapter('rsi','rules').states){
    const term=d['two-bits'].rankings.mean.find(x=>x[0]===r.keys.join(''));
    assert.equal(r.value,(100*term[1]).toFixed(2)+'%');
  }
  for(const r of chapter('rsi','transfer').states){
    const v=d['when-to-edit'].by_budget.first[r.keys[0]].feedback;
    assert.equal(r.value,signed((v.corrected-v.broken)*100)+' pp');
    assert.match(r.limit,/budget/);
  }
  assert.equal(get('rsi','transfer-2').value,'−7.44 pp');
});

test('The two speaker assignments share the mixture. Summary metrics count pairs and playback uses the released PCM example',()=>{
  const d=table('duplex'),raw=JSON.parse(read('experiments/full-duplex-speech/envelopes.json'));
  assert.deepEqual(raw.traces.up.microphone,raw.traces.down.microphone);
  for(const s of chapter('duplex','overlap').states){
    const [word,mode]=s.keys;
    const id=({raw:'microphone',exact:'exact',late:'late_10ms',gain:'gain_0.8'})[mode];
    const r=d.roles.conditions.find(x=>x.reference===id).totals;
    assert.equal(s.value,(100*r.both/r.pairs).toFixed(1)+'%');
    assert(s.plot.includes('data-ref="'+id+'" data-word="'+word+'"'));
    assert.equal((s.plot.match(/data-hear=/g)||[]).length,2);
    assert(s.explain.includes(r.errors.toLocaleString('en-US')));
  }
  for(const p of d.cut.packets)assert.equal(get('duplex','cut-'+p.policy).value,p.last_old_end_ms+' ms');
  assert.equal(get('duplex','decode-ok').value,'≤ 10⁻¹⁰');
  assert.equal(get('duplex','alignment-11').value,'−64 correct');
  assert.equal(get('duplex','synthesis-140').value,'0 ms');
  assert(read('duplex/lab/index.html').includes('Speech Commands'));
});

test('FP8 separates A100 matched-capacity timings from H100 throughput, attribution and scoring',()=>{
  const d=table('fp8');
  for(const s of chapter('fp8','capacity').states){
    const [m,key]=s.keys;
    const rows=d.capacity.natural.filter(r=>r.round==='repeat'&&r.duration===60*m);
    const fp=rows.find(r=>r.mode==='F1024'),bf=rows.find(r=>r.mode==='B2048');
    assert.equal(fp.blocks,bf.blocks);
    assert.equal(s.value,fp[key==='wait'?'wait95':'ttft95'].toFixed(3)+' s');
    assert(s.plot.includes('class="gi-column" data-hit="1" data-choice="'+key+'"'));
    assert(s.limit.includes('A100'));
  }
  for(const x of d.h100.sweep){
    const s=get('fp8','sweep-'+x.clients);
    assert.equal(s.value,signed((mean(x.fp8)/mean(x.bf16)-1)*100,1)+'%');
  }
  assert.equal(get('fp8','queue-3').value,'11.118 s');
  assert.equal(get('fp8','tail-all').value,'26.76%');
  assert.equal(get('fp8','tail-capped').value,'250.07%');
  assert.notEqual(get('fp8','rotation-base').value,get('fp8','rotation-activation').value);
  assert.match(get('fp8','scoring-prefix').value,/^−/);
  assert.match(get('fp8','scoring-returned').value,/^\+/);
  const html=read('fp8/lab/index.html');
  for(const v of [d.credit.source,d.credit.license,d.credit.authors])assert(html.includes(v));
});

test('Agent controls keep split denominators, outcomes and evidence separate from the model and text pilots',()=>{
  const d=table('voice-agents'),getAgent=k=>get('voice-agents',k);
  assert.equal(getAgent('timeout-absent-blind').value,'Right by luck');
  assert.equal(getAgent('timeout-unknown-check').value,'Safe deferral');
  assert.equal(getAgent('timeout-found-blind').value,'Duplicate');
  for(const s of chapter('voice-agents','controls').states){
    const [policy,k]=s.keys,parts=k==='both'?['dev','holdout']:[k];
    const rs=parts.map(part=>d.controls[part][policy.replaceAll('-','_')]);
    const n=rs.reduce((a,r)=>a+r.n,0)/2;
    assert.equal(s.value,rs.reduce((a,r)=>a+r.pairHistogram[2],0)+' / '+n);
  }
  const p=d.pilot.model;
  for(const [k,v] of [['true',p.n-p.false_spoken_claim],['support',p.n-p.unsupported_spoken_claim],['strict',p.strict_success]])
    assert.equal(getAgent('confirmation-'+k).value,v+' / '+p.n);
  const fits=['base',...d.perFit.seeds.flatMap(k=>['ordinary_'+k,'targeted_'+k])];
  chapter('voice-agents','intent').states.forEach((s,i)=>{
    const result=d.intent[fits[i]].final;
    assert.equal(s.value,result.pairHistogram[2]+' / 24');
    const cells=[...s.plot.matchAll(/data-inspect="\d+"[^>]+>(\d+)<\/button>/g)].map(m=>+m[1]);
    assert.deepEqual(cells,result.confusion.flat());
    assert.equal(result.confusion.slice(2).reduce((n,row)=>n+row[0]+row[1],0),result.writeOnNonwrite);
  });
});

test('The navigator works locally. Audition reads only static clips and never starts capture',()=>{
  const play=readFileSync('src/lib/instruments/player.js','utf8');
  const audio=readFileSync('src/lib/instruments/audition.js','utf8');
  assert.doesNotMatch(play,/fetch\(|XMLHttpRequest|sendBeacon/);
  assert.doesNotMatch(play+audio,/localStorage|sessionStorage|getUserMedia|mediaDevices|WebSocket|eval\(|innerHTML|\.cookie/i);
  assert.equal((audio.match(/\bfetch\(/g)||[]).length,1);
  assert(audio.includes("['down','up'].map(readWord)"));
  assert(audio.includes("fetch('/experiments/full-duplex-speech/'+word+'.wav'"));
  assert.throws(()=>instrument('unknown'));
  const fixture=(options,keys,paint)=>series('id','tab','question','path','source',[sub('key','label',options)],keys,paint);
  assert.throws(()=>fixture(['invalid!'],['invalid!'],()=>frame('a','b','c','d','e')));
  assert.throws(()=>fixture([1],['2'],()=>frame('a','b','c','d','e')));
  assert.throws(()=>bars([['bad',4,'4']],3));
});
