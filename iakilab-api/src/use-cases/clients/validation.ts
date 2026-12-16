export type PersonType = 'PF' | 'PJ'
export const normalizeDocument = (value:string) => value.replace(/[\s./-]/g,'').replace(/[a-z]/g,c=>c.toUpperCase())

export function inferPersonType(value:string): PersonType | undefined {
 const doc=normalizeDocument(value)
 if (/^\d{11}$/.test(doc)) return 'PF'
 if (/^[A-Z0-9]{12}\d{2}$/.test(doc)) return 'PJ'
}

export function validDocument(value:string,type=inferPersonType(value)) {
 const doc=normalizeDocument(value)
 if (!type || type!==inferPersonType(doc) || /^(\d)\1+$/.test(doc)) return false
 // Receita Federal: os 12 caracteres do CNPJ têm peso numérico ASCII menos 48.
 const digits=Array.from(doc,c=>c.charCodeAt(0)-48)
 for(let n=doc.length-2;n<doc.length;n++){
  let sum=0
  for(let i=0;i<n;i++) sum+=digits[i]*(type==='PF'?n+1-i:2+(n-1-i)%8)
  const mod=sum%11
  if(digits[n] !== (mod<2?0:11-mod)) return false
 }
 return true
}

export function validPhone(value:string){
 const number=value.replace(/[\s().-]/g,'')
 if(number.startsWith('+')&&!number.startsWith('+55'))return /^\+[1-9]\d{6,14}$/.test(number)
 return /^[1-9][1-9](?:[2-5]\d{7}|9\d{8})$/.test(number.replace(/^\+55/,''))
}

import type { ClientData } from '../../repositories/prisma/Iprisma/clients-repository.js'
import { AppError } from '../../domain.js'

export function clientFields(data:Partial<ClientData>, current?:ClientData) {
 const fields={...data}
 if(data.phone && !validPhone(data.phone)) throw new AppError(422,'INVALID_CLIENT_PHONE')
 if(current && data.document===undefined && !data.personType && data.tradeName===undefined) return fields
 const document=normalizeDocument(data.document??current?.document??'')
 const personType=data.personType??current?.personType??inferPersonType(document)
 if(!personType)throw new AppError(422,'CLIENT_PERSON_TYPE_REQUIRED')
 if(document&&!validDocument(document,personType)) throw new AppError(422,'INVALID_CLIENT_DOCUMENT')
 const tradeName=personType==='PJ'?(data.tradeName??current?.tradeName)||null:null
 return {...fields,personType,document,tradeName}
}
