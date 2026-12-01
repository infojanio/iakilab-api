import { ReplaceRectificationPdfUseCase } from '../reports/replace-rectification-pdf.js'

export function makeReplaceRectificationPdfUseCase(
  ...dependencies: ConstructorParameters<typeof ReplaceRectificationPdfUseCase>
) {
  return new ReplaceRectificationPdfUseCase(...dependencies)
}
