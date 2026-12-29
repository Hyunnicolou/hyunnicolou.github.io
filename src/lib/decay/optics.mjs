// A schematic attenuator. The ray carries the successive product of the sign means.
export function optics(means=[.4,.9,.95],active=0,reset=-1,tag='ray') {
  const ink='#142f72', blue='#2349ab', pale='#e9efff', paper='#fffffc', red='#bc4521';
  const rows = (n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('');
  const stroke=(d,w=1,c=ink,extra='')=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" ${extra}/>`;
  const oval=(x,y,rx,ry,fill=paper,c=ink,w=1.3)=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${c}" stroke-width="${w}"/>`;
  const box=(x,y,w,h,fill=paper,rx=1)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${ink}" stroke-width="1.2"/>`;
  const fill=k=>'url(#'+tag+k+')';
  const shaft=(a,b,ry,rx)=>box(a,96-ry,b-a,2*ry,fill('steel'),0)+oval(a,96,rx,ry,fill('steel'))+
    stroke(`M${a} ${96-ry}H${b}M${a} ${96+ry}H${b}`,1.5)+oval(b,96,rx,ry,fill('steel'))+
    rows(9,i=>stroke(`M${a-.3*rx} ${96+ry*(.26+i*.084)}h${b-a}`,.69,ink))+oval(b,96,rx*.73,ry*.84,fill('shade'));
  const foot=(x,w)=>`<g transform="translate(${x},0)">
    ${box(-w/2,209,w,9,fill('shade'),2)}${box(-w*.42,204,w*.84,6,fill('steel'))}
    ${stroke(`M${-w*.34} 203h${w*.68}M${-w*.44} 213h${w*.88}`)}
    ${box(-w*.15,162,w*.3,42,fill('steel'))}${box(-w*.225,181,w*.45,10,fill('shade'),2)}
    ${rows(8,i=>stroke(`M${-w*.18+i*w*.05} 182v7`,.7))}
  </g>`;
  const dial=x=>`<g transform="translate(${x},0)">
    ${box(-4,195,8,23,fill('steel'))}${box(-10,194,20,6,fill('shade'),2)}
    ${rows(5,i=>stroke('M-4 '+(201+i*2)+'l8 -2',.85))}
    ${box(-8,211,16,7,fill('steel'))}</g>`;
  const centers=[302,475,648];
  const lenses=centers.map((x,i)=>{
    const sel=i===active,fix=i===reset;
    const turn=(1-means[i])*16;
    const key=fix?red:sel?blue:ink;
    return `<g transform="translate(${x} 0)">
      ${foot(0,57)}
      <g transform="rotate(${turn.toFixed(2)} 0 109)">
      ${stroke('M-29 1V52 M39 1V38',.9,blue,'stroke-dasharray="4 4"')}
      ${stroke('M-29 18Q9 9 38 30M28 28l10 2-4-8',1.35,key)}
      <path d="M-40 64L35 35 43 40 40 156-33 186-42 181Z" fill="${paper}" stroke="${key}" stroke-width="2"/>
      <path d="M-42 181L-33 186 -32 70-40 64Z" fill="${fill('side')}" stroke="${key}"/>
      <path d="M-32 70L43 40 40 156-33 186Z" fill="${sel?pale:paper}" stroke="${key}" stroke-width="1.5"/>
      <path d="M-32 70L43 40 40 156-33 186Z" fill="${fill(sel?'active':'glass')}" opacity="${fix?.23:.92}"/>
      ${stroke('M-28 73L39 46 36 153-29 180Z',1,key)}
      ${stroke('M-39 64L35 36 M-32 70L42 40 M-41 181L-40 65',1.2,key)}
      ${stroke('M-23 127L28 61M-25 142L34 66 M-25 157L22 96',3.2,paper,'opacity=".8"')}
      </g>
      ${box(-5,146,10,36,fill('steel'),2)}${box(-10,145,20,6,fill('steel'),2)}
      ${stroke('M0 151v28 M-8 147h16',.76)}
      ${fix?'':stroke('M-31 205h62',.7,ink,'stroke-dasharray="1 4"')}
    </g>`;
  }).join('');
  const ray = [[186,96]];
  let amplitude=1;
  for(let i=0;i<3;i++){
    ray.push([centers[i],96+(1-amplitude)*84]);
    amplitude*=means[i];
  }
  ray.push([798,96+(1-amplitude)*84]);
  const beam=ray.map(([x,y],i)=>(i?'L':'M')+x+' '+y.toFixed(1)).join('');
  const y=ray.at(-1)[1];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 820 269" class="dc-optics" aria-hidden="true">
  <defs>
    ${[['steel',4,0,ink,.39],['shade',3,35,ink,.77],['side',2.4,10,blue,1.23],['active',3,36,blue,1.36],['glass',4.4,36,blue,.83]].map(([k,d,a,c,w])=>`<pattern id="${tag}${k}" width="${d}" height="${d}" patternUnits="userSpaceOnUse" patternTransform="rotate(${a})"><rect width="${d}" height="${d}" fill="${k==='active'?pale:paper}"/><path d="M0 0V${d}" stroke="${c}" stroke-width="${w}"/></pattern>`).join('')}
  </defs>
  <g stroke-linejoin="round" stroke-linecap="round">
    ${rows(18,i=>stroke(`M${16+i%4*9} ${240+i*1.55}q${27+i*5} -4 ${55+9*i} -2h${487-i*7}l${150-i*2} 3`,.47,blue,'opacity=".36"'))}
    ${[82,673].map(x=>oval(x,248,27,10,fill('shade'))+box(x-21,236,42,12,fill('steel'),4)).join('')}
    ${box(39,216,707,24,fill('shade'),4)}${box(32,218,724,8,fill('steel'),3)}
    ${stroke('M42 231H743 M49 238H735',1)}
    ${rows(23,i=>stroke(`M${60+i*30} 226v${i%5?5:9}`,.82))}
    ${dial(66)}${foot(130,89)}${dial(219)}${dial(721)}
    ${box(114,135,32,36,fill('steel'),4)}${box(104,163,52,9,fill('shade'),4)}
    ${stroke('M20 96H799',1,ink,'stroke-dasharray="9 4 2 4" opacity=".6"')}
    ${stroke('M752 179h16M752 96h16M760 96v83',.9,ink)}
    ${rows(9,i=>stroke(`M755 ${96+i*10.4}h10`,.7))}
    ${box(8,91,68,10,fill('steel'),5)}${shaft(31,64,16,5)}
    ${shaft(60,167,39,15)}${shaft(69,80,46,12)}${shaft(149,165,46,16)}
    ${shaft(173,189,29,10)}${oval(190,96,6.4,18,paper,red,1)}${oval(190,96,3.8,11.5,fill('shade'),red,1)}
    ${lenses}
    ${stroke(beam,5.8,paper)}${stroke(beam,2.9,red,'class="dc-ray" pathLength="1"')}
    ${ray.slice(1,4).map(([x,v],i)=>oval(x,v,i===active?4.5:3,i===active?4.5:3,paper,red,2)).join('')}
    <path d="M788 ${y-6}l22 8-22 4 4-6Z" fill="${red}"/>
  </g></svg>`;
}
