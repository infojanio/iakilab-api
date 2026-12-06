import {useEffect,useRef,type ReactNode} from 'react'
import {FlaskConical,ArrowUpRight,Info,Search,FileSearch,X} from 'lucide-react'
import {Link,useLocation} from 'react-router-dom'
import {statusLabels} from '../data/demo'
export function Brand({logoSrc}:{logoSrc?:string} = {}) {
 return <div className="brand">
  {logoSrc
   ? <img className="brand-symbol brand-image" src={logoSrc} alt=""/>
   : <div className="brand-symbol"><FlaskConical size={23} strokeWidth={1.7}/></div>}
  <span>IAki<span className="brand-light">Lab</span><small>INTELIGÊNCIA LABORATORIAL</small></span>
 </div>
}
export function Badge({children,tone='neutral'}:{children:ReactNode;tone?:string}){return <span className={'badge '+tone}>{children}</span>}
export function Status({value}:{value?:string}){return <Badge tone={value?.toLowerCase()}><i/>{statusLabels[value||'']||value||'Não informado'}</Badge>}
export function Heading({eyebrow,title,description,action}:{eyebrow?:string;title:string;description?:string;action?:ReactNode}){return <div className="heading"><div>{eyebrow&&<div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{description && <p>{description}</p>}</div>{action}</div>}
export function Panel({title,subtitle,action,children,className=''}:{title?:string;subtitle?:string;action?:ReactNode;children:ReactNode;className?:string}){return <section className={'panel '+className}>{title&&<div className="panel-head"><div><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div>{action}</div>}{children}</section>}
export function Notice({children,tone='info'}:{children:ReactNode;tone?:string}){return <div className={'notice '+tone}><Info size={18}/><div>{children}</div></div>}
export function usePaths(){const {pathname}=useLocation();const demo=pathname.startsWith('/demo');const platform=pathname.includes('/platform');return {demo,platform,base:(demo?'/demo':'')+(platform?'/platform':'/app')}}
export function Empty({title='Nenhum registro encontrado',description='Os registros aparecerão aqui quando a integração estiver disponível.'}:{title?:string;description?:string}){return <div className="empty"><FileSearch size={28}/><h3>{title}</h3><p>{description}</p></div>}
export function SearchBox({value,onChange,placeholder='Pesquisar…'}:{value:string;onChange:(value:string)=>void;placeholder?:string}){return <label className="search-box"><Search size={17}/><input aria-label={placeholder} placeholder={placeholder} value={value} onChange={e=>onChange(e.target.value)}/></label>}
export function Skeleton(){return <div className="skeletons" aria-label="Carregando" role="status">{[1,2,3,4].map(x=><div className="skeleton" key={x}/>)}</div>}
export function Modal({title,children,onClose}:{title:string;children:ReactNode;onClose:()=>void}){const ref=useRef<HTMLElement>(null);const close=useRef(onClose);close.current=onClose;useEffect(()=>{const prev=document.activeElement as HTMLElement;const overflow=document.body.style.overflow;document.body.style.overflow='hidden';const handler=(e:KeyboardEvent)=>{if(e.key==='Escape'){close.current();return}if(e.key!=='Tab')return;const nodes=Array.from(ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled)')??[]).filter(node=>node.getClientRects().length>0);if(!nodes?.length)return;const first=nodes[0],last=nodes[nodes.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}};document.addEventListener('keydown',handler);return()=>{document.removeEventListener('keydown',handler);document.body.style.overflow=overflow;prev?.focus()}},[]);return <div className="modal-backdrop" onClick={onClose}><section ref={ref} className="modal" role="dialog" aria-modal="true" aria-label={title} onClick={e=>e.stopPropagation()} onKeyDown={e=>e.key==='Escape'&&onClose()}><header><h2>{title}</h2><button autoFocus className="icon-button" aria-label="Fechar" onClick={onClose}><X size={20}/></button></header>{children}</section></div>}
export function MoreLink({to,children}:{to:string;children:ReactNode}){return <Link className="text-link" to={to}>{children}<ArrowUpRight size={15}/></Link>}
