// node dev/boss-voice.cjs pinball.wav turtle.wav
// Dry stereo 48 kHz PCM from Sound, one event per 3.6 s, in profile order.
const fs=require('node:fs'), {execFileSync}=require('node:child_process');
const profiles=require('../Source/js/stallKeeper.js').PROFILES;
const voices=require('../Source/audio/bossVoices.js');
const ffmpeg=process.env.FFMPEG||'ffmpeg';
const ff=(input,...args)=>execFileSync(ffmpeg,['-v','error',...args],{input,windowsHide:true});
const sources=process.argv.slice(2);
const review=[];
function read(path){
  const buf=fs.readFileSync(path);
  if(buf.readUInt32LE(24)!==48000||buf.readUInt16LE(32)!==4||buf.toString('ascii',36,40)!=='data')throw Error('Expected stereo PCM');
  return buf.subarray(44);
}
for(const [idx,role] of ['pinball','turtle'].entries()){
  const raw=read(sources[idx]);
  const events=Object.keys(profiles[role].events);
  if(raw.length!==events.length*691200)throw Error('Wrong duration for '+role);
  for(const name in voices)if(name.startsWith(role+'_')) delete voices[name];
  events.forEach((event,i)=>{
    const key=role+'_'+event+'_0';
    // Match the mechanic's lower register and trim changes of speaker at pauses.
    const rate=role==='pinball'?45000:event==='lose'?41400:48000;
    const from=key==='turtle_leave_0'?1.48:.10;
    const to=key==='turtle_win_0'?1.15:3.59;
    const pcm=raw.subarray(i*691200+Math.round(from*48000)*4,i*691200+Math.round(to*48000)*4);
    const mono=new Float32Array(pcm.length/4);
    let first=mono.length,last=0,peak=0,sum=0;
    for(let j=0;j<mono.length;j++){
      const v=mono[j]=(pcm.readInt16LE(j*4)+pcm.readInt16LE(j*4+2))/2;
      if(Math.abs(v)>530){first=Math.min(first,j);last=j;}
      sum+=v*v;peak=Math.max(peak,Math.abs(v));
    }
    first=Math.max(0,first-4800);last=Math.min(mono.length,last+8900);
    if(last-first<18000)throw Error(key);
    const gain=Math.min(28700/peak,2350/Math.sqrt(sum/(last-first)));
    const buf=Buffer.alloc(2*(last-first));
    for(let j=first;j<last;j++)buf.writeInt16LE(mono[j]*gain*Math.min(1,(j-first)/500,(last-j)/1250),(j-first)*2);
    const mp3=ff(buf,'-f','s16le','-ar',String(rate),'-ac','1','-i','pipe:0','-ar','24000','-codec:a','libmp3lame','-q:a','2','-f','mp3','pipe:1');
    const decoded=ff(mp3,'-f','mp3','-i','pipe:0','-ar','48000','-ac','1','-f','s16le','pipe:1');
    if(Math.abs(decoded.length-buf.length*48000/rate)>9600)throw Error(key);
    review.push(decoded,Buffer.alloc(12000));
    voices[key]=mp3.toString('base64');
  });
}
if(process.env.VOICE_CHECK)fs.writeFileSync(process.env.VOICE_CHECK,Buffer.concat(review));
fs.writeFileSync('Source/audio/bossVoices.js','// Mandarin stall reactions, mono MP3.\n(function(r){const v='+JSON.stringify(voices,null,1)+';\nif(typeof module!=="undefined")module.exports=v;else r.BossVoices=v;})(globalThis);\n');
