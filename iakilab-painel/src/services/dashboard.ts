import type { Report } from '../types/report'

export function nextReportAction(report: Report, admin: boolean) {
  if (report.status === 'ASSINADO') return ''
  if (report.emissionStatus === 'ISSUED') return 'Conferir assinatura'
  if (report.status === 'RASCUNHO') return 'Continuar rascunho'
  if (report.status === 'AGUARDANDO_VALIDACAO') return admin ? 'Validar laudo' : 'Aguardar validação'
  if (report.status === 'VALIDADO') {
    if (report.signatureStatus === 'PENDING') return 'Emissão em andamento'
    if (report.signatureStatus === 'FAILED') return admin ? 'Tentar emissão novamente' : 'Falha na emissão'
    return admin ? 'Emitir e assinar' : 'Aguardar emissão e assinatura'
  }
  return ''
}
