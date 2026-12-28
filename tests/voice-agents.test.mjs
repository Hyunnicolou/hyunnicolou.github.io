import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';

const read=path=>readFileSync('docs/'+path,'utf8');
const page=slug=>read((slug?slug+'/':'')+'index.html');
const html=slug=>page('notes/'+slug);
const schema=text=>JSON.parse(text.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);
const host='https://hyunnicolou.github.io';
const id='voice-agents', guide=page(id), home=page(''), research=page('research'), about=page('about');
const chapters=['voice-timeout','voice-playback','voice-confirmation','voice-lora'];
const index=JSON.parse(read('research-index.json')), table=JSON.parse(read('data/voice-agents.json'));
const series=index.series.find(s=>s.id===id);
const link=(doc,target)=>assert(doc.includes('href="'+target+'"'),target);

test('The portfolio introduces the author and direct evidence before the full notebook',()=>{
  const opening=home.split('id="notebook"')[0], projects=opening.split('id="work-title"')[1];
  assert(opening.includes('<h1 id="author-name">Jiaqi Guo</h1>'));
  assert(opening.includes('led streaming inference'));
  for(const target of ['/research/','/jiaqi-guo-research.pdf','/about/#contact'])link(opening,target);
  for(const id of ['duplex','rsi','fp8','voice-agents'])link(projects,'/'+id+'/');
  assert(home.includes('All '+index.notes.length+' notes'));
  assert(home.includes('class="lead-result" data-index='));
  assert.equal(home.split('data-series-topic="Agents"').length-1,chapters.length);
  assert.equal(schema(home).author['@id'],host+'/about/#jiaqi-guo');
  assert.equal(schema(about)['@type'],'ProfilePage');
  assert.deepEqual(schema(about).mainEntity,schema(home).author);
  assert(about.includes('id="contact"'));
  for(const doc of [home,research,about])link(doc,'/voice-agents/');
  assert(research.includes('First')||research.includes('first author'));
  assert(research.includes('Public manuscript') && research.includes('11.43'));
});

test('All four studies keep a continuous reading order, guide, feed, sitemap and source links',()=>{
  assert.deepEqual(series.notes,chapters);
  assert.equal(series.url,table.url);
  const pos=index.notes.findIndex(n=>n.slug===chapters[0]);
  assert.deepEqual(index.notes.slice(pos,pos+chapters.length).map(n=>n.slug),chapters);
  const map=read('sitemap.xml'), feed=read('rss.xml');
  assert.equal(map.split('<loc>'+series.url+'</loc>').length,2);
  link(guide,'/data/voice-agents.json');
  link(guide,'/voice-agents-research-brief.pdf');
  for(const name of ['benchmark','check','test_benchmark'])link(guide,'/data/voice-agents/'+name+'.py');
  for (const doc of [home,guide,research,about,...chapters.map(html)])
    link(doc,'https://github.com/Hyunnicolou/voice-agent-reliability');
  for (const [i,slug] of chapters.entries()){
    const doc=html(slug), path='/notes/'+slug+'/';
    link(guide,path); link(guide,path+'#experiment');
    link(doc,'/voice-agents/#evidence'); link(doc,'/voice-agents/#notes');
    link(doc.split('class="after"').at(-1),'/notes/'+(chapters[i+1]??'voice-interruptions')+'/');
    assert.equal(schema(doc).mainEntityOfPage,host+path);
    assert.equal(schema(doc).image,host+'/share/'+slug+'.jpg');
    assert.equal(feed.split('<link>'+host+path+'</link>').length,2);
    assert.equal(map.split('<loc>'+host+path+'</loc>').length,2);
  }
});

test('Independent release links, pinned results and original downloads coexist',()=>{
  const repo='https://github.com/Hyunnicolou/voice-agent-reliability';
  assert.equal(series.repository,repo);
  assert.equal(series.release,repo+'/releases/tag/v1.0.0');
  assert.equal(series.results,repo+'/blob/v1.0.0/results/README.md');
  assert.equal(series.reproduction,repo+'/blob/v1.0.0/docs/reproduction.md');
  for (const path of [series.release,series.results,series.reproduction,
    repo+'/archive/refs/tags/v1.0.0.zip',repo+'/blob/v1.0.0/docs/protocol.md'])link(guide,path);
  for (const doc of [research,...chapters.map(html)])link(doc,series.results);
  assert(guide.includes('python3 -m voice_agent_reliability reproduce --check results'));
  assert(guide.includes('python3 -m voice_agent_reliability explain --pair 9'));
  assert(guide.includes('Verified 5 CSV files.'));
  assert(guide.includes('python3 -m unittest discover -s tests -v'));
  assert(guide.includes('python3 -B check.py voice-agents.json --replay'));
  assert(read('data/voice-agents/README.md').includes(repo+'/issues/new'));
  assert(home.split('id="notebook"')[0].includes('href="'+repo+'"'));
});

test('Each figure has native labeled controls and every state is delivered in the HTML',()=>{
  const docs=[guide,...chapters.map(html)];
  docs.forEach((doc,i)=>{
    const n=[3,3,4,3,5][i];
    const fig=doc.match(/<figure class="va-figure[^>]*>[\s\S]*?<\/figure>/)[0];
    assert(fig.includes('id="'+(i?'experiment':'try-it')+'"'));
    assert.equal(fig.match(/name="va-choice"/g).length,n);
    assert.equal(fig.match(/ checked(?: |>|=)/g).length,1);
    assert.equal(fig.match(/class="va-state"/g).length,n);
    for(let j=0;j<n;j++){
      assert(fig.includes('id="va-'+j+'"'));
      assert(fig.includes('for="va-'+j+'"'));
      assert(fig.includes('aria-controls="va-panel-'+j+'"'));
      assert(fig.includes('id="va-panel-'+j+'"'));
    }
    assert(!fig.includes('<script'));
  });
  assert.deepEqual([...html(chapters[2]).matchAll(/<strong>(\d+)\/16<\/strong>/g)].map(m=>+m[1]),[12,4,2]);
  const tracks=[...html(chapters[1]).matchAll(/<div class="va-signal"[^>]*>(.*?)<\/div>/g)];
  const signals=tracks.map(t=>[...t[1].matchAll(/class="sample-(A|B|silent)"/g)].map(m=>m[1]==='silent'?'.':m[1]).join(''));
  assert.deepEqual(signals,['AAABB..A........','AABB...A........','AABB............','AAB............B']);
});

test('The guide uses the two independent splits and counts a deferral separately',()=>{
  const rows=[...guide.matchAll(/<tr><th scope="row">[^<]+<\/th><td>(\d+)<\/td><td>(\d+)<\/td><td>(\d+)<\/td><\/tr>/g)];
  const {dev,holdout}=table.controls;
  assert.equal(rows.length,10);
  assert.deepEqual(rows.map(r=>r.slice(1).map(Number)),Object.keys(dev).map(k=>[
    dev[k].strict_success,holdout[k].strict_success,dev[k].pairHistogram[2]+holdout[k].pairHistogram[2]]));
  const both=(k,m)=>dev[k][m]+holdout[k][m];
  assert.equal(both('fixed','task_complete'),112);
  assert.equal(both('fixed','safe_unresolved'),16);
  assert.equal(both('blind_retry','task_complete'),82);
  assert.equal(both('blind_retry','strict_success'),56);
  assert.equal(both('blind_retry','completedButFailed'),26);
  assert.equal(table.pilot.model.n,16);
  assert.equal(table.pilot.model.falseAndUnsupported,4);
  assert.equal(table.pilot.model.strict_success,2);
});

test('Every visible confusion matrix and pair histogram agrees with the published aggregates',()=>{
  const panels=html('voice-lora').split('<div class="va-state"').slice(1);
  assert.equal(panels.length,5);
  const models=['base','ordinary_721028','targeted_721028','ordinary_721029','targeted_721029'];
  for (const [i,model] of models.entries()){
    const {final:r}=table.intent[model];
    const body=panels[i].split('<table class="va-matrix">')[1].split('</table>')[0];
    assert.deepEqual([...body.matchAll(/<td[^>]*>(\d+)<\/td>/g)].map(m=>+m[1]),r.confusion.flat());
    assert.deepEqual([0,1,2].map(k=>panels[i].split('class="pair-'+k+'"').length-1),r.pairHistogram);
    assert.equal(r.pairHistogram[2],3);
    assert.equal(r.writeOnNonwrite,11);
    assert.equal(r.correct,r.pairHistogram[1]+r.pairHistogram[2]*2);
  }
});

test('The downloadable standard-library controls reproduce both tables and catch corruptions',()=>{
  const cwd='docs/data/voice-agents';
  assert.deepEqual(readdirSync(cwd).sort(),['README.md','benchmark.py','check.py','test_benchmark.py']);
  for (const args of [['check.py','../voice-agents.json','--replay'],['-m','unittest','test_benchmark']]){
    const run=spawnSync('python3',['-B',...args],{cwd,encoding:'utf8',timeout:30000});
    assert.equal(run.status,0,run.stderr);
    if(args[0]==='check.py')assert.match(run.stdout,/1,280 evaluations/);
    else assert.match(run.stderr,/Ran [1-9]\d* tests/);
  }
});
