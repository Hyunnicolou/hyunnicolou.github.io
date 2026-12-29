import {series,sub,frame,mean,median,fmt,pct,pp,signed,count,note,cap,strip,matrix,bars,hit,plate,art,arrow,label,plotPath,process as device,A,B,I,M,P} from './format.mjs';
import {icon,path,box,each,circle} from './plates.mjs';

const lesson=(id,tab,q,key,src,...args)=>series(id,tab,q,'fp8-'+key,src,...args);
const formats={B1024:'BF16 · 1 GiB',F512:'FP8 · ½ GiB',B2048:'BF16 · 2 GiB',F1024:'FP8 · 1 GiB'};
const time=v=>fmt(v,3)+' s';
const bounds=x=>'95% interval from '+signed(x[0],3)+' to '+signed(x[1],3)+' pp.';
const splits=sub('corpus','Speech',[['clean','Clean'],['other','Other']]);
export function fp8(d){
  function capacity(minutes,metric){
    const rows=d.capacity.natural.filter(x=>x.round==='repeat' && x.duration===60*minutes);
    const [b,f,bb]=['B1024','F1024','B2048'].map(m=>rows.find(r=>r.mode===m));
    const demand=b.inputBlocks,vs=metric==='wait'?'wait95':'ttft95';
    const lane=(r,y,c,small=false)=>{
      const x=small?89:161,length=small?219:345,ht=small?20:25;
      const w=length*r.blocks/1620,h=length*demand/1620;
      const fits=r.blocks>=demand;
      return label(x,y-10,formats[r.mode],small?15:17,I,600,'start')+
        label(x+length+6,y-10,count(r.blocks)+' blocks',small?14:16,I,500,'end')+
        box(x,y,w,ht,2,P,c,1.6)+box(x,y,Math.min(h,w),ht,1,c,'none')+
        (h>w?box(x+w,y,h-w,ht,0,'url(#gr-hatch)',c,1):'')+
        each(5,i=>path(`M${x+(i+1)*h/6} ${y+1}v${ht-2}`,'white',1.6))+
        path(`M${x+w} ${y-3}v${ht+6}`,I,2.5)+label(small?362:626,y+ht*.78,fits?'Fits':'Over',small?15:19,fits?A:B,600,'end');
    };
    const caption='Six prompts need '+count(demand)+' blocks';
    const graphic=plate([183,icon('chip',2,19,137)+lane(b,36,B)+lane(f,116,A)+
      label(165,173,caption,18,I,600,'start')],
      [151,icon('chip',0,23,80)+lane(b,30,B,true)+lane(f,95,A,true)+label(183,146,caption,16,I,600)],
      'Demand '+demand+' blocks. One GiB holds '+b.blocks+' with BF16 and '+f.blocks+' with FP8. Dark ticks mark capacity.');
    const tableRows=Object.keys(formats).map(k=>rows.find(r=>r.mode===k));
    return frame(graphic+matrix(['KV pool','Blocks','Wait','1st token'],tableRows.map(r=>[formats[r.mode],count(r.blocks),time(r.wait95),time(r.ttft95)]),3,'',metric==='wait'?2:3,['','','wait','token'])+
      note('18 clips in three bursts of six. Dark ticks mark capacity. Hatching shows the excess. Both times are 95th percentiles.'),
      time(f[vs]),'FP8 at 1 GiB · '+(metric==='wait'?'p95 initial wait':'p95 time to first token'),
      `BF16 at 1 GiB took ${time(b[vs])}. Double its memory to match the FP8 block count and the figure becomes ${time(bb[vs])}. `+
      (minutes==='3'?'The matched pools give nearly the same result.':minutes==='1'?'All six prompts fit even in the smaller pool.':'The six inputs exceed both pools. A quick first scheduling decision can still leave a long wait for text.'),
      'These timings use A100s. They do not measure the throughput of the short H100 clips. The repeat reuses the recordings.');
  }
  function sweep(key){
    const all=d.h100.sweep,r=all.find(x=>x.clients===+key),i=all.indexOf(r),bf=mean(r.bf16),fp=mean(r.fp8);
    const chart=small=>{
      const start=small?34:61,w=small?310:542,x=j=>start+w*j/(all.length-1),y=n=>172-146*n/14;
      const curve=(which,colour)=>{
        const ys=all.map(x=>mean(x[which]));
        return path(plotPath(ys,start,26,w,146,0,14),colour,2.8,'none',which==='bf16'?'stroke-dasharray="7 4"':'')+
          ys.map((v,j)=>circle(x(j),y(v),i===j?5.4:3,i===j?colour:'white',colour,2)).join('');
      };
      return [0,4,8,12].map(n=>label(start-11,y(n)+5,n,16,I,500,'end')+path(`M${start-6} ${y(n)}h${w+18}`,'#d7e0eb',1)).join('')+
        path(`M${x(i)} 19v153`,M,1.6,'none','stroke-dasharray="4 4"')+curve('bf16',I)+curve('fp8',A)+
        all.map((x0,j)=>label(x(j),195,x0.clients,16,i===j?A:I,i===j?700:400)).join('')+label(start+w/2,217,'Concurrent clients',15)+
        all.map((o,j)=>hit(0,o.clients,x(j)-(small?20:30),14,small?40:60,185)).join('');
    };
    return frame(cap('Completed requests per second · mean of three runs')+
      plate([224,chart(false)],[224,chart(true)],
      'BF16 in navy and FP8 in blue at five measured concurrency settings.')+
      strip([['BF16',fmt(bf)],['FP8',fmt(fp)],['Sequence limit',d.h100.maxSequences]])+note('Voxtral · 100 short clips. The points are equally spaced test settings. The lines only connect observed means.'),
      signed((fp/bf-1)*100,1)+'%','FP8 throughput relative to BF16',
      'The dashed line shows BF16 and the solid line shows FP8. Even with more clients, the scheduler could process at most four sequences per step. More cache slots at startup gave no throughput advantage in this sweep.',
      'These means use the rounded public runs. The sweep cannot identify a single bottleneck or predict long-audio performance.');
  }
  function load(n){
    const stats=['B','F'].map(m=>{
      const runs=d.load.runs.filter(x=>x.format===m&&x.burst===+n);
      return ['passCount','passSeconds','ttft95'].map(k=>median(runs.map(r=>r[k])));
    });
    return frame(device('chip','memory',n+' at once','64 requests per pass','One GiB per pool')+
      matrix(['Format','Pass','Elapsed','1st token'],stats.map(([p,s,t],i)=>[i?'FP8':'BF16',p+' / 64',fmt(s,1)+' s',time(t)]),1)+
      note('Median of three passes per setting. The last column is the median of the three p95 values. Four requests repeat recordings.'),
      stats[1][0]+' / 64','FP8 requests satisfying the full rule',
      'A pass requires a natural stop, first token within eight seconds and mean spacing of at most 40 ms per request. Finishing the entire list quickly can conflict with serving each recording promptly.',
      'The arrivals are offline bursts. There is no deadline on the last token in this score.');
  }
  function token(id){
    const rows=['B1024','F1024','B2048'].map(m=>d.mixed.bursts.find(x=>x.tier==='M'&&x.burst===id&&x.mode===m));
    const x=rows[0];
    return frame(bars([['Initial wait',x.wait95,time(x.wait95),'slate'],['After scheduling',x.post95,time(x.post95),'warm'],['First token',x.ttft95,time(x.ttft95)]],12,'BF16 · 1 GiB · p95 intervals in seconds')+
      matrix(['KV pool','Wait','After','1st token'],rows.map(r=>[formats[r.mode],fmt(r.wait95),fmt(r.post95),fmt(r.ttft95)]),0)+
      note('Each percentile is computed from its own request intervals. The three p95 values do not add up.'),
      time(x.ttft95),'BF16 time to first token at p95',
      `The six prompts use ${x.inputBlocks} input blocks. The small pool holds 546. `+(id==='3'?'I predicted a long queue. Most of the delay instead came after work started.':'In this burst, increasing the pool shortens the initial wait as predicted. Try burst 3 to see where the prediction fails.'),
      'Each burst contains six clips. The timestamps locate a delay without identifying which kernel or scheduling decision caused it.');
  }
  function rotation(order){
    const [a,b]=d.attention.crossover12x3.qwen2_audio,[c,e]=d.attention.crossover12x3.voxtral,first=order==='base',diff=first?b-a:e-c;
    const at=(x,y,v,on)=>box(x-69,y-23,138,46,4,on?P:'#f6f8fb',on?A:M,on?2:1)+label(x,y+7,fmt(v,6),20,on?A:I,600);
    const compact=(x,y,v,on)=>box(x-48,y-17,96,34,4,on?P:'#f6f8fb',on?A:M,on?2:1)+label(x,y+5,fmt(v,6),15,on?A:I,600);
    return frame(plate([208,label(213,24,'Base 10⁴',18,I,600)+label(537,24,'Base 10⁸',18,I,600)+
      label(9,76,'Qwen2-Audio',17,I,600,'start')+label(9,180,'Voxtral',17,I,600,'start')+
      path('M213 72H537V172H213Z','#c7d5e5',2)+
      arrow(292,458,first?72:172)+path('M'+(first?537:213)+' 99v45m-5-6 5 6 5-6',A,2.7)+
      at(213,72,a,true)+at(537,72,b,first)+at(213,172,c,!first)+at(537,172,e,true)],
      [163,label(140,18,'Base 10⁴',15,I,600)+label(311,18,'Base 10⁸',15,I,600)+
        label(2,50,'Qwen2-',14,I,500,'start')+label(2,69,'Audio',14,I,500,'start')+label(2,138,'Voxtral',14,I,500,'start')+
        path('M140 54H311V134H140Z','#c7d5e5',2)+arrow(198,253,first?54:134)+path('M'+(first?311:140)+' 79v31m-5-6 5 6 5-6',A,2.7)+
        compact(140,54,a,true)+compact(311,54,b,first)+compact(140,134,c,!first)+compact(311,134,e,true)],
      'A two by two crossover. The selected path changes '+(first?'rotation base':'activations')+' first.')+
      strip([['Diagonal gap',fmt(e-a,6)],['Base effect',fmt(diff,6)],['Interaction',fmt((e-c)-(b-a),6)]])+
      note('Mean attention error across 12 inputs × 3 layer indices per cell. Arrows trace the selected order.'),
      pct(diff/(e-a),1),'Share of the diagonal gap assigned to the rotary base',
      'Both routes join the same two corners. Changing the order assigns the interaction to a different step. A single attribution percentage would hide that dependence.',
      'This diagnostic reuses captured activations. It says nothing directly about word error rate.');
  }
  function keys(layer){
    const q=d.protection.matched,here=q.layers.find(l=>l.layer===+layer),best=here.means.indexOf(Math.min(...here.means));
    const names=['All FP8','High frequency','Low frequency','Fixed random'];
    return frame(cap('Mean attention error · lower is better')+
      bars(here.means.map((v,i)=>[names[i],v,fmt(v,7),i===best?'':'slate']),Math.max(...here.means))+
      matrix(['Mixed keys','Bytes','Wins'],here.wins.map((w,i)=>[names[i+1],q.kBytes[i+1],w+' / '+q.nPerLayer]),best-1)+
      note('The all-FP8 reference uses 128 bytes. The three mixed keys each use 160. The horizontal scale follows the selected layer.'),
      names[best],'Smallest average error at layer '+layer,
      'Holding the byte budget fixed changes the question. The high-frequency choice wins at layer 0. At layer 29, one fixed random selection wins all eight comparisons.',
      'One fixed random subset and eight recordings cannot establish a universal ordering. This is a local precision test.');
  }
  function calibration(split,k){
    const r=d.calibration.arms.find(v=>v.component===k&&v.split===split);
    const change=(r.calibrated-r.unit)/r.words;
    return frame(device('memory','ledger',r.textsChanged+' texts changed','Voxtral · '+count(r.clips)+' clips',count(r.words)+' reference words')+
      bars([['Edits avoided',r.avoided,String(r.avoided)],['Edits added',r.extra,String(r.extra),'warm']],Math.max(r.avoided,r.extra),'Calibrated scales vs. unit scales')+
      strip([['Unit scales',count(r.unit)],['Calibrated',count(r.calibrated)],['Net edits',signed(r.calibrated-r.unit,0)]]),
      pp(change,3),'Change in word error rate',
      `A transcript can change without moving the aggregate score. In this arm calibration removed ${r.avoided} word edits and introduced ${r.extra}. `+bounds(r.ciPP),
      'The component switch changes which cache tensors were quantized. These comparisons reuse the same speech within a split.');
  }
  function scoring(key){
    const rows=d.scoring.rows.filter(x=>x.rule===key),sum=k=>rows[0][k]+rows[1][k];
    const ch=(sum('fp')-sum('bf'))/sum('words');
    return frame(device('ledger','chip',count(sum('clips'))+' clips','Same Qwen2-Audio outputs','One scoring convention')+
      matrix(['Split','BF16 edits','FP8 edits','Δ WER'],rows.map(r=>[r.split,count(r.bf),count(r.fp),pp((r.fp-r.bf)/r.words,3)]))+
      note('The pooled result weights by reference word count. Each rule uses all 5,559 clips.'),
      pp(ch,3),'Pooled change in word error rate',
      'The model outputs stay fixed. Removing a repeated opening phrase changes the sign of the estimate. Stripping outer apostrophes changes it again in magnitude.',
      'These are retrospective scoring choices. A new comparison should specify normalization before looking at outputs.');
  }
  function tails(k){
    const r=d.tails[k];
    return frame(device('chip','ledger',r.n+' recordings','A100 · initial sample',count(r.words)+' reference words')+
      matrix(['Edits','BF16','FP8'],[['S','Substitutions'],['D','Deletions'],['I','Insertions'],['errors','Total']].map(([key,name])=>[name,...r[key].map(count)]),3)+
      note('All recordings use the initial 1 GiB runs. The two subsets partition those same clips.'),
      pct(r.errors[1]/r.words,2),'FP8 word error rate',
      'Two capped outputs account for thousands of insertions. Keeping them in the primary comparison exposes the failure a caller would face. A rate over 100% is possible because insertions have no upper bound.',
      k==='all'?'Primary comparison including capped output. '+bounds(r.ciPP):'Diagnostic subset only. Filtering by how generation stopped changes the population being scored.');
  }
  return [
    lesson('capacity','Capacity','When does twice the cache help?','capacity','A100 · repeated timings',[sub('dur','Clips',[['1','1 min'],['3','3 min'],['5','5 min']]),sub('metric','Inspect',[['wait','Wait'],['token','First token']])],['3','wait'],capacity,['5','token']),
    lesson('sweep','Throughput','Did more cache finish short clips faster?','sweep','H100 · short sweep',[sub('clients','Clients',d.h100.sweep.map(r=>r.clients))],['32'],sweep,['4']),
    lesson('load','Load','Which requests pass the deadline?','load','A100 · offline bursts',[sub('size','Burst',[1,2,4,8,16,32,64])],['4'],load,['64']),
    lesson('queue','Queue','Where did the first eleven seconds go?','first-token','A100 · mixed lengths',[sub('burst','Middle burst',[1,2,3])],['3'],token,['1']),
    lesson('rotation','Rotation','How much of the gap comes from rotation?','attention','Activation crossover',[sub('route','Change first',[['base','Rotary base'],['activation','Activations']])],['base'],rotation,['activation']),
    lesson('keys','Keys','Which channels deserve the extra bytes?','keys','A100 · matched precision',[sub('layer','Layer',[0,14,29])],['29'],keys,['0']),
    lesson('calibration','Scales','Can a stable error rate hide changed text?','calibration','LibriSpeech · Voxtral',[splits,sub('part','Quantize',[['k','Keys'],['v','Values'],['kv','Both']])],['clean','kv'],calibration,['other','kv']),
    lesson('scoring','Scoring','Can the scorer reverse the result?','scoring','Qwen2-Audio · rescoring',[sub('rule','Score',[['returned','As returned'],['prefix','Trim prefix'],['quotes','Also trim quotes']])],['returned'],k=>scoring(k==='returned'?'asReturned':k),['prefix']),
    lesson('tail','Tails','What changes if capped outputs disappear?','tails','A100 · natural generation',[sub('stop','Clips',[['all','All 54'],['stopped','52 stopped'],['capped','2 capped']])],['all'],tails,['stopped'])
  ];
}
