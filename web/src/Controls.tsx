import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import {Help,hint} from './Hints.tsx'
import {BatteryMedium, ChevronDown, CircuitBoard, Crosshair, Gauge, Layers3, RotateCcw, Box, Move, Ruler, Lock, LockOpen, Feather, type LucideIcon} from 'lucide-react'
import { fields,limited,round,packChoice,motorChoice,boardChoice,referenceProp,propChange,scalesMass,type Field } from './choices.ts'
import {motors,packs} from './drive.ts'
import {boards,centerOffsets} from './fit.ts'
import {angleToPitch,bladeAngle,lastPitch} from './prop.ts'
import type {Design} from './types.ts'
import type {Pick} from './scene.ts'
import type {Solution} from './model.ts'
import {ringLimit} from './clearance.ts'

export function PropIcon({size=18}:{size?:number}){
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="2.2"/>{[0,120,240].map(a=><path key={a} transform={'rotate('+a+' 12 12)'} d="M10.6 10.35C9.9 6.5 10.3 1 14.3 1.8C18.8 2.65 15.95 7.5 13.25 10.2"/>)}
  </svg>
}
type Change=(p:Partial<Design>,key?:string)=>void
const Context=createContext<{d:Design; change:Change}>(null!)
function Slider({id,inch=false,compact=false,label,limit,degrees=false,extra}: {id:Field;inch?:boolean;compact?:boolean;label?:string;limit?:number;degrees?:boolean;extra?:ReactNode}){
  const {d,change}=useContext(Context)
  const [name,unit,min,max,step,help]=fields[id]
  const text=label??name
  const [draft,setDraft]=useState<string>()
  const original=useRef(d[id])
  const cancel=useRef(false)
  const val=d[id], u=degrees?'°':inch?'in':id==='pitch'?'in/turn':unit
  const toSlider=(value:number)=>degrees?bladeAngle(value,d.diameter):value
  const [low,high,selected]=[min,max,val].map(toSlider)
  const pos=(value:number)=>(toSlider(value)-low)/(high-low)*100+'%'
  const display=degrees?round(selected,2):inch?round(val/25.4,2):round(val,3)
  const set=(n:number)=>change({[id]:limited(id,n)},id)
  const setAngle=(angle:number)=>set(angleToPitch(Math.min(high,Math.max(low,angle)),d.diameter))
  const parse=(v:string)=>{
    const n=Number(v.replace(',','.'))
    if(degrees)return n<low?min-1:n>high?max+1:angleToPitch(n,d.diameter)
    return inch?round(n*25.4,1):n
  }
  const commit=(v:string)=>{
    if(v.trim() && isFinite(parse(v))&&Number(v.replace(',','.'))!==display)set(parse(v))
    setDraft(undefined)
  }
  return <div className={'field'+(compact?' compact':'')} data-control={id}>
    <div className="field-head"><label {...hint(text,help)} htmlFor={'num-'+id}>{text}</label><Help label={text}>{help}</Help>{extra}
      <div className="number">
        <input type="text" inputMode="decimal" id={'num-'+id} aria-label={text} value={draft??display}
          onFocus={e=>{original.current=val;cancel.current=false;e.target.select()}}
          onBlur={e=>{if(draft!==undefined&&!cancel.current)commit(e.target.value)}}
          onChange={e=>{const v=e.target.value;setDraft(v);const n=parse(v);if(v.trim()&&Number.isFinite(n)&&n>=min&&n<=max)set(n)}}
          onKeyDown={e=>{
            if(e.key==='Enter')e.currentTarget.blur()
            if(e.key==='Escape'){cancel.current=true;setDraft(undefined);set(original.current);e.currentTarget.blur()}
            if(['ArrowDown','ArrowUp'].includes(e.key)){
              e.preventDefault();setDraft(undefined)
              const delta=(e.shiftKey?10:1)*(e.key==='ArrowUp'?1:-1)
              if(degrees)setAngle(display+.1*delta)
              else set(val+step*delta)
            }
          }}/>
        <span>{u}</span>
      </div>
    </div>
    {!compact&&<div className="slider-track"><input type="range" aria-label={text+' slider'} aria-valuetext={display+' '+u} min={low} max={high} step={degrees?'any':step} value={selected}
       style={{'--fill':pos(val)} as React.CSSProperties}
       onKeyDown={e=>{
          if(!degrees||!['ArrowDown','ArrowUp','ArrowLeft','ArrowRight'].includes(e.key))return
          e.preventDefault()
          setAngle(display+(e.shiftKey?1:.1)*(['ArrowUp','ArrowRight'].includes(e.key)?1:-1))
       }}
       onChange={e=>(degrees?setAngle:set)(e.currentTarget.valueAsNumber)}/>
       {limit!==undefined&&limit>min&&limit<max&&<i className="limit-pin" style={{left:pos(limit)}}/>}
    </div>}
  </div>
}
function Pitch({d}:{d:Design}){
  const [degrees,switchUnits]=useState(false)
  const end=lastPitch(d.diameter)
  return <>
    <Slider id="pitch" label={degrees?'Blade angle':'Pitch'} degrees={degrees} limit={end}/>
    <button className="pitch-units" onClick={()=>switchUnits(!degrees)}
      aria-label={degrees?'Edit pitch in inches per turn':'Edit blade angle at 75% radius'}
      {...hint('Pitch units','The same pitch gives a steeper angle near the hub. Select to edit '+(degrees?'travel per turn in inches.':'the angle at 75% of the blade radius.'))}>
      {degrees?round(d.pitch,3)+' in per turn':round(bladeAngle(d.pitch,d.diameter),1)+'° at 75% radius'} <span>Switch units</span>
    </button>
    {end<6&&<small className={'pitch-bound '+(d.pitch>end?'warn':'')}>Prop data through {degrees?Math.floor(bladeAngle(end,d.diameter)*100)/100+'°':Math.floor(end*100)/100+' in/turn'}</small>}
  </>
}
function Toggle<T extends string|number>({label,options,value,onChange,help}:{label:string;options:[T,string][];value:T;onChange:(t:T)=>void;help?:string}){
  return <div className="toggle-field"><span {...help&&hint(label,help)}>{label}{help&&<Help label={label}>{help}</Help>}</span>
    <div className="switcher" role="group" aria-label={label}>{options.map(([id,s])=><button key={id} aria-pressed={id===value} onClick={()=>onChange(id)}>{s}</button>)}</div></div>
}
const selectionTips:Record<string,string>={
  'Motor model':'Pick the motor that spins each propeller. This loads its mass, size and speed rating. Use the reference prop below to try the matching blade set.',
  'Battery model':'A 2S battery has two cells in series. Choosing a pack changes size, mass and energy together. Check its current rating under Pack details.',
}
function Select({label,value,list,onChange}:{label:string;value:string;list:[string,string][];onChange:(v:string)=>void}){
  return <div className="select" {...hint(label,selectionTips[label])}><select aria-label={label} value={value} onChange={e=>onChange(e.target.value)}>
    {list.map(([key,name])=><option key={key} value={key}>{name}</option>)}</select><ChevronDown size={15}/></div>
}
function Section({name,icon:Icon,extra,children,part}:{name:string;icon:LucideIcon|typeof PropIcon;extra?:ReactNode;children:ReactNode;part?:string}){
  return <section className="controls-section" data-part={part}>
    <div className="section-h"><Icon size={17}/><h3>{name}</h3>{extra}</div>
    {children}</section>
}
function More({label,children}:{label:string,children:ReactNode}){
  return <details className="more"><summary>{label}<ChevronDown size={13}/></summary><div>{children}</div></details>
}
function dataLink(href:string){return <a href={href} target="_blank" rel="noreferrer">Source ↗</a>}
export const partTabs=['Drive','PCB & mass','Layout'] as const
const tabTips={
  Drive:'Choose the propellers, motors and battery. Match a motor to its reference prop for the closest available data.',
  'PCB & mass':'Set board mass, height and ESC current limit. Budget the frame, wiring, camera and other equipment.',
  Layout:'Space the motors and position the parts. Check the nearest approach of each blade in Clearances.',
}
export type PartTab=typeof partTabs[number]
type Props={d:Design;s:Solution;change:Change;tab:PartTab;setTab:(s:PartTab)=>void;focus?:{id:Pick};inch:boolean;setInch:(n:boolean)=>void;onSizes:()=>void}
export function Controls({d,s,change,tab,setTab,focus,inch,setInch,onSizes}:Props) {
  const scroll=useRef<HTMLDivElement>(null)
  useEffect(()=>{if(scroll.current) scroll.current.scrollTop=0},[tab])
  useEffect(()=>{
    const el=focus&&scroll.current?.querySelector<HTMLElement>('[data-part="'+focus.id+'"]')
    if(el){
      scroll.current!.scrollTo({top:el.offsetTop,behavior:'smooth'})
      el.animate([{background:'var(--accentWash)'},{background:'transparent'}],{duration:1100})
    }
  },[focus])
  const m=motors.find(a=>a.id===d.motor)!,p=packs.find(a=>a.id===d.battery)!
  const aio=boards[0],custom=d.board==='custom'
  const rotorLayout=aio.rotorLayout
  const center=tab==='Layout'?centerOffsets(d):null
  const mDirty=Object.entries(motorChoice(m)).some(([k,v])=>d[k as keyof Design]!==v)
  const pDirty=Object.entries(packChoice(p)).some(([k,v])=>d[k as keyof Design]!==v)
  const differs=d.diameter!==m.prop||d.pitch!==m.pitch||d.blades!==m.blades||round(d.propG,3)!==m.propG
  const LockIcon=d.scalePropMass?LockOpen:Lock
  return <Context.Provider value={{d,change}}><aside className="panel controls" aria-label="Design decisions">
    <nav className="tabs" aria-label="Edit design">{partTabs.map(a=><button key={a} {...hint(a,tabTips[a])} onClick={()=>setTab(a)} aria-pressed={a===tab}>{a}</button>)}</nav>
    <div className="panel-body" ref={scroll}>
    {tab==='Drive'?<>
      <Section part="prop" name="Propellers" icon={PropIcon} extra={<button className="micro" {...hint('Diameter units','Switch between inches and millimeters. Measure from tip to tip across the shaft.')} onClick={()=>setInch(!inch)} aria-label="Switch diameter units">{inch?round(d.diameter,1)+' mm':round(d.diameter/25.4,2)+' in'}</button>}>
        <Slider id="diameter" inch={inch} limit={Math.min(s.contact.diameter,ringLimit(d,s)?.diameter??Infinity)}/>
        <button className="size-open" onClick={onSizes}><Ruler size={15}/>Compare 6–10″ props</button>
        <Pitch d={d}/>
        <Toggle label="Blades" options={[[2,'2'],[3,'3'],[4,'4'],[5,'5']]} value={d.blades} onChange={blades=>change(propChange(d,blades))} help={fields.blades[5]}/>
        <Slider id="propG" compact extra={<button className="mass-lock" aria-pressed={!d.scalePropMass} aria-label="Lock prop mass"
          {...hint('Lock prop mass',d.scalePropMass?'Changing blade count scales the estimated blade mass and keeps the hub fixed. Select to hold the entire prop mass fixed.':'Prop mass stays fixed. Unlock to scale mass with blade count.')}
          onClick={()=>change({scalePropMass:!d.scalePropMass})}><LockIcon size={14}/></button>}/>
        <small className="mass-mode">{!d.scalePropMass?'Mass locked across blade counts':scalesMass(d)?
          'Mass scales with blade count':'Fixed mass. Scaling 2–5 blades would leave the 0.1–20 g range.'}</small>
      </Section>
      <Section name="Motors" icon={Gauge} part="motor" extra={<small>× 4</small>}>
        <Select label="Motor model" value={d.motor} list={motors.map(v=>[v.id,v.name])} onChange={s=>change(motorChoice(motors.find(v=>v.id===s)!))}/>
        <Slider id="kv" compact/><Slider id="motorG" compact/>
        {differs&&<button className="text-link" onClick={()=>change(referenceProp(m))}><RotateCcw size={13}/>Use {m.prop} mm reference prop</button>}
        <More label={mDirty?'Modified motor · details':'Motor details'}>
          <Slider id="motorD" compact/><Slider id="motorH" compact/>
          <p>{m.notes} {dataLink(m.source)}</p>
          {mDirty&&<button className="text-link" onClick={()=>change(motorChoice(m))}>Restore motor specs</button>}
        </More>
      </Section>
      <Section name="Battery" icon={BatteryMedium} part="battery" extra={<small>2S</small>}>
        <Select label="Battery model" value={d.battery} list={packs.map(v=>[v.id,v.name+' · '+v.mass+' g'])} onChange={s=>change(packChoice(packs.find(v=>v.id===s)!))}/>
        <Slider id="capacity" compact/><Slider id="batteryG" compact/>
        <More label={pDirty?'Modified pack · details':'Pack details'}>
          <Slider id="packW" compact/><Slider id="packL" compact/><Slider id="packH" compact/><Slider id="amps" compact/>
          <p>{p.notes} {dataLink(p.source)}</p>
          {pDirty&&<button className="text-link" onClick={()=>change(packChoice(p))}>Restore pack specs</button>}
        </More>
      </Section>
    </>:tab==='PCB & mass'?<>
      <Section name={custom?'Custom PCB':`${aio.name} · ${aio.width} × ${aio.length} mm`} part="board" icon={CircuitBoard}>
        <Slider id="boardG"/><Slider id="legAmps" compact/>
        {custom&&<><Slider id="boardW"/><Slider id="boardL"/></>}<Slider id="boardH" compact/>
        {custom?<><p>Width and length change the outline. Enter the new mass separately.</p>
          <button className="text-link" onClick={()=>change(boardChoice(aio))}>Use {aio.name}</button>
        </>:<>
          <p>The assembled board is about 9.6 mm tall. With the 45 mm preset, the microSD overlaps one prop disk by 2.1 mm in top view. Check the card’s vertical clearance separately.</p>
          {rotorLayout&&<button className="text-link" onClick={()=>change({...rotorLayout,layout:'x',boardRotate:false,packY:0})}
            {...hint('Align the scallops','Set the X layout, prop diameter and motor spacing. Align the PCB with the four prop arcs and center the battery. Keep the motor, prop pitch, blade count and prop mass.')}>
            <Crosshair size={13}/>Fit {rotorLayout.diameter} mm props at {rotorLayout.spanX}{rotorLayout.spanX!==rotorLayout.spanY&&' × '+rotorLayout.spanY} mm spacing
          </button>}
        </>}
      </Section>
      <Section name="Structure & payload" icon={Feather}>
        <Slider id="frameG"/><Slider id="hardwareG"/><Slider id="payloadG"/><Slider id="auxW" compact/>
        <p>The frame stays in the weight budget. Changing spacing or guards leaves this estimate fixed.</p>
      </Section>
    </>:<>
      <Section name="Motor spacing" icon={Move}>
        <Toggle label="Pattern" options={[['x','X'],['plus','+']]} value={d.layout} onChange={layout=>change({layout})} help="X puts a motor at each corner. Plus puts one on each axis. The spacing is the full width and length between motor centers."/>
        <Slider id="spanX"/><Slider id="spanY"/>
        {center&&(d.boardY!==center.boardY||d.packY!==center.packY)&&<button className="text-link" onClick={()=>change(center)}
          {...hint('Center on props','Reset the PCB and battery offsets for this motor pattern. Keep their heights and rotations.')}>
          <Crosshair size={13}/>Center on props
        </button>}
        <p>More spacing gives the motors leverage but moves mass farther from the center. See Handling under Flight.</p>
      </Section>
      <Section name="Propeller position" icon={PropIcon}>
        <Toggle label="Mount" options={[['top','Above'],['bottom','Below']]} value={d.mount} onChange={mount=>change({mount})} help="Mount the prop above or below the motor. This holds the prop plane fixed and moves the motor. Set plane height separately."/>
        <Toggle label={d.layout==='x'?'Front pair':'Front motor'} options={d.layout==='x'?[['in','Inward'],['out','Outward']]:[['in','CCW'],['out','CW']]} value={d.spin} onChange={spin=>change({spin})} help="Directions are viewed from above. Neighboring motors alternate. Reversing them changes where debris and wake go. The symmetric thrust model gives the same lift."/>
        <Slider id="propZ"/><Slider id="bladeHalf"/>
        <Slider id="movement" limit={s.values.bladeGap}/>
        <p>Clearances shows how much space remains if the parts move toward each other.</p>
      </Section>
      <Section name="Guard rings" icon={Ruler} part="guard">
        <Slider id="guard"/>
        <p>{d.guard?'1 mm wall. Include ring mass in the frame budget.':'Set a nonzero gap to add 1 mm guard rings.'}</p>
      </Section>
      <Section name="Battery position" icon={BatteryMedium}>
        <Toggle label="Long axis" options={[[0,'Along'],[1,'Across']]} value={+d.packRotate} onChange={n=>change({packRotate:!!n})} help="Along runs the battery length from nose to tail. Across turns the pack 90° around its center. Watch the gap to the blade tips."/>
        <Slider id="packY"/><Slider id="packZ"/>
      </Section>
      <Section name="Board position" icon={Layers3}>
        <Toggle label="Rotation" options={[[0,'0°'],[1,'90°']]} value={+d.boardRotate} onChange={n=>change({boardRotate:!!n})} help="A quarter turn can move a wide corner away from one prop and into another. Check the gaps and leave space for connectors."/>
        <Slider id="boardY"/><Slider id="boardZ"/>
      </Section>
      <Section name="Payload" icon={Box}><Slider id="payloadY"/><p>Offsets are measured from the center of the motor pattern. Forward is negative, up is positive.</p></Section>
    </>}
    </div>
  </aside></Context.Provider>
}
