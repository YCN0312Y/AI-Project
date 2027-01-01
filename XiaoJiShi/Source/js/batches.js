// Stream poses to WebGL2 without duplicating the vertex/index buffers of a sculpture.
// The local Three r172 build exposes the base geometry and attribute classes only.
(function (T, Toy) {
  'use strict';
  class Poses extends T.Float32BufferAttribute {
    constructor(capacity) {
      super(capacity * 16, 16);
      this.isInstancedBufferAttribute = true;
      this.meshPerAttribute = 1;
      this.setUsage(35048); // DYNAMIC_DRAW
    }
  }
  class Copies extends T.BufferGeometry {
    constructor(source, capacity) {
      super();
      this.isInstancedBufferGeometry = true;
      this.instanceCount = 0;
      this.setIndex(source.index);
      for (const name in source.attributes) this.setAttribute(name, source.attributes[name]);
      this.setAttribute('pose', new Poses(capacity));
    }
  }

  const solid = new T.ShaderMaterial({
    vertexShader: `
      attribute mat4 pose;
      attribute vec4 tint;
      varying vec4 paint;
      varying vec3 normalV;
      void main() {
        mat3 axes = mat3(pose);
        // Inverse transpose for orthogonal TRS bases, including the thin fence rails.
        vec3 scale2 = vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2]));
        normalV = normalMatrix * (axes * (normal / max(scale2,vec3(1.e-10))));
        // Affine transformations leave three components of the last row unused.
        vec3 dye=vec3(pose[0].w,pose[1].w,pose[2].w);
        paint = tint.w<0. ? vec4(dye,-tint.w) : tint;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(axes*position + pose[3].xyz,1.);
      }`,
    fragmentShader: Toy.material.fragmentShader
  });
  const shade = new T.ShaderMaterial({
    transparent:true, depthWrite:false,
    vertexShader: `
      attribute mat4 pose;
      varying vec2 coords;
      varying float shadowGain, rimGain;
      void main() {
        coords = position.xy;
        shadowGain = pose[0].w;
        rimGain = pose[1].w;
        vec3 point = mat3(pose) * position + pose[3].xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(point,1.);
      }`,
    fragmentShader: Toy.shadowFragment
  });

  // Source rigs keep their own joints and visibility. Batch only visible parts of
  // identical geometry. Allocate extra blocks on demand for successive refills.
  class Batches {
    constructor(scene) {
      this.rigs = new T.Group();
      this.output = new T.Group();
      scene.add(this.output);
      this.blocks = new Map();
      this.collect = obj => {
        if (!obj.isMesh) return;
        const source = obj.geometry;
        const isShade = obj.material !== Toy.material;
        const capacity = isShade ? 160 : 32;
        let block = this.blocks.get(source);
        if (!block) {
          block = { meshes:[], count:0 };
          this.blocks.set(source, block);
        }
        const index = block.count++;
        const slot = index % capacity;
        const chunk = Math.floor(index / capacity);
        let mesh = block.meshes[chunk];
        if (!mesh) {
          mesh = new T.Mesh(new Copies(source,capacity),isShade ? shade : solid);
          mesh.frustumCulled = false;
          mesh.matrixAutoUpdate = false;
          block.meshes.push(mesh);
          this.output.add(mesh);
        }
        const geometry = mesh.geometry;
        const attr = geometry.attributes.pose;
        const offset = slot * 16;
        obj.matrixWorld.toArray(attr.array,offset);
        if (isShade) {
          attr.array[offset+3] = obj.material.uniforms.strength.value;
          attr.array[offset+7] = obj.material.uniforms.contact.value;
        } else if (obj.userData.dye) {
          const dye=obj.userData.dye;
          attr.array[offset+3]=dye[0];
          attr.array[offset+7]=dye[1];
          attr.array[offset+11]=dye[2];
        }
        geometry.instanceCount = slot + 1;
        if (slot === 0) {
          mesh.visible = true;
          attr.needsUpdate = true;
        }
      };
    }
    sync() {
      for (const block of this.blocks.values()) {
        block.count = 0;
        for (const mesh of block.meshes) mesh.visible = false;
      }
      this.rigs.updateMatrixWorld();
      this.rigs.traverseVisible(this.collect);
    }
  }
  // Keep CSS pixels and hit-testing fixed. Change only the internal 3D buffer,
  // and only after a sustained run of slow frames, with slower recovery.
  class Resolution {
    constructor(gl) {
      this.gl = gl;
      this.level = 0;
      this.last = this.slow = this.fast = 0;
    }
    resize(w,h) {
      const ratio = Math.min(1.15,devicePixelRatio || 1,Math.sqrt(960000 / Math.max(1,w*h)));
      if (w===this.w && h===this.h && ratio===this.ratio) return false;
      this.w=w; this.h=h; this.ratio=ratio;
      this.level=0;
      this.apply();
      return true;
    }
    apply() {
      this.gl.setDrawingBufferSize(this.w, this.h, this.ratio * (1 - .15*this.level));
      this.slow=this.fast=this.last=0;
    }
    sample() {
      const now=performance.now(), ms=now-this.last;
      this.last=now;
      if (ms>150 || ms<2) { this.fast=this.slow=0; return; }
      this.slow = Math.max(0,this.slow + (ms>20 ? 1 : -2));
      this.fast = Math.max(0,this.fast + (ms<17.5 ? 1 : -6));
      if (this.slow>=18 && this.level<2) {
        this.level++; this.apply();
      } else if (this.fast>=420 && this.level>0) {
        this.level--; this.apply();
      }
    }
  }
  Toy.Resolution = Resolution;
  Toy.fxRatio = (w,h)=>Math.min(1, devicePixelRatio || 1, Math.sqrt(750000 / Math.max(1,w*h)));
  Toy.Batches = Batches;
})(THREE, Toy);
