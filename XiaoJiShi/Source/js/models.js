// Original toy models. Y is up, +Z is the goose's bill, one unit is a goose.
(function (T) {
  'use strict';
  const PI = Math.PI;
  const snow = '#fffaf0', cream = '#ffe6c6', orange = '#ff9220', eye = '#351c26';
  const gold = '#ffb10d', red = '#ff3d22';
  // A warm key light, sky fill, ground bounce and a soft rim.
  const toy = new T.ShaderMaterial({
    vertexShader: `
      attribute vec4 tint;
      varying vec4 paint;
      varying vec3 normalV;
      void main() {
        paint = tint;
        normalV = normalMatrix * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec4 paint;
      varying vec3 normalV;
      void main() {
        vec3 n = normalize(normalV);
        vec3 sun = normalize(vec3(-.55,.79,.47));
        vec3 halfV = normalize(sun + vec3(0.,0.,1.));
        float d = dot(n,sun);
        float l = smoothstep(-.83,.79,d);
        float rim = pow(1. - max(0.,n.z), 2.);
        float spec = pow(max(0.,dot(halfV,n)),42.);
        vec3 shade = mix(vec3(.59,.585,.675),vec3(1.045,1.012,.975),l);
        vec3 color = paint.rgb * shade;
        color += vec3(.125,.077,.029) * max(-n.y,0.);
        color += vec3(.23,.175,.088) * rim * smoothstep(-.6,.76,n.y + n.x*.44);
        color += vec3(1.,.99,.86) * spec * paint.w;
        color += max(d,0.) * vec3(.014,.011,.006);
        gl_FragColor=vec4(color,1.);
      }`
  });
  const shapes = new Map();
  const colors = new Map();
  function rgb(hex) {
    if (Array.isArray(hex)) return hex;
    if (colors.has(hex)) return colors.get(hex);
    const n = parseInt(hex.slice(1), 16);
    const values = [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
    colors.set(hex, values);
    return values;
  }
  const sphere = new T.SphereGeometry(1, 18, 12);
  const medium = new T.SphereGeometry(1, 14, 9);
  const detail = new T.SphereGeometry(1, 10, 7);
  const small = new T.SphereGeometry(1, 7, 5);
  const dot = new T.SphereGeometry(1, 6, 4);
  // Bake local transformations and contact shading once per rigid piece.
  // Each articulated part is drawn in one call and shares its geometry across the flock.
  function sculpt(name, build) {
    if (!shapes.has(name)) {
      const pos = [], norm = [], tint = [], idx = [];
      function piece(g, shade, x, y, z, a, b, c, rx = 0, ry = 0, rz = 0, gloss = .11, ao) {
        const start = pos.length / 3;
        const rot = new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz));
        const v = new T.Vector3(), n = new T.Vector3();
        const att = g.attributes;
        for (let i = 0; i < att.position.count; i++) {
          v.fromBufferAttribute(att.position, i);
          const col = rgb(typeof shade === 'function' ? shade(v, i) : shade);
          const light = ao ? ao(v) : 1;
          v.set(v.x * a, v.y * b, v.z * c).applyQuaternion(rot);
          n.fromBufferAttribute(att.normal, i);
          n.set(n.x / a, n.y / b, n.z / c).normalize().applyQuaternion(rot);
          pos.push(v.x + x, v.y + y, v.z + z);
          norm.push(n.x, n.y, n.z);
          tint.push(col[0] * light, col[1] * light, col[2] * light, gloss);
        }
        for (const j of g.index.array) idx.push(j + start);
      }
      const prop = name.startsWith('market') && !/player|vendor/i.test(name);
      function oval(col, x, y, z, a, b, c, ...rest) {
        // Preserve smooth face and breast silhouettes. Small details cover just a few pixels.
        const r = Math.max(a,b,c) * (prop ? .44 : name==='fencePost' ? .32 : 1);
        piece(r > .193 ? sphere : r > .123 ? medium : r > .074 ? detail : r > .026 ? small : dot,
          col, x, y, z, a, b, c, ...rest);
      }
      function donut(col, x, y, z, r, thickness, rx, ry = 0, rz = 0) {
        piece(new T.TorusGeometry(r, thickness, 8, 26), col,x,y,z, 1,1,1,rx,ry,rz,.37);
      }
      build(oval, piece, donut);
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos,3));
      geo.setAttribute('normal', new T.Float32BufferAttribute(norm,3));
      geo.setAttribute('tint', new T.Float32BufferAttribute(tint,4));
      geo.setIndex(idx);
      shapes.set(name, geo);
    }
    return new T.Mesh(shapes.get(name), toy);
  }
  // A smooth varying profile connects the breast to the back of the head.
  function neckSurface() {
    const samples = [
      [.30,.167,.175,.095],[.37,.166,.163,.103],[.445,.147,.145,.113],
      [.51,.121,.125,.13],[.56,.108,.111,.147],[.61,.098,.103,.166],
      [.66,.096,.102,.184],[.70,.099,.099,.198],[.74,.113,.115,.21],
      [.79,.13,.126,.213],[.84,.123,.121,.216]
    ];
    const vertices = [], ids = [];
    samples.forEach(([y,rx,rz,z],j) => {
      for (let i = 0; i < 28; i++) {
        const a = i * PI / 14, u = j*28+i, v = j*28+(i+1)%28;
        vertices.push(rx*Math.sin(a),y,z+rz*Math.cos(a));
        if (j > 0) ids.push(u-28,v-28,v, u-28,v,u);
      }
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(vertices,3));
    g.setIndex(ids);
    g.computeVertexNormals();
    return g;
  }
  function plumage(t) {
    t=Math.min(1,Math.max(0,t));
    return [.60 + t*.35, .65 + t*.286, .725 + t*.198];
  }
  function torso(gray) {
    return sculpt('body'+gray, (o,p) => {
      o(gray?v=>plumage((v.z*.56-v.y*.7-.065)*2.32):snow, 0,.323,-.04, .268,.227,.375, .012,0,0,.048,
        v => .995 - .19 * Math.max(0, v.y) * Math.max(0,v.z) - .121 * Math.abs(v.x)**3);
      o(gray?'#787682':cream, 0,.409,-.33, .16,.083,.184,.53);
      o(gray?'#9c99a0':snow, 0,.421,-.368,.106,.068,.18,.58);
      p(neckSurface(),gray ? v=>plumage((v.z-.115)*6.3) : snow,0,0,0,1,1,1,0,0,0,.048,v => 1-.17*Math.max(0,(v.y-.54)/.18));
    });
  }
  function face(gray) {
    return sculpt('face' + gray, o => {
      const cap = gray?'#8894ac':snow;
      o(gray ? v=>plumage((.46*v.z-v.y+.04)*2.15) : snow,0,.01,0,.201,.197,.195,0,0,0,.047, v => 1 - Math.max(0,-v.y) * .025);
      // Little swept feathers.
      o(cap,-.014,.177,-.035,.046,.076,.042,-.85,0,.46);
      o(gray?'#777684':cream,.03,.177,-.047,.043,.065,.035,-1.16,0,-.32);
      for (const s of [-1,1]) {
        o('#ffb59b',s*.158,-.028,.103,.052,.03,.011,.18,s*.96,0,.03);
        o('#ff937a',s*.159,-.026,.11,.034,.021,.006,.14,s*.96,0,.03);
      }
      // Rounded bill with a smiling seam, two small nostrils and a highlight.
      o('#ff7808',0,-.049,.223,.083,.036,.097,.105);
      o('#a53b0c',0,-.033,.225,.091,.021,.105,.085);
      o(orange,0,-.016,.226,.096,.045,.108,.065,0,0,.28);
      o('#ff950d',0,.002,.185,.066,.051,.061,.14,0,0,.27);
      for (const s of [-1,1]) o('#ae4a11',s*.037,.025,.244,.007,.004,.012,.3,0,0,.02);
    });
  }
  function crown() {
    return sculpt('crown', (o,p,ring) => {
        p(new T.CylinderGeometry(.113,.085,.071,28),gold,0,.217,0, 1,1,1,0,0,0,.42);
        ring('#ffcf12',0,.188,0,.094,.016,PI/2);
        for (let i=0; i<6; i++) {
          const a = i * PI / 3;
          const x = Math.sin(a)*.098, z = Math.cos(a)*.098;
          p(new T.CylinderGeometry(.01,.054,.093,12),'#ffbe08',x,.275,z,1,1,1,.24*Math.cos(a),0,-.24*Math.sin(a),.44);
          o('#ffdb35',x*1.12,.326,z*1.12,.019,.019,.019);
        }
        o(red,0,.222,.106,.025,.026,.013,0,0,0,.66);
        for (const s of [-1,1]) o('#f5351b',s*.091,.222,.055,.017,.02,.017,0,0,0,.68);
    });
  }
  function eyes() {
    return sculpt('eyes',o => {
      for (const s of [-1,1]) {
        o('#ffe3bc',s*.114,.043,.151,.036,.049,.016,-.145,s*.64);
        o(eye,s*.118,.044,.158,.036,.048,.019,-.145,s*.64,0,.13);
        o('#ffffff',s*.126-.009,.063,.174,.012,.014,.008,0,0,0,.24);
        o('#ffddb8',s*.126+.008,.031,.173,.006,.006,.005);
      }
    });
  }
  function wing(s,gray) {
    return sculpt('wing'+s+gray, o=>{
      o(gray?'#59647d':'#ecd0ac',s*.011,-.037,-.113,.079,.139,.225,.16);
      o(gray?'#98a5bc':snow,s*.028,-.014,-.119,.085,.131,.208,.25);
      for (let i=0;i<3;i++) {
        o(gray?['#bcc8da','#97a5bb','#76849e'][i]:(i===2 ? '#fff3db' : snow),s*(.058-i*.002), .046-.066*i,-.236+.026*i,
          .045,.046,.137,.47-i*.14,0,0,.04);
      }
    });
  }
  function foot() {
    return sculpt('foot', o => {
      o('#ed6605',0,.119,0,.035,.106,.033);
      o(orange,0,.035,.042,.074,.03,.109,-.04);
      for (let j=-1;j<=1;j++) o('#ff8a0b',j*.048,.033,.103-Math.abs(j)*.013,.037,.027,.072,0,j*.32);
    });
  }
  function bird(gray) {
    const root = new T.Group(), torsoRig = new T.Group(), head = new T.Group();
    const lids = eyes(), limbs = [];
    head.add(lids); head.position.set(0,.814,.218);
    torsoRig.add(head);
    root.add(torsoRig);
    for (const side of [-1,1]) {
      const paddle = foot(), arm = wing(side,gray);
      arm.position.set(side*.207,.376,.02);
      torsoRig.add(arm); root.add(paddle);
      limbs.push({side,paddle,arm});
    }
    const tiara=crown();
    head.add(face(gray),tiara); torsoRig.add(torso(gray));
    return {root, torsoRig, head, lids, limbs, tiara};
  }
  function hoop(color,light=false,batch=false) {
    const mesh = sculpt('hoop'+(batch?'batch':color)+light, (o,p) => {
      // Use separate revolved sections to keep the painted bands sharp at every angle.
      let a = 0;
      for (let i = 0; i < 4; i++) {
        for (const [len,paint] of [[.716,color],[.029,'#ffcc41'],[.226,'#fff6d6'],[.029,'#ffcc41']]) {
          const arc = len * PI / 2;
            p(new T.TorusGeometry(1,.082,light?6:10,Math.ceil(len*(light?11:20)),arc),paint,0,0,0,1,1,1,0,0,a,batch && paint===color ? -.47 : .47);
          a += arc;
        }
      }
    });
    // Negative gloss marks the coloured sections for per-instance paint.
    if (batch) mesh.userData.dye=rgb(color);
    return mesh;
  }
  // Reusable varnished timber sections, with the post base at ground level.
  function fencePost() {
    return sculpt('fencePost',(o,p)=>{
      const band=(color,y,h,rt,rb=rt)=>p(new T.CylinderGeometry(rt,rb,h,10),
        color,0,y,0,1,1,1,0,0,0,.27);
      band('#a95620',.46,.92,.185,.207);
      band('#7d361a',.082,.162,.215);
      band('#e19741',.167,.048,.214);
      band('#713111',.83,.095,.206);
      band('#ffba49',.88,.058,.21);
      band('#e7832e',.947,.098,.238,.215);
      band('#ffd979',1.012,.037,.20,.237);
      o('#fabb59',0,1.025,0,.20,.036,.20);
      o('#ffd579',0,.60,.19,.052,.052,.022);
    });
  }
  function fenceRail() {
    return sculpt('fenceRail',(o,p)=>{
      p(new T.CylinderGeometry(1,1,1,9,1,true),'#c5742b',0,0,0,1,1,1,0,0,0,.18);
      for(const side of [-1,1]) {
        p(new T.CylinderGeometry(1.055,1.055,.016,9,1,true),'#f5b660',
          0,side*.438,0,1,1,1,0,0,0,.16);
      }
    });
  }
  const quad = new T.PlaneGeometry(2,2);
  const shadowFragment = `
      varying float shadowGain, rimGain;
      varying vec2 coords;
      void main(){
        float d=dot(coords,coords);
        float edge=(1.-smoothstep(.28,.97,d))*.36 + .64*exp(-4.7*d);
        // Contact with the ground leaves a thin shadow under the rim.
        float rim=1.-smoothstep(.025,.16,abs(sqrt(d)-.74));
        gl_FragColor=vec4(.19,.12,.085,edge*shadowGain+rimGain*rim);
      }`;
  const shadowMat = new T.ShaderMaterial({
      transparent:true, depthWrite:false, uniforms:{strength:{value:1},contact:{value:0}},
    vertexShader:`
      uniform float strength, contact;
      varying float shadowGain, rimGain;
      varying vec2 coords;
      void main(){
        shadowGain=strength;
        rimGain=contact;
        coords=position.xy;
        gl_Position=projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:shadowFragment
  });
  function shadow() { return new T.Mesh(quad,shadowMat.clone()); }
  window.Toy = {shadowFragment,bird,hoop,shadow,fencePost,fenceRail,material:toy,sculpt,rgb};
})(THREE);
