import {readFileSync} from 'node:fs';
import {duplexTables} from '../duplex.mjs';
import {rsi} from './rsi.mjs';
import {duplex} from './duplex.mjs';
import {fp8} from './fp8.mjs';
import {agents} from './agents.mjs';

const read=file=>JSON.parse(readFileSync(file,'utf8'));
const sets=['teacher','two-questions','fixed-editor','memory','two-bits','when-to-edit'];

export const catalogs={
  rsi:{
    title:'Recursive self-improvement',active:'RSI',art:['book','ledger','press'],
    name:'Testing self-improvement',action:'Compare baselines',theme:'#3451a1',pale:'#e8effd',
    summary:'Switch teacher baselines, build one of sixteen fixed rules and count the correct answers an editor breaks. Six controls for claims of self-improvement.',
    scope:'Saved pilot results and exact calculations. None of these comparisons establishes repeatable recursive improvement.',
    read:()=>rsi(Object.fromEntries(sets.map(k=>[k,read('public/data/rsi/'+k+'.json')]))),
  },
  duplex:{
    title:'Full-duplex speech',active:'Duplex',art:['mic','speaker'],
    name:'Inside full-duplex speech',action:'Trace a conversation',theme:'#006c67',pale:'#e0f4f0',
    summary:'Change the playback reference, inspect alignment and decoder errors, then follow a late audio packet past an interruption.',
    scope:'Published offline tests, reanalyses and labeled illustrations of a service that listens while speaking. No live microphone input.',
    read:()=>duplex(duplexTables(),read('public/experiments/full-duplex-speech/envelopes.json')),
  },
  fp8:{
    title:'FP8 audio inference',active:'FP8',art:['chip','memory','ledger'],
    name:'Inside the FP8 cache',action:'Inspect the cache',theme:'#1654ad',pale:'#e4f0ff',
    summary:'Compare KV capacity, queueing, first-token latency and throughput on two separate GPU studies. Explore matched memory controls and word errors.',
    scope:'Voxtral H100 sweep and separate A100 follow-ups. Each control uses recorded inputs or aggregate results.',
    read:()=>fp8(read('src/data/fp8.json')),
  },
  'voice-agents':{
    title:'Voice agent reliability',active:'Agents',art:['calendar','ledger','speaker'],
    name:'Auditing a voice agent',action:'Replay a tool call',theme:'#98451b',pale:'#fff0e3',
    summary:'Replay a timed-out booking, inspect both members of a case pair and test whether a model’s confirmation was justified when it acted.',
    scope:'Synthetic tools and audio markers, a development pilot and a separate intent test. These scores do not measure production reliability.',
    read:()=>agents(read('public/data/voice-agents.json')),
  }
};
export function instrument(id){
  const source=catalogs[id];
  if(!Object.hasOwn(catalogs,id))throw Error('Unknown study');
  const chapters=source.read();
  const tokens=chapters.flatMap(c=>c.states.map(s=>s.token));
  if(tokens.length!==new Set(tokens).size)throw Error('Duplicate state in '+id);
  return {...source,id,chapters,path:'/'+id+'/lab/',file:'/data/'+id+'.json'};
}
