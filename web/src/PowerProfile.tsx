import {ArrowRight,ChevronDown} from 'lucide-react'
import {round} from './choices.ts'
import {slowRpm} from './drive.ts'
import {hint} from './Hints.tsx'
import type {Solution} from './model.ts'
import type {PowerProfile} from './profile.ts'
import type {Design} from './types.ts'

type Props={d:Design;s:Solution;profile:PowerProfile}
const format=(v:number)=>Number.isFinite(v)?v.toFixed(2):'—'

function warning({overPack,overEsc}:PowerProfile){
  return overPack&&overEsc?'Over both limits':overPack?'Over pack limit':overEsc?'Over ESC limit':''
}

export function CurrentSummary({s,profile,open}:Props&{open:()=>void}){
  const {plan}=s,{peak}=profile
  const over=warning(profile)
  return <button className="current-summary" onClick={open}
    {...hint('Battery current','Open Engineering for hover, flight, recovery and 90% duty across the 2S voltage range.')}>
    <span>
      {plan&&<span>Flight average <b>{format(plan.meanA)} A</b> · {round(plan.meanV)} V</span>}
      {plan&&plan.stop!=='Energy reserve'&&<span className="warn">{plan.stop} before reserve</span>}
      <span>Max draw <b>{peak?format(peak.maxCurrent)+' A':'unknown'}</b> {peak&&'at '+peak.voltage+' V'}</span>
      <span className={over?'warn':''}>{over||'View limits'} · 90% duty</span>
    </span>
    <ArrowRight size={15}/>
  </button>
}

type Row=PowerProfile['rows'][number]
function reading(value:number,ok:boolean){
  if(!isFinite(value))return '—'
  return ok?format(value):<span className="warn">{format(value)}*</span>
}

export function FlightPower({d,s,profile}:Props){
  const {plan}=s,{rows,impulse,peak}=profile
  const selected=rows.filter((_,i)=>i===0||i===10||i===rows.length-1)
  const measures:[string,(r:Row)=>React.ReactNode][]=[
    ['Hover',r=>reading(r.hover,r.canHover)],
    ['Flight',r=>reading(r.planned,r.canSustain)],
    ['2× lift',r=>reading(r.recovery,r.canRecover)],
    ['90% duty',r=>reading(r.maxCurrent,r.maxCurrent<=d.amps)],
    ['Per ESC at 90%',r=>reading(r.maxEscCurrent,r.maxEscCurrent<=d.legAmps)],
    ['Lift / weight',r=>isFinite(r.twr)?format(r.twr)+'×':'—']
  ]
  const over=warning(profile)
  return <section className="flight-power">
    <h4>2S current <small>Amps</small></h4>
    <table aria-label="Current and available lift by pack voltage">
      <thead><tr><th>Load</th>{selected.map(r=><th key={r.voltage}>{r.voltage} V</th>)}</tr></thead>
      <tbody>{measures.map(([label,read])=><tr key={label}><th scope="row">{label}</th>
        {selected.map(r=><td key={r.voltage}>{read(r)}</td>)}</tr>)}</tbody>
    </table>
    <p>Budgets of {d.amps} A total and {d.legAmps} A per ESC. <span className="warn">* exceeds a limit.</span> Board ratings still need testing.</p>
    {over&&<p className="warn">{over} at 90% duty.</p>}
    {!peak&&<p className="warn">90% duty falls outside drive data at some voltages. Maximum draw is unknown.</p>}
    {profile.slow&&<p>APC caps this Slow Flyer at {Math.floor(slowRpm(profile.slow.inches)).toLocaleString('en-US')} rpm.
      Unrestricted 90% demand can exceed that speed. Verify the installed blade.</p>}
    {plan&&<p><b>{format(plan.meanA)} A average</b> from {d.startV} to {round(plan.endV)} V. {plan.stop==='Energy reserve'?
      'Stops at '+d.reserve+'% reserve.':plan.stop+' stops the flight before reserve.'}</p>}
    <details className="disclosure">
      <summary>Flight assumptions &amp; all voltages <ChevronDown size={14}/></summary>
      <p>Flight adds {d.allowance}% to hover drive power and {d.auxW} W for electronics. The estimate assumes voltage falls evenly with energy used down to 6.4 V. Set the loaded start voltage in Model settings. Pack sag and temperature need measurements.</p>
      <p>2× lift models a recovery at twice the quad’s weight. At 90% duty all motors run together before limits. The 8.4 V check assumes the pack holds full voltage under load.</p>
      <table aria-label="Battery draw through the 2S range in amps">
        <thead><tr><th>Volts</th><th>Flight</th><th>2× lift</th><th>90%</th><th>ESC</th></tr></thead>
        <tbody>{rows.map(r=><tr key={r.voltage}><th scope="row">{r.voltage.toFixed(1)}</th>
          {measures.slice(1,5).map(([key,read])=><td key={key}>{read(r)}</td>)}</tr>)}</tbody>
      </table>
    </details>
    {isFinite(impulse)&&<details className="disclosure">
      <summary>Spin-up load <ChevronDown size={14}/></summary>
      <p>The most loaded prop needs about <b>{round(impulse,3)} mN·m·s</b> of angular impulse from rest to hover. Halving the spin-up time doubles the average torque needed to accelerate it.</p>
      <p>{profile.slow?'This uses APC’s modeled blade inertia.':'This assumes uniform blade mass along the radius.'} Motor inertia, drag and the ESC ramp also affect startup. Peak phase current needs a motor test.</p>
    </details>}
  </section>
}
