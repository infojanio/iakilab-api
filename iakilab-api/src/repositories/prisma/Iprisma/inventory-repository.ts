import type { z } from 'zod'
import type { draftInput, entryInput, itemInput, movementFilters, movementInput } from '../../../use-cases/inventory/input.js'
import type { PreparationActor } from './collection-preparation-repository.js'

export type InventoryDraft = z.infer<typeof draftInput>
export type InventoryCommand =
 | { action: 'overview' }
 | { action: 'movements'; filters: z.infer<typeof movementFilters> }
 | { action: 'item'; id?: string; data: z.infer<typeof itemInput> }
 | { action: 'entry'; data: z.infer<typeof entryInput> }
 | { action: 'movement'; data: z.infer<typeof movementInput> }
 | { action: 'settings'; warningDays: number }
 | { action: 'draft'; id: string; data: InventoryDraft }
 | { action: 'finalize'; id: string; revision: number }
 | { action: 'reverse'; id: string; reason: string }

export interface InventoryRepository {
 execute(lab: string, actor: PreparationActor, command: InventoryCommand): Promise<unknown>
}
