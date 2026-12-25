// 多场景配乐：地图拨弦、战场鼓弦循环，胜利和失利各播放一次。
// 微信小游戏与浏览器预览共用 wx.createInnerAudioContext 接口（浏览器端由 preview/wx-shim.js 提供）。
export const MUSIC_TRACKS = {
  'world-map': { src: 'audio/world-map.mp3', loop: true, volume: 0.25 },
  battle: { src: 'audio/battle.mp3', loop: true, volume: 0.29 },
  victory: { src: 'audio/victory.mp3', loop: false, volume: 0.27 },
  defeat: { src: 'audio/defeat.mp3', loop: false, volume: 0.25 },
}
const RETRY_MS = 500

const tracks = new Map()
const failedTracks = new Set()
let enabled = true    // 用户设置
let context = 'lobby' // 当前场景
let visible = true    // 是否在前台
let paused = false    // 是否游戏暂停
let activeId = null   // 当前应播放的曲目 ID
let playing = false   // 当前曲目是否正在播放
let ended = false     // 非循环短曲是否已播完
let lastTry = 0

export function trackForScene(scene) {
  if (scene === 'lobby' || scene === 'world-map') return 'world-map'
  if (scene === 'battle') return 'battle'
  if (scene === 'victory') return 'victory'
  if (scene === 'defeat') return 'defeat'
  return null
}

function ensureTrack(id) {
  if (!id || failedTracks.has(id)) return null
  if (tracks.has(id)) return tracks.get(id)
  if (typeof wx === 'undefined' || !wx.createInnerAudioContext) return null
  const spec = MUSIC_TRACKS[id]
  if (!spec) return null
  try {
    const a = wx.createInnerAudioContext()
    a.src = spec.src
    a.loop = spec.loop
    a.volume = spec.volume
    a.onError?.(() => {
      failedTracks.add(id)
      if (activeId === id) playing = false
    })
    if (!spec.loop) {
      a.onEnded?.(() => {
        if (activeId === id) {
          playing = false
          ended = true
        }
      })
    }
    tracks.set(id, a)
    return a
  } catch {
    failedTracks.add(id)
    return null
  }
}

function pauseTrack(id) {
  const a = id ? tracks.get(id) : null
  if (a) {
    try { a.pause() } catch {}
  }
}

function stopCurrent() {
  if (activeId && playing) pauseTrack(activeId)
  playing = false
}

function playTrack(id, restart = false) {
  if (!id || failedTracks.has(id)) return
  if (playing && activeId === id && !restart) return
  const a = ensureTrack(id)
  if (!a) return
  if (restart) {
    try { a.seek?.(0) } catch {}
  }
  try {
    const r = a.play()
    if (r && typeof r.then === 'function') {
      r.then(() => {
        if (activeId === id && isWanted()) {
          playing = true
        } else {
          pauseTrack(id)
        }
      }).catch(() => {
        if (activeId === id) playing = false
      })
    } else {
      playing = true
    }
  } catch {
    playing = false
  }
}

function isWanted() {
  return enabled && visible && !paused && !!trackForScene(context) && !ended
}

function apply(forceRestart = false) {
  const nextId = trackForScene(context)
  const switched = nextId !== activeId
  if (switched) {
    if (activeId) pauseTrack(activeId)
    activeId = nextId
    playing = false
    ended = false
  }
  if (!enabled || !visible || paused || !activeId || ended) {
    stopCurrent()
    return
  }
  const shouldRestart = forceRestart || (switched && (activeId === 'battle' || activeId === 'victory' || activeId === 'defeat'))
  lastTry = Date.now()
  playTrack(activeId, shouldRestart)
}

export function initMusic(save) {
  for (const id of tracks.keys()) pauseTrack(id)
  tracks.clear()
  failedTracks.clear()
  activeId = null
  playing = false
  ended = false
  paused = false
  enabled = save?.settings?.music !== false
}

export function setMusicEnabled(on) {
  enabled = !!on
  apply()
}

export function setMusicPaused(on) {
  paused = !!on
  apply()
}

export function updateMusic(scene, isVisible = true) {
  const changed = scene !== context
  context = scene
  visible = isVisible
  if (changed) ended = false
  apply(changed && (scene === 'victory' || scene === 'defeat'))
}

export function unlockMusic() {
  if (isWanted() && !playing) {
    lastTry = Date.now()
    playTrack(activeId, false)
  }
}

export function pumpMusic() {
  if (!isWanted() || playing || !activeId || failedTracks.has(activeId)) return
  const now = Date.now()
  if (now - lastTry < RETRY_MS) return
  lastTry = now
  playTrack(activeId, false)
}

export function currentMusicTrack() {
  return activeId
}
