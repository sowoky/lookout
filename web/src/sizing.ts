import {motorChoice, outdoorSix, packChoice, round} from './choices.ts'
import {mass} from './defaults.ts'
import {distributionDrop, dutyCap, makeDrive, packs, slowRpm} from './drive.ts'
import {motorCatalog, sizingMotors} from './drive-data.ts'
import {slowFly} from './slow-data.ts'
import {floorV,fullV} from './discharge.ts'
import {gravity} from './rotor.ts'
import type {Design} from './types.ts'

export const sizeMotors=[motorCatalog['1503'],...Object.values(sizingMotors)]
type Blade=typeof slowFly[number]
export type Settings={
  motor:string; pack:string; amps:number; legAmps:number; payload:number
  voltage:number; fullLoad:boolean; rampMs:number; armScale:number; extra:number
}
export function sizeDefaults(d:Design=outdoorSix):Settings{
  return {motor:sizeMotors.find(m=>m.id===d.motor)?.id??'1503',
    pack:d.battery==='p45d'?'p45d':'p30b',amps:Math.min(d.amps,15),legAmps:Math.min(d.legAmps,6),
    payload:outdoorSix.payloadG,voltage:floorV,fullLoad:true,rampMs:0,armScale:100,extra:0}
}

// outdoor/airframe/p45d/study.py mechanics(). Preserve the O6 center and
// clearances. Scale the four r003 arm sections for equal bending stiffness
// outside the 30 mm shoulder. Phase harness mass scales with overall length.
function structure(x:number,y:number){
  const r=Math.hypot(x,y)/2,base=Math.hypot(63,55)
  return {arms:4*2.675*((r-30)/(base-30))**2,leads:4*.75*r/base}
}
const ref=structure(outdoorSix.spanX,outdoorSix.spanY)

export function sizeDesign(p:Blade,c:Settings):Design{
  const m=sizeMotors.find(v=>v.id===c.motor)!
  const pack=packs.find(v=>v.id===c.pack)!
  const delta=p.diameter-outdoorSix.diameter
  const spanX=round(outdoorSix.spanX+delta),spanY=round(outdoorSix.spanY+delta)
  const {arms,leads}=structure(spanX,spanY)
  return {...outdoorSix,...motorChoice(m),...packChoice(pack),spanX,spanY,
    diameter:p.diameter,pitch:p.pitch,propG:p.propG,blades:p.blades,
    frameG:round(outdoorSix.frameG+(arms-ref.arms)*c.armScale/100,4),
    hardwareG:round(outdoorSix.hardwareG+leads-ref.leads,2),payloadG:c.payload,
    packY:0,boardY:0,payloadY:0,propZ:Math.max(18,m.height+5),
    amps:Math.min(c.amps,15),legAmps:c.legAmps,voltage:c.voltage}
}

// Compare all sizes at the same load, with the battery at a *loaded* voltage.
// With four balanced motors the first constraint is monotone in lift.
export function sizingRow(p:Blade,c:Settings){
  const d=sizeDesign(p,c), grams=mass(d), drive=makeDrive(d)
  if(!drive.load)throw Error('Size studies require an electrical motor model')
  const load=drive.load
  const maxRpm=slowRpm(p.inches)
  const auxW=c.fullLoad ? 3.3*floorV : d.auxW
  // The electronics stress allowance applies during recovery. Hover always
  // uses the normal electronics load. Bus current includes distribution loss.
  function demand(gf:number,extraTorque=0,voltage=c.voltage,electronics=auxW,extra=c.extra){
    const point=load(gf,extraTorque)
    const bus=voltage-distributionDrop
    const escA=point.watts*(1+extra/100)/bus, packA=4*escA+electronics/voltage, duty=point.effectiveVolts/bus
    const limits=[
      {name:'Pack current',used:packA/c.amps},
      {name:'ESC input',used:escA/c.legAmps},
      {name:'Motor voltage',used:duty/dutyCap},
      {name:'Prop RPM',used:point.rpm/maxRpm},
    ]
    const first=limits.reduce((a,b)=>a.used>=b.used?a:b)
    return {...point,packA,escA,duty,first,ok:first.used<=1,
      over:limits.filter(l=>l.used>1).map(l=>l.name)}
  }
  const hover=demand(grams/4,0,c.voltage,d.auxW,0)
  function lift(massG:number){
    const gf=massG/2
    // End of a linear RPM ramp from hover to twice weight. Peak demand at
    // the end includes aerodynamic torque and the prop's I * delta-omega / dt.
    const impulse=p.inertia*(load(gf).rpm-load(gf/2).rpm)*Math.PI/30*1000
    const extraTorque=c.rampMs?impulse*1000/c.rampMs:0
    return {...demand(gf,extraTorque),extraTorque,impulse}
  }
  const recovery=lift(grams)
  let low=0,high=p.points.at(-1)![1]*1000/gravity
  for(let i=0;i<32;i++){
    const mid=(low+high)/2
    if(lift(mid).ok)low=mid
    else high=mid
  }
  const limit=lift(high).first.name
  const steady=demand(grams/2)
  // Solve the maximum additional endpoint torque under all four limits.
  // This gives the shortest linear ramp in this model, not an ESC timing spec.
  let start=0,end=1
  if(steady.ok){
    while(demand(grams/2,end).ok)end*=2
    for(let i=0;i<32;i++){
      const mid=(start+end)/2
      if(demand(grams/2,mid).ok)start=mid
      else end=mid
    }
  }
  const minMs=start>0?1000*recovery.impulse/start:Infinity
  const sweep=Array.from({length:Math.round((fullV-floorV)*10)+1},(_,i)=>{
    const voltage=(floorV*10+i)/10
    const {packA,ok}=demand(grams/2,recovery.extraTorque,voltage)
    return {voltage,packA,ok}
  })
  return {p,d,grams,hover,recovery,limit,maxRpm,auxA:auxW/c.voltage,ceiling:low,margin:low-grams,
    minMs,steady,referenceWatts:load(150).watts,sweep,minimumV:sweep.find(r=>r.ok)?.voltage}
}

export const sizeSweep=(c:Settings)=>slowFly.map(p=>sizingRow(p,c))
export type SizeRow=ReturnType<typeof sizingRow>
