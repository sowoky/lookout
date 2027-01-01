import {useEffect,useId,useLayoutEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {CircleHelp} from 'lucide-react'

export const hint=(title:string,body:string)=>({'data-tip':body,'data-topic':title})

export function Help({label,children}:{label:string;children:string}){
  return <button type="button" className="hint" {...hint(label,children)}
    aria-label={label+' help'}><CircleHelp size={14}/></button>
}

type Target={el:Element;title:string;body:string;point?:{x:number;y:number}}
const tappable='.hint,.axes>button,.alternatives tbody tr,.prop-compare [data-tip],.scale'
// A single, measured popup for mouse, keyboard and touch. Position it beside
// narrow panels so the explanation doesn't cover the value being changed.
export function Tooltips(){
  const [current,set]=useState<Target>()
  const box=useRef<HTMLDivElement>(null)
  const id=useId()
  useEffect(()=>{
    let timer=0, active:Element|undefined, pinned:Element|undefined
    const hide=()=>{
      clearTimeout(timer)
      pinned=active=undefined
      set(undefined)
    }
    const leave=()=>{
      if(pinned)return
      clearTimeout(timer)
      timer=window.setTimeout(hide,110)
    }
    function show(el:Element,delay:number,point?:Target['point']){
      const body=el.getAttribute('data-tip'),title=el.getAttribute('data-topic')
      if(!body||!title)return
      clearTimeout(timer)
      const reveal=()=>{
        if(!el.isConnected)return
        active=el
        set({el,body,title,point})
      }
      if(delay)timer=window.setTimeout(reveal,delay)
      else reveal()
    }
    const over=(e:PointerEvent)=>{
      if(e.pointerType==='touch'||e.buttons||pinned)return
      const target=e.target as Element
      if(box.current?.contains(target)){clearTimeout(timer);return}
      const el=target.closest('[data-tip]')
      if(!el){leave();return}
      if(el===active){clearTimeout(timer);return}
      show(el,active?90:320)
    }
    const focus=(e:FocusEvent)=>{
      const target=e.target as Element
      if(target.matches(':focus-visible')){
        const el=target.closest('[data-tip]')
        if(el)show(el,0)
      }
    }
    const click=(e:MouseEvent)=>{
      const el=(e.target as Element).closest(tappable)
      if(!el){if(!box.current?.contains(e.target as Node))hide();return}
      if(el===pinned){hide();return}
      pinned=el
      show(el,0)
    }
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape')hide()}
    const part=(e:Event)=>{
      if(pinned)return
      const detail=(e as CustomEvent<Target>).detail
      if(!detail){hide();return}
      clearTimeout(timer)
      timer=window.setTimeout(()=>{active=detail.el;set(detail)},180)
    }
    const down=(e:PointerEvent)=>{
      const target=e.target as Element
      if(!box.current?.contains(target)&&!target.closest(tappable))hide()
    }
    document.addEventListener('pointerover',over)
    document.addEventListener('pointerout',leave)
    document.addEventListener('focusin',focus)
    document.addEventListener('focusout',hide)
    document.addEventListener('pointerdown',down)
    document.addEventListener('click',click)
    document.addEventListener('keydown',key)
    document.addEventListener('quad-part',part)
    window.addEventListener('scroll',hide,true)
    window.addEventListener('resize',hide)
    window.addEventListener('blur',hide)
    return ()=>{
      clearTimeout(timer)
      document.removeEventListener('pointerover',over)
      document.removeEventListener('pointerout',leave)
      document.removeEventListener('focusin',focus)
      document.removeEventListener('focusout',hide)
      document.removeEventListener('pointerdown',down)
      document.removeEventListener('click',click)
      document.removeEventListener('keydown',key)
      document.removeEventListener('quad-part',part)
      window.removeEventListener('scroll',hide,true)
      window.removeEventListener('resize',hide)
      window.removeEventListener('blur',hide)
    }
  },[])
  useLayoutEffect(()=>{
    const tooltip=box.current
    if(!current||!tooltip)return
    const {el,point}=current
    const anchor=el.getBoundingClientRect()
    const panel=el.closest('.panel,.popup')?.getBoundingClientRect()
    const {width,height}=tooltip.getBoundingClientRect()
    let x=anchor.left+(anchor.width-width)/2,y=anchor.bottom+7
    if(point){x=point.x+16;y=point.y+20}
    else if(panel&&panel.left>width+20){x=panel.left-width-8;y=anchor.top-8}
    else if(panel&&innerWidth-panel.right>width+20){x=panel.right+8;y=anchor.top-8}
    else if(y+height>innerHeight-10)y=anchor.top-height-7
    tooltip.style.left=Math.max(8,Math.min(x,innerWidth-width-8))+'px'
    tooltip.style.top=Math.max(8,Math.min(y,innerHeight-height-8))+'px'
    el.setAttribute('aria-describedby',id)
    return ()=>el.removeAttribute('aria-describedby')
  },[current,id])
  return current&&createPortal(<div className={'tooltip'+(current.point?' part-tip':'')} role="tooltip" ref={box} id={id}>
    <b>{current.title}</b>{current.body}
  </div>,document.body)
}
