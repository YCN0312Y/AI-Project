import {ALL_VILLAGES,MAP_CITIES} from './world-map.js'
export const VILLAGE_SIZES={small:{name:'小村庄',cap:200,growth:5,min:1,max:3},medium:{name:'中村庄',cap:500,growth:10,min:3,max:5},large:{name:'大村庄',cap:700,growth:20,min:5,max:10}}
export const POPULATION_SITES=[...ALL_VILLAGES,...MAP_CITIES]
export const CITY_SIZES={
  small:{name:'小城池',cap:2000,growth:50,min:1,max:20},
  medium:{name:'中城池',cap:5000,growth:70,min:1,max:40},
  large:{name:'县',cap:10000,growth:100,min:1,max:60}
}
const rules=new Map(POPULATION_SITES.map(site=>[site.id,site.type==='city'?CITY_SIZES[site.size]:VILLAGE_SIZES[site.size]]))
export const populationRule=id=>rules.get(id)??null
export const freshPopulation=()=>({villagePopulation:Object.fromEntries(POPULATION_SITES.map(site=>[site.id,populationRule(site.id).cap]))})
export const villagePopulation=(s,id)=>s.villagePopulation?.[id]??populationRule(id)?.cap??0
export function normalizePopulation(s,raw){
  Object.assign(s,freshPopulation())
  for(const {id} of POPULATION_SITES)if(Number.isFinite(raw?.villagePopulation?.[id]))s.villagePopulation[id]=Math.max(0,Math.min(populationRule(id).cap,Math.floor(raw.villagePopulation[id])))
}
function rollInt(min,max,random){
  const value=random(),roll=Number.isFinite(value)?Math.max(0,Math.min(.999999999,value)):0
  return min+Math.floor(roll*(max-min+1))
}
export function growDailyPopulation(s,random=Math.random){
  let grown=0
  for(const {id} of POPULATION_SITES){
    const rule=populationRule(id),before=villagePopulation(s,id)
    if(before>=rule.cap)continue
    const added=Math.min(rule.cap-before,rollInt(0,rule.growth,random))
    s.villagePopulation[id]=before+added
    grown+=added
  }
  return grown
}
export function takeVillageRecruits(s,id,room,random=Math.random,supported=false){
  const rule=populationRule(id),available=villagePopulation(s,id)
  if(!rule||available<=0||room<=0)return 0
  // 有储备时择优一次，仍只结算一批，不突破本地规模的上限。
  const draw=()=>rollInt(rule.min,rule.max,random)
  const count=Math.min(available,Math.floor(room),supported?Math.max(draw(),draw()):draw())
  s.villagePopulation[id]=available-count;return count
}
