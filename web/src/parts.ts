// This renderer illustrates the envelope calculations in fit.ts. Blade sections, motor
// details and package heights are explanatory geometry, not manufacturing surfaces.
import * as T from 'three'
import {bladeAngle} from './prop.ts'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Board, Design, Fit } from './types.ts'
import {boards} from './fit.ts'

const tau = Math.PI*2
function finish(color:string, metalness=.16, roughness=.46) {
  return new T.MeshStandardMaterial({color, metalness, roughness})
}
const aluminum=finish('#ccd2d6',.85,.28), steel=finish('#8e999e',.86,.28), dark=finish('#292d34',.65,.26)
const coal=finish('#151619',.4,.45), wrap=finish('#383c41',.22,.35), gold=finish('#f0bd57',.7,.3)
const pcb=finish('#12534d',.3,.52), enamel=finish('#bc551e',.83,.26)
const plastic=finish('#f94613',.1,.27)
plastic.side=T.DoubleSide
const hot=finish('#fa2445',.1,.35)
hot.side=T.DoubleSide
const guardMaterial=finish('#6f7884',.38,.36)
const yellow=finish('#ffb619',.12,.5),red=finish('#c62110',.03,.48)
const black=finish('#111316',.05,.46)
const tint=new T.MeshBasicMaterial({color:'#82a8ca',side:T.DoubleSide,transparent:true,opacity:.061,depthWrite:false})
const clash=tint.clone();clash.color.set('#ff3552');clash.opacity=.26
const socket=new T.MeshBasicMaterial({color:'#080a0b'})
type Parent=T.Object3D
function add(parent:Parent,obj:Parent,x=0,y=0,z=0){
  obj.position.set(x,y,z); parent.add(obj)
}
function box(parent:Parent, mat:T.Material, w:number,l:number,h:number,x:number,y:number,z:number,r=0){
  const geo=r?new RoundedBoxGeometry(w,l,h,2,r):new T.BoxGeometry(w,l,h)
  const obj=new T.Mesh(geo,mat)
  add(parent,obj,x,y,z)
  return obj
}
function drum(parent:Parent, mat:T.Material, radius:number,h:number,z:number, n=40){
  const obj=new T.Mesh(new T.CylinderGeometry(radius,radius,h,n).rotateX(Math.PI/2),mat)
  add(parent,obj,0,0,z)
  return obj
}
function ring(parent:Parent,mat:T.Material,r:number,wall:number,h:number,z:number){
  const shape=new T.Shape()
  shape.absarc(0,0,r,0,tau,false)
  const path=new T.Path()
  path.absarc(0,0,Math.max(.01,r-wall),0,tau,true)
  shape.holes.push(path)
  const obj=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:h,curveSegments:48,bevelEnabled:false}),mat)
  add(parent,obj,0,0,z-h/2)
}
function tube(parent:Parent,mat:T.Material,r:number,pts:number[][]){
  const path=new T.CatmullRomCurve3(pts.map(a=>new T.Vector3(...a)))
  const mesh = new T.Mesh(new T.TubeGeometry(path,24,r,8,false),mat)
  parent.add(mesh)
}
export function disposePart(obj:Parent){
  const geometries=new Set<T.BufferGeometry>()
  obj.traverse(m=>{
    if(m instanceof T.Mesh) {
      geometries.add(m.geometry)
      if(m instanceof T.InstancedMesh) m.dispose()
      if(m.material.userData.label){m.material.map.dispose();m.material.dispose()}
    }
  })
  geometries.forEach(g=>g.dispose())
  obj.removeFromParent()
}
// The USB-C shell has a recessed, rounded mouth. Both curves use the HRO dimensions
// in airframe/fusion/pcb/build.py. Local +Z points out of the socket.
function usbShell(width:number, depth:number){
  const slot=(path:T.Path, inset:number)=>{
    const offset=(width-depth)/2,r=depth/2-inset
    path.absarc(offset,0,r,-Math.PI/2,Math.PI/2,false)
    path.absarc(-offset,0,r,Math.PI/2,3*Math.PI/2,false)
    path.closePath()
  }
  const shell=new T.Shape(), mouth=new T.Path()
  slot(shell,0);slot(mouth,.3)
  shell.holes.push(mouth)
  return new T.Mesh(new T.ExtrudeGeometry(shell,{depth:1,bevelEnabled:false}),aluminum)
}

function populate(g:T.Group, board:Board, design:Design, mid:number, t:number, scale:number){
  const blocks:[T.Matrix4,T.Color][]=[]
  const solder=new T.Color('#afb8ba'),chip=new T.Color('#202228'),ceramic=new T.Color('#bf986a')
  const shield=new T.Color('#c7cdd0'),module=new T.Color('#192e32')
  const ivory=new T.Color('#e4dfcd'),slot=new T.Color('#090a0e')
  for(const [left,front,right,rear,height,face,ref,w,d,angle,padSet] of board.packages){
    const x=(left+right)/2,y=(front+rear)/2, side=face==='B.Cu'?1:-1
    const a=(angle+(design.boardRotate?90:0))*Math.PI/180
    const placement=new T.Matrix4().makeRotationZ(a).setPosition(
      design.boardRotate?-y:x, (design.boardRotate?x:y)+design.boardY, mid+side*t/2)
    // Every local height is measured outwards from this face of the laminate.
    function block(color:T.Color,width:number,depth:number,h:number,dx=0,dy=0,base=0,turn=0){
      const matrix=new T.Matrix4().makeRotationZ(turn*Math.PI/180)
      matrix.scale(new T.Vector3(width,depth,h*scale)).setPosition(dx,dy,side*(base+h/2)*scale)
      blocks.push([matrix.premultiply(placement),color])
    }
    for(const [px,py,pw,pd,turn] of board.padSets[padSet]){
      block(solder,pw,pd,.075,px,py,0,turn)
    }
    if(ref==='U101'){
      // Radio substrate and shield. The exposed 6 mm antenna end has no can.
      block(module,w,d,1)
      block(shield,w,d-6,height-1,0,-3,1)
    }else if(ref==='J103'){
      const shell=usbShell(w,d)
      shell.userData.part=ref
      shell.position.setFromMatrixPosition(placement)
      shell.rotation.set(Math.PI,0,a,'ZYX')
      shell.scale.z=height*scale
      g.add(shell)
      block(slot,6.8,2.3,.7)
      block(chip,6.5,.58,4.2,0,0,.7)
    }else if(ref==='J104'){
      block(ivory,w,d,height-.32)
      block(slot,w-1,.1,.64,0,d/2,.4)
      block(chip,w-1,1.2,.32,0,d/2-.65,height-.32)
    }else if(ref==='J105'){
      // Empty microSD housing with the mouth on installed -X.
      block(chip,w,d,height-.18)
      block(shield,w,d,.18,0,0,height-.18)
      block(slot,.09,d-1,1,-w/2,0,.25)
    }else if(ref==='SW20'){
      block(shield,w,d,1.4)
      block(chip,3.3,.68,height-1.4,0,0,1.4)
    }else if(/^(C|R|TH|FB)/.test(ref)){
      block(ref.startsWith('C')?ceramic:chip,w*.64,d,height)
      for(const sign of [-1,1]) block(solder,w*.18,d,height,sign*w*.41)
    }else{
      block(ref==='D5'?ivory:chip,w,d,height)
    }
  }
  const pieces=new T.InstancedMesh(new T.BoxGeometry(),componentMaterial,blocks.length)
  pieces.userData.part='packages'
  blocks.forEach(([matrix,color],i)=>{
    pieces.setMatrixAt(i,matrix)
    pieces.setColorAt(i,color)
  })
  g.add(pieces)
}

export function boardPart(d:Design, fit:Fit){
  const g=new T.Group()
  g.name='board'
  const b=boards.find(q=>q.id===d.board)
  const shape=new T.Shape(fit.outline.map(([x,y])=>new T.Vector2(x,y)))
  const xy=(x:number,y:number)=>d.boardRotate?[-y,x+d.boardY]:[x,y+d.boardY]
  const t=Math.min(b?.thickness??.8,d.boardH)
  // Preserve the asymmetric top and bottom stack while honoring a height override.
  const maxHeight=(face:'B.Cu'|'F.Cu')=>Math.max(0,...(b?.packages??[]).map(p=>p[5]===face?p[4]:0))
  const top=maxHeight('B.Cu'),bottom=maxHeight('F.Cu')
  const scale=b?(d.boardH-t)/(top+bottom):0
  const mid=(bottom-top)*scale/2
  for(const [xx,yy] of b?.holes??[]){
    const [x,y]=xy(xx,yy)
    const path=new T.Path();path.absarc(x,y,1.1,0,tau,true);shape.holes.push(path)
    const mount=new T.Group();add(g,mount,x,y,mid)
    ring(mount,gold,2.1,1,t+.06,0)
    ring(mount,coal,1.15,.09,t+.07,0)
  }
  const face=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:t,bevelEnabled:false}),pcb)
  face.userData.part='laminate'
  add(g,face,0,0,mid-t/2)
  if(b && scale>0) populate(g,b,d,mid,t,scale)
  if(d.boardH>t) {
    const envelope=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:d.boardH,bevelEnabled:false}),tint)
    envelope.name='clearance';add(g,envelope,0,0,-d.boardH/2)
  }
  g.position.z=d.boardZ
  return g
}
const componentMaterial=finish('#ffffff',.38,.41)

export function batteryPart(d:Design){
  const g=new T.Group()
  g.name='battery'
  const w=d.packW,l=d.packL,h=d.packH,r=Math.min(h*.19,w*.1,3)
  box(g,coal,w*.99,l*.99,h*.99,0,0,0,r)
  for(const k of [-1,1]){
    box(g,steel,w*.96,l*.98,h*.47,0,0,k*h*.24,r*.64)
    box(g,black,w,l*.105,h,0,k*l*.447,0,r*.65)
    box(g,wrap,w*.986,l*.055,h*.99,0,k*l*.38,0,r*.43)
  }
  box(g,wrap,w,l*.73,h,0,0,0,r*.3)
  // The label is generated locally from the currently selected pack.
  const c=document.createElement('canvas');c.width=512;c.height=960
  const ctx=c.getContext('2d')!
  ctx.fillStyle='#24272b';ctx.fillRect(0,0,512,960)
  ctx.fillStyle='#ff6326';ctx.fillRect(0,0,512,98)
  ctx.fillStyle='#101216';ctx.font='900 59px Arial';ctx.fillText('2S',24,71)
  ctx.font='bold 41px Arial';ctx.fillText('7.4 V',376,66)
  ctx.fillStyle='#ededeb';ctx.textAlign='center';ctx.font='900 229px Arial'
  ctx.fillText(String(d.capacity),256,395,462)
  ctx.font='bold 64px Arial';ctx.fillText('mAh',256,474)
  for(let i=0;i<15;i++){ctx.fillStyle=i<12?'#ff642e':'#666B6F';ctx.fillRect(23+i*31.5,536,20,42)}
  ctx.fillStyle='#92969a';ctx.font='bold 44px Arial';ctx.fillText('QUAD LAB',256,834)
  ctx.fillRect(28,873,456,4)
  ctx.font='bold 30px Arial';ctx.fillText('BATTERY   /   02S',256,924)
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
  const mat=new T.MeshStandardMaterial({map:tex,roughness:.54,metalness:.07})
  mat.userData.label=true
  const label=new T.Mesh(new T.PlaneGeometry(w*.92,l*.694),mat)
  label.scale.y=-1; label.material.side=T.DoubleSide
  add(g,label,0,0,h/2+.018)
  // Short plug at the tail is illustrative. Keep it distinct from the pack body.
  const s=Math.min(1.16,w/22,h/12,l/38)
  const lead=new T.Group();add(g,lead,0,l/2-.5,0);lead.scale.setScalar(s)
  for(const i of [-1,1]){
    tube(lead,i===1?red:black,.67,[[i*1.25,0,-1],[i*1.27,3,0],[i*1.4,6,2],[i*1.7,8,2]])
    box(lead,coal,2.6,3,2.5,i*1.7,8,2,.45)
    const pin=drum(lead,gold,1.08,1,0,18);pin.rotation.x=Math.PI/2;pin.position.set(i*1.7,14,2)
  }
  box(lead,yellow,7.4,5.4,4.1,0,11.6,2,.64)
  box(lead,yellow,8,1.3,4.6,0,9.5,2,.3)
  g.rotation.z=d.packRotate?Math.PI/2:0
  g.position.set(0,d.packY,d.packZ)
  return g
}

export function motorPart(d:Design) {
  const g=new T.Group();g.name='motor'
  // A normalized outrunner barrel with pole pieces, a vented bell and turned edges.
  drum(g,dark,6.25,.94,.47)
  drum(g,steel,6,.32,1)
  drum(g,coal,5.9,5,3.5)
  for(let i=0;i<12;i++){
    const a=tau*i/12
    const piece=box(g,enamel,1.6,2,4.5,5.71*Math.cos(a),5.71*Math.sin(a),3.5,.45)
    piece.rotation.z=a
  }
  drum(g,dark,6.8,2.9,5.45)
  drum(g,steel,6.83,.21,4.15)
  drum(g,steel,6.78,.15,6.77)
  ring(g,dark,6.73,.91,1.05,7.31)
  drum(g,dark,3.75,1.36,7.4)
  for(let i=0;i<7;i++){
    const a=tau*i/7
    const spoke=box(g,dark,3.38,1.14,1.04,4.81*Math.cos(a),4.81*Math.sin(a),7.32,.24)
    spoke.rotation.z=a+.36
  }
  drum(g,aluminum,2.87,.48,8.14);drum(g,dark,2.16,.72,8.56)
  drum(g,steel,.86,1.4,9.2)
  g.scale.set(d.motorD/13.66,d.motorD/13.66,(d.mount==='bottom'?-1:1)*d.motorH/9)
  return g
}

// A rounded airfoil section swept along a pitched, tapered planform.
function blade(d:Design){
  const pos:number[]=[],indices:number[]=[]
  const radius=d.diameter/2, sections=36, samples=20
  for(let i=0;i<=sections;i++){
    const f=(1-Math.cos(Math.PI*i/sections))/2
    const r=.065+.935*f
    const chord=(.077+.23*Math.sin(Math.PI*f*.73))*(1-Math.pow(f,12))**.48+.001
    const angle=Math.min(1.05, bladeAngle(d.pitch,d.diameter,r)*Math.PI/180)
    for(let j=0;j<samples;j++){
      const a=tau*j/samples, u=Math.cos(a), v=Math.sin(a)
      const center=.21*f*f-.095*f
      const y=u*chord*.5, z=(.041*v*(1-.42*u)+.042*(1-u*u))*chord
      const twist=(-y*Math.sin(angle)+z*Math.cos(angle))*radius
      const dy=(center+y*Math.cos(angle)+z*Math.sin(angle))
      const dist=Math.hypot(r,dy)
      pos.push(radius*r/Math.max(1,dist),radius*dy/Math.max(1,dist),Math.max(-d.bladeHalf,Math.min(d.bladeHalf,twist)))
      if(i<sections){
        const a=i*samples+j,b=i*samples+(j+1)%samples
        indices.push(a,b,b+samples,a,b+samples,a+samples)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(indices);g.computeVertexNormals()
  return g
}
export function propPart(d:Design,hit:boolean){
  const g=new T.Group();g.name='prop'
  const geo=blade(d)
  for(let i=0;i<d.blades;i++){
    const blade=new T.Mesh(geo,hit?hot:plastic);blade.rotation.z=i*tau/d.blades;g.add(blade)
  }
  const r=Math.min(d.diameter*.062,d.motorD*.35)
  const h=Math.min(r*.89,d.bladeHalf*1.65)
  drum(g,hit?hot:plastic,r,h,0)
  drum(g,dark,r*.54,.32,h*.5)
  drum(g,aluminum,r*.41,.29,h*.5+.21)
  drum(g,socket,r*.19,.135,h*.5+.36,6)
  drum(g,steel,Math.min(.9,r/3),d.bladeHalf*2,0)
  return g
}
export function sweepPart(d:Design,hit:boolean){
  const g=new T.Group()
  g.name='clearance'
  drum(g,hit?clash:tint,d.diameter/2,2*d.bladeHalf,0,96)
  return g
}
export function guardPart(d:Design) {
  const g=new T.Group();g.name='guard'
  if(d.guard>0) ring(g,guardMaterial,d.diameter/2+d.guard+1,1,2*(d.bladeHalf+1),0)
  return g
}
