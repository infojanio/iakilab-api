import { useEffect, useState } from 'react'
import { fieldDateTime, fieldOperations, type AuditCorrection, type CorrectionKind } from '../services/field-operations'

export function FieldCorrections({kind,id,lab}:{kind:CorrectionKind;id:string;lab?:string}){
 const [records,setRecords]=useState<AuditCorrection[]>([])
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 useEffect(()=>{
  let active=true
  fieldOperations.corrections(kind,id,lab).then(rows=>{if(active)setRecords(rows)})
   .catch(error=>{if(active)setError(error.message)})
  return()=>{active=false}
 },[id,kind,lab])
 return <details>
  <summary>Histórico de correções{records.length>0&&' ('+records.length+')'}</summary>
  {records.length>0&&<ul>{records.map(record=><li key={record.id}>
   <strong>{record.reason}</strong> · {record.description} · {record.authorName} · {fieldDateTime(record.recordedAt)}
  </li>)}</ul>}
  <form onSubmit={async event=>{
   event.preventDefault()
   if(busy)return
   const element=event.currentTarget
   const form=new FormData(element)
   setBusy(true);setError('')
   try{
    const entry=await fieldOperations.addCorrection(kind,id,{
     reason:String(form.get('reason')??''),description:String(form.get('description')??''),
    },lab)
    setRecords(current=>[...current,entry])
    element.reset()
   }catch(error){setError(error instanceof Error?error.message:'Não foi possível registrar a correção.')}
   finally{setBusy(false)}
  }}>
   <fieldset disabled={busy}>
    <label className="field">Motivo da correção<input name="reason" required maxLength={1000}/></label>
    <label className="field">Informação corrigida<textarea name="description" required maxLength={2000}/></label>
    {error&&<p role="alert" className="error">{error}</p>}
    <button className="button small">Registrar correção</button>
   </fieldset>
  </form>
 </details>
}
