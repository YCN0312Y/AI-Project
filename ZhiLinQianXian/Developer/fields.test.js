import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { freshSave, normalizeSave, setFormation } from '../Source/js/state.js'
import { isEnemyFormationListValid } from '../Source/js/formation-types.js'
import { CampaignBattle } from '../Source/js/campaign.js'
import { regionEnemyTroops } from '../Source/js/regions.js'
import { MAP_REGIONS } from '../Source/js/world-map.js'
import { editorFields, applyEdits, restoreTuning, readTuning, SANDBOX_TERRAINS, createSandboxBattle, triggerDeveloperRaid } from './fields.js'
import { stationTroops } from '../Source/js/villages.js'
import { raidOrigins } from '../Source/js/raids.js'

function setup(game={save:freshSave()}) {
  const groups=editorFields(game)
  const edit=(tab,name,label,n)=>[groups.find(g=>g.tab===tab&&g.name===name).fields.find(f=>f.label===label),n]
  const apply=(changes,save=()=>{})=>applyEdits(game,groups,new Map(changes),save)
  return {s:game.save,edit,apply}
}

test('修改不能挤占已编人员与枪械，错误或写盘失败时整批撤销',()=>{
  const save=freshSave()
  assert(setFormation(save,'squad',10).ok)
  const {s,edit,apply}=setup({save})
  const more=edit('stock','弹药','子弹',900)
  assert(apply([more,edit('stock','指挥部','总兵力',9)]))
  assert(apply([more,edit('stock','枪械','步枪',9)]))
  assert.equal(s.bullets,0)
  assert(apply([more,edit('weapon','手枪','攻击范围',510)],()=>{throw Error()}))
  assert.equal(s.bullets,0)
  assert.deepEqual(readTuning(),{})
})

test('武器调整对当前战斗立即有效，商城补货规则在读档前恢复',t=>{
  t.after(()=>restoreTuning())
  const save=freshSave(),battle=new CampaignBattle(1,[{id:1,troops:1,groups:[{weapon:'rifle',troops:1}]}],null,save)
  const {s,edit,apply}=setup({save,battle,scene:'battle'})
  const stock=edit('shop','步枪','在售数量',150)
  assert(apply([stock]))
  assert.equal(apply([stock,edit('shop','步枪','补货上限',160),edit('weapon','步枪','攻击范围',750),edit('stock','弹药','子弹',50)]),null)
  assert.equal(battle.attackRange(battle.units[0]),750)
  assert.equal(s.weaponCounts.rifle,120)
  const overrides=readTuning()
  restoreTuning()
  assert.equal(battle.attackRange(battle.units[0]),470)
  restoreTuning(overrides)
  assert.equal(normalizeSave(s).shopStock.rifle,150)
  assert.equal(battle.attackRange(battle.units[0]),750)
})

test('外围村人口及驻敌可单独修改、刷新和清空，我方和交战中据点受保护',()=>{
  const site=MAP_REGIONS.find(v=>v.name==='鱼塘村')
  const {s,edit,apply}=setup()
  s.mapRegions[site.id].enemies=[]
  assert.equal(apply([edit('sites',site.name,'人口',130),edit('sites',site.name,'敌军',67)]),null)
  const save=normalizeSave(s)
  assert.equal(regionEnemyTroops(save,site.id),67)
  assert(isEnemyFormationListValid(save.mapRegions[site.id].enemies))
  assert.equal(save.villagePopulation[site.villageId],130)
  const battle=setup({save,scene:'battle',battle:{regionId:site.id}})
  assert(battle.apply([battle.edit('sites',site.name,'敌军',0)]))
  const next=setup({save})
  assert.equal(next.apply([next.edit('sites',site.name,'敌军',0)]),null)
  assert.equal(regionEnemyTroops(save,site.id),0)
  save.baseVillageId=site.villageId
  const home=setup({save})
  assert(home.apply([home.edit('sites',site.name,'敌军',5)]))
})

test('手榴弹参数支持校验、保存、实时应用和恢复默认值',t=>{
  t.after(()=>restoreTuning())
  const save=freshSave();save.grenades=20
  const battle=new CampaignBattle(1,[{id:1,troops:10,groups:[{weapon:null,troops:10}]}],[],save)
  assert(battle.toggleFire('grenades'))
  const {edit,apply}=setup({save,battle,scene:'battle'})
  const change=(label,n)=>edit('weapon','手榴弹',label,n)
  assert(apply([change('最低伤害',9)]))
  assert.equal(apply([change('投掷距离',200),change('投掷间隔',.5),change('爆炸半径',80),
    change('最低伤害',9),change('最高伤害',9),change('每枚所需人数',5),change('购买价格',90)]),null)
  const saved=readTuning()
  restoreTuning();assert.equal(battle.attackRange(battle.units[0]),120)
  restoreTuning(saved)
  battle.enemies=[490,565].map(x=>({x,y:405,hp:100,maxHp:100,cool:100,weapon:'rifle'}))
  battle.update(.05);battle.update(.5)
  assert.deepEqual(battle.enemies.map(e=>e.hp),[64,64])
  assert.equal(save.grenades,16)
})

test('网页、微信源码、手机版单文件不含调数工具或开发存档键',()=>{
  const root=new URL('../',import.meta.url)
  const files=['Builds/WebSave/指临前线-手机版.html','Source/index.html','Source/game.js']
  for (const dir of ['Source/js/','Source/preview/']) {
    for (const name of readdirSync(new URL(dir,root))) if (/\.(js|html)$/.test(name)) files.push(dir+name)
  }
  for (const file of files) {
    assert.doesNotMatch(readFileSync(new URL(file,root),'utf8'),/frontline\.developer|开发者模式|开发者面板|Developer\/|editor\.js|editorFields|127\.0\.0\.1:8137/,file)
  }
})

test('开发者战场演练可按自定义兵力、武器和地形生成独立沙盒战斗',()=>{
  for (const t of SANDBOX_TERRAINS) {
    const b=createSandboxBattle({terrain:t.id,friendlyTroops:1200,friendlyUnits:3,friendlyWeapon:'mortar',enemyTroops:3000,enemyUnits:2,enemyWeapon:'rifle',seed:'test-1'})
    assert.equal(b.sandbox,true)
    assert.equal(b.units.length,3)
    assert.equal(b.units.reduce((n,u)=>n+u.maxHp,0),1200)
    assert.equal(b.enemyTroops,3000)
    assert.equal(b.terrain,t.id==='default'?null:t.id)
    assert.equal(Boolean(b.siege),t.id==='city')
    assert(b.ammoStock.bullets>0&&b.ammoStock.mortarAmmo>0&&b.ammoStock.grenades>0)
  }
})

test('开发者模式可一键触发敌军进攻或定向攻打指定我方据点',()=>{
  const save=freshSave()
  save.troops=150;save.weaponCounts.rifle=150
  assert(setFormation(save,'company',150).ok)
  assert(stationTroops(save,1,[1]).ok)
  const game={save,scene:'world-map',choosingBase:false}
  const res=triggerDeveloperRaid(game,1,()=>.5)
  assert.equal(res.ok,true)
  assert.equal(res.alert.siteId,1)
  assert.equal(res.alert.force,150)
  assert(raidOrigins(res.alert).length>=2)
  assert.match(res.message,/联军合兵/)
  // 同一据点已有敌袭时给出清晰提示
  const dup=triggerDeveloperRaid(game,1,()=>.5)
  assert.equal(dup.ok,false)
  assert.match(dup.message,/已有敌军行动/)
})
