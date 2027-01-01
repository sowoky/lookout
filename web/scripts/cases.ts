// Node entry points for an engineering session. Use the app's input changes,
// validation, geometry, power limits and discharge model, including on import.
import {readFileSync} from 'node:fs'
import {applyEdit,boardChoice,decode,examples,fields,motorChoice,packChoice,propChange,
  type Field,type Saved} from '../src/choices.ts'
import {remainingGap} from '../src/clearance.ts'
import {initial} from '../src/defaults.ts'
import {floorV} from '../src/discharge.ts'
import {motors,packs} from '../src/drive.ts'
import {boards} from '../src/fit.ts'
import {solve} from '../src/model.ts'
import {powerProfile} from '../src/profile.ts'
import type {Design} from '../src/types.ts'
import {props} from './catalog.ts'

function select<T extends {id:string}>(rows:readonly T[],id:string){
  const part=rows.find(row=>row.id===id)
  if(!part)throw Error('Unknown Quad Lab ID '+id+'. Available: '+rows.map(r=>r.id).join(', '))
  return part
}

function propChoice(id:string) {
  if(!Object.hasOwn(props,id))throw Error('Unknown prop '+id+'. Available: '+Object.keys(props).join(', '))
  const {diameter,pitch,blades,propG}=props[id]
  return {diameter,pitch,blades,propG}
}

// Open design questions, not qualified assemblies. Each pair shares the same
// frame, electronics and motor assumptions. Only the indoor mass includes guards.
function candidate(indoor:boolean,span:number,prop:string):Design {
  const frameG=span===112?23:20
  return applyEdit(initial,{
    ...motorChoice(select(motors,'1503')),...propChoice(prop),
    ...packChoice(select(packs,indoor?'gnb650':'ol1300')),packZ:6,
    spanX:span,spanY:span,propZ:23,frameG:frameG+(indoor?5:0),
    hardwareG:12,payloadG:12,payloadY:0,auxW:5.03,allowance:indoor?10:20,voltage:floorV,
  })
}

export const cases=new Map<string,Design>([
  ['indoor',candidate(true,112,'hq3525')],['outdoor',candidate(false,112,'hq433')],
  ['compact-in',candidate(true,100,'gf3018')],['compact-out',candidate(false,100,'hq3522')],
  ...examples.map(({name,d}):[string,Design]=>[name,d]),
])

// Keep the prop fixed on a motor change, exactly as the UI does. Apply
// catalog substitutions before explicit field edits regardless of input order.
export function design(spec:string):Saved {
  const [key,...changes]=spec.split(',')
  const base=cases.get(key)
  if(!base&&!key.endsWith('.json'))throw Error('Unknown case '+key+'. Use list or a Quad Lab JSON file.')
  const saved=base?{name:key,d:base}:decode(JSON.parse(readFileSync(key,'utf8')))
  const patch:Partial<Design>={}
  const edits=new Map<string,string>()
  for(const edit of changes){
    const [field,value,extra]=edit.split('=')
    if(!value?.trim()||extra!==undefined||edits.has(field))throw Error('Invalid or duplicate edit '+edit)
    edits.set(field,value)
  }
  for(const [field,value] of edits){
    if(field==='motor')Object.assign(patch,motorChoice(select(motors,value)))
    else if(field==='battery')Object.assign(patch,packChoice(select(packs,value)))
    else if(field==='board'&&value!=='custom')Object.assign(patch,boardChoice(select(boards,value)))
    else if(field==='prop')Object.assign(patch,propChoice(value))
    else if(field==='board'||field==='layout'||field==='mount'||field==='spin')Object.assign(patch,{[field]:value})
    else if(typeof initial[field as keyof Design]==='boolean'){
      if(value!=='true'&&value!=='false')throw Error('Expected true or false for '+field)
      Object.assign(patch,{[field]:value==='true'})
    }else if(!Object.hasOwn(fields,field))throw Error('Unknown input '+field)
  }
  if((patch.board??saved.d.board)!=='custom'&&(edits.has('boardW')||edits.has('boardL')))throw Error('Use board=custom for a rectangular outline.')
  if(edits.has('blades'))Object.assign(patch,propChange({...saved.d,...patch},Number(edits.get('blades'))))
  for(const [field,value] of edits)if(Object.hasOwn(fields,field))patch[field as Field]=Number(value)
  const d=applyEdit(saved.d,patch)
  return decode({name:changes.length?spec:saved.name,d})
}

export function compare(spec:string){
  const saved=design(spec),d=saved.d
  const s=solve(d),p=powerProfile(d,s)
  const remaining=remainingGap(s.values.bladeGap,d.movement)
  const low=p?.rows.at(-1)
  const flags=[s.invalid,remaining<=0?'Blade clearance exhausted':'',
    low&&!low.canHover?'No hover at '+floorV+' V':'',
    p?.overPack?'Unrestricted demand exceeds pack budget':'',
    p?.overEsc?'Unrestricted demand exceeds ESC budget':'',
    !p?.peak?'Full demand unavailable':''].filter(Boolean)
  return {
    spec,saved,flags,possibleAtDetailVoltage:s.possible,
    drive:{kind:s.drive.kind,basis:s.drive.basis,source:s.drive.source,warnings:s.drive.warnings},
    values:s.values,limiter:s.limiter,plan:s.plan,hoverGf:s.f.loads,
    totalDiskAreaCm2:s.diskAreaM2*10000,packOverlapPct:s.f.packShadow*100,pcbOverlapPct:s.values.shadow,
    remainingBladeGapMm:remaining,gaps:s.gaps,wind:s.air?.wind,profile:p,
  }
}
