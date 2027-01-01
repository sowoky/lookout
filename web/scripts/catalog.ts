// Read the owners at query time. In particular an estimated fit mass must never
// fill a missing seller weight, or a missing freight quote become free shipping.
import {readFileSync} from 'node:fs'
import {motors, packs} from '../src/drive-data.ts'
import {slowFly} from '../src/slow-data.ts'
import type {Design} from '../src/types.ts'

const read=(path:string)=>readFileSync(new URL('../data/'+path,import.meta.url),'utf8')
const propulsion='outdoor/propulsion/parts.json'
const avionics='outdoor/avionics/parts.json'
const inputs='outdoor/model/inputs.json'
const fusion='airframe/fusion/parts/catalog.json'
const lab='web/src/drive-data.ts'
const receipts='outdoor/propulsion/evidence/README.md'
const packIDs:Record<string,string>={
  p30b:'flywoo-fw19003595',p45d:'flywoo-fw19003589',rt850:'roaring-top-445920',
}

// Sourced comparison shapes only. A shared diameter does not establish a
// compatible hub, a matching Fusion solid or a measured motor/prop curve.
type Prop=Pick<Design,'diameter'|'blades'|'pitch'|'propG'> & {name:string;source:string}
export const props:Record<string,Prop>={
  gf3018:{name:'Gemfan 3018-2',diameter:76.5,pitch:1.6,blades:2,propG:.83,
    source:'https://www.gfprops.com/products/gemfan-3018-2-toothpick-props.html'},
  hq3522:{name:'HQProp T3.5×2.2',diameter:88.9,pitch:2.2,blades:2,propG:1.1,
    source:'https://hqprop.com/hqprop-t35x22grey-2cw2ccw-poly-carbonate-p0359.html'},
  gf3520:{name:'Gemfan Hurricane 3520-3',diameter:89.5,pitch:2,blades:3,propG:1.8,
    source:'https://www.gfprops.com/products/gemfanhurricane3520-3.html'},
  hq3525:{name:'HQProp T3.5×2.5×3',diameter:88.9,pitch:2.5,blades:3,propG:1.55,
    source:'https://hqprop.com/hqprop-t35x25x3grey-2cw2ccw-poly-carbonate-p0354.html'},
  gf4023:{name:'Gemfan 4023-3',diameter:102.1,pitch:2.3,blades:3,propG:2.1,
    source:'https://www.gfprops.com/products/gemfan-4023-3-toothpick-props.html'},
  hq433:{name:'HQProp 4×3×3',diameter:101.6,pitch:3,blades:3,propG:2.2,
    source:'https://www.hqprop.com/hq-durable-prop-4x3x3-light-purple-2cw2ccw-poly-carbonate-p0181.html'},
}

type Part={name?:string; unit_usd:number|null; grams:number|null; cells?:number[]|null; size_mm?:number[]}
type Pricing={
  motors:Record<string,Record<string,number>>
  motor_orders:Record<string,Record<string,[number,number|null]>>
  packs:Record<string,[number,number,string]>
}
type Entry={kind:string;id:string;file:string;data:object}

export function catalog():Entry[] {
  const rows:Entry[]=[]
  const config:Pricing=JSON.parse(read(inputs))
  const sellers:Record<string,Part>=JSON.parse(read(propulsion))
  const equipment:Record<string,Part>=JSON.parse(read(avionics))
  const cad=JSON.parse(read(fusion))
  const assemblies=new Map(Object.entries(config.motors).flatMap(([motor,parts])=>
    Object.keys(parts).map(id=>[id,motor] as const)))
  const models=new Map(Object.entries(packIDs).map(([id,part])=>[part,id]))
  for(const [id,part] of Object.entries(sellers)){
    const motor=assemblies.get(id)
    const sku=config.packs[id]
    const kind=motor||/motor|\bKV\b/i.test(part.name??'')?'motor':'battery'
    rows.push({kind:'listing '+kind,id,file:propulsion,data:{
      ...part,quadLab:motor?motors.find(m=>m.id===motor)?.id:models.get(id),
      ...(sku&&{capacity_mAh:sku[0],lot:sku[1],plug:sku[2]}),evidence:receipts,
    }})
  }
  for(const [id,parts] of Object.entries(config.motors)){
    const orders=Object.entries(config.motor_orders[id]).map(([count,[items,freight]])=>({
      count:Number(count),items_usd:items,freight_usd:freight,
      total_usd:freight===null?null:Number((items+freight).toFixed(2)),
    }))
    rows.push({kind:'motor quote',id,file:inputs,data:{partsPerQuad:parts,orders,evidence:receipts}})
  }
  for(const [id,part] of Object.entries(equipment))rows.push({kind:'avionics',id,file:avionics,data:part})
  for(const motor of motors)rows.push({kind:'model motor',id:motor.id,file:lab,data:motor})
  for(const pack of packs)rows.push({kind:'model battery 2S',id:pack.id,file:lab,data:{...pack,listing:packIDs[pack.id]}})
  for(const [id,data] of Object.entries(props))rows.push({kind:'prop reference',id,file:'web/scripts/catalog.ts',data})
  for(const {key,diameter,pitch,blades,propG} of slowFly)
    rows.push({kind:'APC prop model',id:key,file:'web/src/slow-data.ts',data:{diameter,pitch,blades,propG}})
  for(const group of ['motors','packs','props'])for(const item of cad[group])
    rows.push({kind:'Fusion '+(group==='packs'?'battery':group),id:item.id??item.key,file:fusion,data:item})

  // Keep the original quantities and qualifications together for table-only
  // options (including 1S). Link each match to the exact row in its owner.
  for(const file of ['indoor/propulsion/inspection.md','docs/accessory-wiring.md',
    'docs/modular-avionics.md','docs/vision-pitch.md','docs/vision-flow.md',
    'docs/vision-camera.md','docs/range-sensors.md',receipts,'outdoor/propulsion/bench-extra/README.md']){
    let section=''
    read(file).split('\n').forEach((line,i)=>{
      if(line.startsWith('#'))section=line.replace(/^#+ +/,'')
      if(!line.startsWith('| ')||!/(\]\(|\$|\bSKU\b)/.test(line))return
      const label=line.split('|')[1].trim().replace(/\[([^\]]+)\]\([^)]+\)/g,'$1')
      rows.push({kind:'evidence',id:label,file:file+':'+(i+1),data:{section,row:line}})
    })
  }
  return rows
}

export function lookup(terms:string[]){
  const keys=terms.map(s=>s.toLowerCase())
  return catalog().filter(({kind,id,data})=>{
    const haystack=(kind+' '+id+' '+JSON.stringify(data)).toLowerCase()
    return keys.every(s=>haystack.includes(s))
  })
}
