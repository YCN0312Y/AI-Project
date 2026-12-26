import {normalizeSave} from '../js/state.js'

// 部分战损、库存及行军用例依赖固定的旧版编制人数，按旧存档载入这些部队。
export function loadLegacyUnit(s,type,troops,id=null,weapons){
  if(id!==null)throw Error('只可用于读取既有部队')
  const next=1+Math.max(0,...s.formations.map(u=>u.id))
  const number=1+Math.max(0,...s.formations.filter(u=>u.type===type).map(u=>u.number))
  const restored=normalizeSave({...s,formations:[...s.formations,{id:next,number,type,troops,weapons}]})
  const unit=restored.formations.find(u=>u.id===next)
  if(!unit)throw Error('旧编制未能恢复 '+type+' '+troops)
  s.formations.push(unit)
  return {ok:true,unit}
}
