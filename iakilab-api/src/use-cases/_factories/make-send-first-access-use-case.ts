import { SendFirstAccessUseCase } from '../users/send-first-access.js'

export function makeSendFirstAccessUseCase(...dependencies: ConstructorParameters<typeof SendFirstAccessUseCase>) {
  return new SendFirstAccessUseCase(...dependencies)
}
