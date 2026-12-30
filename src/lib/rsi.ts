import {readFileSync} from 'node:fs';
import type {Note} from './posts';

type Entry={key:string;label:string;finding:string};
function chapter(p:Entry,i:number){
  return {...p,id:'rsi-'+p.key,number:String(i+1).padStart(2,'0'),url:'/data/rsi/'+p.key+'.json'};
}

// Keep the original six tables and their published study numbers stable.
export const originalParts=[
  {key:'teacher',label:"Training",finding:"More usable puzzles, no clear gain for the student."},
  {key:'two-questions',label:"Active inquiry",finding:"Following a clue was easier than asking for it."},
  {key:'fixed-editor',label:"Inheritance",finding:"One rule reproduced both generations."},
  {key:'memory',label:"Memory",finding:"A selector recovered a skill with the weights frozen."},
  {key:'two-bits',label:"Benchmark design",finding:"A small truth table explained the whole gain."},
  {key:'when-to-edit',label:"Transfer",finding:"The editor broke more answers than it fixed."},
].map(chapter);
export const parts=[
  chapter({key:'generations',label:'Recursion',finding:'Scores peaked at the first handoff and slipped at the next two.'},originalParts.length),
  ...originalParts
];

export function readingOrder(notes:Note[]){
  return parts.map(p=>{
    const note=notes.find(n=>n.id===p.id && n.data.topic==='RSI' && n.data.dataFigure==='rsi');
    if(!note)throw Error('Missing RSI note '+p.key);
    return {...p,note};
  });
}
export function readTable(id:string){
  const part=parts.find(p=>p.id===id);
  if(!part)throw Error('Unlisted RSI study '+id);
  const data=JSON.parse(readFileSync('public'+part.url,'utf8'));
  if(data.note!==id)throw Error('Mismatched data for '+id);
  return data;
}

export const mean=(values:number[])=>values.reduce((a,b)=>a+b,0)/values.length;
export const pct=(v:number)=>(100*v).toFixed(2)+'%';
export const delta=(v:number,places=2)=>(v<0?'−':v>0?'+':'')+(100*Math.abs(v)).toFixed(places);
