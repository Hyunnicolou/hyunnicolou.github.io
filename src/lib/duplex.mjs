import {readFileSync} from 'node:fs';

export const chapters=[
  {key:'loss',label:'Training',finding:"One change to the denominator gives a short reply five times the weight."},
  {key:'selection',label:'Cross-modal alignment',finding:"A model selected for repetition missed 64 more answers on a second instruction in one run."},
  {key:'port',label:'Inference correctness',finding:"Both prompts passed prefill. Only the longer clip failed at the next step."},
  {key:'latency',label:'Inference optimization',finding:"An optimization can save the second request while leaving the first one untouched."},
  {key:'synthesis',label:'Speech synthesis',finding:"A single digit can change what the synthesizer should have said."},
  {key:'roles',label:'Overlapping speech',finding:"At least 861 of 1,329 errors matched the playback word in a delayed-reference test."},
  {key:'cut',label:'System deployment',finding:"The last old sample can finish 180 ms after the first burst ends."},
].map((p,i)=>({...p,id:'duplex-'+p.key,number:String(i+1).padStart(2,'0')}));

export function duplexOrder(notes){
  const byId = new Map(notes.map(n=>[n.id,n]));
  return chapters.map(part=>{
    const note=byId.get(part.id);
    if(note?.data.dataFigure!=='duplexNote')throw Error('Missing duplex note '+part.id);
    return {...part,note};
  });
}

// A different-word pair is read in both directions. totalCorrect counts
// individual answers. changed and both count pairs, not individual answers.
export function bound(pairs,correct,both,changed){
  const one=correct-2*both, neither=pairs-one-both, extra=changed-both;
  if(![pairs,correct,both,changed,one,neither,extra,pairs-changed].every(n=>Number.isSafeInteger(n)&&n>=0))
    throw Error('Impossible role counts');
  // If x of the extra changes are in pairs missed twice, one-extra+x
  // one-hit pairs stayed fixed. Each such pair has exactly one playback
  // error. Each of the x pairs can add at most two further playback errors.
  return {one,neither,errors:2*pairs-correct,low:Math.max(0,one-extra),high:one-extra+3*Math.min(extra,neither)};
}
export function roleRows(runs){
  return ['microphone','exact','gain_0.8','late_10ms'].map(reference=>{
    const rows=runs.filter(r=>r.roles[reference]).map(r=>{
      const v=r.roles[reference].different;
      return {seed:r.seed,...v,...bound(v.pairs,v.correct,v.both,v.changed)};
    });
    if(rows.length!==3)throw Error('Expected three published seeds');
    const totals=Object.fromEntries(Object.keys(rows[0]).filter(k=>k!=='seed').map(k=>[k,rows.reduce((s,r)=>s+r[k],0)]));
    return {reference,rows,totals};
  });
}
export function selections(base,control){
  const cases=[...base.map(r=>({...r,method:r.anchor_weight?'aligned':'copy'})),...control.map(r=>({...r,method:'rolled'}))];
  const seeds=[...new Set(base.map(r=>r.seed))];
  return seeds.map(seed=>{
    const fits=cases.filter(r=>r.seed===seed).map(r=>{
      const scores=r.curve.map(c=>c.validation_copy_correct);
      const best=Math.max(...scores);
      if(scores.indexOf(best)+1!==r.epoch||best!==r.validation_copy_correct)throw Error('Checkpoint mismatch');
      return {method:r.method,scores,epoch:r.epoch,validation:best,...r.clean};
    });
    if(fits.length!==3 || new Set(fits.map(f=>f.validation)).size<3)throw Error('Expected three distinct best scores per seed');
    const pick=fits.reduce((x,y)=>x.validation>y.validation?x:y);
    return {seed,fits,pick:pick.method,deltaVsCopy:pick.opposite-fits.find(f=>f.method==='copy').opposite};
  });
}

export function duplexTables(){
  const folder='/experiments/full-duplex-speech/';
  const read=f=>JSON.parse(readFileSync('public'+folder+f+'.json','utf8'));
  const result=read('results'),rolled=read('anchor-control'),slots=read('slots');
  const {max_abs_logit_errors:errors,...gradient}=slots;
  const audit=read('batch-audit');
  const packets=JSON.parse(readFileSync('src/data/packet-replay.json','utf8'));
  const paths=read('work').paths;
  return {
    edition:'duplex-notes-1',
    site:'https://hyunnicolou.github.io',
    scope:'Reanalysis of published examples. Illustrative values are invented for arithmetic. No production measurements.',
    loss:{
      sources:[folder+'slots.json'],gradient,
      illustration:{targets:[1,9],meanLoss:[1.8,0.2],unit:'nats per target'}
    },
    selection:{
      sources:[folder+'results.json',folder+'anchor-control.json'],
      splits:result.splits.map(({split,clips,speakers})=>({split,clips,speakers})),
      runs:selections(result.runs,rolled.runs)
    },
    port:{
      sources:[folder+'slots.json',folder+'batch-audit.json'],errors,
      separateFit:{agreement:audit.agreement,labels:audit.label_correct}
    },
    latency:{
      sources:[folder+'work.json'],denseMACs:Object.fromEntries(Object.entries(paths).map(([k,v])=>[k,v.dense_macs])),
      illustration:{unit:'ms',encode:40,decode:10,speech:60,extraWait:20}
    },
    synthesis:{
      sources:[],illustration:{unit:'ms',samplesPerSecond:24000,frameMs:20,framesPerBlock:4,readyMs:[90,220,270],startMs:[90,125,140]}
    },
    roles:{
      sources:[folder+'results.json'],unit:'One pair of different words evaluated twice under one seed. Both and changed count pairs. Correct, errors, low and high count individual answers.',
      conditions:roleRows(result.runs)
    },
    cut:{
      sources:['/packet-replay.csv',folder+'history.json'],frameMs:20,
      packets:packets.filter(p=>p.arrival_ms===200),receipts:read('history'),
      illustration:{unit:'samples',samplesPerSecond:24000,phraseEnds:[4800,9600,14400],cut:10800}
    },
  };
}
