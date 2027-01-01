import { mass, payloadLimitG } from './defaults.ts'
import { makeDrive } from './drive.ts'
import { fit } from './fit.ts'
import { airspeeds } from './airspeed.ts'
import { gravity,rho } from './rotor.ts'
import { discharge } from './discharge.ts'
import type { PropStudy } from './prop.ts'
import type { Design, Gap } from './types.ts'

const rad = Math.PI / 180
const total = (v: number[]) => v.reduce((a,b)=>a+b,0)
const clamp = (x:number) => Math.max(0, Math.min(1,x))
export const nominalWh = (d:Design) => 7.4 * d.capacity / 1000
export const usableWh = (d:Design) => nominalWh(d) * d.delivered/100 * (1-d.reserve/100)

// Keep probes lazy. Plotting one reading should not require solving the
// speed and payload limits at every point on an unrelated curve.
function once<T>(calculate:()=>T){
  let result:{value:T}|undefined
  return ()=>(result??={value:calculate()}).value
}

function payloadAtHover(d:Design,study:PropStudy):number{
  const fits=(payloadG:number):boolean=>solve({...d,payloadG},true,study).possible
  let lo=d.payloadG,hi=payloadLimitG
  if(fits(hi))return hi
  while(hi-lo>.002){
    const m=(lo+hi)/2
    if(fits(m))lo=m
    else hi=m
  }
  return lo
}

export function solve(d: Design, quick = false, study:PropStudy={}) {
  const f = fit(d, quick), drive = makeDrive(d,study), grams = mass(d)
  const weight = grams/1000 * gravity, area = Math.PI*(d.diameter/1000)**2
  const minLoad = Math.min(...f.loads)
  const heavy = Math.max(...f.loads)
  const balanced = minLoad > 0
  const wattsAt = (ratio:number) => total(f.loads.map(g=>drive.watts(g*ratio)))
  const hover = balanced ? wattsAt(1) : NaN
  const hoverW = hover+d.auxW
  const averageW = hover*(1+d.allowance/100) + d.auxW
  const energy = usableWh(d)
  const collated = new Map<string,Gap>()
  for (const gap of f.gaps) {
    const previous=collated.get(gap.name)
    if (!previous || previous.gap > gap.gap ||
      (previous.gap===gap.gap && (previous.planar??0)>(gap.planar??0))) collated.set(gap.name,gap)
  }
  const gaps = Array.from(collated.values()).sort((a,b)=>a.gap-b.gap)
  const conflict = gaps.some(g=>g.gap <= 0)
  // Scale all corner forces together, retaining the moments needed to balance the aircraft.
  const motorRatio = balanced ? drive.peak / heavy : 0
  let twr = motorRatio
  const budgetW = d.amps*d.voltage-d.auxW
  let limiter = drive.peakReason
  if (!balanced || budgetW <= 0) {
    twr = 0
    limiter = balanced ? 'Electronics use the pack budget' : 'Balance outside the motor pattern'
  } else if (motorRatio > 0) {
    const top = wattsAt(motorRatio)
    const bottom = drive.minimum / minLoad
    if (!Number.isFinite(top) || bottom > motorRatio || wattsAt(bottom) > budgetW) {
      twr = NaN
      limiter = 'Drive data limit'
    } else if (top > budgetW) {
      // At the lightest corner the first measured point sets the lower bracket.
      let lo = motorRatio >= 1 && hover <= budgetW ? 1 : bottom
      let hi = motorRatio
      for (let i=0;i<30;i++) {
        const mid=(lo+hi)/2, w=wattsAt(mid)
        if (w<=budgetW) lo=mid
        else hi=mid
      }
      twr = lo
      limiter = 'Pack current budget'
    }
  }
  const supported = balanced && twr >= 1 && Number.isFinite(hover)
  const possible = supported && !conflict
  const thrust = twr*grams
  const netUp = (twr-1)*gravity
  const maxTilt = supported ? Math.min(d.tilt*rad,Math.acos(clamp(1/twr))) : NaN
  const horiz = gravity*Math.tan(maxTilt)
  const air=once(()=>possible ? airspeeds(d,f,drive,weight) : undefined)
  const payload=once(()=>possible ? payloadAtHover(d,study) : NaN)
  const peakPower = twr > 0 ? wattsAt(twr) : NaN
  // Balanced lift respects both budgets. A simultaneous command to all four
  // motors can ask for more, even when the selected limits prevent hover.
  const peakCurrent = conflict ? NaN : (peakPower+d.auxW)/d.voltage
  const demand = !conflict && balanced && drive.staticDemand?.boundary==='duty' ? drive.staticDemand : undefined
  const induced = Math.sqrt(weight/(2*rho*area))
  const rotorGap = collated.get('Propeller / propeller')!.gap
  // Two blades both grow outwards. Against a fixed part, just one radius grows.
  const contact = gaps.flatMap(g=>{
    if(g.name==='Propeller / propeller')return [{diameter:d.diameter+g.gap,part:'another prop'}]
    if(g.planar===undefined || g.vertical===undefined || g.vertical>0)return []
    return [{diameter:Math.max(0,d.diameter+2*g.planar),part:g.name.endsWith('PCB')?'the PCB':'the battery'}]
  }).sort((a,b)=>a.diameter-b.diameter)[0]
  // The selected voltage is a snapshot. Endurance uses the entire discharge,
  // stopping earlier if a current budget or hover duty binds before reserve.
  const minDriveV=drive.minimumPackV(heavy,d.allowance/100)
  const plan=balanced&&!conflict ? discharge(d,nominalWh(d)*d.delivered/100,averageW,minDriveV) : undefined
  const invalid = conflict ? 'Overlapping parts' : !balanced ? 'Cannot balance' :
    !Number.isFinite(hover) ? 'Outside drive data' : plan ? '' :
    averageW>=d.amps*d.startV ? 'Power budget exceeded' : 'Insufficient lift'
  const flight = plan?.seconds ?? NaN
  const bladeGap = Math.min(...gaps.filter(g=>g.name.startsWith('Propeller /')).map(g=>g.gap))
  // Equal absolute thrust steps per side, normalized to 10% mean hover thrust per motor.
  // Constrain the step by every motor and total current before applying it.
  function response(axis:0|1, inertia:number) {
    if (!possible) return NaN
    const signs = f.centers.map(p=>Math.sign(p[axis]))
    let step = grams/40
    for (let i=0;i<4;i++) if (signs[i]) step=Math.min(step,drive.peak-f.loads[i],f.loads[i])
    const cost=(offset:number)=>total(f.loads.map((v,i)=>drive.watts(v+offset*signs[i])))
    const valid=(v:number)=>cost(v)<=budgetW && cost(-v)<=budgetW
    if (!valid(step)) {
      let lo=0, hi=step
      for(let i=0;i<14;i++){ const m=(lo+hi)/2; if(valid(m))lo=m;else hi=m }
      step=lo
    }
    return step*gravity*1000*total(f.centers.map(p=>Math.abs(p[axis])))/inertia
  }
  const values = {
    flight, mass:grams, get payload(){return payload()}, twr:conflict ? NaN : twr, hover:possible ? hoverW : NaN,
    efficiency:possible ? grams/hoverW : NaN, energy, fraction:d.batteryG/grams*100,
    current:possible ? hoverW/d.voltage : NaN, headroom:possible ? d.amps-hoverW/d.voltage : NaN,
    maxCurrent:demand ? (4*demand.watts+d.auxW)/d.voltage : NaN,
    maxEscCurrent:demand ? demand.watts/demand.bus : NaN,
    load:rotorGap>0 ? weight/area : NaN, heavy:balanced ? heavy : NaN,
    width:f.width, length:f.length, turning:f.turning, height:f.height, rotorGap, bladeGap,
    balance:Math.hypot(...f.cg), shadow:f.shadow*100,
    get wind(){return air()?.wind.speed??NaN},
    up:possible ? netUp : NaN, horizontal:possible ? horiz : NaN,
    get cruise(){return air()?.front.speed??NaN},
    get climb(){return air()?.climb.speed??NaN}, roll:response(0,f.rollI), pitchRate:response(1,f.pitchI),
    torque:possible ? drive.torque(grams/4) ?? NaN : NaN,
    rpm:possible ? drive.rpm(grams/4) ?? NaN : NaN
  }
  return {f, drive, gaps, contact, values, grams, hover, heavy, weight, averageW, hoverW, invalid, limiter, thrust,
    conflict, balanced, peakPower, peakCurrent, plan, get air(){return air()}, induced, diskAreaM2:area,
    maxTilt: maxTilt/rad, possible}
}
export type Solution=ReturnType<typeof solve>
export type Metric=keyof Solution['values']
