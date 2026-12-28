import {fp8 as d, type Key} from './fp8';

type Track = {name:string; value:number; text:string; max:number; warm?:boolean};
type Panel = {
  label:string;
  headline:string;
  detail:string;
  bars?:Track[];
  header?:string[];
  rows?:string[][];
  segments?:[number,number];
};
type Figure = {title:string; method:string; panels:Panel[]; initial?:number};
const mean=(a:number[])=>a.reduce((s,x)=>s+x,0)/a.length;
const median=(a:number[])=>[...a].sort((x,y)=>x-y)[Math.floor(a.length/2)];
const f=(x:number,places=3)=>x.toFixed(places).replace('-','−');
const signed=(x:number,places=3)=>(x>0?'+':'')+f(x,places);
const fmt=(x:number)=>x.toLocaleString('en-US');
const codes=['B1024','F1024','B2048'];
const modes:Record<string,string>={B1024:'BF16 · 1 GiB',F1024:'FP8 · 1 GiB',B2048:'BF16 · 2 GiB',F512:'FP8 · ½ GiB',B4096:'BF16 · 4 GiB',F4096:'FP8 · 4 GiB'};

function sweep():Figure {
  return {title:'A closer look at each run',method:'H100 · 100 short clips · completed requests per second. Choose the number of clients.',initial:4,
    panels:d.h100.sweep.map(({clients,bf16,fp8})=>{
      const max=Math.ceil(Math.max(...bf16,...fp8));
      const change=(mean(fp8)/mean(bf16)-1)*100;
      return {label:String(clients),headline:'FP8 averaged '+f(Math.abs(change),1)+'% fewer requests per second.',
        bars:[bf16,fp8].flatMap((v,j)=>v.map((value,i)=>({name:['BF16','FP8'][j]+' · run '+(i+1),text:f(value,2),value,max,warm:j===1}))),
        detail:'Means of the displayed runs: '+f(mean(bf16),2)+' with BF16 and '+f(mean(fp8),2)+' with FP8. Bars start at zero. The scale adjusts to the selected load.'};
    })};
}
function load():Figure {
  type Run=typeof d.load.runs[number];
  const columns:[string,string,string,(r:Run)=>number,string,number][]=[
    ['First token','Seconds to the first token at p95','The p95 first exceeds eight seconds at a burst of four for BF16 and eight for FP8.',r=>r.ttft95,'At a burst size of eight, the FP8 median initial wait at p95 was only 0.344 seconds.',3],
    ['Passes','Requests passing all three conditions','FP8 keeps 62 passes through a burst size of four.',r=>r.passCount,'Each setting processed 64 requests. Two reached the length limit in every pass.',0],
    ['Passes/s','Passing requests per second','The highest FP8 pass rate occurs at eight.',r=>r.passCount/r.passSeconds,'I divide by the time for the whole list, including requests that failed, before taking the median.',4],
    ['Elapsed','Seconds for all 64 requests','The largest FP8 burst finishes the list first.',r=>r.passSeconds,'A pass through the list ends when every request has returned, including capped generations.',1]
  ];
  const sizes=Array.from(new Set(d.load.runs.map(x=>x.burst)));
  return {title:'Choose the quantity to optimize',method:'A100 · 1 GiB per cache · median across three passes. Burst size is the number submitted together.',
    panels:columns.map(([label,unit,headline,measure,explain,digits])=>({
      label,headline,header:['Burst','BF16','FP8'],detail:unit+'. '+explain,
      rows:sizes.map(n=>[String(n),...['B','F'].map(m=>f(median(d.load.runs.filter(x=>x.burst===n&&x.format===m).map(measure)),digits))])
    }))};
}
function capacity():Figure {
  const rows=['B1024','F512','B2048','F1024','B4096','F4096'];
  const fixed=d.capacity.fixed.filter(x=>x.duration===180);
  const panels:Panel[]=[60,180,300].map((duration,i)=>{
    const data=d.capacity.natural.filter(x=>x.duration===duration&&x.round==='repeat');
    return {label:duration/60+' min',headline:[
      'All six settings pass all 18 clips.',
      'Cache capacity predicts which calls wait.',
      'A short queue can still leave a long delay before text.'
    ][i],header:['Pool','Wait','TTFT','Total'],
      rows:rows.map(id=>{const r=data.find(x=>x.mode===id)!;
        return [modes[id],f(r.wait95),f(r.ttft95),f(r.elapsed,2)];}),
      detail:fmt(data[0].inputBlocks!)+' input blocks per burst. Wait and time to first token are p95 seconds over 18 clips. Total adds three six-request call durations in seconds. The first two rows have 546 blocks each, the next two have 1,092 each.'};
  });
  panels.push({label:'Fixed output',headline:'Keep the three-minute inputs. Stop every request at 64 tokens.',
    header:['Pool','Blocks','Wait','TTFT'],
    rows:rows.slice(0,4).map(m=>{const r=fixed.find(v=>v.mode===m)!;
      return [modes[m],fmt(r.blocks),f(median(r.waitByDevice)),f(median(r.ttftByDevice))];}),
    detail:'Separate forced-length run. Each of three devices processed all 18 clips. Entries are medians of device p95 values in seconds. No transcript scores.'});
  return {title:'Hold bytes fixed or match the block count',method:'A100 · six requests at once. Choose a nominal clip length or the fixed-output control.',panels,initial:1};
}
function firstToken():Figure {
  const group=d.mixed.bursts.filter(v=>v.tier==='M');
  return {title:'Three middle-demand bursts',method:'Six clips each · wait, time to first token and total elapsed in seconds.',initial:2,
    panels:['1','2','3'].map((c,i)=>{
      const a=group.filter(x=>x.burst===c);
      return {label:['639 A','639 B','709'][i]+' blocks',headline:[
        'The wait shrank. The call took 0.11 seconds longer.',
        'Both larger pools reduced the wait and finished sooner.',
        'The smaller pool began quickly, then stalled before text.'
      ][i],header:['Pool','Wait','TTFT','Total'],rows:codes.map(m=>{
        const v=a.find(q=>q.mode===m)!;
        return [modes[m],f(v.wait95),f(v.ttft95),f(v.elapsed,2)];}),
        detail:'Wait and TTFT are separate p95 values. '+(i===2?'Two of six BF16 requests at 1 GiB spent more than eight seconds between first scheduling and first token.':'The two 639-block bursts use different recordings. Total is the time until the last request returns.')};
    })};
}
function attention():Figure {
  const {voxtral:v,qwen2_audio:q}=d.attention.crossover12x3;
  const gap=v[1]-q[0];
  const changes=[v[1]-v[0],q[1]-q[0]];
  return {title:'Walk between opposite corners of the table',method:'Relative output deviation · share of the observed diagonal gap. Choose which quantity to change first.',
    panels:changes.map((delta,i)=>{
      const share=delta/gap*100;
      const other=gap-delta;
      return {label:['Activations first','Base first'][i],
        headline:'The rotation change accounts for '+f(share,1)+'% along this path.',
        segments:[share,100-share] as [number,number],
        header:['Step','Drift','Change'],
        rows:[['Qwen2 · 10⁴',f(q[0],6),'—'],
          i?['Qwen2 · 10⁸',f(q[1],6),signed(delta,6)]:['Voxtral · 10⁴',f(v[0],6),signed(other,6)],
          ['Voxtral · 10⁸',f(v[1],6),signed(i?other:delta,6)]],
        detail:'I change the rotation base on '+(i?'Qwen2-Audio':'Voxtral')+' activations. '+f(delta,6)+' ÷ '+f(gap,6)+' = '+f(share,1)+'%. Both paths have the same endpoints.'};
    })};
}
function keys():Figure {
  const {layers}=d.protection.matched;
  const choices=['All E4M3','High','Low','Fixed draw'];
  const panels:Panel[]=layers.map((r,i)=>({
    label:'Layer '+r.layer,headline:[
      'High frequencies win on all eight inputs.',
      'Low frequencies and the fixed draw split the wins.',
      'The fixed draw wins on every input.'
    ][i],
    bars:r.means.map((value,k)=>({name:choices[k],value,max:r.means[0],text:f(value,7),warm:k===0})),
    detail:'Mean RMSE over eight recordings. A shorter bar means less error. Each view uses the all-E4M3 key at that layer as the full bar.'
  }));
  panels.push({label:'Win counts',headline:'The best choice depends on the layer.',
    header:['Layer',...choices.slice(1)],rows:[...layers.map(v=>[String(v.layer),...v.wins.map(String)]),
      ['Total',...[0,1,2].map(k=>String(layers.reduce((sum,x)=>sum+x.wins[k],0)))]],
    detail:'Each column restores 16 pairs at the same 160-byte key budget. These are 24 layer comparisons on eight shared recordings.'});
  return {title:'Which 16 pairs should stay in BF16?',method:'Voxtral · key-only numerical control. The same random draw is used at every layer.',panels,initial:3};
}
function calibration():Figure {
  return {title:'What cancels out in the corpus score?',method:'Voxtral · E4M3 keys and values · calibrated scales compared with unit scales.',
    panels:d.calibration.arms.filter(x=>x.component==='kv').map(v=>({
      label:'test-'+v.split,
      headline:v.unit===v.calibrated?'The total stays at '+fmt(v.unit)+' edits.':fmt(v.unit-v.calibrated)+' fewer edits over '+fmt(v.words)+' reference words.',
      bars:[{name:'Edits saved',value:v.avoided,text:String(v.avoided),max:110},
            {name:'Edits added',value:v.extra,text:String(v.extra),max:110,warm:true}],
      header:['Fewer edits','More edits','Tied, text changed'],
      rows:[[String(v.fewerEdits),String(v.moreEdits),String(v.textsChanged-v.fewerEdits-v.moreEdits)]],
      detail:'The row counts recordings among '+fmt(v.textsChanged)+' changed transcripts. The bars count word edits. WER change: '+signed(100*(v.calibrated-v.unit)/v.words)+' percentage points.'
    }))};
}
function scoring():Figure {
  const all=d.scoring.rows;
  return {title:'Change only the scoring rule',method:'Qwen2-Audio Instruct · error rates in percent. Differences in percentage points, FP8 minus BF16.',
    panels:['asReturned','prefix','quotes'].map((rule,i)=>{
      const rows=all.filter(r=>r.rule===rule);
      return {label:['Keep framing','Trim prefixes','Trim quotes too'][i],
        headline:['FP8 has more edits on both splits.','The estimate changes sign on both splits.','The clean split is now five edits apart.'][i],
        header:['Test split','BF16','FP8','Change'],
        rows:rows.map(t=>[t.split,f(t.bf/t.words*100),f(t.fp/t.words*100),signed((t.fp-t.bf)/t.words*100)]),
        detail:'Paired speaker intervals for the change: '+rows.map(t=>t.split+' ['+t.ciPP.map(v=>signed(v)).join(', ')+']').join(', ')+'. The two trimming rules are post hoc checks.'};
    })};
}
function tails():Figure {
  const a=d.tails;
  return {title:'Change the denominator',method:'Voxtral · initial A100 run. Choose a subset of the same 54 clips.',
    panels:[a.all,a.stopped,a.capped].map((v,i)=>({
      label:['All 54','52 stopped','2 capped'][i],
      headline:fmt(v.words)+' reference words. '+signed(100*(v.errors[1]-v.errors[0])/v.words,4)+' percentage points.',
      header:['Word edits','BF16','FP8'],
      rows:[...(['S','D','I','errors'] as const).map((k,j)=>[['Substitutions','Deletions','Insertions','Total'][j],...v[k].map(fmt)]),
            ['WER',...v.errors.map(e=>f(e*100/v.words,3)+'%')]],
      detail:['The primary comparison includes both length-limit failures.','A sensitivity check on recordings where both formats stopped on their own.','The insertion count alone exceeds the reference length.'][i]
    }))};
}
const charts:Record<Key,()=>Figure>={sweep,load,capacity,'first-token':firstToken,attention,keys,calibration,scoring,tails};
export const fp8Figure=(k:Key)=>charts[k]();
