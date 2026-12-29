import {path,icon,each,circle} from './plates.mjs';

export const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
export const median=a=>[...a].sort((a,b)=>a-b)[Math.floor(a.length/2)];
export const fmt=(n,p=2)=>Number(n).toFixed(p);
export const count=n=>Number(n).toLocaleString('en-US');
export const pct=(v,p=2)=>fmt(v*100,p)+'%';
export const signed=(v,p=2)=>(v<0?'−':v>0?'+':'')+fmt(Math.abs(v),p);
export const pp=(v,p=2)=>signed(100*v,p)+' pp';
export const esc=text=>String(text).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export const note=t=>`<p class="gi-foot">${esc(t)}</p>`;
export const cap=t=>`<div class="gi-caption">${esc(t)}</div>`;
export const sub=(key,label,options)=>({key,label,options:options.map(x=>Array.isArray(x)?x:[String(x),String(x)])});
export const frame=(plot,value,meaning,explain,limit)=>({plot,value,meaning,explain,limit});
export const series=(id,tab,question,article,source,groups,initial,paint,alternate=null)=>{
  const variants=groups.reduce((a,g)=>a.flatMap(s=>g.options.map(([val])=>[...s,val])),[[]]);
  const states=variants.map(keys=>{
    const item=paint(...keys);
    const token=[id,...keys].join('-');
    if(!/^[a-z0-9-]+$/.test(token)||Object.values(item).some(v=>typeof v!=='string'||!v||/undefined|NaN|Infinity/.test(v)))
      throw Error('Incomplete view '+token);
    return {token,keys,...item};
  });
  const find=k=>{
    const item=states.find(s=>s.keys.join('/')===k.join('/'));
    if(!item)throw Error('Bad control values for '+id+' '+k);
    return item.token;
  };
  return {id,tab,question,article:'/notes/'+article+'/',source,groups,states,initial:find(initial),
    tour:[find(initial),...(alternate?[find(alternate)]:[])]};
};
export const A='var(--accent)',B='var(--contrast)',M='#7891a7',I='#193653',P='var(--pale)';
export const label=(x,y,t,size=18,fill=I,bold=500,anchor='middle')=>
  `<text x="${x}" y="${y}" fill="${fill}" font-size="${size}" font-weight="${bold}" text-anchor="${anchor}">${esc(t)}</text>`;
export function art(h,inside,desc,width=640,cl=''){
  const svg=`<svg class="gi-art ${cl}" viewBox="0 0 ${width} ${h}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(desc)}" stroke-linecap="round" stroke-linejoin="round">${inside}</svg>`;
  return svg.replace(/\d+\.\d{4,}/g,n=>String(+Number(n).toFixed(3)));
}
export function plate([h,wide],[nh,narrow],desc){
  return art(h,wide,desc,640,'gi-wide')+art(nh,narrow,desc,366,'gi-narrow');
}
// The same choices are available through named buttons above each diagram.
export const hit=(param,key,x,y,w,h)=>`<rect aria-hidden="true" data-hit="${param}" data-choice="${esc(key)}" x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="transparent"/>`;
export const arrow=(x1,x2,y,color=A)=>path(`M${x1} ${y}H${x2}m-7 -5 7 5-7 5`,color,2.4)+circle(x1,y,3.5,'white',color,2);
export const process=(left,right,words,top='',bottom='')=>plate([130,
  icon(left,24,4,117)+icon(right,497,4,117)+arrow(148,205,63)+arrow(434,491,63)+
  label(320,69,words,21,A,600)+label(320,39,top,16,I)+label(320,98,bottom,16,I)],
  [97,icon(left,0,8,76)+icon(right,290,8,76)+
    label(183,20,top,13.8,I)+label(183,52,words,18,A,600)+label(183,79,bottom,14,I)],
  [top,words,bottom].filter(Boolean).join('. '));
export const strip=(items)=>`<div class="gi-strip">${items.map(([name,val])=>`<div><span>${esc(name)}</span><b>${esc(val)}</b></div>`).join('')}</div>`;
export function bars(rows,max,desc=''){
  if(!(max>0) || rows.some(r=>r[1]<0||r[1]>max+.0000001))throw Error('Bar out of range '+JSON.stringify(rows));
  return (desc?cap(desc):'')+`<div class="gi-bars">`+rows.map(([key,val,text,kind=''])=>`<div class="gi-bar ${kind}"><span>${esc(key)}</span><div aria-hidden="true"><i style="width:${fmt(val/max*100,4)}%"></i></div><b>${esc(text)}</b></div>`).join('')+'</div>';
}
export function matrix(head,rows,selected=-1,caption='',column=-1,choices=[]){
  const col=i=>(i===column?' class="gi-column"':'')+(choices[i]?' data-hit="1" data-choice="'+esc(choices[i])+'"':'');
  return (caption?cap(caption):'')+`<table class="gi-table"><thead><tr>${head.map((h,i)=>`<th scope="col"${col(i)}>${esc(h)}</th>`).join('')}</tr></thead><tbody>${
    rows.map((r,i)=>`<tr${selected===i?' class="gi-pick"':''}><th scope="row">${esc(r[0])}</th>${r.slice(1).map((v,j)=>`<td${col(j+1)}>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
export function tape(trace,frameMs,a='Old',b='New'){
  return `<div class="gi-tape" role="img" aria-label="${esc(trace.split('').map(x=>x==='A'?a:x==='B'?b:'silence').join(', '))}. Each frame lasts ${frameMs} ms.">`+
    each(trace.length,i=>`<span class="gi-cell gi-${trace[i]==='.'?'gap':trace[i]}" aria-hidden="true">${trace[i]==='.'?'·':trace[i]}</span>`)+'</div>'+
    `<div class="gi-ruler" aria-hidden="true">${each(5,i=>'<span>'+frameMs*trace.length*i/4+(i===4?' ms':'')+'</span>')}</div>`+
    note('A = '+a+'  ·  B = '+b+'  ·  Dots mark silence. Each cell is '+frameMs+' ms.');
}
export const plotPath=(values,x,y,w,h,low,high)=>values.map((v,i)=>(i?'L':'M')+(x+i*w/(values.length-1))+' '+(y+h-(v-low)/(high-low)*h)).join('');
export const dots=(n,passed,label,partial=0)=>`<div class="gi-marks" style="--per:${n%12===0?12:n%10===0?10:8}" role="img" aria-label="${esc(label)}">`+each(n,i=>`<i class="${i<passed?'gi-yes':i<passed+partial?'gi-half':''}"></i>`)+'</div>';
