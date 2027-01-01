import { apcPitch, da4002Pitch, da4052Pitch, da4022Blades, da4052Blades } from './prop-data.ts'
import type { Design } from './types.ts'

export type PropGeometry = Pick<Design,'diameter'|'pitch'|'blades'>
export type PropCoefficients = {ct:number; cp:number}
export type PropAnchor = PropGeometry & PropCoefficients
// Omit either selection for the geometric mean of both test series.
export type PropStudy = {pitch?:'da4002'|'da4052'; blades?:'da4022'|'da4052'}
type Curve = readonly (readonly [number, number, number])[]
const ideal = Math.sqrt(2 / Math.PI)
const low = da4002Pitch[0][0]
const high = da4002Pitch.at(-1)![0]
const end = apcPitch.at(-1)![0]

export const pitchRatio = (p:PropGeometry) => p.pitch * 25.4 / p.diameter
export const bladeAngle = (pitch:number, diameter:number, fraction=.75) =>
  Math.atan2(pitch * 25.4, Math.PI * diameter * fraction) * 180 / Math.PI
export const angleToPitch = (degrees:number, diameter:number) =>
  .75 * Math.PI * diameter * Math.tan(degrees * Math.PI / 180) / 25.4
export const lastPitch = (diameter:number) => Math.min(6, end * diameter / 25.4)
export function pitchRegion(p:PropGeometry) {
  const x = pitchRatio(p)
  return x > end + 1e-9 ? 'outside' : x > high ? 'apc' : x < low ? 'low' : 'uiuc'
}

// Interpolate log CT and log CP together. Torque per thrust (CP/CT) and power
// at equal thrust (CP/CT^1.5) then stay between the two source ratios.
function sample(curve:Curve, x:number):PropCoefficients {
  let i=1
  while (i < curve.length-1 && x > curve[i][0]) i++
  const [a,t0,p0]=curve[i-1], [b,t1,p1]=curve[i]
  const f=(x-a)/(b-a)
  return {ct:t0*(t1/t0)**f, cp:p0*(p1/p0)**f}
}

function mean(a:PropCoefficients,b:PropCoefficients) {
  return {ct:Math.sqrt(a.ct*b.ct), cp:Math.sqrt(a.cp*b.cp)}
}

// Use relative changes, never the five-inch test prop's absolute load on a
// different motor. Keep the join to APC continuous at the last UIUC point.
function pitchShape(x:number, family:PropStudy['pitch']):PropCoefficients {
  const r=Math.max(low,Math.min(x,high))
  const a=sample(da4002Pitch,r), b=sample(da4052Pitch,r)
  const v=family==='da4002' ? a : family==='da4052' ? b : mean(a,b)
  if (x>high) {
    const from=sample(apcPitch,high), to=sample(apcPitch,x)
    return {ct:v.ct*to.ct/from.ct, cp:v.cp*to.cp/from.cp}
  }
  if (x<low) {
    // Low-pitch sensitivity only. Fade lift to zero, keeping the lowest
    // measured non-ideal power coefficient as the profile loss floor.
    const ct=v.ct*x/low
    return {ct,cp:v.cp + ideal*(ct**1.5-v.ct**1.5)}
  }
  return v
}

// Same pitch, same printed blade, two through four blades.
function bladeSeries(curve?:Curve){
  const shapes=Array.from({length:3},(_,i)=>curve ? sample(curve,i+2) :
    mean(sample(da4022Blades,i+2),sample(da4052Blades,i+2)))
  // Five blades are outside the measurements. Continue the last elasticity
  // of thrust vs blade count and scale profile losses by blade area.
  const [,three,four]=shapes
  const ct=four.ct*(5/4)**(Math.log(four.ct/three.ct)/Math.log(4/3))
  shapes.push({ct,cp:ideal*ct**1.5+(four.cp-ideal*four.ct**1.5)*5/4})
  return shapes
}
const bladeTests={mean:bladeSeries(),da4022:bladeSeries(da4022Blades),da4052:bladeSeries(da4052Blades)}

export function scaleProp(anchor:PropAnchor, prop:PropGeometry, study:PropStudy={}):PropCoefficients {
  const base=pitchShape(pitchRatio(anchor),study.pitch), target=pitchShape(pitchRatio(prop),study.pitch)
  const bladeShapes=bladeTests[study.blades??'mean']
  const from=bladeShapes[anchor.blades-2], to=bladeShapes[prop.blades-2]
  const ct=anchor.ct*(target.ct/base.ct)*(to.ct/from.ct)
  const cp=anchor.cp*(target.cp/base.cp)*(to.cp/from.cp)
  return {ct,cp:Math.max(cp,ideal*ct**1.5)}
}
