import type {Note} from './posts';
import raw from '../data/fp8.json';

export const fp8 = raw;
export const chapters = [
  {id:'fp8-sweep', key:'sweep', number:'01', label:'Benchmark audit'},
  {id:'fp8-load', key:'load', number:'02', label:'Batch size'},
  {id:'fp8-capacity', key:'capacity', number:'03', label:'Memory budget'},
  {id:'fp8-first-token', key:'first-token', number:'04', label:'Queueing'},
  {id:'fp8-attention', key:'attention', number:'05', label:'Mechanism'},
  {id:'fp8-keys', key:'keys', number:'06', label:'Precision'},
  {id:'fp8-calibration', key:'calibration', number:'07', label:'Calibration'},
  {id:'fp8-scoring', key:'scoring', number:'08', label:'Evaluation'},
  {id:'fp8-tails', key:'tails', number:'09', label:'Long audio'}
] as const;

export type Key = (typeof chapters)[number]['key'];
export function fp8Order(notes:Note[]){
  return chapters.map(c=>{
    const note=notes.find(p=>p.id===c.id);
    if(!note || note.data.draft || note.data.dataFigure!=='fp8Note') throw Error('Missing FP8 chapter '+c.id);
    return {...c,note};
  });
}
