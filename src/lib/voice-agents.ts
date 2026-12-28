import type {Note} from './posts';
import tables from '../../public/data/voice-agents.json';

export const results = tables;
const repository = 'https://github.com/Hyunnicolou/voice-agent-reliability';
const version = 'v1.0.0';
export const studyLinks = {
  guide:'/voice-agents/',
  data:'/data/voice-agents.json',
  code:'/data/voice-agents/benchmark.py',
  check:'/data/voice-agents/check.py',
  test:'/data/voice-agents/test_benchmark.py',
  source:repository, version,
  release:repository+'/releases/tag/'+version,
  zip:repository+'/archive/refs/tags/'+version+'.zip',
  reproduction:repository+'/blob/'+version+'/docs/reproduction.md',
  protocol:repository+'/blob/'+version+'/docs/protocol.md',
  results:repository+'/blob/'+version+'/results/README.md',
  pdf:'/voice-agents-research-brief.pdf'
};
export const chapters = [
  {id:'voice-timeout', key:'timeout', number:'01', label:'Tool use'},
  {id:'voice-playback', key:'playback', number:'02', label:'Playback and scoring'},
  {id:'voice-confirmation', key:'confirmation', number:'03', label:'Model decisions'},
  {id:'voice-lora', key:'lora', number:'04', label:'Intent adaptation'}
] as const;
export type VoiceChapter = (typeof chapters)[number]['key'];
export function voiceOrder(notes: Note[]) {
  return chapters.map(c=>{
    const note=notes.find(n=>n.id===c.id);
    if(!note || note.data.draft || note.data.dataFigure!=='agentNote') throw Error('Missing voice agent chapter '+c.id);
    return {...c,note};
  });
}
export const names = {
  fixed:'Check status and guard playback', blind_retry:'Retry a timed-out correction',
  refuse:'Wait on every request',latest_message:'Trust an unrelated reply',
  duplicate_write:'Insert an extra record',drop_write:'Acknowledge a missing write',
  cancel_only:'Cancel generation only',flush_only:'Also clear the queue',
  false_interrupt:'Interrupt on a backchannel',duplicate_packet:'Permissive player'
};
export const policies = Object.keys(names) as (keyof typeof names)[];
export const fits = [
  ['base','Base'],['ordinary_721028','Ordinary 1'],['targeted_721028','Targeted 1'],
  ['ordinary_721029','Ordinary 2'],['targeted_721029','Targeted 2']
] as const;
