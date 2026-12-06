import { inventoryPilot } from './make-manage-inventory-use-case.js'
import type { LocalPdfStorage } from '../../lib/pdf-storage.js'
import type { CollectionPreparationRepository } from '../../repositories/prisma/Iprisma/collection-preparation-repository.js'
import type { AuthService } from '../auth/auth-service.js'
import { ManageCollectionPreparationUseCase } from '../collection-routes/manage-collection-preparation.js'

export function makeCollectionPreparationUseCase(auth: AuthService, repository: CollectionPreparationRepository, storage: LocalPdfStorage) {
 return new ManageCollectionPreparationUseCase(auth, repository, storage, inventoryPilot())
}
