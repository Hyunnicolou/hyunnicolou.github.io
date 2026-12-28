import {duplexTables} from './duplex.mjs';

type Series=ReturnType<typeof duplexTables>;
type Track={name:string,value:string,start:number,length:number,secondary?:boolean};
type Panel={
  label:string;
  headline:string;
  detail:string;
  tracks?:Track[];
  header?:string[];
  rows?:(string|number)[][];
  selected?:number;
  trace?:string;
};
type Chart={title:string;source:string;panels:Panel[];initial?:number};
const fmt=(n:number)=>n.toLocaleString('en-US');
const title=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1);
const error=(v:number)=>v<1e-10?'≤ 10⁻¹⁰':v.toFixed(3);
const ms=(x:number)=>x+' ms';
const bar=(name:string,value:string,x:number,y:number,max:number,secondary=false):Track=>({
  name,value,start:x/max*100,length:(y-x)/max*100,secondary
});

export function duplexChart(key:string,d:Series=duplexTables()):Chart{
  switch(key){
    case 'loss':{
      const {targets:[n,m],meanLoss:[a,b]}=d.loss.illustration;
      return {title:'How should the two replies share the weight?',source:'Worked example · Fixed predictions',panels:['Per reply','Per target'].map((label,i)=>{
        const w=i===0?0.5:n/(n+m);
        return {label,headline:((w*a)+(1-w)*b).toFixed(2)+' nats on average',
          tracks:[bar('Short reply',Math.round(100*w)+'%',0,w,1),bar('Long reply',Math.round(100*(1-w))+'%',0,1-w,1,true)],
          detail:i===0?'Each reply has half the weight. One short-answer target counts as much as all nine long-answer targets together.':'One target has a tenth of the weight, wherever it appears. The longer answer contributes nine of them.'};
      })};
    }
    case 'selection':
      return {title:'Choose a fit using validation copy scores',source:'Saved checkpoints · One row per objective',
        panels:d.selection.runs.map(r=>({
          label:'Seed '+r.seed,headline:title(r.pick)+' gets '+Math.abs(r.deltaVsCopy)+' fewer '+(r.deltaVsCopy===-1?'answer':'answers')+' right on “opposite” than copy alone',
          header:['Fit','Epoch','Valid.','Copy','Opposite'],
          selected:r.fits.findIndex(f=>f.method===r.pick),
          rows:r.fits.map(f=>[title(f.method),f.epoch,fmt(f.validation),fmt(f.copy),fmt(f.opposite)]),
          detail:'The blue row wins on validation copy (1,247 clips). The final two columns use the same 1,168 held-out clips. The comparison across objectives is retrospective.'
        }))};
    case 'port':{
      const names=['Correct','Marker once','Column index','Visible pads'];
      const titles=['Both rows pass both steps','The long row fails on the second step','The short row starts two positions late','The short row reads two padding keys'];
      const keys=['correct','count_marker_once','physical_index','attend_to_padding'];
      return {title:'Where do the logits first disagree?',initial:1,source:'Saved toy decoder · Maximum absolute error',
        panels:keys.map((k,i)=>{
          const e=d.port.errors[k];
          return {label:names[i],headline:titles[i],header:['Clip','Prefill','After one token'],
            rows:['Long','Short'].map((s,j)=>[s,error(e.prefill[j]),error(e.after_one_token[j])]),
            detail:'The reference is a full, unpadded pass for the same clip. The continuation token is fixed. Each cell covers all 17 output scores.'};
        })};
    }
    case 'latency':{
      const {encode,decode,speech,extraWait}=d.latency.illustration;
      return {title:'When does each listener hear the first sample?',source:'Illustrative schedule · Time from arrival',
        panels:['Encode twice','Reuse','Reuse + wait'].map((label,i)=>{
          const first=(i===2?extraWait:0)+encode+decode+speech;
          const second=first+(i===0?encode:0)+decode;
          return {label,headline:ms((first+second)/2)+' average start time',
            tracks:[bar('Listener A',ms(first),0,first,180),bar('Listener B',ms(second),0,second,180,true)],
            detail:['The second clip waits for the worker to encode and decode the first. Output runs independently.','Only the second request skips encoding. The first request keeps its original schedule.','A 20 ms wait delays both requests. Their average is back where it started, despite the compute saving.'][i]};
        })};
    }
    case 'synthesis':{
      const a=d.synthesis.illustration;
      const duration=a.frameMs*a.framesPerBlock;
      return {title:'Choose when to start the first block',source:'Illustrative stream · Each block lasts 80 ms',panels:a.startMs.map(start=>{
        let end=start,gap=0;
        const tracks=a.readyMs.map((ready,i)=>{
          const begin=Math.max(ready,end);
          gap+=begin-end;
          end=begin+duration;
          return bar('Block '+(i+1),begin+'–'+end+' ms',begin,end,400,i===1);
        });
        return {label:ms(start),headline:gap?ms(gap)+' of silence between blocks':'All three blocks play continuously',tracks,
          detail:'The bars show playback against a common 0–400 ms clock. Blocks become available at 90, 220 and 270 ms.'};
      })};
    }
    case 'roles':{
      const names=['No reference','Exact','80% gain','10 ms late'];
      return {title:'How many errors matched the playback word?',source:'Reanalysis · 392 pairs × 3 training seeds',initial:3,
        panels:d.roles.conditions.map(({totals:t},i)=>({
          label:names[i],headline:fmt(t.low)+(t.low===t.high?'':'–'+fmt(t.high))+' of '+fmt(t.errors)+' wrong answers',
          tracks:[bar('Both right',fmt(t.both),0,t.both,t.pairs),bar('One right',fmt(t.one),0,t.one,t.pairs,true),bar('Both wrong',fmt(t.neither),0,t.neither,t.pairs)],
          detail:'Bars count pairs. The predictions changed on '+fmt(t.changed)+' pairs, including all '+fmt(t.both)+' solved twice. The headline counts individual errors.'
        }))};
    }
    case 'cut':{
      const labels=['Cancel','Clear queue','Check turn'];
      return {title:'What plays after the cancellation?',source:'Saved packet replay · One 20 ms block per cell',initial:1,
        panels:d.cut.packets.map((p:{trace:string;first_run_end_ms:number;last_old_end_ms:number;old_duration_ms:number},i:number)=>({
          label:labels[i],headline:'A stops at '+ms(p.first_run_end_ms)+(p.first_run_end_ms===p.last_old_end_ms?' and stays silent':', then returns and ends at '+ms(p.last_old_end_ms)),
          trace:p.trace,detail:'A is the old answer, B is the new one and a dot is silence. Total old audio after cancellation is '+ms(p.old_duration_ms)+'. The delayed packet arrives at 200 ms.'
        }))};
    }
    default:throw Error('Unknown duplex figure '+key);
  }
}
