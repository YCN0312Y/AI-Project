import {C,box,text,line,circle,poly,icon,weaponArt} from './art.js'
import {title,siteArt} from './atlas.js'
import {supplyArt} from './supply-art.js'
import {WEAPONS} from './weapons.js'
import {GOODS} from './state.js'
import {CAPTURE_FOOD_IDS,totalFoodLoot} from './spoils.js'
import {raidSite,raidOrigins,raidReportStatus} from './raids.js'

const count=n=>n.toLocaleString()
const foodNames=new Map(GOODS.map(item=>[item.id,item.name]))

function defenseSubtitle(report){
  const origins=raidOrigins(report),target=raidSite(report.interceptedTargetId)
  const sources=origins.slice(0,4).map(item=>item.origin.name).join('、')+(origins.length>4?'等 '+origins.length+' 处':'')
  const route=[]
  if(sources)route.push((origins.length>1?'联军出发地  ':'敌军出发地  ')+sources)
  if(target)route.push('沿路拦截，原目标 '+target.name)
  return ['自动应敌',...route].join('   /   ')
}

function reportHeader(c,heading,subtitle,status,won,right){
  title(c,heading,312,177,32)
  text(c,subtitle,312,215,15,C.muted,500,'left',730)
  const tint=won?C.gold:C.red
  const x=right-status.length*20-36
  // 战果徽章只在战报中出现，实时警报继续使用原有的指挥面板。
  if(won)for(const side of [-1,1]){
    poly(c,[[x+side*3,192],[x+side*14,187],[x+side*19,207],[x+side*11,203],[x+side*5,209]],'#a34e30')
    line(c,x+side*10,191,x+side*14,202,tint,1.5)
  }
  circle(c,x,176,23,'#10231e')
  circle(c,x,176,21,tint)
  circle(c,x,176,19,won?'#354937':'#522d25')
  icon(c,won?'shield':'flag',x,176,26,tint)
  text(c,status,right,179,20,tint,700,'right')
}

function forcePanel(c,x,enemy,total,losses,note,label=enemy?'来袭敌军':'我方出战'){
  const color=enemy?'#93caff':'#ffa48a'
  const known=Number.isFinite(total),ratio=total?Math.min(1,losses/total):0
  box(c,x,257,398,103,enemy?'#192d34':'#312c26',6,enemy?'#3c5966':'#684d3e')
  icon(c,enemy?'target':'army',x+26,279,20,color)
  text(c,label+(known?'  '+count(total)+' 人':''),x+45,279,16,color,700,'left',195)
  if(!note&&total){
    const percent=ratio===1?'100':(Math.floor(ratio*1000)/10).toString()
    note=(enemy?'歼敌率 ':'伤亡率 ')+percent+'%'
  }
  if(note)text(c,note,x+380,279,14,C.muted,500,'right',137)
  text(c,enemy?'歼敌':'伤亡',x+17,316,17,C.ink,600)
  text(c,count(losses)+' 人',x+68,315,25,C.ink,700,'left',167)
  if(known){
    text(c,(enemy?'剩余 ':'幸存 ')+count(Math.max(0,total-losses))+' 人',x+380,317,16,C.muted,500,'right',143)
    box(c,x+17,340,364,6,'#0b1d1b',3)
    if(ratio)box(c,x+17,340,364*ratio,6,color,Math.min(3,182*ratio))
  }
}

function weaponTable(c,report){
  text(c,'武器弹药',312,387,18,C.ink,700)
  text(c,'缴获',577,387,15,C.gold,600,'right')
  text(c,'我方回收',704,387,15,C.olive,600,'right')
  line(c,312,405,709,405,C.line)
  const weapons=WEAPONS.filter(w=>report.capturedWeapons?.[w.id]||report.recoveredWeapons?.[w.id])
  if(report.capturedBullets)weapons.push({id:'bullets',name:'子弹'})
  if(!weapons.length)text(c,'本次无武器弹药入库',510,492,16,C.muted,500,'center')
  const height=weapons.length?Math.min(43,186/weapons.length):0
  weapons.forEach(({id,name},i)=>{
    const y=407+(i+.5)*height,ammo=id==='bullets'
    const captured=ammo?report.capturedBullets:report.capturedWeapons?.[id]
    const returned=report.recoveredWeapons?.[id]
    if(i)line(c,312,y-height/2,709,y-height/2,'#2a4139')
    if(ammo)supplyArt(c,id,350,y,30)
    else weaponArt(c,id,350,y,id==='pistol'||id==='mortar' ? .32 : .38)
    text(c,name,397,y,16,C.ink,600)
    text(c,captured?count(captured)+(ammo?' 发':''):'—',577,y,16,captured?C.gold:C.line,600,'right',118)
    text(c,returned?count(returned):'—',704,y,16,returned?C.olive:C.line,600,'right',115)
  })
}

function foodTable(c,report){
  const gifts=CAPTURE_FOOD_IDS.filter(id=>report.villagerGift?.[id])
  const foods=CAPTURE_FOOD_IDS.filter(id=>report.capturedFoods?.[id])
  const total=totalFoodLoot(report.capturedFoods)
  text(c,'缴获军粮',751,387,18,C.ink,700)
  text(c,'共 '+count(total)+' 份',1125,387,16,C.gold,600,'right')
  line(c,751,405,1125,405,C.line)
  const rows=Math.max(1,Math.ceil(foods.length/2)),height=Math.min(46,(gifts.length?121:186)/rows)
  if(!total)text(c,'本次无军粮缴获',938,gifts.length?463:492,16,C.muted,500,'center')
  foods.forEach((id,i)=>{
    const x=751+i%2*197,y=407+(Math.floor(i/2)+.5)*height
    supplyArt(c,id,x+17,y,Math.min(37,height-2))
    text(c,foodNames.get(id),x+43,y,16,C.ink,600)
    text(c,'+'+count(report.capturedFoods[id]),x+172,y,16,C.gold,600,'right',90)
  })
  if(!gifts.length)return
  line(c,751,530,1125,530,C.line)
  text(c,'乡亲慰问送粮',751,549,15,C.olive,600)
  text(c,'共 '+count(totalFoodLoot(report.villagerGift))+' 份',1125,549,15,C.olive,600,'right')
  gifts.forEach((id,i)=>{
    const x=751+i*95
    supplyArt(c,id,x+12,578,26)
    text(c,foodNames.get(id)+' +'+count(report.villagerGift[id]),x+29,578,13,C.ink,500,'left',64)
  })
}

function reportBody(c,report,won,terrain,headline,detail){
  if(won){
    weaponTable(c,report)
    line(c,729,376,729,589,C.line)
    foodTable(c,report)
  }else{
    c.save();c.translate(718,433);c.scale(1.55,1.55);siteArt(c,terrain,C.red,false,false);c.restore()
    text(c,headline,718,505,21,C.ink,700,'center')
    text(c,detail,718,542,16,C.muted,500,'center')
  }
  line(c,312,603,1125,603,C.line)
  supplyArt(c,'coins',334,636,42)
  text(c,'金币',365,637,17,C.muted,600)
  if(report.captureCoins){
    text(c,'+'+count(report.coins),414,627,22,C.gold,700,'left',245)
    text(c,'含缴获 '+count(report.captureCoins)+' 金币',414,650,14,C.muted,500,'left',245)
  }else text(c,'+'+count(report.coins),414,636,24,C.gold,700)
}

export function drawRaidReport(c,report){
  const site=raidSite(report.siteId),won=report.outcome==='won'
  reportHeader(c,site.name+' · 防守战报',defenseSubtitle(report),raidReportStatus(report),won,1047)
  const undefended=report.outcome==='undefended'
  const deployed=report.deployedTroops??(undefended?0:undefined)
  forcePanel(c,312,false,deployed,report.lostTroops,report.unarmedTroops?'无武器 '+count(report.unarmedTroops)+' 人':'')
  forcePanel(c,727,true,report.force,report.kills)
  const headline=undefended?'本次没有可出战的驻地人员。':'未能守住'+site.name
  const occupation=report.occupied?'敌军已占领'+site.name+'，留驻 '+count(report.enemyTroops)+' 人。':'本次未缴获物资。'
  reportBody(c,report,won,site.type,headline,occupation+(report.baseLost?' 请重新选择根据地中心。':''))
}

export function drawAttackReport(c,battle,result){
  const {regionName,maxHp,enemyTroops,won,terrain}=battle
  const occupied=result.region?.occupied,retreat=result.retreat?.target
  const status=won?(occupied?'已占领据点':'进攻胜利'):retreat?'已撤退':'进攻失败'
  const seconds=Math.floor(battle.time)
  const duration=(seconds>=60?Math.floor(seconds/60)+' 分 ':'')+seconds%60+' 秒'
  const subtitle=['主动进攻','第 '+result.wave+' 波','用时 '+duration]
  if(occupied&&won)subtitle.push('幸存部队已留驻')
  reportHeader(c,regionName+' · 进攻战报',subtitle.join('   /   '),status,won,1125)
  // 双方战斗总人数包含中途抵达的援军，结算后不再读取会继续变化的驻军。
  forcePanel(c,312,false,maxHp,result.lostTroops)
  forcePanel(c,727,true,enemyTroops,result.kills,null,'敌方守军')
  const headline=retreat?'已从'+regionName+'撤退':'未能攻占'+regionName
  const detail=retreat?'幸存部队撤往'+retreat.name+'。':result.lostTroops>=maxHp?'我方出战部队全军覆没。':'本次未缴获物资。'
  reportBody(c,result,won,terrain,headline,detail)
}
