// Fixed exterior of the outdoor claw machine, in the same coordinates as the play bed.
(function (T, Toy, MarketToy) {
  'use strict';
  const PI = Math.PI;
  const ground = -1.68;

  // Rounded enamel casing. Only the bevels need subdivisions.
  function casing(w, h, d, radius) {
    const half = [w/2, h/2, d/2];
    const r = Math.min(radius, ...half);
    const core = half.map(v => v - r);
    const vertices = [], normals = [], indices = [];
    for (let axis = 0; axis < 3; axis++) {
      const u = (axis + 1) % 3, v = (axis + 2) % 3;
      const cuts = i => [-half[i], -core[i]-r*.46, -core[i], core[i], core[i]+r*.46, half[i]];
      const xs = cuts(u), ys = cuts(v);
      for (const sign of [-1, 1]) {
        for (let y = 0; y < ys.length; y++) {
          for (let x = 0; x < xs.length; x++) {
            const p = [];
            p[axis] = half[axis] * sign;
            p[u] = xs[x] * sign;
            p[v] = ys[y];
            const center = p.map((s,i) => Math.min(core[i], Math.max(-core[i], s)));
            const n = p.map((s,i) => s - center[i]);
            const length = Math.hypot(...n);
            const k = vertices.length / 3;
            for (let i = 0; i < 3; i++) {
              normals.push(n[i] / length);
              vertices.push(center[i] + r*n[i]/length);
            }
            const prev = k - xs.length;
            if (x && y) indices.push(prev-1,prev,k, prev-1,k,k-1);
          }
        }
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(vertices,3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(normals,3));
    geo.setIndex(indices);
    return geo;
  }

  function install(scene) {
    const pink = '#ff729c', rose = '#d84770', mint = '#35cabe', cream = '#fff3d1';
    const gold = '#ffbd39', dark = '#49354c';
    const shell = Toy.sculpt('clawEnamel', (o,p) => {
      const panel = (color, x,y,z, w,h,d,r) =>
        p(casing(w,h,d,r), color,x,y,z,1,1,1,0,0,0,.44);
      const disc = (color,x,y,z,r) =>
        p(new T.CylinderGeometry(r,r,.04,24),color,x,y,z,1,1,1,PI/2,0,0,.45);
      // Marquee above the gantry. The game's illustrated sign sits between the bulbs.
      panel(rose,0,3.68,0,4.97,.64,3.56,.16);
      panel(pink,0,3.73,.02,4.99,.57,3.58,.15);
      panel(cream,0,3.38,1.67,4.83,.1,.24,.046);
      panel('#ffb6c6',0,3.74,1.79,4.75,.40,.12,.059);
      for (const s of [-1,1]) {
        for (let j=0;j<4;j++) {
          const x = s*(1.27+j*.30);
          disc(rose,x,3.74,1.858,.115);
          o('#fff7b3',x,3.74,1.88,.087,.087,.069,0,0,0,.62);
        }
        panel(s < 0 ? mint : pink,s*2.286,1.7,1.59,.29,3.45,.27,.10);
        panel(cream,s*2.16,1.7,1.66,.032,3.34,.04,.014);
        for(let i=0;i<10;i++) {
          o('#fff8d2',s*2.286,.23+.32*i,1.736,.046,.046,.026,0,0,0,.4);
        }
        for(const z of [-1.21,1.32]) {
          const x = s*1.98;
          panel(dark,x,-1.48,z,.34,.24,.32,.06);
          o('#3e3242',x,-1.55,z,.14,.13,.105);
          disc('#adb7cc',x,-1.55,z+.103,.057);
        }
      }
      // Lower cupboard, plinth, projecting console and retrieval hatch.
      panel(mint,0,-.78,-.65,4.74,1.38,1.9,.10);
      panel(mint,.82,-.78,.94,3.10,1.38,1.32,.10);
      panel(mint,-2.255,-.78,.94,.23,1.38,1.32,.08);
      panel('#1f938e',0,-1.373,0,4.78,.15,3.23,.064);
      panel('#ffedbd',0,-1.277,1.593,4.56,.033,.028,.012);
      panel(rose,0,-.225,1.73,4.88,.30,.75,.13);
      panel(pink,0,-.17,1.73,4.9,.27,.78,.12);
      panel(cream,0,-.032,1.75,4.64,.054,.67,.022);
      // Open well with clear corner guards and a lined receiving compartment.
      const well = -1.48, bay = -1.435;
      panel('#1e293e',bay,-.65,.32,1.46,1.30,.15,.05);
      panel('#35465a',bay,-1.27,1.04,1.45,.12,1.45,.045);
      for (const sign of [-1,1]) {
        const x = bay+sign*.696;
        panel('#30445c',x,-.67,.975,.08,1.32,1.29,.03);
        panel('#136d77',bay+sign*.755,-.83,1.61,.17,.93,.13,.05);
        panel(cream,bay+sign*.744,-.83,1.666,.126,.88,.14,.05);
        for (const y of [-.535,-1.127]) disc('#859eaa',bay+sign*.744,y,1.73,.028);
      }
      for (const y of [-.432,-1.245]) panel(cream,bay,y,1.669,1.59,.108,.142,.046);
      panel('#7e96a5',bay,-1.209,1.616,1.364,.046,.208,.018);
      panel('#bddde4',well,.025,.393,1.23,.076,.099,.024);
      panel('#bddde4',-.91,.025,.92,.099,.076,1.11,.024);
      // Stainless-steel funnel, with a shadowed seam where the liner turns down.
      panel('#7392a4',well,-.075,.41,1.14,.171,.032,.011);
      panel('#e8f3ef',well,-.026,.435,1.15,.022,.034,.009);
      p(MarketToy.boxGeo(1.14,.235,.027),'#496177',well,-.244,.467,1,1,1,-.49,0,0);
      for(const side of [-1,1]) {
        const x=well+side*.566;
        panel('#708398',x,-.092,.915,.03,.194,1.036,.01);
        panel('#c2d5de',x,.005,.915,.04,.04,1.05,.015);
        p(MarketToy.boxGeo(.028,.23,1.04),'#394c60',x-side*.046,-.279,.92,1,1,1,0,0,-side*.41);
      }
      panel('#57768a',well,-.052,1.448,1.21,.124,.06,.025);
      for (const [x,z] of [[-2.05,.4],[-.91,.4],[-.91,1.43]]) {
        panel('#93bdc6',x,.215,z,.04,.42,.04,.015);
        for (const y of [.069,.394]) {
          panel('#deedf3',x,y,z,.084,.092,.084,.025);
          disc('#617787',x,y,z+.032,.018);
        }
      }
      panel('#e3fcf9',well,.424,.4,1.17,.027,.046,.012);
      panel('#e3fcf9',-.91,.424,.92,.046,.027,1.06,.012);
      // Coin acceptor, return button, keyhole and speaker slots.
      panel('#1a8888',1.52,-.83,1.61,.93,.79,.14,.06);
      panel('#fff1cb',1.52,-.81,1.68,.84,.7,.12,.055);
      panel('#314458',1.52,-.81,1.73,.72,.58,.072,.034);
      disc(gold,1.39,-.80,1.786,.184);
      panel(dark,1.39,-.80,1.817,.046,.254,.038,.015);
      disc('#f45b43',1.733,-.80,1.79,.092);
      disc(cream,.818,-.803,1.617,.071);
      disc(dark,.818,-.803,1.643,.029);
      for(let i=-2;i<=2;i++) panel('#187979',.215+i*.133,-.81,1.604,.056,.39-.053*Math.abs(i),.05,.024);
      // Ball-top joystick and illuminated push button on the projecting shelf.
      for (const x of [-.82,.84]) {
        p(new T.CylinderGeometry(.186,.203,.07,22),dark,x,.02,1.856,1,1,1,0,0,0,.54);
        p(new T.CylinderGeometry(.158,.164,.05,22),gold,x,.065,1.856,1,1,1,0,0,0,.54);
      }
    });
    scene.add(shell);
    const stick = Toy.sculpt('clawStick', (o,p) => {
      p(new T.CylinderGeometry(.038,.04,.25,12),'#e6e9f5',0,.112,0,1,1,1,0,0,0,.54);
      o('#fd4337',0,.263,0,.133,.133,.133,0,0,0,.86);
    });
    const button = Toy.sculpt('clawPush', o => o('#ff5a33',0,0,0,.142,.083,.142,0,0,0,.65));
    stick.position.set(-.82,.076,1.856);
    button.position.set(.84,.095,1.856);
    scene.add(stick,button);

    const glass = new T.Mesh(new T.PlaneGeometry(4.31,3.33),new T.ShaderMaterial({
      transparent:true, depthWrite:false,
      vertexShader:`varying vec2 st;
        void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 st;
        void main(){
          float k=st.x-.48*st.y;
          float gleam=(1.-smoothstep(.04,.055,abs(k+.22)))*.18
                    +(1.-smoothstep(.008,.014,abs(k+.128)))*.23
                    +(1.-smoothstep(.01,.08,abs(k-.66)))*.095;
          float edge=smoothstep(.45,.5,abs(st.x-.5));
          gl_FragColor=vec4(.87,.98,1.,.025+gleam+.16*edge);
        }`
    }));
    glass.position.set(0,1.67,1.595);
    glass.renderOrder = 5;
    scene.add(glass);

    function acrylic(parent,w,h,x,y,z,angle=0) {
      const pane = new T.Mesh(new T.PlaneGeometry(w,h),new T.ShaderMaterial({
        transparent:true,depthWrite:false,vertexShader:glass.material.vertexShader,
        fragmentShader:`varying vec2 st;
          void main(){
            float t=st.x-.33*st.y;
            float shine=1.-smoothstep(.038,.052,abs(t-.11));
            shine+=1.-smoothstep(.009,.015,abs(t-.20));
            float edge=smoothstep(.465,.50,max(abs(st.x-.5),abs(st.y-.5)));
            gl_FragColor=vec4(mix(vec3(.38,.77,.85),vec3(.96,1.,1.),max(shine,edge)),.17+.22*shine+.46*edge);
          }`
      }));
      pane.position.set(x,y,z);
      pane.rotation.y=angle;
      pane.renderOrder=2;
      parent.add(pane);
    }
    acrylic(scene,1.14,.39,-1.48,.221,.40);
    acrylic(scene,1.03,.39,-.91,.221,.915,-PI/2);
    // Split acrylic doors. They fold out to the sides, leaving the prize visible.
    const doors = [-1,1].map(side=>{
      const door = new T.Group();
      door.position.set(-1.435+side*.66,-.828,1.76);
      acrylic(door,.65,.715,-side*.33,0,0);
      door.add(Toy.sculpt('pickupDoor'+side,(o,p)=>{
        const bar = (color,x,y,z,w,h,d) =>
          p(casing(w,h,d,.016),color,x,y,z,1,1,1);
        for (const y of [-.242,.242]) {
          bar('#97abb9',0,y,0,.06,.116,.071);
          bar('#dbe9ed',0,y,0,.075,.062,.08);
        }
        bar('#84adb5',-side*.648,0,0,.021,.72,.04);
        for(const y of [-.112,.112]) bar('#bed5da',-side*.563,y,.044,.05,.05,.09);
        bar('#f6c153',-side*.563,0,.099,.052,.268,.052);
      }));
      scene.add(door);
      return door;
    });
    function shadow(x,z,w,d,gain) {
      const shade = Toy.shadow();
      shade.rotation.x = -PI/2;
      shade.scale.set(w,d,1);
      shade.position.set(x,ground+.008,z);
      shade.material.uniforms.strength.value = gain;
      scene.add(shade);
    }
    shadow(.18,.24,3.73,2.71,.67);
    for (const side of [-1,1]) {
      shadow(1.98*side,1.32,.33,.21,.6);
    }
    return { stick, button, doors };
  }
  window.ClawCabinet = { install };
})(THREE, Toy, MarketToy);
