import { ManageCollectionRoutesUseCase } from '../collection-routes/manage-collection-routes.js'

export function makeCollectionRoutesUseCase(
  ...dependencies: ConstructorParameters<typeof ManageCollectionRoutesUseCase>
) {
  return new ManageCollectionRoutesUseCase(...dependencies)
}
