import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read = name => readFileSync('docs/' + name, 'utf8');
const origin = 'https://hyunnicolou.github.io';
const loader = /<script\b[^>]*\bdata-readership\b[^>]*>([\s\S]*?)<\/script>/g;
const samples = [...read('index.html').matchAll(loader)];
const load = samples[0]?.[1];

test('Only canonical production pages include the same guarded analytics loader', () => {
  assert.equal(samples.length, 1);
  const pages = readdirSync('docs', {recursive:true}).filter(x => x.endsWith('.html'));
  assert(pages.includes('privacy/index.html') && pages.includes('404.html'));
  for (const page of pages) {
    const html = read(page);
    assert(html.includes('href="/privacy/"'), page);
    assert(html.includes('name="referrer" content="strict-origin"'), page);
    const enabled = !['privacy/index.html', '404.html'].includes(page);
    assert.deepEqual([...html.matchAll(loader)].map(m=>m[1]), enabled ? [load] : [], page);
    assert.equal((html.match(/static\.cloudflareinsights\.com/g) || []).length, Number(enabled), page);
    // Every other inline script remains first-party. No parser-blocking remote dependency.
    assert(!/<script\b[^>]*\bsrc\s*=/i.test(html));
    const rest = html.replace(loader, '');
    assert(!/createElement\(['"]script['"]\)|\bdata-cf-beacon\b|googletagmanager\.com|google-analytics\.com/.test(rest), page);
  }
  assert(!/localStorage|sessionStorage|cookie|document\.title|innerText|sendBeacon|fetch\(|XMLHttpRequest/.test(load));
  assert(read('sitemap.xml').includes(origin + '/privacy/'));
  assert(!read('rss.xml').includes('beacon.min.js'));
});

function visit({url=origin+'/', canonical=origin+'/', referrer='', navigator={}, frame=false, dnt, prerender=false}={}) {
  const inserted=[];
  const self={};
  let activate;
  const env = {
    navigator, location:new URL(url), URL,
    window:{self,top:frame?{}:self,doNotTrack:dnt},
    document:{
      referrer, prerendering:prerender,
      addEventListener(type, fn, options) {
        assert.equal(type, 'prerenderingchange');
        assert.equal(options.once, true);
        activate=fn;
      },
      querySelector(s){
        if(s==='link[rel="canonical"]') return canonical && {href:canonical};
        assert.equal(s,'script[data-cf-beacon]');
        return inserted[0];
      },
      createElement(s){assert.equal(s,'script');return {dataset:{}};},
      body:{appendChild(script){inserted.push(script);}}
    },
  };
  runInNewContext(load, env);
  if(prerender){assert.equal(inserted.length,0);activate();}
  runInNewContext(load, env);
  return inserted;
}

test('One Cloudflare module per eligible document, even after prerender or a repeated initialization', () => {
  for (const opts of [{}, {prerender:true}, {referrer:'https://github.com/'}, {referrer:origin+'/'},
    {url:origin+'/notes/full-duplex-speech/#mixture',canonical:origin+'/notes/full-duplex-speech/'}]) {
    const nodes=visit(opts);
    assert.equal(nodes.length,1);
    const [s]=nodes;
    assert.equal(s.src,'https://static.cloudflareinsights.com/beacon.min.js');
    assert.equal(s.type,'module');
    assert.equal(s.referrerPolicy,'strict-origin');
    assert.equal(s.async,true);
    assert.deepEqual(JSON.parse(s.dataset.cfBeacon),{token:'3c36445f13b4492aae64b61d442bb98f',spa:false});
  }
});

test('Opt-outs, embedded copies, previews and sensitive URLs create no external request', () => {
  for(const opts of [{navigator:{globalPrivacyControl:true}}, {navigator:{doNotTrack:'1'}},
    {dnt:'yes'}, {frame:true}, {url:'https://preview.example.org/', canonical:'https://preview.example.org/'},
    {url:origin+'/?reader=example'}, {url:origin+'/not-a-page/'}, {canonical:null},
    {referrer:'https://example.org/details/'}, {referrer:'https://example.org/?reader=abc'},
    {referrer:'not a URL'}, {referrer:'file:invalid'}, {referrer:origin+'/notes/something/'}]) {
      assert.equal(visit(opts).length,0,JSON.stringify(opts));
  }
});
