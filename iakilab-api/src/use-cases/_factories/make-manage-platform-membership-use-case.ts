import { ManagePlatformMembershipUseCase } from '../users/manage-platform-membership.js'

export function makeManagePlatformMembershipUseCase(
  ...dependencies: ConstructorParameters<typeof ManagePlatformMembershipUseCase>
) {
  return new ManagePlatformMembershipUseCase(...dependencies)
}
