// Navigate the HTML comparisons already on this page. No inference or network calls.
(() => {
  const root=document.querySelector('[data-instrument]');
  if(!root||root.classList.contains('gi-ready'))return;
  const one=s=>root.querySelector(s),all=(s,node=root)=>Array.from(node.querySelectorAll(s));
  const screens=all('[data-page]'),tabs=all('[data-chapter]'),points=all('[data-jump]');
  const params=all('[data-param]'),pick=one('[data-pick]');
  const full=root.classList.contains('gi-full'),expand=one('[data-full]');
  const states=new Map(all('[data-state]').map(v=>[v.dataset.state,v]));
  const chapters=new Map(screens.map(p=>[p.dataset.page,p]));
  const tour=root.dataset.tour.split(' ');
  const prev=one('[data-cmd=back]'),next=one('[data-cmd=next]'),play=one('[data-cmd=play]');
  const share=one('[data-cmd=share]'),alternative=one('.gi-alternative');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const site='https://hyunnicolou.github.io';
  let token,view,page,step=0,running=false,timer,ack;
  const message=t=>{one('[data-announce]').textContent=t};
  const artboard=one('.gi-window');
  function playLabel(){
    const label=running?'Pause':step===tour.length-1?'Replay':'Play';
    root.classList.toggle('gi-running',running);
    play.querySelector('span').textContent=label;
    play.title=label+' guided tour';
    play.setAttribute('aria-label',play.title);
  }
  function pause(){
    clearTimeout(timer);running=false;playLabel();
  }
  function schedule(){
    clearTimeout(timer);
    if(!running)return;
    if(step===tour.length-1){pause();return}
    const n=view.querySelector('.gi-reading p').textContent.trim().split(/\s+/).length;
    const delay=Math.min(14500,Math.max(7800,n*345));
    root.style.setProperty('--gi-time',delay+'ms');
    timer=setTimeout(()=>show(tour[step+1],true),delay);
  }
  function focusWindow(instant=false){
    const box=artboard.getBoundingClientRect();
    if(box.top< -5 || box.top>Math.max(50,innerHeight-box.height-15)){
      const shift=box.height<innerHeight-22?Math.min(box.top-12,box.bottom-innerHeight+15):box.top-10;
      if(box.top<0||shift>5)window.scrollBy({top:box.top<0?box.top-10:shift,behavior:instant||reduce.matches?'instant':'smooth'});
    }
  }
  function updateUrl(id){
    if(expand){expand.setAttribute('href',root.dataset.base+'#'+id);return}
    try{history.replaceState(history.state,'',location.href.split('#')[0]+'#'+id)}catch{}
  }
  function show(id,interactive=false,seek=false){
    const v=states.get(id)||states.get(tour[0]),p=v.closest('[data-page]');
    const changed=page!==p;
    if(view)root.dispatchEvent(new Event('studychange'));
    // A deep link can skip the server-rendered fallback in any chapter.
    // Derive visibility from the target, even on the very first navigation.
    if(changed)for(const screen of screens)screen.hidden=screen!==p;
    for(const candidate of all('[data-state]',p))candidate.hidden=candidate!==v;
    token=v.dataset.state;view=v;page=p;
    const key=p.dataset.page;
    pick.value=key;
    tabs.forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.chapter===key)));
    const values=v.dataset.combination.split(' ');
    for(const field of params)if(p.contains(field)){
      const value=values[Number(field.dataset.param)];
      if(field.tagName==='SELECT')field.value=value;
      else field.setAttribute('aria-pressed',String(field.dataset.value===value));
    }
    const exact=tour.indexOf(token);
    step=exact>=0?exact:tour.indexOf(p.dataset.start);
    points.forEach((b,i)=>{
      b.classList.toggle('gi-past',i<step);
      if(i===step)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');
    });
    prev.disabled=step===0&&exact>=0;next.disabled=step===tour.length-1;
    one('[data-current]').textContent=exact>=0?'View '+(step+1)+' of '+tour.length:'Custom view';
    clearTimeout(ack);alternative.hidden=true;
    if(share)share.querySelector('span').textContent='Copy view link';
    message([p.querySelector('h2'),v.querySelector('.gi-number'),v.querySelector('.gi-unit')].map(el=>el.textContent).join(' '));
    playLabel();schedule();
    if(interactive)updateUrl(token);
    if(interactive&&(changed||seek))focusWindow();
  }
  function locate(){
    pause();
    const key=full?location.hash.slice(1):'';
    show(states.has(key)?key:tour[0]);
    if(expand)updateUrl(token);
  }
  function jump(id){pause();show(id,true,true)}
  function address(){return site+root.dataset.base+'#'+token}
  async function copy(){
    const url=address();
    try{
      await navigator.clipboard.writeText(url);
      if(url!==address())return;
      share.querySelector('span').textContent='Copied';
      message('View link copied.');
      clearTimeout(ack);ack=setTimeout(()=>{share.querySelector('span').textContent='Copy view link'},2200);
    }catch{
      alternative.hidden=false;const input=alternative.querySelector('input');
      input.value=url;input.focus();input.select();message('The link is selected. Use the copy command.');
    }
  }
  function move(direction){
    const onTrack=tour.includes(token);
    const i=(direction===-1&&!onTrack)?step:step+direction;
    if(i>=0&&i<tour.length)jump(tour[i]);
  }
  function toggle(){
    if(running){pause();return}
    const id=step===tour.length-1?tour[0]:tour[step];
    running=true;show(id,true,true);
  }
  function choose(input){
    const values=view.dataset.combination.split(' ');
    values[Number(input.dataset.param)]=input.value||input.dataset.value;
    const target=all('[data-state]',page).find(s=>s.dataset.combination===values.join(' '));
    if(!target)return;
    pause();show(target.dataset.state,true);
  }
  root.addEventListener('click',e=>{
    const hit=e.target.closest('[data-hit]');
    if(!hit||!view.contains(hit))return;
    const field=params.find(t=>page.contains(t)&&t.dataset.param===hit.dataset.hit&&t.dataset.value===hit.dataset.choice);
    if(field)choose(field);
  });
  function inspectCell(index,focus=false){
    pause();
    for(const table of all('.gi-confusion')){
      const cells=all('[data-inspect]',table);
      const selected=cells[index];
      if(!selected)continue;
      const old=table.querySelector('[aria-pressed=true]');
      old.tabIndex=-1;old.setAttribute('aria-pressed','false');
      selected.tabIndex=0;selected.setAttribute('aria-pressed','true');
      table.nextElementSibling.textContent=selected.getAttribute('aria-label');
      if(focus&&view.contains(table))selected.focus({preventScroll:true});
    }
  }
  for(const table of all('.gi-confusion'))table.addEventListener('click',e=>{
    const button=e.target.closest('[data-inspect]');
    if(button)inspectCell(+button.dataset.inspect);
  });
  params.forEach(control=>control.addEventListener(control.tagName==='SELECT'?'change':'click',()=>choose(control)));
  tabs.forEach(b=>b.addEventListener('click',()=>jump(chapters.get(b.dataset.chapter).dataset.start)));
  points.forEach(b=>b.addEventListener('click',()=>jump(b.dataset.jump)));
  pick.addEventListener('change',()=>jump(chapters.get(pick.value).dataset.start));
  prev.addEventListener('click',()=>move(-1));next.addEventListener('click',()=>move(1));
  play.addEventListener('click',toggle);
  share?.addEventListener('click',()=>{pause();copy()});
  root.addEventListener('keydown',e=>{
    if(e.key==='Escape'){pause();alternative.hidden=true;return}
    if(e.target.tagName!=='BUTTON'||e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.target.hasAttribute('data-inspect')){
      const index=Number(e.target.dataset.inspect),x=index%6;
      const offsets={ArrowLeft:x===0?5:-1,ArrowRight:x===5?-5:1,ArrowUp:-6,ArrowDown:6};
      if(Object.hasOwn(offsets,e.key)){e.preventDefault();inspectCell((index+offsets[e.key]+36)%36,true)}
      return;
    }
    if(!['ArrowRight','ArrowLeft'].includes(e.key))return;
    const sibling=Array.from(e.target.parentElement.children).filter(b=>b.tagName==='BUTTON'&&!b.disabled);
    if(sibling.length<2)return;
    const b=sibling[(sibling.indexOf(e.target)+(e.key==='ArrowRight'?1:-1)+sibling.length)%sibling.length];
    e.preventDefault();b.focus({preventScroll:true});
    if(!b.dataset.cmd)b.click();
  });
  root.addEventListener('click',e=>{if(e.target.closest('a,[data-hear]'))pause()});
  if(full)window.addEventListener('hashchange',locate);
  window.addEventListener('pagehide',pause);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
  if('IntersectionObserver' in window){
    new IntersectionObserver(entries=>{if(!entries[0].isIntersecting&&running)pause()}).observe(artboard);
  }
  root.classList.add('gi-ready');locate();
})();
