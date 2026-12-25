// 纯 JS 实现的标准 SHA-256 / HMAC-SHA256 / PBKDF2 / CTR+HMAC 加密，
// 兼容 HTTPS、局域网 HTTP、file:// 离线单文件与 Node.js，无外部依赖。

const K = new Uint32Array([
  0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
  0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
  0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
  0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
  0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
  0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
  0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
  0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2,
])
const W = new Uint32Array(64)

export function sha256(input){
  const data = input instanceof Uint8Array ? input : new TextEncoder().encode(String(input))
  const bitLen = data.length * 8
  const paddedLen = Math.ceil((data.length + 9) / 64) * 64
  const buf = new Uint8Array(paddedLen)
  buf.set(data)
  buf[data.length] = 0x80
  const view = new DataView(buf.buffer)
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false)
  view.setUint32(paddedLen - 4, bitLen >>> 0, false)

  let h0=0x6a09e667,h1=0xbb67ae85,h2=0x3c6ef372,h3=0xa54ff53a
  let h4=0x510e527f,h5=0x9b05688c,h6=0x1f83d9ab,h7=0x5be0cd19

  for(let off=0;off<paddedLen;off+=64){
    for(let i=0;i<16;i++) W[i]=view.getUint32(off+i*4,false)
    for(let i=16;i<64;i++){
      const w15=W[i-15],w2=W[i-2]
      const s0=((w15>>>7)|(w15<<25))^((w15>>>18)|(w15<<14))^(w15>>>3)
      const s1=((w2>>>17)|(w2<<15))^((w2>>>19)|(w2<<13))^(w2>>>10)
      W[i]=(W[i-16]+s0+W[i-7]+s1)>>>0
    }
    let a=h0,b=h1,c=h2,d=h3,e=h4,f=h5,g=h6,h=h7
    for(let i=0;i<64;i++){
      const S1=((e>>>6)|(e<<26))^((e>>>11)|(e<<21))^((e>>>25)|(e<<7))
      const ch=(e&f)^(~e&g)
      const t1=(h+S1+ch+K[i]+W[i])>>>0
      const S0=((a>>>2)|(a<<30))^((a>>>13)|(a<<19))^((a>>>22)|(a<<10))
      const maj=(a&b)^(a&c)^(b&c)
      const t2=(S0+maj)>>>0
      h=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0
    }
    h0=(h0+a)>>>0;h1=(h1+b)>>>0;h2=(h2+c)>>>0;h3=(h3+d)>>>0
    h4=(h4+e)>>>0;h5=(h5+f)>>>0;h6=(h6+g)>>>0;h7=(h7+h)>>>0
  }
  const out = new Uint8Array(32)
  const ov = new DataView(out.buffer)
  ov.setUint32(0,h0,false);ov.setUint32(4,h1,false);ov.setUint32(8,h2,false);ov.setUint32(12,h3,false)
  ov.setUint32(16,h4,false);ov.setUint32(20,h5,false);ov.setUint32(24,h6,false);ov.setUint32(28,h7,false)
  return out
}

export function hmacSha256(keyBytes, msgBytes){
  const block = new Uint8Array(64)
  block.set(keyBytes.length > 64 ? sha256(keyBytes) : keyBytes)
  const ipad = new Uint8Array(64 + msgBytes.length)
  const opad = new Uint8Array(64 + 32)
  for(let i=0;i<64;i++){ipad[i]=block[i]^0x36;opad[i]=block[i]^0x5c}
  ipad.set(msgBytes, 64)
  opad.set(sha256(ipad), 64)
  return sha256(opad)
}

function pbkdf2Sha256(passwordBytes, saltBytes, iterations, dkLen){
  const blocks = Math.ceil(dkLen / 32)
  const out = new Uint8Array(blocks * 32)
  const seed = new Uint8Array(saltBytes.length + 4)
  seed.set(saltBytes)
  for(let b=1;b<=blocks;b++){
    seed[saltBytes.length] = (b>>>24)&0xff
    seed[saltBytes.length+1] = (b>>>16)&0xff
    seed[saltBytes.length+2] = (b>>>8)&0xff
    seed[saltBytes.length+3] = b&0xff
    let u = hmacSha256(passwordBytes, seed)
    const t = new Uint8Array(u)
    for(let i=1;i<iterations;i++){
      u = hmacSha256(passwordBytes, u)
      for(let j=0;j<32;j++) t[j] ^= u[j]
    }
    out.set(t, (b-1)*32)
  }
  return out.subarray(0, dkLen)
}

function xorCtrStream(keyBytes, nonceBytes, inputBytes){
  const out = new Uint8Array(inputBytes.length)
  const counterBlock = new Uint8Array(nonceBytes.length + 4)
  counterBlock.set(nonceBytes)
  for(let off=0, ctr=0; off<inputBytes.length; off+=32, ctr++){
    counterBlock[nonceBytes.length] = (ctr>>>24)&0xff
    counterBlock[nonceBytes.length+1] = (ctr>>>16)&0xff
    counterBlock[nonceBytes.length+2] = (ctr>>>8)&0xff
    counterBlock[nonceBytes.length+3] = ctr&0xff
    const mask = hmacSha256(keyBytes, counterBlock)
    const len = Math.min(32, inputBytes.length - off)
    for(let i=0;i<len;i++) out[off+i] = inputBytes[off+i] ^ mask[i]
  }
  return out
}

function randomBytes(length){
  const out = new Uint8Array(length)
  if(globalThis.crypto?.getRandomValues){
    globalThis.crypto.getRandomValues(out)
  }else{
    for(let i=0;i<length;i++) out[i] = Math.floor(Math.random()*256)
  }
  return out
}

function constantTimeEqual(a, b){
  if(a.length !== b.length) return false
  let diff = 0
  for(let i=0;i<a.length;i++) diff |= a[i] ^ b[i]
  return diff === 0
}

export function bytesToBase64(bytes){
  let binary = ''
  const chunk = 0x8000
  for(let i=0;i<bytes.length;i+=chunk) binary += String.fromCharCode(...bytes.subarray(i,i+chunk))
  return btoa(binary)
}

export function base64ToBytes(base64){
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for(let i=0;i<binary.length;i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

export const SAVE_PBKDF2_ITERATIONS = 6000

export function encryptSaveText(plainText, passphrase, iterations = SAVE_PBKDF2_ITERATIONS){
  const passBytes = new TextEncoder().encode(passphrase)
  const plainBytes = new TextEncoder().encode(plainText)
  const salt = randomBytes(16)
  const nonce = randomBytes(16)
  const keys = pbkdf2Sha256(passBytes, salt, iterations, 64)
  const encKey = keys.subarray(0, 32)
  const macKey = keys.subarray(32, 64)
  const cipherBytes = xorCtrStream(encKey, nonce, plainBytes)
  const saltB64 = bytesToBase64(salt)
  const nonceB64 = bytesToBase64(nonce)
  const cipherB64 = bytesToBase64(cipherBytes)
  const macInput = new TextEncoder().encode(`ZLQX2|${iterations}|${saltB64}|${nonceB64}|${cipherB64}`)
  const macB64 = bytesToBase64(hmacSha256(macKey, macInput))
  return {
    app: 'zhilinqianxian',
    version: 2,
    encrypted: true,
    kdf: 'PBKDF2-SHA256',
    iter: iterations,
    salt: saltB64,
    nonce: nonceB64,
    cipher: cipherB64,
    mac: macB64,
  }
}

export function decryptSaveEnvelope(envelope, passphrase){
  if(!envelope || typeof envelope !== 'object' || envelope.encrypted !== true) return {ok:false, message:'不是加密存档格式'}
  const {iter, salt, nonce, cipher, mac} = envelope
  if(!Number.isInteger(iter) || iter < 1000 || iter > 200000 || typeof salt !== 'string' || typeof nonce !== 'string' || typeof cipher !== 'string' || typeof mac !== 'string'){
    return {ok:false, message:'加密存档结构不完整或已损坏'}
  }
  let saltBytes, nonceBytes, cipherBytes, macBytes
  try{
    saltBytes = base64ToBytes(salt)
    nonceBytes = base64ToBytes(nonce)
    cipherBytes = base64ToBytes(cipher)
    macBytes = base64ToBytes(mac)
  }catch{
    return {ok:false, message:'加密存档编码已损坏，请确认已完整复制'}
  }
  if(saltBytes.length !== 16 || nonceBytes.length !== 16 || macBytes.length !== 32){
    return {ok:false, message:'加密存档校验头无效'}
  }
  const passBytes = new TextEncoder().encode(passphrase)
  const keys = pbkdf2Sha256(passBytes, saltBytes, iter, 64)
  const encKey = keys.subarray(0, 32)
  const macKey = keys.subarray(32, 64)
  const macInput = new TextEncoder().encode(`ZLQX2|${iter}|${salt}|${nonce}|${cipher}`)
  const expectedMac = hmacSha256(macKey, macInput)
  if(!constantTimeEqual(macBytes, expectedMac)){
    return {ok:false, message:'口令错误或存档内容已被篡改，无法导入'}
  }
  try{
    const plainBytes = xorCtrStream(encKey, nonceBytes, cipherBytes)
    const text = new TextDecoder('utf-8', {fatal:true}).decode(plainBytes)
    return {ok:true, text}
  }catch{
    return {ok:false, message:'存档解密失败，文件可能已损坏'}
  }
}
