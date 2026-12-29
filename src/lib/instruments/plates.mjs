// Original line art. Coordinates live in a 120 × 120 square.
const ink='#162e49', paper='#fff', accent='var(--accent)', light='var(--pale)';
export const each=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
export const path=(d,stroke=ink,width=1.65,fill='none',extra='')=>`<path d="${d}" stroke="${stroke}" stroke-width="${width}" fill="${fill}" ${extra}/>`;
export const box=(x,y,w,h,r=1,fill=paper,stroke=ink,lw=1.6)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${lw}"/>`;
export const circle=(x,y,r,fill=paper,stroke=ink,w=1.6)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`;
export const group=(svg,t)=>`<g transform="${t}">${svg}</g>`;
const hatch='url(#gr-hatch)',mesh='url(#gr-mesh)';
const dash=(x,y,len,dy,n)=>each(n,i=>path(`M${x} ${y+dy*i}h${len}`,ink,.8));
const ticks=(x,y,r,n)=>each(n,i=>group(path(`M${x} ${y-r}v${i%5?3:6}`,ink,i%5?.9:1.3),`rotate(${360*i/n} ${x} ${y})`));
const book=()=>{
  const leaf=path('M60 32 Q37 16 11 24L5 88Q33 82 60 98',ink,1.7,hatch)+
    path('M60 29Q41 16 15 20L10 82Q36 78 60 91Z',ink,1.6,paper)+
    path('M60 29Q49 20 45 20L48 82L60 91',ink,.7,light)+
    each(9,i=>path(`M${21-.36*i} ${30+i*5.6}q17 -1 32 ${5+(i%3)}`,i===0?accent:ink,i===0?2.3:.92))+
    path('M60 95Q39 80 9 85M13 23L8 80',ink,.85);
  return path('M4 93Q38 88 57 101H63Q82 88 116 93L111 26 8 26Z',ink,2,accent)+leaf+group(leaf,'translate(120 0) scale(-1 1)')+
    path('M60 29V98M76 74v25l6-7 6 5V72Z',ink,1.4,accent);
};
const press=()=>{
  const wheel=group(circle(0,0,26,hatch)+circle(0,0,22,paper)+
    each(8,i=>group(path('M-4 -3L-1.5 -21H1.5L4 -3',ink,1.2,light),'rotate('+i*45+')'))+
    circle(0,0,7,accent)+circle(0,0,2,paper),'translate(73 35)');
  return box(9,94,101,9,1,hatch)+box(14,90,92,5,1,paper)+
    box(18,39,83,51,3,light)+box(26,48,65,33,1,hatch)+box(32,53,54,25)+
    box(13,35,94,6,2,accent)+box(16,28,57,6,2,hatch)+
    path('M25 33L21 13H59L63 33Z',ink,1.6,paper)+dash(27,18,23,4,3)+wheel+
    box(34,57,53,7,2,accent)+path('M36 65H84L72 87H21Z',ink,1.7,paper)+
    each(4,i=>path(`M${39-i*2.8} ${69+i*4}h${i===3?24:34}`,ink,1.1))+
    each(4,i=>circle(23+i*24,97,1.4,paper,ink,.9))+path('M103 62H114V45',ink,3)+circle(114,43,3,accent);
};
const microphone=()=>box(55,68,10,36,2,hatch)+box(42,99,36,6,2,light)+box(31,104,58,5,2,hatch)+
  path('M29 46V63C29 101 91 101 91 63V46',ink,5)+path('M29 46V63C29 101 91 101 91 63V46',paper,1.8)+
  box(37,7,46,74,21,hatch)+box(40,9,40,66,19,mesh)+
  path('M46 38V26q0 -7 6 -11M74 47v14q0 6 -5 9',paper,2.7)+
  each(6,i=>box(41,21+7*i,38,2.1,.9,light,ink,.8))+
  box(34,41,52,8,1,accent)+circle(29,46,4.5)+circle(91,46,4.5)+circle(60,45,4,paper);
const speaker=()=>box(16,8,88,104,5,hatch)+box(20,11,80,97,4,light)+
  [0,1,2,3].map(i=>circle(i<2?25:95,i%2?103:16,1.9,paper,ink,1)).join('')+
  circle(60,26,10,paper)+circle(60,26,6,mesh)+circle(60,26,2,accent)+
  circle(60,71,34,paper)+circle(60,71,31,hatch)+circle(60,71,26,light)+
  each(36,i=>group(path('M60 46l-3 14',accent,.72),'rotate('+10*i+' 60 71)'))+
  circle(60,71,12,accent)+circle(60,71,9,mesh)+path('M55 72q0 -6 6 -6',paper,2.2);
const gpu=()=>{
  const pins=each(4,k=>group(each(17,i=>box(25+i*4.2,5,2.6,13,.6,hatch,ink,.9)),'rotate('+k*90+' 60 60)'));
  const core=each(4,k=>group(each(6,i=>box(34+i*9,20,6.5,9,1,mesh,ink,.9)),'rotate('+k*90+' 60 60)'));
  return pins+box(15,15,90,90,4,hatch)+box(18,18,84,84,3,paper)+core+
    each(4,i=>group(circle(25,25,4,light)+circle(25,25,1,ink),'rotate('+90*i+' 60 60)'))+
    box(31,31,58,58,2,accent)+box(34,34,52,52,1,light)+
    each(4,i=>each(4,j=>box(37+j*12,37+i*12,10,10,.6,(i+j)%3===1?hatch:paper,ink,1)))+
    box(47,48,26,24,1,accent)+path('M51 54h18m-18 6h18m-18 6h12',paper,1.3);
};
const blocks=()=>each(4,i=>group(
  path('M12 24L56 6 108 23V33L64 54 12 35Z',ink,1.8,hatch)+path('M12 24L56 6 108 23 64 43Z',ink,1.7,i===3?light:paper)+
  path('M64 43V54M17 28l42 16',ink,1.3)+path('M33 24L58 14 86 23 63 34Z',ink,1.1,i===3?accent:mesh)+
  each(7,j=>path(`M${70+j*5} ${43-2.3*j}v5`,ink,1)),`translate(0 ${(3-i)*19})`));
const calendar=()=>box(13,21,94,85,5,hatch)+box(13,16,94,85,5,paper)+
  box(13,16,94,21,4,accent)+each(5,i=>box(24+i*17,10,5,16,2.5,paper))+
  each(4,i=>each(6,j=>box(21+j*13.5,44+i*13.3,10.5,10.5,.7,i===1&&j===4?accent:(i+j)%4===1?hatch:light,ink,1)))+
  circle(89,85,23,paper)+circle(89,85,20,light)+path('M78 85l7 7 15-16',accent,4.2);
const ledger=()=>box(22,13,76,95,6,hatch)+box(26,16,68,88,2,light)+box(30,20,60,79,1,paper)+
  box(43,9,34,16,3,hatch)+box(51,6,18,9,4,light)+
  each(4,i=>group(box(35,33,10,10,.8,light)+path('M36 37l4 4 7-10',accent,2)+dash(51,35,30,4,2),'translate(0 '+15*i+')'))+
  group(box(0,0,8,55,2,accent)+path('M0 55L4 64 8 55Z',ink,1.2,paper)+box(0,4,8,5,.2,hatch),'translate(98 47) rotate(30)');

export const illustrations={book:book(),press:press(),mic:microphone(),speaker:speaker(),chip:gpu(),memory:blocks(),calendar:calendar(),ledger:ledger()};
export function definitions(keys){
  return `<defs><pattern id="gr-hatch" width="4.5" height="4.5" patternUnits="userSpaceOnUse"><rect width="4.5" height="4.5" fill="${light}"/>${path('M-1 1L1 -1M0 4.5L4.5 0M3.5 5.5L5.5 3.5',accent,.77)}</pattern><pattern id="gr-mesh" width="3.65" height="3.65" patternUnits="userSpaceOnUse"><rect width="3.65" height="3.65" fill="${light}"/>${path('M0 0L3.65 3.65M0 3.65L3.65 0',ink,.62)}</pattern>${keys.map(k=>`<g id="gr-${k}" stroke-linecap="round" stroke-linejoin="round">${illustrations[k]}</g>`).join('')}</defs>`
    .replace(/\d+\.\d{4,}/g,n=>String(+Number(n).toFixed(3)));
}
export const icon=(key,x,y,size=104)=>`<use href="#gr-${key}" transform="translate(${x} ${y}) scale(${+(size/120).toFixed(4)})"/>`;
