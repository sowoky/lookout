import {useState,useRef,useEffect,useMemo, type ReactNode} from 'react'
import {createRoot} from 'react-dom/client'
import { ChevronDown, Undo2, Redo2, Download, Upload, Save, Columns2, X, Sun, Moon, CircleHelp, Check, History, FilePlus2, ArrowRight, RefreshCcw, Crosshair, SlidersHorizontal } from 'lucide-react'
import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import './style.css'
import './inspector.css'
import {hint,Tooltips} from './Hints.tsx'
import {clearance,type Pair} from './clearance.ts'
import {Controls, type PartTab} from './Controls.tsx'
import {SizeStudy} from './SizeStudy.tsx'
import {Results,type ResultTab} from './Results.tsx'
import {Viewport} from './Viewport.tsx'
import {useEdits,getSaved,remember} from './history.ts'
import {solve} from './model.ts'
import {boards} from './fit.ts'
import {examples, decode, fields, round, type Saved, type Field} from './choices.ts'
import { type Pick } from './scene.ts'
import {valueText} from './metrics.ts'

function Dialog({title,close,children}:{title:string;close:()=>void;children:ReactNode}){
  const el=useRef<HTMLDialogElement>(null)
  useEffect(()=>{el.current?.showModal()},[])
  return <dialog ref={el} onCancel={close} aria-label={title} onClick={e=>{if(e.target===el.current)close()}}>
    <article><header><h2>{title}</h2><button aria-label="Close" onClick={close}><X size={19}/></button></header>{children}</article>
  </dialog>
}
function download(value:Saved){
  const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}))
  const a=document.createElement('a');a.href=url;a.download=(value.name.replace(/[^\w-]+/g,'-')||'quad')+'.json'
  a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
const requestedPCB=new URLSearchParams(location.search).get('pcb')
const preview=boards.find(b=>b.id===requestedPCB)
function App(){
  const {now,change,replace,undo:back,redo:forward,canUndo,canRedo}=useEdits(preview)
  const {d}=now
  const s=useMemo(()=>solve(d),[d])
  const [saved,setSaved]=useState(()=>getSaved('saved'))
  const starter=examples.find(e=>e.name===now.name)
  const title=starter&&starter.d.diameter!==d.diameter&&!saved.some(e=>e.name===now.name)?
    d.diameter+' mm quad':now.name
  const design={name:title,d}
  const [pinned,setPinned]=useState<Saved|undefined>(()=>getSaved('baseline')[0])
  const base=useMemo(()=>pinned?solve(pinned.d):undefined,[pinned])
  const [dialog,modal]=useState<'save'|'open'|'info'|'compare'|'reset'|'guide'|'settings'|'sizes'|null>(
    new URLSearchParams(location.search).has('sizes')?'sizes':null)
  const [name,setName]=useState('')
  const [error,setError]=useState('')
  const [notice,notify]=useState(preview?'PCB preview · Use Save to keep edits':'')
  const undo=()=>{notify('');back()}
  const redo=()=>{notify('');forward()}
  const [tab,setTab]=useState<PartTab>(preview?'PCB & mass':'Drive')
  const [result,setResult]=useState<ResultTab>('Flight')
  const [pair,selectPair]=useState<Pair>()
  const [diagram,setDiagram]=useState(false)
  const inspection=useMemo(()=>clearance(d,s,pair),[d,s,pair])
  const [field,track]=useState<Field>()
  const [focus,setFocus]=useState<{id:Pick}>()
  const [mobile,section]=useState<'edit'|'results'>('edit')
  const [inch,setInch]=useState(false)
  const [light,theme]=useState(()=>{
    try{return localStorage.getItem('quad-lab.theme')==='light'}catch{return false}
  })
  const [full,setFull]=useState(false)
  const file=useRef<HTMLInputElement>(null)
  const close=()=>{modal(null);setError('')}
  const showSave=()=>{setName(title);modal('save')}
  const results=(v:ResultTab)=>{
    setResult(v);setDiagram(v==='Fit')
    if(v==='Fit')selectPair(undefined)
  }
  const show=(v:ResultTab)=>{results(v);section('results');setFull(false)}
  const choosePair=(p:Pair)=>{selectPair(p);setDiagram(true)}
  function guide(t:PartTab,v:ResultTab,page:'edit'|'results'='edit'){
    close();setFull(false);setFocus(undefined);section(page);setTab(t);results(v)
  }
  const pick=(id:Pick)=>{
    setFull(false);section('edit');setTab(id==='guard'?'Layout':id==='board'?'PCB & mass':'Drive');setFocus({id})
  }
  function useDesign(v:Saved){
    replace(v);guide('Drive','Flight');track(undefined)
  }
  function save(){
    if(!name.trim())return
    const label=name.trim()
    const v={name:label,d}
    const rows=[v,...saved.filter(a=>a.name!==label)]
    if(!remember('saved',rows)){setError('This browser could not save the design. Download a file instead.');return}
    setSaved(rows)
    if(now.name!==label)replace(v)
    close();notify('Design saved on this device')
  }
  function pin(v?:Saved){
    remember('baseline',v?[v]:[]);setPinned(v);close()
    if(v){show('Flight');notify('Baseline pinned. Change any input to compare.')}
  }
  useEffect(()=>{
    if(!preview)remember('workspace',[now])
  },[now])
  useEffect(()=>{
    if(!notice)return
    const t=setTimeout(()=>notify(''),2600)
    return ()=>clearTimeout(t)
  },[notice])
  useEffect(()=>{
    document.documentElement.className=light?'light':''
    try{localStorage.setItem('quad-lab.theme',light?'light':'dark')}catch{/* Preferences are optional. */}
  },[light])
  useEffect(()=>{
    function key(e:KeyboardEvent){
      if(dialog||!(e.ctrlKey||e.metaKey))return
      if(e.key.toLowerCase()==='s'){e.preventDefault();showSave()}
      if((e.target as Element).closest('input,select'))return
      if(e.key.toLowerCase()==='z'){e.preventDefault();if(e.shiftKey)redo();else undo()}
    }
    addEventListener('keydown',key);return ()=>removeEventListener('keydown',key)
  })
  function cards(items:Saved[]){
    return <div className="design-list">{items.map(v=><button key={v.name} onClick={()=>dialog==='compare'?pin(v):useDesign(v)}>
      <span><b>{v.name}</b><small>{v.d.diameter} mm · {v.d.blades} blades · {v.d.capacity} mAh</small></span><ArrowRight size={16}/></button>)}</div>
  }
  return <main className={(full?'full ':'')+'mobile-'+mobile}>
    <Tooltips/>
    <header className="appbar">
      <div className="brand"><img src="/rotor.svg" alt=""/>Quad Lab</div>
      <div className="design-name">
        <button {...hint(title,'Open a saved build or try a starting layout. Import and export design files here.')} onClick={()=>modal('open')} aria-label={'Open designs, current design '+title}>
          <span>{title}</span><ChevronDown size={15}/></button>
      </div>
      <div className="actions">
        <button className="guide-button" aria-label="Build guide" {...hint('Build guide','Start with a working example and follow the checks for parts, fit and flight.')} onClick={()=>modal('guide')}><CircleHelp/><span>Build guide</span></button>
        <button className="settings-button" aria-label="Model settings" {...hint('Model settings','Battery voltage, energy reserve, drive losses, controller tilt and body drag.')} onClick={()=>modal('settings')}><SlidersHorizontal/><span>Model settings</span></button>
        <button {...hint('Undo','Reverse the last change to the design.')} aria-label="Undo" disabled={!canUndo} onClick={undo}><Undo2/></button>
        <button {...hint('Redo','Reapply the last change you undid.')} aria-label="Redo" disabled={!canRedo} onClick={redo}><Redo2/></button>
        <button className="desktop" title="Reset workspace" aria-label="Reset workspace" onClick={()=>modal('reset')}><RefreshCcw/></button>
        <span className="divider desktop"/>
        <button className="desktop" aria-label="Change theme" title="Change theme" onClick={()=>theme(!light)}>{light?<Moon/>:<Sun/>}</button>
        <button aria-label="Compare" className={'outline '+(pinned?'on':'')} {...hint('Compare designs','Pin this quad or another build. See what changes as you try different parts and spacing.')} onClick={()=>modal('compare')}><Columns2/><span>Compare</span></button>
        <button aria-label="Save design" className="primary" {...hint('Save design','Name this version and keep it on this device, or download the inputs as a file.')} onClick={showSave}><Save/><span>Save design</span></button>
      </div>
    </header>
    {pinned&&base&&<div className="compare-line">
      <Columns2 size={15}/><span>Baseline</span><b>{pinned.name}</b><small>{round(base.grams,1)} g · {valueText('flight',base.values.flight)} min</small>
      <button onClick={()=>replace(pinned)} title="Restore baseline">Restore</button>
      <button aria-label="Stop comparing" onClick={()=>pin(undefined)}><X size={15}/></button>
    </div>}
    <div className="workspace">
      <Controls d={d} s={s} onSizes={()=>modal('sizes')} change={(p,key)=>{
          if(key)track(key as Field)
          else if(p.blades!==undefined||p.scalePropMass!==undefined)track(p.diameter?'diameter':'blades')
          else if(p.board)track('boardG')
          else if(p.battery)track('batteryG')
          else if(p.motor)track('kv')
          else track(undefined)
          change(p,key)
        }} tab={tab} setTab={setTab} focus={focus} inch={inch} setInch={setInch}/>
      <Viewport s={s} d={d} choose={pick} show={show} full={full} setFull={setFull} diagram={diagram} inspection={inspection} choosePair={choosePair} hideDiagram={()=>setDiagram(false)}/>
      <nav className="mobile-tabs">
        <button aria-pressed={mobile==='edit'} onClick={()=>section('edit')}>Design</button>
        <button aria-pressed={mobile==='results'} onClick={()=>section('results')}>Results <b>{valueText('flight',s.values.flight)} {isFinite(s.values.flight)?'min':''}</b></button>
      </nav>
      <Results d={d} s={s} base={base} field={field} tab={result} setTab={results} onInfo={()=>modal('info')}
        inspection={inspection} choose={choosePair}/>
    </div>
    {notice&&<div className="toast" role="status"><Check size={15}/>{notice}</div>}
    {dialog==='sizes'&&<Dialog title="How big can we go on 2S?" close={close}>
      <SizeStudy design={d} apply={v=>{useDesign(v);setInch(true);show('Engineering')}}/>
    </Dialog>}
    {dialog==='settings'&&<Dialog title="Model settings" close={close}>
      <form className="settings" onSubmit={e=>{
        e.preventDefault()
        const data=new FormData(e.currentTarget)
        const patch=Object.fromEntries([...data].filter(([key,value])=>Number(value)!==round(d[key as Field],3))
          .map(([key,value])=>[key,Number(value)]))
        change(patch);track(undefined);close()
      }}>
        <p>These assumptions stay with this design. Compare uses each design’s own settings.</p>
        {(['startV','voltage','delivered','reserve','allowance','tilt','dragArea'] as const).map(key=>{
          const [label,unit,min,max,,help]=fields[key]
          return <label key={key}><span>{label}<small>{help}</small></span>
            <input aria-label={label} name={key} type="number" min={min} max={max} step="any" defaultValue={round(d[key],3)} required/>
            <span>{unit}</span>
          </label>
        })}
        <footer><button className="outline" type="button" onClick={close}>Cancel</button><button className="primary">Apply settings</button></footer>
      </form>
    </Dialog>}
    {dialog==='guide'&&<Dialog title="Build your first quad" close={close}>
      <p>Start with the quad on screen. Change one thing at a time and use Undo to go back. Select a step to open its controls.</p>
      <div className="build-steps">
        <button onClick={()=>modal('open')}><span><b>1. Pick a size</b>Choose a starting layout by prop diameter. The full quad needs more room than one prop. Check the footprint under the drawing.</span><ArrowRight/></button>
        <button onClick={()=>guide('Drive','Flight')}><span><b>2. Match the prop, motor and battery</b>Each motor spins one propeller. Start with the motor’s reference prop. The battery powers all four motors and the electronics.</span><ArrowRight/></button>
        <button onClick={()=>guide('PCB & mass','Flight')}><span><b>3. Include what you’ll carry</b>Count the frame, wires, guards and camera. Include the camera’s power draw in Electronics load.</span><ArrowRight/></button>
        <button onClick={()=>guide('Layout','Fit','results')}><span><b>4. Check where the blades pass</b>{s.conflict?'Resolve contact at '+s.gaps[0].name+'.':'Your closest blade gap is '+round(s.values.bladeGap,2)+' mm.'} Inspect the battery, board and neighboring props. Leave room for flex and wires.</span><ArrowRight/></button>
        <button onClick={()=>guide('Drive','Flight','results')}><span><b>5. Check wind tolerance</b>Open Wind tolerance to see which direction and which limit set the steady wind estimate.</span><ArrowRight/></button>
        <button onClick={()=>guide('Drive','Flight','results')}><span><b>6. Compare how it flies</b>Pin the current design with Compare. Change one input and watch what happens to flight time, climb, cruise and handling.</span><ArrowRight/></button>
      </div>
      <p>These are planning estimates. Check installed dimensions, electrical limits and measured thrust before relying on a build.</p>
      <button className="outline" onClick={()=>modal('info')}>Model &amp; sources <ArrowRight/></button>
    </Dialog>}
    {dialog==='info'&&<Dialog title="How the estimates work" close={close}>
      <h4>Start with the constraints</h4>
      <p>Choose the parts and their positions under Design. Check the pack limit under Drive and the ESC rating under PCB &amp; mass. Model settings covers battery reserves, installed losses, tilt and drag.</p>
      <h4>Read a scale</h4>
      <p>Change the inputs on the left to see what the quad can do. On a phone, switch between Design and Results. Open a result for the explanation and a graph. Compare pins the starting values.</p>
      <p>Engineering shows power, current, motor loads and other calculations. A catalog pack changes dimensions, mass and energy together. “pp” means percentage points.</p>
      <h4>Drive data for this combination</h4>
      <p>{s.drive.basis}. <a href={s.drive.source} target="_blank" rel="noreferrer">Reference ↗</a></p>
      {(d.motor==='geprc'||d.motor==='ex1404')&&<p><a href="https://aerosyslab.com/papers/conferences/cox-dantsker-2026-performance-testing-of-small-multi-rotor-uav-propellers.pdf#page=7" target="_blank" rel="noreferrer">Shaft test measurements</a> provide RPM, thrust and torque for the reference blades.</p>}
      {s.drive.warnings.map(t=><p key={t}>{t}</p>)}
      <h4>Pitch and blade count</h4>
      <p>Pitch is travel per turn without slip. The angle shown under Drive is measured at 75% radius. For custom props, Quad Lab scales thrust and shaft power separately using <a href="https://m-selig.ae.illinois.edu/props/volume-2/propDB-volume-2.html#DA4052" target="_blank" rel="noreferrer">Illinois propeller tests</a> on 5″ blades. Blade shape and size affect how well these results transfer.</p>
      <p>Two independent <a href="https://m-selig.ae.illinois.edu/props/volume-2/propDB-volume-2.html#GWS" target="_blank" rel="noreferrer">GWS prop pairs</a> show the uncertainty. At equal lift, changing from 3×2 to 3×3 raised shaft power about 19%. The model predicted 30%. Going from 4×2.5 to 4×4 raised it 49% against a predicted 33%.</p>
      <p>Beyond 0.984 times the diameter, pitch changes use <a href="https://www.apcprop.com/technical-information/performance-data/" target="_blank" rel="noreferrer">APC simulations</a> up to 2.2 times the diameter. Below 0.316, the model reduces lift while retaining blade drag. Only two to four blades have matched tests. The <a href="https://img03.71360.com/w3/5p3560/20251117/50ffa18f7578335345b42f12d991fd78.pdf?dl=1" target="_blank" rel="noreferrer">Gemfan 45 mm pair</a> supplies the estimated mass split between hub and blades. Lock prop mass for a fixed-weight comparison.</p>
      <h4>Geometry and limits</h4>
      <p>The AIO r0.7.2 outline and part locations on both faces come from KiCad. Choose Bottom to see the front face. Blade and motor shapes are illustrations. Clearance checks use the PCB outline at its populated height, the battery body and cylinders for props and motors. Check overhanging parts, connector access, wiring and blade flex separately.</p>
      <p>Center on props in Layout centers the battery and balances the PCB’s front and rear gaps to the prop disks. You can move either part to adjust the motor loads.</p>
      <p>Choose Layers to see swept volumes, rotation or the load at each motor. A negative gap indicates interference. Hiding parts never removes weight or disables checks.</p>
      <p>Gaps shows an overhead view to scale and an enlarged diagram of the closest edges. The side and height scales in the diagram differ. <a href="https://www.mdpi.com/2504-446X/2/4/43" target="_blank" rel="noreferrer">Tests of adjacent rotors</a> found that the effect of spacing on efficiency varied with operating conditions. <a href="https://rpg.ifi.uzh.ch/docs/ICRA21_fabris.pdf#page=2" target="_blank" rel="noreferrer">Obstruction tests</a> show that material below a rotor can reduce thrust. Quad Lab reports geometry only for these effects.</p>
      <h4>Wind, speed and handling</h4>
      <p>The <a href="https://www.mdpi.com/2504-446X/3/4/77" target="_blank" rel="noreferrer">moving rotor model</a> estimates how much torque, speed and drag each prop produces in airflow. Flight limits include pack current, ESC current, motor voltage and controller tilt.</p>
      <p>Body drag uses projected parts at the calculated tilt and <a href="https://ecalc.ch/calcinclude/help/xcoptercalchelp.htm" target="_blank" rel="noreferrer">an assumed drag coefficient of 1.3</a>. Parts can shield one another. Frame, wiring and payload shapes are missing. Quad Lab checks the body silhouette every 5° and solves for steady wind at the widest angle, nose and side. Check gust recovery and sustained power in flight tests.</p>
      <button className="outline" onClick={()=>theme(!light)}>{light?<Moon/>:<Sun/>}Switch to {light?'dark':'light'} theme</button>
    </Dialog>}
    {dialog==='open'&&<Dialog title="Designs" close={close}>
      <div className="file-bar"><button className="outline" onClick={()=>modal('reset')}><FilePlus2/>New design</button>
        <button className="outline" onClick={()=>file.current?.click()}><Upload/>Import JSON</button>
        <button className="outline" onClick={()=>download(design)}><Download/>Export</button></div>
      <input ref={file} type="file" accept=".json,application/json" hidden onChange={async e=>{
        const f=e.currentTarget.files?.[0];if(!f)return
        e.currentTarget.value=''
        try{if(f.size>50000)throw Error(); useDesign(decode(JSON.parse(await f.text())))}
        catch{setError('This file does not contain a supported Quad Lab design.')}
      }}/>
      {error&&<p className="warn">{error}</p>}
      {saved.length>0&&<><h4>Saved on this device</h4>{cards(saved)}</>}
      <h4>Starting layouts</h4>{cards(examples)}
      <p>These 2S examples use planning masses. Change any input. Your last workspace is kept in this browser.</p>
      <button className="text-link" onClick={()=>modal('info')}><CircleHelp size={15}/>How it works & appearance</button>
    </Dialog>}
    {dialog==='save'&&<Dialog title="Save design" close={close}>
      <form onSubmit={e=>{e.preventDefault();save()}}>
        <label htmlFor="design-label">Design name</label>
        <input autoFocus onFocus={e=>e.target.select()} id="design-label" value={name} maxLength={60} onChange={e=>setName(e.target.value)}/>
        <p>Keep this version on this device, or download a JSON file you can reopen in Quad Lab.</p>
        {error&&<p className="warn">{error}</p>}
        <footer><button className="outline" type="button" onClick={()=>download({name:name.trim()||title,d})}><Download/>Download</button>
          <button disabled={!name.trim()} className="primary"><Save/>{saved.some(a=>a.name===name.trim())?'Update saved design':'Save design'}</button></footer>
      </form>
    </Dialog>}
    {dialog==='compare'&&<Dialog title="Compare designs" close={close}>
      <p>Pin a baseline, then change your inputs. Each result shows the difference from that baseline. The tick on each scale marks its original value.</p>
      <button className="primary" onClick={()=>pin(design)}><Crosshair/>Pin current design</button>
      {pinned&&<button className="text-link" onClick={()=>pin(undefined)}>Stop comparing</button>}
      {saved.length>0&&<><h4>Saved designs</h4>{cards(saved)}</>}
      <h4>Starting layouts</h4>{cards(examples)}
    </Dialog>}
    {dialog==='reset'&&<Dialog title="Start from the 55.9 mm quad?" close={close}>
      <p>The current inputs will reset. Your saved designs stay on this device.</p>
      <footer><button type="button" className="outline" onClick={close}>Cancel</button>
        <button className="primary" onClick={()=>{useDesign(examples[0]);pin(undefined)}}><History/>Reset inputs</button></footer>
    </Dialog>}
  </main>
}
createRoot(document.getElementById('root')!).render(<App/>)
