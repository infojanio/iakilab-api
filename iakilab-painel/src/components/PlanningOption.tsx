import { useEffect, useId, useState } from 'react'
import { collectionRoutesService } from '../services/collection-routes'

const defaults = {
 services: ['Análise de água','Análise de efluentes','Análise química de solo','Clorofila e feofitina'],
 sampleTypes: ['Água','Água bruta','Água tratada','Água superficial','Água subterrânea','Água potável','Efluente','Solo'],
}

export function usePlanningOptions(lab?: string) {
 const [catalog,setCatalog]=useState<{ services:string[];sampleTypes:string[] }>()
 useEffect(()=>{
  let active=true
  collectionRoutesService.options(lab).then(rows=>{if(active)setCatalog(rows)}).catch(()=>{})
  return()=>{active=false}
 },[lab])
 function options(kind:keyof typeof defaults) {
  const values=[...defaults[kind],...(catalog?.[kind]??[])]
  return [...new Map(values.map(value=>[value.toLocaleLowerCase('pt-BR'),value])).values()]
   .sort((a,b)=>a.localeCompare(b,'pt-BR'))
 }
 return {services:options('services'),sampleTypes:options('sampleTypes')}
}

export function PlanningOption({label,options,value,onChange,invalid,describedBy}:{
 label:string;options:string[];value:string;onChange:(value:string)=>void;invalid?:boolean;describedBy?:string
}) {
 const inputId=useId()
 const [custom,setCustom]=useState(false)
 return <div>
  <label className="field">{label}
   <select required value={custom?'__other__':value} aria-invalid={invalid} aria-describedby={describedBy} onChange={event=>{
    const option=event.target.value
    setCustom(option==='__other__')
    onChange(option==='__other__'?'':option)
   }}>
    <option value="">Selecione</option>
    {value&&!custom&&!options.includes(value)&&<option>{value}</option>}
    {options.map(option=><option key={option}>{option}</option>)}
    <option value="__other__">Outro</option>
   </select>
  </label>
  {custom&&<label className="field" htmlFor={inputId}>Especifique
   <input id={inputId} required maxLength={200} value={value} onChange={event=>onChange(event.target.value)}
    aria-invalid={invalid} aria-describedby={describedBy}/>
  </label>}
 </div>
}
