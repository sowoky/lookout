import {type Design,type Gap,type XY} from './types.ts'
import {type Solution} from './model.ts'
import {round} from './choices.ts'

export const targets={
  'Propeller / propeller':'Other prop',
  'Propeller / battery':'Battery',
  'Propeller / PCB':'Flight board',
  'Propeller / guard':'Guard',
  'Propeller / motor':'Other motor'
}
export type Pair=keyof typeof targets
export type BladeGap=Gap & {name:Pair}
export const isBlade=(g:Gap):g is BladeGap=>Object.hasOwn(targets,g.name)
export const bladePairs=(s:Solution)=>s.gaps.filter(isBlade)
export const rotorName=(d:Design,i:number)=>
  (d.layout==='x'?['Front right','Rear right','Rear left','Front left']:['Front','Right','Rear','Left'])[i]
export function mm(n:number) {
  if(Math.abs(n)>0&&Math.abs(n)<.005)return n>0?'<0.005 mm':'>−0.005 mm'
  return String(round(n,2)).replace('-','−')+' mm'
}
export function remainingGap(gap:number,movement:number){
  return round(gap-movement,9)
}
export function signed(n:number){
  return (n>=.005?'+':'')+mm(n)
}
export function clearance(d:Design,s:Solution,preferred?:Pair){
  const pairs=bladePairs(s)
  const g=pairs.find(p=>p.name===preferred)??pairs[0]
  const origin=s.f.centers[g.rotor], r=d.diameter/2
  const neighbor=g.other===undefined?undefined:s.f.centers[g.other]
  const sameRing=g.other===g.rotor
  const point=g.edge??neighbor!
  const dx=point[0]-origin[0],dy=point[1]-origin[1],dist=Math.hypot(dx,dy)
  const dir:XY=dist?[dx/dist,dy/dist]:[Math.sign(origin[0])||1,0]
  const along=(x:number):XY=>[origin[0]+x*dir[0],origin[1]+x*dir[1]]
  let z=d.propZ, half=d.bladeHalf, side=g.gap
  let cover:number|undefined
  switch(g.name){
    case 'Propeller / battery':
      z=d.packZ;half=d.packH/2;side=g.planar!;cover=s.f.packShadow;break
    case 'Propeller / PCB':
      z=d.boardZ;half=d.boardH/2;side=g.planar!;cover=s.f.shadow;break
    case 'Propeller / motor':
      half=d.motorH/2
      z=d.propZ+(d.mount==='top'?-1:1)*(d.bladeHalf+.5+half)
      side=dist-r-d.motorD/2;break
    case 'Propeller / guard':
      half=d.bladeHalf+1
      side=sameRing?d.guard:dist-d.diameter-d.guard-1;break
  }
  const vertical=g.vertical??(Math.abs(z-d.propZ)-half-d.bladeHalf)
  const name=targets[g.name], location=rotorName(d,g.rotor)
  const edge=g.edge??along(r+side)
  // When the shaft is inside a footprint, the signed penetration runs
  // across the shaft to the far side of its own disk.
  const tip=along(g.edge&&side < -r?-r:r)
  return {g,pairs,name,location,origin,neighbor,side,vertical,z,half,tip,edge,cover,sameRing,dist}
}
export type Inspection=ReturnType<typeof clearance>

// On a clear build, expanding a ring closes its outer gap to a fixed part by
// half the diameter increment. Two neighboring rings close twice as fast.
export function ringLimit(d:Design,s:Solution){
  if(!d.guard||s.conflict)return
  const spacing=d.diameter+s.values.rotorGap,wall=d.guard+1
  const limits=[{diameter:spacing-2*wall,part:'the next ring'}]
  for(const item of s.f.gaps){
    if(item.planar===undefined||item.vertical===undefined||item.vertical>1+1e-9)continue
    const clearance=item.planar-wall
    if(clearance>0)limits.push({diameter:d.diameter+2*clearance,part:item.name.endsWith('PCB')?'the board':'the battery'})
  }
  const motorLimit=2*(spacing-d.motorD/2-wall)
  if(motorLimit>d.diameter)limits.push({diameter:motorLimit,part:'a neighboring motor'})
  return limits.sort((a,b)=>a.diameter-b.diameter)[0]
}

export function explanation(d:Design,c:Inspection){
  const {g,name,side,vertical,z,dist,sameRing}=c
  const what=name==='Other motor'?'The adjacent motor':'The '+name.toLowerCase()
  if(g.name==='Propeller / propeller'){
    return mm(dist)+' between shafts minus '+mm(d.diameter)+' of prop diameter. '+(side>0?
      'Each 1 mm of added diameter closes this gap by 1 mm.':side===0?'The tips touch.':'The circles overlap by '+mm(-side)+'.')
  }
  if(g.name==='Propeller / guard'&&sameRing)return 'The inside of this ring is '+mm(side)+' beyond its own blade tips. The 1 mm wall takes more space outside it.'
  if(g.gap<=0)return what+(g.gap===0?' touches the blade path.':' enters the blade path.')+' There is no open gap sideways or vertically.'
  const where=z<d.propZ?'below':'above'
  if(side<=0)return what+(side===0?' meets the circle':' overlaps the circle by '+mm(-side))+' from above but sits '+mm(vertical)+' '+where+' the blade path.'
  if(vertical<=0)return what+' reaches blade height. The tip passes '+mm(side)+' to the side.'
  return 'The '+name.toLowerCase()+' sits '+mm(vertical)+' '+where+' the blade path and '+mm(side)+' outside the circle. The shortest gap runs diagonally.'
}
