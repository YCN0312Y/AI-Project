// 城门首次受损后固定耐久上限，换防和修满后仍按同一座城的上限计算。
export const GATE_NAMES={west:'西门',north:'北门',south:'南门',east:'东门'}
export const REPAIR_HP=10
export const gateMaxHp=troops=>Math.max(500,Math.min(12000,Math.round(troops*.8)))

export function normalizeGateDamage(raw){
  if(!Number.isInteger(raw?.maxHp)||raw.maxHp<500||raw.maxHp>12000)return null
  const result={maxHp:raw.maxHp}
  for(const side of Object.keys(GATE_NAMES)){
    const hp=raw[side]
    if(Number.isInteger(hp)&&hp>=0&&hp<raw.maxHp)result[side]=hp
  }
  return result
}

export function recordGateDamage(record,siege){
  if(!record||!siege?.gates?.length)return
  const damage={maxHp:siege.gates[0].maxHp}
  for(const gate of siege.gates){
    // 从内侧打开的门只是临时通行，不算被击毁。
    const hp=gate.hpBeforeOpening??gate.hp
    damage[gate.side]=hp<=0?0:Math.max(1,Math.floor(hp))
  }
  const saved=normalizeGateDamage(damage)
  if(saved&&(record.gateDamage||Object.keys(saved).length>1))record.gateDamage=saved
}

export function gateRepairs(record,troops=0){
  const damage=record?.gateDamage,maxHp=damage?.maxHp??gateMaxHp(troops)
  return Object.entries(GATE_NAMES).map(([side,name])=>{
    const hp=damage?.[side]??maxHp
    return {side,name,hp,maxHp,cost:Math.ceil((maxHp-hp)/REPAIR_HP)}
  })
}
