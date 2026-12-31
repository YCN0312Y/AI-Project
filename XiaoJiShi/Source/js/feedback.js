(function () {
  'use strict';
  const {clamp, paints} = Toss;
  const tau = Math.PI*2;
  class Sounds {
    constructor(enabled) {
      this.enabled = enabled;
      this.clips = new Map();
      this.voiceRequest = 0;
    }
    unlock() {
      if (!this.enabled) return;
      try {
        this.ctx ??= new (window.AudioContext || window.webkitAudioContext)();
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(()=>{});
      } catch { this.enabled = false; }
    }
    stopVoice() {
      this.voiceRequest++;
      if (this.voice) {
        this.voice.stop();
        this.voice=null;
      }
    }
    async speak(id) {
      this.stopVoice();
      const ac=this.ctx, request=this.voiceRequest;
      if (!this.enabled || !ac || !window.KeeperVoice?.[id]) return;
      try {
        if (!this.clips.has(id)) {
          const bytes=Uint8Array.from(atob(window.KeeperVoice[id]),c=>c.charCodeAt(0));
          this.clips.set(id,await ac.decodeAudioData(bytes.buffer));
        }
        if (!this.enabled || request!==this.voiceRequest || document.hidden) return;
        const source=ac.createBufferSource();
        source.buffer=this.clips.get(id);
        source.connect(ac.destination);
        source.onended=()=>{ if (this.voice===source) this.voice=null; };
        this.voice=source;
        source.start();
      } catch {
        // The on-screen line also works on browsers without MP3 decoding.
      }
    }
    tone(f1,f2,duration,level,wave='sine',delay=0) {
      if (!this.enabled || !this.ctx) return;
      const ac = this.ctx, t = ac.currentTime + delay;
      const osc = ac.createOscillator(), gain = ac.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(f1,t);
      osc.frequency.exponentialRampToValueAtTime(f2,t+duration);
      gain.gain.setValueAtTime(.0001,t);
      gain.gain.linearRampToValueAtTime(level,t+.014);
      gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
      osc.connect(gain).connect(ac.destination);
      osc.start(t); osc.stop(t+duration+.01);
    }
    play(name) {
      if (!this.enabled || !this.ctx) return;
      if (name === 'throw') {
        const ac = this.ctx, t = ac.currentTime;
        const noise = ac.createBuffer(1,Math.floor(ac.sampleRate*.31),ac.sampleRate);
        const data = noise.getChannelData(0);
        for (let i=0;i<data.length;i++) data[i] = Math.random()*2-1;
        const src = ac.createBufferSource(), filter = ac.createBiquadFilter(), gain = ac.createGain();
        src.buffer = noise; filter.type='bandpass'; filter.Q.value = 1.1;
        filter.frequency.setValueAtTime(2300,t);
        filter.frequency.exponentialRampToValueAtTime(410,t+.27);
        gain.gain.setValueAtTime(.0001,t);
        gain.gain.linearRampToValueAtTime(.28,t+.075);
        gain.gain.exponentialRampToValueAtTime(.001,t+.3);
        src.connect(filter).connect(gain).connect(ac.destination); src.start();
      } else if (name === 'hit') {
        const f = 345 + Math.random()*64;
        for (const [delay,k] of [[0,1],[.125,.85]]) {
          this.tone(f*k,f*.52,.18,.093,'triangle',delay);
          this.tone(f*k*2.02,f*1.05,.17,.044,'sawtooth',delay);
        }
        this.tone(1550,1670,.34,.12,'sine',.122);
        this.tone(2530,2600,.42,.048,'sine',.15);
      } else if (name === 'miss') {
        this.tone(262,108,.11,.074,'triangle',.152);
        this.tone(282,183,.08,.034,'triangle',.32);
      } else if (name === 'done') {
        this.tone(510,1270,.48,.15,'sine');
        this.tone(1850,2120,.63,.075,'sine',.15);
      } else if (name === 'shoot') {
        // Crisp toy cork air-gun pop!
        this.tone(360,92,.09,.15,'triangle');
        this.tone(980,260,.055,.07,'sine');
      } else if (name === 'pop') {
        // Snappy balloon burst + reward sparkle
        const ac = this.ctx, t = ac.currentTime;
        const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * .09), ac.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ac.sampleRate * .022));
        const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
        src.buffer = buf; f.type = 'highpass'; f.frequency.value = 650;
        g.gain.setValueAtTime(.28, t); g.gain.exponentialRampToValueAtTime(.001, t + .085);
        src.connect(f).connect(g).connect(ac.destination); src.start();
        this.tone(1420, 1780, .24, .10, 'sine', .03);
      } else if (name === 'scratch') {
        this.tone(1600 + Math.random() * 500, 900, .032, .026, 'triangle');
      } else if (name === 'claw') {
        this.tone(240, 320, .14, .06, 'sine');
      } else if (name === 'slip') {
        this.tone(420, 190, .22, .085, 'triangle');
      } else if (name === 'win') {
        this.tone(880, 1320, .18, .10, 'sine');
        this.tone(1320, 1760, .28, .10, 'sine', .10);
      } else if (name === 'mail') {
        this.tone(784, 988, .14, .10, 'sine');
        this.tone(1175, 1568, .26, .11, 'sine', .11);
      } else this.tone(560,880,.1,.067);
    }
  }
  function star(c,x,y,r,alpha,color='#fffed3') {
    c.globalAlpha = alpha;
    c.fillStyle=color;
    c.beginPath();
    c.moveTo(x,y-r);
    c.quadraticCurveTo(x+.12*r,y-.13*r,x+r*.82,y);
    c.quadraticCurveTo(x+.12*r,y+.13*r,x,y+r);
    c.quadraticCurveTo(x-.12*r,y+.13*r,x-.82*r,y);
    c.quadraticCurveTo(x-.12*r,y-.13*r,x,y-r);
    c.fill(); c.globalAlpha=1;
  }
  class Effects {
    constructor(canvas,game) {
      this.g = game;
      this.canvas = canvas;
      this.c = canvas.getContext('2d');
      this.reset();
      this.resize();
      this.motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    reset() {
      this.bursts = [];
    }
    resize() {
      const {w,h} = this.g;
      const dpr = Math.min(1.5,devicePixelRatio || 1);
      this.canvas.width = w*dpr; this.canvas.height = h*dpr;
      this.c.setTransform(dpr,0,0,dpr,0,0);
    }
    hit(shot) {
      const g = this.g;
      this.bursts.push({x:shot.target.x,y:shot.target.y,time:g.time,streak:g.streak,reward:shot.reward});
    }
    burst(b) {
      const c = this.c, {time,w,h,handRadius} = this.g;
      const t = time - b.time, x = b.x*w, y=b.y*h;
      const r = Math.max(39,handRadius);
      const k = Math.min(1,t*1.25);
      if (this.motion) for (let i=0;i<23;i++) {
        const a = i * 2.4;
        const vx = (1.14 + .42*Math.cos(i*4));
        const d = (.2 + k * (2-k)) * r * vx;
        const px = x + Math.cos(a)*d, py = y + Math.sin(a)*d - r*.6*k + r*1.5*k*k;
        if (i%3 === 0) star(c,px,py, r*.181*(1-k),1-k);
        else {
          c.save();
          c.globalAlpha=1-k;
          c.translate(px,py); c.rotate(i + k*9);
          c.fillStyle=paints[i%paints.length];
          c.fillRect(-r*.036,-r*.068,r*.072,r*.14);
          c.restore();
        }
      }
      c.save();
      c.translate(clamp(x,r*.85,w-r*.85),y - r * (.49 + .68 * Math.sqrt(t)));
      c.globalAlpha = clamp((1.08-t)*3.5,0,1);
      c.scale(1+.2*Math.sin(Math.min(1,t*5)*Math.PI),1);
      c.font = '1000 '+ (r*.665) + 'px Arial';
      c.textAlign='center'; c.textBaseline='middle';
      c.fillStyle='#fff474'; c.lineWidth=r*.105; c.lineJoin='round'; c.strokeStyle='#a3430a';
      const text='+'+b.reward+'元';
      c.strokeText(text,0,0); c.fillText(text,0,0);
      if (b.streak>1) {
        c.font='900 '+Math.max(14,r*.259)+'px "Microsoft YaHei",sans-serif';
        c.lineWidth=r*.067; c.fillStyle='#fffefa';
        const label=b.streak+' 连中';
        c.strokeText(label,0,r*.49); c.fillText(label,0,r*.49);
      }
      c.restore();
    }
    draw(pose) {
      const g = this.g, c = this.c, {w,h,time,handY,handRadius:r} = g;
      c.clearRect(0,0,w,h);
      if (this.motion) {
        for (let i=0;i<(g.portrait ? 9 : 17);i++) {
          const k=(time*(.043+.0012*i)+i*.382)%1;
          const x = w * ((i*.618 + k*.16 + .027*Math.sin(i+time*1.33))%1);
          const y = h*(k*.84-.015), s = h*(.0041+.0028*Math.cos(i*1.8));
          c.fillStyle = i%3 ? '#ffb9b6' : '#fff9c4';
          c.globalAlpha = .91 * clamp((1-k)*5,0,1);
          c.beginPath(); c.ellipse(x,y,s*1.48,s*(.56+.42*Math.sin(time*3+i)),time*1.53+i,0,tau); c.fill();
        }
        c.globalAlpha=1;
        if (g.crownId>=0 && g.crownTime>0) {
          const b=g.birds[g.crownId], n=g.neck(b);
          for (let i=0;i<3;i++) {
            const phase=time*2+i*2.094;
            star(c,n.x*w+Math.cos(phase)*b.size*h*.32,
              (n.y-.5*b.size+.135*b.size*Math.sin(phase))*h,
              b.size*h*(.048+.03*Math.sin(phase*2)),.96,'#fff79b');
          }
        }
        if (!pose && (g.remaining || !g.purchased) && g.cooldown<=0) {
          for (let i=0;i<3;i++) {
            const k = Math.sin(time*3.2+2.09*i)*.5+.5;
            star(c,w*.5 + [-.84,.95,-.61][i]*r,handY*h+[-.267,.137,.434][i]*r,r*.158*k,k);
          }
        }
      }

      this.bursts = this.bursts.filter(b=>time-b.time<1.09);
      for (const b of this.bursts) this.burst(b);
    }
  }
  window.Effects=Effects;
  window.Sounds=Sounds;
})();
