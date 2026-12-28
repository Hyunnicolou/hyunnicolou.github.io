import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stations,report,tours,introduction} from '../src/lib/lab-guide.mjs';
import {diagrams,edges,diagram} from '../src/lib/lab-drawing.mjs';

const get=file=>readFileSync('docs/'+file,'utf8');
const article=get(report.slice(1)+'index.html'), standalone=get('factor-lab/index.html');
const graph = Object.keys(stations);
const reaches=(from,to)=>{
  const seen=new Set([from]);
  for(const node of seen){
    for(const e of edges)if(e.from===node)seen.add(e.to);
  }
  return seen.has(to);
};

test('A single public guide backs the article and standalone diagram. All destinations resolve',()=>{
  assert.equal(graph.length,20);
  for(const where of ['index.html','research/index.html'])assert(get(where).includes('href="/factor-lab/"'));
  assert(get('sitemap.xml').includes('<loc>https://hyunnicolou.github.io/factor-lab/</loc>'));
  assert(!get('rss.xml').includes('fl-station'));
  for(const page of [article,standalone]){
    assert.equal((page.match(/id="system-map"/g)||[]).length,1);
    assert(page.includes('href="/factor-lab-map.png"'));
    assert(page.includes('property="og:image" content="https://hyunnicolou.github.io/share/factor-lab.jpg"'));
    assert(page.includes('class="fl-fallback"'));
    assert(page.includes('class="fl-schematic fl-wide"'));
    assert(page.includes('class="fl-schematic fl-narrow"'));
    assert.equal((page.match(/data-station="/g)||[]).length,graph.length*2);
    const ids=[...page.matchAll(/\bid="([\w-]+)"/g)].map(m=>m[1]);
    assert.equal(new Set(ids).size,ids.length);
    for(const [,fragment] of page.matchAll(/url\(#(fl-[\w-]+)\)/g))assert(ids.includes(fragment));
  }
  for(const part of [introduction,...Object.values(stations)]){
    assert(article.includes('id="'+part.section+'"'));
    assert(part.body.length>90&&part.input&&part.output);
  }
  assert(article.includes('href="/factor-lab/"') && standalone.includes('href="'+report+'"'));
  const image=readFileSync('docs/factor-lab-map.png');
  assert(image.readUInt32BE(16)>=3000&&image.readUInt32BE(20)>=2000);
});

test('Every display size draws all decision points, connectors and directional arrows',()=>{
  assert.equal(new Set(edges.map(e=>e.from+'/'+e.to)).size,edges.length);
  for(const [key,layout] of Object.entries(diagrams)){
    const svg=diagram(key,true);
    assert.deepEqual(Object.keys(layout.nodes).sort(),[...graph].sort());
    for(const [name,[x,y,size]] of Object.entries(layout.nodes)){
      assert(x>size/2 && x+size/2<layout.w && y>size/2 && y+size/2+18<layout.h,name);
      assert(svg.includes('id="fl-art-'+name+'"'));
      assert(svg.includes('data-station="'+name+'"'));
    }
    for(const edge of edges){
      assert(stations[edge.from]&&stations[edge.to]);
      assert(edge[key].startsWith('M'));
      assert(svg.includes('d="'+edge[key]+'"'));
      assert(svg.includes('marker-end="url(#fl-'+key+'-'+edge.group+')"'));
    }
    assert(!/undefined|NaN/.test(svg));
  }
});

test('The public graph preserves both account branches, reuse, audit, recovery and one-way validation',()=>{
  const out = name=>edges.filter(e=>e.from===name).map(e=>e.to).sort();
  const inc = name=>edges.filter(e=>e.to===name).map(e=>e.from).sort();
  for(const key of graph)assert(reaches('planner',key)||key==='data',key);
  assert.deepEqual(inc('compare'),['alternative','reference']);
  assert.deepEqual(inc('compiler'),['edit','explore','proposed']);
  assert.deepEqual(inc('screen'),['compiler','data']);
  assert.deepEqual(out('audit'),['record']);
  assert.deepEqual(out('admission'),['memory','queue']);
  assert.deepEqual(out('retry'),['queue']);
  assert(out('queue').includes('retry'));
  assert(reaches('record','planner'));
  assert.deepEqual(out('freeze'),['verify']);
  assert.deepEqual(out('verify'),['verdict']);
  assert.deepEqual(out('verdict'),[]);
  assert.deepEqual(inc('freeze'),['record']);
  for(const check of ['freeze','verify','verdict']){
    for(const open of graph.filter(k=>stations[k].group!=='check'))assert(!reaches(check,open));
  }
});

test('Illustrative walkthroughs remain bounded and the two observed engineering checks stay distinct',()=>{
  assert.deepEqual(Object.keys(tours),['experiment','reuse','recovery','validation']);
  for(const tour of Object.values(tours)){
    assert(tour.label && tour.steps.length>=4);
    for(const {nodes,title,copy} of tour.steps){
      assert(nodes.length&&nodes.every(id=>stations[id]));
      assert.equal(nodes.length,new Set(nodes).size);
      assert(title.length>4 && copy.length>78);
    }
  }
  const parts=name=>tours[name].steps.flatMap(step=>step.nodes);
  assert.deepEqual(parts('validation'),['record','freeze','verify','verdict']);
  assert(!parts('reuse').some(s=>['queue','compiler','reference','alternative','screen','compare'].includes(s)));
  assert.deepEqual(parts('recovery').slice(0,3),['queue','retry','queue']);
  assert(tours.experiment.steps.some(s=>s.nodes.join('/')==='reference/alternative'));
  assert(tours.reuse.steps.at(-1).copy.includes('40 tasks covered 38 distinct comparisons. Eleven'));
  assert(tours.recovery.steps.some(s=>s.copy.includes('five interrupted tasks')));
});

test('The player only touches the diagram and the URL fragment, and ships without research executables',()=>{
  const player=readFileSync('src/lib/lab-player.js','utf8').trim();
  assert(article.includes(player)&&standalone.includes(player));
  assert(!get('notes/fp8-sweep/index.html').includes('fl-schematic'));
  assert(!get('index.html').includes(player));
  assert(!/(?:fetch|sendBeacon|WebSocket|XMLHttpRequest|localStorage|sessionStorage|postMessage|innerHTML|\beval\b|document\.cookie)/.test(player));
  const figure=standalone.split('<figure id="system-map"')[1].split('</figure>')[0];
  assert(!/<(?:script|iframe|form|object|embed|pre|code)\b|href="(?:https?:|[^"]+\.(?:csv|zip|json|py|ipynb))/i.test(figure));
  assert(player.includes('prefers-reduced-motion') && player.includes('visibilitychange'));
});
