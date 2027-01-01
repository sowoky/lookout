import {useRef, useState} from 'react'
import type {Board,Design} from './types.ts'
import {applyEdit,boardChoice,decode,examples,type Saved} from './choices.ts'

type History = {past:Saved[];now:Saved;future:Saved[]}
const key='quad-lab.v1.'
export function getSaved(k:string): Saved[]{
  try {
    const raw=JSON.parse(localStorage.getItem(key+k)??'[]')
    if(!Array.isArray(raw))return []
    return raw.flatMap(v=>{try{return [decode(v)]}catch{return []}})
  }catch{return []}
}
export function remember(k:string,designs:Saved[]){
  try{localStorage.setItem(key+k,JSON.stringify(designs));return true}catch{return false}
}
export function useEdits(preview?:Board){
  const [log,set]=useState<History>(()=>{
    const current=getSaved('workspace')[0]??examples[0]
    const now=preview?{name:'PCB preview · '+current.name.slice(0,46),d:applyEdit(current.d,boardChoice(preview))}:current
    return {past:[],now,future:[]}
  })
  const recent=useRef({key:'',stamp:0})
  function replace(next:Saved,key?:string){
    const stamp=performance.now()
    const grouped=!!key && key===recent.current.key&&stamp-recent.current.stamp<700
    recent.current={key:key??'',stamp}
    set(h=>({past:grouped?h.past:[...h.past.slice(-99),h.now],now:next,future:[]}))
  }
  function change(patch:Partial<Design>,key?:string){
    if(Object.entries(patch).every(([k,v])=>log.now.d[k as keyof Design]===v))return
    replace({...log.now,d:applyEdit(log.now.d,patch)},key)
  }
  function undo(){
    recent.current.key=''
    set(h=>h.past.length?{past:h.past.slice(0,-1),now:h.past.at(-1)!,future:[h.now,...h.future]}:h)
  }
  function redo(){
    recent.current.key=''
    set(h=>h.future.length?{past:[...h.past,h.now],now:h.future[0],future:h.future.slice(1)}:h)
  }
  return {now:log.now,replace,undo,redo,change,canUndo:!!log.past.length,canRedo:!!log.future.length}
}
