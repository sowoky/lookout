import {lookup,props} from './catalog.ts'

const usage=`From the project root, Node 24+
  node web/scripts/quad.ts parts 1503
  node web/scripts/quad.ts list
  node web/scripts/quad.ts compare indoor outdoor
  node web/scripts/quad.ts compare outdoor outdoor,kv=2612.5,frameG=28 --json
  node web/scripts/quad.ts export indoor > /tmp/indoor.json
  node web/scripts/quad.ts compare /tmp/indoor.json /tmp/indoor.json,battery=gnb550
Parts matches all search terms. Historical quotes require a fresh check before buying.
Compare and export accept a case name or saved design with comma-separated edits.
See web/README.md for the model assumptions and units.`

async function main([command,...args]:string[]){
  const json=args.includes('--json')
  const items=args.filter(s=>s!=='--json')
  const print=(data:unknown)=>console.log(JSON.stringify(data,null,2))
  if(!command||command==='--help')return console.log(usage)
  if(command==='parts'){
    const rows=lookup(items)
    if(!rows.length)throw Error('No matching rows. Try fewer terms or run "node web/scripts/quad.ts parts" to list the catalog.')
    if(json)return print(rows)
    for(const {kind,id,file,data} of rows)
      console.log(kind,id,'·',file,items.length?'\n  '+JSON.stringify(data):'')
    return
  }
  // A supplier query needs no board data or aircraft model.
  const {cases,compare,design}=await import('./cases.ts')
  const {fields,round}=await import('../src/choices.ts')
  const {floorV}=await import('../src/discharge.ts')
  if(command==='list')return print({cases:[...cases.keys()],props:Object.keys(props),fields:Object.keys(fields)})
  if(command==='export'&&items.length===1)return print(design(items[0]))
  if(command!=='compare'||!items.length)throw Error(usage)
  const results=items.map(compare)
  if(json)return print(results)
  const n=(value?:number)=>value!==undefined&&Number.isFinite(value)?round(value):'—'
  console.table(results.map(r=>{
    const v=r.values,d=r.saved.d
    return {
      case:r.spec,motor:d.motor,pack:d.battery,prop:[d.diameter,d.pitch,d.blades].join('/'),
      g:n(v.mass),width:n(v.width),turn:n(v.turning),diskCm2:n(r.totalDiskAreaCm2),
      tipGap:n(v.rotorGap),bladeRoom:n(r.remainingBladeGapMm),
      'pack%':n(r.packOverlapPct),'pcb%':n(r.pcbOverlapPct),min:n(v.flight/60),
      ['lift@'+floorV+'V']:n(r.profile?.rows.at(-1)?.twr),maxA:n(r.profile?.peak?.maxCurrent),
      model:r.drive.kind,
    }
  }))
  console.log('Prop = diameter mm / pitch in / blades. Lengths in mm, four disks in cm². Overlap is projected area only.')
  console.log('Minutes to reserve or earlier limit. Lift = thrust / weight. Max A = unrestricted sweep demand.')
  for(const r of results)console.log(r.spec,'·',r.flags.join(' · ')||r.limiter,'·',r.plan?.stop??'No flight estimate')
  for(const note of new Set(results.flatMap(r=>r.drive.warnings)))console.log('•',note)
}
try{await main(process.argv.slice(2))}catch(error){
  console.error(error instanceof Error?error.message:String(error))
  process.exitCode=1
}
