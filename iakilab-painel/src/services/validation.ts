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

function mask(value:string,pattern:string){
 let out='',i=0
 for(const token of pattern){
  if(i===value.length)break
  out+=token==='#'?value[i++]:token
 }
 return out+value.slice(i)
}
export function documentMask(value:string,type:PersonType){
 return mask(normalizeDocument(value),type==='PF'?'###.###.###-##':'##.###.###/####-##')
}
export function phoneMask(value:string){
 const n=value.replace(/[\s().-]/g,'')
 if(n.startsWith('+')&&!n.startsWith('+55'))return n
 const local=n.replace(/^\+55/,'')
 return (n.startsWith('+55')?'+55 ':'')+mask(local,local.length>10?'(##) #####-####':'(##) ####-####')
}
export function clientErrors(data:{personType?:PersonType;name:string;document:string;phone:string;email:string}){
 const errors:Record<string,string>={}
 if(!data.personType)errors.personType='Selecione o tipo de pessoa'
 if(!data.name.trim())errors.name=data.personType==='PJ'?'Informe a razão social':'Informe o nome completo'
 if(data.document.trim()&&data.personType&&!validDocument(data.document,data.personType))
  errors.document=data.personType==='PF'?'Informe um CPF válido':'Informe um CNPJ válido'
 if(data.phone.trim()&&!validPhone(data.phone))errors.phone=/^\+(?!55)/.test(data.phone)?'Informe um telefone internacional válido':'Informe o telefone com DDD'
 const email=data.email.trim()
 if(email&&!/^(?!\.)(?!.*\.\.)([a-z0-9_'+\-.]*)[a-z0-9_+-]@([a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$/i.test(email))errors.email='Informe um e-mail válido'
 return errors
}
