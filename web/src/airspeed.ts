import {rho} from './rotor.ts'
import type {Design,Drive,Fit,XY} from './types.ts'

const rad=Math.PI/180
// Reference drag coefficient for an unfaired multicopter (eCalc's standard
// case). Sum the projected component areas, allowing for the installed tilt.
// This omits shielding, the unfinished frame, wiring and payload silhouette.
const bodyCd=1.3
// A footprint and its reverse have the same projected width. Check 180°
// of headings in five-degree steps, including head-on and broadside.
const headings=Array.from({length:36},(_,i)=>[Math.cos(5*i*rad),Math.sin(5*i*rad)])
function span(points:XY[],x:number,y:number){
  let low=Infinity,high=-Infinity
  for(const point of points){
    const v=x*point[0]+y*point[1]
    low=Math.min(low,v)
    high=Math.max(high,v)
  }
  return high-low
}
function plan(outline:XY[]){
  let area=0
  for(let i=0,j=outline.length-1;i<outline.length;j=i++){
    area+=outline[j][0]*outline[i][1]-outline[i][0]*outline[j][1]
  }
  return Math.abs(area)/2
}
export function bodyAreas(d:Design,f:Fit) {
  const ring=d.guard>0 ? d.diameter+2*(d.guard+1) : 0
  const top=plan(f.outline)+d.packW*d.packL+Math.PI*d.motorD**2+
    (ring?4*Math.PI*(ring-1):0)
  const fixed=4*(d.motorD*d.motorH+ring*2*(d.bladeHalf+1))
  const faces=headings.map(([x,y])=>
    (span(f.outline,x,y)*d.boardH+span(f.packOutline,x,y)*d.packH+fixed)*bodyCd/1e6)
  const broadest=Math.max(...faces)
  return {front:faces[0],side:faces[18],broadest,heading:5*faces.indexOf(broadest),top:top*bodyCd/1e6}
}

export type AirPoint={
  speed:number; tilt:number; body:number; rotors:number; watts:number
  thrust:number; area:number; limit:string
}
const range='Rotor model range'

export function airspeeds(d:Design,f:Fit,drive:Drive,weight:number){
  const areas=bodyAreas(d,f)
  // Preserve the hover balance between corners. Positive "across" runs in
  // the plane of the tilted disks. H opposes that component of the airflow.
  function run(thrust:number,axial:number,across:number){
    let rotors=0,watts=d.auxW,limit=''
    for(const load of f.loads){
      const point=drive.moving(load*thrust/weight,axial,across)
      if(!point) return
      rotors+=point.drag
      watts+=point.watts
      limit ||= point.limit
    }
    if(watts>d.voltage*d.amps)limit||='Pack current'
    return {rotors,watts,limit}
  }
  const hover=run(weight,0,0)
  if(!hover || hover.limit) return
  const start:AirPoint={...hover,speed:0,tilt:0,body:0,thrust:weight,area:0,limit:''}

  function level(face:number) {
    function at(tilt:number):AirPoint|undefined {
      const si=Math.sin(tilt*rad), co=Math.cos(tilt*rad)
      const area=d.dragArea>0 ? d.dragArea/1e4 : face*co+areas.top*si
      // In rotor axes, T = W cos(tilt) + D sin(tilt) and
      // H + D cos(tilt) = W sin(tilt). D is body drag, H is rotor drag.
      let lo=0,hi=Math.sqrt(2*weight*si/(rho*area*co))
      let point:AirPoint|undefined
      for(let i=0;i<21;i++){
        const speed=(lo+hi)/2, body=.5*rho*area*speed**2
        const thrust=weight*co+body*si
        const load=run(thrust,speed*si,speed*co)
        if(!load) {hi=speed;continue}
        if(load.rotors+body*co>weight*si) hi=speed
        else {
          lo=speed
          point={...load,speed,body,thrust,area,tilt}
        }
      }
      // A missing upper bracket (e.g. a stalled model inversion) is not
      // proof of a balanced state at the last speed the solver evaluated.
      if(!point || Math.abs(point.rotors+point.body*co-weight*si)>weight*1e-4) return
      return point
    }
    return ceiling(d.tilt,'Controller tilt',at)
  }

  function ceiling(max:number,limit:string,at:(x:number)=>AirPoint|undefined){
    let low=0,high=max,best=start
    const upper=at(max)
    if(upper&&!upper.limit)return {...upper,limit}
    limit=upper?.limit||range
    for(let i=0;i<18;i++){
      const mid=(low+high)/2, point=at(mid)
      if(!point || point.limit){
        high=mid
        limit=point?.limit||range
      }else{
        best=point
        low=mid
      }
    }
    return {...best,speed:best===start ? NaN : best.speed,limit}
  }

  const front=level(areas.front)
  const side=areas.front===areas.side || d.dragArea>0 ? front : level(areas.side)
  // The largest body silhouette can occur at a diagonal. Also retain
  // the two axis checks in case a drive or data limit binds first.
  const broad=d.dragArea>0 || areas.broadest===areas.front ? front :
    areas.broadest===areas.side ? side : level(areas.broadest)
  const wind=[broad,side,front].reduce((a,b)=>b.speed<a.speed || !isFinite(b.speed) ? b : a)
  const heading=wind===front ? 0 : wind===side ? 90 : areas.heading
  // Above this speed the axial flow alone exceeds the supported advance
  // ratio even at no load. Climb also has to overcome vertical body drag.
  const upper=.3*Math.PI*d.diameter/1000*d.voltage*d.kv/60
  const climb=ceiling(upper,range,speed=>{
    const body=.5*rho*areas.top*speed**2, thrust=weight+body
    const load=run(thrust,speed,0)
    if(load)return {...load,speed,body,thrust,area:areas.top,tilt:0}
  })
  return {front,side,wind,heading,climb}
}
