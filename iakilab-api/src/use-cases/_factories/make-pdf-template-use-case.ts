import { PdfTemplateUseCase } from '../reports/pdf-template.js'

export function makePdfTemplateUseCase(...dependencies: ConstructorParameters<typeof PdfTemplateUseCase>) {
  return new PdfTemplateUseCase(...dependencies)
}
