import { useState, useLayoutEffect, useRef, useCallback, useEffect } from 'react'
import { Rotate3D, Scan, ZoomIn, ZoomOut, Layers2, Check, TriangleAlert, ArrowRight, Mouse, Maximize2, Minimize2 } from 'lucide-react'
import { createScene, type Layers, type Pick, type View, layerDefaults } from './scene.ts'
import { type Solution } from './model.ts'
import { type Design } from './types.ts'
import { round } from './choices.ts'
import { status } from './Results.tsx'
import type {ResultTab} from './Results.tsx'
import {GapView} from './GapView.tsx'
import {hint} from './Hints.tsx'
import {type Inspection,type Pair,mm} from './clearance.ts'

const views:Record<View,string>={Orbit:'3D',Top:'Top',Bottom:'Bottom',Front:'Front',Side:'Side'}
const layerNames:Record<keyof Layers,string>={
  dimensions:'Motor spacing',sweeps:'Swept volumes',balance:'Center of mass & thrust',
  rotation:'Spin directions',props:'Blades',board:'Flight board',battery:'Battery'
}
const viewTips:Record<View,string>={Orbit:'Drag the quad to turn it. Hover over a part to identify it or select it to edit.',Top:'Look down at the circles swept by the props. Use Gaps to measure their separation.',Bottom:'Look up at the front face of the PCB, including the radio and USB-C socket.',Front:'Look at the quad head-on to compare component heights.',Side:'Check whether the battery and board sit above or below the blade path.'}
const layerTips:Record<keyof Layers,string>={
  dimensions:'Distance between the outer motor shafts. Prop tips and guard rings extend beyond these lines.',
  sweeps:'The space a blade occupies as it spins, with the half-depth you set in Layout.',
  balance:'The center of mass is where the quad balances. Each label is the lift that motor must supply to hover, in grams of force.',
  rotation:'Arrows show which way each motor turns from above. Adjacent motors alternate directions.',
  props:'Hide the illustrated blades to inspect the parts underneath.',board:'Show or hide the flight controller and electronics.',battery:'Show or hide the battery and its illustrated leads.'
}
type Props={s:Solution;d:Design;choose:(p:Pick)=>void;show:(t:ResultTab)=>void;full:boolean;setFull:(v:boolean)=>void;inspection:Inspection;diagram:boolean;hideDiagram:()=>void;choosePair:(p:Pair)=>void}
export function Viewport({s,d,choose,show,full,setFull,inspection,diagram,hideDiagram,choosePair}:Props){
  const [view,setView]=useState<View>('Orbit')
  const [layers,setLayers]=useState<Layers>(layerDefaults)
  const spin=useRef(d.spin)
  useEffect(()=>{
    if(spin.current!==d.spin)setLayers(prev=>({...prev,rotation:true}))
    spin.current=d.spin
  },[d.spin])
  const [failed,setFailed]=useState(false)
  const [open,setOpen]=useState(false)
  const scene=useRef<ReturnType<typeof createScene>|null>(null)
  const mount=useRef<HTMLDivElement>(null)
  const menu=useRef<HTMLDivElement>(null)
  const action=useRef(choose);action.current=choose
  const parts=useRef<Record<Pick,[string,string]>>(null!)
  parts.current={
    prop:['Propeller · '+mm(d.diameter),'Each of the four props spins to create lift. Try a different diameter, pitch or blade count.'],
    motor:['Motor · '+d.kv.toLocaleString('en-US')+' KV','This spins the prop. The KV rating gives unloaded revolutions per minute per volt.'],
    board:['Flight board · '+round(d.boardG,2)+' g','This board controls the motors. Compare board shapes and the area they occupy under each prop.'],
    battery:['Battery · '+d.capacity+' mAh','The two-cell pack supplies the motors and electronics. Its position changes the load on each motor.'],
    guard:['Guard · '+mm(d.guard)+' tip gap','This ring surrounds the blade tips. Check its distance from the other rings as well.']
  }
  useLayoutEffect(()=>{
    try{
      scene.current=createScene(mount.current!,()=>setView('Orbit'),id=>action.current(id),(e,part)=>{
        const [title,body]=part?parts.current[part]:['','']
        document.dispatchEvent(new CustomEvent('quad-part',{detail:part&&{el:mount.current,title,body:body+' Click to edit.',point:{x:e.clientX,y:e.clientY}}}))
      })
    }catch(e){console.error(e);setFailed(true)}
    return ()=>scene.current?.dispose()
  },[])
  useLayoutEffect(()=>{scene.current?.setModel(d,s.f,layers)},[d,s,layers])
  useEffect(()=>{
    function hide(e:Event){if(!menu.current?.contains(e.target as Node))setOpen(false)}
    function escape(e:KeyboardEvent){if(e.key==='Escape'){setOpen(false);setFull(false)}}
    document.addEventListener('pointerdown',hide);document.addEventListener('keydown',escape)
    return ()=>{document.removeEventListener('pointerdown',hide);document.removeEventListener('keydown',escape)}
  },[setFull])
  const changeView=useCallback((v:View)=>{setView(v);scene.current?.view(v)},[])
  const msg=status(s)
  return <section className="viewport" aria-label="3D layout">
    <div className={'stage '+(diagram?'diagram':'')}>
      <div className="render" ref={mount} hidden={diagram}/>
      {diagram&&<GapView d={d} s={s} c={inspection} choose={choosePair}/>}
      {failed&&!diagram&&<div className="fallback">3D needs WebGL 2 in this browser. Calculations and the Gaps view are still available.</div>}
      <div className="view-tools">
        <div className="viewer-tabs">{(Object.keys(views) as View[]).map(v=><button key={v} {...hint(views[v]+' view',viewTips[v])} onClick={()=>{hideDiagram();changeView(v)}} aria-pressed={!diagram&&view===v}>{v==='Orbit'&&<Rotate3D size={15}/>}{views[v]}</button>)}
          <button {...hint('Propeller gaps','Inspect the tightest blade gap with a top view and an enlarged side diagram.')} onClick={()=>show('Fit')} aria-pressed={diagram}>Gaps</button>
        </div>
        {diagram?<button className="viewport-button" aria-label={full?'Exit full view':'Expand viewport'} onClick={()=>setFull(!full)}>{full?<Minimize2 size={16}/>:<Maximize2 size={16}/>}</button>:<div ref={menu} className="layers">
          <button {...hint('Layers','See the space each blade sweeps, spin directions and the lift each motor must provide.')} onClick={()=>setOpen(!open)} aria-expanded={open} aria-label="Layers" className="viewport-button"><Layers2 size={16}/><span>Layers</span></button>
          {open&&<div className="popup">{(Object.keys(layerNames) as (keyof Layers)[]).map(k=>
            <button key={k} {...hint(layerNames[k],layerTips[k])} role="menuitemcheckbox" aria-checked={layers[k]} onClick={()=>setLayers(prev=>({...prev,[k]:!prev[k]}))}>
              <i>{layers[k]&&<Check size={13}/>}</i>{layerNames[k]}</button>)}
            <small>Visibility only. Hidden parts stay in the calculations.</small></div>}
        </div>}
      </div>
      {!diagram&&<><div className="camera-tools">
        <button title={full?'Exit full view':'Expand viewport'} aria-label={full?'Exit full view':'Expand viewport'} onClick={()=>setFull(!full)}>{full?<Minimize2/>:<Maximize2/>}</button>
        <button title="Zoom in" aria-label="Zoom in" onClick={()=>scene.current?.zoomBy(1.2)}><ZoomIn/></button>
        <button title="Zoom out" aria-label="Zoom out" onClick={()=>scene.current?.zoomBy(1/1.2)}><ZoomOut/></button>
        <button title="Reset camera" aria-label="Reset camera" onClick={()=>changeView('Orbit')}><Scan/></button>
      </div>
      {msg?<button className="view-alert" onClick={()=>show(s.conflict?'Fit':'Flight')}><TriangleAlert size={15}/>{msg}<ArrowRight size={15}/></button>:
      <div className="instruction"><Mouse size={14}/>Drag to orbit <i/> Scroll to zoom</div>}
      </>}
    </div>
    <div className="status-line">
      <button {...hint('Takeoff mass','Includes all four motors and props, the battery, electronics, frame and payload. Select to check available flight time.')} onClick={()=>show('Flight')}><span>Takeoff mass</span><b>{s.grams.toFixed(1)} <small>g</small></b></button>
      <button {...hint('Footprint','Width × length across the modeled parts, including any guard rings. Select to check gaps.')} onClick={()=>show('Fit')}><span>Footprint</span><b>{round(s.f.width,1)} × {round(s.f.length,1)} <small>mm</small></b></button>
      <button {...hint(s.gaps[0].name,'Smallest gap across all part pairs. Zero means contact. Select to view blade clearances and the full list.')} className={s.conflict?'warn':''} onClick={()=>show('Fit')}><span>{s.conflict?'Contact':'Closest gap'}</span><b>{s.gaps[0].gap.toFixed(2)} <small>mm</small></b></button>
    </div>
  </section>
}
