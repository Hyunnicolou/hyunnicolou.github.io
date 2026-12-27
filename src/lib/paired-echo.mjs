// Plot one bar per sampled speaker pair. Width is the weight assigned to that
// pair, height is its signed change in percentage points. No network access.
export function pairedEcho(study) {
  const sizes=study.corpus.block_sizes;
  const p=study.scores.primary;
  const n=sizes.length;
  if(study.study!=='matched-residual-v1' || n<2 || p.per_block.length!==n ||
     study.blocks.length!==n || study.scores.blocks!==n)
    throw Error('Incomplete speaker-pair table');
  const rows=sizes.map((size,i)=>{
    if(!Number.isSafeInteger(size) || size<=0)throw Error('Invalid speaker-pair size');
    const {lag,gain}=study.blocks[i];
    for(const series of [lag,gain])
      if(series.length!==6 || series.some(s=>s.length!==size || !/^[xaby]+$/.test(s)))
        throw Error('Incomplete seed or polarity');
    const a=lag.join(''), b=gain.join('');
    let gained=0,lost=0;
    for(let j=0;j<a.length;j++){
      gained+=Number(a[j]==='y' && b[j]!=='y');
      lost+=Number(b[j]==='y' && a[j]!=='y');
    }
    const net=gained-lost, rate=net/a.length;
    const reported=p.per_block[i];
    if(reported.net!==net || reported.denominator!==6*size ||
       !Number.isFinite(reported.difference) || Math.abs(reported.difference-rate)>5.01e-9)
      throw Error('Speaker-pair estimate disagrees with decisions');
    return {id:i+1,size,gained,lost,net,rate};
  });
  const sum=f=>rows.reduce((total,x)=>total+f(x),0);
  const pairs=sum(x=>x.size);
  const primary=sum(x=>x.rate)/n;
  const pooled=sum(x=>x.net)/(6*pairs);
  if(pairs!==study.scores.recording_pairs || !Number.isFinite(p.difference) ||
     Math.abs(primary-p.difference)>5.01e-9 || p.paired.gains!==sum(x=>x.gained) ||
     p.paired.losses!==sum(x=>x.lost) || p.paired.denominator!==pairs*6)
    throw Error('Mismatch in paired totals');
  const limit=Math.max(5,Math.ceil(Math.max(...rows.map(x=>Math.abs(x.rate)))*20-1e-11)*5);
  const round=x=>Number(x.toFixed(5));
  const y=x=>round(90-82*x*100/limit);
  const panels=[['speaker','Speakers',primary],['recording','Recordings',pooled]].map(([id,label,rate])=>{
    let x=0;
    const bars=rows.map(r=>{
      const start=x;
      x+=500*(id==='speaker' ? 1/n : r.size/pairs);
      return {...r,x:round(start),width:round(x-start),y:Math.min(90,y(r.rate)),height:round(Math.abs(y(r.rate)-90))};
    });
    return {id,label,rate,bars};
  });
  return {panels,rows,pairs,limit};
}
