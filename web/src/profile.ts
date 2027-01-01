import { floorV, fullV } from './discharge.ts'
import {slowMatch} from './drive.ts'
import { solve, type Solution } from './model.ts'
import type { Design } from './types.ts'

// Keep the voltage sweep outside solve(). Sliders, plots and payload searches
// need individual operating points without recursively sweeping the pack.
export function powerProfile(d:Design,s:Solution){
  if(s.conflict || !s.balanced || !s.drive.staticDemand)return
  const rows=Array.from({length:Math.round((fullV-floorV)*10)+1},(_,i)=>{
    const voltage=(fullV*10-i)/10
    const p=voltage===d.voltage?s:solve({...d,voltage},true)
    const {maxCurrent,maxEscCurrent,twr}=p.values
    // Keep demand even when the pack cannot provide it. Preserve the actual
    // corner loads at 2x lift instead of multiplying hover watts by two.
    const recoveryW=p.f.loads.reduce((sum,g)=>sum+p.drive.watts(2*g),d.auxW)
    return {voltage,hover:p.hoverW/voltage,planned:p.averageW/voltage,
      recovery:recoveryW/voltage,twr,maxCurrent,maxEscCurrent,
      canHover:p.possible,canRecover:twr>=2,
      canSustain:p.possible && p.averageW<=voltage*d.amps &&
        voltage>=p.drive.minimumPackV(p.heavy,d.allowance/100)}
  })
  const known=rows.filter(r=>Number.isFinite(r.maxCurrent))
  const complete=known.length===rows.length
  const overPack=known.some(r=>r.maxCurrent>d.amps)
  const overEsc=known.some(r=>r.maxEscCurrent>d.legAmps)
  const peak=complete ? known.reduce((a,b)=>b.maxCurrent>a.maxCurrent?b:a) : undefined
  // Scale APC inertia linearly for a mass edit. Other blades use a uniform rod.
  const slow=slowMatch(d)
  const rpm=s.drive.rpm(s.heavy)
  const inertia=slow?slow.inertia*d.propG/slow.propG:d.propG/1000*(d.diameter/2000)**2/3
  const impulse=rpm && rows.some(r=>r.canHover) ? inertia*rpm*Math.PI/30*1000 : NaN
  return {rows,peak,overPack,overEsc,impulse,slow}
}
export type PowerProfile=NonNullable<ReturnType<typeof powerProfile>>
