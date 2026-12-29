import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {pages,base,plan,repo,colabURL} from '../src/lib/decay/index.mjs';
import {controlHTML,display,defaults,summaryHTML} from '../src/lib/decay/figures.mjs';
import {reading} from '../src/lib/decay/reading.mjs';
import {optics} from '../src/lib/decay/optics.mjs';
const read=path=>readFileSync('docs/'+path,'utf8');
const results=JSON.parse(read('data/decay.json'));
const guide=read('decay/index.html');
const index=JSON.parse(read('research-index.json'));
const host='https://hyunnicolou.github.io';
const note=key=>'notes/decay-'+key+'/index.html';
const close=(x,y)=>assert(Math.abs(x-y)<1e-11,`${x} differs from ${y}`);
const label=(v,n=2)=>(+Math.abs(v).toFixed(n)===0?'':v<0?'−':'+')+Math.abs(v).toFixed(n);
function see(key,config) {
  const row=display(key,results,config);
  const html=summaryHTML(row)+row.chart+row.table;
  assert.match(row.table, /^<table><caption>.+<\/caption>/);
  assert(!/NaN|undefined|Infinity|<script|[<>]null[<>]/.test(html),key+' '+JSON.stringify(config));
  assert.match(row.chart,/<svg[^>]+role="img" aria-label="[^"]+"/);
  return row;
}
test('Decision decay is a five-note journal series with source, methods, two-way links and a brief',()=>{
  const item=index.series.find(p=>p.id==='decay');
  assert.equal(item.kind,'journal');
  assert.deepEqual(item.notes,['decay-mechanisms','decay-replay','decay-paths','decay-ranks','decay-alpha']);
  assert.deepEqual(results.chapters,item.notes);
  assert.equal(item.protocol,plan);
  assert.equal(item.repository,repo);
  assert.equal(item.notebook,host+base+'colab.json');
  assert.equal(colabURL,repo.replace('https://github.com/','https://colab.research.google.com/github/').replace('/tree/','/blob/')+'/colab.json');
  assert.equal(item.colab,colabURL);
  assert(read('data/decision-decay/README.md').includes('('+colabURL+')'));
  assert(guide.includes('href="'+colabURL+'"'));
  assert.equal(item.results,host+'/data/decay.json');
  assert(guide.includes('href="'+plan+'"')&&guide.includes('href="'+repo+'"'));
  assert(read('index.html').includes('href="/decay/#evidence"'));
  assert(read('research/index.html').includes('id="decay"'));
  assert(read('notes/rsi-when-to-edit/index.html').includes('href="/notes/decay-replay/"'));
  assert(read('notes/automated-factor-research/index.html').includes('href="/notes/decay-ranks/"'));
  assert(readFileSync('docs/decay-research-brief.pdf').toString('ascii',0,5)==='%PDF-');
  assert(guide.includes('download="decision-decay.ipynb"'));
  for (const [i,p] of pages.entries()){
    const doc=read(note(p.key));
    assert(doc.includes('href="'+colabURL+'"'));
    assert(doc.includes('href="/decay/#'+p.key+'"'));
    assert(guide.includes('id="'+p.key+'"')&&guide.includes('href="/notes/'+p.id+'/"'));
    assert.equal((doc.match(/<section data-plate=/g)||[]).length,1);
    assert(doc.includes('href="/decay/#evidence"')&&doc.includes('href="/data/decay.json"'));
    if(i<4)assert(doc.includes('href="/notes/'+pages[i+1].id+'/"'));
    assert.equal(index.notes.find(n=>n.slug===p.id).series,'decay');
    assert(read('sitemap.xml').includes('/notes/'+p.id+'/'));
    assert(read('rss.xml').includes('/notes/'+p.id+'/'));
    assert(controlHTML(p.key).includes('type="radio"'));
  }
});
test('Every notebook script is the public source. The embedded snapshot matches the eight tables',()=>{
  const book=JSON.parse(read('data/decision-decay/colab.json'));
  assert.equal(book.nbformat,4);
  assert.equal(book.cells.length,33);
  const code=book.cells.filter(c=>c.cell_type==='code');
  for (const c of code){
    assert.equal(c.execution_count,null);
    assert.deepEqual(c.outputs,[]);
    assert(!c.metadata.outputId);
  }
  const files=code.map(c=>c.source.join('')).filter(x=>x.startsWith('%%writefile '));
  const folder='data/decision-decay/';
  assert.deepEqual(files.map(t=>t.split('\n')[0].slice(12)).sort(),readdirSync('docs/'+folder).filter(f=>f.endsWith('.py')).sort());
  for (const f of files){
    const [cmd,...body]=f.split('\n');
    assert.equal(body.join('\n').trimEnd(),read(folder+cmd.slice(12)).trimEnd());
  }
  const saved=code.map(c=>c.source.join('')).find(x=>x.includes('Path("published.json").write_text('));
  const snapshot=JSON.parse(saved.slice(saved.indexOf('write_text(')+12,-2));
  assert.deepEqual(Object.keys(snapshot).sort(),['agent','channels','exposure','margins','panel','paths','prior','stress']);
  for(const [key,summary] of Object.entries(snapshot)){
    assert.deepEqual(summary,results[key]);
    assert.deepEqual(summary,JSON.parse(read(folder+key+'.json')));
  }
  assert(!readdirSync('docs/'+folder).some(p=>/\.csv|trace\.|\.zip|\.log|\.parquet/.test(p)));
});
test('All 204 age, world and restoration combinations match the enumerated edge',()=>{
  const c=results.channels;
  let checked=0;
  for(const [w,name] of c.names.entries())for(const [t,x] of c.worlds[name].entries())for(const reset of [-1,0,1,2]){
    const v=see('mechanisms',{world:String(w),age:String(t),reset:String(reset)});
    const expected=.684*2**(w===reset?0:-t/4);
    close(x.edge,.684*2**(-t/4));
    close(v.means.reduce((a,b)=>a*b),expected);
    const shown=Number(v.text.match(/<strong>([0-9.]+)<\/strong>/)[1]);
    assert(Math.abs(shown-expected)<=0.0005000000001);
    const svg=optics(v.means,v.wi,v.ri);
    assert(!/NaN|Infinity|undefined/.test(svg));
    assert.equal(new Set(Array.from(svg.matchAll(/id="([^"]+)"/g),m=>m[1])).size,5);
    checked++;
  }
  assert.equal(checked,204);
  close(c.dependent.edge,.76);
  close(c.survival[50],.98**50);
});
test('Replay counts reconcile across both assignments, gaps, strata and all four models',()=>{
  const planned=results.agent.models;
  const [main,small]=planned.map(m=>m['0'].all);
  assert.deepEqual([main.n,main.repaired,main.harmed,main.scores.mask.choseA],[768,44,136,0]);
  assert.deepEqual([small.n,small.repaired,small.harmed],[768,240,144]);
  for (const [i,m] of planned.entries()){
    assert.deepEqual(m.lengths,{first:[96],fresh:[96],'0':[138],'4':[230]});
    for (const ticks of ['0','4'])for(const subset of ['all','stable','reversed']){
      const a=m[ticks][subset];
      const view=see('replay',{model:String(i),ticks,subset});
      assert.equal(view.chart.match(/<rect /g).length,a.n);
      assert.equal(a.repaired+a.harmed,a.changed);
      assert.equal(a.repaired-a.harmed,a.scores.mask.correct-a.scores.recorded.correct);
      close((a.repaired-a.harmed)/a.n,a.gap[0]);
      close((a.byAssignment[0][0]+a.byAssignment[1][0])/2,a.gap[0]);
      assert(view.text.includes(label(100*a.gap[0])+' pp'));
    }
  }
  for (const [i,m] of Object.values(results.stress.models).entries()){
    const z=m.original;
    const view=see('replay',{...defaults.replay,model:String(i)});
    assert(view.text.includes(label(100*z.gap[0])+' pp'));
    assert.equal(Object.values(z.maps).reduce((a,b)=>a+b),768);
    close(z.maskMinusFair[0]-z.ownMinusFair[0],z.gap[0]);
    assert.equal(z.repair-z.damage,z.mask-z.recorded);
    assert(view.table.includes('<td>'+z.mask+'</td><td>'+z.validTop.mask+'</td>'));
    assert(view.table.includes('<td>'+z.fresh+'</td><td>'+z.validTop.fresh+'</td>'));
    if(i>=2)assert(view.caption.includes(z.validTop.first+' of 768'));
  }
});
test('Trajectory controls preserve the denominator, including an empty risk set',()=>{
  for(const history of ['own','fresh','mask']){
    let before=512;
    for(const [i,x] of results.paths[history].rounds.entries()){
      const fig=see('paths',{history,turn:String(i+1)});
      assert.equal(x.atRisk,before);
      assert(x.perfect<=before&&x.correct>=x.perfect);
      assert.equal(fig.chart.includes('No survivors'),before===0);
      if (i>0) assert.equal(x.prevRight+x.recovered-x.regressed,x.correct);
      if(history==='fresh')assert.equal(x.correct,240);
      before=x.perfect;
    }
  }
  assert(see('paths',defaults.paths).text.includes('3.71%'));
  assert.equal(results.paths.mask.rounds.at(-1).topAB,21);
});
test('Matched industry gaps, both cost legs and the one-step hold reconcile at every rate',()=>{
  const p=results.panel;
  assert.equal(p.vintage,'202610');
  assert.equal(p.pairs*p.months,313200);
  const u=results.margins.full;
  close(p.blocks['24'][0],(u.repair-u.damage)/313200);
  assert.equal(u.changedButTied,108);
  for (const [period,v] of Object.entries(p.periods)){
    const zero=v.ages[0];
    for (const [age,row] of Object.entries(v.ages)){
      close(zero.credit[0]-row.credit[0],row.creditGap[0]);
      close(row.repairs-row.damage,row.creditGap[0]);
      close(row.won-row.lost,zero.gross-row.gross);
      for(const signal of ['ic','credit'])see('ranks',{period,age,signal});
    }
    for (const [bench,gaps,turn] of [['freshMinusSix',v.ages[6].netGap,v.ages[6].turn],['freshMinusEqual',v.equalGap,v.equal.turn],['freshMinusDrift',v.driftGap,0]]){
      const model=results.exposure.periods[period][bench];
      close(model.mean,gaps[0][0]);
      for (const cost of ['0','10','50']){
        const pane=see('alpha',{period,bench,cost});
        close(gaps[cost][0],model.mean-(zero.turn-turn)*cost/10000);
        assert(pane.text.includes(label(gaps[cost][0]*10000)+' bp'));
        assert(pane.chart.includes(label(model.six.alpha[0]*10000)));
      }
    }
  }
  assert(see('alpha',{...defaults.alpha,bench:'freshMinusDrift'}).text.includes('−2.63 bp'));
  assert(see('alpha',defaults.alpha).text.includes('+7.88 bp'));
});
test('All figures have pre-rendered results and no visitor storage, analytics or background requests in the player',()=>{
  const script=readFileSync('src/lib/decay/play.js','utf8');
  assert(!/fetch\(|WebSocket|XMLHttpRequest|localStorage|sessionStorage|cookie|sendBeacon|eval\(/.test(script));
  for(const p of pages){
    const article=read(note(p.key));
    const snap=display(p.key,results,defaults[p.key]);
    for(const doc of [guide,article]){
      assert(doc.includes(snap.text));
      assert(doc.includes(snap.table));
      assert(doc.includes('aria-label="Reset figure '+p.number+'"'));
    }
  }
});

test('Reading lists link back to all 22 cited papers and each page declares its own share image',()=>{
  const links=new Set();
  for(const {id,key} of pages){
    const article=read(note(key));
    for(const [author,edition,title,link] of reading[key]){
      assert(author&&edition&&title&&link.startsWith('https://'));
      assert(article.includes(link),id+' missing source '+link);
      assert(guide.includes('href="'+link+'"'));
      links.add(link);
    }
    assert(guide.includes('id="reading-'+key+'"'));
  }
  assert.equal(links.size,22);
  for(const {id,key} of [{id:'decay'},...pages]){
    const doc=key?read(note(key)):guide;
    const jpg=readFileSync('docs/share/'+id+'.jpg');
    assert(jpg.length>10000&&jpg[0]===255&&jpg[1]===216);
    assert(doc.includes('property="og:image" content="'+host+'/share/'+id+'.jpg"'));
  }
});

test('Rounded article tables use the same contrasts and intervals as the interactive figures',()=>{
  const noteText=k=>readFileSync('src/notes/decay-'+k+'.md','utf8');
  const printed=(key,fields)=>{
    const row='| '+fields.join(' | ')+' |';
    assert(noteText(key).includes(row),key+' table missing '+row);
  };
  const plain=(v,n)=>v.toFixed(n).replace('-','−');
  const interval=([,lo,hi],unit,n=2)=>'['+plain(lo*unit,n)+', '+plain(hi*unit,n)+']';
  const {panel,paths,agent,exposure}=results;
  const full=panel.periods.full;
  const model=exposure.periods.full.freshMinusSix;
  for(const [k,v] of Object.entries(full.ages)){
    const u=k==='1'?'month':'months';
    printed('ranks',[k+' '+u,plain(v.credit[0]*100,3)+'%',plain(v.ic[0],4)]);
  }
  for(const [k,v] of Object.entries(panel.blocks)){
    printed('ranks',[k+'-month blocks',plain(v[0]*100,3)+' '+interval(v,100,3)]);
  }
  for(const [name,rows] of [
    ['Ranking aged six months',full.ages[6].netGap],
    ['Equal industry weights',full.equalGap],
    ['Previous fresh weights after drift',full.driftGap],
  ]){
    printed('alpha',[name,...[0,10,50].map(cost=>label(rows[cost][0]*10000))]);
  }
  for(const [name,values] of [
    ['Gross monthly mean',full.ages[6].netGap[0]],
    ['Five-factor intercept',model.five.alpha],
    ['Five factors plus momentum',model.six.alpha],
  ]){
    printed('alpha',[name,plain(values[0]*10000,2),interval(values,10000)]);
  }
  for(const period of ['early','late']){
    const band=exposure.periods[period].freshMinusSix.six.alpha;
    assert(noteText('alpha').includes(interval(band,10000)));
  }
  for(const [i,v] of paths.own.rounds.entries())printed('paths',[i+1,v.correct,v.perfect,v.atRisk]);
  for(const [i,m] of agent.models.entries()){
    const x=m[0].all;
    printed('replay',[['1.5B','0.5B'][i],x.scores.recorded.correct,x.scores.mask.correct,x.repaired,x.harmed]);
  }
});
