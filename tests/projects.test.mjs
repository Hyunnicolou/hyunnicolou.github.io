import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync('docs/'+path,'utf8');
const html=path=>read((path?path+'/':'')+'index.html');
const allSeries=JSON.parse(read('research-index.json')).series;
const series=allSeries.filter(s=>s.kind!=='journal');
const home=html(''),research=html('research'),about=html('about');
const selected=home.slice(home.indexOf('class="selected'),home.indexOf('id="notebook"'));
const expected={
  rsi:['rsi-controls','rsi_controls','--rule 0111',6,10,32],
  duplex:['full-duplex-speech-lab','duplex_speech_lab','--arrival-ms 200',7,12,30],
  fp8:['fp8-kv-audio-llm','fp8_audio','--seconds 180',9,17,33],
  'voice-agents':['voice-agent-reliability','voice_agent_reliability','--pair 9',4,5,36]
};
const anchor=(text,path)=>assert(text.includes('href="'+path+'"'),'Missing destination '+path);

test('Each project is discoverable from the homepage and through the release index',()=>{
  assert.deepEqual(allSeries.map(s=>s.id).sort(),[...Object.keys(expected),'decay'].sort());
  assert.deepEqual(allSeries.filter(s=>s.kind==='journal').map(s=>s.id),['decay']);
  assert.deepEqual(series.map(item=>item.id).sort(),Object.keys(expected).sort());
  for (const item of series) {
    const [repo,,,size]=expected[item.id];
    const root='https://github.com/Hyunnicolou/'+repo;
    assert.equal(item.repository,root);
    assert.equal(item.version,'v1.0.0');
    assert.equal(item.release,root+'/releases/tag/'+item.version);
    assert.equal(item.sourceZip,root+'/archive/refs/tags/'+item.version+'.zip');
    const blob=root+'/blob/'+item.version;
    assert.equal(item.reproduction,blob+'/docs/reproduction.md');
    assert.equal(item.protocol,blob+'/docs/protocol.md');
    assert.equal(item.results,blob+'/results/README.md');
    assert.equal(item.notes.length,size);
    for(const doc of [selected,research,about])anchor(doc,root);
    anchor(research,item.results);
  }
});

test('Every series guide links a runnable release and preserves its small downloads',()=>{
  for(const item of series){
    const doc=html(item.id);
    const [,pkg,example,,files,tests]=expected[item.id];
    for(const path of [item.repository,item.release,item.sourceZip,item.reproduction,item.protocol,
                       item.results,'/data/'+item.id+'.json','/data/'+item.id+'/check.py',
                       '/'+item.id+'-research-brief.pdf'])anchor(doc,path);
    assert(doc.includes('python3 -m '+pkg+' reproduce --check results'));
    assert(doc.includes('python3 -m '+pkg+' explain '+example));
    assert(doc.includes('python3 -m unittest discover -s tests -v'));
    assert(doc.includes(files+' CSV'));
    assert(doc.includes(tests+' tests'));
    const evidence=doc.split('id="evidence"')[1].split('</section>')[0];
    anchor(evidence,item.results);
    const prose=evidence.replace(/<\/(p|pre|div|h2)>/g,' ').replace(/<[^>]*>/g,'');
    assert(!prose.includes('fromGitHub')&&!prose.includes('.The '),item.id);
  }
  anchor(html('duplex'),'https://colab.research.google.com/github/Hyunnicolou/full-duplex-speech-lab/blob/v1.0.0/training/colab.ipynb');
  anchor(html('fp8'),'https://github.com/Hyunnicolou/fp8-kv-audio-llm/blob/v1.0.0/code/tools/README.md');
});

test('Chapters and the two precursor experiments point to their own data and code',()=>{
  const extra={duplex:['full-duplex-speech'],fp8:['fp8-voxtral']};
  for(const item of series){
    for (const slug of [...item.notes,...(extra[item.id]??[])]) {
      const doc=html('notes/'+slug);
      anchor(doc,item.repository);
      anchor(doc,item.results);
      if(item.notes.includes(slug))anchor(doc,'/'+item.id+'/#evidence');
    }
  }
});
