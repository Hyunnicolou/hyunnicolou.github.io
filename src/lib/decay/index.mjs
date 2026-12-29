export const study = 'When decisions go stale';
export const base = '/data/decision-decay/';
export const repo = 'https://github.com/Hyunnicolou/hyunnicolou.github.io/tree/main/public/data/decision-decay';
export const colabURL = 'https://colab.research.google.com/github/Hyunnicolou/hyunnicolou.github.io/blob/main/public/data/decision-decay/colab.json';
export const plan = 'https://github.com/Hyunnicolou/hyunnicolou.github.io/blob/928b496a736a8a295f49314c0f02f52c6015dacf/public/data/decision-decay/protocol.md';
export const pages = [
  ['mechanisms','Three causes','Identification','channels','Exact model'],
  ['replay','Old answers','Replay','agent','Planned test'],
  ['paths','Eight turns','Trajectory','paths','Follow-up'],
  ['ranks','Signal age','Industry ranks','panel','Planned test'],
  ['alpha','Return gap','Attribution','exposure','Follow-up']
].map(([key,tab,label,table,status],i)=>({id:'decay-'+key,key,tab,label,table,status,number:'0'+(i+1)}));

export function sequence(notes) {
  return pages.map(p=>{
    const note=notes.find(n=>n.id===p.id);
    if(!note || note.data.dataFigure!=='decayNote') throw Error('Missing study chapter '+p.id);
    return {...p,note};
  });
}
