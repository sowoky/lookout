import { useMemo, useState } from 'react'
import { fields, limited, round, vary, scalesMass, type Field } from './choices.ts'
import { solve, type Metric,type Solution } from './model.ts'
import { specs, valueText,ranked,type Trial,difference } from './metrics.ts'
import {hint} from './Hints.tsx'
import {lastPitch} from './prop.ts'
import type { Design } from './types.ts'

// Run the same solver at each point. Missing estimates create breaks in the plot.
function sweep(d:Design, key:Field, id:Metric){
  const [,,low,high,step]=fields[key], start=d[key]
  const radius=Math.max(5*step,Math.abs(start)*.22,(high-low)*.065)
  const n=key==='blades'?3:key==='pitch'?60:32
  const full=key==='blades'||key==='voltage'
  const a=full||key==='pitch'?low:Math.max(low,start-radius)
  const b=full?high:key==='pitch'?Math.max(start,Math.floor(lastPitch(d.diameter)*100)/100):Math.min(high,start+radius)
  const inputs=new Set(Array.from({length:n+1},(_,i)=>limited(key,a+i*(b-a)/n)))
  inputs.add(start)
  return [...inputs].sort((x,y)=>x-y).map(x=>{
    const result=solve(vary(d,key,x),id!=='shadow')
    return {x,y:result.values[id],reason:result.invalid,proxy:result.drive.kind!=='curve'}
  })
}

export function Trend({d,id,field:last,s,trials}:{d:Design;id:Metric;field?:Field;s:Solution;trials:Trial[]}){
  const changes=trials.some(t=>t.field===last&&Math.abs(t.values[id]-s.values[id])>.0005)
  const suggested=ranked(id,s,trials,1)[0]??ranked(id,s,trials,-1)[0]
  // Keep a flat prop response legible too, e.g. initial acceleration
  // when controller tilt, rather than motor thrust, is the constraint.
  const field=last&&(changes||last==='blades'||last==='pitch')?last:
    id==='maxCurrent'||id==='maxEscCurrent'?'voltage':suggested?.field??'diameter'
  const [cursor,inspect]=useState<number>()
  const rows=useMemo(()=>sweep(d,field,id),[d,field,id])
  const current=rows.find(r=>r.x===d[field])!
  const [label,unit]=fields[field], [title,yUnit]=specs[id]
  const axis=field==='diameter'?'prop diameter':field==='spanX'?'side spacing':field==='spanY'?'front–back spacing':label.replace(/^[A-Z](?=[a-z])/,c=>c.toLowerCase())
  const valid=rows.filter(r=>isFinite(r.y))
  const heading=<div className="plot-field" {...hint('How to read the graph','The orange line marks this quad. '+(field==='blades'&&scalesMass(d)?'Prop mass follows blade count. ':'Each point holds other inputs fixed. ')+'Hover, tap or use arrow keys to read a value.')}>
    <span>{title} vs. {axis}</span></div>
  if(!valid.length)return <div className="trend">{heading}<p>No estimate across this range. {current.reason}</p></div>
  const a=rows[0].x,b=rows[rows.length-1].x
  const c=Math.min(...valid.map(r=>r.y)),e=Math.max(...valid.map(r=>r.y))
  const x=(t:number)=>6+268*(t-a)/(b-a)
  const y=(t:number)=>e-c<1e-6?38:67-58*(t-c)/(e-c)
  const active=cursor===undefined?current:rows.reduce((r,t)=>Math.abs(x(t.x)-cursor)<Math.abs(x(r.x)-cursor)?t:r)
  const line=field==='blades'?'':rows.map((r,i)=>isFinite(r.y)?
      (i&&isFinite(rows[i-1].y)?'L':'M')+x(r.x)+','+y(r.y):'').join('')
  const read=(v:number)=>valueText(id,v)+(id==='flight'?'':' '+yUnit)
  const input=(v:number)=>round(v,2)+(unit?' '+unit:'')
  const changed=e-c>1e-6
  return <div className="trend">
    {heading}
    <div className="plot-read"><span>{input(active.x)}</span><b>{isFinite(active.y)?read(active.y):'—'} {active!==current&&Number.isFinite(active.y-current.y)?'('+difference(id,active.y-current.y)+')':''}</b></div>
    <svg role="img" tabIndex={0} aria-label={title+' by '+label+' from '+input(a)+' to '+input(b)+'. '+input(active.x)+' gives '+(isFinite(active.y)?read(active.y):'no estimate')}
      aria-keyshortcuts="ArrowLeft ArrowRight Home End"
      onBlur={()=>inspect(undefined)}
      onKeyDown={ev=>{
        if(ev.key==='Escape'){inspect(undefined);return}
        if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(ev.key))return
        ev.preventDefault()
        const next=rows.indexOf(active)+(['ArrowLeft','ArrowDown'].includes(ev.key)?-1:1)
        inspect(x(ev.key==='Home'?a:ev.key==='End'?b:rows[Math.max(0,Math.min(rows.length-1,next))].x))
      }}
      onPointerDown={ev=>{const box=ev.currentTarget.getBoundingClientRect();inspect((ev.clientX-box.left)*280/box.width)}}
      viewBox="0 0 280 76" onPointerLeave={ev=>{if(ev.pointerType!=='touch')inspect(undefined)}}
      onPointerCancel={()=>inspect(undefined)}
      onPointerMove={ev=>{const box=ev.currentTarget.getBoundingClientRect();inspect((ev.clientX-box.left)*280/box.width)}}>
      {[9,38,67].map(t=><path key={t} d={'M6 '+t+'h268'} stroke="var(--edge)" strokeDasharray="3 4"/>)}
      <path d={line} stroke="var(--gain)" fill="none" strokeWidth="1.8"/>
      {rows.map((r,i)=>!isFinite(r.y)?
        <path key={r.x} d={'M'+x(r.x)+' 70v4'} stroke="var(--warn)" strokeWidth="2"/>:
        (field==='blades'||(!isFinite(rows[i-1]?.y)&&!isFinite(rows[i+1]?.y)))&&
        <circle key={r.x} cx={x(r.x)} cy={y(r.y)} r="2" fill="var(--gain)"/>)}
      <path d={'M'+x(current.x)+' 6v64'} stroke="var(--accent)" strokeDasharray="2 3"/>
      {active!==current&&<path d={'M'+x(active.x)+' 6v64'} stroke="var(--sub)" strokeDasharray="2 3"/>}
      {isFinite(current.y)&&<circle cx={x(current.x)} cy={y(current.y)} r={4} fill="var(--accent)" stroke="var(--panel)" strokeWidth="1.4"/>}
      {active!==current&&isFinite(active.y)&&<circle cx={x(active.x)} cy={y(active.y)} r="3" fill="var(--ink)"/>}
    </svg>
    <div><span>{input(a)}</span><span>{input(b)}</span></div>
    <p>{!isFinite(active.y)?(active.reason||'Outside model range')+'.':changed?'Range '+read(c)+' – '+read(e)+'.':'No change in this range.'}
      {field==='blades'&&scalesMass(d)?' Prop mass scales with blade count.':''}
      {valid.length<rows.length?' Orange ticks mark missing results.':''}
      {['kv','pitch','diameter','blades'].includes(field)&&valid.some(r=>r.proxy)&&
        !['width','length','turning','rotorGap','shadow','bladeGap','load','mass','height','balance','heavy','energy','fraction'].includes(id)
        ?' Includes modeled drive points.':''}</p>
  </div>
}
