import {useState} from 'react'
import {ArrowRight, ChevronDown} from 'lucide-react'
import {round, type Saved} from './choices.ts'
import {packs} from './drive.ts'
import {floorV,fullV} from './discharge.ts'
import {sizingMotors} from './drive-data.ts'
import {sizeDefaults,sizeMotors,sizeSweep,type Settings,type SizeRow} from './sizing.ts'
import type {Design} from './types.ts'
import './sizing.css'

const fmt=(n:number)=>n.toFixed(2)
const reasons:Record<string,string>={
  'Pack current':'All four motors share the battery lead with the electronics. A heavier pack adds lift demand on every motor.',
  'Motor voltage':'The motor needs more voltage to reach the required speed. Raising the amp budget alone won’t help.',
  'ESC input':'One speed controller reaches its input budget. More total battery current won’t raise that limit.',
  'Prop RPM':'The blade reaches APC’s speed limit. More motor power would overspeed it.',
}

function Detail({row,c}:{row:SizeRow;c:Settings}){
  const {p,hover,recovery:r,grams,minMs,steady,d,minimumV}=row
  const margin=250-grams
  return <section className="size-detail" aria-label="Selected prop details">
    <h3>{p.inches} × {p.pitch}″ <span>{round(grams,1)} g · {round(Math.abs(margin),1)} g {margin>0?'below':margin<0?'above':'from'} 250 g</span></h3>
    <p>{!hover.ok?'Hover exceeds '+hover.over.join(' and ').toLowerCase()+'. ':
      r.ok?'The 2× target leaves '+fmt(c.amps-r.packA)+' A at the pack. ':
      'The 2× target exceeds '+r.over.join(' and ').toLowerCase()+'. '}
      {reasons[row.limit]}</p>
    <div className="size-measures">
      <div><small>2× mass ceiling</small><strong>{round(row.ceiling,1)} g</strong>
        <small>{round(Math.abs(row.margin),1)} g {row.margin<0?'over':'left'}</small></div>
      <div><small>Shortest linear ramp</small><strong>{isFinite(minMs)?Math.ceil(minMs)+' ms':'Out of reach'}</strong>
        <small>Hover to 2× lift</small></div>
      <div><small>Winding heat per motor</small><strong>{fmt(r.copperW)} W</strong>
        <small>{fmt(hover.copperW)} W at hover</small></div>
    </div>
    <div className="size-voltage">
      {row.sweep.filter((_,i)=>i%10===0).reverse().map(v=>
        <span key={v.voltage}>{v.voltage} V <b className={v.ok?'':'warn'}>{fmt(v.packA)} A</b></span>)}
    </div>
    <p>{!minimumV?'The 2× target exceeds a limit across the entire 2S range.':
      minimumV===floorV?'The 2× target fits from '+fullV+' down to '+floorV+' V.':
      'The 2× target needs at least '+minimumV+' V under load in the 0.1 V sweep.'}</p>
    <p>At hover each prop needs {round(hover.torque,1)} mN·m of torque. At twice the lift it needs {round(steady.torque,1)} mN·m{c.rampMs?
      ', plus '+round(r.extraTorque,1)+' mN·m to speed up in '+c.rampMs+' ms.':'. A faster change needs extra torque.'}</p>
    {c.motor==='x2204'&&(p.inches===8||p.inches===9)&&<p>
      At 150 gf per motor this APC model predicts {fmt(row.referenceWatts)} W.
      {' '}<a href={sizingMotors.x2204.source} target="_blank" rel="noreferrer">SunnySky measured 15.54 W</a> on a different {p.inches}″ GWS prop at 7.4 V. Try 25% extra power to see how much the result depends on the prop.</p>}
    <details>
      <summary>Motor load and weight breakdown <ChevronDown size={14}/></summary>
      <table aria-label="Load on each motor">
        <thead><tr><th>Per motor</th><th>Hover</th><th>2× lift</th><th>Budget</th></tr></thead>
        <tbody>{[
          ['Speed',hover.rpm,r.rpm,row.maxRpm,'rpm'],
          ['Duty',100*hover.duty,100*r.duty,90,'%'],
          ['ESC input',hover.escA,r.escA,c.legAmps,'A'],
          ['Winding est.',hover.motorAmps,r.motorAmps,Infinity,'A'],
        ].map(([name,h,t,max,unit])=><tr key={name}><th>{name}</th>
          {[h,t,max].map((v,i)=><td key={i} className={+v>+max?'warn':''}>
            {isFinite(+v)?(unit==='rpm'?Math.floor(+v):round(+v,unit==='%'?1:2))+' '+unit:'Untested'}</td>)}</tr>)}
        </tbody>
      </table>
      <p>Winding current produces torque. Electrical resistance turns some of that current into heat. Doubling current quadruples this loss at the same resistance. Motor temperature and allowable phase current need bench tests.</p>
      <p>Four motors {round(4*d.motorG)} g · four props {round(4*d.propG)} g · frame {d.frameG} g · hardware and leads {d.hardwareG} g · board {d.boardG} g · pack {d.batteryG} g · payload {d.payloadG} g.</p>
      <p>Motor spacing {d.spanX} × {d.spanY} mm. The prop model uses <a href={'https://www.apcprop.com/product/'+p.slug+'/'} target="_blank" rel="noreferrer">APC’s catalog mass</a> and <a href={'https://www.apcprop.com/files/PER3_'+p.key+'.dat'} target="_blank" rel="noreferrer">static simulation</a>.</p>
    </details>
  </section>
}

export function SizeStudy({design,apply}:{design:Design;apply:(v:Saved)=>void}){
  const [c,set]=useState(()=>sizeDefaults(design))
  const [inch,choose]=useState(Math.max(6,Math.min(10,Math.round(design.diameter/25.4))))
  const rows=sizeSweep(c)
  const row=rows.find(v=>v.p.inches===inch)!
  const m=sizeMotors.find(v=>v.id===c.motor)!
  const largest=rows.filter(v=>v.hover.ok&&v.recovery.ok).at(-1)
  const edit=(patch:Partial<Settings>)=>set(prev=>({...prev,...patch}))
  function menu(label:string,key:'voltage'|'amps'|'legAmps'|'payload'|'rampMs'|'armScale'|'extra',values:number[],unit:string){
    return <label>{label}<select value={c[key]} onChange={e=>edit({[key]:+e.target.value})}>
      {Array.from(new Set([...values,c[key]])).sort((a,b)=>a-b).map(n=>
        <option key={n} value={n}>{key==='rampMs'&&!n?'Steady':n+unit}{key==='amps'&&n>15?' · redesign':''}</option>)}
    </select></label>
  }
  return <div className="sizes">
    <div className="size-fields">
      <label>Motor<select value={c.motor} onChange={e=>edit({motor:e.target.value})}>
        {sizeMotors.map(v=><option key={v.id} value={v.id}>{v.name} · {v.kv} KV</option>)}</select></label>
      <label>Battery<select value={c.pack} onChange={e=>edit({pack:e.target.value})}>
        {packs.map(v=><option key={v.id} value={v.id}>{v.name.replace('Flywoo ','')} · {v.mass} g</option>)}</select></label>
      {menu('Loaded pack','voltage',Array.from({length:21},(_,i)=>(64+i)/10),' V')}
      {menu('Hover to 2× lift','rampMs',[0,100,250,500,1000,2000],' ms')}
    </div>
    <details className="size-budgets">
      <summary>{c.amps} A total · {c.legAmps} A per ESC · {fmt(row.auxA)} A for electronics at 2×{c.extra?' · +'+c.extra+'% drive power':''} <ChevronDown size={14}/></summary>
      <div className="size-fields">
        {menu('Total budget','amps',[10,12,15,20,25,30],' A')}
        {menu('Per ESC','legAmps',[2,3,4,5,6],' A')}
        {menu('Payload','payload',[0,12,25,50,75,100,150,200],' g')}
        {menu('Added arm mass','armScale',[0,50,75,100,125,150],'%')}
        {menu('Extra power at 2×','extra',[0,10,20,25,30],'%')}
      </div>
      <label><input type="checkbox" checked={c.fullLoad} onChange={e=>edit({fullLoad:e.target.checked})}/>Heavy electronics at 2× lift (21.12 W instead of 5.03 W)</label>
    </details>
    {c.amps>15&&<p className="warn">The {c.amps} A scenario requires a redesigned power path. The designer keeps the 15 A cap.</p>}
    <h3 aria-live="polite">{largest?largest.p.inches+'″ is the largest size here that meets the 2× target.':'None of these sizes meets the 2× target.'}</h3>
    <p>Hover holds altitude. Twice the thrust lets the quad accelerate upward at 1 g. Select a row to see what limits it.</p>
    <div className="size-grid">
      <div className="size-row"><span>Prop</span><span>Weight</span><span>Hover</span><span>2× draw</span><span>First limit</span></div>
      {rows.map(v=><button key={v.p.key} className="size-row" aria-pressed={v===row} onClick={()=>choose(v.p.inches)}>
        <b>{v.p.inches}″</b><span>{round(v.grams,1)} g</span>
        <span className={v.hover.ok?'':'warn'}>{fmt(v.hover.packA)} A</span>
        <span className={v.recovery.ok?'':'warn'}>{fmt(v.recovery.packA)} A</span>
        <span>{v.limit}<i><i className={v.recovery.ok?'':'excess'} style={{width:Math.min(100,100*v.recovery.first.used)+'%'}}/></i></span>
      </button>)}
    </div>
    <small>Orange means the requested load exceeds a limit. Bars show the highest fraction of any budget used at 2× lift. Motor temperature and startup current remain unverified.</small>
    <Detail row={row} c={c}/>
    <details>
      <summary>What the estimates include <ChevronDown size={14}/></summary>
      <p>The 6″ outdoor study sets the frame, electronics and 12 g starting payload. Each inch adds 25.4 mm between motor centers. Longer leads add weight. Arms grow deeper to keep bending stiffness constant. Adjust their added mass to try a lighter frame.</p>
      <p>Four motors share lift equally. The ESCs get {fmt(c.voltage-.1)} V after distribution loss, with 90% duty available. The 2× ceiling includes the selected ramp and electronics. A heavier battery can lower the margin even if it stores more energy. Actual pack sag and current capability need testing.</p>
      <p>The linear ramp uses <a target="_blank" rel="noreferrer" href="https://www.apcprop.com/technical-information/file-downloads/">APC blade inertia</a> and checks the final instant. It omits motor inertia, controller behavior and changing airflow. Starting from rest and recovering from hover are different loads. The <a target="_blank" rel="noreferrer" href="https://www.apcprop.com/technical-information/rpm-limits/">Slow Flyer limit</a> is 65,000 divided by diameter in inches.</p>
      <p><a href={m.source} target="_blank" rel="noreferrer">{m.name}</a> · {m.notes} The model uses nominal KV. Fixed-wing motors are electrical references. Verify hub fit, opposite rotation and cooling. The 6″ reference lacks a confirmed reverse prop.</p>
    </details>
    <footer>
      <small>Open the balanced layout with normal electronics and steady lift. Undo restores your design.</small>
      <button className="primary" onClick={()=>apply({name:inch+'″ · '+m.name+' · '+c.pack.toUpperCase(),d:row.d})}>Open {inch}″ in designer <ArrowRight size={15}/></button>
    </footer>
  </div>
}
