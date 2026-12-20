import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createEffigyHeadGeometry, createPaintedPaperDollFaceTexture } from './PaperEffigyModel';
import { LAYER_SPIRIT } from '../types';
import { thread } from '../entities/bride/geometry';

const { PI, sin, cos } = Math;

// One folded robe, shared across the entire wedding procession.
function paperRobe() {
  const parts: THREE.BufferGeometry[] = [];
  function piece(g: THREE.BufferGeometry, color: number, x: number, y: number, z: number, roll = 0) {
    const tint = new THREE.Color(color);
    const colors = new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3);
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, tint.r, tint.g, tint.b);
    g.setAttribute('color', colors);
    parts.push(g.rotateZ(roll).translate(x, y, z));
  }
  const skirt = new THREE.CylinderGeometry(0.123, 0.212, 0.84, 32, 2);
  const p = skirt.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const fold = 1 + 0.065 * cos(Math.atan2(p.getX(i), p.getZ(i)) * 16);
    p.setXYZ(i, p.getX(i) * fold, p.getY(i), p.getZ(i) * fold * 0.79);
  }
  skirt.computeVertexNormals();
  piece(skirt, 0x43121c, 0, 0.47, 0);
  piece(new THREE.CylinderGeometry(0.154, 0.13, 0.45, 12).scale(1,1,0.79), 0x922025, 0, 1.07, 0);
  piece(new THREE.CylinderGeometry(0.143,0.145,0.059,16).scale(1,1,0.84), 0x160d12, 0, 0.88, 0);
  piece(new THREE.CylinderGeometry(0.055,0.05,0.13,10),0xc2ae96,0,1.31,0);
  for (const s of [-1,1]) {
    piece(new THREE.BoxGeometry(0.024,0.28,0.015),0xc1975e,0.03*s,1.165,0.119,-s*0.54);
    piece(new THREE.CylinderGeometry(0.066,0.092,0.51,10),0x771620,s*0.171,1.02,0.036,s*0.098);
    piece(new THREE.CylinderGeometry(0.094,0.096,0.03,10),0xbb874c,s*0.195,0.775,0.036,s*0.098);
    piece(new THREE.SphereGeometry(0.04,8,6).scale(0.7,2,1),0xd7c5ac,s*0.19,0.713,0.04);
    piece(new THREE.BoxGeometry(0.1,0.071,0.19),0x160e13,s*0.087,0.04,0.054);
  }
  return mergeGeometries(parts);
}

function handprints() {
  const canvas = document.createElement('canvas');
  canvas.width = 640; canvas.height = 384;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#730509';
  for (let i = 0; i < 12; i++) {
    c.save();
    c.translate(53 + 534 * ((i * 0.618) % 1), 122 + 64 * (1 + sin(i * 4.6)));
    c.rotate(0.68 * sin(i * 5.4));
    c.scale(i % 2 ? 0.9 : -0.8, 0.88);
    c.beginPath(); c.ellipse(0,0,28,34,-0.23,0,PI*2); c.fill();
    for (let j = 0; j < 5; j++) {
      c.save(); c.translate(j * 12 - 25, j === 0 ? 7 : -17);
      c.rotate(j === 0 ? -0.83 : (j-2)*0.21);
      c.beginPath(); c.ellipse(0,-24,5, j === 0 ? 25 : 35-6*Math.abs(j-2),0,0,PI*2); c.fill();
      c.restore();
    }
    c.restore();
    c.fillRect(53 + 534 * ((i * 0.618) % 1), 122 + 64 * (1 + sin(i * 4.6)),2,63+46*sin(i*3));
  }
  c.globalCompositeOperation = 'destination-out';
  for(let i=0;i<12000;i++) c.fillRect(Math.random()*640,Math.random()*384,1+Math.random()*2,Math.random()*4);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export class SpiritProcession {
  private readonly group = new THREE.Group();
  private readonly heads: THREE.InstancedMesh;
  private readonly poses: THREE.Object3D[] = [];
  private readonly stray = new THREE.Group();
  private wears = 0;
  private worn = false;
  private linger = 0;
  private readonly lanternFaces: THREE.Mesh[] = [];

  constructor(scene: THREE.Scene, lamps: THREE.Group[]) {
    const headGeo = createEffigyHeadGeometry().rotateY(-PI/2);
    const paint = createPaintedPaperDollFaceTexture('girl',true);
    const headMat = new THREE.MeshStandardMaterial({map:paint, emissiveMap:paint, emissive:0xb6bec1, emissiveIntensity:0.42});
    const robeGeo = paperRobe();
    const robeMat = new THREE.MeshStandardMaterial({vertexColors:true, roughness:0.96, flatShading:true});
    const row = [0.03, -2.36, -6.64, -8.99, -12.7, -14.6];
    const bodies = new THREE.InstancedMesh(robeGeo,robeMat,row.length*2);
    this.heads = new THREE.InstancedMesh(headGeo,headMat,bodies.count);
    this.group.add(bodies,this.heads);
    for (const z of row) for (const s of [-1,1]) {
      const pose = new THREE.Object3D();
      pose.position.set(s*1.41,0,z);
      pose.rotation.y = -s * 1.36;
      pose.updateMatrix();
      bodies.setMatrixAt(this.poses.length, pose.matrix);
      pose.position.y = 1.445;
      pose.rotation.order = 'YXZ';
      this.poses.push(pose);
    }
    // A single witness briefly stays in the ordinary world after the second unveiling.
    this.stray.add(new THREE.Mesh(robeGeo,robeMat));
    const face = new THREE.Mesh(headGeo,headMat);
    face.position.y = 1.445;
    this.stray.add(face);
    this.stray.visible = false;
    scene.add(this.stray);
    const lanternSkin = new THREE.MeshBasicMaterial({map:paint,color:0xc34132,transparent:true,
      opacity:0.82,depthWrite:false});
    for (const pivot of lamps) {
      const mask = new THREE.Mesh(headGeo,lanternSkin);
      mask.position.set(0,-0.85,0);
      mask.scale.set(1.55,1.55,1.1);
      mask.layers.set(LAYER_SPIRIT);
      pivot.add(mask);
      this.lanternFaces.push(mask);
    }
    const stains = new THREE.MeshBasicMaterial({map:handprints(),transparent:true,opacity:0.9,depthWrite:false});
    for (const [x,z,w] of [[1.815,-3.48,2.1],[1.815,-13.8,2.1],[-1.815,-9.62,1.46],[-1.815,-14,1.8]]) {
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(w,1.56),stains);
      plane.rotation.y = -Math.sign(x)*PI/2;
      plane.position.set(x,1.49,z);
      this.group.add(plane);
    }
    // Seated silhouettes in the west bed and tea hall, facing away from the door.
    for (const [x,y,z,angle] of [[-6.75,1.07,-11.38,-PI/2],[-6.35,0.53,1.65,1.32]]) {
      const figure = new THREE.Group();
      figure.position.set(x,y,z);
      figure.rotation.y = angle;
      // A slumped seated torso and bent sleeves drawn over the lap.
      const silk = new THREE.MeshStandardMaterial({color:y>1 ? 0x74121a : 0x252734,roughness:0.72});
      const robe = new THREE.Mesh(new THREE.LatheGeometry([
        new THREE.Vector2(0.29,0),new THREE.Vector2(0.2,0.16),new THREE.Vector2(0.15,0.27),
        new THREE.Vector2(0.195,0.55),new THREE.Vector2(0.16,0.6),new THREE.Vector2(0.068,0.66)
      ],24).scale(1,1,0.76),silk);
      for (const side of [-1,1]) {
        const sleeve = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.13*side,0.529,0),new THREE.Vector3(0.205*side,0.425,0),
          new THREE.Vector3(0.23*side,0.19,0.05),new THREE.Vector3(0.135*side,0.139,0.255)
        ]),12,0.078,10),silk);
        const knee = new THREE.Mesh(new THREE.SphereGeometry(0.135,12,10).scale(1,0.94,1.5),silk);
        knee.position.set(0.104*side,0.048,0.24);
        figure.add(sleeve,knee);
      }
      const skull = new THREE.Mesh(headGeo,headMat);
      skull.position.set(0,0.743,0.054);
      skull.rotation.x=0.32;
      figure.add(robe,skull);
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.159,16,12).scale(1, y>1 ? 2.34 : 1,0.83),
        new THREE.MeshStandardMaterial({color:y>1 ? 0x100b11 : 0x514e4b}));
      hair.position.set(0,y>1 ? 0.52 : 0.76,-0.081);
      figure.add(hair);
      if (y>1) {
        const locks = [];
        for(let i=-7;i<=7;i++){
          const dx=i*0.017;
          locks.push(thread([
            [dx*0.65,0.856,-0.08],[dx,0.71,-0.185+dx*dx*3],
            [dx*1.12,0.42,-0.202+0.012*sin(i*5)],
            [dx*1.35+0.012*sin(i),0.082+0.064*sin(i*4),-0.229]
          ],0.022,0.0008,16,5));
        }
        figure.add(new THREE.Mesh(mergeGeometries(locks),hair.material));
      }
      this.group.add(figure);
    }
    this.hauntAltar();
    this.group.traverse(o=>o.layers.set(LAYER_SPIRIT));
    this.group.visible=false;
    scene.add(this.group);
  }

  private hauntAltar() {
    const wood = new THREE.MeshStandardMaterial({color:0x231110});
    const cord = new THREE.MeshBasicMaterial({color:0xa7151a});
    const coins = new THREE.InstancedMesh(new THREE.RingGeometry(0.018,0.06,12),
      new THREE.MeshStandardMaterial({color:0xcdb485,side:THREE.DoubleSide}), 36);
    const coin = new THREE.Object3D();
    let index = 0;
    for (const side of [-1,1]) {
      const canvas = document.createElement('canvas');
      canvas.width = 96; canvas.height = 384;
      const c = canvas.getContext('2d')!;
      c.fillStyle='#130a0a'; c.fillRect(0,0,96,384);
      c.lineWidth=4; c.strokeStyle=c.fillStyle='#bf985d'; c.strokeRect(5,5,86,374);
      c.textAlign='center'; c.font='bold 48px SimSun, serif';
      [...(side<0?'沈紅綾之靈位':'無名氏之靈位')].forEach((ch,i)=>c.fillText(ch,48,58+i*56));
      const ink = new THREE.CanvasTexture(canvas);
      ink.colorSpace=THREE.SRGBColorSpace;
      const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.19,0.74),new THREE.MeshBasicMaterial({map:ink}));
      plaque.position.set(side*0.41,1.38,-15.62);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.28,0.1,0.2),wood);
      foot.position.set(side*0.41,0.97,-15.66);
      this.group.add(plaque,foot);
      for(let i=0;i<6;i++) {
        const x=side*(0.78+i*0.16),z=-15.48+0.56*sin(i*4);
        const len=1.45+0.71*cos(i*4+side);
        const thread=new THREE.Mesh(new THREE.CylinderGeometry(0.005,0.005,len,5),cord);
        thread.position.set(x,3.45-len*0.5,z);
        this.group.add(thread);
        for(let k=0;k<3;k++){
          coin.position.set(x,3.45-len+k*0.19,z+0.01);
          coin.rotation.set(0.21*sin(i),0.53*cos(k+i),i);
          coin.updateMatrix();
          coins.setMatrixAt(index++,coin.matrix);
        }
      }
    }
    this.group.add(coins);
  }

  reset() {
    this.wears = this.linger = 0;
    this.worn = this.group.visible = this.stray.visible = false;
  }

  update(dt: number, wearing: boolean, eye: THREE.Vector3, escape: boolean) {
    if (wearing && !this.worn) this.wears++;
    if (!wearing && this.worn && this.wears === 2 && !escape) {
      const witness = this.poses.reduce((best, p) =>
        p.position.distanceToSquared(eye) < best.position.distanceToSquared(eye) ? p : best);
      this.stray.position.set(witness.position.x,0,witness.position.z);
      this.stray.rotation.y = witness.rotation.y;
      this.linger = 2.4;
    }
    this.worn = this.group.visible = wearing;
    this.linger = wearing || escape ? 0 : Math.max(0,this.linger-dt);
    this.stray.visible = this.linger > 0;
    if (!wearing) return;
    for (const face of this.lanternFaces) {
      face.position.z = eye.z > face.parent!.position.z ? 0.123 : -0.123;
      face.rotation.y = face.position.z > 0 ? 0 : PI;
      face.rotation.x = 0.25;
    }
    this.poses.forEach((p,i)=>{
      const dx=eye.x-p.position.x, dz=eye.z-p.position.z;
      const watch = this.wears > 1 || escape;
      p.rotation.set(watch ? -Math.atan2(eye.y-p.position.y,Math.hypot(dx,dz)) : 0.91,
        watch ? Math.atan2(dx,dz) : -Math.sign(p.position.x)*1.36, watch ? 0.21*sin(i*5.7) : 0);
      p.updateMatrix();
      this.heads.setMatrixAt(i,p.matrix);
    });
    this.heads.instanceMatrix.needsUpdate=true;
  }
}
