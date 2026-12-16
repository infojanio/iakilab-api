// Indices correspond to the stable index0…index10 results of calculateSoil.
export const primaryKeys = ['soil-2','soil-3','soil-9','soil-35','soil-6','soil-5'] as const
export function indicatorInputs(key:string,sodium:boolean){
 const bases=sodium?[0,1,2,3]:[0,1,2]
 switch(key){
  case 'index9':
  case 'index10': return [0,1]
  case 'index0': return bases
  case 'index2':
  case 'index4': return [...bases,5]
  default: return [...bases,4]
 }
}
export function requiredInputs(keys:string[],sodium:boolean){
 return new Set(keys.flatMap(key=>indicatorInputs(key,sodium)).map(i=>'soil'+i))
}
