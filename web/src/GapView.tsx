import {useId,useLayoutEffect,useRef,useState} from 'react'
import {ChevronsUp,MoveHorizontal,MoveVertical} from 'lucide-react'
import {type Design,type XY} from './types.ts'
import {type Solution} from './model.ts'
import {type Inspection,type Pair,mm,signed,rotorName} from './clearance.ts'
import {hint} from './Hints.tsx'

type Drawing={d:Design;s:Solution;c:Inspection}
type Props=Drawing&{choose:(p:Pair)=>void}
type Size={width:number;height:number}
function useSize(){
  const ref=useRef<HTMLDivElement>(null)
  const [size,set]=useState<Size>({width:0,height:0})
  useLayoutEffect(()=>{
    const watch=new ResizeObserver(([entry])=>{
      const {width,height}=entry.contentRect
      if(width&&height)set({width,height})
    })
    watch.observe(ref.current!)
    return ()=>watch.disconnect()
  },[])
  return {ref,size}
}
const green='var(--gain)',blue='var(--part)',alarm='var(--warn)'
function Leader({a,b,w,h,text,color}:{a:XY;b:XY;w:number;h:number;text:string;color:string}){
  const width=text.length*6.6+19
  const x=(a[0]+b[0])/2,y=(a[1]+b[1])/2
  const left=x>w/2
  const cx=left?width/2+6:w-width/2-6
  const cy=Math.max(17,Math.min(h-17,y+(y>h/2?1:-1)*Math.min(45,h*.2)))
  const labelEdge=cx+(left?1:-1)*(width/2)
  return <g pointerEvents="none">
    <path d={'M'+x+','+y+' L'+(x+(left?-1:1)*Math.min(28,Math.abs(x-labelEdge)/2))+','+cy+' H'+labelEdge}
      fill="none" stroke={color} strokeWidth="1.25"/>
    <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="var(--deep)" strokeWidth="5"/>
    <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={color} strokeWidth="2.5"/>
    {[a,b].map(([x,y],i)=><circle key={i} cx={x} cy={y} r={3.6} fill={color} stroke="var(--deep)" strokeWidth="1.5"/>)}
    <rect x={cx-width/2} y={cy-12} rx={5} width={width} height={24} fill="var(--dialog)" stroke={color}/>
    <text x={cx} y={cy+4} fill={color} textAnchor="middle">{text}</text>
  </g>
}

function bounds({d,s}:Drawing){
  const {centers,outline,packOutline}=s.f
  const outer=Math.max(d.motorD/2,d.diameter/2+(d.guard?d.guard+1:0))
  return [...outline,...packOutline,...centers.flatMap(([x,y])=>[[x+outer,y+outer],[x-outer,y-outer]])]
}
function Plan({d,s,c,choose}:Props){
  const {ref,size:{width:w,height:h}}=useSize()
  const id=useId()
  const {centers,outline,packOutline}=s.f
  const r=d.diameter/2
  const points=bounds({d,s,c})
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1])
  const l=Math.min(...xs),t=Math.min(...ys),width=Math.max(...xs)-l,height=Math.max(...ys)-t
  const k=Math.max(.01,Math.min((w-32)/width,(h-22)/height))
  const project=([x,y]:XY):XY=>[w/2+(x-l-width/2)*k,h/2+(y-t-height/2)*k]
  const [ox,oy]=project(c.origin)
  const board=c.g.name==='Propeller / PCB',pack=c.g.name==='Propeller / battery'
  const color=c.g.gap<=0?alarm:green
  const polygon=(pts:XY[])=>pts.map(p=>project(p).join(',')).join(' ')
  const outlineStyle=(active:boolean)=>({
    fill:active?blue:'var(--measure)',fillOpacity:active?.23:.10,
    stroke:active?blue:'var(--measure)',strokeWidth:active?1.8:1,strokeOpacity:active?1:.6
  })
  return <div className="plan drawing">
    <header><span>Top view</span><span className="plan-key"><i style={{color}}/>Blade path <i style={{color:blue}}/>{c.name}</span>
      <span {...hint('Where is the nose?','The nose points up. Left and right match a pilot facing forward.')}><ChevronsUp size={15}/>Front</span></header>
    <div ref={ref}>{w>0&&<svg role="img" aria-label={c.location+' prop to '+c.name+', sideways gap '+signed(c.side)} width={w} height={h}>
      <defs>
        <clipPath id={id}><circle cx={ox} cy={oy} r={r*k}/></clipPath>
        <pattern id={id+'-hatch'} patternUnits="userSpaceOnUse" width="5" height="5" patternTransform="rotate(35)">
          <path d="M0 0v5" stroke={c.g.gap<=0?alarm:blue} strokeWidth="3"/>
        </pattern>
      </defs>
      <path d={'M'+w/2+' 0V'+h+' M0 '+project([0,0])[1]+'H'+w} stroke="var(--measure)" opacity=".3" strokeDasharray="2 6"/>
      {centers.map((p,i)=>{
        const [x,y]=project(p),active=i===c.g.rotor,other=i===c.g.other
        const circle=other&&c.g.name==='Propeller / propeller'
        const ring=other&&c.g.name==='Propeller / guard'
        const ringHit=s.f.gaps.some(g=>g.rotor===i&&g.name.startsWith('Guard /')&&g.gap<=0)
        const targetMotor=other&&c.g.name==='Propeller / motor'
        const stroke=active?color:circle?blue:'var(--measure)'
        return <g key={i}>
          <circle cx={x} cy={y} r={r*k} stroke={stroke} fill={stroke} fillOpacity={active||circle?.12:.035}
            strokeDasharray={active||circle?'':'5 4'} strokeWidth={active||circle?2:1} opacity={active||circle?1:.68}
            {...hint(rotorName(d,i)+' prop',mm(d.diameter)+' diameter. The circle includes every position of a spinning blade. Select to check the closest two props.')}
            onClick={()=>choose('Propeller / propeller')}/>
          {d.guard>0&&<circle cx={x} cy={y} r={(r+d.guard+.5)*k} stroke={ringHit?alarm:ring?blue:'var(--measure)'}
            strokeWidth={Math.max(k,ringHit?2:1)} fill="none" {...hint('Guard ring','The wall is 1 mm thick. Select to check the blade against the nearest ring.')}
            onClick={()=>choose('Propeller / guard')}/>}
          <circle cx={x} cy={y} r={d.motorD*k/2} {...outlineStyle(targetMotor)}
            {...hint(rotorName(d,i)+' motor','Select to check a blade against the nearest neighboring motor.')}
            onClick={()=>choose('Propeller / motor')}/>
          <path d={'M'+(x-4)+','+y+'h8 M'+x+','+(y-4)+'v8'} stroke={stroke} pointerEvents="none"/>
        </g>
      })}
      <polygon points={polygon(outline)} {...outlineStyle(board)}
        {...hint('Flight board','The installed circuit board outline. Select to see the blade gap and how much area lies in a prop circle.')}
        onClick={()=>choose('Propeller / PCB')}/>
      <polygon points={polygon(packOutline)} {...outlineStyle(pack)}
        {...hint('Battery','The installed battery body. Its wires and connector need extra room. Select to inspect this gap.')}
        onClick={()=>choose('Propeller / battery')}/>
      {c.side<0&&<g clipPath={'url(#'+id+')'} fill={'url(#'+id+'-hatch)'} pointerEvents="none">
        {(board||pack)?<polygon points={polygon(board?outline:packOutline)}/>:
          c.neighbor&&c.g.name!=='Propeller / guard'&&<circle cx={project(c.neighbor)[0]} cy={project(c.neighbor)[1]} r={(c.g.name==='Propeller / motor'?d.motorD/2:r)*k}/>}
      </g>}
      <Leader a={project(c.tip)} b={project(c.edge)} text={signed(c.side)+' side'} w={w} h={h} color={color}/>
    </svg>}</div>
  </div>
}

// A local section at the two nearest edges. Each axis is magnified
// independently so even a sub-mm gap stays legible on a phone.
function Section({c,d}:Props){
  const {ref,size:{width:w,height:h}}=useSize()
  const z0=d.propZ,a=d.bladeHalf,b=c.half,z1=c.z
  const levels=[z0+a,z1+b,z0-a,z1-b]
  const high=Math.max(...levels),low=Math.min(...levels)
  const scale=Math.max(.01,(h-Math.min(42,h*.42))/(high-low))
  const y=(z:number)=>h/2+((high+low)/2-z)*scale
  const span=Math.max(Math.abs(c.side),10)
  const x1=w/2-Math.sign(c.side)*Math.max(5,Math.abs(c.side)/span*w*.16)
  const x2=w-x1
  const y1=y(z0+a),y2=y(z1+b)
  const color=c.g.gap<=0?alarm:green
  const above=z1>z0
  const mid=y((Math.min(z0+a,z1+b)+Math.max(z0-a,z1-b))/2)
  const v1=c.vertical<=0?mid:y(z0+(above?a:-a))
  const v2=c.vertical<=0?mid:y(z1+(above?-b:b))
  const start:XY=[c.side>0?x1:w/2,v1],end:XY=[c.side>0?x2:w/2,v2]
  const mark=c.g.gap<0?mm(-c.g.gap)+' overlap':c.g.gap===0?'Contact':mm(c.g.gap)+' gap'
  return <div className="section drawing">
    <header><span>Edge detail <em>Diagram</em></span>
      <span {...hint('Blade half-depth','The blade path includes '+mm(d.bladeHalf)+' above and below the center of the propeller. The two axes are enlarged separately.')}>±{mm(d.bladeHalf)} sweep</span></header>
    <div ref={ref}>{w>0&&<svg width={w} height={h} role="img" aria-label={'Edge detail. Vertical separation '+signed(c.vertical)+', '+mark}>
      <rect x="2" y={y1} width={Math.max(0,x1-2)} height={2*a*scale} fill={color} fillOpacity=".15" stroke={color} strokeWidth="1.5"/>
      <line x1="2" y1={y(z0)} x2={x1} y2={y(z0)} stroke={color} strokeDasharray="3 5" opacity=".75"/>
      <rect x={x2} y={y2} width={Math.max(0,w-x2-2)} height={2*b*scale} fill={blue} fillOpacity=".2" stroke={blue} strokeWidth="1.5"/>
      <Leader a={start} b={end} w={w} h={h} text={mark} color={color}/>
    </svg>}</div>
    <footer><span style={{color}}>Blade path</span><span style={{color:blue}}>{c.name}</span></footer>
  </div>
}

export function GapView(props:Props){
  const [side,setSide]=useState(false)
  return <div className={'gap-view '+(side?'see-section':'see-plan')}>
    <div className="drawing-tabs">
      <button aria-pressed={!side} onClick={()=>setSide(false)}><MoveHorizontal size={14}/>Top view</button>
      <button aria-pressed={side} onClick={()=>setSide(true)}><MoveVertical size={14}/>Edge detail</button>
    </div>
    <Plan {...props}/><Section {...props}/>
  </div>
}
