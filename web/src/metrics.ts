import type { Design } from './types.ts'
import { solve, type Metric, type Solution } from './model.ts'
import { fields, limited, round, vary, type Field } from './choices.ts'

type Spec = [title:string,unit:string,precision:number,span:number,principle:string]
export const specs:Record<Metric,Spec>={
  flight:['Flight time','min',0,600,'Estimated time from takeoff to reserve or the first power limit. Assumes steady hover plus extra drive power and electronics. Open Engineering for the voltage range.'],
  payload:['Payload limit','g',1,100,'The most gear the motors can support in a steady hover at the selected position. Moving it away from the center can overload one motor first.'],
  mass:['Takeoff mass','g',1,250,'The sum of the installed parts. Check the complete assembly on a scale, including wires, mounts and guards.'],
  twr:['Thrust to weight','×',2,4,'At 1× the motors are using all their available lift to hover. At 2× they can produce twice the lift needed to hover. Spare thrust lets you climb, lean and recover.'],
  hover:['Hover power','W',1,80,'Watts drawn while holding still in the air. This includes all four motors and the electronics, before extra power for maneuvering. Fewer watts leave more time on the same battery.'],
  efficiency:['Hover efficiency','g/W',2,8,'Total mass supported per electrical watt in hover. More grams per watt is better at the same mass. Larger disks can reduce the power needed.'],
  energy:['Usable energy','Wh',2,12,'Capacity in Ah × 7.4 V × delivered fraction × fraction left after reserve. A power limit can end flight before the full energy budget is used.'],
  fraction:['Battery fraction','%',1,100,'Battery mass ÷ total mass. More capacity helps only when the usable energy grows faster than the resulting power demand. There is no single ideal fraction.'],
  maxCurrent:['Max pack draw','A',2,10,'Estimated pack current with all four motors at 90% duty in still air, plus the electronics. Short spikes can be higher. The limits are planning inputs. They don’t cut power on the quad.'],
  maxEscCurrent:['Max per ESC','A',2,2,'Estimated input current for one speed controller at 90% duty, before current limits. Motor phase current and heating need separate tests.'],
  current:['Hover current','A',2,15,'Static power ÷ loaded pack voltage. Current rises when voltage falls at the same input power. This is the draw from the battery.'],
  headroom:['Current left at hover','A',1,20,'The pack limit minus hover current. Turning, accelerating and accessory peaks use that margin. Check the wiring and speed controllers too.'],
  load:['Disk loading','N/m²',1,200,'How much weight each square meter of propeller circle supports. Bigger props spread the lift over more air, reducing the ideal power needed to hover. The calculation assumes separate circles.'],
  heavy:['Heaviest corner','gf',1,70,'The motors share the weight and balance pitch, roll and yaw. Moving the pack toward the light end can unload the hardest-working motor. One gf is the weight of one gram at standard gravity.'],
  width:['Width','mm',1,250,'Outer lateral extent of the disks, motors, board, battery and any guard rings. Include the final frame and cable exits before deciding what fits.'],
  length:['Length','mm',1,250,'Front to back extent including the payload point. Camera and cable envelopes need a separate check.'],
  height:['Stack height','mm',1,70,'From the lowest modeled surface to the highest, including the origin. Extra vertical clearance can reduce collision risk at the cost of a taller stack.'],
  turning:['Turning diameter','mm',1,350,'Twice the farthest modeled radius from the motor pattern center. Leave extra space for tracking error, drift, flex and protruding accessories.'],
  rotorGap:['Between props','mm',2,50,'Measure between the two closest motor shafts and subtract one prop diameter. Each spinning prop reaches halfway across its own diameter. The two tips meet at zero.'],
  bladeGap:['Blade clearance','mm',2,15,'The closest any spinning blade comes to another modeled part. Each blade fills a disk as it spins. Its half-depth adds space above and below that disk. Zero means contact.'],
  balance:['Center offset','mm',2,12,'Horizontal distance from the center of the motors to the center of mass. The frame and hardware budget sit at the origin. The PCB and pack use their envelope centers.'],
  shadow:['PCB disk overlap','%',1,25,'Look straight down. This is the largest share of one prop circle covered by the flight board, at any height. Raising the prop can clear the board while leaving the same area in the airflow.'],
  wind:['Wind tolerance','m/s',1,20,'Steady wind the quad could hold position against at constant height. Quad Lab checks the nose, side and the angle that exposes the most area. Gusts and control recovery need flight tests.'],
  up:['Climb acceleration','m/s²',1,25,'How quickly the quad could gain upward speed starting from a hover. Extra thrust after supporting the quad goes into lifting it faster. The motors take time to speed up.'],
  climb:['Climb speed limit','m/s',1,20,'Vertical speed at the first drive or model limit. The propellers must lift the quad and overcome drag as air flows down through the disks. Sustained climb depends on motor temperature.'],
  horizontal:['Forward acceleration','m/s²',1,12,'How quickly the quad can pick up speed in still air while holding height. More lean directs more thrust sideways, leaving less to keep the quad up.'],
  cruise:['Cruise speed limit','m/s',1,20,'Estimated forward speed in still air while holding altitude. The motors must overcome drag on the body and on the moving blades. This estimate excludes motor heating.'],
  roll:['Roll response','rad/s²',1,180,'Roll tips the quad left or right. A larger number means it starts banking faster for the same motor input. Wider spacing gives more leverage but puts the motors farther from the center, making them harder to swing.'],
  pitchRate:['Pitch response','rad/s²',1,180,'Pitch tips the nose up or down. A larger number means it starts tipping faster. A long frame or a battery far from the center can slow this motion. Propeller pitch is a separate blade measurement.'],
  rpm:['Rotor speed','rpm',0,45000,'Estimated RPM at average hover thrust. A prop with more blades or higher pitch may spin more slowly while requiring more motor torque.'],
  torque:['Hover torque','mN·m',2,6,'Twisting force each motor supplies at average hover thrust. More torque at the same KV requires more winding current. The battery current also depends on rotor speed and electrical losses.']
}
export const flightPairs=[
  {title:'Climb',metrics:['climb','up'],labels:['Speed limit','Acceleration']},
  {title:'Cruise',metrics:['cruise','horizontal'],labels:['Speed limit','Acceleration']},
  {title:'Handling',metrics:['roll','pitchRate'],labels:['Roll response','Pitch response']}
] as const
export const flightSummary:Metric[]=['flight','payload','efficiency','wind']
export const groups={
  Flight:[...flightSummary,...flightPairs.flatMap(pair=>pair.metrics)],
  Fit:['bladeGap','rotorGap','shadow','balance','width','length','height','turning'],
  Engineering:['maxCurrent','maxEscCurrent','twr','current','headroom','mass','hover','rpm','torque','energy','fraction','load','heavy']
} satisfies Record<string,Metric[]>

export function valueText(id:Metric,v:number){
  if(!isFinite(v))return '—'
  if(id==='flight')return Math.floor(Math.round(v)/60)+':'+String(Math.round(v)%60).padStart(2,'0')
  if(id==='rpm')return Math.round(v).toLocaleString('en-US')
  if(id==='mass'&&v<100)return v.toFixed(2)
  return v.toFixed(specs[id][2])
}
export function difference(id:Metric,v:number){
  if(!Number.isFinite(v))return '—'
  const [,u,n]=specs[id], unit=id==='flight'?'s':u==='%'?'pp':u
  const abs=Math.abs(v)
  const num=round(abs,abs<.1?3:abs<1?2:Math.min(n+1,2))
  if(!num)return '0 '+unit
  return (v<0?'−':'+')+num+' '+unit
}

// The ranking compares explicit, finite edits to one choice at a time. It never
// mixes a bulk part swap with a one-field trial or treats a missing estimate as zero.
export function trial(d:Design,field:Field,step:number) {
  const value=limited(field,d[field]+step)
  const change=round(value-d[field],3)
  if(!change)return
  const {values,conflict,invalid,drive}=solve(vary(d,field,value))
  return {field,value,change,values,conflict,invalid,kind:drive.kind}
}
export type Trial=NonNullable<ReturnType<typeof trial>>
export function sensitivity(d:Design,last?:Field){
  const trials:Trial[]=[]
  const steps:Partial<Record<Field,number>>={
    frameG:2,boardG:1,payloadG:2,hardwareG:1,batteryG:2,propG:.1,motorG:.5,
    diameter:Math.max(1,round(d.diameter*.05,1)),blades:1,pitch:.2,kv:Math.round(d.kv/1000)*50,
    capacity:Math.max(10,Math.round(d.capacity*.05/10)*10),reserve:5,auxW:1,
    spanX:5,spanY:5,packY:3,payloadY:5,boardY:3,packZ:2,boardZ:3,
    propZ:3,packH:1,boardH:1,motorD:1
  }
  if(last&&steps[last]===undefined)steps[last]=fields[last][4]
  if(d.guard>0)steps.guard=Math.min(.5,d.guard/2)
  if (d.board==='custom'){steps.boardW=3;steps.boardL=3}
  for(const k of Object.keys(steps) as Field[])for(const sign of [-1,1]){
    const t=trial(d,k,sign*steps[k]!)
    if(t)trials.push(t)
  }
  return trials
}
// Hold electrical limits, reserves and model assumptions fixed.
export function relevant(id:Metric,field:Field){
  if(id==='payload')return false
  if(id==='energy')return ['capacity','reserve','delivered'].includes(field)
  if(id==='mass'||id==='fraction')return fields[field][1]==='g'
  return fields[field][1]!=='g'&&!['reserve','capacity','delivered','allowance','amps','legAmps','voltage','startV','tilt','dragArea','bladeHalf'].includes(field)
}
export function ranked(id:Metric,s:Solution,trials:Trial[],dir:1|-1,limit=2){
  const list=trials.filter(t=>relevant(id,t.field)&&!t.conflict&&(!t.invalid||s.invalid))
    .map(t=>({...t,delta:t.values[id]-s.values[id]}))
    .filter(t=>Number.isFinite(t.delta)&&dir*t.delta>=(id==='flight'?.5:.5*10**-specs[id][2]))
    .sort((a,b)=>(b.delta-a.delta)*dir)
    .filter((t,i,list)=>list.findIndex(item=>item.field===t.field)===i)
  // Lead with a physical design choice. Keep the size of each effect visible
  // even when a change in accessory consumption would have the larger delta.
  const lead=list.find(t=>id==='roll'?t.field==='spanX':id==='pitchRate'?t.field==='spanY':t.field!=='auxW')
  return (lead?[lead,...list.filter(t=>t!==lead)]:list).slice(0,limit)
}

const factors:Partial<Record<Field,[string,string]>>={
  diameter:['smaller props','larger props'],pitch:['less prop pitch','more prop pitch'],blades:['fewer blades','more blades'],
  kv:['lower motor KV','higher motor KV'],auxW:['less electronics draw','more electronics draw'],
  packH:['a thinner battery','a thicker battery'],boardH:['a lower PCB stack','a taller PCB stack'],
  motorD:['narrower motors','wider motors'],
  spanX:['narrower motor spacing','wider motor spacing'],spanY:['less front-to-back spacing','more front-to-back spacing'],
  packZ:['a lower battery','a higher battery'],propZ:['lower props','higher props'],boardZ:['a lower board','a higher board'],
  packY:['the battery farther forward','the battery farther back'],payloadY:['the payload farther forward','the payload farther back'],
  boardY:['the board farther forward','the board farther back']
}
export function factor(t:Trial){
  return factors[t.field]?.[t.change>0?1:0]??(t.change>0?'more ':'less ')+fields[t.field][0].toLowerCase()
}
