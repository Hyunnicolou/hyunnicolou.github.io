// Ink drawings for the public diagram. Each symbol has a 100 × 100 drawing area.
const ink='#163258', blue='#205ec3', light='#deeeff', pale='#f5faff', teal='#06796f', gold='#a25b08';
const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
const path=(d,fill='none',stroke=ink,w=1.9)=>`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`;
const circle=(x,y,r,fill='white',stroke=ink,w=1.8)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`;
const ring=(cx,cy,r,n,c=ink,short=3,long=6)=>repeat(n,i=>`<path d="M${cx} ${cy-r}v${i%3?short:long}" transform="rotate(${i*360/n} ${cx} ${cy})" stroke="${c}" stroke-width="${i%3?1.1:1.65}"/>`);
const shadow=(x=50,y=88,r=31)=>`<ellipse cx="${x}" cy="${y}" rx="${r}" ry="4.5" fill="url(#fl-ground)" stroke="none"/>`;
const group=(markup,transform)=>`<g transform="${transform}">${markup}</g>`;
const hatch='url(#fl-hatch)',hatchGold='url(#fl-hatch-ochre)';
const compass=()=>{
  const rays=repeat(4,i=>group(
    path('M50 8 59 41 50 50 41 41Z',i===0?blue:pale,ink,1.7)+
    path('M50 8V50L59 41Z',i===0?'white':hatch,ink,1.2)+
    path('M50 50l23-23-8 19-15 4Z',light,ink,1.3)+
    path('M73 27 55 48 53 38Z',ink,ink,1.1),`rotate(${90*i} 50 50)`));
  return shadow(50,94,34)+circle(50,50,44,pale,ink,2)+circle(50,50,41,'white',ink,1.2)+ring(50,50,39.5,48)+
    circle(50,50,31,'none',blue,1.1)+circle(50,50,19,light,ink,1.1)+rays+circle(50,50,6,'white')+circle(50,50,2,blue,blue);
};
const paper=(stamp=false)=>{
  return shadow()+path('M22 17H65L82 34V89H22Z',hatch)+path('M15 11H60L75 26V82H15Z','#fff')+
    path('M60 11V26H75L60 11Z',light)+path('M24 24H45M24 35H64M24 43H57M24 51H47M24 59H45M24 70H40','none',ink,1.7)+
    (stamp ?
      path('M58 65l-4 27 10-6 8 5 3-23',hatchGold,gold)+circle(68,63,17,'#fff8e6',gold,2.3)+circle(68,63,13,hatchGold,gold,1.3)+
      path('M61 62h14v10H61Z M64 62v-4a4 4 0 0 1 8 0v4','#fff',ink,1.8)+circle(68,66,1.4,ink,ink,1) :
      circle(67,63,20,pale,ink,2.4)+circle(67,63,16,'white',blue,1.1)+path('M57 63l7 7 14-16','none',teal,3.7));
};
const stack=()=>shadow(50,91)+[42,23,4].map((y,i)=>group(
    path('M9 25 47 7 91 21 54 41Z',i===0?hatch:light)+path('M9 25v6l45 16v-6Z',pale)+
    path('M54 41 91 21v6L54 47Z',hatch)+path('M24 24 50 12M36 26 58 16M46 29 68 19','none',blue,1.5)+
    circle(68,26,2.6,'white',blue,1.5),`translate(0 ${y})`)).join('');
const clock=(withArrow=false)=>shadow(50,90)+circle(49,49,39,hatch)+circle(49,49,35,'white')+ring(49,49,32,36,ink,2,5)+
  circle(49,49,26,'none',blue,1)+path('M49 25V49L67 59','none',ink,3.3)+path('M34 57 61 42','none',blue,1.3)+circle(49,49,3.3,light,ink,1.5)+
  (withArrow ? path('M17 27A41 41 0 0 1 89 54','none','white',8)+path('M17 27A41 41 0 0 1 89 54','none',blue,3.4)+path('M80 46 89 57 97 45',blue,blue,2) :
    path('M14 28V17l9-7H37M86 71v11l-9 7H64','none',teal,2.4));
const bulb=()=>shadow(50,92,19)+path('M40 69C40 57 24 53 24 34A26 26 0 0 1 76 34C76 53 60 57 60 69Z',light)+
  path('M41 66C41 55 31 52 31 34A22 22 0 0 1 54 12 25 25 0 0 1 69 31C73 47 60 51 58 66Z','white','none')+
  path('M45 69 39 36Q35 28 33 37C31 50 65 48 65 36Q63 27 59 36L54 69','none',blue,2.1)+
  path('M39 68H61V81L54 88H46L39 81Z',hatch)+path('M38 74 62 71M38 79 62 76M42 83 59 80M17 31H7M22 16 14 10M19 47 9 52M83 31h10M78 16l8-6M81 47l10 5')+
  circle(50,31,4,light,ink,1.5);
const helix=()=>shadow(50,90,28)+
  repeat(10,i=>{const x=13+i*8.2,h=23*Math.cos(i*Math.PI/4.5);return path(`M${x} ${48-h}v${2*h}`,'none',i%2?blue:teal,1.8)})+
  path('M9 24C50 24 46 72 91 72M9 72C50 72 46 24 91 24','none',ink,3)+
  [0,1,2,3,4,5,6,7,8].map(i=>{const x=11+i*9.8,t=i/8,h=24*(1-6*t*t+4*t*t*t);return circle(x,48+h,3.8,i%2?light:'white',ink,1.5)+circle(x,48-h,3.3,i%2?'white':light,blue,1.5)}).join('');
const terrain=()=>shadow(51,89,35)+path('M5 58 45 33 95 53 55 81Z',light)+path('M5 58v5l50 24 40-29v-5L55 81Z',hatch)+
  [0,1,2,3,4,5,6].map(i=>{
    const s=1-.12*i;
    return group(path('M8 56C24 46 22 48 31 35C44 14 58 39 72 39C108 40 90 61 77 66C56 73 49 75 33 65C23 60 2 64 8 56Z',i%2?'#f0fafb':'white',i%2?teal:blue,1.5/s),`translate(${49*(1-s)} ${50*(1-s)-i*4.6}) scale(${s})`)
  }).join('')+circle(49,21,3.5,blue,ink,1);
const compiler=()=>shadow(50,91,35)+path('M50 23V34H22V51M50 34H78V51M22 57V67H12V79M22 67H51V79M78 57V67H89V79M78 67H51','none',blue,2.7)+
  [ [50,16],[22,51],[78,51],[12,82],[51,82],[89,82] ].map(([x,y],i)=>i===4?circle(x,y,9,'#ceeee6',teal,2):path(`M${x-9} ${y-7}h18v14h-18Z`,i===0?light:i<3?'white':hatch)).join('')+
  path('M46 16h8M18 51h8M74 51h8M51 79v6M48 82h6','none',ink,1.3);
const funnel=()=>shadow(50,92,15)+path('M10 36 43 68V82L56 87V68L90 36Z',light)+
  path('M17 38 46 67V83L51 85V65L71 38Z','white','none')+path('M53 70 85 37 69 38 52 67V85L56 87V68Z',hatch,ink,1.2)+
  `<ellipse cx="50" cy="36" rx="40" ry="10" fill="#fff" stroke-width="2.1"/>`+
  `<ellipse cx="50" cy="36" rx="35" ry="6.5" fill="${light}" stroke-width="1"/>`+
  [[19,19],[35,10],[55,17],[67,7],[80,23],[42,26],[26,30],[73,34],[54,36],[38,38],[58,27]].map(([x,y],i)=>circle(x,y,3.2,[blue,'white',teal,'#e9b451'][i%4],ink,1.3)).join('')+
  path('M30 51 42 63M78 50 65 64','none',ink,1);
const lens=()=>shadow(45,89,35)+path('M14 75 35 54 46 66 24 87Q17 94 10 86Q6 82 14 75Z',hatch)+path('M14 79 36 57M27 65l9 10')+
  circle(60,39,31,light,ink,2.4)+circle(60,39,26,'white',ink,1.6)+
  [[48,30],[57,21],[71,23],[61,32],[76,42],[46,44],[64,48],[55,56],[73,54],[51,38],[68,38]].map(([x,y],i)=>circle(x,y,i===2?3.6:2.4,i%2?teal:blue,i===2?gold:ink,.8)).join('')+
  path('M39 35Q42 20 57 18','none',blue,2);
const account=(variant=false)=>shadow(50,88,40)+path('M12 27H88V84H12Z',hatch)+path('M17 30H83V78H17Z','white')+
  path('M6 26 50 7 94 26V31H6Z',light)+path('M19 24 50 12 81 24Z',hatch,ink,1.4)+circle(50,20,3,'white',ink,1.3)+
  path('M19 40H81M28 44V71H75','none',ink,1.2)+path('M37 44V70M50 44V70M63 44V70M29 53H75M29 62H75','none','#cfdbec',1)+
  path(variant?'M32 60 41 58 49 64 57 49 65 56 74 48':'M32 60 41 58 49 64 57 55 65 57 74 61','none',variant?teal:blue,2.8)+
  circle(74,variant?48:61,2.8,'white',variant?teal:blue,2)+path('M7 83H93V88H7Z',pale);
const scales=()=>shadow(50,91,37)+path('M28 85H72L62 79H38Z',hatch)+
  path('M47 78V23L50 8 53 23V78Z',light)+path('M16 27 50 20 84 27M16 27 3 59M16 27 31 59M84 27 69 59M84 27 97 59','none',ink,1.9)+
  path('M2 59H32Q17 82 2 59Z',hatch)+path('M68 59H98Q83 82 68 59Z','#ceeee6')+
  path('M4 62H30M70 62H96M50 7V3M13 28H19M81 28H87','none',ink,1.6)+circle(50,20,5,'white')+circle(50,20,2,teal,teal,1);

const books=()=>shadow(48,87,39)+[0,1,2].map((i)=>group(
  path('M12 21 41 11 90 15 57 26Z',i===2?'#d8f3ef':pale)+path('M12 21C5 24 6 38 13 40L57 45V26Z',i===2?'#9ed4d3':light)+
  path('M57 26 90 15Q85 23 90 33L57 45Q51 36 57 26Z','white')+
  path('M58 31 86 21M56 36 86 25M58 40 86 29M17 22Q13 31 18 40M24 23Q20 33 25 41M49 26Q45 34 50 44','none',ink,1.2)+
  path('M29 31 42 32M29 35 41 36','none',teal,1.6),`translate(${i===1?4:0} ${(2-i)*20})`)).join('');
const ledger=()=>shadow(50,92,37)+path('M10 24 44 8 89 15V77L55 92 10 84Z',hatch)+
  path('M10 24 55 31V92L10 84Z',light)+path('M10 24 44 8 89 15 55 31Z','#f3fbff')+
  path('M55 31 89 15V77L55 92Z','#fff')+path('M63 35 83 25V42L63 52Z',light)+
  path('M69 36 78 32M68 43 79 38M62 60 83 50M62 68 83 58M62 76 78 69M16 32V79M21 33V79M28 34V80M36 35V83M43 37V83M49 37V85','none',teal,1.35)+
  path('M21 23 46 13M35 25 60 15M48 26 72 17','none',ink,1.1);
const controls=()=>shadow(50,89,40)+path('M9 69 25 22 92 25V36L76 85 9 81Z',hatch)+
  path('M9 69 25 22 92 25 76 74Z',pale)+
  [0,1,2].map(i=>group(path('M28 61 38 33','none',ink,4)+path('M28 61 38 33','none',teal,1.6)+
     path('M23 43l2 1M21 49l2 1M19 55l2 1','none',ink,1.25),`translate(${i*21} ${i})`)).join('')+
  [[32,51],[58,38],[70,60]].map(([x,y])=>path(`M${x} ${y}l2-19`,'none',ink,2.5)+circle(x+2,y-19,6,light)+circle(x,y-21,1.75,'#fff','#fff',1)).join('');
const beaker=()=>shadow(50,92,39)+path('M39 12H61V44L83 78Q89 89 73 89H26Q11 89 17 78L39 44Z',pale)+
  path('M31 59Q39 53 51 59T69 59L81 79Q85 85 74 85H26Q16 85 20 79Z','#f5deaf',gold,1.4)+
  path('M42 18V45L21 78M58 25H51M58 32H54M58 39H51M62 49H55M69 61H61M76 72H66','none',ink,1.3)+
  path('M37 10H63Q68 14 63 17H37Q32 14 37 10Z','white')+circle(43,75,4,'white',gold,1.5)+circle(54,66,2.8,'white',gold,1.3)+circle(36,67,2.1,'white',gold,1.4)+circle(52,79,1.8,'white',gold,1.3);
const safe=()=>shadow(50,89,39)+path('M12 23 27 11 89 14V75L74 87 12 84Z',hatchGold)+
  path('M12 23H75V87L12 84Z','#fffaf0')+path('M12 23 27 11 89 14 75 23Z','#ffecc9')+
  path('M20 31H67V78L20 76Z',hatchGold)+
  path('M26 51V45a8 8 0 0 1 16 0V51','none',ink,3)+path('M22 51H46V70H22Z','white')+
  circle(34,58,2.5,ink)+path('M34 61v4M59 45V64','none',ink,2.4)+circle(59,45,3,'white')+circle(59,64,3,'white');
const drawings={
  planner:compass(),admission:paper(),queue:stack(),retry:clock(true),proposed:bulb(),edit:helix(),
  explore:terrain(),compiler:compiler(),data:clock(),screen:funnel(),audit:lens(),reference:account(),
  alternative:account(true),compare:scales(),record:ledger(),memory:books(),policy:controls(),freeze:paper(true),
  verify:beaker(),verdict:safe(),intro:lens()
};

export const accent={work:blue,feedback:teal,check:gold};
export function definitions(){
  return `<defs>
    <pattern id="fl-hatch" width="4.8" height="4.8" patternUnits="userSpaceOnUse"><rect width="4.8" height="4.8" fill="#dfedff"/><path d="M-1 1L1 -1 M0 4.8 4.8 0M3.8 5.8 5.8 3.8" fill="none" stroke="#648cb2" stroke-width=".87"/></pattern>
    <pattern id="fl-hatch-ochre" width="4.4" height="4.4" patternUnits="userSpaceOnUse"><rect width="4.4" height="4.4" fill="#fff5de"/><path d="M-1 1L1 -1 M0 4.4 4.4 0M3.4 5.4 5.4 3.4" fill="none" stroke="#c59d64" stroke-width=".82"/></pattern>
    <pattern id="fl-ground" width="4" height="2.35" patternUnits="userSpaceOnUse"><path d="M0 1h4" stroke="#a0b3c6" stroke-width=".9"/></pattern>
    <pattern id="fl-dot" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="8" cy="8" r=".87" fill="#d4e1ec"/></pattern>
    ${Object.entries(drawings).map(([key,d])=>`<g id="fl-art-${key}" fill="none" stroke="${ink}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</g>`).join('')}
  </defs>`.replace(/\d+\.\d{4,}/g,value=>String(+Number(value).toFixed(3)));
}
export function plate(id){
  const hue=accent[id==='freeze'||id==='verify'||id==='verdict'?'check':id==='memory'||id==='record'||id==='policy'?'feedback':'work'];
  return `<svg viewBox="0 0 268 122" fill="none" aria-hidden="true" class="fl-plate" stroke-linecap="round">
  <circle cx="134" cy="60" r="56" fill="#f7faff" stroke="#c8d9eb" stroke-dasharray="2 5" />
  ${[0,1,2].map((n)=>{const y=28+n*31,c=n===1?hue:n?teal:'#85a8c6';return path(`M7 ${y}C38 ${y},41 ${93-n*31},82 ${66-n*5}M186 ${58+n*3}C222 ${66-n*5},226 ${y},260 ${y}`,'none',c,1.5)+circle(7,y,3,'white',c,1.65)+circle(260,y,3,'white',c,1.65)}).join('')}
  <use href="#fl-art-${id}" transform="translate(80 6) scale(1.08)"/></svg>`
}
