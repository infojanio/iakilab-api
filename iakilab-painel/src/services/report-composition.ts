import { benchMatrix, eligibleVersions, outputs, type BenchView, type BenchField } from './bench'
import { newDraftId, waterCatalog, soilCatalog } from '../data/report-templates'
import type { ParameterDefinition } from '../types/report-draft'

type Composition = { name:string; lines:ParameterDefinition[]; soilKeys?: Map<string,string> }
const normalize=(value:string)=>value.trim().toLocaleLowerCase('pt-BR').normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/\s+/g,' ')
function identity(row:ParameterDefinition){
  const label=normalize(row.parameter)
  const aliases:Record<string,string>={'temperatura da agua':'temperatura','cloro livre':'cloro residual livre','cloro total':'cloro residual total','condutividade eletrica':'condutividade'}
  const unit=['','—','adimensional'].includes(normalize(row.unit))?'':row.unit.trim()
  return JSON.stringify([row.group,aliases[label]??label,unit])
}

export function missingLines(existing:ParameterDefinition[], lines:ParameterDefinition[]){
  // Cada entrada existente cobre no máximo uma linha do modelo, inclusive técnicas distintas.
  const remaining=[...existing]
  return lines.filter(line=>{
    const index=remaining.findIndex(current=>identity(current)===identity(line)&&
      (!line.method.trim()||!current.method.trim()||normalize(current.method)===normalize(line.method)))
    if(index<0)return true
    remaining.splice(index,1)
    return false
  })
}

export function reportModels(soil:boolean,view?:BenchView):Composition[] {
  const matrix=soil?'SOIL':'WATER'
  const line=(f:BenchField,method='',reference=''):ParameterDefinition=>({
    id:newDraftId(),parameter:f.label,unit:f.unit,method,reference,
    group:soil?'SOIL':f.group==='BACTERIOLOGICAL'?'BACTERIOLOGICAL':'PHYSICOCHEMICAL',
  })
  const models:Composition[]=[{name:'Catálogo completo do laudo',lines:(soil?soilCatalog:waterCatalog).map(f=>({...f,id:newDraftId(),method:'',reference:''}))}]
  if(!view)return models
  for(const t of view.templates){
    if(benchMatrix(t.definition)!==matrix||!t.definition.reportPanel)continue
    const lines=t.fields.map(f=>line(f))
    const soilKeys=soil ? new Map(lines.map((row,i)=>[row.id,t.fields[i].key])) : undefined
    models.push({name:t.definition.name,lines,soilKeys})
  }
  for(const pack of view.packages){
    if(pack.definition.matrix!==matrix)continue
    const lines:ParameterDefinition[]=[]
    let valid=true
    for(const item of pack.definition.items){
      const versions=eligibleVersions(item,view.methods)
      if(versions.length!==1){valid=false;break}
      const fields=outputs(versions[0])
      for(const param of item.parameters){
        if(param.auxiliary)continue
        const f=fields.find(v=>v.key===param.key)
        if(!f){valid=false;break}
        lines.push(line(f,param.analyticalMethod||f.method,param.reference==='Critério ainda não confirmado'?'':param.reference))
      }
    }
    if(valid&&lines.length)models.push({name:pack.definition.name+' · v'+pack.version,lines})
  }
  return models
}


// O modelo de bancada e o catálogo legado de solo compartilham chaves, mas podem
// divergir no rótulo ou na unidade. Nunca reinterpretar um resultado já lançado.
export function composeReport(existing:ParameterDefinition[], model:Composition, filled:Set<string>){
  const updates=new Map<string,ParameterDefinition>()
  const missing=missingLines(existing,model.lines).filter(line=>{
    const key=model.soilKeys?.get(line.id)
    if(!key || filled.has(key) || updates.has(key))return true
    const base=soilCatalog.find(f=>f.id===key)
    const current=existing.find(f=>f.id===key)
    if(!base || !current || current.parameter!==base.parameter || current.unit!==base.unit ||
       current.group!==base.group || current.method || current.reference)return true
    updates.set(key,{...current,parameter:line.parameter,unit:line.unit})
    return false
  })
  return {missing,updates}
}
