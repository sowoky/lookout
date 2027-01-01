import { initial, mass, payloadLimitG, stockBoard } from './defaults.ts'
import { motors, packs } from './drive.ts'
import { centerOffsets } from './fit.ts'
import type { Design, Motor, Pack, Board } from './types.ts'
type Numbers<T> = {[K in keyof T]: T[K] extends number ? K : never}[keyof T]
export type Field = Numbers<Design>
type Spec = [label:string, unit:string, min:number, max:number, step:number, tip:string]
export const fields:Record<Field,Spec> = {
  diameter:['Diameter','mm',32,254,.1,'The width of the circle a propeller sweeps. Each extra millimeter closes the gap between neighboring props by 1 mm. The tick marks first contact. Use Compare 6–10″ for matching mass and spacing.'],
  blades:['Blades','',2,5,1,'Extra blades move more air per turn. They can reduce hover RPM while adding weight, torque and drag in forward flight. Compare speed and time under Flight.'],
  pitch:['Pitch','in',.5,6,.05,'Travel per turn without slip, like the threads on a screw. The blade twists, so the angle shown is at 75% of the radius. More pitch can mean lower RPM but higher torque in hover. The tick marks the end of the data.'],
  propG:['Mass per prop','g',.1,20,.001,'Include the hub. A gram per prop adds four grams at the ends of the arms. Lock this field to keep the same mass when you change blade count.'],
  kv:['Motor KV','rpm/V',1000,22000,50,'Turns per minute per volt with no prop attached. Higher KV means a faster unloaded motor. A prop adds resistance. Trying a different winding switches to an estimate.'],
  motorG:['Mass per motor','g',.5,60,.1,'Include leads that came with the motor. Four motors contribute to both mass and turning inertia.'],
  motorD:['Motor diameter','mm',6,42,.1,'Outside bell size for fit checks. A motor name usually gives the smaller internal stator size.'],
  motorH:['Motor height','mm',3,38,.1,'Envelope from motor mount to bell. Shaft and retaining hardware need a separate check.'],
  capacity:['Capacity','mAh',100,6500,10,'Nominal charge for a 2S pack. Changing capacity alone holds mass and size fixed. Pick a catalog pack to change them together.'],
  batteryG:['Battery mass','g',5,350,.1,'Use the installed weight with plug and lead. A larger pack only adds time if usable energy grows faster than average power.'],
  delivered:['Energy delivered','%',40,100,.1,'Energy to cutoff as a share of 7.4 V × rated Ah, before reserve.'],
  packW:['Pack width','mm',8,110,.5,'Width before any rotation. Include the heat shrink.'],
  packL:['Pack length','mm',15,180,.5,'Body length. Leave extra space for the plug and cables.'],
  packH:['Pack height','mm',4,75,.1,'Overall pack thickness. A pack inside a propeller disk in plan may still clear it vertically.'],
  boardG:['PCB mass','g',.5,85,.01,'Complete board including components and solder. The bare laminate is only part of this mass.'],
  boardW:['PCB width','mm',10,165,.5,'Custom rectangular board width before rotation.'],
  boardL:['PCB length','mm',10,165,.5,'Custom rectangular board length before rotation.'],
  boardH:['Populated height','mm',.4,40,.1,'A conservative slab around the PCB center, including components on both faces. Check tall connectors separately.'],
  frameG:['Frame & guards','g',0,250,.1,'Budget all printed structure here even when hidden. Motor spacing and guard changes leave this input fixed until you update it.'],
  hardwareG:['Wiring & hardware','g',0,80,.1,'Budget leads, mounts, fasteners, plugs, restraint and other fixed mass at the center.'],
  payloadG:['Camera & sensors','g',0,payloadLimitG,.1,'Include moving mounts and cables. Count the power they use in Electronics load.'],
  payloadY:['Payload offset','mm',-125,125,.5,'Forward is negative. Moving this point affects motor balance and pitch inertia without changing total mass.'],
  spanX:['Left to right','mm',32,340,1,'Lateral distance between the outer motor axes. More separation increases the roll lever arm and the inertia the motors must rotate.'],
  spanY:['Front to back','mm',32,340,1,'Longitudinal distance between the outer motor axes. Wider spacing may reduce wake overlap, at a cost in turning space.'],
  propZ:['Propeller height','mm',-70,70,.1,'Rotor plane relative to the motor pattern origin. Positive is up. Move the motors and props together in the side view.'],
  bladeHalf:['Blade half-depth','mm',.5,10,.1,'Allow space above and below the propeller plane for pitch, flex and tolerances. Verify loaded deflection before flight.'],
  movement:['Extra movement','mm',0,25,.1,'How much closer the blades and nearby parts could get from frame flex, vibration or mounting error. Count only motion beyond the blade half-depth. Zero checks the fixed geometry alone.'],
  guard:['Guard gap','mm',0,12,.1,'Zero removes the rings. Otherwise each ring starts this far beyond its own blade tips and has a 1 mm wall. A wider gap pushes neighboring rings closer together. Add their mass to the frame.'],
  packY:['Pack offset','mm',-110,110,.5,'Negative moves the battery forward. Watch the most loaded motor and the clearance to the disks.'],
  packZ:['Pack height offset','mm',-85,85,.05,'Height of the battery center, positive above the origin. Use the side view to inspect the overlap.'],
  boardY:['PCB offset','mm',-110,110,.5,'Forward is negative. A small shift can change how much of one disk has board beneath it.'],
  boardZ:['PCB height offset','mm',-85,85,.1,'Height of the populated board center above the origin. Negative values move the board below it.'],
  auxW:['Electronics load','W',0,28,.1,'Average battery-side watts for the controller, radio, camera, sensors and payload, including converter losses.'],
  reserve:['Energy reserve','%',0,60,1,'Percentage of delivered energy held back for landing or another approach.'],
  allowance:['Extra drive power','%',0,75,1,'Extra motor power for maneuvering and installation losses, relative to hover.'],
  amps:['Pack limit','A',1,70,.5,'Use the weakest continuous limit of cells, connector, leads and PCB feed. This is a planning budget. It does not enforce a hardware limit.'],
  legAmps:['Per ESC limit','A',.5,30,.1,'Each electronic speed controller (ESC) feeds one motor. Enter its battery-side current limit. Motor phase current and heat need separate checks.'],
  startV:['Start voltage','V',6.5,8.4,.1,'Loaded voltage at takeoff. 8.4 V is the upper bound for a full 2S pack. Use a measured value to include initial sag.'],
  voltage:['Detail voltage','V',6,8.4,.1,'Inspect lift, speed and individual readings at this voltage. The flight estimate and full 2S sweep run separately.'],
  tilt:['Controller tilt limit','°',5,60,1,'The steepest lean the flight controller allows. Available motor power can limit the quad to a smaller angle.'],
  dragArea:['Body drag area','cm²',0,300,.1,'Zero uses the installed geometry. Enter a measured CdA for the body alone to override all horizontal directions. Rotor drag is calculated separately.']
}

export const round=(n:number, digits=2)=>Number(n.toFixed(digits))
export function limited(key:Field, n:number) {
  const [,,low,high]=fields[key]
  return round(Math.min(high,Math.max(low,n)),key==='blades'?0:3)
}
export const motorChoice=(m:Motor)=>({motor:m.id,kv:m.kv,motorG:m.mass,motorD:m.diameter,motorH:m.height})
export const packChoice=(p:Pack)=>({battery:p.id,batteryG:p.mass,capacity:p.capacity,delivered:p.delivered,packW:p.width,packL:p.length,packH:p.height})
export const boardChoice=(b:Board)=>({board:b.id,boardG:b.mass,boardW:b.width,boardL:b.length,boardH:b.stackHeight})
export const referenceProp=(m:Motor)=>({diameter:m.prop,pitch:m.pitch,blades:m.blades,propG:m.propG})

// The Gemfan 45 mm pair weighs 0.33 g with two blades and 0.43 g with
// three. Use its hub-to-single-blade ratio (0.13 / 0.10) to distribute
// the current prop mass. Keep manual weights and imported designs intact.
export function scalesMass(d:Design) {
  const [,,low,high]=fields.propG
  const perBlade=d.propG/(d.blades+1.3)
  // Avoid clipping to a field boundary and losing the original mass when
  // someone switches back. Use a fixed-mass comparison over the whole range.
  return d.scalePropMass && perBlade*3.3>=low-1e-9 && perBlade*6.3<=high+1e-9
}
export function propChange(d:Design,blades:number) {
  // Don't feed the rounded display value back into the next blade change.
  if(d.blades===blades)return {blades,propG:d.propG}
  // Keep a fixed comparison locked even when the new count by itself
  // would put the same mass back inside the scaling range.
  if(!scalesMass(d))return {blades,propG:d.propG,scalePropMass:false}
  const [,,low,high]=fields.propG
  const estimated=d.propG*(blades+1.3)/(d.blades+1.3)
  const propG=Math.max(low,Math.min(high,round(estimated,10)))
  return {blades,propG}
}
export function applyEdit(d:Design,patch:Partial<Design>):Design {
  const next={...d,...patch}
  if (patch.boardY===undefined && (patch.board!==undefined || patch.layout!==undefined ||
      patch.boardRotate!==undefined || patch.spanX!==undefined || patch.spanY!==undefined)) {
    // A deliberate manual offset survives later layout edits.
    if (patch.board!==undefined || d.boardY===centerOffsets(d).boardY) next.boardY=centerOffsets(next).boardY
  }
  return next
}
export function vary(d:Design,key:Field,n:number):Design {
  return applyEdit(d,key==='blades'?propChange(d,n):{[key]:n})
}

export const first=initial
function example(mId:string,pId:string,other:Partial<Design>):Design {
  const m=motors.find(a=>a.id===mId)!
  const d={...first,...motorChoice(m),...referenceProp(m),...packChoice(packs.find(a=>a.id===pId)!),...other}
  return {...d,...centerOffsets(d)}
}
// O6 assigns the remainder of the 234.04 g study budget to the frame.
const six=example('1503','p30b',{diameter:152.4,pitch:3.1,blades:2,propG:3.12,spanX:183,spanY:165,frameG:0,hardwareG:20,payloadG:12,propZ:18,packZ:15,auxW:5.03,allowance:20,voltage:7.2})
export const outdoorSix={...six,frameG:round(234.04-mass(six),4)}
export const examples = [
  {name:'55.9 mm quad', d:first},
  {name:'3″ quad', d:example('geprc','gnb550',{spanX:102,spanY:92,frameG:20,hardwareG:12,payloadG:12,propZ:16})},
  {name:'4″ quad', d:example('ex1404','rt850',{spanX:132,spanY:122,frameG:24,hardwareG:15,payloadG:12,propZ:17,packZ:15})},
  {name:'5.5″ quad', d:example('1503','p30b',{diameter:139.7,pitch:2.5,blades:2,propG:2.7,spanX:177,spanY:160,frameG:31.99,hardwareG:20,payloadG:12,propZ:18,packZ:15,auxW:5.03,allowance:20,voltage:7.2})},
  // O6/P30B study. Allocate the remaining mass to the frame after the installed component budgets.
  {name:'6″ quad · P30B', d:outdoorSix}
]
export type Saved = {name:string; d:Design}
export function decode(raw:unknown):Saved {
  if(!raw || typeof raw!=='object') throw Error('Choose a Quad Lab design file.')
  const {name,d}=raw as Saved
  if(!d || typeof name!=='string'||!name.trim()) throw Error('Missing design name or inputs.')
  // Old catalog masses distinguish an untouched budget from a user's measured value.
  const retired:Record<string,number>={C:12.861,D:12.709,E:12.5,F:13.187,r03:11.8768}
  const valid: Record<string,unknown[]> = { motor:motors.map(m=>m.id), battery:packs.map(p=>p.id), board:[stockBoard.id,'custom',...Object.keys(retired)],spin:['in','out'],layout:['x','plus'],mount:['top','bottom'] }
  const clean={...first}
  for(const key of Object.keys(first) as (keyof Design)[]){
    if((key==='movement'||key==='scalePropMass'||key==='startV')&&d[key]===undefined)continue
    const value=d[key]
    if(typeof value!==typeof first[key] || (valid[key] && !valid[key].includes(value))) throw Error('Unrecognized input: '+key)
    if(typeof value==='number'){
      const [label,,lo,hi]=fields[key as Field]
      if(!Number.isFinite(value)||value<lo||value>hi|| (key==='blades'&&!Number.isInteger(value))) throw Error(label+' is outside the supported range.')
    }
    Object.assign(clean,{[key]:value})
  }
  // Old files included a wind target and fixed drag placeholders. Discard
  // the target and retire the defaults. Preserve custom CdA measurements.
  if(d.scalePropMass===undefined && [25,32,48,60].includes(clean.dragArea))clean.dragArea=0
  if(Object.hasOwn(retired,clean.board)) {
    Object.assign(clean,boardChoice(stockBoard))
    if(d.boardG!==retired[d.board])clean.boardG=d.boardG
    if(d.boardH!==7.8)clean.boardH=d.boardH
    if(d.boardY===5)clean.boardY=centerOffsets(clean).boardY
    if(d.packY===3)clean.packY=0
  } else if(clean.board===stockBoard.id) {
    clean.boardW=stockBoard.width; clean.boardL=stockBoard.length
  }
  return {name:name.trim().slice(0,60),d:clean}
}
