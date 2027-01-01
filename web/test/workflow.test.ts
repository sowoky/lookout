import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {test} from 'node:test'
import {fileURLToPath} from 'node:url'
import {lookup} from '../scripts/catalog.ts'
import {cases,compare,design} from '../scripts/cases.ts'
import {decode} from '../src/choices.ts'
import {solve} from '../src/model.ts'
import {powerProfile} from '../src/profile.ts'

function run(...args:string[]){
  const cli=fileURLToPath(new URL('../scripts/quad.ts',import.meta.url))
  return execFileSync(process.execPath,[cli,...args],{cwd:tmpdir(),encoding:'utf8'})
}

test('1503 returns the quote, missing listing facts, simulator assumptions and a separate CAD reference',()=>{
  const rows=lookup(['1503'])
  const listing=rows.find(r=>r.kind==='listing motor')!
  assert.ok(listing.id.includes('3256812357228383'))
  assert.equal(Reflect.get(listing.data,'grams'),null)
  assert.equal(Reflect.get(listing.data,'cells'),null)
  const motor=rows.find(r=>r.kind==='model motor')!
  assert.equal(Reflect.get(motor.data,'mass'),design('indoor').d.motorG)
  assert.ok(rows.some(r=>r.kind==='Fusion motors'&&r.id===motor.id))
  const quote=rows.find(r=>r.kind==='motor quote')!
  assert.deepEqual(Reflect.get(quote.data,'partsPerQuad'),{[listing.id]:4})
  assert.ok(Reflect.get(quote.data,'orders').some((o:{count:number,total_usd:number})=>
    o.count===4&&o.total_usd===10.56))
  const other=lookup(['1306']).find(r=>r.kind==='motor quote')!
  assert.deepEqual(Object.values(Reflect.get(other.data,'partsPerQuad')),[2,2])
  assert.equal(Reflect.get(other.data,'orders')[0].total_usd,null)
})

test('pack joins prefer exact seller ID over another pack at the same capacity',()=>{
  const rows=lookup(['battery','850'])
  const rt=rows.find(r=>r.id==='rt850')!
  const linked=rows.find(r=>r.id===Reflect.get(rt.data,'listing'))!
  assert.equal(linked.id,'roaring-top-445920')
  assert.equal(Reflect.get(linked.data,'grams'),Reflect.get(rt.data,'mass'))
  assert.ok(rows.some(r=>r.id==='cnhl-85702g3'&&!Reflect.get(r.data,'quadLab')))
  for(const id of ['p30b','p45d']){
    const records=lookup([id])
    const entry=records.find(r=>r.kind==='model battery 2S')!
    const seller=records.find(r=>r.id===Reflect.get(entry.data,'listing'))!
    const {packL,packW,packH}=design('outdoor,battery='+id).d
    assert.deepEqual(Reflect.get(seller.data,'size_mm'),[packL,packW,packH])
  }
  assert.ok(lookup(['1103','15000']).some(r=>r.file.startsWith('docs/accessory-wiring')))
  assert.ok(lookup(['BTF01']).some(r=>r.file.startsWith('docs/vision-flow')))
  assert.ok(lookup(['xr2']).some(r=>r.kind==='avionics'))
  assert.equal(lookup(['1104','4300'])[0].kind,'listing motor')
})

test('shared cases stay on one frame per pair and decode as browser inputs',()=>{
  for(const key of cases.keys())assert.deepEqual(decode(design(key)),design(key))
  for(const [a,b] of [['indoor','outdoor'],['compact-in','compact-out']]){
    const first=design(a).d,second=design(b).d
    for(const key of ['motor','kv','spanX','spanY','board','boardG','hardwareG','payloadG','propZ'] as const)
      assert.equal(first[key],second[key],key)
    assert.equal(first.board,'r072')
    assert.deepEqual([first.boardY,first.packY,second.boardY,second.packY],[1.1,0,1.1,0])
    assert.equal(first.frameG,second.frameG+5)
    assert.ok(first.capacity<second.capacity)
  }
})

test('CLI exports reopen in the browser and the command runs the identical voltage sweep',()=>{
  const temp=mkdtempSync(join(tmpdir(),'quad-test-'))
  try{
    const input=join(temp,'flight.json')
    const raw=run('export','outdoor,frameG=28,kv=2612.5')
    writeFileSync(input,raw)
    const saved=decode(JSON.parse(raw))
    const [out]=JSON.parse(run('compare',input,'--json'))
    assert.deepEqual(out.saved,saved)
    const s=solve(saved.d)
    assert.equal(out.values.flight,s.values.flight)
    assert.ok(Math.abs(out.totalDiskAreaCm2-324.29)<.01)
    assert.deepEqual(out.profile.rows,powerProfile(saved.d,s)!.rows)
    assert.equal(out.packOverlapPct,100*s.f.packShadow)
  }finally{
    rmSync(temp,{recursive:true})
  }
})

test('a projection is distinct from a power penalty, motion warning or collision',()=>{
  // Keep the mass balance identical as the prop spacing changes.
  const short='compact-out,prop=gf3520,boardY=0'
  const a=compare(short),b=compare(short+',spanX=112,spanY=112')
  assert.ok(a.packOverlapPct>1&&a.packOverlapPct<1.2)
  assert.equal(b.packOverlapPct,0)
  assert.equal(a.values.flight,b.values.flight)
  assert.ok(compare(short+',allowance=30').values.flight<a.values.flight)
  assert.ok(compare(short+',movement=11').remainingBladeGapMm<0)
  const conflict=compare('compact-out,prop=hq433')
  assert.ok(conflict.flags.includes('Overlapping parts'))
  assert.equal(conflict.plan,undefined)
  assert.equal(compare('compact-in').profile?.rows.at(-1)?.canHover,false)
  assert.equal(compare('outdoor').profile?.overPack,true)
})

test('changing a part uses the whole model and explicit edits win. Invalid edits fail',()=>{
  const changed=design('indoor,battery=rt850,motor=1306,propG=2,prop=gf3520').d
  assert.equal(changed.capacity,850)
  assert.equal(changed.kv,3000)
  assert.equal(changed.diameter,89.5)
  assert.equal(changed.propG,2)
  for(const bad of ['motor=1504','prop=typo','battery=3s','board=missing','blade=3','boardW=45',
    'reserve=101','spanX=96,spanX=98','spanX=','spanX=xyz','blades=2.5','packRotate=no'])
    assert.throws(()=>design('outdoor,'+bad),bad)
})
