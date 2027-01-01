// Millimetres, grams, seconds, volts, watts, gram-force and degrees.
// X right, Y aft, Z up. The origin is the center of the motor pattern.
export type XY = [number, number]
export type Design = {
  motor: string; kv: number; motorG: number; motorD: number; motorH: number
  diameter: number; pitch: number; blades: number; propG: number // pitch in inches
  scalePropMass: boolean
  spin: 'in'|'out'; mount: 'top'|'bottom'
  layout: 'x'|'plus'; spanX: number; spanY: number // outer motor centers, along each axis
  propZ: number; bladeHalf: number // absolute Z, swept half thickness
  movement: number // combined motion beyond the modeled blade envelope, for clearance checks only
  guard: number // 0 off, otherwise radial clearance to a 1 mm thick ring
  battery: string; capacity: number; batteryG: number; delivered: number // mAh, g, % of nominal Wh
  packW: number; packL: number; packH: number; packY: number; packZ: number; packRotate: boolean
  board: string; boardG: number; boardW: number; boardL: number; boardY: number; boardZ: number
  boardH: number; boardRotate: boolean // total installed height, centered on boardZ
  frameG: number; hardwareG: number; payloadG: number; payloadY: number
  auxW: number; reserve: number; allowance: number // reserve and extra drive power in %
  amps: number; legAmps: number; voltage: number // pack budget, individual ESC input budget, detail voltage
  startV: number // assumed loaded voltage at the start of the discharge estimate
  tilt: number; dragArea: number // controller tilt limit, optional body CdA cm² (0 = geometry)
}
export type Board = {
  id: string; name: string; width: number; length: number; mass: number
  rotorLayout: Pick<Design, 'diameter'|'spanX'|'spanY'|'boardY'>
  thickness: number; stackHeight: number; outline: XY[]; holes: XY[]
  // Installed body bounds, then oriented body size and local pad geometry. Angles are degrees CCW.
  packages: [left:number, front:number, right:number, rear:number, height:number,
    face:'B.Cu'|'F.Cu', ref:string, width:number, depth:number, angle:number, padSet:number][]
  padSets: [x:number, y:number, width:number, depth:number, angle:number][][]
}
export type Gap = {
  name: string; gap: number // mm, negative when intersecting
  planar?: number; vertical?: number
  rotor: number // index of the implicated disk, -1 for non-disk checks
  edge?: XY // nearest point on the installed PCB or pack outline
  other?: number // index of the second motor axis, possibly the same for a guard
}
export type Fit = {
  centers: XY[] // ordered clockwise from right-front (X) or front (+)
  outline: XY[] // board polygon rotated and translated
  packOutline: XY[]
  gaps: Gap[] // include disk/disk, disk/battery, disk/PCB, battery/PCB, optional guards
  shadow: number // maximum fraction of any one swept disk projected over PCB, 0-1
  packShadow: number // same projection for the battery
  width: number; length: number; height: number; zmin:number; zmax:number; turning: number
  cg: XY; cgZ:number; loads: number[] // balance point and per-rotor hover gf, may be negative if infeasible
  rollI: number; pitchI: number // g mm², estimated around CG
}
export type Motor = {
  id: string; name: string; kv: number; mass: number; diameter: number; height: number
  source: string; notes: string; prop: number; blades: number; pitch: number; propG: number
}
export type Pack = {
  id: string; name: string; capacity: number; mass: number; width: number; length: number; height: number
  delivered: number; source: string; notes: string
}
export type Drive = {
  kind: 'curve'|'model'|'proxy'; basis: string; source: string
  watts: (gf:number)=> number // electrical per drive, NaN for unsupported demands
  minimumPackV: (gf:number,extra:number)=>number // static drive and ESC budget, extra input power as a fraction
  minimum: number // smallest nonzero thrust with a supported power estimate
  // One motor before either current budget. A model boundary can precede 90% duty.
  staticDemand?: { watts:number; rpm:number; bus:number; boundary:'duty'|'bench'|'tip' }
  peak: number // gf per motor after voltage, duty and per ESC limit. Root applies overall pack budget.
  peakReason: string
  rpm: (gf:number)=> number | null
  torque: (gf:number)=> number | null // shaft torque in mN·m
  // Equivalent winding current and I²R for model-only drives. Extra shaft
  // torque in mN·m accelerates the prop at the requested instantaneous RPM.
  load?: (gf:number,extraTorque?:number)=> {
    rpm:number; torque:number; effectiveVolts:number; watts:number; motorAmps:number; copperW:number
  }
  moving: (gf:number,axial:number,across:number)=> {
    watts:number; drag:number; rpm:number; torque:number; limit:string
  } | null
  warnings: string[]
}
