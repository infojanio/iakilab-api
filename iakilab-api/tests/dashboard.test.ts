import { expect, it } from 'vitest'
import { sampleMatrices } from '../src/use-cases/dashboard/sample-matrices.js'

it('agrupa grafias da mesma matriz sem juntar outros tipos de água', () => {
  const rows = sampleMatrices([
    { name:'Água tratada', count:7 }, { name:' Água  Tratada ', count:3 },
    { name:'Água bruta', count:4 }, { name:'Água potável', count:2 }, { name:' ', count:1 },
  ])
  expect(rows[0]).toEqual({id:'TREATED_WATER',name:'Água tratada',count:10})
  expect(rows.map(r=>r.id)).toEqual(['TREATED_WATER','RAW_WATER','DRINKING_WATER','UNCLASSIFIED'])
  expect(rows.reduce((sum,row)=>sum+row.count,0)).toBe(17)
})
