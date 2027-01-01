import * as T from 'three'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {batteryPart,boardPart,disposePart,guardPart,motorPart,propPart,sweepPart} from './parts.ts'
import type {Design, Fit} from './types.ts'

export type View = 'Orbit'|'Top'|'Bottom'|'Front'|'Side'
export type Layers = {dimensions:boolean; sweeps:boolean; balance:boolean; board:boolean; battery:boolean; rotation:boolean; props:boolean}
export const layerDefaults:Layers = {dimensions:true,sweeps:true,balance:false,board:true,battery:true,rotation:false,props:true}
export type Pick = 'board'|'battery'|'prop'|'motor'|'guard'
const tau=Math.PI*2
const home=[.41,.789]
const world=(x:number,y:number,z:number)=>new T.Vector3(x,-y,z)
const round=(x:number)=>Math.round(x*10)/10
const gears:Record<View,number[]>={Orbit:home,Top:[0,Math.PI/2-.0001],Bottom:[Math.PI,-Math.PI/2+.0001],Front:[Math.PI,0],Side:[Math.PI/2,0]}

export function createScene(host:HTMLDivElement, onOrbit:()=>void, onPick:(p:Pick)=>void,onHover:(e:PointerEvent,part?:Pick)=>void) {
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'})
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2))
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=.87
  const canvas=renderer.domElement
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('aria-hidden','true')
  canvas.setAttribute('aria-label','Orbit the aircraft with a drag. Scroll to zoom. Select a part to edit it.')
  canvas.tabIndex=0
  host.append(canvas,svg)
  const scene=new T.Scene(), camera=new T.OrthographicCamera(-1,1,1,-1,1,5000)
  camera.up.set(0,0,1)
  const env=new RoomEnvironment()
  const gen=new T.PMREMGenerator(renderer)
  const envMap=gen.fromScene(env,.04)
  env.dispose();gen.dispose()
  scene.environment=envMap.texture
  scene.environmentIntensity=.87
  const key=new T.DirectionalLight('#fff2d8',2.05), edge=new T.DirectionalLight('#cfe3ff',1.92)
  key.position.set(-.55,-.7,1);edge.position.set(.8,1,.45)
  scene.add(key,edge,new T.HemisphereLight(0xecf6ff,0xbdc2d3,.37))
  const craft=new T.Group();craft.scale.y=-1;scene.add(craft)
  const cache=new Map<string,{key:string,obj:T.Group}>()
  function part(name:string,values:unknown[],make:()=>T.Group){
    const key=JSON.stringify(values)
    const old=cache.get(name)
    if(old?.key===key)return old.obj
    if(old) disposePart(old.obj)
    const obj=make()
    craft.add(obj)
    cache.set(name,{key,obj})
    return obj
  }
  let width=0,height=0,az=home[0],el=home[1],zoom=1,raf=0,dead=false
  let d:Design,f:Fit,l:Layers, bad:Set<number>
  const setModel=(design:Design,fit:Fit,layers:Layers)=>{
    d=design;f=fit;l=layers
    bad=new Set(f.gaps.filter(a=>a.gap<=0).map(a=>a.rotor))
    const board=part('board',[d.board,d.boardW,d.boardL,d.boardH,d.boardRotate,d.boardY,d.boardZ],()=>boardPart(d,f))
    board.visible=l.board
    const hull=board.getObjectByName('clearance')
    if (hull) hull.visible=l.sweeps
    const pack=part('battery',[d.capacity,d.packW,d.packL,d.packH,d.packRotate,d.packY,d.packZ],()=>batteryPart(d))
    pack.visible=l.battery
    const z=d.propZ, sign=d.mount==='top'?1:-1
    f.centers.forEach(([x,y],i)=>{
      const hit=bad.has(i)
      const motor=part('m'+i,[d.motorD,d.motorH,d.mount],()=>motorPart(d))
      motor.position.set(x,y,z-sign*(d.bladeHalf+.5+d.motorH))
      const prop=part('p'+i,[d.diameter,d.motorD,d.pitch,d.blades,d.bladeHalf,hit],()=>propPart(d,hit))
      prop.position.set(x,y,z); prop.visible=l.props
      prop.scale.y=(i%2===0?1:-1)*(d.spin==='in'?1:-1)*sign
      prop.rotation.z=[.16,1.31,2.95,-.86][i] + (d.spin==='in'?0:.69)
      prop.scale.z=sign
      const sweep=part('s'+i,[d.diameter,d.bladeHalf,hit],()=>sweepPart(d,hit))
      sweep.position.set(x,y,z);sweep.visible=l.sweeps
      const guard=part('g'+i,[d.diameter,d.bladeHalf,d.guard],()=>guardPart(d))
      guard.position.set(x,y,z)
    })
    draw()
  }
  function point(x:number,y:number,z:number){
    const p=world(x,y,z).project(camera)
    return {x:(p.x+1)*width/2,y:(1-p.y)*height/2}
  }
  type P=ReturnType<typeof point>
  const coord=({x,y}:P)=>round(x)+','+round(y)
  const path=(p:P[],cls:string,close=false)=>'<path class="'+cls+'" d="M'+p.map(coord).join(' L')+(close?' Z':'')+'"/>'
  function annotate() {
    const r=d.diameter/2, z=d.propZ
    const s:string[]=[]
    if(l.sweeps || l.rotation) f.centers.forEach(([x,y],i)=>{
      const ring=(t:number)=>point(x+r*Math.cos(t),y+r*Math.sin(t),z)
      if(l.sweeps) {
        s.push(path(Array.from({length:100},(_,j)=>ring(tau*j/100)),bad.has(i)?'orbit clash':'orbit',true))
        if(Math.abs(el)<.32)for(const dz of [-d.bladeHalf,d.bladeHalf]){
          s.push(path(Array.from({length:100},(_,j)=>point(x+r*Math.cos(tau*j/100),y+r*Math.sin(tau*j/100),z+dz)),'orbit',true))
        }
      }
      if(l.rotation && Math.abs(el)>.12) {
        const dir=(d.spin==='in'?-1:1)*(i%2?-1:1)
        const t=Math.atan2(y,x)
        const arc=Array.from({length:22},(_,j)=>ring(t+(j-11)*dir*.056))
        const p=arc[21],a=Math.atan2(p.y-arc[20].y,p.x-arc[20].x)
        const arrow=(b:number)=>({x:p.x-10*Math.cos(a+b),y:p.y-10*Math.sin(a+b)})
        s.push(path(arc,'rotation'),path([arrow(.47),p,arrow(-.47)],'rotation'))
      }
    })
    if(l.dimensions) {
      function dimension(a:P,b:P,p:P,q:P,label:string){
        const angle=Math.atan2(q.y-p.y,q.x-p.x), len=Math.hypot(p.x-q.x,p.y-q.y)
        if(len<52) return
        const tick=(c:P,dir:number)=>({x:c.x-dir*Math.sin(angle)*4,y:c.y+dir*Math.cos(angle)*4})
        const mid={x:(p.x+q.x)/2,y:(p.y+q.y)/2}
        if(mid.x<22||mid.x>width-22||mid.y<12||mid.y>height-12)return
        const degrees=angle*180/Math.PI
        const w=label.length*6.8+13
        s.push(path([a,p],'guide'),path([b,q],'guide'),path([p,q],'measure'),path([tick(p,-1),tick(p,1)],'measure'),path([tick(q,-1),tick(q,1)],'measure'))
        s.push('<g transform="translate('+coord(mid)+') rotate('+(degrees+(Math.abs(degrees)>90?180:0))+')"><rect x="'+(-w/2)+'" y="-10" width="'+w+'" height="20" rx="4"/><text text-anchor="middle" y="4">'+label+'</text></g>')
      }
      const a=d.spanX/2,b=d.spanY/2
      const offset=r+Math.max(4,d.guard+2)+f.width*.046
      const u=Math.sin(az)>0?-1:1, v=Math.cos(az)>0?-1:1
      const j=d.layout==='x'?1:0
      if(Math.abs(el)<.22){
        const front=Math.abs(Math.cos(az))>.75
        const start=front?point(-a,v*b*j,z):point(u*a*j,-b,z)
        const end=front?point(a,v*b*j,z):point(u*a*j,b,z)
        const high=point(0,0,f.zmax),low=point(0,0,f.zmin)
        const top=Math.min(start.y,end.y,high.y)-Math.min(35,height*.09)
        dimension(start,end,{x:start.x,y:top},{x:end.x,y:top},(front?d.spanX:d.spanY)+' mm')
        if(Math.abs(el)<.001){
          const x=Math.max(18,width*.045)
          dimension(high,low,{x,y:high.y},{x,y:low.y},round(f.height)+' mm')
        }
      }else{
        dimension(point(-a,v*b*j,z),point(a,v*b*j,z),point(-a,v*(b+offset),z),point(a,v*(b+offset),z),d.spanX+' mm')
        dimension(point(u*a*j,-b,z),point(u*a*j,b,z),point(u*(a+offset),-b,z),point(u*(a+offset),b,z),d.spanY+' mm')
      }
    }
    if(l.balance){
      const center=point(...f.cg,f.cgZ)
      s.push('<g class="cg" transform="translate('+coord(center)+')"><circle r="9"/><path d="M-14,0 L14,0 M0,-14 L0,14"/><text x="12" y="-10">CG</text></g>')
      f.centers.forEach(([x,y],i)=>{
        const p=point(x,y,z)
        s.push('<g class="load" transform="translate('+coord(p)+')"><rect x="-32" y="-11" width="64" height="22" rx="5"/><text y="4" text-anchor="middle">'+round(f.loads[i])+' gf</text></g>')
      })
    }
    // Fixed-size orientation indicator follows the model, including the sign of the front axis.
    const o=point(0,0,0)
    const base={x:43,y:height-43}
    const axis=(x:number,y:number,z:number,label:string,color:string)=>{
      const p=point(x,y,z),k=(camera.right-camera.left)*23/width
      const dx=(p.x-o.x)*k,dy=(p.y-o.y)*k
      if(Math.hypot(dx,dy)<6)return
      s.push('<g style="color:'+color+'"><path stroke="currentColor" stroke-width="1.5" d="M'+coord(base)+'l'+dx+','+dy+'"/><circle fill="currentColor" cx="'+(base.x+dx)+'" cy="'+(base.y+dy)+'" r="2.8"/><text x="'+(base.x+dx*1.45)+'" y="'+(base.y+dy*1.45+3.5)+'" text-anchor="middle" style="fill:currentColor;font-size:10px">'+label+'</text></g>')
    }
    axis(1,0,0,'X','#ef7864');axis(0,1,0,'Y','#71c596');axis(0,0,1,'Z','#6dafff')
    svg.innerHTML=s.join('')
  }
  function draw(){
    if(!width||!height||!d||dead)return
    const ca=Math.cos(az),sa=Math.sin(az),ce=Math.cos(el),se=Math.sin(el)
    camera.position.set(1000*sa*ce,-1000*ca*ce,1000*se)
    camera.lookAt(0,0,0);camera.updateMatrixWorld()
    // Fit the orthographic projection of the four swept volumes and the center stack.
    let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity
    function bounds(x:number,y:number,z:number,rx:number,ry:number){
      const X=x*ca-y*sa,Y=-se*(x*sa+y*ca)+ce*z
      left=Math.min(left,X-rx);right=Math.max(right,X+rx)
      bottom=Math.min(bottom,Y-ry);top=Math.max(top,Y+ry)
    }
    const r=d.diameter/2+(d.guard?d.guard+1:0)
    for(const [x,y] of f.centers){
      bounds(x,y,d.propZ,r,r*Math.abs(se)+(d.bladeHalf+(d.guard?1:0))*Math.abs(ce))
      bounds(x,y,d.propZ-(d.mount==='top'?1:-1)*(d.motorH+d.bladeHalf+.5),d.motorD/2,d.motorD/2*Math.abs(se))
    }
    for(const [x,y] of f.outline)bounds(x,y,d.boardZ,0,d.boardH/2*Math.abs(ce))
    for(const x of [-1,1])for(const y of [-1,1])bounds(x*(d.packRotate?d.packL:d.packW)/2,d.packY+y*(d.packRotate?d.packW:d.packL)/2,d.packZ,0,d.packH/2*Math.abs(ce))
    const vertical=l.dimensions?Math.max(height*.58, Math.min(height*.75,height-138)-Math.abs(se)**6*height*.054):height*.79
    const scale=Math.max((right-left)/(width*.83),(top-bottom)/vertical)/zoom
    const cx=(left+right)/2, cy=(top+bottom)/2
    camera.left=cx-width*scale/2;camera.right=cx+width*scale/2
    camera.bottom=cy-height*scale/2;camera.top=cy+height*scale/2
    camera.updateProjectionMatrix()
    renderer.render(scene,camera);annotate()
  }
  const resize=new ResizeObserver(()=>{
    width=host.clientWidth;height=host.clientHeight
    if(width&&height){renderer.setSize(width,height,false);draw()}
  })
  resize.observe(host)
  const zoomBy=(n:number)=>{zoom=T.MathUtils.clamp(zoom*n,.45,5);draw()}
  const ray=new T.Raycaster()
  const pick=(e:PointerEvent):Pick|undefined=>{
    const b=canvas.getBoundingClientRect()
    ray.setFromCamera(new T.Vector2(2*(e.clientX-b.left)/width-1,1-2*(e.clientY-b.top)/height),camera)
    for(const hit of ray.intersectObject(craft)){
      let o:T.Object3D|null=hit.object
      let hidden=false
      for(let parent=o;parent;parent=parent.parent!)if(!parent.visible){hidden=true;break}
      if(hidden)continue
      while(o&&!o.name)o=o.parent
      if(o && o.name && o.name!=='clearance')return o.name as Pick
    }
  }
  let hoverTimer=0
  function endHover(e:PointerEvent){
    clearTimeout(hoverTimer)
    onHover(e)
  }
  canvas.onpointerleave=endHover
  const pointers=new Map<number,P>()
  let drag=0,pinch=0
  const distance=()=>{const [a,b]=[...pointers.values()];return Math.hypot(a.x-b.x,a.y-b.y)}
  canvas.onpointerdown=e=>{
    endHover(e)
    cancelAnimationFrame(raf);canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
    if(pointers.size===2){pinch=distance();drag=9}else drag=0
  }
  canvas.onpointermove=e=>{
    const prev=pointers.get(e.pointerId)
    if(!prev){
      if(e.pointerType==='mouse'&&!e.buttons){
        endHover(e)
        hoverTimer=window.setTimeout(()=>onHover(e,pick(e)),140)
      }
      return
    }
    const dx=e.clientX-prev.x,dy=e.clientY-prev.y
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
    if(pointers.size===2){const now=distance();if(pinch>0)zoomBy(now/pinch);pinch=now;return}
    drag+=Math.hypot(dx,dy)
    if(drag<4)return
    az-=dx*.009;el=T.MathUtils.clamp(el+dy*.009,-1.5706,1.5706)
    onOrbit();draw()
  }
  canvas.onpointerup=e=>{
    pointers.delete(e.pointerId)
    const part=drag<4&&pick(e)
    if(part)onPick(part)
  }
  canvas.onpointercancel=e=>pointers.delete(e.pointerId)
  canvas.onwheel=e=>{e.preventDefault();zoomBy(Math.exp(-e.deltaY*.0019))}
  canvas.onkeydown=e=>{
    if(e.key.startsWith('Arrow')){
      e.preventDefault();az+=e.key==='ArrowRight'?.15:e.key==='ArrowLeft'?-.15:0
      el=T.MathUtils.clamp(el+(e.key==='ArrowUp'?.15:e.key==='ArrowDown'?-.15:0),-1.57,1.57)
      onOrbit();draw()
    }
  }
  function view(name:View){
    cancelAnimationFrame(raf)
    const [a,b]=gears[name],start=performance.now(),from=az,delta=el,prevZoom=zoom
    const theta=Math.atan2(Math.sin(a-az),Math.cos(a-az))
    const change=(t:number)=>{
      const p=matchMedia('(prefers-reduced-motion: reduce)').matches?1:1-Math.max(0,1-(t-start)/290)**3
      az=from+p*theta;el=delta+(b-delta)*p;zoom=prevZoom+(1-prevZoom)*p;draw()
      if(p<1)raf=requestAnimationFrame(change)
    }
    raf=requestAnimationFrame(change)
  }
  function dispose(){
    dead=true;resize.disconnect();cancelAnimationFrame(raf);clearTimeout(hoverTimer)
    cache.forEach(p=>disposePart(p.obj));envMap.dispose();renderer.dispose();canvas.remove();svg.remove()
  }
  return {setModel,view,zoomBy,dispose}
}
