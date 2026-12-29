// The shared parseCommand and modelInput functions are inlined in this module.
const desk=document.querySelector('[data-instrument="duplex"]');
if(desk && typeof AudioContext==='function'){
  const announce=s=>{desk.querySelector('[data-announce]').textContent=s};
  let context,loading,source,active,epoch=0;
  async function readWord(word){
    const response=await fetch('/experiments/full-duplex-speech/'+word+'.wav',{redirect:'error'});
    if(!response.ok)throw Error('Unavailable sample');
    return parseCommand(await response.arrayBuffer());
  }
  function stop(){
    ++epoch;
    if(source){source.onended=null;source.stop();source.disconnect();source=null}
    if(active){
      active.removeAttribute('data-busy');
      active.setAttribute('aria-label','Hear '+active.querySelector('span').textContent.toLowerCase());
      active=null;
    }
    desk.removeAttribute('data-playing');
  }
  async function playSound(button){
    const same=active===button;
    stop();
    if(same)return;
    const job=epoch;
    active=button;
    const {hear,word,ref}=button.dataset;
    button.dataset.busy='loading';
    button.setAttribute('aria-label','Stop audio');
    try{
      context??=new AudioContext();
      const resumed=context.resume();
      loading??=Promise.all(['down','up'].map(readWord));
      const [[down,up]]=await Promise.all([loading,resumed]);
      if(job!==epoch)return;
      const pcm=modelInput(down,up,word,hear==='mixture'?'microphone':ref);
      const buffer=context.createBuffer(1,pcm.length,16000);
      buffer.getChannelData(0).set(pcm);
      source=context.createBufferSource();
      source.buffer=buffer;
      source.connect(context.destination);
      source.onended=()=>{
        if(job!==epoch)return;
        source.disconnect();source=null;stop();
      };
      source.start();
      button.dataset.busy='playing';
      desk.dataset.playing=hear;
    }catch{
      if(job!==epoch)return;
      loading=null;
      stop();
      const error=button.closest('.gi-plot').querySelector('.gi-audio-error');
      error.hidden=false;
      announce(error.textContent);
    }
  }
  desk.classList.add('gi-can-listen');
  for(const group of desk.querySelectorAll('.gi-audio')){
    const error=document.createElement('p');
    error.className='gi-audio-error gi-foot';
    error.hidden=true;
    error.textContent='Audio unavailable. Try again or use the waveforms above.';
    group.after(error);
    group.addEventListener('click',e=>{
      const button=e.target.closest('[data-hear]');
      if(button){error.hidden=true;playSound(button)}
    });
  }
  desk.addEventListener('studychange',stop);
  desk.addEventListener('keydown',e=>{if(e.key==='Escape')stop()});
  window.addEventListener('pagehide',stop);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
}
