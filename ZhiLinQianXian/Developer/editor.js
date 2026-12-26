import { Game } from '../Source/js/game.js'
import { SAVE_KEY } from '../Source/js/state.js'
import { syncShop } from '../Source/js/shop.js'
import { WEAPONS } from '../Source/js/weapons.js'
import { updateMusic } from '../Source/js/music.js'
import { editorFields, applyEdits, readTuning, restoreTuning, SANDBOX_TERRAINS, SANDBOX_WEATHERS, createSandboxBattle, triggerDeveloperRaid } from './fields.js'

const $=id=>document.getElementById(id)
const panel=$('panel'), list=$('list'), search=$('search'), filter=$('filter')
const slot='frontline.developer.v1'
const read=wx.getStorageSync, write=wx.setStorageSync
restoreTuning(read(slot)?.tuning)
wx.getStorageSync=key=>key===SAVE_KEY?read(slot)?.save:read(slot+'.'+key)
wx.setStorageSync=(key,value)=>key===SAVE_KEY?write(slot,{save:value,tuning:readTuning()}):write(slot+'.'+key,value)

// Leave game.paused and the current game dialog intact, including a manually paused battle.
class TestGame extends Game {
  tick(now) {
    if (panel.open) {
      this.last=0
      requestAnimationFrame(this.tick)
    } else super.tick(now)
  }
  syncBattleReadiness() {
    if (this.battle?.sandbox) {
      this.battle.combatReady=true
      this.battle.damageMultiplier=1;this.battle.intervalMultiplier=1;this.battle.speedMultiplier=1
      return
    }
    super.syncBattleReadiness()
  }
  updateBattle(dt) {
    if (!this.battle?.sandbox) return super.updateBattle(dt)
    this.syncBattleReadiness()
    this.battle.update(dt)
    this.dirty=true
    if (this.battle.done) this.finish()
  }
  finish() {
    if (!this.battle?.sandbox) return super.finish()
    if (this.battle.settled) return
    this.battle.settled=true
    const b=this.battle
    this.result={
      coins:0,xp:0,win:b.won,kills:b.kills,wave:b.wave,
      lostTroops:Math.max(0,b.maxHp-Math.ceil(b.hp)),lostUnits:b.units.filter(u=>u.hp<=0).length,
      capturedWeapons:{},recoveredWeapons:{},capturedBullets:0,capturedMortarAmmo:0
    }
    this.modal='result';this.pressed=false;updateMusic(b.won?'victory':'defeat');this.dirty=true
  }
  start(mode,level=1,unitIds=null) {
    if (this.battle?.sandbox&&this.modal==='result') {
      this.launchSandbox(this.battle.sandboxConfig)
      return
    }
    super.start(mode,level,unitIds)
  }
  launchSandbox(config) {
    const battle=createSandboxBattle(config)
    this.battle=battle
    this.scene='battle';this.modal=null;this.result=null;this.battleRosterScroll=0;this.pressed=false
    this.syncBattleReadiness();updateMusic(this.scene);this.dirty=true
    this.notify(`已进入${battle.regionName}（演练不消耗存档兵力与弹药）`)
  }
}
const game=new TestGame({saveTransfer:true,startScreen:true})
const tabs={
  stock:['搜索金币、兵力或物品','直接输入目标数量。总兵力和枪械库存包含已编人员与已配发枪械。'],
  shop:['搜索商品','在售数量独立于仓库。补货上限决定下一次自动补货的数量。'],
  sites:['搜索地名','敌军填 0 可清空驻敌。中立据点可增派敌军，我方驻地和行军交战相关据点受保护。'],
  weapon:['搜索武器或参数','每格 80 距离单位。手榴弹由我方投掷，枪炮参数敌我共用。'],
  sandbox:['','自由配置双方兵力、武器与据点战场类型，实时预览掩体与攻城效果（不影响开发存档）。']
}
const sandboxState={terrain:'city',weather:'auto',friendlyTroops:500,friendlyUnits:1,friendlyWeapon:'rifle',enemyTroops:500,enemyUnits:2,enemyWeapon:'rifle',seed:'preview-1'}
let groups=[], tab='stock'
const draft=new Map()
const inputs=new Map()
const valueOf=f=>draft.get(f)??f.value
function element(tag,content,style) {
  const el=document.createElement(tag)
  if (content!=null) el.textContent=content
  if (style) el.className=style
  return el
}
function status(error) {
  $('status').textContent=error||(draft.size?'待应用 '+draft.size+' 项':'尚未修改')
  $('status').classList.toggle('error',!!error)
  $('apply').disabled=$('undo').disabled=!draft.size
}
function stage(f,raw) {
  if (String(raw).trim()!==''&&Number(raw)===f.value) draft.delete(f)
  else draft.set(f,raw)
  const input=inputs.get(f)
  if (input) input.closest('.row').classList.toggle('changed',draft.has(f))
  status()
}
function rowFor(group,f) {
  const row=element('div',null,'row'),label=element('div',f.label)
  if (f.disabled||f.hint) label.append(element('small',f.disabled||f.hint))
  row.append(label)
  if (f.disabled) {
    row.append(element('small','锁定'))
    return row
  }
  const controls=element('div',null,'number')
  const input=element('input')
  inputs.set(f,input)
  const name=group.name+' · '+f.label
  input.type='number'
  input.inputMode=f.step===1?'numeric':'decimal'
  input.min=f.min; input.max=f.max; input.step=f.step
  input.value=valueOf(f)
  input.setAttribute('aria-label',name)
  input.title='原值 '+f.value+'，范围 '+f.min+' – '+f.max
  input.oninput=()=>stage(f,input.value)
  input.onfocus=()=>input.select()
  row.classList.toggle('changed',draft.has(f))
  function adjust(direction) {
    const btn=element('button',direction>0?'＋':'−')
    btn.setAttribute('aria-label',(direction>0?'增加':'减少')+name)
    btn.onclick=()=>{
      const n=Number(input.value)+direction*f.step
      input.value=Math.max(f.min,Math.min(f.max,Number(n.toFixed(2))))
      stage(f,input.value)
    }
    return btn
  }
  controls.append(adjust(-1),input,adjust(1))
  row.append(controls,element('span',f.unit,'unit'))
  return row
}
function renderSandbox() {
  const frag=document.createDocumentFragment()
  const makeCard=(title,note)=>{
    const card=element('article'),heading=element('div',title,'group')
    if (note) heading.append(element('small',note))
    card.append(heading)
    return card
  }
  const selectRow=(label,hint,options,value,onChange)=>{
    const row=element('div',null,'row'),info=element('div',label)
    if (hint) info.append(element('small',hint))
    const sel=element('select',null,'sandbox-select')
    for (const [val,text] of options) {
      const opt=document.createElement('option');opt.value=val;opt.textContent=text;opt.selected=val===value
      sel.append(opt)
    }
    sel.onchange=()=>onChange(sel.value)
    row.append(info,sel)
    return row
  }
  const numRow=(label,hint,key,min,max,unit)=>{
    const row=element('div',null,'row'),info=element('div',label)
    if (hint) info.append(element('small',hint))
    const controls=element('div',null,'number'),input=element('input')
    input.type='number';input.inputMode='numeric';input.min=min;input.max=max;input.step=1;input.value=sandboxState[key]
    input.oninput=()=>{const n=Math.floor(Number(input.value));if(Number.isFinite(n))sandboxState[key]=Math.max(min,Math.min(max,n))}
    input.onfocus=()=>input.select()
    const stepBtn=dir=>{
      const btn=element('button',dir>0?'＋':'−')
      btn.onclick=()=>{
        const step=max>100?Math.max(10,Math.round(sandboxState[key]*.2)):1
        sandboxState[key]=Math.max(min,Math.min(max,sandboxState[key]+dir*step))
        input.value=sandboxState[key]
      }
      return btn
    }
    controls.append(stepBtn(-1),input,stepBtn(1))
    row.append(info,controls,element('span',unit,'unit'))
    return {row,input}
  }
  const presetBar=(input,key,values)=>{
    const bar=element('div',null,'presets')
    for (const v of values) {
      const btn=element('button',v.toLocaleString()+' 人')
      btn.onclick=()=>{sandboxState[key]=v;input.value=v}
      bar.append(btn)
    }
    return bar
  }
  // 1. 战场与地形配置
  const mapCard=makeCard('战场地图','选择要预览的据点类型、天时与掩体')
  mapCard.append(selectRow('据点地形','城池为攻城破门+巷战，其余地形带对应掩体与地貌',SANDBOX_TERRAINS.map(t=>[t.id,t.name]),sandboxState.terrain,v=>{sandboxState.terrain=v}))
  mapCard.append(selectRow('战局天时','测试阴雨减速、大雾缩视与夜战近袭加成',SANDBOX_WEATHERS.map(w=>[w.id,w.name]),sandboxState.weather,v=>{sandboxState.weather=v}))
  const seedRow=element('div',null,'row'),seedInfo=element('div','战场种子')
  seedInfo.append(element('small','更换种子可随机生成该地形的不同地图与掩体排布'))
  const seedInput=element('input');seedInput.value=sandboxState.seed;seedInput.style.width='110px';seedInput.oninput=()=>{sandboxState.seed=seedInput.value}
  const rollBtn=element('button','随机换图');rollBtn.onclick=()=>{
    sandboxState.seed='preview-'+Math.floor(100+Math.random()*900)
    seedInput.value=sandboxState.seed
    if(game.scene==='battle'&&game.battle?.sandbox)game.launchSandbox({...sandboxState})
  }
  seedRow.append(seedInfo,seedInput,rollBtn)
  mapCard.append(seedRow)
  frag.append(mapCard)

  // 2. 我军配置
  const friendCard=makeCard('我军配置','独立弹药与手榴弹补给，不扣存档')
  const fTroops=numRow('我军总兵力','按支数均分编制，最高 80,000 人','friendlyTroops',1,80000,'人')
  friendCard.append(fTroops.row,presetBar(fTroops.input,'friendlyTroops',[100,500,2000,10000]))
  friendCard.append(numRow('我军支数','多支部队可同时测试分路包抄与掩体走位','friendlyUnits',1,8,'支').row)
  friendCard.append(selectRow('我军武器','测试迫击炮破城或步枪/手榴弹交战',[...WEAPONS.map(w=>[w.id,w.name]),['unarmed','无枪（近战 / 手榴弹）']],sandboxState.friendlyWeapon,v=>{sandboxState.friendlyWeapon=v}))
  frag.append(friendCard)

  // 3. 敌军配置
  const enemyCard=makeCard('敌军配置','城池模式下敌军直接守在城池内部')
  const eTroops=numRow('敌军总兵力','城门耐久也会随敌军规模自动调整','enemyTroops',1,80000,'人')
  enemyCard.append(eTroops.row,presetBar(eTroops.input,'enemyTroops',[50,500,2000,9000]))
  enemyCard.append(numRow('敌军支数','拆分为多支敌方单位守卫战场','enemyUnits',1,8,'支').row)
  enemyCard.append(selectRow('敌军武器','选择敌方守军配备的武器',WEAPONS.map(w=>[w.id,w.name]),sandboxState.enemyWeapon,v=>{sandboxState.enemyWeapon=v}))
  frag.append(enemyCard)

  // 4. 启动按钮
  const actions=element('div',null,'sandbox-actions')
  const launch=element('button','进入战场演练','sandbox-launch')
  launch.onclick=()=>{
    const cfg={...sandboxState}
    closePanel()
    game.launchSandbox(cfg)
  }
  actions.append(launch)
  if (game.scene==='battle'&&game.battle?.sandbox) {
    const exit=element('button','退出演练回大地图','sandbox-exit')
    exit.onclick=()=>{closePanel();game.battle=null;game.openWorldMap()}
    actions.append(exit)
  }
  frag.append(actions)
  list.replaceChildren(frag)
  list.scrollTop=0
  status()
}
function render() {
  if (tab==='sandbox') {renderSandbox();return}
  const q=search.value.trim().toLowerCase()
  const type=tab==='sites'&&filter.selectedIndex>0?filter.value:''
  const frag=document.createDocumentFragment()
  inputs.clear()
  for (const group of groups) {
    if (group.tab!==tab||!group.note.includes(type)) continue
    const fields=group.fields.filter(f=>(group.name+group.note+f.label).toLowerCase().includes(q))
    if (!fields.length) continue
    const card=element('article'), heading=element('div',group.name,'group')
    heading.append(element('small',group.note))
    if (group.canTriggerRaid) {
      const btn=element('button','令敌进攻','site-raid-btn')
      btn.title='让周边敌军立即向 '+group.name+' 发起进攻'
      btn.onclick=()=>runDeveloperRaid(group.siteId,true)
      heading.append(btn)
    }
    card.append(heading,...fields.map(f=>rowFor(group,f)))
    frag.append(card)
  }
  if (!frag.childElementCount) frag.append(element('p','没有匹配的项目，请更换关键词或筛选条件。'))
  list.replaceChildren(frag)
  list.scrollTop=0
  status()
}
function switchTab(next) {
  tab=next
  document.querySelectorAll('[data-tab]').forEach(el=>el.setAttribute('aria-pressed',el.dataset.tab===tab))
  search.value=''
  search.hidden=tab==='sandbox'
  search.placeholder=tabs[tab][0]
  $('help').textContent=tabs[tab][1]
  filter.hidden=tab!=='sites'
  filter.selectedIndex=0
  $('defaults').hidden=tab!=='weapon'&&tab!=='shop'
  $('defaults').textContent=tab==='shop'?'默认并补满':'恢复默认'
  $('defaults').title=tab==='shop'?'恢复所有商品默认补货上限并补满库存':'恢复手榴弹和全部枪炮的原始参数'
  render()
}
function openPanel() {
  if (panel.open) return
  game.cancelTouch()
  if (syncShop(game.save)) game.persist()
  groups=editorFields(game)
  draft.clear()
  const modal=game.modal
  let start='stock',section
  if (modal==='shop') start='shop'
  else if (modal==='warehouse') section={weapons:'枪械',ammo:'弹药',logistics:'后勤',dishes:'熟食',materials:'材料'}[game.inventoryTab]
  else if (modal==='kitchen') section='后勤'
  else if (modal==='base-armory'||modal==='gathering') section='材料'
  else if (game.scene==='battle'&&game.battle?.sandbox) start='sandbox'
  else if (game.scene==='battle') section='弹药'
  else if (['village','region','raid','farm','base','village-station'].includes(modal)||modal==='campaign-deploy'&&game.deploymentRegionId) start='sites'
  switchTab(start)
  panel.showModal()
  const heading=[...list.querySelectorAll('.group')].find(h=>h.firstChild?.textContent===section)
  heading?.scrollIntoView({block:'start'})
}
function closePanel() {
  panel.close()
  game.last=0;game.dirty=true
  list.replaceChildren()
  groups=[];inputs.clear();draft.clear()
}
function runDeveloperRaid(targetId=null,fromPanel=false) {
  const res=triggerDeveloperRaid(game,targetId)
  if (!res.ok) {
    if (fromPanel) status(res.message)
    else game.notify(res.message)
    return
  }
  if (fromPanel) closePanel()
  game.persist()
  if (game.scene==='world-map') game.showRaidRoute(res.alert)
  game.dirty=true
  game.notify(res.message)
}
$('open').disabled=false
$('open').onclick=openPanel
$('trigger-raid').disabled=false
$('trigger-raid').onclick=()=>runDeveloperRaid(null,false)
$('close').onclick=closePanel
panel.oncancel=e=>{e.preventDefault();closePanel()}
document.addEventListener('keydown',e=>{
  if (e.key==='F2'&&!e.repeat) {
    e.preventDefault()
    if (panel.open) closePanel()
    else openPanel()
  }
  if (e.key==='F3'&&!e.repeat&&!panel.open) {
    e.preventDefault()
    runDeveloperRaid(null,false)
  }
  if (panel.open&&e.key==='Enter'&&e.target.type==='number'&&!e.isComposing) $('apply').click()
})
document.querySelectorAll('[data-tab]').forEach(btn=>btn.onclick=()=>switchTab(btn.dataset.tab))
search.oninput=filter.onchange=render
$('undo').onclick=()=>{draft.clear();render()}
$('defaults').onclick=()=>{
  for (const g of groups.filter(g=>g.tab===tab)) {
    for (const f of g.fields) stage(f,f.stock?g.fields[1].defaultValue:f.defaultValue)
  }
  render()
}
$('apply').onclick=()=>{
  const count=draft.size
  const error=applyEdits(game,groups,draft,()=>wx.setStorageSync(SAVE_KEY,game.save))
  if (error) {
    if (error.field) {
      switchTab(groups.find(g=>g.fields.includes(error.field)).tab)
      inputs.get(error.field)?.focus()
    }
    status(error.message)
    return
  }
  closePanel()
  game.notify('开发存档已更新 · '+count+' 项')
}
