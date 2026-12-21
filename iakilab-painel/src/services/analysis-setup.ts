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
