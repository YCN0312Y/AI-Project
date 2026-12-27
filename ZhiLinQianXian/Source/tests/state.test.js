import {loadLegacyUnit} from './legacy-formation.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { SAVE_KEY,SAVE_EXPORT_PREFIX,SAVE_ENCRYPTED_PREFIX,GOODS,FORMATION_TYPES,freshSave,normalizeSave,validateSavePassphrase,exportSaveCode,exportSaveJson,importSaveData,formation,formationName,formationRoots,formationParent,lineageRows,splitGarrisonUnit,previewFormationMerge,mergeFormations,unmergeFormation,formationResources,autoFormationWeapons,setFormation,removeFormation,purchase,purchaseWeapon,equipWeapon,claim,settle } from '../js/state.js'
import { sha256 } from '../js/save-crypto.js'
import { MUSIC_TRACKS,initMusic,updateMusic,setMusicEnabled,setMusicPaused,pumpMusic,currentMusicTrack } from '../js/music.js'
import { WEAPONS } from '../js/weapons.js'
import {stationTroops} from '../js/villages.js'
import { Game } from '../js/game.js'
import { Battle } from '../js/battle.js'
test('新开局发放 200 发通用子弹，读档保留剩余数量',()=>{
  const s=normalizeSave(null)
  assert.equal(s.bullets,200)
  for(const count of [200,37,0,350]){
    s.bullets=count
    assert.equal(normalizeSave(s).bullets,count)
  }
})

test('shop cannot spend below zero; food inventory persists without buying manpower',()=>{
  const s=freshSave();assert(purchase(s,'millet'));assert.equal(s.troops,120);assert.equal(s.millet,10);assert.equal(s.coins,588)
  s.coins=0;assert.equal(purchase(s,'shells'),false);assert.equal(s.shells,2)
  assert.deepEqual(normalizeSave(JSON.parse(JSON.stringify(s))),s)
})
test('task rewards and battle settlement cannot be claimed twice',()=>{
  const s=freshSave(),b=new Battle('campaign',1,120);b.won=true;b.kills=12
  assert(settle(s,b));assert.equal(s.stage,2);assert.equal(settle(s,b),null)
  assert(claim(s,'first'));const coins=s.coins;assert.equal(claim(s,'first'),false);assert.equal(s.coins,coins)
})
test('战败或撤退只发少量金币，击敌人数和波次再高也最多发10金币',()=>{
  for(const mode of ['campaign','defense']){
    const s=freshSave(),battle=new Battle(mode,1,120)
    battle.kills=2000;battle.wave=15
    assert.equal(settle(s,battle).coins,10);assert.equal(s.coins,610);assert.equal(s.kills,2000)
  }
})
test('invalid saves recover usable defaults',()=>{
  const s=normalizeSave({troops:-100,stage:999,coins:NaN,claimed:['fake'],name:'',settings:{effects:false}})
  assert.equal(s.troops,120);assert.equal(s.stage,12);assert.equal(s.coins,600);assert.equal(s.settings.effects,false);assert.deepEqual(s.claimed,[])
})
test('first campaign can complete through actual simulation',()=>{
  const b=new Battle('campaign',1,120)
  for(let i=0;i<60*180&&!b.done;i++)b.update(1/60)
  assert(b.done);assert(b.won);assert(b.kills>0)
})
test('removed battlefield skills have no effect and movement stays in bounds',()=>{
  const b=new Battle('defense',1,120);assert.equal(typeof b.heal,'undefined')
  assert.equal(b.strike(),false);b.enemies.push({x:900,y:400,hp:130,maxHp:130,cool:10});assert.equal(b.strike(),false);assert.equal(b.enemies[0].hp,130)
  b.command(-999,9999);assert.deepEqual(b.target,{x:75,y:625})
})
test('旧存档获得初始步枪，枪械可重复购买并保留数量',()=>{
  const s=normalizeSave({name:'老指挥官',coins:1200,stage:5}),price=WEAPONS.find(w=>w.id==='machinegun').price
  assert.deepEqual(s.weaponCounts,{rifle:120,pistol:0,machinegun:0,sniper:0,mortar:0});assert.equal(s.equippedWeapon,'rifle');assert.equal(s.stage,5)
  assert.equal(equipWeapon(s,'mortar'),false);assert.equal(purchaseWeapon(s,'unknown'),false)
  assert(purchaseWeapon(s,'machinegun'));assert.equal(s.coins,1200-price);assert(purchaseWeapon(s,'machinegun'));assert.equal(s.coins,1200-price*2);assert.equal(s.weaponCounts.machinegun,2)
  assert.equal(purchaseWeapon(s,'machinegun'),false);assert.equal(s.weaponCounts.machinegun,2);assert.equal(s.coins,1200-price*2)
  assert.equal(purchaseWeapon(s,'mortar'),false);assert(equipWeapon(s,'machinegun'))
  assert.deepEqual(normalizeSave(JSON.parse(JSON.stringify(s))),s)
  const invalid=normalizeSave({weapons:['fake','sniper','sniper'],equippedWeapon:'mortar'})
  assert.equal(invalid.weaponCounts.rifle,120);assert.equal(invalid.weaponCounts.sniper,1);assert.equal(invalid.equippedWeapon,'rifle')
  assert.deepEqual(normalizeSave(invalid),invalid)
  const counts=normalizeSave({weaponCounts:{rifle:0,pistol:5.9,machinegun:-2,sniper:NaN,mortar:1e20},weapons:['sniper'],equippedWeapon:'sniper'})
  assert.deepEqual(counts.weaponCounts,{rifle:0,pistol:5,machinegun:0,sniper:0,mortar:10000000});assert.equal(counts.equippedWeapon,'pistol')
})
test('weapon range, damage, fire cadence and mortar splash affect combat',()=>{
  const make=(id,distance)=>{const b=new Battle('campaign',1,120,id);b.pending=0;b.cool=0;b.enemies=[{x:b.x+distance,y:b.y,hp:1000,maxHp:1000,cool:100}];return b}
  const rifle=make('rifle',600);rifle.update(.01);assert.equal(rifle.enemies[0].hp,1000)
  const sniper=make('sniper',600);sniper.update(.01);assert.equal(sniper.enemies[0].hp,960);sniper.update(.1);assert.equal(sniper.enemies[0].hp,960)
  const mg=make('machinegun',400);mg.update(.01);assert.equal(mg.enemies[0].hp,992);mg.update(.14);assert.equal(mg.enemies[0].hp,984)
  const mortar=make('mortar',400);mortar.enemies.push({x:mortar.x+450,y:mortar.y,hp:1000,maxHp:1000,cool:100},{x:mortar.x+650,y:mortar.y,hp:1000,maxHp:1000,cool:100})
  mortar.update(.01);assert.deepEqual(mortar.enemies.map(e=>e.hp),[970,970,1000]);assert.equal(mortar.hp,120)
})
test('背景音乐设置默认开启，可持久化且拒绝非法值',()=>{
  const s=freshSave();assert.equal(s.settings.music,true)
  s.settings.music=false
  assert.equal(normalizeSave(JSON.parse(JSON.stringify(s))).settings.music,false)
  assert.equal(normalizeSave({settings:{music:'yes'}}).settings.music,true)
  assert.deepEqual(normalizeSave(JSON.parse(JSON.stringify(s))),s)
})
test('总指挥资料显示昵称、兵力、胜场和修改名称入口',()=>{
  const g=Object.create(Game.prototype),labels=[]
  g.ctx=new Proxy({fillText:value=>labels.push(value)},{get:(o,key)=>o[key]??(()=>{}),set:(o,key,value)=>(o[key]=value,true)})
  g.save=normalizeSave({name:'前线指挥官',troops:120,wins:3,xp:30000});g.buttons=[];g.modal='army'
  g.drawModal()
  assert(labels.includes('总指挥'));assert(labels.includes('前线指挥官'))
  assert(labels.includes('部队兵力 120    /    累计胜利 3'))
  assert(!labels.some(label=>/军功|职务|晋升/.test(label)))
  assert(g.buttons.some(b=>b.id==='rename'))
})

test('旧存档和战报移除军功，战斗仍发金币并且只结算一次',()=>{
  const s=normalizeSave({name:'老指挥官',xp:90,troops:120,coins:900,wins:1,
    raidReports:[{id:1,siteId:1,force:12,outcome:'won',xp:90,coins:140,expiresAt:Date.now()+10000}]})
  assert(!Object.hasOwn(freshSave(),'xp'));assert(!Object.hasOwn(s,'xp'))
  assert.equal(s.troops,120);assert.equal(s.coins,900);assert.equal(s.wins,1)
  assert.equal(s.raidReports[0].coins,140);assert(!Object.hasOwn(s.raidReports[0],'xp'))
  const b=new Battle('campaign',1,120);b.kills=4
  const reward=settle(s,b)
  assert(!Object.hasOwn(reward,'xp'));assert(!Object.hasOwn(s,'xp'))
  assert.equal(reward.coins,1);assert.equal(s.kills,4)
  assert.equal(settle(s,b),null);assert.equal(s.coins,901)
  const restored=normalizeSave(JSON.parse(JSON.stringify(s)))
  assert.deepEqual(restored,s)
})

test('商城各类物资按份数入库，余额不足不扣款，刷新后保留',()=>{
  const s=freshSave();s.coins=5000
  for(const item of GOODS){
    const before=s[item.id],coins=s.coins
    assert(purchase(s,item.id));assert.equal(s[item.id],before+item.amount);assert.equal(s.coins,coins-item.price)
  }
  assert.deepEqual(normalizeSave(JSON.parse(JSON.stringify(s))),s)
  s.coins=0;const before=JSON.stringify(s)
  for(const item of GOODS)assert.equal(purchase(s,item.id),false)
  assert.equal(purchase(s,'unknown'),false);assert.equal(JSON.stringify(s),before)
  const old=normalizeSave({coins:333,medkits:7,shells:4,stage:9,weapons:['rifle','sniper'],equippedWeapon:'sniper'})
  assert.equal(purchase(old,'medkits'),false);assert.equal(purchase(old,'bandages'),false)
  assert(!Object.hasOwn(old,'medkits'));assert.equal(old.shells,4);assert.equal(old.stage,9);assert.equal(old.equippedWeapon,'sniper')
  for(const id of ['bullets','mortarAmmo','grenades'])assert.equal(old[id],0)
  const invalid=normalizeSave({rifleAmmo:-3,pistolAmmo:NaN,grenades:Infinity,bandages:2.9,mortarAmmo:1e20})
  assert.equal(invalid.bullets,0);assert.equal(invalid.grenades,0);assert(!Object.hasOwn(invalid,'bandages'));assert.equal(invalid.mortarAmmo,10000000)
})

test('手枪可以购买、装备与持久化，使用独立射程和伤害',()=>{
  const s=freshSave(),price=WEAPONS.find(w=>w.id==='pistol').price
  assert(purchaseWeapon(s,'pistol'));assert(equipWeapon(s,'pistol'))
  assert(purchaseWeapon(s,'pistol'));assert.equal(s.weaponCounts.pistol,2);assert.equal(s.coins,600-price*2)
  assert.deepEqual(normalizeSave(JSON.parse(JSON.stringify(s))),s)
  const b=new Battle('campaign',1,s.troops,s.equippedWeapon);b.cool=0;b.pending=0
  b.enemies=[{x:b.x+350,y:b.y,hp:100,maxHp:100,cool:100}];b.update(.01);assert.equal(b.enemies[0].hp,100)
  b.enemies[0].x=b.x+200;b.update(.01);assert.equal(b.enemies[0].hp,93.5)
})

test('商城提供购买入口，仓库按实际配发显示已装备和未装备数',()=>{
  const g=Object.create(Game.prototype)
  const labels=[]
  g.ctx=new Proxy({fillText(value){labels.push(value)}}, {get:(o,key)=>o[key]??(()=>{}),set:(o,key,value)=>(o[key]=value,true)})
  g.save=freshSave();g.persist=()=>{};g.notify=()=>{}
  const draw=()=>{labels.length=0;g.buttons=[];g.drawModal();for(const b of g.buttons){assert(b.x>=270&&b.y>=130&&b.x+b.w<=1170&&b.y+b.h<=680,b.id)}}
  g.open('shop');draw()
  assert.deepEqual(g.buttons.filter(b=>b.id.startsWith('tab-')).map(b=>b.id),['tab-weapons','tab-ammo','tab-logistics'])
  for(const w of WEAPONS)assert(g.buttons.some(b=>b.id==='buy-weapon-'+w.id))
  g.buttons.find(b=>b.id==='buy-weapon-pistol').fn();draw();g.buttons.find(b=>b.id==='buy-weapon-pistol').fn()
  assert.equal(g.save.weaponCounts.pistol,2);assert.equal(g.save.equippedWeapon,'rifle')
  g.open('warehouse');draw();assert.equal(g.buttons.some(b=>b.id.startsWith('equip-')||b.id.startsWith('buy-weapon-')),false)
  assert.deepEqual(g.buttons.filter(b=>b.id.startsWith('tab-')).map(b=>b.id),['tab-weapons','tab-ammo','tab-logistics','tab-dishes','tab-materials'])
  assert(!labels.includes('轻机枪'))
  assert(labels.includes('总数 120 把'));assert(labels.includes('已装备 0 把'));assert(labels.includes('未装备 120 把'))
  assert(setFormation(g.save,'squad',10,null,{rifle:5,pistol:1}).ok)
  for(let i=0;i<2;i++)assert(setFormation(g.save,'squad',10,null,{rifle:5}).ok)
  assert(mergeFormations(g.save,[1,2,3]).ok);draw()
  assert(labels.includes('已装备 15 把'));assert(labels.includes('未装备 105 把'))
  assert(labels.includes('总数 2 把'));assert(labels.includes('已装备 1 把'));assert(labels.includes('未装备 1 把'))
  assert(setFormation(g.save,'squad',10,1,{rifle:5}).ok);draw()
  assert(labels.includes('已装备 0 把'));assert(labels.includes('未装备 2 把'))
  assert.equal(g.save.weaponCounts.pistol,2);g.open('shop')
  for(const category of ['ammo','logistics']){
    g.inventoryTab=category;draw()
    for(const item of GOODS.filter(v=>v.category===category))assert(g.buttons.some(b=>b.id==='buy-'+item.id))
  }
  g.inventoryTab='ammo';draw();g.buttons.find(b=>b.id==='buy-bullets').fn();assert.equal(g.save.bullets,30)
  g.open('warehouse');g.inventoryTab='ammo';draw();assert.equal(g.buttons.some(b=>b.id.startsWith('buy-')),false)
  g.open('formation');draw();assert(g.buttons.some(b=>b.id==='formation-shop'))
  g.buttons.find(b=>b.id==='formation-shop').fn();assert.equal(g.modal,'shop')
})

test('枪械采用最新价格表，余额不足时拒绝购买且不扣款',()=>{
  assert.deepEqual(WEAPONS.map(w=>[w.name,w.price]),[['步枪',40],['手枪',30],['轻机枪',500],['狙击枪',700],['迫击炮',1000]])
  const s=freshSave();s.coins=1000
  assert(purchaseWeapon(s,'sniper'));assert.equal(s.coins,300)
  const before=JSON.stringify(s);assert.equal(purchaseWeapon(s,'sniper'),false);assert.equal(JSON.stringify(s),before)
  assert.deepEqual(normalizeSave(JSON.parse(JSON.stringify(s))),s)
})

test('初始步枪赠送 120 把，追加购买扣款；全部枪械均可按数量补购',()=>{
  const s=freshSave();s.coins=10000
  for(const w of WEAPONS){
    const n=s.weaponCounts[w.id],coins=s.coins
    assert(w.price>0);assert(purchaseWeapon(s,w.id));assert.equal(purchaseWeapon(s,w.id),w.id!=='sniper')
    const count=w.id==='sniper'?1:2
    assert.equal(s.weaponCounts[w.id],n+count);assert.equal(s.coins,coins-w.price*count)
  }
  assert.deepEqual(normalizeSave(JSON.parse(JSON.stringify(s))),s)
  s.weaponCounts.mortar=10000000;const coins=s.coins
  assert.equal(purchaseWeapon(s,'mortar'),false);assert.equal(s.coins,coins)
})

test('初始步枪补齐到 120 把，旧存档购买数量保留且重复加载不重复赠送',()=>{
  assert.equal(freshSave().weaponCounts.rifle,120)
  const old=normalizeSave({troops:140,coins:432,weaponCounts:{rifle:4,pistol:3},rifleAmmo:70})
  assert.equal(old.weaponCounts.rifle,123);assert.equal(old.weaponCounts.pistol,3)
  assert.equal(old.troops,140);assert.equal(old.coins,432);assert.equal(old.bullets,70)
  assert.deepEqual(normalizeSave(JSON.parse(JSON.stringify(old))),old)
  assert.equal(normalizeSave({weaponStockVersion:2,weaponCounts:{rifle:2}}).weaponCounts.rifle,2)
})

test('手动编制严格采用八种人数区间，两端可创建，越界和非整数不改变存档',()=>{
  assert.deepEqual(FORMATION_TYPES.map(k=>[k.name,k.min,k.max]),[['班',10,14],['排',35,45],['连',120,150],['营',450,600],['团',1500,3000],['旅',4000,6000],['师',8000,14000],['军',15000,35000]])
  for(const kind of FORMATION_TYPES){
    const s=freshSave();s.troops=500000;s.weaponCounts.rifle=500000
    assert(setFormation(s,kind.id,kind.min).ok);assert(setFormation(s,kind.id,kind.max).ok)
    for(const bad of [kind.min-1,kind.max+1,kind.min+.5,NaN,Infinity,String(kind.min)]){
      const before=JSON.stringify(s);assert.equal(setFormation(s,kind.id,bad).ok,false);assert.equal(JSON.stringify(s),before)
    }
    assert.deepEqual(normalizeSave(JSON.parse(JSON.stringify(s))),s)
  }
  assert.deepEqual(freshSave().formations,[])
})

test('旧编制调整上限后原样保留，超编可换装不可增员，欠编可逐次补充',()=>{
  for(const [type,troops] of [['battalion',1000],['division',15000],['army',80000]]){
    const raw=freshSave()
    raw.troops=troops+1
    raw.formations=[{id:1,number:1,type,troops,weapons:{rifle:100}}]
    const s=normalizeSave(raw)
    assert.equal(s.formations[0].troops,troops)
    assert.equal(setFormation(s,type,troops+1,1).ok,false)
    assert(setFormation(s,type,troops,1,{rifle:50}).ok)
    assert.deepEqual(normalizeSave(s).formations,s.formations)
  }
  const s=freshSave()
  assert.equal(setFormation(s,'platoon',30).ok,false)
  loadLegacyUnit(s,'platoon',30)
  assert(setFormation(s,'platoon',31,1).ok)
  assert.equal(normalizeSave(s).formations[0].troops,31)
  assert(setFormation(s,'platoon',45,1).ok)
  assert.equal(setFormation(s,'platoon',46,1).ok,false)
})

test('编制不能超额占用兵力或武器，修改不重复占用，解散释放名额',()=>{
  const s=freshSave();assert(setFormation(s,'company',120).ok)
  assert.equal(setFormation(s,'platoon',35).ok,false);assert.equal(s.formations.length,1)
  const id=s.formations[0].id;assert(setFormation(s,'company',120,id).ok)
  assert.equal(formation(s).assignedTroops,120);assert.equal(formation(s).availableSlots,0)
  assert.equal(setFormation(s,'company',121,id).ok,false);assert.equal(s.formations[0].troops,120)
  assert(removeFormation(s,id));assert.equal(removeFormation(s,id),false);assert.equal(formation(s).availableSlots,120)
  s.weaponCounts.rifle=13;assert(setFormation(s,'squad',10).ok)
  assert(setFormation(s,'squad',10).ok);assert.equal(s.formations[1].weapons.rifle,3);assert.equal(formation(s).availableSlots,100)
  assert.equal(setFormation(s,'army',80000).ok,false);assert.equal(setFormation(s,'unknown',7).ok,false)
  assert.equal(setFormation(s,'squad',10,999).ok,false)
})

test('仅手动编制的兵力参与出战，多余武器和未编人员不会自动参战',()=>{
  const s=freshSave(),g=Object.create(Game.prototype);g.save=s;g.scene='lobby';g.battle=null;g.notify=()=>{}
  g.start('campaign',1,[]);assert.equal(g.scene,'lobby');assert.equal(g.battle,null)
  assert(setFormation(s,'squad',10).ok);assert(setFormation(s,'platoon',35).ok)
  assert.equal(formation(s).armedTroops,45);assert.equal(formation(s).unassignedTroops,75)
  g.start('campaign',1,s.formations.map(unit=>unit.id));assert.equal(g.battle.maxHp,45);assert.equal(s.troops,120);assert.equal(s.weaponCounts.rifle,120)
  s.weaponCounts.rifle=200;assert.equal(formation(s).armedTroops,45);assert.equal(formation(s).spareWeapons,155)
})

test('载入存档拒绝非法编制和重复编号，旧存档不自动创建固定编制',()=>{
  const s=freshSave();assert(loadLegacyUnit(s,'squad',10).ok);assert(loadLegacyUnit(s,'company',100).ok)
  assert.deepEqual(normalizeSave(JSON.parse(JSON.stringify(s))),s)
  const invalid=normalizeSave({...s,formations:[null,{id:1,type:'fake',troops:10},{id:1,type:'squad',troops:6},{id:1,type:'squad',troops:10},{id:1,type:'squad',troops:12},{id:2,type:'company',troops:120},{id:3,type:'platoon',troops:30}]})
  assert.deepEqual(invalid.formations.map(({id,type,troops})=>({id,type,troops})),[{id:1,type:'squad',troops:10},{id:3,type:'platoon',troops:30}])
  assert.deepEqual(normalizeSave({troops:120}).formations,[])
})

test('混合配发按武器种类预留库存，修改换装和解散正确释放，配发总数必须等于人数',()=>{
  const s=freshSave();s.weaponCounts.machinegun=2
  assert(setFormation(s,'squad',10,null,{rifle:8,machinegun:2}).ok)
  const id=s.formations[0].id
  assert.equal(formationResources(s).weapons.rifle,112);assert.equal(formationResources(s).weapons.machinegun,0)
  assert.equal(formationResources(s,id).weapons.machinegun,2);assert.equal(s.weaponCounts.machinegun,2)
  for(const bad of [{rifle:5,machinegun:2},{rifle:9,machinegun:2},{rifle:9,pistol:1},{rifle:8,machinegun:1.5},{rifle:10,unknown:1}]){
    const before=JSON.stringify(s);assert.equal(setFormation(s,'squad',10,null,bad).ok,false);assert.equal(JSON.stringify(s),before)
  }
  assert(setFormation(s,'squad',10,id,{rifle:10}).ok);assert.equal(formationResources(s).weapons.machinegun,2)
  assert(setFormation(s,'squad',10,null,{rifle:5,machinegun:2}).ok)
  const restored=normalizeSave(JSON.parse(JSON.stringify(s)));assert.deepEqual(restored,s)
  assert(removeFormation(s,s.formations[1].id));assert.equal(formationResources(s).weapons.machinegun,2)
})

test('旧编制载入时补上可用武器，显式超配的存档不会重复占用同种武器',()=>{
  const s=freshSave();s.weaponCounts={rifle:12,pistol:7,machinegun:0,sniper:0,mortar:0}
  const old=normalizeSave({...s,formations:[{id:1,type:'squad',troops:12},{id:2,type:'squad',troops:7}]})
  assert.equal(old.formations[0].weapons.rifle,12);assert.equal(old.formations[1].weapons.pistol,7)
  assert.deepEqual(normalizeSave(JSON.parse(JSON.stringify(old))),old)
  const invalid=normalizeSave({...s,formations:[{id:1,type:'squad',troops:10,weapons:{rifle:10}},{id:2,type:'squad',troops:7,weapons:{rifle:7}}]})
  assert.equal(invalid.formations.length,1)
})

test('人数超过未编人员时编辑页即时提示，分类总览不展示武器明细和人数区间',()=>{
  const g=Object.create(Game.prototype),texts=[]
  g.ctx=new Proxy({fillText:value=>texts.push(String(value))},{get:(o,key)=>o[key]??(()=>{}),set:(o,key,value)=>(o[key]=value,true)})
  g.save=freshSave();g.persist=()=>{};g.notify=()=>{}
  assert(loadLegacyUnit(g.save,'company',115).ok)
  g.open('formation');g.buttons=[];g.drawModal()
  assert.equal(texts.some(v=>v.includes('区间')||v.includes('步枪×')),false)
  g.editFormation();texts.length=0;g.buttons=[];g.drawModal()
  assert(texts.some(v=>v.includes('未编人员不足')&&v.includes('5 人')))
  g.buttons.find(b=>b.id==='formation-save').fn();assert.equal(g.save.formations.length,1)
  g.editFormation(g.save.formations[0]);assert.equal(formationResources(g.save,g.formationDraft.id).troops,120)
})

test('混编部队按实际配枪人数射击，步枪与轻机枪从同一库存扣弹',()=>{
  const s=freshSave();s.weaponCounts.machinegun=2;s.bullets=10
  assert(setFormation(s,'squad',10,null,{rifle:8,machinegun:2}).ok)
  const g=Object.create(Game.prototype);g.save=s;g.start('campaign',1,[1])
  const b=g.battle,unit=b.units[0];assert.deepEqual(unit.groups.map(group=>[group.weapon.id,group.troops]),[['rifle',8],['machinegun',2]])
  b.pending=0;b.enemies=[{x:unit.x+200,y:unit.y,hp:1000,maxHp:1000,cool:100}]
  b.update(.21);assert(b.enemies[0].hp<1000&&b.enemies[0].hp>995)
  assert(s.bullets<10&&b.ammoSpent>0)
  assert.equal(s.weaponCounts.rifle,120);assert.equal(s.weaponCounts.machinegun,2)
})

test('三支同级部队合编保留原部队和混合武器，统计、出战、解除均不重复计算',()=>{
  const s=freshSave();s.weaponCounts.machinegun=6
  for(let i=0;i<3;i++)assert(setFormation(s,'squad',10,null,{rifle:8,machinegun:2}).ok)
  const originals=JSON.stringify(s.formations),before=formation(s),inventory=JSON.stringify(s.weaponCounts)
  assert.equal(previewFormationMerge(s,[1,2,3]).kind.id,'platoon')
  const result=mergeFormations(s,[1,2,3]);assert(result.ok)
  assert.equal(result.unit.troops,30);assert.equal(result.unit.weapons.rifle,24);assert.equal(result.unit.weapons.machinegun,6)
  assert.equal(formationRoots(s).length,1);assert.equal(formationParent(s,1).id,result.unit.id)
  assert.deepEqual(formation(s),before);assert.equal(JSON.stringify(s.weaponCounts),inventory)
  const g=Object.create(Game.prototype);g.save=s;g.start('campaign',1,[result.unit.id])
  assert.equal(g.battle.maxHp,30);assert.equal(g.battle.units.length,1);assert.deepEqual(g.battle.units[0].groups.map(v=>[v.weapon.id,v.troops]),[['rifle',24],['machinegun',6]])
  assert.deepEqual(normalizeSave(JSON.parse(JSON.stringify(s))),s)
  assert.equal(removeFormation(s,result.unit.id),false)
  assert.equal(unmergeFormation(s,result.unit.id).ok,false);g.home()
  assert(unmergeFormation(s,result.unit.id).ok);assert.equal(JSON.stringify(s.formations),originals);assert.deepEqual(formation(s),before)
})

test('合编拒绝数量错误、重复选择、不同级别、已有上级及超过上限，失败不修改存档',()=>{
  const s=freshSave();for(let i=0;i<3;i++)assert(setFormation(s,'squad',10).ok)
  assert(setFormation(s,'platoon',35).ok)
  for(const ids of [[1,2],[1,1,2],[1,2,999],[1,2,4]]){
    const before=JSON.stringify(s);assert.equal(mergeFormations(s,ids).ok,false);assert.equal(JSON.stringify(s),before)
  }
  for(let id=1;id<=3;id++)assert(setFormation(s,'squad',10,id).ok)
  assert(mergeFormations(s,[1,2,3]).ok);const before=JSON.stringify(s)
  assert.equal(mergeFormations(s,[1,2,3]).ok,false);assert.equal(JSON.stringify(s),before)
  const big=freshSave();big.troops=500000;big.weaponCounts.rifle=500000
  for(let i=0;i<3;i++)assert(setFormation(big,'regiment',3000).ok)
  assert.equal(mergeFormations(big,[1,2,3]).ok,false)
  const top=freshSave();top.troops=500000;top.weaponCounts.rifle=500000
  for(let i=0;i<3;i++)assert(setFormation(top,'army',30000).ok)
  assert.equal(mergeFormations(top,[1,2,3]).ok,false)
})

test('班到军的七条合编路径不受上级人数下限限制，仍按相邻级别校验',()=>{
  for(let i=0;i<FORMATION_TYPES.length-1;i++){
    const s=freshSave();s.troops=500000;s.weaponCounts.rifle=500000
    const lower=FORMATION_TYPES[i],upper=FORMATION_TYPES[i+1],n=lower.min
    for(let j=0;j<3;j++)assert(setFormation(s,lower.id,n).ok)
    const result=mergeFormations(s,[1,2,3]);assert(result.ok);assert.equal(result.unit.type,upper.id)
    assert.equal(result.unit.troops,n*3);assert.equal(formation(s).assignedTroops,n*3)
  }
})

test('多级合编保存层级，修改下属同步更新所有祖先，不能破坏上级人数或成员关系',()=>{
  const s=freshSave();for(let i=0;i<9;i++)assert(setFormation(s,'squad',12).ok)
  const platoons=[]
  for(let i=0;i<3;i++){const result=mergeFormations(s,[i*3+1,i*3+2,i*3+3]);assert(result.ok);platoons.push(result.unit.id)}
  const company=mergeFormations(s,platoons);assert(company.ok)
  assert.equal(formation(s).assignedTroops,108);assert.equal(formationRoots(s).length,1)
  assert(setFormation(s,'squad',10,1).ok);assert.equal(company.unit.troops,106)
  assert.equal(s.formations.find(u=>u.id===platoons[0]).troops,34);assert.equal(company.unit.weapons.rifle,106)
  assert(setFormation(s,'squad',10,4).ok);assert.equal(company.unit.troops,104)
  assert.equal(setFormation(s,'platoon',25,1).ok,false);assert.equal(removeFormation(s,1),false)
  assert.equal(setFormation(s,'company',110,company.unit.id).ok,false)
  assert.equal(unmergeFormation(s,platoons[0]).ok,false)
  assert.deepEqual(normalizeSave(JSON.parse(JSON.stringify(s))),s)
  assert(unmergeFormation(s,company.unit.id).ok);assert(unmergeFormation(s,platoons[0]).ok)
  assert.equal(formation(s).assignedTroops,104);assert.equal(formationRoots(s).length,5)
})

test('载入合编存档重建汇总，拒绝共享下属、自引用和循环，非法上级不吞掉原部队',()=>{
  const s=freshSave();for(let i=0;i<4;i++)assert(setFormation(s,'squad',10).ok)
  const raw=[...s.formations,{id:5,type:'platoon',troops:999,weapons:{rifle:999},children:[1,2,3]},
    {id:6,type:'platoon',children:[1,2,4]},{id:7,type:'platoon',children:[7,1,2]},
    {id:8,type:'company',children:[9,9,9]},{id:9,type:'platoon',children:[8,8,8]}]
  const restored=normalizeSave({...s,formations:raw.reverse()})
  assert.equal(restored.formations.length,5);assert.equal(restored.formations.find(u=>u.id===5).troops,30)
  assert.equal(restored.formations.find(u=>u.id===5).weapons.rifle,30)
  assert.equal(formation(restored).assignedTroops,40);assert.equal(formationRoots(restored).length,2)
  assert.deepEqual(normalizeSave(JSON.parse(JSON.stringify(restored))),restored)
})

test('合编界面支持滚动选择、预览、查看下属和解除，操作按钮均位于面板内',()=>{
  const g=Object.create(Game.prototype)
  g.ctx=new Proxy({}, {get:(o,key)=>o[key]??(()=>{}),set:(o,key,value)=>(o[key]=value,true)})
  g.save=freshSave();g.persist=()=>{};g.notify=()=>{}
  for(let i=0;i<6;i++)assert(setFormation(g.save,'squad',10).ok)
  const draw=()=>{g.buttons=[];g.drawModal();for(const b of g.buttons)assert(b.x>=270&&b.y>=130&&b.x+b.w<=1170&&b.y+b.h<=680,b.id)}
  g.open('formation');draw();g.buttons.find(b=>b.id==='formation-merge').fn();draw()
  assert(!g.buttons.some(b=>b.id==='merge-prev'||b.id==='merge-next'))
  assert(g.rosterScroll.max>0&&!g.buttons.some(b=>b.id==='merge-select-6'))
  g.buttons.find(b=>b.id==='merge-select-1').fn();draw();g.buttons.find(b=>b.id==='merge-select-2').fn();draw()
  g.scrollRoster(g.rosterScroll.max);draw();g.buttons.find(b=>b.id==='merge-select-6').fn();draw()
  g.buttons.find(b=>b.id==='merge-confirm').fn();assert.equal(g.modal,'formation-detail');draw()
  assert.equal(formationRoots(g.save).length,4);assert.equal(g.buttons.filter(b=>b.id.startsWith('child-view-')).length,3)
  g.buttons.find(b=>b.id==='children-release').fn();assert.equal(g.modal,'formation');assert.equal(formationRoots(g.save).length,6)
  assert.equal(formation(g.save).assignedTroops,60)
})

test('每种编制独立从 1 编号，合编名称不沿用班的编号，原部队编号保留',()=>{
  const s=freshSave();for(let i=0;i<6;i++)assert(setFormation(s,'squad',10).ok)
  assert.deepEqual(s.formations.map(formationName),['1班','2班','3班','4班','5班','6班'])
  const first=mergeFormations(s,[1,2,3]),second=mergeFormations(s,[4,5,6])
  assert(first.ok&&second.ok);assert.equal(formationName(first.unit),'1排');assert.equal(formationName(second.unit),'2排')
  assert.deepEqual(normalizeSave(JSON.parse(JSON.stringify(s))),s)
  assert(unmergeFormation(s,first.unit.id).ok);assert.equal(formationName(second.unit),'2排')
  assert.equal(formationName(mergeFormations(s,[1,2,3]).unit),'1排')
})

test('旧编号迁移按类型分配，重复或非法显示编号得到修复，内部隶属关系保持不变',()=>{
  const s=freshSave();for(let i=0;i<3;i++)assert(setFormation(s,'squad',10).ok)
  const parent=mergeFormations(s,[1,2,3]).unit
  const legacy=JSON.parse(JSON.stringify(s));legacy.formations.forEach(u=>delete u.number)
  const restored=normalizeSave(legacy)
  assert.deepEqual(restored.formations.map(formationName),['1班','2班','3班','1排'])
  assert.deepEqual(restored.formations.find(u=>u.id===parent.id).children,[1,2,3])
  assert.deepEqual(normalizeSave(JSON.parse(JSON.stringify(restored))),restored)
  legacy.formations[0].number=1;legacy.formations[1].number=1;legacy.formations[2].number=-7
  assert.deepEqual(normalizeSave(legacy).formations.map(formationName),['1班','2班','3班','1排'])
})

test('各排分出的班各自从1编号，独立班另算，交替分兵和刷新都保持顺序',()=>{
  let s=freshSave()
  assert(setFormation(s,'platoon',35).ok);assert(setFormation(s,'platoon',35).ok);assert(setFormation(s,'squad',10).ok)
  assert(stationTroops(s,1,[1,2]).ok)
  for(const id of [1,2])assert(splitGarrisonUnit(s,id,'squad',10).ok)
  s=normalizeSave(s)
  for(const id of [1,2])assert(splitGarrisonUnit(s,id,'squad',10).ok)
  assert(setFormation(s,'squad',10).ok)
  const names=['1排','2排','1班','1排-1班','2排-1班','1排-2班','2排-2班','2班']
  assert.deepEqual(s.formations.map(formationName),names)
  assert.deepEqual(normalizeSave(s),s)
  const old=structuredClone(s);delete old.formationNumberVersion
  old.formations.filter(unit=>unit.splitParent!==undefined).forEach((unit,index)=>{unit.number=index+3})
  assert.deepEqual(normalizeSave(old),s)
  assert(removeFormation(s,4));const replacement=splitGarrisonUnit(s,1,'squad',10).unit
  assert.equal(formationName(replacement),'1排-1班')
  const children=lineageRows(s.formations).filter(row=>row.unit.splitParent===1)
  assert.deepEqual(children.map(({unit})=>formationName(unit)),['1排-1班','1排-2班'])
})

test('旧存档重新编号时同步更新多级分队的上级称呼',()=>{
  const s=freshSave()
  assert(loadLegacyUnit(s,'company',100).ok);assert(stationTroops(s,1,[1]).ok)
  const platoon=splitGarrisonUnit(s,1,'platoon',35).unit
  assert(stationTroops(s,2,[platoon.id]).ok);assert(splitGarrisonUnit(s,platoon.id,'squad',10).ok)
  const old=structuredClone(s);delete old.formationNumberVersion
  old.formations[1].number=4;old.formations[2].number=8;old.formations[2].splitPrefix='1连-4排'
  assert.deepEqual(normalizeSave(old),s)
  assert.equal(formationName(normalizeSave(old).formations[2]),'1连-1排-1班')
})

test('旧存档已有分队合编时保留实际下属与兵力，不允许新建同样的合编',()=>{
  const s=freshSave()
  assert(loadLegacyUnit(s,'platoon',30).ok);assert(loadLegacyUnit(s,'squad',10).ok);assert(loadLegacyUnit(s,'squad',10).ok)
  assert(stationTroops(s,1,[1]).ok)
  const branch=splitGarrisonUnit(s,1,'squad',10).unit
  const children=[2,3,branch.id]
  assert.equal(mergeFormations(s,children).ok,false)
  s.formations.push({id:5,number:2,type:'platoon',children,troops:30,weapons:{...branch.weapons,rifle:30}})
  const restored=normalizeSave(s)
  assert.deepEqual(formationParent(restored,branch.id).children,children)
  assert.equal(formation(restored).assignedTroops,50)
})

test('编制总览按类型进入，列表仅显示概要，逐层查看和路径返回不改变编制数据',()=>{
  const g=Object.create(Game.prototype),texts=[]
  g.ctx=new Proxy({fillText:value=>texts.push(String(value))},{get:(o,key)=>o[key]??(()=>{}),set:(o,key,value)=>(o[key]=value,true)})
  g.save=freshSave();g.persist=()=>{};g.notify=()=>{}
  for(let i=0;i<9;i++)assert(setFormation(g.save,'squad',12,null,[{},{rifle:6}][i]??null).ok)
  const platoons=[];for(let i=0;i<3;i++)platoons.push(mergeFormations(g.save,[i*3+1,i*3+2,i*3+3]).unit.id)
  const company=mergeFormations(g.save,platoons).unit,before=JSON.stringify(g.save)
  const draw=()=>{texts.length=0;g.buttons=[];g.drawModal();for(const b of g.buttons)assert(b.x>=270&&b.y>=130&&b.x+b.w<=1170&&b.y+b.h<=680,b.id)}
  g.open('formation');draw();assert.equal(g.buttons.filter(b=>b.id.startsWith('formation-category-')).length,8)
  g.buttons.find(b=>b.id==='formation-category-company').fn();draw();assert.equal(g.modal,'formation-list')
  assert.equal(g.buttons.filter(b=>b.id.startsWith('formation-view-')).length,1);assert.equal(texts.includes('武器配置'),false)
  assert(texts.includes('部分配发 90/108'))
  assert.equal(g.buttons.some(b=>b.id.startsWith('formation-remove-')),false)
  g.buttons.find(b=>b.id==='formation-view-'+company.id).fn();draw();assert(texts.includes('武器配置'))
  g.buttons.find(b=>b.id==='child-view-'+platoons[0]).fn();draw()
  for(const label of ['无武器','部分配发 6/12','满配','部分配发 18/36'])assert(texts.includes(label),label)
  g.buttons.find(b=>b.id==='child-view-1').fn();draw()
  assert(texts.includes('无武器'))
  assert(texts.includes('1连')&&texts.includes('1排')&&texts.includes('1班'))
  assert(g.buttons.some(b=>b.id==='formation-detail-edit'));assert.equal(g.buttons.some(b=>b.id==='formation-detail-remove'),false)
  g.buttons.find(b=>b.id==='formation-detail-edit').fn();draw();g.buttons.find(b=>b.id==='formation-cancel').fn();draw();assert.equal(g.formationDetailId,1)
  g.buttons.find(b=>b.id==='formation-path-0').fn();draw();assert.equal(g.modal,'formation')
  g.buttons.find(b=>b.id==='formation-category-squad').fn();draw();assert(texts.includes('暂无此类独立部队'))
  assert.equal(JSON.stringify(g.save),before)
})


test('三班30人合排、三排90人合连，刷新和解除保留全部下属且不伪装成战损',()=>{
  const s=freshSave();for(let i=0;i<9;i++)assert(setFormation(s,'squad',10).ok)
  const ids=[];for(let i=0;i<3;i++)ids.push(mergeFormations(s,[i*3+1,i*3+2,i*3+3]).unit.id)
  const company=mergeFormations(s,ids).unit;assert.equal(company.troops,90);assert.equal(company.battleDamaged,undefined)
  assert.equal(formation(s).assignedTroops,90);assert.equal(company.weapons.rifle,90)
  const restored=normalizeSave(JSON.parse(JSON.stringify(s)));assert.deepEqual(restored,s)
  assert(unmergeFormation(restored,company.id).ok);assert(unmergeFormation(restored,ids[0]).ok)
  assert.equal(formation(restored).assignedTroops,90);assert.deepEqual(normalizeSave(JSON.parse(JSON.stringify(restored))),restored)
  const direct=freshSave();assert.equal(setFormation(direct,'platoon',30).ok,false);assert.equal(setFormation(direct,'company',90).ok,false)
})

test('总兵力1至9人允许新建班，招募后刷新和补员仍保留；零人、仅未编不足10人不放宽',()=>{
  for(let troops=1;troops<=9;troops++){
    const s=freshSave();s.troops=troops;assert(setFormation(s,'squad',troops).ok);assert.equal(s.formations[0].lowStrength,true)
    assert.deepEqual(normalizeSave(JSON.parse(JSON.stringify(s))),s)
    s.troops=20;const restored=normalizeSave(JSON.parse(JSON.stringify(s)));assert.deepEqual(restored,s)
    assert(setFormation(restored,'squad',10,1).ok);assert.equal(restored.formations[0].troops,10)
    assert.deepEqual(normalizeSave(JSON.parse(JSON.stringify(restored))),restored)
  }
  const zero=freshSave();zero.troops=0;assert.equal(setFormation(zero,'squad',0).ok,false);assert.equal(setFormation(zero,'squad',1).ok,false)
  const normal=freshSave();normal.troops=126;assert(setFormation(normal,'company',120).ok);assert.equal(setFormation(normal,'squad',6).ok,false)
  const ten=freshSave();ten.troops=10;assert.equal(setFormation(ten,'squad',6).ok,false)
  const armed=freshSave();armed.troops=6;armed.weaponCounts.rifle=3;assert(setFormation(armed,'squad',6).ok);assert.equal(armed.formations[0].weapons.rifle,3)
  assert.equal(normalizeSave({...freshSave(),formations:[{id:1,type:'platoon',troops:6,lowStrength:true}]}).formations.length,0)
})

test('低兵力班可分配部分人员，旧规则恢复后不能继续新建小班，既有小班不会丢失',()=>{
  const s=freshSave();s.troops=6;assert(setFormation(s,'squad',2).ok);assert(setFormation(s,'squad',4).ok)
  assert.equal(formation(s).unassignedTroops,0);s.troops=10;assert.equal(setFormation(s,'squad',1).ok,false)
  assert.deepEqual(normalizeSave(JSON.parse(JSON.stringify(s))),s)
})

test('低兵力创建界面默认现有兵力，输入允许1人，类别切换不恢复7人，合编提示无下限',()=>{
  const g=Object.create(Game.prototype),labels=[]
  g.ctx=new Proxy({fillText:value=>labels.push(String(value))},{get:(o,key)=>o[key]??(()=>{}),set:(o,key,value)=>(o[key]=value,true)})
  g.save=freshSave();g.save.troops=3;g.notify=()=>{};g.persist=()=>{}
  const draw=()=>{g.buttons=[];g.drawModal();for(const b of g.buttons)assert(b.x>=270&&b.y>=130&&b.x+b.w<=1170&&b.y+b.h<=680,b.id)}
  g.editFormation();assert.equal(g.formationDraft.troops,3);assert.equal(g.formationDraft.weapons.rifle,3);draw()
  g.buttons.find(b=>b.id==='formation-type-platoon').fn();draw();g.buttons.find(b=>b.id==='formation-type-squad').fn();assert.equal(g.formationDraft.troops,3)
  const previous=globalThis.wx;let modal;globalThis.wx={showModal:value=>{modal=value}}
  try{g.inputFormationTroops();assert.equal(modal.minValue,1);assert.equal(modal.maxAvailable,3)}finally{if(previous===undefined)delete globalThis.wx;else globalThis.wx=previous}
  draw();g.buttons.find(b=>b.id==='formation-auto').fn();draw();g.buttons.find(b=>b.id==='formation-save').fn()
  assert.equal(g.save.formations[0].troops,3);assert.equal(g.save.formations[0].lowStrength,true)
  g.open('formation');draw();g.buttons.find(b=>b.id==='formation-merge').fn();draw()
  assert(labels.some(label=>label.includes('合编无人数下限')))
})

test('跨设备存档支持存档码与 JSON 导出导入，拒绝损坏或无关数据',()=>{
  const s=freshSave()
  s.name='手机指挥官'
  s.coins=4321;s.troops=360;s.weaponCounts.rifle=300;s.bullets=888
  assert(setFormation(s,'company',120).ok)
  const code=exportSaveCode(s)
  assert(code.startsWith(SAVE_EXPORT_PREFIX))
  // 模拟微信或备忘录粘贴带换行和空格
  const wrapped=code.slice(0,24)+'\n  '+code.slice(24,60)+'\r\n'+code.slice(60)
  const fromCode=importSaveData(wrapped)
  assert.equal(fromCode.ok,true)
  assert.deepEqual(fromCode.save,normalizeSave(s))

  const jsonText=exportSaveJson(s)
  const fromJson=importSaveData(jsonText)
  assert.equal(fromJson.ok,true)
  assert.deepEqual(fromJson.save,normalizeSave(s))

  const fromRaw=importSaveData(JSON.stringify(s))
  assert.equal(fromRaw.ok,true)
  assert.equal(fromRaw.save.name,'手机指挥官')

  for(const bad of ['', '   ', 'ZLQX1:', 'ZLQX1:!!!bad!!!', '{not json', '{}', '{"foo":1}', '[1,2,3]', JSON.stringify({app:'other-game',save:s})]){
    const res=importSaveData(bad)
    assert.equal(res.ok,false,String(bad))
    assert(res.message)
  }
})

test('网页存档版与小程序版设置分离：左侧分类标签互不重叠，网页版有存档同步而小程序版隐藏',()=>{
  const assertCleanLayout=g=>{
    for(const b of g.buttons)assert(b.x>=270&&b.y>=130&&b.x+b.w<=1170&&b.y+b.h<=680,b.id)
    for(let i=0;i<g.buttons.length;i++){
      for(let j=i+1;j<g.buttons.length;j++){
        const a=g.buttons[i],b=g.buttons[j]
        const overlap=a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y
        assert.equal(overlap,false,`${a.id} overlaps ${b.id}`)
      }
    }
  }
  const makeGame=saveTransfer=>{
    const g=Object.create(Game.prototype)
    g.saveTransfer=saveTransfer
    g.ctx=new Proxy({},{get:(o,key)=>o[key]??(()=>{}),set:(o,key,value)=>(o[key]=value,true)})
    g.save=freshSave();g.buttons=[];g.notify=()=>{};g.persist=()=>{}
    g.cancelTouch=()=>{};g.openWorldMap=()=>{g.scene='world-map';g.modal=null}
    g.open('settings')
    return g
  }
  const webGame=makeGame(true)
  webGame.buttons=[];webGame.drawModal();assertCleanLayout(webGame)
  assert.deepEqual(webGame.buttons.filter(b=>b.id.startsWith('settings-tab-')).map(b=>b.id),['settings-tab-av','settings-tab-game','settings-tab-save'])
  assert(webGame.buttons.some(b=>b.id==='toggle-effects'))
  webGame.buttons.find(b=>b.id==='settings-tab-game').fn()
  webGame.buttons=[];webGame.drawModal();assertCleanLayout(webGame)
  assert(webGame.buttons.some(b=>b.id==='settings-pause'))
  assert(webGame.buttons.some(b=>b.id==='settings-restart'))
  webGame.buttons.find(b=>b.id==='settings-tab-save').fn()
  webGame.buttons=[];webGame.drawModal();assertCleanLayout(webGame)
  assert(webGame.buttons.some(b=>b.id==='settings-export'))
  assert(webGame.buttons.some(b=>b.id==='settings-import'))

  const miniGame=makeGame(false)
  miniGame.buttons=[];miniGame.drawModal();assertCleanLayout(miniGame)
  assert.deepEqual(miniGame.buttons.filter(b=>b.id.startsWith('settings-tab-')).map(b=>b.id),['settings-tab-av','settings-tab-game'])
  assert.equal(miniGame.buttons.some(b=>b.id==='settings-export'),false)
  assert.equal(miniGame.buttons.some(b=>b.id==='settings-import'),false)

  // 验证导入存档可正确落盘并更新运行时状态
  const imported=freshSave();imported.name='跨端同步号';imported.coins=9876;imported.settings.music=false
  const code=exportSaveCode(imported)
  const prevWx=globalThis.wx;const stored=new Map()
  globalThis.wx={setStorageSync:(k,v)=>stored.set(k,v)}
  try{
    webGame.paused=true
    const res=webGame.applyImportedSave(code)
    assert.equal(res.ok,true)
    assert.equal(webGame.save.name,'跨端同步号')
    assert.equal(webGame.save.coins,9876)
    assert.equal(webGame.paused,false)
    assert.equal(stored.get(SAVE_KEY).name,'跨端同步号')
    // 坏存档不会覆盖当前存档
    const badRes=webGame.applyImportedSave('not-a-save')
    assert.equal(badRes.ok,false)
    assert.equal(webGame.save.name,'跨端同步号')
  }finally{
    if(prevWx===undefined)delete globalThis.wx;else globalThis.wx=prevWx
  }
})

test('存档口令保护：标准 SHA-256、加解密往返、错误/空口令与篡改均被拦截',()=>{
  // 验证 SHA-256 标准向量 sha256("abc")
  const hex=Array.from(sha256('abc')).map(b=>b.toString(16).padStart(2,'0')).join('')
  assert.equal(hex,'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')

  assert.equal(validateSavePassphrase('').ok,false)
  assert.equal(validateSavePassphrase('   ').ok,false)
  assert.equal(validateSavePassphrase('123').ok,false)
  assert.equal(validateSavePassphrase('a'.repeat(33)).ok,false)
  assert.equal(validateSavePassphrase(' 前线口令2026 ').value,'前线口令2026')

  const s=freshSave()
  s.name='密保指挥官';s.coins=7777;s.troops=420;s.weaponCounts.rifle=300
  assert(setFormation(s,'company',120).ok)

  const code=exportSaveCode(s,'前线口令2026')
  const json=exportSaveJson(s,'前线口令2026')
  assert(code.startsWith(SAVE_ENCRYPTED_PREFIX))
  // 密文 JSON 中不能出现明文指挥官名或金币数
  assert.equal(json.includes('密保指挥官'),false)
  assert.equal(json.includes('7777'),false)

  // 无口令被要求输入口令
  const missing=importSaveData(code,'')
  assert.equal(missing.ok,false)
  assert.equal(missing.needPassphrase,true)

  // 错误口令被拒绝
  assert.equal(importSaveData(code,'错误口令9999').ok,false)
  assert.equal(importSaveData(json,'错误口令9999').ok,false)

  // 正确口令可完整恢复（含换行空格）
  const wrapped=code.slice(0,30)+'\n '+code.slice(30)
  const fromCode=importSaveData(wrapped,'前线口令2026')
  assert.equal(fromCode.ok,true);assert.equal(fromCode.encrypted,true)
  assert.deepEqual(fromCode.save,normalizeSave(s))

  const fromJson=importSaveData(json,'前线口令2026')
  assert.equal(fromJson.ok,true);assert.equal(fromJson.encrypted,true)
  assert.deepEqual(fromJson.save,normalizeSave(s))

  // 篡改密文任意字节必须失败
  const parsed=JSON.parse(json)
  parsed.cipher=(parsed.cipher[0]==='A'?'B':'A')+parsed.cipher.slice(1)
  assert.equal(importSaveData(JSON.stringify(parsed),'前线口令2026').ok,false)

  // Game.generateProtectedExport 必须校验口令，且 applyImportedSave 需凭口令导入
  const g=Object.create(Game.prototype)
  g.saveTransfer=true;g.save=s;g.notify=()=>{};g.openWorldMap=()=>{g.scene='world-map';g.modal=null}
  assert.equal(g.generateProtectedExport('12').ok,false)
  const bundle=g.generateProtectedExport('myPass88')
  assert.equal(bundle.ok,true)
  assert(bundle.code.startsWith(SAVE_ENCRYPTED_PREFIX))
  const prevWx=globalThis.wx;const stored=new Map()
  globalThis.wx={setStorageSync:(k,v)=>stored.set(k,v)}
  try{
    assert.equal(g.applyImportedSave(bundle.code,'wrongPass').ok,false)
    assert.equal(stored.size,0)
    const okRes=g.applyImportedSave(bundle.code,'myPass88')
    assert.equal(okRes.ok,true)
    assert.equal(stored.get(SAVE_KEY).name,'密保指挥官')
  }finally{
    if(prevWx===undefined)delete globalThis.wx;else globalThis.wx=prevWx
  }
})

test('网页版主界面支持加密 JSON 密码导入、继续本机存档与新的开始，停留主界面期间不推进时间',()=>{
  const s=freshSave();s.name='老玩家号';s.coins=2468;s.baseVillageId=1
  const other=freshSave();other.name='JSON导入号';other.coins=5555;other.baseVillageId=2
  const encryptedJson=exportSaveJson(other,'pass2026')
  const prevWx=globalThis.wx,prevRaf=globalThis.requestAnimationFrame,stored=new Map()
  let startOpts=null
  globalThis.requestAnimationFrame=()=>{}
  globalThis.wx={
    setStorageSync:(k,v)=>stored.set(k,v),
    openStartScreen:opts=>{startOpts=opts},
  }
  try{
    const g=Object.create(Game.prototype)
    g.saveTransfer=true;g.startScreenEnabled=true;g.startScreenOpen=false;g.paused=false
    g.save=s;g.scene='world-map';g.choosingBase=false;g.logisticsActive=true
    g.ctx=new Proxy({},{get:(o,key)=>o[key]??(()=>{}),set:(o,key,value)=>(o[key]=value,true)})
    g.notify=()=>{};g.cancelTouch=()=>{};g.render=()=>{};g.persist=()=>{}
    g.mapCamera={x:0,y:0,zoom:1,view:{x:0,y:0,w:1440,h:810}}

    // 无论切到哪个设置分类，右下角独立「退出游戏」按钮常驻且与任何控件不重叠
    g.open('settings')
    for(const tab of ['av','game','save']){
      g.settingsTab=tab;g.buttons=[];g.drawModal()
      const exitBtn=g.buttons.find(b=>b.id==='settings-exit')
      assert(exitBtn,`missing settings-exit on ${tab}`)
      assert(exitBtn.x>=900&&exitBtn.y>=604,'exit button should sit in bottom-right footer')
      for(const b of g.buttons)assert(b.x>=270&&b.y>=130&&b.x+b.w<=1170&&b.y+b.h<=680,b.id)
      for(let i=0;i<g.buttons.length;i++){
        for(let j=i+1;j<g.buttons.length;j++){
          const a=g.buttons[i],b=g.buttons[j]
          assert.equal(a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y,false,`${a.id} overlaps ${b.id}`)
        }
      }
    }
    // 点击退出游戏按钮保存进度并返回主界面
    g.buttons.find(b=>b.id==='settings-exit').fn()
    assert.equal(g.startScreenOpen,true)
    assert.equal(startOpts.existingSave.name,'老玩家号')
    assert.equal(startOpts.existingSave.coins,2468)

    // 停留在主界面期间不推进时间
    const mealBefore=g.save.worldSeconds
    g.last=1000
    g.tick(9000)
    assert.equal(g.save.worldSeconds,mealBefore)

    // 密码错误不会关闭主界面也不覆盖存档
    const bad=startOpts.onImport(encryptedJson,'wrongpass')
    assert.equal(bad.ok,false)
    assert.equal(g.startScreenOpen,true)
    assert.equal(g.save.name,'老玩家号')

    // 正确密码导入 JSON 后关闭主界面并切换到新存档
    const ok=startOpts.onImport(encryptedJson,'pass2026')
    assert.equal(ok.ok,true)
    assert.equal(g.startScreenOpen,false)
    assert.equal(g.save.name,'JSON导入号')
    assert.equal(g.save.coins,5555)
    assert.equal(stored.get(SAVE_KEY).name,'JSON导入号')

    // 再次回主界面点「新的开始」可重置并进入选址
    g.openStartScreen()
    startOpts.onNewGame()
    assert.equal(g.startScreenOpen,false)
    assert.equal(g.choosingBase,true)
    assert.equal(g.save.baseVillageId,null)
  }finally{
    if(prevRaf===undefined)delete globalThis.requestAnimationFrame;else globalThis.requestAnimationFrame=prevRaf
    if(prevWx===undefined)delete globalThis.wx;else globalThis.wx=prevWx
  }
})

test('多场景背景音乐按大地图、战场、胜利与失利自动切换，暂停和单曲播完不乱重播',()=>{
  const prevWx=globalThis.wx
  const created=[]
  globalThis.wx={
    createInnerAudioContext(){
      const ctx={src:'',loop:false,volume:1,plays:0,pauses:0,seeks:0,endedCb:null,
        play(){this.plays++},pause(){this.pauses++},seek(){this.seeks++},
        onEnded(fn){this.endedCb=fn},onError(){}}
      created.push(ctx);return ctx
    }
  }
  try{
    initMusic(freshSave())
    updateMusic('world-map',true)
    assert.equal(currentMusicTrack(),'world-map')
    const mapAudio=created.find(a=>a.src===MUSIC_TRACKS['world-map'].src)
    assert(mapAudio&&mapAudio.loop===true&&mapAudio.plays===1)

    // 进入战斗：暂停大地图，从头播放战斗曲
    updateMusic('battle',true)
    assert.equal(currentMusicTrack(),'battle')
    const battleAudio=created.find(a=>a.src===MUSIC_TRACKS.battle.src)
    assert(battleAudio&&battleAudio.loop===true&&battleAudio.plays===1&&battleAudio.seeks===1)
    assert.equal(mapAudio.pauses,1)

    // 暂停与恢复只作用于当前战斗曲
    setMusicPaused(true);assert.equal(battleAudio.pauses,1)
    setMusicPaused(false);assert.equal(battleAudio.plays,2)

    // 胜利结算：停战斗曲，播不循环的凯旋军号；播完后 pumpMusic 不重复触发
    updateMusic('victory',true)
    assert.equal(currentMusicTrack(),'victory')
    const winAudio=created.find(a=>a.src===MUSIC_TRACKS.victory.src)
    assert(winAudio&&winAudio.loop===false&&winAudio.plays===1)
    assert.equal(battleAudio.pauses,2)
    winAudio.endedCb();pumpMusic();assert.equal(winAudio.plays,1)

    // 失利结算播放失利曲，关闭音乐开关立即静音
    updateMusic('defeat',true)
    assert.equal(currentMusicTrack(),'defeat')
    const loseAudio=created.find(a=>a.src===MUSIC_TRACKS.defeat.src)
    assert(loseAudio&&loseAudio.loop===false&&loseAudio.plays===1)
    setMusicEnabled(false);assert.equal(loseAudio.pauses,1)
  }finally{
    initMusic({settings:{music:false}})
    if(prevWx===undefined)delete globalThis.wx;else globalThis.wx=prevWx
  }
})
