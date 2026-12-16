import {templates, type Definition} from './calculation.js'

// The original fixtures remain valid inputs for stored definitions and known cases.
const [direct, ,pigments,water,soil,well,micro,effluent,primary,indicators]=templates
if(water.kind!=='DIRECT'||well.kind!=='DIRECT'||soil.kind!=='DIRECT')throw Error('Invalid bench template')

export const library:Definition[]=[
  {...well,name:'Água para consumo e poços — registro multiparâmetro',
    criteria:'Resultados finais de água. Selecione o serviço e a referência de laudo no pacote.',
    parameters:water.parameters.map(field=>field.group==='BACTERIOLOGICAL'
      ? {...field,expression:'PRESENCE',volume:'100 mL',unit:'100 mL'}
      : {...field,expression:'LIMIT',required:field.key!=='freeChlorine'&&field.required})},
  {...micro,name:'Ficha de microbiologia de água'},
  pigments,
  {...effluent,name:'Ficha de resultados finais de efluentes'},
  {...direct,criteria:'Ensaios avulsos com leitura numérica e unidade.'},
  {...soil,templateId:'soilComplete',name:'Análise de solo — registro completo de resultados',
   parameters:[...soil.parameters,{key:'soil-7',label:'CTC a pH 7 (T)',unit:'cmolc/dm³',required:false}]
    .sort((a,b)=>Number(a.key.slice(5))-Number(b.key.slice(5)))},
  {...primary,name:'Fertilidade do solo — resultados primários'},
  {...indicators,name:'Fertilidade do solo — cálculo de indicadores',
   criteria:'Confira Na, conversão de K e Na em massa e precisão. Desative a conversão para aceitar apenas unidades de carga.'},
]
