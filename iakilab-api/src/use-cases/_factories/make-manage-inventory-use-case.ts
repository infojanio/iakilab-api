import type { InventoryRepository } from '../../repositories/prisma/Iprisma/inventory-repository.js'
import type { AuthService } from '../auth/auth-service.js'
import { ManageInventoryUseCase } from '../inventory/manage-inventory.js'

export function inventoryPilot() {
 return process.env.STOCK_PILOT_LAB_ID
}

export function makeManageInventoryUseCase(auth: AuthService, repository: InventoryRepository) {
 return new ManageInventoryUseCase(auth, repository, inventoryPilot())
}
