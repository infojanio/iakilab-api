import { z } from 'zod'

export const required = z.string().trim().min(1).max(200)
export const text = z.string().max(10000)
const result = z
  .object({
    id: required,
    parameter: required,
    unit: z.string().max(60),
    method: text,
    reference: text,
    quantificationLimit: z.string().max(40).optional(),
    group: z.enum(['PHYSICOCHEMICAL', 'BACTERIOLOGICAL', 'SOIL']),
  })
  .strict()
export const draft = z
  .object({
    reportKind: z.enum(['WATER', 'SOIL']),
    templateVersion: z.literal('1'),
    sheet: z.strictObject({id:z.uuid(),version:z.number().int().positive(),name:required}).optional(),
    identification: required,
    orderReference: text.optional(),
    sampleCode: text.optional(),
    sampleOriginalIdentification: text.optional(),
    receiptRemarks: text.optional(),
    fieldResults: z.array(result.extend({ result: text, assayDate: z.union([z.literal(''),z.iso.date()]) })).max(300).optional(),
    orderSource: z.object({
      orderId: z.uuid(),
      requestId: z.uuid(),
      sampleIds: z.array(z.uuid()).min(1).max(100).refine(ids => new Set(ids).size === ids.length),
      bench: z.record(z.uuid(),text),
      calculations: z.record(z.uuid(), z.number().int().positive()).optional(),
      resultChoices: z.record(z.string().max(160),z.uuid()).optional(),
      assays: z.record(z.uuid(),z.object({
        sampleId:z.uuid(),methodId:z.uuid(),methodVersion:z.number().int().positive(),revision:z.number().int().positive(),
      }).strict()).optional(),
      soilAnalysisRequired: z.literal(true).optional(),
    }).strict().optional(),
    customerName: required,
    waterResults: z
      .array(
        result.extend({
          result: text,
          assayDate: z.union([z.literal(''), z.iso.date()]),
          parameterKey: z.string().max(40).optional(),
          origin: z.enum(['INSTRUMENT','FIELD','WORKSHEET','BENCH']).optional(),
          sourceId: z.string().max(60).optional(),
          disposition: z.string().max(500).optional(),
        }),
      )
      .max(300)
      .optional(),
    soilParameters: z.array(result).max(300).optional(),
    soilSamples: z
      .array(
        z
          .object({
            id: required,
            analyticalCode: text,
            identification: text,
            depth: text,
            originalIdentification: text.optional(),
            property: text.optional(),
            receivedDate: z.union([z.literal(''),z.iso.date()]).optional(),
            results: z.record(required, text),
          })
          .strict(),
      )
      .max(100)
      .optional(),
    document: text.optional(),
    address: text.optional(),
    phone: text.optional(),
    email: text.optional(),
    technicianName: text.optional(),
    sampleOrigin: text.optional(),
    sampleType: text.optional(),
    entryDate: text.optional(),
    collectionDate: text.optional(),
    collectionTime: text.optional(),
    collectionAgent: text.optional(),
    notes: text.optional(),
    municipality: text.optional(),
    requester: text.optional(),
    property: text.optional(),
    crop: text.optional(),
    resultSentDate: text.optional(),
    issuedDate: text.optional(),
    sampleMunicipality: text.optional(),
    sampleLocality: text.optional(),
    latitude: text.optional(),
    longitude: text.optional(),
    arrivalTime: text.optional(),
    rainCondition: text.optional(),
    normativeReference: text.optional(),
    classification: text.optional(),
    methodology: text.optional(),
    recommendations: text.optional(),
    technicianRegistration: text.optional(),
  })
  .strict()
export const revision = z.object({ revision: z.number().int().min(1) }).strict()
const previewDraft = draft.extend({
  identification: z.string().trim().max(200),
  customerName: z.string().trim().max(200),
})
export function draftData(body: unknown, mode: 'save' | 'preview' = 'save') {
  const data = (mode === 'preview' ? previewDraft : draft).parse(body)
  return {
    identification: data.identification,
    customerName: data.customerName,
    kind: data.reportKind,
    draftData: data,
  }
}
