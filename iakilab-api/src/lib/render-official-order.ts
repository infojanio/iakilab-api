import PDFKit from 'pdfkit'
import type { OfficialOrderRepository } from '../repositories/prisma/Iprisma/official-order-repository.js'

type Source = NonNullable<Awaited<ReturnType<OfficialOrderRepository['source']>>>

export function renderOfficialOrder(order: Source, version: number): Promise<Buffer> {
  const doc = new PDFKit({ size: 'A4', margin: 48 })
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    doc.on('data', chunk => chunks.push(chunk))
    doc.on('error', reject)
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.fontSize(13).text(order.laboratory.name)
    doc.moveDown().fontSize(20).text('Ordem de serviço ' + order.number)
    doc.fontSize(12).text('Via oficial · versão ' + version)
    doc.moveDown().text('Encerramento · ' + new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo',
    }).format(order.operationalClosedAt!))
    if (order.client || order.internalUnit) doc.text('Solicitante · ' + (order.internalUnit || order.client?.name))
    if (order.requestedService) doc.text('Serviço · ' + order.requestedService)
    doc.moveDown().font('Helvetica-Bold').text('Amostras').font('Helvetica')
    for (const sample of order.samples) doc.text(sample.identification + ' · ' + sample.type)
    doc.end()
  })
}
