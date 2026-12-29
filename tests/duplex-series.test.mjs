import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,readdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {bound,chapters,duplexTables,selections} from '../src/lib/duplex.mjs';

const read=f=>readFileSync(join('docs',f),'utf8');
const host='https://hyunnicolou.github.io';
const pub=JSON.parse(read('research-index.json'));
const tables=JSON.parse(read('data/duplex.json'));
const url=id=>'/notes/'+id+'/';
const html=id=>read('notes/'+id+'/index.html');
const keys=['loss','selection','port','latency','synthesis','roles','cut'];

test('The public index follows the feed, note routes and all reading orders',()=>{
  assert.equal(pub.version,1);
  const ids=pub.notes.map(n=>n.slug);
  assert.deepEqual([...ids].sort(),readdirSync('docs/notes').sort());
  assert.equal(new Set(ids).size,ids.length);
  assert.equal(pub.notes.filter(n=>n.featured).length,1);
  const feed=read('rss.xml');
  assert.deepEqual(pub.notes.map(n=>n.url),[...feed.matchAll(/<item>\s*<title>[\s\S]*?<link>([^<>]+)<\/link>/g)].map(m=>m[1]));
  assert.deepEqual(pub.series.map(s=>s.id),['duplex','rsi','fp8','voice-agents','decay']);
  for(const item of pub.notes){
    assert.equal(item.url,host+url(item.slug));
    assert(item.title&&item.summary&&item.date&&item.author&&item.topic&&item.minutes>0);
    assert(!Object.hasOwn(item,'body')&&!Object.hasOwn(item,'draft'));
    assert(html(item.slug).includes('href="/research-index.json"'));
    const group=pub.series.find(s=>s.notes.includes(item.slug));
    assert.equal(item.series,group?.id??null);
  }
  for(const s of pub.series){
    const guide=read(s.id+'/index.html');
    for(const u of [s.brief,s.tables])assert(existsSync('docs'+new URL(u).pathname));
    const readingList=guide.match(/<ol>([\s\S]*?)<\/ol>/)?.[1]??'';
    const listed=[...readingList.matchAll(/<h3><a href="([^"]+)"/g)].map(m=>m[1]);
    assert.deepEqual(listed,s.notes.map(url));
  }
});

test('Seven duplex chapters, unique figures, cover links, cards, checks and navigation',()=>{
  const guide=read('duplex/index.html');
  for(const f of ['index.html','research/index.html','about/index.html','notes/full-duplex-speech/index.html']){
    assert(read(f).includes('href="/duplex/"'));
  }
  assert(guide.includes(host+'/share/duplex.jpg'));
  assert(read('sitemap.xml').includes('<loc>'+host+'/duplex/</loc>'));
  for(const resource of ['duplex-research-brief.pdf','data/duplex.json','data/duplex/check.py']){
    assert(guide.includes('href="/'+resource+'"'));
  }
  assert.deepEqual(chapters.map(c=>c.key),keys);
  assert.deepEqual(pub.series[0].notes,keys.map(k=>'duplex-'+k));
  chapters.forEach(({id,key},i)=>{
    const doc=html(id);
    assert(doc.includes('href="/duplex/#notes"'));
    assert(doc.includes('href="/duplex/#evidence"'));
    assert(doc.includes(host+'/share/'+id+'.jpg'));
    assert(doc.includes('data-duplex="'+key+'"'));
    assert.equal((doc.match(/<input [^>]*type="radio"[^>]*checked/g)??[]).length,1);
    assert.equal((doc.match(/class="rs-panel"/g)??[]).length,[2,3,4,3,3,4,3][i]);
    assert(doc.split('class="after"').at(-1).includes('href="'+url(chapters[i+1]?.id??'full-duplex-speech')+'"'));
    for(const src of tables[key].sources)assert(existsSync('docs'+src),src);
  });
});

test('Tables derive from the published examples and agree with the claims',()=>{
  assert.deepEqual(tables,duplexTables());
  const totals=tables.roles.conditions.map(c=>c.totals);
  assert.deepEqual(totals.map(t=>[t.errors,t.low,t.high]),[[1250,1102,1102],[123,27,30],[610,480,504],[1329,861,1275]]);
  for(const value of ['861','1,275','1,329'])for(const s of [read('duplex/index.html'),html('duplex-roles')])assert(s.includes(value));
  assert.deepEqual(tables.selection.runs.map(r=>[r.pick,r.deltaVsCopy]),[['rolled',-64],['aligned',-1],['rolled',-5]]);
  assert.equal(tables.latency.denseMACs.repeat-tables.latency.denseMACs.share_vector,6043136);
  assert.deepEqual(tables.cut.packets.map(p=>p.last_old_end_ms),[220,220,40]);
  const base=JSON.parse(read('experiments/full-duplex-speech/results.json'));
  const alt=JSON.parse(read('experiments/full-duplex-speech/anchor-control.json'));
  alt.runs[0].epoch=18;
  assert.throws(()=>selections(base.runs,alt.runs),/Checkpoint/);
  assert.throws(()=>bound(3,3,2,2),/Impossible/);
  assert.throws(()=>bound(3,3,1,0),/Impossible/);
});

test('The role interval is attainable even with just two non-source labels',()=>{
  // Exhaust the possible answers to two paired questions. User labels are
  // 0 then 1, playback labels 1 then 0. We know only the aggregate counts.
  const pair=[];
  for(let i=0;i<4;i++)for(let j=0;j<4;j++){
    pair.push([Number(i===0)+Number(j===1),Number(i===0&&j===1),Number(i!==j),Number(i===1)+Number(j===0)]);
  }
  const byCase=new Map();
  for(const x of pair)for(const y of pair){
    const [correct,both,changed,n]=x.map((v,k)=>v+y[k]);
    const key=[correct,both,changed].join(',');
    if(!byCase.has(key))byCase.set(key,[]);
    byCase.get(key).push(n);
  }
  for(const [k,possible] of byCase){
    const {low,high}=bound(2,...k.split(',').map(Number));
    assert.equal(low,Math.min(...possible));
    assert.equal(high,Math.max(...possible));
  }
});

test('Offline checker accepts the release and rejects broken counts in every section',()=>{
  const folder=mkdtempSync(join(tmpdir(),'duplex-check-'));
  try{
    const run=obj=>{
      const file=join(folder,'table.json');
      writeFileSync(file,JSON.stringify(obj));
      return spawnSync('python3',['-B','docs/data/duplex/check.py',file],{encoding:'utf8'});
    };
    const good=run(tables);
    assert.equal(good.status,0,good.stderr);
    assert.equal(good.stdout.trim().split('\n').length,7);
    for(const change of [d=>d.loss.illustration.targets[1]++,d=>d.selection.runs[0].fits[2].epoch=18,
      d=>d.port.errors.count_marker_once.after_one_token[0]=0,d=>d.latency.denseMACs.repeat++,
      d=>d.synthesis.illustration.readyMs[1]++,d=>d.roles.conditions[3].rows[1].high++,d=>d.cut.packets[1].trace='AABB........']){
      const invalid=structuredClone(tables);
      change(invalid);
      const result=run(invalid);
      assert.notEqual(result.status,0);
      assert.match(result.stderr,/Check failed/);
    }
  }finally{rmSync(folder,{recursive:true,force:true})}
});
