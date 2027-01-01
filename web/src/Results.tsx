import { useMemo, useState, useRef, useEffect, useLayoutEffect } from 'react'
import { ChevronDown, CircleAlert, Info, Timer, Wind, ArrowRight, ArrowUp, Scale, Zap, Gauge, BatteryMedium, Compass, Scan, Move, GaugeCircle, Layers3, CircleDashed } from 'lucide-react'
import type { Design } from './types.ts'
import {rotorName,mm,remainingGap,type Inspection,type Pair} from './clearance.ts'
import {Clearances} from './Clearances.tsx'
import {hint} from './Hints.tsx'
import { solve,type Solution,type Metric } from './model.ts'
import { specs,groups,flightSummary,flightPairs,sensitivity,ranked,factor,difference,valueText,type Trial } from './metrics.ts'
import { payloadLimitG } from './defaults.ts'
import { fields, packChoice, round, vary, type Field } from './choices.ts'
import { bladeAngle, pitchRegion, lastPitch } from './prop.ts'
import { packs } from './drive.ts'
import { Trend } from './Trend.tsx'
import { powerProfile } from './profile.ts'
import { CurrentSummary,FlightPower } from './PowerProfile.tsx'

const icons={flight:Timer,twr:Gauge,hover:Zap,maxCurrent:BatteryMedium,maxEscCurrent:Zap,efficiency:GaugeCircle,mass:Scale,wind:Wind,bladeGap:Scan,energy:BatteryMedium,roll:Compass,turning:CircleDashed,shadow:Layers3}
function bounds(id:Metric,v:number,base?:number,limit=0){
  const [,u,,step]=specs[id], ref=base!==undefined&&isFinite(base)?base:0
  const max=Math.max(1,Math.ceil(Math.max(v,ref,limit)/step))*step
  const min=Math.floor(Math.min(0,v,ref)/step)*step
  const divisor=id==='flight'?60:1
  return {max,min,range:min/divisor+' to '+max/divisor+' '+u}
}
function Range({id,v,base,s,trials,limit}:{id:Metric;v:number;base?:number;s:Solution;trials:Trial[];limit?:number}){
  if(!Number.isFinite(v))return null
  const {min,max,range}=bounds(id,v,base,limit)
  const pos=(n:number)=>(n-min)/(max-min)*100+'%'
  const start=pos(Math.min(v,0)),w=pos(Math.abs(v)+min)
  const ends=directionText(id,s,trials)
  const label='Scale from '+range+'.'+(limit===undefined?'':' The tick marks the '+limit+' A limit.')
  return <div className={'scale '+(v<0?'negative':'')} {...hint(specs[id][0]+' scale',label+ends+(base!==undefined&&isFinite(base)?' The orange line marks your pinned design.':''))} role="img" aria-label={label}>
    <div className="filled" style={{width:w,left:start}}/>
    {limit!==undefined&&v>limit&&<div className="over-limit" style={{left:pos(limit),width:pos(v-limit)}}/>}
    {limit!==undefined&&<i className="budget-tick" style={{left:pos(limit)}}/>}
    {base!==undefined&&isFinite(base)&&<i style={{left:pos(base)}}/>}
  </div>
}
function BatteryComparison({d,s}:{d:Design;s:Solution}){
  const [order,sort]=useState({column:0,reverse:false})
  const rows=useMemo(()=>packs.map(p=>{
    const patch=packChoice(p)
    return {
      name:p.name, grams:p.mass, model:solve({...d,...patch}),
      exact:Object.entries(patch).every(([key,v])=>d[key as keyof Design]===v)
    }
  }),[d])
  const columnValue=({name,grams,model}:typeof rows[number])=>[name,grams,model.gaps[0].gap,model.values.flight][order.column]
  const sorted=rows.toSorted((a,b)=>{
    const x=columnValue(a),y=columnValue(b)
    if(Number.isNaN(x)||Number.isNaN(y))return Number(Number.isNaN(x))-Number(Number.isNaN(y))
    return (order.reverse?-1:1)*(typeof x==='string'?x.localeCompare(String(y)):x-Number(y))
  })
  const titles=['2S pack','Mass','Gap','Time']
  const tips=['Battery model','Installed pack mass','Smallest separation among all modeled parts.','Flight time in minutes and seconds. Contact or a power limit can block the estimate.']
  return <div className="alternatives">
    <table>
      <thead><tr>{titles.map((title,i)=><th key={title} aria-sort={order.column===i?(order.reverse?'descending':'ascending'):'none'}>
        <button {...hint(title,tips[i]+' Select to sort.')} onClick={()=>sort({column:i,reverse:order.column===i?!order.reverse:i===3})}>{title}{order.column===i?(order.reverse?' ↓':' ↑'):''}</button>
      </th>)}</tr></thead>
      <tbody>{sorted.map(({name,grams,model,exact})=>{
        const gap=model.gaps[0].gap
        const change=model.values.flight-s.values.flight
        return <tr key={name} tabIndex={0} className={exact?'active':''} {...hint(name,(exact?'Current selection. ':'')+
          model.gaps[0].name+' · '+mm(gap)+'. '+(model.invalid||('Thrust to weight '+valueText('twr',model.values.twr)+'×.'+(isFinite(change)?' Flight time '+difference('flight',change)+' vs. this build.':''))))}>
          <td>{name}</td><td>{round(grams,2)} g</td>
          <td>{mm(gap)}</td>
          <td className={model.invalid?'warn':''}>{model.conflict?'Contact':valueText('flight',model.values.flight)}</td>
        </tr>
      })}</tbody>
    </table>
    <p>Each pack changes energy, dimensions and mass together. Gap is the smallest separation anywhere. Position, voltage and current limits stay fixed.</p>
  </div>
}
export function status(s:Solution){
  if(s.conflict) return s.gaps[0].name+' contact'
  if(s.invalid)return s.invalid
  if(!s.possible)return 'Hover unavailable at detail voltage'
  return ''
}
function context(id:Metric,s:Solution,d:Design){
  const v=s.values
  switch(id){
    case 'flight':return round(s.plan!.wh,3)+' Wh ÷ '+round(s.averageW,2)+' W × 60 = '+round(v.flight/60,2)+' min'
    case 'twr':return round(s.thrust,1)+' gf ÷ '+round(s.grams,1)+' g. Limited by '+s.limiter.toLowerCase()+'.'
    case 'hover':return round(s.hover,2)+' W drives + '+d.auxW+' W electronics.'
    case 'horizontal':return round(s.maxTilt,1)+'° initial lean, limited by '+(s.maxTilt+1e-6<d.tilt?s.limiter.toLowerCase():'controller tilt')+'.'
    case 'torque':return round(s.grams/4,1)+' gf per motor at '+valueText('rpm',v.rpm)+' rpm. Shaft power is '+round(v.rpm*v.torque*Math.PI/30000,2)+' W per motor.'
    case 'rpm':return round(s.grams/4,1)+' gf per motor at '+valueText('torque',v.torque)+' mN·m of shaft torque.'
    case 'roll':case 'pitchRate':return 'Up to ±10% of average hover thrust per motor. Estimated inertia '+Math.round(id==='roll'?s.f.rollI:s.f.pitchI).toLocaleString('en-US')+' g·mm². The frame mass sits at the center in this estimate.'
    case 'heavy':return s.f.loads.map((t,i)=>rotorName(d,i)+' '+round(t,1)+' gf').join(' · ')
    case 'up':return '9.81 m/s² × ('+round(v.twr,2)+' − 1) before drag or motor delay.'
    case 'headroom':return d.amps+' A pack limit − '+round(v.current,2)+' A hover draw.'
    case 'current':return round(v.hover,2)+' W ÷ '+d.voltage+' V under load.'
    case 'maxCurrent': {
      const {watts,rpm}=s.drive.staticDemand!
      return 'Each motor draws about '+round(watts,2)+' W at '+valueText('rpm',rpm)+' rpm. ('+round(4*watts,2)+' W for four motors + '+d.auxW+' W electronics) ÷ '+d.voltage+' V ≈ '+valueText(id,v.maxCurrent)+' A.'
    }
    case 'maxEscCurrent': {
      const {watts,bus}=s.drive.staticDemand!
      return round(watts,2)+' W per motor ÷ '+round(bus,2)+' V at the ESC. The model allows '+round(d.voltage-bus,2)+' V for wiring loss.'
    }
    case 'efficiency':return round(v.mass,1)+' g ÷ '+round(v.hover,2)+' W in hover.'
    case 'energy':return round(d.capacity/1000,3)+' Ah × 7.4 V × '+round(d.delivered,1)+'% delivered × '+round(100-d.reserve,2)+'% after reserve.'
    case 'load':return 'Ideal hover power floor is '+round(s.induced*s.weight,1)+' W before electrical and aerodynamic losses.'
    case 'balance':return 'X '+round(s.f.cg[0])+' mm, Y '+round(s.f.cg[1])+' mm, Z '+round(s.f.cgZ)+' mm.'
    case 'bladeGap':return s.gaps.find(g=>g.name.startsWith('Propeller /'))?.name
  }
}
type Readings={d:Design;s:Solution;base?:Solution;trials:Trial[];field?:Field}
type Item=Readings&{id:Metric}

function directionText(id:Metric,s:Solution,trials:Trial[]){
  const low=ranked(id,s,trials,-1,1)[0],high=ranked(id,s,trials,1,1)[0]
  if(!low&&!high)return ''
  const [less,more]=id==='flight'?['Shorter','Longer']:
    id==='roll'||id==='pitchRate'?['Slower','Faster']:['Lower','Higher']
  return (low?' '+less+' with '+factor(low)+'.':'')+(high?' '+more+' with '+factor(high)+'.':'')
}
function explanation(id:Metric,s:Solution,trials:Trial[]){
  return specs[id][4]+directionText(id,s,trials)
}

// Reveal the opened reading inside the results pane. Keep its heading visible
// when the explanation is taller than the pane on a phone.
function revealReading(item:HTMLElement){
  const panel=item.closest('.panel-body')
  if(!panel)return
  const bounds=panel.getBoundingClientRect(),rect=item.getBoundingClientRect()
  panel.scrollTop+=Math.min(rect.top-bounds.top,Math.max(0,rect.bottom-bounds.bottom))
}
function useReading(open:boolean){
  const section=useRef<HTMLElement>(null)
  useLayoutEffect(()=>{
    if(open&&section.current)revealReading(section.current)
  },[open])
  return section
}

function Comparison({id,base,v}:{id:Metric;base?:Solution;v:number}){
  if(!base)return null
  const before=base.values[id]
  if(Object.is(v,before))return null
  return <div className="baseline"><span>Baseline {valueText(id,before)} {Number.isFinite(before)?specs[id][1]:''}</span>
    <span>{difference(id,v-before)}</span></div>
}

function Size({s,base}:{s:Solution;base?:Solution}){
  const [open,toggle]=useState(false)
  const v=s.values
  const size=[v.width,v.length,v.height].map(n=>round(n,1)).join(' × ')
  const dimensions:Metric[]=['width','length','height','turning']
  const section=useReading(open)
  return <section className="overall" ref={section}>
    <button className="metric-title" aria-expanded={open} onClick={()=>toggle(!open)}
      {...hint('Overall size','Width × length × height, including propeller circles and guards. Wires, mounts and the final frame can extend beyond these dimensions.')}>
      <span>Overall size</span><b>{size} <small>mm</small></b><ChevronDown className="disclose" size={14}/>
    </button>
    {open&&<div className="size-detail">
      {dimensions.map(id=><div key={id} {...hint(specs[id][0],specs[id][4])}>
        <span>{specs[id][0]}</span><b>{valueText(id,v[id])} mm</b>
        {base&&<small>{difference(id,v[id]-base.values[id])}</small>}
      </div>)}
      <p>Turning diameter is the space the body sweeps as it turns in place. Allow extra room for wires, the frame and drift.</p>
    </div>}
  </section>
}

function MassBudget({d,s}:Readings){
  const delta=d.boardG+1<=fields.boardG[3]?solve({...d,boardG:d.boardG+1}).values.flight-s.values.flight:NaN
  const portions:[string,number,string][]=[
    ['Flight board',d.boardG,'var(--accent)'],['Frame & guards',d.frameG,'#9c92dc'],
    ['Motors & props',4*(d.propG+d.motorG),'#67b0e4'],['Battery',d.batteryG,'var(--gain)'],
    ['Payload',d.payloadG,'#e5bd69'],['Hardware',d.hardwareG,'var(--muted)']
  ]
  return <div className="mass-budget">
    <div className="breakdown" aria-hidden>{portions.map(([name,g,color])=>
       g>0&&<i key={name} style={{flex:g,background:color}}/>)}</div>
    {portions.map(([name,g,color])=><div className="portion" key={name}>
      <i style={{background:color}}/>{name}<b>{round(g)} g</b><span>{round(g/s.grams*100,1)}%</span>
    </div>)}
    {Number.isFinite(delta)&&<p>+1 g on this PCB → {difference('flight',delta)} of flight</p>}
  </div>
}

function AirDetail({id,s,d}:Item){
  if(!s.air)return <p>{s.possible?'The modeled airflow at hover is too high for this blade angle. Try more pitch or fewer blades to estimate speed.':'Speed estimates require enough lift to hover and clearance between the parts.'}</p>
  const {front,side,wind,climb,heading}=s.air
  const p=id==='wind'?wind:id==='climb'?climb:front
  if(!Number.isFinite(p.speed))return <p>Hover is supported. {p.limit} prevents a speed estimate beyond hover.</p>
  return <div className="air-detail">
    {id==='wind'&&(d.dragArea>0?<p>Your body drag area applies in every direction.</p>:<div className="air-pair">
      <span>Head-on <b>{valueText('wind',front.speed)} m/s</b></span>
      <span>Side-on <b>{valueText('wind',side.speed)} m/s</b></span>
      {wind!==front&&wind!==side&&<span>At {heading}° <b>{valueText('wind',wind.speed)} m/s</b></span>}
    </div>)}
    <p><b>{p.limit}</b> sets the estimate{id!=='climb'?' at '+round(p.tilt,1)+'° of lean':''}. {round(p.watts,1)} W total.</p>
    <p>{round(p.body,3)} N of body drag{ id!=='climb'?' and '+round(p.rotors,3)+' N of drag in the rotor plane':''}. {round(p.area*1e4,1)} cm² effective body area{d.dragArea>0&&id!=='climb'?' from your override.':' from the PCB, battery, motors and any guards.'}</p>
    {(p.limit==='Rotor model range'||p.limit==='Bench data range')&&<p className="warn">The data ends here. The physical limit is unknown.</p>}
  </div>
}

function PropComparison({d,s,by}:{d:Design;s:Solution;by:'blades'|'pitch'}){
  const [open,toggle]=useState(true)
  const blades=by==='blades'
  const rows=useMemo(()=>{
    const end=Math.floor(lastPitch(d.diameter)*100)/100
    const pitches=[...new Set([Math.max(.5,Math.min(end-.2,d.pitch-.2)),Math.min(end,d.pitch+.2),d.pitch]
      .map(n=>round(n,3)))].sort((a,b)=>a-b)
    return (blades?[2,3,4,5]:pitches).map(value=>{
      const design=vary(d,by,value)
      const active=d[by]===value
      return {value,active,design,m:active?s:solve(design,true)}
    })
  },[by,d,s,blades])
  const region=pitchRegion(d)
  const includesApc=rows.some(r=>pitchRegion(r.design)==='apc')
  const includesLow=rows.some(r=>pitchRegion(r.design)==='low')
  const title=blades?'Blade comparison':'Pitch comparison'
  return <section className="prop-compare" aria-label={title}>
    <button className="metric-title" aria-expanded={open} onClick={()=>toggle(!open)}>
      <span>{title}</span><small>{blades?d.pitch+' in/turn':d.blades+' blades'}</small><ChevronDown className="disclose" size={14}/>
    </button>
    {open&&<>
      <table aria-label={title}>
        <thead><tr><th>{blades?'Blades':'Pitch'}</th><th>Time</th>
          <th {...hint('Lift','Peak thrust divided by takeoff weight. At 1× all available thrust goes into hovering.')}>Lift</th>
          <th {...hint('Hover torque',specs.torque[4]+' Units are mN·m per motor.')}>Torque</th>
          <th {...hint('Cruise','Estimated forward speed limit in still air.')}>Cruise</th></tr></thead>
        <tbody>{rows.map(({value,active,design,m})=>
          <tr key={value} tabIndex={0} aria-current={active||undefined}
            {...hint(blades?value+' blades':value+' in per turn · '+round(bladeAngle(value,d.diameter),1)+'° at 75% radius',round(design.propG,3)+' g per prop. '+(m.invalid||
              'Hover at '+valueText('rpm',m.values.rpm)+' rpm and '+valueText('torque',m.values.torque)+' mN·m per motor. '+valueText('hover',m.values.hover)+' W total. Lift limited by '+m.limiter.toLowerCase()+'.'))}>
            <td>{value}{blades?value===5?'*':'':'″'}</td>
            <td>{valueText('flight',m.values.flight)}</td>
            <td>{isFinite(m.values.twr)?valueText('twr',m.values.twr)+'×':'—'}</td>
            <td>{valueText('torque',m.values.torque)}</td>
            <td>{isFinite(m.values.cruise)?valueText('cruise',m.values.cruise)+' m/s':'—'}</td>
          </tr>)}</tbody>
      </table>
      {isFinite(s.values.rpm)&&<p className="prop-load">Hover · <b>{valueText('rpm',s.values.rpm)} rpm</b> · <b>{valueText('hover',s.values.hover)} W total</b></p>}
      <p>Torque in mN·m per motor. {blades?'*Five blades are extrapolated.':
        includesApc&&region!=='outside'?'High pitch uses APC simulations.':includesLow?'Low pitch falls below the tested range.':
        region==='outside'?'Reduce pitch to restore estimates.':'Same diameter and mass. Other pitches use scaled prop tests.'}</p>
    </>}
  </section>
}

function PropEvidence({d,s}:{d:Design;s:Solution}){
  const times=useMemo(()=>(['da4002','da4052'] as const).flatMap(pitch=>
    (['da4022','da4052'] as const).map(blades=>solve(d,true,{pitch,blades}).values.flight)),[d])
  const lo=Math.min(...times),hi=Math.max(...times)
  if(s.drive.kind==='curve'||!isFinite(s.values.flight))return null
  return <p className="prop-note">{!isFinite(lo)?'Some test blade shapes exceed a model or drive limit. ':
    hi-lo>=1?'Changing the reference blade shape gives '+valueText('flight',lo)+' to '+valueText('flight',hi)+'. Actual time can fall outside this range. ':''}
    Small differences need a thrust stand check.</p>
}

function Detail({id,...readings}:Item){
  const {s,d,field,trials}=readings
  const [title,,,,help]=specs[id]
  const Icon=icons[id as keyof typeof icons]??Move
  const valid=Number.isFinite(s.values[id])
  const desc=valid?context(id,s,d):''
  return <div className="readout-detail">
    <p className="definition">{help}</p>
    {id==='maxCurrent'&&<p>Duty is the fraction of each switching cycle that the controller applies power. The throttle stick can follow a different curve. Set the pack limit under Drive → Pack details.</p>}
    {id==='maxEscCurrent'&&<p>Set the limit for one ESC under PCB &amp; mass.</p>}
    {id==='flight'&&<PropEvidence d={d} s={s}/>}
    {id==='mass'&&<MassBudget {...readings}/>}
    {['wind','cruise','climb'].includes(id)&&<AirDetail id={id} {...readings}/>}
    {id==='payload'?<>
      <p>{round(s.grams-d.payloadG,2)} g without payload + {round(d.payloadG,2)} g installed = {round(s.grams,2)} g at takeoff.</p>
      <p>The hover limit holds electronics draw fixed and leaves no thrust for maneuvering. Check frame strength separately.</p>
    </>:valid&&<Trend d={d} id={id} field={field} s={s} trials={trials}/>}
    {desc&&<div className="metric-text">
      <h5><Icon size={14}/>{title}</h5>
      <p className="calc">{desc}</p>
    </div>}
  </div>
}

function CurrentLimit({limit,draw}:{limit:number;draw:number}){
  const delta=draw-limit,amount=Math.abs(delta)
  const margin=amount<1e-8?'At limit':(amount<.005?'<0.01':amount.toFixed(2))+' A '+(delta>0?'over':'left')
  return <div className="current-limit"><span>{limit} A limit</span><span className={delta>0?'warn':''}>{margin}</span></div>
}

function MetricRow({id,...readings}:Item){
  const {d,s,base,trials}=readings
  const [open,setOpen]=useState(false)
  const [title,unit]=specs[id],hero=id==='flight',payload=id==='payload'
  const val=s.values[id],start=base?.values[id]
  const ok=Number.isFinite(val)
  const limit=id==='maxCurrent'?d.amps:id==='maxEscCurrent'?d.legAmps:undefined
  const boundary=s.drive.staticDemand?.boundary
  const section=useReading(open)
  return <section ref={section} className={'metric '+(hero?'hero ':'')+(open?'expanded':'')} data-result={id}>
    <button className="metric-title" {...hint(title,explanation(id,s,trials))} aria-expanded={open} onClick={()=>setOpen(!open)}>
      {hero&&<Timer size={17}/>}<span>{title}</span>
      {payload&&<span className="share">{round(d.payloadG,2)} g fitted</span>}
      {limit!==undefined&&<span className="share">90% duty</span>}
      {!hero&&<b className={val<0?'warn':''}>{payload&&val===payloadLimitG?'≥ ':''}{valueText(id,val)}{ok&&<small> {unit}</small>}</b>}
      {hero&&<span className="subtle">Still air · {s.drive.kind==='curve'?'reference':d.blades===5||pitchRegion(d)==='low'?'extrapolated':'modeled'}</span>}
      <ChevronDown size={14} className="disclose"/>
    </button>
    {hero&&<div className="hero-value"><b>{valueText(id,val)}</b><span>{ok?'min : sec':s.invalid||'Unavailable'}</span>
      {ok&&start!==undefined&&isFinite(start)&&<strong>{difference(id,val-start)}</strong>}</div>}
    {!payload&&<Range id={id} v={val} base={start} trials={trials} s={s} limit={limit}/>}
    {limit!==undefined&&ok&&<CurrentLimit draw={val} limit={limit}/>}
    {id==='maxCurrent'&&!ok&&!s.conflict&&s.balanced&&boundary&&boundary!=='duty'&&
      <p className="warn">{boundary==='bench'?'The bench data ends':'The prop reaches the model’s tip speed limit'} before 90% duty. Maximum draw is unknown.</p>}
    {id==='twr'&&Number.isFinite(s.peakCurrent)&&<p className="peak-lift">Peak lift draws <b>{s.peakCurrent.toFixed(2)} A</b> with both limits applied.</p>}
    {!hero&&<Comparison id={id} base={base} v={val}/>}
    {open&&<Detail id={id} {...readings}/>}
  </section>
}

const pairIcons={Climb:ArrowUp,Cruise:ArrowRight,Handling:Compass}
function PerformancePair({pair,...readings}:Readings&{pair:typeof flightPairs[number]}){
  const [open,toggle]=useState<Metric>()
  const {s,base,trials}=readings
  const Icon=pairIcons[pair.title]
  const section=useReading(!!open)
  return <section ref={section} className="performance-pair" aria-label={pair.title}>
    <h4><Icon size={15}/>{pair.title}
      {pair.title==='Handling'&&<span className="turn-space" {...hint('Room to turn in place',specs.turning[4])}>Turn space Ø {round(s.values.turning,1)} mm</span>}
      {pair.title==='Cruise'&&s.air&&<span className="turn-space">{s.air.front.limit==='Controller tilt'?round(s.air.front.tilt,1)+'° tilt limit':s.air.front.limit}</span>}
    </h4>
    <div className="performance-grid">
      {pair.metrics.map((id,i)=>{
        const [title,unit]=specs[id],v=s.values[id],ok=Number.isFinite(v)
        return <div key={id} data-result={id} className={open===id?'expanded':''}>
          <button className="metric-title" aria-expanded={open===id} aria-label={title+', '+(ok?valueText(id,v)+' '+unit:'unavailable')}
            {...hint(title,explanation(id,s,trials))} onClick={()=>toggle(open===id?undefined:id)}>
            <span>{pair.labels[i]}<ChevronDown className="disclose" size={13}/></span>
            <b>{valueText(id,v)}{ok&&<small> {unit}</small>}</b>
          </button>
          <Range id={id} v={v} base={base?.values[id]} s={s} trials={trials}/>
          {base&&!Object.is(v,base.values[id])&&<div className="pair-delta" {...hint('Change from baseline',title+' started at '+valueText(id,base.values[id])+' '+unit+'.')}>{difference(id,v-base.values[id])}</div>}
        </div>
      })}
    </div>
    {open&&<Detail id={open} key={open} {...readings}/>}
  </section>
}

export type ResultTab=keyof typeof groups
type ResultsProps = Omit<Readings,'trials'>&{inspection:Inspection;choose:(pair:Pair)=>void;tab:ResultTab;setTab:(t:ResultTab)=>void;onInfo:()=>void}
const tips={
  Flight:'Size, flight time, payload, efficiency, wind tolerance, climb, cruise and handling.',
  Fit:'Measure the space between blades and other parts. Check movement, airflow and prop size.',
  Engineering:'Check power, current, motor loading, thrust and energy. Compare batteries.'
}
const heads:Record<ResultTab,string>={Flight:'Flight',Fit:'Clearances',Engineering:'Engineering'}
export function Results({d,s,base,tab,setTab,onInfo,field,inspection,choose}:ResultsProps){
  const trials=useMemo(()=>sensitivity(d,field),[d,field])
  const profile=useMemo(()=>powerProfile(d,s),[d,s])
  const readings={s,d,base,trials,field}
  const scroll=useRef<HTMLDivElement>(null)
  useEffect(()=>{if(scroll.current)scroll.current.scrollTop=0},[tab])
  const tight=remainingGap(s.values.bladeGap,d.movement)<=0
  return <aside className="panel results" aria-label="Calculated capabilities">
    <nav className="tabs" aria-label="View results">{(Object.keys(heads) as ResultTab[]).map(t=>
      <button key={t} {...hint(heads[t],tips[t])} onClick={()=>setTab(t)} aria-pressed={tab===t}>{heads[t]}{t==='Fit'&&(s.conflict||tight)&&<i className="alert-dot"/>}</button>)}</nav>
    <div className="panel-body" data-results={tab} ref={scroll}>
      {tab!=='Fit'&&s.invalid&&<div className="trouble">
        <h4><CircleAlert size={17}/>{s.invalid}</h4>
        {s.conflict?<button onClick={()=>setTab('Fit')}>{s.gaps[0].name} <ArrowRight size={15}/></button>:
        <p>{!s.balanced?'The load sits outside the motor pattern.':
          s.invalid==='Outside drive data'?(!Number.isFinite(s.drive.peak)?s.drive.warnings[0]:'A corner falls outside the published thrust range.'):
          'The load exceeds the pack or drive limit at '+d.startV+' V. Check the load and current budgets.'}</p>}
      </div>}
      {tab==='Flight'&&<>
        {tight&&!s.conflict&&<div className="trouble"><button onClick={()=>setTab('Fit')}>Movement could close a blade gap <ArrowRight size={15}/></button></div>}
        <MetricRow id="flight" {...readings}/>
        {profile&&<CurrentSummary d={d} s={s} profile={profile} open={()=>setTab('Engineering')}/>}
        {(field==='pitch'||field==='blades')&&<PropComparison key={field} d={d} s={s} by={field}/>}
        {s.possible&&!s.air&&<div className="trouble">
          <h4><CircleAlert size={17}/>Hover only</h4>
          <p>This blade angle and load fall outside the moving-air model. Wind, cruise and climb speeds are unavailable.</p>
        </div>}
        <Size s={s} base={base}/>
      </>}
      {tab==='Fit'&&<Clearances c={inspection} choose={choose} d={d} s={s}/>}
      {tab==='Engineering'&&profile&&<FlightPower d={d} s={s} profile={profile}/>}
      {tab!=='Fit'&&<p className="point-voltage">Performance at {d.voltage} V under load{!s.possible&&!s.invalid?' · Hover unavailable':''}</p>}
      {tab==='Flight'&&flightSummary.slice(1).map(id=><MetricRow key={id} id={id} {...readings}/>)}
      {tab==='Flight'&&flightPairs.map(pair=><PerformancePair key={pair.title} pair={pair} {...readings}/>)}
      {tab!=='Flight'&&groups[tab].map(id=><MetricRow key={id} id={id} {...readings}/>)}
      {tab==='Engineering'&&<>
        <PropComparison d={d} s={s} by="pitch"/>
        <PropComparison d={d} s={s} by="blades"/>
        <details className="disclosure comparison-table" onToggle={e=>{if(e.currentTarget.open)revealReading(e.currentTarget)}}>
          <summary>Battery comparison<ChevronDown size={14}/></summary>
          <BatteryComparison d={d} s={s}/>
        </details>
      </>}
    </div>
    {tab==='Engineering'&&<button onClick={onInfo} {...hint('Motor and prop data',s.drive.basis+'. '+s.drive.warnings[0])} className="evidence"><Info size={15}/>{s.drive.kind==='curve'?'Reference curve':s.drive.kind==='model'?'Modeled drive':isFinite(s.drive.peak)?'Propulsion proxy':'No matched drive'}<span>How it works</span></button>}
  </aside>
}
