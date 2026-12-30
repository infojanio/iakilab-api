import type { BenchField, BenchPackage, Method } from './bench'
import { eligibleVersions } from './bench'
import { searchTerm } from './analytical'

export const groupOf=(f:BenchField)=>{
 if(f.expression==='VISUAL')return 'Avaliação visual e sensorial'
 if(f.inputs)return 'Indicadores calculados'
 if(f.group==='BACTERIOLOGICAL')return 'Microbiológicos'
 if(!f.key.startsWith('soil-'))return 'Físico-químicos'
 const n=Number(f.key.slice(5))
 return n>=29&&n<=35?'Elementos':n>=23&&n<=28?'Textura':'Química do solo'
}

export function serviceStatus(pack: BenchPackage, methods: Method[], today: string) {
  const {items,validFrom,validUntil} = pack.definition
  const fields = items.flatMap(i=>i.parameters)
  const missing = items.filter(i=>!eligibleVersions(i,methods).length)
  const pending = fields.filter(f=>!f.reference?.trim() || f.reference==='Critério ainda não confirmado')
  const dates = (validFrom && validFrom.slice(0,10)>today) || (validUntil && validUntil.slice(0,10)<today)
  return {total:fields.length, pending:pending.length, missing:missing.map(m=>m.name),
    status: dates?'Fora da vigência':missing.length?'Revisar métodos':pending.length?'Revisar referências':'Configurado'}
}

// Uma busca só altera a visualização. A ordem da cópia continua sendo a do modelo.
export function matchesField(field: BenchField, query: string) {
  return searchTerm([field.label,field.unit,field.method,field.key].join(' ')).includes(searchTerm(query))
}

export function selectedFields(fields: BenchField[], keys: Set<string>) {
  return fields.filter(f=>keys.has(f.key)).map(f=>structuredClone(f))
}

export function parseCases(text:string, fields:BenchField[]) {
  const readings:Record<string,string>={}, expected:Record<string,string>={}
  for(const line of text.split(/\r?\n/).filter(l=>l.trim())) {
    const parts=line.split(/[;\t]/).map(v=>v.trim())
    const [key,value,answer]=parts
    const matches=fields.filter(f=>f.key===key || f.label===key)
    if(parts.length!==3 || !value || !answer || matches.length!==1 || Object.hasOwn(readings,matches[0].key))
      throw new Error('Confira o parâmetro, a leitura e o valor esperado na linha de '+key+'. Use a chave em caso de nomes repetidos.')
    readings[matches[0].key]=value
    expected[matches[0].key]=answer
  }
  if(!Object.keys(readings).length)throw new Error('Informe ao menos uma linha de teste.')
  return {readings,expected}
}


// Nomes registrados no inventário das aulas de configuração de análises.
const trainingPackages = new Set([
  'Água tratada 007 Demo', 'Água 007 Demo', 'Efluentes 007 Demo', 'Solo 007 Demo',
  'Pacote Água 007 Demo', 'Pacote Efluentes 007 Demo', 'Pacote Solo 007 Demo',
])
export const isTrainingPackage = (pack: BenchPackage) => trainingPackages.has(pack.definition.name.trim())

// A sugestão ordena opções do laboratório. Nunca troca a versão contratada.
export function orderSheetOptions(packages:BenchPackage[], methods:Method[], service:string, today:string) {
  const words=(value:string)=>value.toLocaleLowerCase('pt-BR').normalize('NFD')
    .replace(/[\u0300-\u036f]/g,'').split(/[^a-z0-9]+/)
    .filter(word=>word && !['analise','analises','de','da','do','das','dos','para','e','quimica'].includes(word))
    .map(word=>word==='efluentes'?'efluente':word)
  const terms=words(service)
  return packages.filter(pack=>!isTrainingPackage(pack)).map(pack=>{
    const {items,name,model,purpose,matrix}=pack.definition
    const status=serviceStatus(pack,methods,today)
    const ready=status.status==='Configurado' && items.some(i=>i.required) && items.every(i=>!!i.methodId)
    const labels=words([name,model,purpose].filter(Boolean).join(' '))
    const compatible=!(terms.includes('solo') && matrix!=='SOIL') &&
      !((terms.includes('agua')||terms.includes('efluente')) && matrix!=='WATER')
    const suggested=ready && compatible && terms.length>0 && terms.every(word=>labels.includes(word))
    return {pack,ready,suggested,total:status.total}
  }).sort((a,b)=>Number(b.suggested)-Number(a.suggested)||Number(b.ready)-Number(a.ready)||
    a.pack.definition.name.localeCompare(b.pack.definition.name,'pt-BR'))
}

export function documentaryReview(d:Method['definition']) {
  return d.kind==='DIRECT' && !!d.reportPanel && !d.formulaNote &&
    !!d.parameters?.length && d.parameters.every(f=>!f.dualUnit && f.precision===undefined)
}

export function modelProfile(name:string,matrix:string) {
  if(matrix==='SOIL')return /ambiental/i.test(name)
    ? {segment:'Ambiental',family:'Solo ambiental',purpose:'Investigação ambiental do solo'}
    : {segment:'Agrícola',family:'Solo agrícola',purpose:'Caracterização agronômica do solo'}
  if(/irrigação/i.test(name))return {segment:'Agrícola',family:'Irrigação',purpose:'Avaliação da água para irrigação'}
  const family=/piscina/i.test(name)?'Piscinas':/efluente|esgoto/i.test(name)?'Efluentes':
    /poço|piezômetro/i.test(name)?'Água subterrânea':/superficial/i.test(name)?'Água superficial':'Água'
  const purpose:Record<string,string>={
    'Piscinas':'Controle da água de piscina','Efluentes':'Caracterização de efluente',
    'Água subterrânea':'Caracterização de água subterrânea','Água superficial':'Monitoramento de água superficial'
  }
  return {segment:'Ambiental',family,purpose:purpose[family]??''}
}

export function sheetChanges(before:BenchPackage, after:BenchPackage) {
  if(!before.familyId||before.familyId!==after.familyId||before.definition.matrix!==after.definition.matrix)
    return []
  const changes:string[]=[]
  const a=before.definition,b=after.definition
  for(const [key,label] of Object.entries({name:'Nome',source:'Fonte',model:'Modelo',context:'Contexto',
    origin:'Origem',purpose:'Finalidade',validFrom:'Início',validUntil:'Fim',potability:'Avaliação de potabilidade'})){
    const field=key as keyof typeof a
    if(a[field]!==b[field])changes.push(label+' · '+(a[field]??'—')+' → '+(b[field]??'—'))
  }
  const group=(d:typeof a)=>{
    const rows=new Map<string,string[]>()
    for(const item of d.items)for(const parameter of item.parameters){
      const list=rows.get(parameter.key)??[]
      list.push(JSON.stringify([item.methodId,item.familyId,item.required,parameter],
        (_,value)=>value&&typeof value==='object'&&!Array.isArray(value)?
          Object.fromEntries(Object.keys(value).sort().map(key=>[key,value[key]])):value))
      rows.set(parameter.key,list)
    }
    return rows
  }
  const old=group(a),current=group(b)
  for(const key of new Set([...old.keys(),...current.keys()])){
    if(!old.has(key))changes.push('Incluído · '+key)
    else if(!current.has(key))changes.push('Removido · '+key)
    else if(JSON.stringify(old.get(key))!==JSON.stringify(current.get(key)))changes.push('Configuração alterada · '+key)
  }
  return changes
}
