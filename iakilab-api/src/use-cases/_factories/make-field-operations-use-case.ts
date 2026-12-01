import { ManageFieldOperationsUseCase } from '../collection-routes/manage-field-operations.js'

export function makeFieldOperationsUseCase(...args:ConstructorParameters<typeof ManageFieldOperationsUseCase>) {
 return new ManageFieldOperationsUseCase(...args)
}
