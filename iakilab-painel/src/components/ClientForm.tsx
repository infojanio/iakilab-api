import {useState,type FormEvent,type ChangeEvent} from 'react'
import {Modal} from './common'
import {ApiError,request} from '../services/api'
import type {ClientDTO} from '../types/report'
import {clientErrors,documentMask,inferPersonType,normalizeDocument,phoneMask,validPhone,type PersonType} from '../services/validation'
import './client-form.css'

// Count significant characters so that punctuation inserted by the mask never
// sends the cursor to the end. Deleting a separator also deletes its neighbour.
function maskedChange(event:ChangeEvent<HTMLInputElement>,previous:string,format:(s:string)=>string){
 const input=event.currentTarget
 const significant=(s:string)=>s.replace(/[\s()./-]/g,'')
 const caret=input.selectionStart??input.value.length
 let offset=significant(input.value.slice(0,caret)).length
 let raw=significant(input.value)
 if(input.value.length<previous.length&&raw===significant(previous)){
  if((event.nativeEvent as InputEvent).inputType==='deleteContentBackward')offset=Math.max(0,offset-1)
  raw=raw.slice(0,offset)+raw.slice(offset+1)
 }
 const value=format(raw)
 let position=0
 while(position<value.length&&significant(value.slice(0,position)).length<offset)position++
 requestAnimationFrame(()=>{if(document.activeElement===input&&input.value===value)input.setSelectionRange(position,position)})
 return value
}

type Props={
 client?:ClientDTO;clients:ClientDTO[];scope:string
 onClose:()=>void;onOpen:(client:ClientDTO)=>void;onSaved:()=>void
}
export function ClientForm({client,clients,scope,onClose,onOpen,onSaved}:Props){
 const original=client?.document??''
 const initial=client?client.personType??inferPersonType(original):'PF'
 const [personType,setType]=useState<PersonType|undefined>(initial)
 const [documents,setDocuments]=useState({PF:initial==='PF'?documentMask(original,'PF'):'',PJ:initial==='PJ'?documentMask(original,'PJ'):''})
 const [fields,setFields]=useState({name:client?.name??'',tradeName:client?.tradeName??'',email:client?.email??'',
  phone:client?.phone&&validPhone(client.phone)?phoneMask(client.phone):client?.phone??'',address:client?.address??''})
 const [touched,touch]=useState<Record<string,boolean>>({})
 const [submitted,submit]=useState(false)
 const [saving,save]=useState(false)
 const [failure,fail]=useState('')
 const [fresh,setFresh]=useState<ClientDTO[]>()
 const company=personType==='PJ'
 const documentValue=personType?documents[personType]:original
 const normalized=normalizeDocument(documentValue)
 const duplicate=normalized&&(fresh??clients).find(c=>c.id!==client?.id&&normalizeDocument(c.document)===normalized)
 const errors=clientErrors({...fields,document:documentValue,personType})
 if(duplicate)errors.document='Já existe um cliente com este documento.'
 const error=(key:string)=>(submitted||touched[key])?errors[key]:undefined
 function select(type:PersonType){
  if(!personType)setDocuments({...documents,[type]:original})
  setType(type);fail('')
 }
 async function persist(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  if(saving)return
  submit(true);fail('')
  if(Object.keys(errors).length){
   const form=event.currentTarget
   requestAnimationFrame(()=>form.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus())
   return
  }
  save(true)
  try{
   const {name,tradeName,phone,email,address}=fields
   await request('/clients'+(client?'/'+encodeURIComponent(client.id):'')+scope,{
    method:client?'PATCH':'POST',
    body:JSON.stringify({name:name.trim(),personType,document:normalized,...(company&&{tradeName:tradeName.trim()}),
     phone:phone.trim(),email:email.trim(),address:address.trim()}),
   })
   onSaved()
  }catch(e){
   if(e instanceof ApiError&&e.status===409){
    fail('Já existe um cliente com este documento.')
    const rows=await request<ClientDTO[]>('/clients'+scope).catch(()=>undefined)
    if(rows)setFresh(rows)
   }else fail(e instanceof Error?e.message:'Não foi possível salvar o cliente.')
  }finally{save(false)}
 }
 function field(key:keyof typeof fields|'document',label:string,placeholder:string,autoComplete:string,maxLength:number){
  const value=key==='document'?documentValue:fields[key]
  const issue=error(key)
  return <div className="field">
   <label htmlFor={'client-'+key}>{label}{key==='name'?' *':''}</label>
   <input id={'client-'+key} name={key} value={value} placeholder={placeholder} maxLength={maxLength}
    required={key==='name'} readOnly={key==='document'&&!personType}
    type={key==='email'?'email':key==='phone'?'tel':'text'} autoComplete={autoComplete}
    inputMode={key==='document'&&personType==='PF'?'numeric':undefined}
    aria-invalid={!!issue} aria-describedby={issue?'client-error-'+key:undefined}
    onBlur={()=>touch(old=>({...old,[key]:true}))}
    onChange={event=>{
     fail('')
     if(key==='document'){
      if(personType)setDocuments({...documents,[personType]:maskedChange(event,value,v=>documentMask(v,personType))})
     }else setFields({...fields,[key]:key==='phone'?maskedChange(event,value,phoneMask):event.target.value})
    }}/>
   {issue&&<small className="error" role="alert" id={'client-error-'+key}>{issue}</small>}
   {issue&&key==='document'&&duplicate&&<button type="button" className="button small" onClick={()=>onOpen(duplicate)}>Abrir cadastro existente</button>}
  </div>
 }
 return <Modal title={client?'Editar cliente':'Novo cliente'} onClose={()=>{if(!saving)onClose()}}>
  <form className="client-form" noValidate onSubmit={persist} aria-busy={saving}>
   <fieldset disabled={saving}><legend>Identificação</legend>
    <fieldset className="client-type"><legend>Tipo de pessoa *</legend>
     {(['PF','PJ'] as const).map(type=><label key={type}>
      <input type="radio" name="personType" value={type} required checked={personType===type}
       aria-invalid={!!error('personType')} aria-describedby={error('personType')?'client-type-error':undefined}
       onChange={()=>select(type)}/>{type==='PF'?'Pessoa física':'Pessoa jurídica'}
     </label>)}
    </fieldset>
    {error('personType')&&<small className="error" id="client-type-error" role="alert">{errors.personType}</small>}
    {!initial&&<p>Confirme o tipo de pessoa. Documento original: {original||'não informado'}.</p>}
    <div className="client-grid">
     {field('name',company?'Razão social':personType?'Nome completo':'Nome',company?'Ex.: Empresa de Saneamento Ltda.':'Ex.: Maria da Silva',company?'organization':'name',200)}
     {field('document',company?'CNPJ':personType?'CPF':'Documento',company?'00.000.000/0000-00':personType?'000.000.000-00':'','off',32)}
    </div>
    {company&&field('tradeName','Nome fantasia (opcional)','Ex.: Saneamento Regional','off',200)}
   </fieldset>
   <fieldset disabled={saving}><legend>Contato e endereço</legend>
    <div className="client-grid">
     {field('phone','Telefone','(00) 00000-0000','tel',40)}
     {field('email','E-mail','nome@empresa.com.br','email',254)}
    </div>
    {field('address','Endereço cadastral','Rua, número, bairro, cidade e UF','street-address',500)}
   </fieldset>
   {failure&&!duplicate&&<p role="alert" className="error">{failure}</p>}
   <footer className="modal-actions">
    <button type="button" className="button" disabled={saving} onClick={onClose}>Cancelar</button>
    <button className="button primary" disabled={saving}>{saving?'Salvando…':client?'Salvar alterações':'Cadastrar cliente'}</button>
   </footer>
  </form>
 </Modal>
}
