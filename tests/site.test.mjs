import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const root = 'docs';
const get = file => readFileSync(join(root,file),'utf8');
const pages = readdirSync(root,{recursive:true}).filter(s=>s.endsWith('.html'));
const host='https://hyunnicolou.github.io';
const loc = page => '/' + page.replace(/index\.html$/,'');
const feed=get('rss.xml');
const map=get('sitemap.xml');
const articles=pages.filter(p=>p.startsWith('notes/'));
test('Continued shell commands preserve their full text and stable highlighting',()=>{
  const article=get('notes/sixteen-echo-taps/index.html');
  const source=readFileSync('src/notes/sixteen-echo-taps.md','utf8');
  const command=source.split('\n').find(s=>s.startsWith('python room_memory.py ') && s.endsWith(' \\'));
  assert(command);
  assert(article.includes('<span style="color:#6F42C1">'+command+'</span>'));
  assert(article.includes('  AIR_wav_files.zip</span>'));
});
test('All HTML pages have one heading and the configured canonical URL',()=>{
  assert(pages.includes('index.html') && pages.includes('research/index.html') && pages.includes('about/index.html'));
  for(const p of pages) {
    const html=get(p);
    assert.equal(html.match(/<h1[ >]/g)?.length,1,p);
    if(p==='404.html')assert(html.includes('content="noindex,follow"'));
    assert(html.includes('rel="canonical" href="'+host+loc(p)+'"'),p);
    const card = html.match(/property="og:image" content="([^"]+)"/);
    assert(card && existsSync(join(root,new URL(card[1]).pathname)),p+' social preview');
    assert(!/<script\b[^>]*\bsrc\s*=/i.test(html),p+' unexpected script dependency');
    assert(!html.includes('<!--training-->'));
    assert(!html.includes('<!--figure-->'));
    assert(!html.includes('<!--replay-->'));
    assert(!html.includes('undefined</'));
  }
});
test('Every internal link, fragment and asset resolves',()=>{
 for(const f of pages){
   const src=get(f);
   for(const m of src.matchAll(/(?:href|src)="([^"]+)"/g)){
     const u=new URL(m[1],host+loc(f));
     if(u.origin!==host) continue;
     const file=decodeURIComponent(u.pathname).slice(1)+(u.pathname.endsWith('/')?'index.html':'');
     assert(existsSync(join(root,file)),f+' -> '+m[1]);
     if(u.hash && file.endsWith('.html'))assert(get(file).includes('id="'+u.hash.slice(1)+'"'),f+' -> '+m[1]);
   }
 }
});
test('RSS, sitemap and draft filtering match the published articles',()=>{
 assert.equal((feed.match(/<item>/g)||[]).length,articles.length);
 for(const article of articles){
   const path=loc(article);
   assert(feed.includes(host+path),path);
   assert(map.includes('<loc>'+host+path+'</loc>'));
   assert(!/^draft: true$/m.test(readFileSync('src'+path.slice(0,-1)+'.md','utf8')));
 }
 assert(!map.includes('/404'));
});
test('The data table and all exported means match their observations',()=>{
 const rows=get('voxtral.csv').trim().split(/\r?\n/).slice(1);
 assert.equal(rows.length,10);
 const html=get('notes/fp8-voxtral/index.html');
 const keys=new Set();
 for(const row of rows){
   const [n,k,a,b,c,avg,url]=row.split(',');
   assert.equal(((Number(a)+Number(b)+Number(c))/3).toFixed(2),avg);
   assert(url.startsWith('https://github.com/Hyunnicolou/fp8-kv-audio-llm/'));
   assert(html.includes('>'+avg+'</td>'));
   keys.add(n+'/'+k);
 }
 assert.equal(keys.size,10);
});
test('The article examples are readable without executing client-side code',()=>{
 assert(get('notes/voice-interruptions/index.html').includes('400 ms'));
  assert(get('notes/voice-interruptions/index.html').includes('A returns and ends at 140 ms.'));
  assert.equal(get('packet-replay.csv').trim().split('\n').length,31);
 assert(get('notes/feedback-control/index.html').includes('8/8'));
 assert(get('notes/citation-test/index.html').includes('<summary>'));
 assert(get('notes/fp8-voxtral/index.html').includes('<table>'));
 assert(get('index.html').includes('id="illustration"'));
 assert(existsSync(join(root,'.nojekyll')));
});
