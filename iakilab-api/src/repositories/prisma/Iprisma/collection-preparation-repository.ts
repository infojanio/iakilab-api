import type { z } from 'zod'
import type { deviceInput, equipmentImportInput, EventInput, lotInput, Preparation, RuleInput } from '../../../lib/collection-preparation-input.js'

export type EvidenceFile = { storageKey: string; sha256: string; byteLength: number }
export type PreparationActor = { id: string; name: string }
export type EquipmentImport = z.infer<typeof equipmentImportInput>['items']
export type PreparationCommand =
 | { action: 'catalog' }
 | { action: 'equipment-catalog' }
 | { action: 'import-equipment'; items: EquipmentImport }
 | { action: 'equipment'; id?: string }
 | { action: 'category'; name: string }
 | { action: 'return-device'; id: string; routeId: string; condition: string; damage: boolean }
 | { action: 'device'; id?: string; data: z.infer<typeof deviceInput> }
 | { action: 'event'; id: string; data: EventInput; attachment?: Buffer }
 | { action: 'evidence'; id: string }
 | { action: 'lot'; id?: string; data: z.infer<typeof lotInput> }
 | { action: 'rules'; data: RuleInput[] }
 | { action: 'preview'; id: string; data: Preparation }
 | { action: 'prepare'; id: string; data: Preparation }

export interface CollectionPreparationRepository {
 equipmentCatalog(lab: string): Promise<unknown>
 importEquipment(lab: string, items: EquipmentImport, actor: PreparationActor): Promise<unknown>
 equipment?(lab: string, id?: string): Promise<unknown>
 saveCategory?(lab: string, name: string): Promise<unknown>
 returnDevice?(lab: string, id: string, routeId: string, condition: string, damage: boolean, actor: PreparationActor): Promise<unknown>
 catalog(lab: string): Promise<unknown>
 saveDevice(lab: string, id: string | undefined, data: z.infer<typeof deviceInput>, actor?: PreparationActor): Promise<unknown>
 addEvent(lab: string, id: string, data: EventInput, actor: PreparationActor, evidence?: EvidenceFile): Promise<unknown>
 evidence(lab: string, id: string): Promise<EvidenceFile | null>
 saveLot(lab: string, id: string | undefined, data: z.infer<typeof lotInput>, actor: PreparationActor): Promise<unknown>
 saveRules(lab: string, data: RuleInput[]): Promise<unknown>
 evaluate(lab: string, id: string, data: Preparation, save: boolean): Promise<unknown>
}
