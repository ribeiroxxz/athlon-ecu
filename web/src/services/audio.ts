let audio: AudioContext | undefined;
export function enableAudio() { try { audio ??= new AudioContext(); if (audio.state==='suspended') void audio.resume(); } catch { /* Browser without audio keeps NUI controls available. */ } }
/** Original procedural exhaust transient. No recordings or third-party sound assets. */
export function playExhaust(profile: 'single'|'trail'|'sport', volume:number, intensity:number) {
  if (!audio || audio.state !== 'running') return;
  const length = profile==='sport'?0.13:profile==='trail'?0.19:0.16;
  const buffer=audio.createBuffer(1,Math.floor(audio.sampleRate*length),audio.sampleRate);
  const data=buffer.getChannelData(0);
  for(let i=0;i<data.length;i++) { const t=i/audio.sampleRate; data[i]=(Math.random()*2-1)*Math.exp(-t*35)*(0.8+0.2*Math.sin(t*1300)); }
  const source=audio.createBufferSource(); source.buffer=buffer;
  const filter=audio.createBiquadFilter(); filter.type='bandpass'; filter.frequency.value=profile==='sport'?950:profile==='trail'?480:650; filter.Q.value=0.6;
  const gain=audio.createGain(); gain.gain.value=Math.max(0,Math.min(1,volume))*Math.max(0,Math.min(1,intensity))*0.65;
  source.connect(filter).connect(gain).connect(audio.destination); source.start(); source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();};
}
