// Local origin is the contact point on the near rim. The fingers curl behind
// the hoop, the thumb rests on its front and the wrist follows the throw.
(function (T,Toy) {
  'use strict';
  const V = T.Vector3;
  const N = 20, subdivisions = 5;
  function loft(rows) {
    const path=[];
    for(let i=0;i<rows.length-1;i++) {
      const a=rows[Math.max(i-1,0)], b=rows[i], c=rows[i+1], d=rows[Math.min(i+2,rows.length-1)];
      for(let k=0;k<subdivisions;k++){
        const u=k/subdivisions;
        path.push(b.map((v,j)=>v+.5*u*((c[j]-a[j])+u*(2*a[j]-5*v+4*c[j]-d[j]+u*(3*(v-c[j])+d[j]-a[j])))));
      }
    }
    path.push(rows.at(-1));
    const pos=[],index=[],light=[];
    const points=path.map(([x,y,z])=>new V(x,y,z));
    let axis=new V(1,0,0);
    path.forEach(([, , ,rx,rz,ao],i)=>{
      const tangent=points[Math.min(i+1,path.length-1)].clone().sub(points[Math.max(i-1,0)]).normalize();
      axis=axis.clone().addScaledVector(tangent,-axis.dot(tangent)).normalize();
      const depth=new V().crossVectors(axis,tangent).normalize();
      for(let j=0;j<N;j++) {
        const angle=j*Math.PI*2/N;
        const v=points[i].clone().addScaledVector(axis,Math.cos(angle)*rx).addScaledVector(depth,Math.sin(angle)*rz);
        pos.push(v.x,v.y,v.z);
        light.push(ao);
        const u=i*N+j,w=i*N+(j+1)%N;
        if (i>0) index.push(u-N,u,w,w,w-N,u-N);
      }
    });
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    return {geo,light};
  }
  function hand() {
    const root=new T.Group(), joints=[];
    function part(rows,color,opened=null,gloss=.053) {
      const {geo,light}=loft(rows);
      const paint=[];
      for(const a of light) paint.push(color[0]*a,color[1]*a,color[2]*a,gloss);
      geo.setAttribute('tint',new T.Float32BufferAttribute(paint,4));
      if(opened) {
        const end=loft(opened).geo;
        for (const key of ['position','normal']) {
          const attr=geo.getAttribute(key);
          joints.push({attr,from:attr.array.slice(),to:end.getAttribute(key).array});
        }
      }
      const piece=new T.Mesh(geo,Toy.material);
      piece.frustumCulled=false;
      root.add(piece);
    }
    const skin=[1,.714,.532];
    // Forearm, wrist and thenar area. Rows hold center, half widths, and shading.
    part([
      [.62,-2.2,.42,.356,.27,.94],[.30,-1.29,.25,.309,.238,.99],
      [.195,-.976,.157,.272,.211,.985],[.175,-.854,.119,.28,.204,1],
      [.092,-.655,.061,.359,.231,1],[.036,-.469,-.022,.398,.212,.99],
      [-.002,-.325,-.081,.374,.16,.95],[-.011,-.225,-.122,.309,.104,.87],
      [-.019,-.193,-.127,.198,.06,.8],[-.025,-.18,-.13,.01,.011,.85]
    ],skin);
    // Ribbed sea-green cuff and warm white trim.
    part([[1.15,-4.7,.78,.50,.4,.84],[.56,-1.94,.434,.414,.34,.9],
      [.38,-1.385,.29,.405,.344,.97],[.357,-1.32,.281,.401,.339,.97],
      [.337,-1.29,.27,.369,.309,.85]], [.024,.55,.55]);
    part([[.366,-1.39,.32,.351,.291,.93],[.345,-1.32,.29,.399,.34,1],
      [.321,-1.279,.263,.414,.341,1],[.272,-1.116,.20,.39,.31,1],
      [.269,-1.065,.189,.358,.294,.98],[.258,-1.05,.185,.301,.247,.75]], [.067,.763,.701]);
    part([[.318,-1.26,.255,.432,.367,1],[.302,-1.211,.24,.425,.359,1]], [1,.923,.74]);
    // Four digits. Each loft passes through the knuckles, with a narrower pad
    // and a rounded tip. Separate open poses fan out at the end of the flick.
    for(let i=0;i<4;i++) {
      const x=.226-i*.166, r=[.094,.094,.086,.076][i];
      const h=[.103,.072,.017,-.058][i], z=-.152-.42*x;
      const base=[[x+.042,-.46,-.047,r*.78,r*.85,.99],[x,-.317,-.099,r*1.12,r*1.15,.9]];
      const curl=[
        ...base,[x-.024,h-.25,z-.032,r,r,.93],
        [x-.039,h-.124,z-.02,r*.94,r*.96,.98],
        [x-.035,h-.041,z+.015,r*.82,r*.85,1],
        [x-.029,h,z+.055,r*.61,r*.64,.98],
        [x-.023,h+.022,z+.079,.008,.008,.93]
      ];
      const f=x*1.36-.072, y=[.28,.315,.259,.14][i];
      part(curl,skin,[...base,[x-.037,-.134,-.132,r,r,.98],
        [f+.044,y-.16,-.157,r*.94,r*.96,1],[f+.011,y-.067,-.127,r*.82,r*.85,1],
        [f,y-.019,-.109,r*.6,r*.63,1],[f-.004,y,-.097,.008,.008,.96]]);
    }
    const base=[[.153,-.756,.046,.11,.095,.89],[.241,-.565,.09,.17,.166,1],[.28,-.395,.105,.151,.157,.997]];
    part([...base,[.232,-.226,.131,.122,.126,.98],[.141,-.093,.157,.115,.115,1],
      [.048,-.002,.185,.104,.098,1],[-.002,.034,.198,.077,.078,.995],[-.048,.06,.209,.004,.004,.99]],
      skin,[...base,[.338,-.248,.093,.122,.126,.98],[.417,-.12,.066,.115,.115,1],
        [.486,-.006,.049,.104,.098,1],[.51,.058,.038,.077,.078,.995],[.521,.102,.031,.004,.004,.99]]);
    part([[.172,-.123,.253,.008,.004,.88],[.135,-.092,.272,.061,.012,.96],
      [.068,-.031,.285,.068,.013,1],[.031,.001,.286,.047,.011,1],[.019,.011,.285,.004,.004,1]],
      [1,.815,.72],[[.4,-.15,.174,.008,.004,.88],[.431,-.10,.181,.061,.012,.96],
        [.478,-.018,.15,.068,.013,1],[.497,.02,.136,.047,.011,1],[.504,.036,.128,.004,.004,1]],.15);
    let last=0;
    function open(amount) {
      if (amount===last) return;
      last=amount;
      for (const {attr,from,to} of joints){
        for(let i=0;i<from.length;i++) attr.array[i]=from[i]+amount*(to[i]-from[i]);
        attr.needsUpdate=true;
      }
    }
    return {root,open};
  }
  Toy.hand=hand;
})(THREE,Toy);
