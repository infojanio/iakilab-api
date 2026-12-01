import { ManageCollectionPlanningUseCase } from '../collection-routes/manage-collection-planning.js'

export function makeCollectionPlanningUseCase(...args:ConstructorParameters<typeof ManageCollectionPlanningUseCase>) {
 return new ManageCollectionPlanningUseCase(...args)
}
