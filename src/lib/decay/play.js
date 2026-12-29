// Native controls, direct anchors and deterministic plots. No stored visitor state.
for (const holder of document.querySelectorAll('[data-decay]')) {
  const data=JSON.parse(holder.querySelector('[data-values]').textContent);
  const sections=Array.from(holder.querySelectorAll('[data-plate]'));
  const tabs=Array.from(holder.querySelectorAll('[data-jump]'));
  const hero=holder.closest('[data-paper]')?.querySelector('[data-beam]') ?? holder.querySelector('[data-beam]');
  const current=Object.fromEntries(sections.map(p=>[p.dataset.plate,{...defaults[p.dataset.plate]}]));
  const studio=sections.length>1;
  function change(k,announce=false){
    const panel=sections.find(p=>p.dataset.plate===k);
    if(!panel) return;
    const v=current[k];
    for(const input of panel.querySelectorAll('input')){
      const field=input.name.replace(k+'-','');
      if(input.type==='range'){
        v[field]=input.value;
        panel.querySelector('[data-meter="'+field+'"]').textContent=input.value;
        for(const b of panel.querySelectorAll('[data-step]')){
          const target=+input.value+(+b.dataset.step);
          b.disabled=target<+input.min||target>+input.max;
        }
      } else if(input.checked) v[field]=input.value;
    }
    if(k==='replay'){
      const follow=+v.model>=2;
      for(const group of Array.from(panel.querySelectorAll('fieldset')).slice(1)){
        group.hidden=follow;
        group.disabled=follow;
      }
      panel.querySelector('[data-extended]').hidden=!follow;
      panel.querySelector('[data-phase]').textContent=follow?'Portability check':'Planned test';
    }
    const info=display(k,data,v);
    panel.querySelector('[data-plot]').innerHTML=info.chart;
    panel.querySelector('[data-answer]').innerHTML=summaryHTML(info);
    panel.querySelector('[data-table]').innerHTML=info.table;
    if(announce) panel.querySelector('[data-live]').textContent=panel.querySelector('.dc-stat').innerText+' '+info.message;
    if(k==='mechanisms'&&hero){
      hero.querySelector('[data-bench]').innerHTML=optics(info.means,info.wi,info.ri);
      hero.querySelectorAll('[data-lens]').forEach((b,i)=>{
        b.setAttribute('aria-pressed',String(info.wi===i));
        b.querySelector('span').textContent=info.means[i].toFixed(3);
      });
    }
  }
  function activate(k,move=false){
    if(!studio)return;
    const panel=sections.find(p=>p.dataset.plate===k);
    if(!panel)return;
    tabs.forEach(t=>{
      if(t.dataset.jump===k)t.setAttribute('aria-current','location');
      else t.removeAttribute('aria-current');
    });
    sections.forEach(p=>{p.hidden=p!==panel});
    if(move) holder.scrollIntoView({block:'start',behavior:'instant'});
  }
  function navigate(k,move=false){
    if(studio&&location.hash!=='#'+k) history.pushState(null,'','#'+k);
    activate(k,move);
  }
  for(const panel of sections){
    const k=panel.dataset.plate;
    panel.addEventListener('input',()=>change(k,true));
    panel.addEventListener('click',e=>{
      const btn=e.target.closest('button');
      if(!btn)return;
      if(btn.hasAttribute('data-step')){
        const slider=panel.querySelector('input[type=range]');
        slider.value=+slider.value+(+btn.dataset.step);
        change(k,true);
      }
      if(btn.hasAttribute('data-reset')){
        panel.querySelectorAll('input').forEach(el=>{
          if(el.type==='radio')el.checked=el.defaultChecked;
          else el.value=el.defaultValue;
        });
        change(k,true);
      }
    });
    change(k);
  }
  hero?.querySelectorAll('[data-lens]').forEach(btn=>btn.addEventListener('click',()=>{
    const panel=sections.find(p=>p.dataset.plate==='mechanisms');
    panel.querySelector('input[name=mechanisms-world][value="'+btn.dataset.lens+'"]').checked=true;
    if(studio)navigate('mechanisms',false);
    change('mechanisms',true);
    if(panel.getBoundingClientRect().top>window.innerHeight*.84)holder.scrollIntoView({block:'start'});
  }));
  if(studio){
    tabs.forEach((a,i)=>{
      a.addEventListener('click',ev=>{
        if(ev.metaKey||ev.ctrlKey||ev.shiftKey||ev.altKey)return;
        ev.preventDefault();
        navigate(a.dataset.jump,true);
      });
      a.addEventListener('keydown',ev=>{
        const index={ArrowRight:(i+1)%tabs.length,ArrowLeft:(i+tabs.length-1)%tabs.length,Home:0,End:tabs.length-1}[ev.key];
        if(index===undefined)return;
        ev.preventDefault();
        tabs[index].focus({preventScroll:true});
        navigate(tabs[index].dataset.jump,true);
      });
    });
    const sync=(initial=false)=>{
      const id=location.hash.slice(1);
      if(sections.some(p=>p.id===id)){
        activate(id);
        requestAnimationFrame(()=>holder.scrollIntoView({block:'start',behavior:'instant'}));
      }else if(!id||initial) activate(sections[0].id);
    };
    window.addEventListener('hashchange',()=>sync());
    sync(true);
    // Native scroll restoration and font loading can move a direct link after the first paint.
    const startHash=location.hash;
    if(sections.some(s=>'#'+s.id===startHash)){
      const align=()=>{if(location.hash===startHash)holder.scrollIntoView({block:'start',behavior:'instant'});};
      if(document.readyState!=='complete') window.addEventListener('load',align,{once:true});
    }
  }
  holder.dataset.ready='true';
}
