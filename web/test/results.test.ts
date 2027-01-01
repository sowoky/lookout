import test from 'node:test'
import assert from 'node:assert/strict'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {createServer} from 'vite'
import {first} from '../src/choices.ts'
import {clearance} from '../src/clearance.ts'
import {solve} from '../src/model.ts'
import type {ResultTab} from '../src/Results.tsx'

test('the results pane presents capabilities first and has no design inputs on any tab',async()=>{
  // Use the app’s TSX transform without opening a port or a file watcher.
  const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},
    optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'})
  try{
    const {Results}=await vite.ssrLoadModule('/src/Results.tsx') as typeof import('../src/Results.tsx')
    const render=(tab:ResultTab,d=first,field?:'pitch'|'blades')=>{
      const s=solve(d),noop=()=>{}
      const html=renderToStaticMarkup(createElement(Results,{
        tab,d,s,field,inspection:clearance(d,s),choose:noop,setTab:noop,onInfo:noop
      }))
      assert.doesNotMatch(html,/<(?:input|textarea|select)\b|role="slider"|contenteditable=|preview a change|apply change|target gap/i)
      return html.replace(/<[^>]+>/g,' ')
    }
    const flight=render('Flight')
    for(const item of ['Overall size','Flight time','Hover efficiency','Wind tolerance','Payload','Climb','Cruise','Handling','Turn space','Roll response','Pitch response']){
      assert.ok(flight.includes(item),item)
    }
    assert.equal(flight.match(/Acceleration/g)?.length,2)
    assert.equal(flight.match(/Speed limit/g)?.length,2)
    const engineering=render('Engineering')
    assert.match(flight,/Flight average\s+3.93 A/)
    assert.match(flight,/Max draw\s+33.37 A\s+at 8.4 V\s+Over both limits/)
    assert.match(engineering,/2S current\s+Amps\s+Load\s+8.4 V\s+7.4 V\s+6.4 V/)
    assert.match(engineering,/Max pack draw\s+90% duty\s+28.08\s+A\s+15 A limit\s+13.08 A over/)
    assert.match(engineering,/Max per ESC\s+90% duty\s+6.96\s+A\s+6 A limit\s+0.96 A over/)
    assert.match(engineering,/Peak lift draws\s+15.00 A/)
    assert.match(render('Flight',{...first,amps:40,legAmps:3}),/Over ESC limit/)
    assert.match(render('Flight',{...first,voltage:8.4}),/Over both limits/)
    assert.match(render('Flight',{...first,amps:40,legAmps:10}),/View limits/)
    assert.doesNotMatch(engineering,/PCB comparison|r0\.2|r0\.3/)
    for(const item of ['Hover power','Hover current','Current left at hover','Rotor speed','Usable energy','Disk loading','Battery comparison']){
      assert.ok(!flight.includes(item)&&engineering.includes(item),item)
    }
    assert.match(render('Fit',{...first,movement:8}),/exceeds the gap by 0.35 mm/)
    assert.match(render('Fit',{...first,diameter:72}),/Contact blocks flight estimates/)
    assert.doesNotMatch(flight+engineering,/wind requirement|wind margin|headwind|tilt to hold/i)
    assert.match(render('Flight',first,'pitch'),/Pitch comparison/)
    assert.match(render('Flight',first,'blades'),/Blade comparison/)
    assert.match(render('Flight',{...first,pitch:5},'pitch'),/4.84 in/)
    const {Controls,partTabs}=await vite.ssrLoadModule('/src/Controls.tsx') as typeof import('../src/Controls.tsx')
    assert.deepEqual(partTabs,['Drive','PCB & mass','Layout'])
    const noop=()=>{}
    const controls=partTabs.map(tab=>renderToStaticMarkup(createElement(Controls,{
      d:first,s:solve(first),tab,change:noop,setTab:noop,inch:false,setInch:noop,onSizes:noop
    }))).join(' ')
    assert.match(controls,/AIO r0\.7\.2 · 58 × 57 mm/)
    assert.doesNotMatch(controls,/PCB model|r0\.2|r0\.3|Custom rectangle/)
    assert.doesNotMatch(controls,/conditions|wind requirement|wind tolerance|num-(wind|tilt|voltage|dragArea|allowance|reserve)|takeoff mass|first contact at/i)
    for(const id of ['pitch','legAmps','amps','auxW','boardG','payloadG','spanX','propG'])assert.ok(controls.includes('num-'+id))
    assert.match(controls,/19.1° at 75% radius/)
    assert.match(controls,/Lock prop mass/)
    assert.match(controls,/Compare 6–10″ props/)
  }finally{await vite.close()}
})
