// This player moves between prewritten illustrations. It never executes research jobs.
(() => {
  const map=document.querySelector('#system-map[data-guide]');
  if(!map || map.classList.contains('fl-ready')) return;
  const {report,stations,tours,introduction}=JSON.parse(map.dataset.guide);
  const $=s=>map.querySelector(s), all=s=>Array.from(map.querySelectorAll(s));
  const graphs=all('.fl-schematic'), modes=all('[data-mode]'), locations=all('[data-station]');
  const links=all('.fl-link'), panel=$('.fl-readout'), progress=$('.fl-progress');
  const back=$('[data-action=back]'), next=$('[data-action=next]'), play=$('[data-action=play]');
  const close=$('.fl-reset'), choose=$('[data-choose]'), art=$('.fl-art use'), section=$('.fl-deeper');
  const standalone=map.classList.contains('fl-full');
  const defaultSection=section.getAttribute('href');
  const names={work:'Experiment',feedback:'Research feedback',check:'Independent validation'};
  const reduce=window.matchMedia('(prefers-reduced-motion: reduce)');
  const own=(obj,k)=>Object.prototype.hasOwnProperty.call(obj,k);
  const slot=(selector,value)=>{$(selector).textContent=value};
  const focusGroup=id=>stations[id]?.group || 'work';
  let kind='overview', cursor=0, part='', playing=false, timer, frame, previousKind='';
  const route=()=>own(tours,kind)?tours[kind]:null;
  const activeGraph=()=>graphs.find(g=>g.getBoundingClientRect().width>0);
  const visible=()=>locations.filter(g=>g.getBoundingClientRect().width>0);

  function stopInk(){
    cancelAnimationFrame(frame);
    all('.fl-runner').forEach(dot=>dot.remove());
  }
  // Travel on the drawn geometry. Avoid motion on initial load or for reduced-motion readers.
  function trace(paths){
    stopInk();
    if(reduce.matches || !paths.length)return;
    const mapSvg=activeGraph();
    const dots=paths.filter(g=>mapSvg?.contains(g)).map(g=>{
      const path=g.querySelector('path.fl-wire');
      const dot=document.createElementNS('http://www.w3.org/2000/svg','circle');
      dot.setAttribute('class','fl-runner');
      dot.setAttribute('r',mapSvg.classList.contains('fl-narrow')?'4.6':'6.3');
      dot.setAttribute('fill',path.getAttribute('stroke'));
      dot.setAttribute('aria-hidden','true');
      g.append(dot);
      return {dot,path,len:path.getTotalLength()};
    });
    if(!dots.length)return;
    const start=performance.now();
    const tick=t=>{
      const p=Math.max(0,Math.min(1,(t-start)/1200));
      for(const {dot,path,len} of dots){
        const at=path.getPointAtLength(len*(.5-.5*Math.cos(Math.PI*p)));
        dot.setAttribute('cx',at.x);dot.setAttribute('cy',at.y);
        dot.setAttribute('opacity',Math.min(p*9,1,(1-p)*9));
      }
      if(p<1)frame=requestAnimationFrame(tick);
      else stopInk();
    };
    tick(start);
  }
  function connection(link){
    const {from,to}=link.dataset;
    if(part)return (from===part||to===part)?'current':'muted';
    const r=route();
    if(!r)return 'normal';
    for(let i=0;i<r.steps.length;i++){
      const here=r.steps[i].nodes, before=r.steps[i-1]?.nodes||[];
      if(here.includes(to) && (here.includes(from)||before.includes(from))){
        if(i===cursor)return 'current';
        if(i<cursor)return 'past';
      }
    }
    return 'muted';
  }
  function motionLabel(){
    const last=route()&&cursor===route().steps.length-1;
    map.classList.toggle('fl-playing',playing);
    const label=playing?'Pause':last?'Replay':'Play';
    slot('[data-action=play] span',label);
    play.setAttribute('aria-label',label+(route()?' walkthrough':' new experiment walkthrough'));
    play.title=play.getAttribute('aria-label');
    back.disabled=!route()||cursor===0;
    next.disabled=!!last;
  }
  function pause(){
    clearTimeout(timer);playing=false;motionLabel();stopInk();
  }
  function schedule(){
    clearTimeout(timer);
    if(!playing||!route())return;
    const current=route().steps[cursor];
    const delay=Math.max(5000,current.copy.split(/\s+/).length*285);
    progress.style.setProperty('--reading-time',delay+'ms');
    timer=setTimeout(()=>{
      if(cursor+1>=route().steps.length){pause();return}
      cursor++;paint(true);
    },delay);
  }
  function seekButtons(r){
    if(previousKind!==kind){
      progress.replaceChildren();
      r?.steps.forEach((item,i)=>{
        const btn=document.createElement('button');
        btn.type='button';btn.dataset.seek=String(i);
        btn.title=(i+1)+'. '+item.title;
        btn.setAttribute('aria-label','Step '+(i+1)+', '+item.title);
        progress.append(btn);
      });
      previousKind=kind;
    }
    progress.hidden=!r;
    for(const [i,button] of Array.from(progress.children).entries()){
      button.classList.toggle('fl-past',i<cursor);
      if(i===cursor)button.setAttribute('aria-current','step');
      else button.removeAttribute('aria-current');
    }
  }
  function updateHash(){
    const slug=part||((kind==='overview')?'':kind+'-'+(cursor+1));
    if(standalone){
      try{history.replaceState(history.state,'',location.pathname+location.search+(slug?'#'+slug:''))}catch{}
    }else{
      $('.fl-expand').setAttribute('href','/factor-lab/'+(slug?'#'+slug:''));
    }
  }
  function reveal(primary,instant=false){
    if(!primary||!map.classList.contains('fl-active'))return;
    const box=visible().find(n=>n.dataset.station===primary)?.getBoundingClientRect();
    if(!box)return;
    const bar=$('.fl-bar').getBoundingClientRect(),readout=panel.getBoundingClientRect();
    const sticky=getComputedStyle(panel).position==='sticky';
    const low=sticky?bar.height+10:14;
    const high=window.innerHeight-(sticky?readout.height+12:14);
    let delta=0;
    if(sticky){
      if(high-low<box.height)return;
      if(box.top<low)delta=box.top-low;
      else if(box.bottom>high)delta=box.bottom-high;
    }else if(readout.left>box.right){
      if(readout.bottom>window.innerHeight && bar.top>10)delta=Math.min(bar.top-10,readout.bottom-window.innerHeight+12);
      else if(box.top<low)delta=box.top-low;
      else if(box.bottom>high)delta=box.bottom-high;
    }
    if(Math.abs(delta)>2)window.scrollBy({top:delta,behavior:instant||reduce.matches?'instant':'smooth'});
  }
  function keepSelectionVisible(){
    const box=map.getBoundingClientRect();
    if(box.bottom<=0||box.top>=window.innerHeight)return;
    const primary=part || route()?.steps[cursor].nodes[0];
    if(primary)requestAnimationFrame(()=>reveal(primary,true));
  }
  function paint(interactive){
    const r=route(), step=r?.steps[cursor], group=part?[part]:(step?.nodes||[]);
    const selected=stations[part] || stations[group[0]] || introduction;
    const active=group.length>0;
    if(playing && r && cursor===r.steps.length-1)playing=false;
    map.classList.toggle('fl-active',active);
    map.dataset.view=part?'station':kind;
    modes.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===kind && !part)));
    choose.value=kind;
    close.hidden=!active;
    panel.dataset.ink=focusGroup(group[0]);
    slot('.fl-group',r?r.label+' · '+(cursor+1)+' / '+r.steps.length:part?names[selected.group]:'System overview');
    slot('.fl-focus h3',step?.title||selected.title);
    slot('.fl-copy',step?.copy||selected.body);
    art.setAttribute('href','#fl-art-'+(group[0]||'intro'));
    $('.fl-contract').hidden=!part;
    slot('[data-in]',selected.input); slot('[data-out]',selected.output);
    slot('#fl-guide',r?'Illustrative walkthrough. Use the steps to revisit a decision.':part?'Select another part of the diagram or return to the overview.':'Select any illustration to inspect it, or play a walkthrough.');
    section.setAttribute('href',active?report+'#'+selected.section:defaultSection);
    section.textContent=active?'Read this section':'How the parts fit together';
    const related=new Set(group), current=[];
    for(const e of links){
      const state=connection(e);
      e.classList.toggle('fl-muted',state==='muted');
      e.classList.toggle('fl-current',state==='current');
      if(state==='current')current.push(e);
      if(state!=='muted'){related.add(e.dataset.from);related.add(e.dataset.to)}
    }
    locations.forEach(n=>{
      const key=n.dataset.station, on=group.includes(key);
      n.classList.toggle('fl-selected',on);n.classList.toggle('fl-muted',active&&!related.has(key));
      n.setAttribute('aria-pressed',String(on));
    });
    seekButtons(r);motionLabel();
    if(interactive){updateHash();trace(current);reveal(group[0])}
    schedule();
  }
  function selectMode(name,index=0,interactive=true){
    pause();part='';kind=own(tours,name)?name:'overview';
    cursor=route()?Math.max(0,Math.min(index,route().steps.length-1)):0;
    paint(interactive);
  }
  function inspect(key,interactive=true){
    if(!own(stations,key))return;
    pause();part=key===part&&interactive?'':key;kind='overview';cursor=0;
    paint(interactive);
  }
  function locate(){
    const hash=standalone?location.hash.slice(1):'';
    if(own(stations,hash)){inspect(hash,false);return}
    const match=/^([a-z]+)(?:-(\d{1,2}))?$/.exec(hash);
    selectMode(match?.[1]||'overview',Number(match?.[2]||1)-1,false);
  }
  function advance(delta){
    selectMode(route()?kind:'experiment',route()?cursor+delta:0);
  }
  function playToggle(){
    if(playing){pause();return}
    if(!route()){part='';kind='experiment';cursor=0}
    else if(cursor===route().steps.length-1){cursor=0}
    playing=true;paint(true);
  }
  function reset(){
    const focused=document.activeElement;
    selectMode('overview');
    if(focused===close || !document.contains(focused))(getComputedStyle(choose).display!=='none'&&choose.getBoundingClientRect().width?choose:modes[0]).focus({preventScroll:true});
  }
  function moveFocus(el,key){
    const [ux,uy]={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[key];
    const c=el.getBoundingClientRect();
    let nearest, best=Infinity;
    for(const n of visible()){
      if(n===el)continue;
      const b=n.getBoundingClientRect(),dx=b.left+b.width/2-c.left-c.width/2,dy=b.top+b.height/2-c.top-c.height/2;
      const ahead=ux*dx+uy*dy,offset=Math.abs(uy*dx-ux*dy),score=ahead+offset*1.7;
      if(ahead>12&&score<best){nearest=n;best=score}
    }
    nearest?.focus();
  }
  modes.forEach(b=>b.addEventListener('click',()=>selectMode(b.dataset.mode)));
  choose.addEventListener('change',()=>selectMode(choose.value));
  close.addEventListener('click',reset);
  next.addEventListener('click',()=>advance(1));
  back.addEventListener('click',()=>advance(-1));
  play.addEventListener('click',playToggle);
  progress.addEventListener('click',e=>{
    const button=e.target.closest('[data-seek]');
    if(button)selectMode(kind,Number(button.dataset.seek));
  });
  graphs.forEach(svg=>svg.setAttribute('role','group'));
  locations.forEach(n=>{
    n.setAttribute('role','button');
    n.setAttribute('tabindex','0');
    n.setAttribute('aria-controls','fl-readout');
    n.addEventListener('click',()=>inspect(n.dataset.station));
    n.addEventListener('keydown',e=>{
      if(e.key==='Enter'||e.key===' '){e.preventDefault();inspect(n.dataset.station)}
      if(['ArrowUp','ArrowLeft','ArrowRight','ArrowDown'].includes(e.key)){
        e.preventDefault();moveFocus(n,e.key)
      }
    });
  });
  map.addEventListener('keydown',e=>{if(e.key==='Escape' && (part||route())){e.preventDefault();reset()}});
  if(standalone){
    window.addEventListener('hashchange',()=>{locate();keepSelectionVisible()});
    window.addEventListener('pageshow',keepSelectionVisible);
  }
  window.addEventListener('resize',keepSelectionVisible);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
  window.addEventListener('pagehide',pause);
  reduce.addEventListener?.('change',stopInk);
  map.classList.add('fl-ready');locate();
  if(standalone && location.hash)document.fonts?.ready.then(keepSelectionVisible);
})();
