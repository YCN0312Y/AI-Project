// 《指临前线》离线重配器。运行 node tools/compose-music.mjs
// 读取 Windows 本机 GM 乐器库，游戏包只包含混音好的 MP3。可用 GM_DLS、FFMPEG 指定路径。
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const dest=path.join(root,'Source','audio')
const work=path.join(root,'verification','score-v2')
const sr=44100
const b=fs.readFileSync(process.env.GM_DLS||path.join(process.env.SystemRoot||'C:/Windows','System32','drivers','gm.dls'))
function chunks(buffer,id){
  const out=[]
  for(let o=0;o+8<=buffer.length;){
    const size=buffer.readUInt32LE(o+4),key=buffer.toString('ascii',o,o+4)
    const type=key==='LIST'?buffer.toString('ascii',o+8,o+12):key
    if(!id||id===type)out.push({type,data:buffer.subarray(o+(key==='LIST'?12:8),o+8+size)})
    o+=8+size+(size&1)
  }
  return out
}
const list=(buffer,key)=>chunks(buffer,key).map(c=>c.data)
const get=(buffer,key)=>list(buffer,key)[0]
const doc=b.subarray(12),waves=list(get(doc,'wvpl'),'wave'),ins=list(get(doc,'lins'),'ins ')

const instruments=new Map(ins.filter(p=>get(p,'insh').readUInt32LE(4)===0)
  .map(p=>[get(p,'insh').readUInt32LE(8),list(get(p,'lrgn'),'rgn ')]))
const samples=new Map()
function sample(program,key){
  const region=instruments.get(program).find(r=>{
    const range=get(r,'rgnh')
    return key>=range.readUInt16LE(0)&&key<=range.readUInt16LE(2)
  })
  if(samples.has(region))return samples.get(region)
  const w=waves[get(region,'wlnk').readUInt32LE(8)],fmt=get(w,'fmt ')
  if(fmt.readUInt16LE(14)!==16||fmt.readUInt16LE(2)!==1)throw Error('需要单声道 PCM16 乐器采样')
  const params=get(region,'wsmp')||get(w,'wsmp'),data=get(w,'data')
  const start=params.readUInt32LE(16)?params.readUInt32LE(28):0
  const loop=params.readUInt32LE(16)?params.readUInt32LE(32):0
  const size=loop?start+loop:data.length/2
  const pcm=new Float32Array(size+1)
  let power=0
  for(let j=0;j<size;j++){
    pcm[j]=data.readInt16LE(j*2)/32768
    power+=pcm[j]**2
  }
  pcm[size]=loop?pcm[start]:0
  const s={pcm,size,loop,hz:fmt.readUInt32LE(4),pitch:params.readUInt16LE(4)-params.readInt16LE(6)/100,rms:Math.sqrt(power/size)}
  samples.set(region,s)
  return s
}

function score(seconds,repeat=false){
  const length=Math.round(seconds*sr),total=length+sr*4
  const L=new Float32Array(total),R=new Float32Array(total)
  let seed=25314
  const variation=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296-.5)
  // 采样以原始录制的起音开始，延音按乐器自身的采样环循环。每声部独立控制弓速、亮度和尾音。
  function play(program,key,time,dur,gain,pan,attack,release,cutoff,decay=0,cents=0){
    const s=sample(program,key)
    const step=s.hz/sr*2**((key-s.pitch+cents/100)/12)
    const offset=Math.round(Math.max(0,time)*sr),end=Math.min(total-offset,Math.floor((dur+release)*sr))
    const a=1-Math.exp(-Math.PI*2*cutoff/sr)
    const level=gain/Math.max(.01,s.rms),left=Math.sqrt(.5-pan*.5)*level,right=Math.sqrt(.5+pan*.5)*level
    const fade=Math.exp(-decay/sr)
    let pos=0,low=0,v=0,body=1
    for(let i=0;i<end;i++){
      if(pos>=s.size){
        if(!s.loop)break
        pos-=s.loop
      }
      const p=Math.floor(pos),frac=pos-p
      low+=a*(s.pcm[p]*(1-frac)+s.pcm[p+1]*frac-low)
      v+=a*(low-v)
      const t=i/sr,e=Math.min(1,t/attack,(dur+release-t)/release)
      const out=v*e*e*(3-2*e)*body
      L[offset+i]+=out*left;R[offset+i]+=out*right
      pos+=step;body*=fade
    }
  }
  function strings(n,t,d,g,p=0,rise=.48,tail=.65){
    for(const side of [-1,1])play(48,n,t+.024+variation()*.034,d,g*.64,p+side*.35,rise,tail,1800,0,side*4+variation()*2)
  }
  function pluck(n,t,g,p=0){
    play(46,n,t,1.1,g,p,.002,.64,3900,2.15)
    play(107,n,t+.013,.82,g*.22,-p,.005,.59,2450,3.35,-3)
  }
  function drum(t,g,n=55,p=0){
    play(116,n,t,.32,g,p,.001,.55,2500,4)
    play(47,n-13,t+.009,.49,g*.53,-p,.003,.6,1450,2.5)
  }
  function bow(n,t,d,g,p){
    play(48,n,t,d,g,p,.034,.15,2600,2.9)
    play(45,n,t+.012,d,g*.54,p,.003,.18,1750,4)
  }
  return {L,R,length,repeat,play,strings,pluck,drum,bow,variation}
}

// 混响采用八路不同长度的反馈延迟，反射逐次吸收高频。循环曲将尾响叠回开头。
function mix({L,R,length,repeat},wet){
  const lines=[1429,1699,1847,2143,2341,2671,2999,3253].map(n=>new Float32Array(n))
  const state=new Float64Array(8)
  let dl=0,dr=0
  for(let i=0;i<L.length;i++){
    let sum=0
    for(let k=0;k<8;k++){
      const line=lines[k]
      state[k]+=.39*(line[i%line.length]-state[k])
      sum+=state[k]
    }
    for(let k=0;k<8;k++){
      const line=lines[k]
      line[i%line.length]=(k%2?R[i]:L[i])*(k%4<2?1:-1)+.795*(state[k]-sum*.25)
    }
    dl+=.004*(L[i]-dl);dr+=.004*(R[i]-dr)
    L[i]=L[i]-dl+wet*(state[0]+state[5]-state[3]+state[6])
    R[i]=R[i]-dr+wet*(state[2]+state[7]-state[1]+state[4])
    if(repeat&&i>=length){L[i-length]+=L[i];R[i-length]+=R[i]}
  }
  const buf=Buffer.alloc(length*8)
  let power=0
  for(let i=0;i<length;i++)power+=L[i]**2+R[i]**2
  const gain=.112/Math.sqrt(power/(2*length))
  for(let i=0;i<length;i++){
    const fade=repeat?1:Math.min(1,(length-i)/(.52*sr))
    buf.writeFloatLE(.87*Math.tanh(gain*L[i])*fade,i*8)
    buf.writeFloatLE(.87*Math.tanh(gain*R[i])*fade,i*8+4)
  }
  return buf
}

function composeWorldMap(){
  const beat=60/76
  const track=score(64*beat,true)
  const {strings,pluck,play,variation}=track
  const chords = [
    { bass: 38, pad: [50, 57, 62] }, // Dm
    { bass: 36, pad: [48, 55, 60] }, // C
    { bass: 34, pad: [46, 53, 57] }, // Bbmaj7
    { bass: 33, pad: [45, 52, 57] }, // Am
    { bass: 43, pad: [50, 55, 58] }, // Gm
    { bass: 38, pad: [50, 53, 57] }, // Dm
    { bass: 36, pad: [48, 55, 60] }, // C
    { bass: 33, pad: [45, 52, 57] }, // Am(sus)
    { bass: 38, pad: [50, 57, 62] }, // Dm
    { bass: 41, pad: [53, 57, 60] }, // F
    { bass: 36, pad: [48, 55, 60] }, // C
    { bass: 38, pad: [50, 57, 62] }, // Dm
    { bass: 34, pad: [46, 53, 58] }, // Bb
    { bass: 36, pad: [48, 55, 60] }, // C
    { bass: 33, pad: [45, 52, 57] }, // Am
    { bass: 38, pad: [50, 57, 62] }, // Dm
  ]

  // 地图主题，在拨弦和远处的木管间交替
  const fluteNotes = [
    // A段（1-4小节）：沉思眺望山河
    [0, 0.5, 1.5, 69], [0, 2.0, 1.0, 67], [0, 3.0, 1.5, 65],
    [1, 1.0, 2.0, 67], [1, 3.0, 1.0, 69],
    [2, 0.0, 2.5, 74], [2, 2.5, 1.5, 72],
    [3, 0.0, 3.0, 69],
    // A'段（5-8小节）：乡土温度与坚定
    [4, 0.5, 1.5, 67], [4, 2.0, 1.0, 65], [4, 3.0, 1.0, 62],
    [5, 0.0, 2.5, 65], [5, 2.5, 1.5, 69],
    [6, 0.0, 2.0, 67], [6, 2.0, 2.0, 64],
    [7, 0.0, 3.2, 62],
    // B段（9-12小节）：略微开阔（配圆号呼应）
    [8, 0.0, 1.5, 74], [8, 1.5, 0.5, 76], [8, 2.0, 2.0, 77],
    [9, 0.0, 1.5, 76], [9, 1.5, 1.0, 74], [9, 2.5, 1.5, 72],
    [10, 0.0, 2.0, 69], [10, 2.0, 1.0, 72], [10, 3.0, 1.0, 74],
    [11, 0.0, 3.0, 69],
    // 尾声（13-16小节）：归于沉静准备
    [12, 0.5, 1.5, 70], [12, 2.0, 1.0, 69], [12, 3.0, 1.0, 67],
    [13, 0.0, 2.0, 67], [13, 2.0, 2.0, 65],
    [14, 0.0, 1.5, 64], [14, 1.5, 1.0, 67], [14, 2.5, 1.5, 65],
    [15, 0.0, 3.4, 62],
  ]


  chords.forEach(({bass,pad},bar)=>{
    const t=bar*4*beat
    const strength=bar>=8&&bar<12?1:.74
    strings(bass,t,3.58*beat,.71*strength,-.12,.54,.9)
    pad.forEach((n,j)=>strings(n,t+.073*j,3.36*beat,(j===1?.41:.31)*strength,.23*(j-1),.7,.95))
    pluck(pad[0],t,.75,-.31)
    if(bar%4!==3)pluck(pad[1],t+beat*(bar%2?1.5:2.5),.51,.39)
    if(bar>=8&&bar<12)pluck(pad[2],t+beat*3.5,.41,.23)
  })
  for(const [bar,off,len,n] of fluteNotes){
    const t=(bar*4+off)*beat+.055+variation()*.028
    if(bar<4||bar>=12)pluck(n,t,1.06+variation()*.16,.13)
    if(bar>=8&&bar<12){
      play(73,n,t,len*beat*.82,.31,-.17,.16,.32,2100,.25)
      if(off===0)pluck(n-12,t,.66,.21)
    }
    if(bar===5||bar===6)pluck(n-12,t,.81,.18)
  }
  return mix(track,.175)
}

function composeBattle(){
  const beat=60/112
  const track=score(64*beat,true)
  const {strings,drum,bow,play,variation}=track
  const roots = [38, 38, 34, 36, 38, 34, 36, 33, 43, 38, 34, 36, 38, 34, 36, 38]
  const fifths = [45, 45, 41, 43, 45, 41, 43, 40, 50, 45, 41, 43, 45, 41, 43, 45]
  const pads = [
    [50, 53, 57], [50, 53, 57], [46, 50, 53], [48, 52, 55],
    [50, 53, 57], [46, 50, 53], [48, 52, 55], [45, 49, 52],
    [50, 55, 58], [50, 53, 57], [46, 50, 53], [48, 52, 55],
    [50, 53, 57], [46, 50, 53], [48, 52, 55], [50, 53, 57],
  ]


  for(let bar=0;bar<16;bar++){
    const base=bar*4*beat
    const root=roots[bar],fifth=fifths[bar],lift=bar>=8&&bar<15
    strings(root,base,3.65*beat,.69,-.16,.12,.39)
    if(bar>=4)for(const [j,n] of pads[bar].entries()){
      strings(n+(lift?12:0),base,3.4*beat,j===0?.33:.26,(j-1)*.25,.27,.49)
    }
    const pulse=bar%4===3?[0,2,3,4,7]:lift?[0,1,2,3,4,5,6,7]:[0,1,3,4,6]
    for(const k of pulse){
      const t=base+k*beat*.5+.009+variation()*.013
      const n=k===6||k===3?fifth:root+12
      bow(n,t,beat*.34,k%4===0?1.35:.79,k%2?.22:-.25)
      if(lift&&k%2===0)bow(pads[bar][k/2%3]+12,t+.015,.13,.52,.32)
    }
    drum(base,1.82,55)
    if(bar>=4){
      for(const k of [1,3])play(116,80,base+beat*k+.018,.09,lift?.65:.44,.18,.001,.14,3900,9)
    }
    if(bar%4!==3)drum(base+beat*2,1.19,59,-.17)
    if(bar%2||lift)drum(base+beat*3.5,.94,64,.24)
    if(bar%4===3)for(const k of [2.5,3,3.25])drum(base+beat*k,.72,62+Math.round(k*2),-.24)
  }
  // 低声部留下号角回应，避免整场都在抢旋律。
  for(const [bar,n] of [[4,62],[5,65],[6,67],[7,64],[12,69],[13,65],[14,67],[15,62]]){
    play(60,n,(bar*4+.1)*beat,2.65*beat,.45,-.13,.21,.36,1650,.18)
  }
  return mix(track,.127)
}

function composeVictory(){
  const track=score(3.45),{strings,drum,play,pluck}=track
  drum(0,1.44,60)
  for(const [t,n] of [[0,62],[.205,66],[.395,69],[.76,74]]){
    pluck(n,t,1.52,.19)
    play(60,n-12,t,n===74?1.08:.165,.91,-.18,.048,.27,2300,.18)
  }
  drum(.76,1.72,55)
  for(const n of [38,50,57,66,69])strings(n,.71,1.1,.48,(n-55)*.018,.105,.82)
  pluck(81,.82,.62,-.31)
  return mix(track,.15)
}

function composeDefeat(){
  const track=score(4.25),{strings,drum,pluck}=track
  drum(.02,1.36,52)
  strings(38,0,2.06,.65,-.1,.29,1.62)
  strings(53,.06,1.8,.42,.14,.46,1.35)
  for(const [t,n] of [[.02,62],[.66,60],[1.36,57]]){
    pluck(n,t,1.36,.13)
    strings(n-12,t,.57,.36,-.21,.17,.67)
  }
  pluck(50,1.42,.92,-.22)
  return mix(track,.19)
}

fs.mkdirSync(work,{recursive:true})
const ffmpeg=process.env.FFMPEG||'ffmpeg'
for(const [id,compose] of Object.entries({'world-map':composeWorldMap,battle:composeBattle,victory:composeVictory,defeat:composeDefeat})){
  const mixdown=compose(),wav=path.join(work,id+'.wav'),mp3=path.join(dest,id+'.mp3')
  execFileSync(ffmpeg,['-v','error','-y','-f','f32le','-ar',String(sr),'-ac','2','-i','pipe:0','-c:a','pcm_s16le',wav],{input:mixdown})
  execFileSync(ffmpeg,['-v','error','-y','-i',wav,'-codec:a','libmp3lame','-b:a','112k','-write_xing','1',mp3])
  console.log(id,(mixdown.length/8/sr).toFixed(2)+'s',Math.round(fs.statSync(mp3).size/1024)+' KB')
}

