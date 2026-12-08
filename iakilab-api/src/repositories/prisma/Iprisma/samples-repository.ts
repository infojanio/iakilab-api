import type { SampleArrivalInput } from '../../../lib/field-record-input.js'
import type { InspectionDecision, Sample } from '@prisma/client'

export type SampleData = Pick<
  Sample,
  'identification' | 'type' | 'origin' | 'status' | 'analyses'
> & { collectedAt: Date } & Partial<Pick<Sample, 'collectionPoint' | 'property' | 'plot' | 'depth'>>

export type CreateSampleData = SampleData | (
  Omit<SampleData, 'origin' | 'status'> & { serviceOrderId: string }
)

export type SampleLabel = Pick<Sample, 'id' | 'identification' | 'origin'> & {
  serviceOrderNumber?: string
  bottles?: { number: number; location: string }[]
}

export type InspectionData = {
  decision: InspectionDecision
  condition: string
  reason?: string
  arrival?:SampleArrivalInput
}

export type SampleWorkflow =
  | { action: 'receive'; inspection: InspectionData; userId: string; userName: string }
  | { action: 'start' }
  | { action: 'result'; result: string; equipment?: { deviceId: string; parameter?: string }[]; analyst?: { id: string; name: string } }
  | { action: 'correct-result'; result: string; previous: string; reason: string; userId: string; userName: string }

export interface SamplesRepository {
  listSamples(lab: string): Promise<Sample[]>
  sample(lab: string, id: string): Promise<Sample | null>
  sampleLabels(lab: string, ids: string[]): Promise<SampleLabel[]>
  createSample(lab: string, data: CreateSampleData): Promise<Sample | null>
  updateSample(
    lab: string,
    id: string,
    data: Partial<SampleData> & { active?: boolean },
  ): Promise<Sample | null>
  advanceSample(lab: string, id: string, change: SampleWorkflow): Promise<boolean>
}
