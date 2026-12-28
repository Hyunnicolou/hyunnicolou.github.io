import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = file => readFileSync('docs/'+file,'utf8');
const slug='automated-factor-research', path='/notes/'+slug+'/';
const report=read('notes/'+slug+'/index.html');
const brief='/factor-research-design.pdf';

test('The design report is linked from the portfolio and indexed once as a standalone note',()=>{
  const home=read('index.html'), portfolio=read('research/index.html');
  assert(home.includes('data-filter="Quant Research"'));
  assert(home.slice(home.indexOf('class="selected"'),home.indexOf('id="notebook"')).includes(path));
  assert(portfolio.includes('id="factor-research"'));
  for(const page of [home,portfolio]){
    assert(page.includes('href="'+path+'"'));
    assert(page.includes('href="'+path+'#system-map"'));
    assert(page.includes('href="'+brief+'"'));
  }
  const index=JSON.parse(read('research-index.json'));
  const matches=index.notes.filter(r=>r.slug===slug);
  assert.equal(matches.length,1);
  assert.equal(matches[0].topic,'Quant Research');
  assert.equal(matches[0].series,null);
  assert.equal(matches[0].url,'https://hyunnicolou.github.io'+path);
  assert.equal(read('sitemap.xml').split('<loc>'+matches[0].url+'</loc>').length,2);
  assert.equal(read('rss.xml').split('<link>'+matches[0].url+'</link>').length,2);
});

test('The system map is readable without scripts and keeps execution materials out of the report',()=>{
  const prose=report.match(/<div class="prose"[^>]*>([\s\S]+?)<div class="after"/)?.[1];
  assert(prose);
  assert(prose.includes('id="system-map"'));
  assert.equal((prose.match(/<details[ >]/g) || []).length,3);
  for (const label of ['Signal search','Portfolio test','Research policy','Independent check']) assert(prose.includes(label));
  assert(prose.includes('40 completed tasks and 38 distinct comparisons'));
  assert(prose.includes('11 of the 40'));
  assert(!/<(?:script|form|pre|code|iframe|embed|object)\b|href="(?:https?:|[^"]+\.(?:py|zip|csv|json|ipynb))/i.test(prose));
  assert(prose.includes('href="'+brief+'"'));
  assert.equal(readFileSync('docs'+brief).subarray(0,5).toString(),'%PDF-');
  assert.deepEqual(readFileSync('docs'+brief),readFileSync('public'+brief));
});
