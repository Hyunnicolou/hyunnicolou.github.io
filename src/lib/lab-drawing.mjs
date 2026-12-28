import {stations} from './lab-guide.mjs';
import {definitions} from './lab-engravings.mjs';

// The same logical graph in two projections. Coordinates are illustration geometry.
export const diagrams={
  wide:{
    w:1200,h:682,
    nodes:{
      planner:[74,219,91], admission:[197,219,70], queue:[320,219,72],retry:[265,88,63],
      proposed:[468,90,65],edit:[468,219,72],explore:[468,344,76],compiler:[614,219,72],
      data:[755,90,65],screen:[755,219,79],audit:[755,344,69],
      reference:[931,137,79],alternative:[931,301,79],compare:[1114,219,85],
      record:[840,475,71],memory:[524,475,80],policy:[219,475,78],
      freeze:[1040,610,71],verify:[750,610,73],verdict:[456,610,72]
    }
  },
  narrow:{
    w:430,h:753,
    nodes:{
      planner:[60,44,58],admission:[161,44,50],queue:[267,44,51],retry:[371,44,47],
      proposed:[91,149,50],edit:[219,149,53],explore:[348,149,56],
      compiler:[348,253,53],data:[91,253,50],screen:[219,253,54],audit:[348,359,53],
      reference:[91,359,56],alternative:[219,359,56],compare:[155,463,58],
      record:[348,463,52],memory:[219,564,55],policy:[91,564,54],
      freeze:[348,685,52],verify:[219,685,54],verdict:[91,685,53]
    }
  }
};
const edge=(a,b,wide,narrow,group='work',style='')=>({from:a,to:b,wide,narrow,group,style});
export const edges=[
  edge('planner','admission','M123 219H157','M91 44H133'),
  edge('admission','queue','M236 219H279','M189 44H239'),
  edge('queue','retry','M291 194C217 171 181 190 181 122Q181 88 229 88','M295 37Q318 14 345 37','work','retry'),
  edge('retry','queue','M302 88Q336 88 336 126V180','M345 50Q320 72 295 50','work','retry'),
  edge('queue','proposed','M360 219C406 219 378 90 431 90','M267 88V91Q267 101 255 101H107Q91 101 91 116V120'),
  edge('queue','edit','M360 219H429','M267 88V91Q267 101 255 101H233Q219 101 219 116V120'),
  edge('queue','explore','M360 219C406 219 378 344 426 344','M267 88V91Q267 101 279 101H333Q348 101 348 115V119'),
  edge('proposed','compiler','M505 90C563 90 530 219 574 219','M91 191V193Q91 205 106 205H332Q348 205 348 220V223'),
  edge('edit','compiler','M509 219H574','M219 191V193Q219 205 234 205H332Q348 205 348 220V223'),
  edge('explore','compiler','M510 344C563 344 530 219 574 219','M348 193V223'),
  edge('compiler','screen','M654 219H712','M318 253H249'),
  edge('data','screen','M755 145V176','M119 253H189'),
  edge('screen','audit','M755 280V306','M219 299V303Q219 310 233 310H334Q348 310 348 324V329','work','audit'),
  edge('screen','reference','M799 219C843 219 836 137 886 137','M219 299V303Q219 310 205 310H107Q91 310 91 324V328'),
  edge('screen','alternative','M799 219C843 219 836 301 886 301','M219 299V328'),
  edge('reference','compare','M976 137C1029 137 1012 219 1066 219','M91 405V408Q91 419 103 419H142Q155 419 155 430'),
  edge('alternative','compare','M976 301C1029 301 1012 219 1066 219','M219 405V408Q219 419 207 419H168Q155 419 155 430'),
  edge('compare','record','M1114 282V403Q1114 475 1042 475H881','M188 463H319','feedback'),
  edge('audit','record','M794 344H805Q840 344 840 380V436','M348 405V434','feedback','audit'),
  edge('record','memory','M800 475H569','M348 508V537Q348 564 320 564H250','feedback'),
  edge('memory','policy','M479 475H263','M188 564H121','feedback'),
  edge('policy','planner','M176 475H144Q74 475 74 405V286','M61 564H46Q13 564 13 531V78Q13 44 29 44','feedback'),
  edge('admission','memory','M197 276V365Q197 414 246 414H499Q524 414 524 435','M161 87V92H52Q32 92 32 115V592Q32 616 54 616H200Q219 616 219 608','feedback','reuse'),
  edge('record','freeze','M878 498C938 498 1040 497 1040 559V571','M377 463Q406 463 406 499V650Q406 685 377 685','check'),
  edge('freeze','verify','M1000 610H791','M319 685H249','check'),
  edge('verify','verdict','M708 610H496','M189 685H121','check')
];
const colors={work:'#205cc5',feedback:'#087f72',check:'#a9630c'};
const header=(left,right,y,text)=>`<g class="fl-bracket">
    <path d="M${left} ${y-4}v8m0-4H${right}m0-4v8" stroke="#526a88" stroke-width="1.3" fill="none"/>
    <text x="${(left+right)/2}" y="${y-11}" text-anchor="middle" font-size="18" font-weight="600" fill="#263853">${text}</text></g>`;
const wideLabels=()=>`<g font-family="Georgia,serif">
  ${header(23,359,41,'Planning')}${header(389,658,41,'Signal search')}${header(685,827,41,'Evaluation')}${header(854,1177,41,'Portfolio test')}
  <g fill="#0b6a60" font-style="italic">
    <text x="310" y="397" text-anchor="middle" font-size="16">Reuse an earlier result</text>
    <text x="1003" y="448" text-anchor="middle" font-size="18">Research feedback</text>
  </g>
  <text x="24" y="601" font-size="22" fill="#8d5207">Independent validation</text>
  <text x="24" y="631" font-family="Helvetica,Arial,sans-serif" font-size="16" fill="#735126">No feedback to the planner</text>
</g>`;
const compactNames={proposed:'Model ideas',audit:'Audit',record:'Record',memory:'Memory',policy:'Policy',freeze:'Freeze',verify:'Verifier',verdict:'Verdict',data:'Data clock'};
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const edgeColor=e=>colors[e.group];
const marker=(dir,color,mini)=>`<path d="M${mini?-5:-7} ${mini?-3.8:-4.8}L1 0 ${mini?-5:-7} ${mini?3.8:4.8}" fill="none" stroke="${color}" stroke-linecap="round" stroke-linejoin="round" stroke-width="${mini?2.1:2.65}" transform="rotate(${dir})"/>`;
// End positions and tangents for the small arrowheads are calculated in the SVG renderer.
function arrows(key){
  return Object.entries(colors).map(([id,c])=>`<marker id="fl-${key}-${id}" viewBox="-10 -7 15 14" markerWidth="15" markerHeight="14" orient="auto" markerUnits="userSpaceOnUse" refX="1" refY="0" overflow="visible">${marker(0,c,key==='narrow')}</marker>`).join('');
}
function connection(e,key){
  const c=edgeColor(e), mini=key==='narrow';
  const dashed=e.style==='reuse'||e.style==='audit'||e.style==='retry'||e.to==='freeze';
  const w=dashed?(mini?1.8:2.2):(mini?2.5:3.65);
  const d=e[key];
  return `<g class="fl-link" data-from="${e.from}" data-to="${e.to}" data-ink="${e.group}">
    ${e.style==='reuse'&&mini?`<path d="${d}" stroke="white" stroke-width="6"/>`:''}
    <path class="fl-wire" d="${d}" stroke="${c}" stroke-width="${w}" ${dashed?'stroke-dasharray="5 5"':''} marker-end="url(#fl-${key}-${e.group})"/>
    ${dashed?'':`<circle cx="${d.match(/^M(\d+) (\d+)/)[1]}" cy="${d.match(/^M(\d+) (\d+)/)[2]}" r="${mini?2.8:4.4}" fill="#fff" stroke="${c}" stroke-width="${mini?1.8:2.5}"/>`}
  </g>`;
}
function station(id,n,key){
  const [x,y,size]=diagrams[key].nodes[id], mini=key==='narrow';
  const name=(mini&&compactNames[id])||n.label;
  const labelAt=Math.round(size*.50)+(mini?12:14);
  const fill=n.group==='feedback'?'#075d56':n.group==='check'?'#844f0e':'#132b4b';
  const font=mini?15.2:17.5;
  const span=Math.max(size+10,Math.round(name.length*font*.535)+10);
  return `<g data-station="${id}" class="fl-station" transform="translate(${x} ${y})" data-ink="${n.group}" aria-label="${esc(n.title)}">
    <rect class="fl-hit" x="${-span/2}" y="${-size/2-5}" width="${span}" height="${size/2+labelAt+12}" rx="10" stroke="none" fill="transparent"/>
    <circle class="fl-halo" r="${size/2+3}" fill="none" stroke="${colors[n.group]}" stroke-width="1.6" opacity="0"/>
    <use href="#fl-art-${id}" transform="translate(${-size/2} ${-size/2}) scale(${size/100})"/>
    <text class="fl-node-name" y="${labelAt}" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" font-weight="600" font-size="${font}" fill="${fill}" stroke="white" stroke-width="3.8" paint-order="stroke">${esc(name)}</text>
  </g>`;
}
export function diagram(key='wide',standalone=false){
  const {w,h}=diagrams[key],mini=key==='narrow';
  const line=mini?637:549;
  return `<svg class="fl-schematic fl-${key}" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" aria-label="Factor research architecture" role="img" ${standalone?`width="${w}" height="${h}"`:''}>
  ${standalone?definitions():''}<defs>${arrows(key)}</defs>
  <rect width="${w}" height="${h}" fill="#fff"/>
  <rect width="${w}" height="${line}" fill="url(#fl-dot)"/>
  <rect y="${line}" width="${w}" height="${h-line}" fill="#fffbf3"/>
  <path d="M0 ${line}H${w}" stroke="#ba7e27" stroke-width="1.6" stroke-dasharray="6 6"/>
  ${mini?'<text font-family="Georgia,serif" x="214" y="652" text-anchor="middle" font-size="15" fill="#80500c">Independent check</text>':wideLabels()}
  <g fill="none" stroke-linecap="round" stroke-linejoin="round" class="fl-links">${edges.map(e=>connection(e,key)).join('')}</g>
  ${Object.entries(stations).map(([id,n])=>station(id,n,key)).join('')}
  </svg>`.replace(/^[ \t]+\n/gm,'');
}
