import {
  aquilaCurve, aquilaHigh, ex1404Curve, geprcCurve, motorCatalog, motorEquations, motors, sizingMotors,
} from './drive-data.ts'
import {slowFly} from './slow-data.ts'
import type { Stand } from './drive-data.ts'
import type { Design, Drive, Motor } from './types.ts'
import {lastPitch, pitchRegion, scaleProp, type PropStudy, type PropAnchor, type PropCoefficients, type PropGeometry} from './prop.ts'
import {rotor, rho as airDensity, gravity} from './rotor.ts'

export { motors, packs } from './drive-data.ts'

const motorPathOhms = 0.020 + 1.7 * 0.02073
export const distributionDrop = 0.1
export const dutyCap = 0.90
const tipSpeedLimit = 0.55 * 343 // model stops before the high-subsonic tip-speed range

type Winding = { ohms: number; idleAmps: number }
type Calibration = Winding & {
  props: readonly PropAnchor[]
  stand?: Stand
  source: string
  basis: string
  unverified2S?: boolean
}

function staticPoint(
  geometry: PropGeometry, rpm: number, thrustN: number, shaftW: number,
): PropAnchor {
  const n = rpm / 60
  const diameterM = geometry.diameter / 1000
  return {
    ...geometry,
    ct: thrustN / (airDensity * n ** 2 * diameterM ** 4),
    cp: shaftW / (airDensity * n ** 3 * diameterM ** 5),
  }
}

function nativeProp(motor: Motor): PropGeometry {
  return { diameter: motor.prop, pitch: motor.pitch, blades: motor.blades }
}

// Fit the equivalent circuit to the measured high point assuming full duty there.
// The resulting resistance includes losses and isn't a winding measurement.
const aquilaEmf = aquilaHigh.rpm / motorCatalog.aquila.kv
const aquilaWinding = {
  ohms: (aquilaHigh.volts - aquilaEmf) / aquilaHigh.amps - motorPathOhms,
  idleAmps: 0.25,
}
const budgetWinding = { ohms: 0.40, idleAmps: 0.35 }
const compactApc = 'https://www.apcprop.com/files/PER3_4x33E.dat'
const apcModel = 'https://www.apcprop.com/technical-information/performance-data/'
export const slowRpm = (inches:number) => 65000/inches
export const slowMatch = (d:PropGeometry) => slowFly.find(p =>
  d.diameter===p.diameter && d.pitch===p.pitch && d.blades===p.blades)
const slowAnchors=slowFly.map(p=>{
  const [rpm,thrust,shaft]=p.points[p.inches===6?6:5]
  return staticPoint({diameter:p.diameter,pitch:p.pitch,blades:2},rpm,thrust,shaft)
})

const calibrations: Record<string, Calibration> = {
  ...Object.fromEntries(Object.values(sizingMotors).map(m=>[m.id,{
    ohms:m.ohms,idleAmps:m.idleAmps,props:slowAnchors,source:m.source,
    basis:m.name+' electrical model with APC Slow Flyer references',
  }])),
  aquila: {
    ...aquilaWinding, stand: aquilaCurve,
    props: [staticPoint(nativeProp(motorCatalog.aquila), aquilaHigh.rpm, aquilaHigh.gf * gravity / 1000,
      (aquilaHigh.amps - aquilaWinding.idleAmps) * aquilaEmf)],
    source: aquilaCurve.source, basis: 'Aquila20 and 2218-3 bench calibration',
  },
  geprc: {
    ohms: 0.22, idleAmps: 0.35, stand: geprcCurve,
    // Gemfan Hurricane 3018, same independent Table 2 as the 4024 below.
    props: [staticPoint(nativeProp(motorCatalog.geprc), 28927, 1.15, 0.0076 * 2 * Math.PI * 28927 / 60)],
    source: geprcCurve.source, basis: 'GR1105 and 3018-2 fit calibration',
  },
  ex1404: {
    ohms: 0.28, idleAmps: 0.35, stand: ex1404Curve,
    // Gemfan 4024 shaft test, Cox and Dantsker, p. 7.
    // https://aerosyslab.com/papers/conferences/cox-dantsker-2026-performance-testing-of-small-multi-rotor-uav-propellers.pdf#page=7
    props: [staticPoint(nativeProp(motorCatalog.ex1404), 18591, 1.56, 0.0131 * 2 * Math.PI * 18591 / 60)],
    source: ex1404Curve.source, basis: 'EX1404 and 4024-2 input-power calibration',
  },
  '1503': {
    ...budgetWinding,
    props: [
      // APC-based fit of the project's 4×3.6 four-blade at 45 gf, 7140.7776 rpm and 1.6192 A equivalent.
      staticPoint(nativeProp(motorCatalog['1503']), 7140.7776, 45 * gravity / 1000, (1.6192 - 0.35) * 7140.7776 / 2750),
      // APC performance rows used in outdoor/airframe/p45d/static.csv and electronics/aio/r0.1/lib/apc55.csv.
      staticPoint({ diameter: 127, pitch: 4.1, blades: 2 }, 7000, 0.644, 4.553),
      staticPoint({ diameter: 139.7, pitch: 2.5, blades: 2 }, 7000, 0.626, 4.604),
      ...slowAnchors,
    ],
    source: apcModel, basis: '1503 winding proxy with the project 4″ blade fit and APC 5–10″ prop data',
    unverified2S: true,
  },
  '1306': {
    ...budgetWinding,
    // APC 4×3.3E 9k fit from outdoor/model/propulsion_trade.py.
    props: [{ ...nativeProp(motorCatalog['1306']), ct: 0.1889, cp: 0.1125 }],
    source: compactApc, basis: '1306 winding proxy with APC 4×3.3E prop data',
  },
}

function propCoefficients(anchors: readonly PropAnchor[], prop: PropGeometry, study:PropStudy): PropCoefficients {
  const rightIndex = anchors.findIndex(anchor => prop.diameter <= anchor.diameter)
  if (rightIndex <= 0) {
    return scaleProp(rightIndex === 0 ? anchors[0] : anchors[anchors.length - 1], prop, study)
  }
  const left = anchors[rightIndex - 1]
  const right = anchors[rightIndex]
  const fraction = (prop.diameter - left.diameter) / (right.diameter - left.diameter)
  const a = scaleProp(left, prop, study)
  const b = scaleProp(right, prop, study)
  return { ct: a.ct + fraction * (b.ct - a.ct), cp: a.cp + fraction * (b.cp - a.cp) }
}

// Match outdoor/airframe/p45d/study.py. Interpolate rpm² and P/rpm³ against
// thrust. Below the first point, hold CT and CP fixed down to zero speed.
function slowCurve(p:typeof slowFly[number]){
  const rows:readonly (readonly [number,number,number])[]=p.points
  function at(gf:number){
    const t=gf*gravity/1000
    const i=rows.findIndex(row=>row[1]>=t)
    if(i<0)return {rpm:NaN,torque:NaN}
    const [n1,t1,w1]=rows[i], [n0,t0,w0]=i?rows[i-1]:[0,0,0]
    const u=(t-t0)/(t1-t0)
    const n2=n0**2*(1-u)+n1**2*u
    const k1=w1/n1**3,k0=n0?w0/n0**3:k1
    return {rpm:Math.sqrt(n2),torque:n2*((1-u)*k0+u*k1)*30000/Math.PI}
  }
  function gfAtRPM(n:number){
    const i=rows.findIndex(row=>row[0]>=n)
    if(i<0)return rows.at(-1)![1]*1000/gravity
    const [n1,t1]=rows[i],[n0,t0]=i?rows[i-1]:[0,0]
    return (t0+(t1-t0)*(n**2-n0**2)/(n1**2-n0**2))*1000/gravity
  }
  return {at,gfAtRPM}
}

function model(prop: PropGeometry, coeff: PropCoefficients, kv: number, resistance: number, idleAmps: number, slow?:typeof slowFly[number]) {
  const curve=slow&&slowCurve(slow)
  const diameterM = prop.diameter / 1000
  const thrustPerRps2 = coeff.ct * airDensity * diameterM ** 4 * 1000 / gravity
  const shaftWattsPerRps3 = coeff.cp * airDensity * diameterM ** 5
  const electrical=(rpm:number,torque:number)=>{
    const emf = rpm / kv
    const motorAmps = idleAmps + torque / 1000 * 2 * Math.PI * kv / 60
    const effectiveVolts = emf + motorAmps * resistance
    return {rpm,torque,effectiveVolts,watts:effectiveVolts*motorAmps,motorAmps,
      copperW:motorAmps**2*(resistance-motorPathOhms)}
  }
  return {
    electrical,
    gfAtRPM: curve?.gfAtRPM ?? ((rpm: number) => thrustPerRps2 * (rpm / 60) ** 2),
    at(gf: number,extraTorque=0) {
      if(curve){
        const {rpm,torque}=curve.at(gf)
        return electrical(rpm,torque+extraTorque)
      }
      const n = Math.sqrt(gf / thrustPerRps2)
      const torque = shaftWattsPerRps3 * n ** 2 * 1000 / (2 * Math.PI)
      return electrical(60*n,torque+extraTorque)
    },
  }
}

function interpolate(stand: Stand, gf: number) {
  const points = stand.points
  const upper = points.findIndex(([thrust]) => thrust >= gf)
  if (upper === 0) return points[0][1]
  if (upper === -1) return points[points.length - 1][1]
  const [a, wa] = points[upper - 1]
  const [b, wb] = points[upper]
  return wa + (gf - a) * (wb - wa) / (b - a)
}

function limitAt(upper: number, canSupply: (gf: number) => boolean) {
  if (canSupply(upper)) return upper
  let low = 0
  let high = upper
  for (let step = 0; step < 42; step += 1) {
    const middle = (low + high) / 2
    if (canSupply(middle)) low = middle
    else high = middle
  }
  return low
}

function unknown(reason: string, source = motorEquations): Drive {
  return {
    kind: 'proxy', basis: 'Drive estimate unavailable', source,
    watts: gf => gf === 0 ? 0 : NaN, minimumPackV: () => NaN, rpm: () => null, torque: () => null, moving: () => null,
    minimum: NaN, peak: NaN, peakReason: reason, warnings: [reason],
  }
}

export function makeDrive(d: Design, study:PropStudy={}): Drive {
  const motor = motors.find(entry => entry.id === d.motor)
  if (!motor) return unknown('Choose a catalog motor to estimate the drive.')
  const calibration = calibrations[motor.id]
  const { diameter, pitch, blades, kv, voltage, legAmps } = d
  const prop = { diameter, pitch, blades }
  if (![diameter, pitch, blades, kv, voltage, legAmps].every(Number.isFinite)
      || diameter < 32 || diameter > 254 || pitch < 0.5 || pitch > 6
      || !Number.isInteger(blades) || blades < 2 || blades > 5
      || kv <= 0 || voltage < 6 || voltage > 8.4 || legAmps < 0) {
    return unknown('The drive inputs are outside the 2S model range.', calibration.source)
  }
  if (pitchRegion(prop)==='outside') {
    const limit=Math.floor(lastPitch(diameter)*100)/100
    return unknown(`For a ${diameter} mm prop, pitch data ends at ${limit} in. Reduce pitch for a flight estimate. Fit checks still work.`, calibration.source)
  }
  const { props, stand, source } = calibration
  if (diameter < 0.55 * props[0].diameter || diameter > 1.65 * props[props.length - 1].diameter
      || kv < 0.5 * motor.kv || kv > 1.6 * motor.kv) {
    return unknown('This propeller diameter or KV is too far from the motor’s reference.', source)
  }

  const exact = stand !== undefined && diameter === motor.prop && blades === motor.blades
    && pitch === motor.pitch && kv === motor.kv
  const areaRatio = (diameter / motor.prop) ** 2
  const coeff = propCoefficients(props, prop, study)
  // For a KV edit on the same motor size, use constant copper fill: winding R scales with turns².
  const resistance = calibration.ohms * (motor.kv / kv) ** 2 + motorPathOhms
  const slow=motor.id==='1503'||motor.id in sizingMotors ? slowMatch(prop) : undefined
  const motorModel = model(prop, coeff, kv, resistance, calibration.idleAmps,slow)
  const inFlight = rotor(prop,coeff)
  const reference = model(
    nativeProp(motor), props[0], motor.kv, calibration.ohms + motorPathOhms, calibration.idleAmps,
  )
  const firstBenchGf = stand ? stand.points[0][0] : 0
  const lastBenchGf = stand ? stand.points[stand.points.length - 1][0] : Infinity
  const benchCeiling = lastBenchGf * areaRatio
  function inputWatts(gf: number) {
    if (gf === 0) return 0
    const raw = motorModel.at(gf)
    if (!stand) return raw.watts
    // Transfer the electrical-model correction at the same disk loading. A proxy
    // below the chart uses the lowest observed correction with modeled power.
    const referenceGf = Math.max(firstBenchGf, gf / areaRatio)
    const benchWatts = interpolate(stand, referenceGf)
    if (exact && gf >= firstBenchGf - 1e-9) return benchWatts
    const correction = benchWatts / reference.at(referenceGf).watts
    // Shape transfers cannot require less electrical power than shaft output.
    return Math.max(raw.torque*raw.rpm*Math.PI/30000, raw.watts * correction)
  }

  const bus = voltage - distributionDrop
  const tipRpm = tipSpeedLimit * 60 / (Math.PI * diameter / 1000)
  const tipCeiling = motorModel.gfAtRPM(tipRpm)
  const availableRange = Math.min(benchCeiling, tipCeiling)
  const byDuty = limitAt(availableRange, gf => motorModel.at(gf).effectiveVolts <= dutyCap * bus)
  const rpmLimit=slow ? slowRpm(slow.inches) : Infinity
  const bySpeed=slow ? Math.min(byDuty,motorModel.gfAtRPM(rpmLimit)) : byDuty
  const peak = limitAt(bySpeed, gf => inputWatts(gf) <= legAmps * bus)
  const boundary = byDuty < availableRange ? 'duty' : benchCeiling <= tipCeiling ? 'bench' : 'tip'
  const peakReason = peak < bySpeed ? 'Per-ESC input current budget at the loaded ESC bus'
    : bySpeed < byDuty ? 'APC Slow Flyer RPM limit'
    : boundary === 'duty' ? 'Estimated 90% duty limit at the loaded ESC bus'
    : boundary === 'bench' ? 'Upper thrust bound of the bench reference at equal disk loading'
    : 'Static model tip-speed bound'
  const demandSupported = (gf: number) => Number.isFinite(gf) && gf >= 0 && gf <= availableRange + 1e-9
  function moving(gf:number, axial:number, across:number) {
    // Match the RPM-dependent static curve at the requested lift before
    // adding axial and in-plane flow, including the zero-speed transition.
    const base=slow && gf>0 ? motorModel.at(gf) : undefined
    const flow=base ? rotor(prop,staticPoint(prop,base.rpm,gf*gravity/1000,
      base.torque*base.rpm*Math.PI/30000)) : inFlight
    const point = flow(gf,axial,across)
    if(!point) return null
    const raw=motorModel.electrical(point.rpm,point.torque)
    // Carry the static electrical correction at equal lift into moving air.
    // Only interpolate within the stand. An out-of-range point can still
    // supply drag for the force balance but cannot pass the limits below.
    const ref=Math.min(gf,benchCeiling)
    const correction=stand ? inputWatts(ref)/motorModel.at(ref).watts : 1
    const watts=Math.max(raw.watts*correction,point.torque*point.rpm*Math.PI/30000)
    const limit=!point.inRange ? 'Rotor model range' :
      gf>benchCeiling+1e-8 || (exact && gf<firstBenchGf-1e-8) ? 'Bench data range' :
      Math.hypot(Math.PI*diameter/1000*point.rpm/60+across,axial)>tipSpeedLimit ? 'Tip speed' :
      point.rpm>rpmLimit ? 'Prop RPM' :
      raw.effectiveVolts>dutyCap*bus ? 'Motor voltage' :
      watts>legAmps*bus ? 'ESC current' : ''
    return {...point, watts, limit}
  }
  const basis = exact && stand
    ? stand.label
    : stand
      ? `Static propeller and motor proxy using ${calibration.basis}`
      : calibration.basis
  const warnings = [
    `Peak uses a 90% duty estimate with ${bus.toFixed(2)} V at the ESC. Throttle settings, phase current, and thermal limits require drive tests.`,
  ]
  if (stand && exact) {
    warnings.unshift(`Input watts use the bench curve from ${firstBenchGf} to ${lastBenchGf} gf. Low-voltage power, speed, and peak thrust are estimates.`)
  } else {
    warnings.unshift('Custom props and windings use a motor model. The estimate depends on blade shape, winding resistance and the power needed to turn the prop.')
    if(pitchRegion(prop)==='apc') warnings.push('This pitch is beyond the university tests. The change in thrust and torque comes partly from APC simulations.')
    if(pitchRegion(prop)==='low') warnings.push('Below the lowest tested pitch, the model assumes lift drops with pitch and keeps blade drag at the lowest test point.')
    if(blades===5) warnings.push('The fifth blade is an estimate. It extends the three-to-four blade thrust trend and adds profile loss in proportion to blade area.')
  }
  if (motor.id === 'aquila') {
    warnings.push('The Aquila fit uses 41,219 rpm at 142 gf. It assumes full duty at the highest bench command. The test sheet reports throttle, so its 90% row can differ from 90% duty.')
  }
  if (motor.id === 'ex1404' || motor.id === 'geprc') {
    warnings.push('The speed estimate uses the independent Cox and Dantsker Gemfan '+(motor.id==='geprc'?'3018':'4024')+' shaft test.')
  }
  if (calibration.unverified2S) warnings.push('The budget 1503 winding, hardware and 2S rating are unverified.')
  if (motor.id in sizingMotors) warnings.push('Fixed-wing reference. Verify mounting, rotation, cooling and the winding resistance convention.')
  if (slow) warnings.push('Static lift uses APC '+slow.key+' data. The '+Math.floor(rpmLimit)+' rpm limit caps available lift. Unrestricted demand can exceed it.')

  const watts = (gf:number) => demandSupported(gf) && (!exact || gf === 0 || gf >= firstBenchGf - 1e-9) ? inputWatts(gf) : NaN
  return {
    kind: exact ? 'curve' : stand ? 'proxy' : 'model',
    basis, source, minimum: exact ? firstBenchGf : 0, peak, peakReason, warnings,
    load: stand ? undefined : motorModel.at,
    staticDemand: { watts: watts(byDuty), rpm: motorModel.at(byDuty).rpm, bus, boundary },
    watts,
    minimumPackV: (gf,extra) => motorModel.at(gf).rpm>rpmLimit ? Infinity : distributionDrop + Math.max(
      motorModel.at(gf).effectiveVolts/dutyCap, watts(gf)*(1+extra)/legAmps,
    ),
    rpm: gf => demandSupported(gf) ? motorModel.at(gf).rpm : null,
    torque: gf => demandSupported(gf) ? motorModel.at(gf).torque : null,
    moving,
  }
}
