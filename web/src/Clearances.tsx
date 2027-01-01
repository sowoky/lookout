import {type SyntheticEvent} from 'react'
import {ChevronDown,TriangleAlert,ArrowRight,MoveHorizontal,MoveVertical,ScanLine} from 'lucide-react'
import {round} from './choices.ts'
import {type Design} from './types.ts'
import {solve,type Solution} from './model.ts'
import {explanation,isBlade,mm,rotorName,signed,targets,ringLimit,remainingGap,type Pair,type Inspection} from './clearance.ts'
import {Help,hint} from './Hints.tsx'

const axisTips={
  Sideways:'Look down on the quad. A minus sign means that the outlines overlap from above. A positive distance leaves space between their edges.',
  Vertical:'Look from the side. A minus sign means their height ranges overlap. A positive distance lets one part pass over the other.',
  '3D gap':'The shortest open space between the two parts. With two positive gaps, square each, add them and take the square root. If neither is positive the parts touch or intersect.'
}
function reveal(e:SyntheticEvent<HTMLDetailsElement>){
  if(e.currentTarget.open)e.currentTarget.scrollIntoView({block:'nearest'})
}
function Axes({c}:{c:Inspection}){
  const values=[c.side,c.vertical,c.g.gap]
  return <div className="axes">{(Object.keys(axisTips) as (keyof typeof axisTips)[]).map((title,i)=>
    <button key={title} {...hint(title,axisTips[title])}>
      <span>{i===0?<MoveHorizontal size={13}/>:i===1?<MoveVertical size={13}/>:<ScanLine size={13}/>}{title}</span>
      <b className={i===2&&values[i]<=0?'warn':values[i]>0?'positive':''}>{signed(values[i])}</b>
    </button>)}</div>
}
function Movement({gap,movement}:{gap:number;movement:number}){
  const remaining=remainingGap(gap,movement)
  return <div className="movement">
    <div {...hint('Room for movement','This is the shortest gap minus the extra movement under Layout. It covers motion toward the blade from flex, vibration and mounting error.')}>
      <span>Room after movement</span><strong className={remaining>0?'positive':'warn'}>{mm(remaining)}</strong>
    </div>
    <div className="gap-budget" role="img" aria-label={mm(movement)+' allowed out of '+mm(gap)}>
      <i style={{width:Math.min(100,100*movement/gap)+'%'}}/>
    </div>
    <p>{remaining>0?mm(gap)+' gap − '+mm(movement)+' allowed for flex and vibration.':
      remaining===0?'The parts could touch at this much movement.':'The movement allowance exceeds the gap by '+mm(-remaining)+'.'}</p>
  </div>
}

const coverText=(v:number)=>v>0&&v<.00005?'<0.01%':round(v*100,2)+'%'
function Airflow({c,d,s}:{c:Inspection;d:Design;s:Solution}){
  const tip=s.values.rotorGap
  const msg=c.cover!==undefined?
    (c.cover>0?'The '+c.name.toLowerCase()+' covers '+coverText(c.cover)+' of one prop circle at most. This is area in the airflow. Thrust loss can differ.':
    'The '+c.name.toLowerCase()+' stays outside all four prop circles.'):
    c.g.name==='Propeller / propeller'?
      'The tip gap is '+round(100*tip/d.diameter,1)+'% of the prop diameter. Closer props can disturb each other’s airflow.':
    c.g.name==='Propeller / guard'?'Air can flow between the tip and ring. The effect depends on the ring shape, height and gap.':
    'The motor body can sit in air moving through the neighboring prop, even if they clear vertically.'
  const cost=d.allowance>0?solve({...d,allowance:0},true).values.flight-s.values.flight:0
  return <section className="airflow">
    <h4>Airflow &amp; flight time <Help label="Airflow losses">Coverage measures the area inside the prop circle when seen from above. Determining how much power it costs takes measurements at the same lift with and without the obstruction.</Help></h4>
    <p className="meaning">{msg}</p>
    <p>Gap size alone can’t predict the power loss. The model makes no automatic deduction for it.</p>
    {Number.isFinite(cost)&&<p>{d.allowance>0?
      'The '+d.allowance+'% allowance for installation losses and maneuvering costs '+round(cost,1)+' seconds of flight time.':
      'The flight estimate includes no allowance for installation losses or maneuvering.'}</p>}
  </section>
}

export function Clearances({c,choose,d,s}:{c:Inspection;choose:(p:Pair)=>void;d:Design;s:Solution}){
  const {g,pairs,location}=c
  const clashes=s.gaps.filter(g=>g.gap<=0)
  const contact=s.contact,ring=ringLimit(d,s)
  return <>
    {s.conflict&&<div className="trouble">
      <h4><TriangleAlert size={16}/>Contact blocks flight estimates</h4>
      {clashes.map(item=>isBlade(item)?<button key={item.name} onClick={()=>choose(item.name)}>{item.name} · {mm(item.gap)} <ArrowRight size={14}/></button>:
        <p className="warn" key={item.name}>{item.name} · {mm(item.gap)}</p>)}
    </div>}
    <section className="inspect">
      <h4>Blade clearance<Help label="Blade clearance">A spinning blade sweeps a circle. Quad Lab adds your blade half-depth above and below it, then checks all four props. Pick a part to inspect the closest pair of that kind.</Help></h4>
      <div className="pair-list">{pairs.map(p=><button key={p.name} onClick={()=>choose(p.name)}
        aria-pressed={p===g} {...hint('Blade to '+targets[p.name].toLowerCase(),rotorName(d,p.rotor)+' · '+mm(p.gap)+'. Select to inspect this pair from above and from the side.')}>
        <span>{targets[p.name]}</span><b className={remainingGap(p.gap,d.movement)<=0?'warn':''}>{mm(p.gap)}</b>
      </button>)}</div>
      <div className="inspect-title">{location} prop {g===pairs[0]&&<span>Closest blade</span>}</div>
      <Axes c={c}/>
      <p className="meaning">{explanation(d,c)}</p>
      <p>+ means space. − means overlap on that axis.</p>
      {g.gap>0&&<Movement gap={g.gap} movement={d.movement}/>}
    </section>
    {g.gap>0&&<Airflow c={c} d={d} s={s}/>}
    <div className="gap-list">
      <h4>Prop size limit <Help label="First contact">This checks the other props, pack and flight board at their current heights. A fixed part uses one growing radius. Between two props, both radii grow.</Help></h4>
      <p className="contact">{contact.diameter>0?'At '+mm(contact.diameter)+' diameter, a blade touches '+contact.part+'.':'There’s no room for a blade beside '+contact.part+'.'} This check covers the props, battery and board.</p>
      {ring&&<p className="contact">With your guard gap, a ring reaches {ring.part} at {mm(ring.diameter)} prop diameter. That leaves {mm(ring.diameter-d.diameter)} of diameter growth before contact.</p>}
      <p>Under a prop, keep the frame below {mm(d.propZ-d.bladeHalf)} or above {mm(d.propZ+d.bladeHalf)} on the Z axis. Check frame, wires, plugs and mounts separately. The blade check excludes its own motor and shaft.</p>
      <details className="disclosure" onToggle={reveal}><summary>All {s.gaps.length} part gaps<ChevronDown size={14}/></summary>
        {s.gaps.map(item=><div className={'gap-row '+(item.gap<=0?'warn':'')} key={item.name}
          {...hint(item.name,(item.rotor>=0?rotorName(d,item.rotor)+' · ':'')+(item.gap>0?'Shortest separation in 3D.':item.gap===0?'The parts touch.':'Estimated interference. Separate these parts.'))}>
          <span>{item.name}</span><b>{signed(item.gap)}</b>
        </div>)}
      </details>
    </div>
  </>
}
