// The two unmodified one-second WAVs in this experiment have canonical PCM headers.
export function parseCommand(bytes) {
  if (!(bytes instanceof ArrayBuffer) || bytes.byteLength !== 32044) throw Error('Expected one second of PCM');
  const dv = new DataView(bytes);
  const matches = (pos, literal) => [...literal].every((c,i)=>dv.getUint8(pos+i)===c.charCodeAt(0));
  if (!matches(0,'RIFF') || !matches(8,'WAVEfmt ') || !matches(36,'data') ||
      dv.getUint32(4,true)!==32036 || dv.getUint32(16,true)!==16 ||
      dv.getUint16(20,true)!==1 || dv.getUint16(22,true)!==1 ||
      dv.getUint32(24,true)!==16000 || dv.getUint32(28,true)!==32000 ||
      dv.getUint16(32,true)!==2 || dv.getUint16(34,true)!==16 ||
      dv.getUint32(40,true)!==32000) throw Error('Unexpected source format');
  return Float32Array.from({length:16000},(_,i)=>dv.getInt16(44+2*i,true)/32768);
}

export function modelInput(down,up,word,condition) {
  if (![down,up].every(y=>y instanceof Float32Array && y.length===16000) ||
      !['up','down'].includes(word) || !['microphone','exact','gain_0.8','late_10ms'].includes(condition))
    throw Error('Unknown experiment');
  const far=word==='up'?up:down;
  const out=new Float32Array(16000);
  for(let i=0;i<out.length;i++) {
    const reference=condition==='microphone'?0:condition==='exact'?far[i]:
      condition==='gain_0.8'?Math.fround(Math.fround(0.8)*far[i]):i<160?0:far[i-160];
    out[i]=up[i]+down[i]-reference;
    if (!Number.isFinite(out[i]) || Math.abs(out[i])>1) throw Error('Playback exceeds range');
  }
  return out;
}
