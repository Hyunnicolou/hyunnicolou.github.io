import {series,sub,frame,fmt,signed,count,pct,hit,plate,cap,strip,note,bars,matrix,tape,plotPath,label,A,B,I,P,M} from './format.mjs';
import {icon,path,box,circle,each} from './plates.mjs';

const CASES=[['raw','No reference'],['exact','Exact'],['gain','80% gain'],['late','10 ms late']];
const hint=(s)=>s+' ms';
const axis=(max,step,start=136,end=620,y=180)=>each(1+max/step,i=>{
  const x=start+(end-start)*i*step/max;
  return path(`M${x} 18V${y-13}`,'#ccdae6',1,'none','stroke-dasharray="3 5"')+label(x,y+6,i*step+(i*step===max?' ms':''),15,I);
});
const lesson=(id,tab,q,key,src,...args)=>series(id,tab,q,'duplex-'+key,src,...args);

export function duplex(d,example){
  function roles(kind,word){
    const row=d.roles.conditions[CASES.findIndex(([id])=>id===kind)],t=row.totals;
    const trace=example.traces[word],mic=trace.microphone;
    const resultLabel=kind==='raw'?'No subtraction':'After subtraction';
    const other=word==='up'?'down':'up';
    const wave=(samples,cy,colour,small=false)=>{
      const x=small?83:137,w=small?200:365,step=w/samples.length;
      return path(`M${x} ${cy}h${w}`,colour,.8)+path(samples.map((v,i)=>{
        const h=Math.max(1,v*(small?23:30));
        return `M${x+(i+.5)*step} ${cy-h}v${2*h}`;
      }).join(''),colour,small?2.2:3.8)+
        path(`M${x} ${cy-(small?23:30)}v${small?46:60}`,B,2,'none','class="gi-cursor gi-'+(colour===M?'mixture':'input')+'"');
    };
    const photo=plate([212,icon('mic',3,33,122)+icon('speaker',515,33,122)+
      label(65,171,'User',17,I)+label(65,198,'“'+other+'”',22,A,600)+
      label(575,171,'Playback',17,I)+label(575,198,'“'+word+'”',22,B,600)+
      label(320,23,'Same microphone input',18,I,600)+wave(mic,64,M)+
      label(320,115,resultLabel,18,A,600)+wave(trace[row.reference],155,A)+
      path('M140 186v6m0 -3H501m0 -3v6','#8fa7bf',1.3)+label(320,207,'1 second',15,I)+
      hit(0,other,2,24,124,182)+hit(0,other,515,24,123,182)],
      [168,icon('mic',0,32,77)+icon('speaker',289,32,77)+
        label(39,125,'User',14.5,I)+label(39,149,'“'+other+'”',17,A,600)+
        label(328,125,'Playback',14.5,I)+label(328,149,'“'+word+'”',17,B,600)+
        label(183,17,'Same microphone input',15,I,600)+wave(mic,49,M,true)+
        label(183,93,resultLabel,15,A,600)+wave(trace[row.reference],123,A,true)+
        label(183,164,'1 second',14,I)+
        hit(0,other,1,28,75,125)+hit(0,other,290,28,75,125)],
      'Recorded example. User says '+other+' while the speaker plays '+word+'. Top is the mixture. Below is the model input.');
    const listen=(key,label)=>`<button type="button" data-hear="${key}" data-ref="${row.reference}" data-word="${word}" aria-label="Hear ${label.toLowerCase()}"><svg aria-hidden="true" viewBox="0 0 16 16"><path d="M3 1.5v13L14 8Z"/><rect x="3" y="3" width="10" height="10" rx="1"/></svg><span>${label}</span></button>`;
    const bounds=t.low===t.high?count(t.low):count(t.low)+' to '+count(t.high);
    return frame(photo+'<div class="gi-audio" role="group" aria-label="Listen to the two signals">'+listen('mixture','Mixture')+listen('input','Model input')+'</div>'+
      strip([['Both right',count(t.both)],['One right',count(t.one)],['Neither',count(t.neither)]])+
      note('Tap the mic or speaker to swap roles. The waveforms show 20 ms RMS bins from one example. The counts pool 392 pairs across three seeds.'),
      pct(t.both/t.pairs,1),'Pairs correct in both directions',
      (kind==='raw'?'Swap the words. The user’s target changes but the microphone signal is identical. ':
        'The microphone signal stays fixed. The playback reference changes what reaches the classifier. ')+
        `The paired counts put the number of errors matching playback at ${bounds} out of ${count(t.errors)}.`,
      'These bounds come from aggregate counts on offline mixtures. Training seeds reuse the recordings. Room acoustics remain untested.');
  }
  function loss(mode){
    const {targets:[m,n],meanLoss:[x,y]}=d.loss.illustration;
    const w=mode==='reply'?.5:m/(m+n),unit=(1-w)/n;
    return frame(plate([161,icon('mic',8,7,110)+
      label(144,35,'One target',17,I,500,'start')+label(620,35,fmt(x,1)+' nats',17,A,600,'end')+
      box(145,51,468*w,23,2,A,'none')+
      label(144,108,'Nine targets',17,I,500,'start')+label(620,108,fmt(y,1)+' nats each',17,B,600,'end')+
      each(n,i=>box(145+468*unit*i,123,468*unit-3,23,2,B,'none'))],
      [133,label(6,18,'One target',16,I,500,'start')+label(360,18,fmt(x,1)+' nats',16,A,600,'end')+
        box(6,30,354*w,20,2,A,'none')+label(6,88,'Nine targets',16,I,500,'start')+label(360,88,fmt(y,1)+' nats each',16,B,600,'end')+
        each(n,i=>box(6+354*unit*i,100,354*unit-3,20,2,B,'none'))],
      'Block widths encode the share of loss assigned to each target.')+
      bars([['Short reply',w,fmt(w*100,0)+'%'],['Long reply',1-w,fmt(100*(1-w),0)+'%','warm']],1,'Share of the loss weight')+
      note('Illustration with fixed predictions. The block widths encode loss weights, not audio duration.'),
      fmt(x*w+y*(1-w))+' nats','Weighted mean loss',
      mode==='reply'?'Each reply gets half the weight. A one-target answer now matters as much as the entire nine-target reply.':'Each target gets the same weight. The longer reply contributes nine times as many targets as the short one.',
      'The model made identical predictions in both views. Changing the denominator changes which errors influence training.');
  }
  function selection(seed){
    const r=d.selection.runs.find(x=>x.seed===+seed),winner=r.fits.find(x=>x.method===r.pick);
    const low=600,high=1250,cols=[M,A,B];
    const chart=(width)=>{
      const x0=56,w=width-76;
      const axis=[600,800,1000,1200].map(v=>{
        const y=12+123*(high-v)/(high-low);
        return label(5,y+5,count(v),15,I,500,'start')+path(`M${x0-4} ${y}h${w+9}`,'#dae5eb',1);
      }).join('');
      return axis+r.fits.map((f,j)=>{
        const x=x0+w*(f.epoch-1)/17,y=12+123*(high-f.validation)/(high-low);
        return path(plotPath(f.scores,x0,12,w,123,low,high),cols[j],f===winner?3.6:2.1,'none',['stroke-dasharray="5 4"','','stroke-dasharray="2 4"'][j])+
          circle(x,y,f===winner?5.5:3,'white',cols[j],2);
      }).join('')+[1,5,9,13,18].map(i=>label(x0+w*(i-1)/17,160,i,15)).join('');
    };
    return frame(cap('Correct repetitions on 1,247 validation clips · epochs 1 to 18')+
      plate([170,chart(640)],[170,chart(366)],
      'Validation curves. A circle marks the first occurrence of each maximum.')+
      matrix(['Fit','Epoch','Valid','Copy','Opposite'],r.fits.map(f=>[f.method,f.epoch,count(f.validation),count(f.copy),count(f.opposite)]),r.fits.indexOf(winner))+
      note('Dashed = copy, solid = aligned, dotted = rolled. Circles mark first maxima. Copy and Opposite use the same 1,168 test clips.'),
      signed(r.deltaVsCopy,0)+' correct','Change on the opposite instruction vs. copy training',
      'Pick the best validation repetition count. The highlighted checkpoint wins that contest. Now inspect the opposite instruction, where choosing the right word depends on pairing speech and text.',
      'The selection across objectives is retrospective. Test scores exist only at the selected epochs.');
  }
  function port(k){
    const id={ok:'correct',marker:'count_marker_once',column:'physical_index',padding:'attend_to_padding'}[k],s=d.port.errors[id];
    const num=v=>v<1e-10?'≤ 10⁻¹⁰':fmt(v,3);
    const word=(n,y,small=false)=>label(small?2:12,y+25,n?'Short':'Long',small?15:17,I,600,'start')+
      ['','', '','Text','Next'].map((v,i)=>{
        const pad=n&&i<2;
        const bad=(k==='marker'&&!n&&i===4)||(n&&((k==='column'&&i===2)||(k==='padding'&&pad)));
        const x=small?55+62*i:103+106*i;
        return box(x,y,small?57:93,40,4,bad?'#fceddd':pad?'#f3f6fa':P,bad?B:pad?M:A,bad?2.8:1.2)+
          label(x+(small?28.5:46),y+26,pad?'Pad':v||('Row '+(n?1:i+1)),small?14.5:17,bad?B:I,500);
      }).join('');
    return frame(plate([126,word(0,9)+word(1,69)],[126,word(0,9,true)+word(1,69,true)],'Schematic batch. Three speech rows for the long clip and one for the short clip. The short row has two leading pads.')+
      matrix(['Clip','Prefill','After one token'],['Long','Short'].map((sname,i)=>[sname,num(s.prefill[i]),num(s.after_one_token[i])]),k==='ok'?-1:k==='marker'?0:1,'Maximum absolute logit difference')+
      note('The shaded sequence illustrates positions. The measurements compare a toy decoder against unpadded, single-item execution.'),
      num(Math.max(...s.after_one_token)),'Largest logit error after one token',
      {ok:'Expand each speech marker, mask the pads and count valid positions separately for each example. Both rows agree through the next step.',
       marker:'Counting a three-row speech marker once misplaces the next token. Prefill alone would have certified the broken path.',
       column:'A physical batch column counts left padding. The short clip starts two positions late, even though the long clip is unchanged.',
       padding:'Two unmasked padding keys can change attention before decoding starts. Correct position numbers alone cannot fix visibility.'}[k],
      'This is a minimal numerical check. It gives no accuracy or latency guarantee for a production model.');
  }
  function latency(k){
    const {encode:e,decode:t,speech:s,extraWait:w}=d.latency.illustration;
    const start=k==='wait'?w:0;
    const a=start+e+t,b=a+(k==='repeat'?e:0)+t;
    const bar=(y,x0,x1,c)=>box(136+x0*2.3,y,2.3*(x1-x0),22,2,c,'none');
    return frame(plate([192,axis(200,50,136,596)+
      label(10,57,'Listener 1',17,I,600,'start')+bar(41,start,a,A)+bar(41,a,a+s,B)+
      label(10,125,'Listener 2',17,I,600,'start')+bar(109,a,b,A)+bar(109,b,b+s,B)+
      label(136+(a+s)*2.3+7,57,hint(a+s),16,I,600,'start')+label(136+(b+s)*2.3+7,125,hint(b+s),16,I,600,'start')],
      [192,axis(200,50,20,327)+
        [[start,a],[a,b]].map(([from,to],i)=>{
          const y=i?124:46;
          return label(20,y-10,'Listener '+(i+1),15,I,500,'start')+label(348,y-10,hint(to+s),16,I,600,'end')+
            box(20+from*1.535,y,(to-from)*1.535,22,2,A,'none')+box(20+to*1.535,y,s*1.535,22,2,B,'none');
        }).join('')],
      'First audible samples at '+hint(a+s)+' and '+hint(b+s))+
      strip([['First sound',hint(a+s)],['Second sound',hint(b+s)],['Mean',hint((a+b)/2+s)]])+
      note('Teal = encoding and decoding. Orange = time until the first sample. The two listeners have independent outputs.'),
      hint(a+s),'First listener’s wait',
      k==='wait'?'Waiting to form a batch costs both listeners 20 ms. The mean now matches repeated encoding even though the two listeners experience different waits.':
      'Only the second request can reuse the completed clip. Reuse saves 40 ms for that listener. The first request still pays for encoding, decoding and speech output.',
      'Worked example with one worker and a free cache lookup. It makes no claim about measured device latency.');
  }
  function synthesis(s){
    const {frameMs,framesPerBlock,readyMs}=d.synthesis.illustration;
    const length=frameMs*framesPerBlock;let end=+s,gap=0;
    const rows=readyMs.map(r=>{const begin=Math.max(end,r);gap+=begin-end;end=begin+length;return [r,begin,end]});
    return frame(plate([194,axis(400,100,125,600)+rows.map(([r,u,v],i)=>{
      const y=28+i*52;
      return label(10,y+18,'Block '+(i+1),17,I,600,'start')+each(framesPerBlock,j=>box(125+(u+j*frameMs)*475/400,y,frameMs*475/400-2,24,2,i===1?B:A,'none'))+
      path(`M${125+r*475/400} ${y-6}v36`,I,2.3);
    }).join('')],[194,axis(400,100,73,330)+rows.map(([r,u],i)=>{
      const y=28+i*52;
      return label(6,y+18,'Block '+(i+1),15,I,600,'start')+each(framesPerBlock,j=>box(73+(u+j*frameMs)*257/400,y,frameMs*257/400-1.6,24,1.5,i===1?B:A,'none'))+
        path(`M${73+r*257/400} ${y-6}v36`,I,2.3);
    }).join('')],'Three 80 ms playback blocks. Dark ticks mark the time each block is ready.')+
      strip(rows.map(([,u,v],i)=>['Block '+(i+1),u+'–'+v+' ms']))+
      note('A tick marks availability. Each colored frame lasts 20 ms. The blocks are ready at 90, 220 and 270 ms.'),
      hint(gap),'Silence between playback blocks',
      'The player can start as soon as the first audio arrives. If it catches up with synthesis, the listener hears a gap. Delaying the start trades response time for continuity.',
      'This is a scheduling example. A synthesizer also has to decide which words are safe to commit before the rest of the text arrives.');
  }
  function cut(policy){
    const p=d.cut.packets.find(r=>r.policy===policy),back=p.last_old_end_ms>p.first_run_end_ms;
    return frame(plate([126,icon('speaker',0,0,118)+label(130,26,'Old packet arrives at 200 ms',18,I,500,'start')+
      path('M132 65H596m-7 -5 7 5-7 5',M,2)+each(12,i=>box(134+i*39,49,31,34,3,p.trace[i]==='A'?B:p.trace[i]==='B'?A:'white',M,1))+
      path('M540 34v57',I,2)+label(540,113,back?'Played':'Rejected',17,back?B:A,600)],
      [114,icon('speaker',1,22,68)+label(79,20,'Old packet arrives at 200 ms',16,I,500,'start')+
        each(12,i=>box(75+i*24,41,20,28,2,p.trace[i]==='A'?B:p.trace[i]==='B'?A:'white',M,1))+
        path('M325 32v47',I,2)+label(325,102,back?'Played':'Rejected',15,back?B:A,600)],
      'An old packet arrives at 200 ms. '+(back?'It plays again.':'The player discards it.'))+tape(p.trace,d.cut.frameMs,'old answer','new answer')+
      strip([['First stop',hint(p.first_run_end_ms)],['Old sound',hint(p.old_duration_ms)],['Final stop',hint(p.last_old_end_ms)]]),
      hint(p.last_old_end_ms),'End of the last old frame',
      back?'Stopping the generator leaves audio in flight. Inspect the A frame after the silence. A metric that stops at the first quiet frame misses the return of the old answer.':
      'The guard checks the turn again just before playback. That rejects the late packet. It cannot recall the first two frames already committed to the device.',
      'Synthetic packet replay. The server needs playback evidence before it can decide how much of a response belongs in history.');
  }
  return [
    lesson('overlap','Overlap','Whose word survives the mixture?','roles','Recorded example & paired counts',[sub('speaker','Playback',['up','down']),sub('condition','Reference',CASES)],['up','late'],(w,c)=>roles(c,w),['up','exact']),
    lesson('loss','Loss','How much should a short answer count?','loss','Training illustration',[sub('weight','Average',[['reply','Per reply'],['target','Per target']])],['reply'],loss,['target']),
    lesson('alignment','Alignment','Which checkpoint follows a new instruction?','selection','Saved validation curves',[sub('seed','Training seed',d.selection.runs.map(r=>r.seed))],['11'],selection,['29']),
    lesson('decode','Decoding','Would a prefill test catch this bug?','port','Toy decoder check',[sub('fault','Position test',[['ok','Correct'],['marker','One marker'],['column','Column index'],['padding','Visible pads']])],['marker'],port,['ok']),
    lesson('latency','Latency','Who benefits when speech encoding is reused?','latency','Timing illustration',[sub('cache','Schedule',[['repeat','Repeat'],['reuse','Reuse'],['wait','Reuse + wait']])],['reuse'],latency,['wait']),
    lesson('synthesis','Synthesis','How early should playback start?','synthesis','Timing illustration',[sub('start','Start at',d.synthesis.illustration.startMs.map(n=>[String(n),hint(n)]))],['90'],synthesis,['140']),
    lesson('cut','Interruption','Can the old answer come back?','cut','Packet replay',[sub('stage','On interrupt',[['cancel','Cancel'],['clear','Clear queue'],['guard','Guard playback']])],['clear'],cut,['guard'])
  ];
}
