import { resolve } from 'node:path'
import PDFKit from 'pdfkit'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import QRCode from 'qrcode'
import type { ReportRecord } from '../repositories/prisma/Iprisma/reports-repository.js'
import { hasPdfSignature } from './pdf-signature-fields.js'
import { AppError } from '../domain.js'

const ink = '#183638'
const teal = '#14595B'
const margin = 42
type LaboratoryHeader = string | {name:string; document?:string|null; phone?:string|null; city?:string|null; street?:string|null; postalCode?:string|null}
type ReportLayout = Pick<ReportRecord, 'kind' | 'identification'> & { draftData: unknown }

function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function records(value: unknown) {
  return Array.isArray(value) ? value.map(object) : []
}

function value(input: unknown) {
  return typeof input === 'string' ? input.trim() : ''
}

function shown(input: unknown, fallback = 'Não informado') {
  return value(input) || fallback
}

function date(input: unknown) {
  const text = value(input)
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  return iso ? iso[3] + '/' + iso[2] + '/' + iso[1] : text
}

async function renderStructured(report: ReportLayout, laboratory: LaboratoryHeader): Promise<Buffer> {
  const draft = object(report.draftData)
  const document = new PDFKit({
    size: 'A4',
    margin,
    font: resolve('assets/fonts/DejaVuSans.ttf'),
  })
  const chunks: Buffer[] = []
  const finished = new Promise<Buffer>((resolve, reject) => {
    document.on('data', (chunk: Buffer) => chunks.push(chunk))
    document.on('end', () => resolve(Buffer.concat(chunks)))
    document.on('error', reject)
  })
  const width = document.page.width - 2 * margin
  const bottom = () => document.page.height - margin

  function header() {
    const profile = typeof laboratory==='string'?{name:laboratory}:laboratory
    const laboratoryName = profile.name
    const contact = [
      [profile.street,profile.city,profile.postalCode&&'CEP '+profile.postalCode].filter(Boolean).join(' · '),
      [profile.document&&'CNPJ '+profile.document,profile.phone].filter(Boolean).join(' · '),
    ].filter(Boolean)
    if (laboratoryName.trim().toLowerCase() === 'labmoura') {
      const y = document.y
      const left = margin + 94
      const identityWidth = width - 94
      document.image(resolve('assets/brands/labmoura.jpeg'), margin, y, { fit: [84, 42] })
      document
        .fillColor(teal)
        .fontSize(10)
        .text('LAB MOURA ANÁLISE DE ÁGUA, EFLUENTES E CONSULTORIA AMBIENTAL LTDA', left, y, {
          width: identityWidth,
        })
      for (const line of contact)
        document.fillColor(ink).fontSize(8).text(line, left, document.y, { width: identityWidth })
      document.x = margin
      document.y = Math.max(document.y, y + 48)
      document.moveDown(0.55)
      return
    }
    document.fillColor(teal).fontSize(13).text(laboratoryName)
    for(const line of contact) document.fillColor(ink).fontSize(8).text(line)
    document.moveDown(0.55)
  }

  function paragraph(text: string, size = 9) {
    document.fillColor(ink).fontSize(size).text(text, margin, document.y, { width })
  }

  function ensure(height: number) {
    if (document.y + height > bottom()) document.addPage()
  }

  function heading(text: string) {
    ensure(55)
    document.moveDown(0.55)
    document.fillColor(teal).fontSize(12).text(text, margin, document.y, { width })
    document.moveDown(0.35)
  }

  function fields(rows: [string, unknown][]) {
    for (const [label, content] of rows) paragraph(label + ': ' + shown(content))
  }

  function table(headers: string[], proportions: number[], rows: string[][]) {
    const widths = proportions.map((part) => part * width)
    const padding = 5
    document.fontSize(8)
    const measure = (text: string, column: number) =>
      document.heightOfString(text || ' ', {
        width: widths[column] - 2 * padding,
      })
    const height = (cells: string[]) => Math.ceil(Math.max(...cells.map(measure))) + 2 * padding

    function draw(cells: string[], rowHeight: number, label: boolean) {
      const y = document.y
      let x = margin
      cells.forEach((cell, column) => {
        document
          .rect(x, y, widths[column], rowHeight)
          .fillAndStroke(label ? '#DFEEED' : '#FFFFFF', '#B9D0D0')
        document
          .fillColor(ink)
          .fontSize(8)
          .text(cell, x + padding, y + padding, {
            width: widths[column] - 2 * padding,
          })
        x += widths[column]
      })
      document.x = margin
      document.y = y + rowHeight
    }

    const headerHeight = height(headers)
    ensure(headerHeight + 25)
    draw(headers, headerHeight, true)
    for (const row of rows) {
      let remaining = row
      do {
        if (document.y + 25 > bottom()) {
          document.addPage()
          document.fontSize(8)
          draw(headers, headerHeight, true)
        }
        const available = bottom() - document.y - 2 * padding - 1
        const cells = remaining.map((cell, column) => {
          if (measure(cell, column) <= available) return cell
          let low = 1
          let high = cell.length
          while (low < high) {
            const middle = Math.ceil((low + high) / 2)
            if (measure(cell.slice(0, middle), column) <= available) low = middle
            else high = middle - 1
          }
          const boundary = cell.lastIndexOf(' ', low)
          return cell.slice(0, boundary > low / 2 ? boundary : low)
        })
        draw(cells, height(cells), false)
        remaining = remaining.map((cell, column) => cell.slice(cells[column].length).trimStart())
        if (remaining.some(Boolean)) {
          document.addPage()
          document.fontSize(8)
          draw(headers, headerHeight, true)
        }
      } while (remaining.some(Boolean))
    }
    document.moveDown(0.5)
  }

  const identification = shown(report.identification, 'A definir')
  header()
  if (report.kind === 'SOIL') {
    const parameters = records(draft.soilParameters)
    const samples = records(draft.soilSamples)
    for (let first = 0; first < Math.max(samples.length, 1); first += 3) {
      if (first > 0) {
        document.addPage()
        header()
      }
      const group = samples.slice(first, first + 3)
      heading('ANÁLISE DE SOLO · ' + identification)
      fields([
        ...(object(draft.sheet).name ? [['Ficha de origem',value(object(draft.sheet).name)+' · v'+object(draft.sheet).version] as [string, unknown]] : []),
      ...(draft.orderReference ? [['Ordem de serviço', draft.orderReference] as [string, unknown]] : []),
        ['Cliente', draft.customerName],
        ['CPF / CNPJ', draft.document],
        ['Propriedade', draft.property],
        ['Município', draft.municipality],
        ['Solicitante', draft.requester],
        ['Cultura', draft.crop],
        ['Chegada das amostras', date(draft.entryDate)],
        ['Envio dos resultados', date(draft.resultSentDate)],
      ])
      if (!group.length) continue
      heading('Grupo de amostras ' + (first / 3 + 1) + ' de ' + Math.ceil(samples.length / 3))
      group.forEach((sample, index) =>
        fields([
          ['Amostra ' + (first + index + 1), sample.identification],
          ['Código analítico', sample.analyticalCode],
          ['Profundidade', sample.depth],
          ...(sample.receivedDate ? [['Recebimento da amostra', date(sample.receivedDate)] as [string, unknown]] : []),
          ...(sample.originalIdentification ? [['Identificação original', sample.originalIdentification] as [string, unknown]] : []),
          ...(sample.property ? [['Propriedade da amostra', sample.property] as [string, unknown]] : []),
        ]),
      )
      const definitions = new Map(parameters.map((parameter) => [value(parameter.id), parameter]))
      const results = group.map((sample) => object(sample.results))
      for (const result of results) {
        for (const id of Object.keys(result)) {
          if (!definitions.has(id)) definitions.set(id, { parameter: id })
        }
      }
      const detailed=[...definitions.values()].some(row=>value(row.reference)||value(row.method))
      if(detailed){
        table(
          ['Parâmetro','Unidade',...group.map((_,i)=>'Amostra '+(first+i+1)),'Método analítico','Referência / Valor orientador'],
          [0.21,0.11,...group.map(()=>0.30/group.length),0.16,0.22],
          [...definitions].map(([id,row])=>[
            shown(row.parameter,id),shown(row.unit,'—'),
            ...results.map(result=>shown(result[id],draft.orderSource&&Object.hasOwn(result,id)?'Pendente':'—')),
            shown(row.method,'—'),shown(row.reference,'—'),
          ]),
        )
        continue
      }
      table(
        ['Parâmetro', 'Unidade', ...group.map((_, i) => 'Amostra ' + (first + i + 1))],
        [0.31, 0.15, ...group.map(() => 0.54 / group.length)],
        [...definitions].map(([id, parameter]) => [
          [shown(parameter.parameter, id), value(parameter.method), value(parameter.reference)].filter(Boolean).join(' · '),
          shown(parameter.unit, '—'),
          ...results.map((result) => shown(result[id], draft.orderSource && Object.hasOwn(result,id) ? 'Pendente' : '—')),
        ]),
      )
    }
  } else {
    heading('RELATÓRIO DE ENSAIO Nº ' + identification)
    heading('1. Identificação do cliente')
    fields([
      ['Interessado', draft.customerName],
      ['CPF / CNPJ', draft.document],
      ['Endereço', draft.address],
      ['Município', draft.municipality],
      ['Solicitante', draft.requester],
      ['Contato', [draft.phone, draft.email].map(value).filter(Boolean).join(' · ')],
    ])
    heading('2. Informações de amostragem')
    fields([
      ...(object(draft.sheet).name ? [['Ficha de origem',value(object(draft.sheet).name)+' · v'+object(draft.sheet).version] as [string, unknown]] : []),
      ...(draft.orderReference ? [['Ordem de serviço', draft.orderReference] as [string, unknown]] : []),
      ...(draft.sampleCode ? [['Código interno', draft.sampleCode] as [string, unknown]] : []),
      ...(draft.sampleOriginalIdentification ? [['Identificação original', draft.sampleOriginalIdentification] as [string, unknown]] : []),
      ['Identificação da amostra', draft.sampleType],
      ['Local', draft.sampleOrigin],
      ...(draft.sampleLocality ? [['Localidade',draft.sampleLocality] as [string,unknown]] : []),
      ['Município da coleta', draft.sampleMunicipality],
      [
        'Data / hora da coleta',
        [date(draft.collectionDate), value(draft.collectionTime)].filter(Boolean).join(' · '),
      ],
      [
        'Latitude / longitude',
        [draft.latitude, draft.longitude].map(value).filter(Boolean).join(' / '),
      ],
      [
        'Recebimento',
        [date(draft.entryDate), value(draft.arrivalTime)].filter(Boolean).join(' · '),
      ],
      ['Coletor', draft.collectionAgent],
      ['Chuva durante a coleta', draft.rainCondition],
      ['Referências e critérios de comparação', draft.normativeReference],
      ['Enquadramento', draft.classification],
    ])
    const field = records(draft.fieldResults)
    if (field.length) {
      heading('Medições de campo')
      table(['Parâmetro','Resultado','Unidade','Data'],[0.4,0.22,0.18,0.2],
        field.map(row => [shown(row.parameter),shown(row.result,'Pendente'),shown(row.unit,'—'),date(row.assayDate)||'—']))
    }
    const results = records(draft.waterResults).filter(row=>!(value(row.id).startsWith('os-bancada-')&&
      value(row.parameter).trim().toLowerCase()==='registro de bancada'))
    function waterTable(title: string, rows: Record<string, unknown>[]) {
      heading(title)
      if (!rows.length) {
        paragraph('Nenhum ensaio selecionado para este grupo.')
        return
      }
      const lq=rows.some(row=>value(row.quantificationLimit))
      table(
        ['Parâmetro', 'Resultado', 'Data do ensaio', 'Unidade', ...(lq?['LQ']:[]), 'Critério de comparação', 'Método analítico'],
        lq?[.17,.11,.12,.10,.08,.23,.19]:[.19,.12,.13,.11,.24,.21],
        rows.map((row) => [
          shown(row.parameter),
          shown(row.result, draft.orderSource ? 'Pendente' : '—'),
          date(row.assayDate) || '—',
          shown(row.unit, '—'),
          ...(lq?[shown(row.quantificationLimit,'—')]:[]),
          shown(row.reference, 'Referência não configurada'),
          shown(row.method, '—'),
        ]),
      )
    }
    const visual = results.filter(row=>row.group==='PHYSICOCHEMICAL'&&
      ['dyes','floating','waste','taste','visualOil'].includes(value(row.parameterKey)))
    if(visual.length)waterTable('Avaliação visual e sensorial',visual)
    waterTable(
      '3. Ensaios físico-químicos',
      results.filter((row) => row.group === 'PHYSICOCHEMICAL'&&!visual.includes(row)),
    )
    waterTable(
      '4. Ensaios bacteriológicos',
      results.filter((row) => row.group === 'BACTERIOLOGICAL'),
    )
    const other = results.filter(
      (row) => row.group !== 'PHYSICOCHEMICAL' && row.group !== 'BACTERIOLOGICAL',
    )
    if (other.length) waterTable('Outros ensaios', other)
  }

  heading('Metodologia, recomendações e observações')
  fields([
    ['Metodologia', draft.methodology],
    ['Recomendações', draft.recommendations],
    ...(draft.receiptRemarks ? [['Ressalvas de recebimento', draft.receiptRemarks] as [string, unknown]] : []),
    ['Observações', draft.notes],
  ])
  heading('Responsabilidade técnica')
  fields([
    ['Responsável técnico', draft.technicianName],
    ['Registro profissional', draft.technicianRegistration],
    ['Data de emissão informada', date(draft.issuedDate)],
  ])
  document.end()
  return finished
}

export async function renderReportPreview(report: ReportLayout, laboratory: LaboratoryHeader) {
  const pdf = await PDFDocument.load(await renderStructured(report, laboratory))
  const font = await pdf.embedFont(StandardFonts.HelveticaBold)
  for (const page of pdf.getPages()) {
    page.drawText('PRÉVIA PARA CONFERÊNCIA · SEM EMISSÃO OU ASSINATURA', {
      x: margin,
      y: page.getHeight() - 25,
      size: 8,
      font,
      color: rgb(0.4, 0.25, 0.1),
    })
  }
  return Buffer.from(await pdf.save())
}

export async function renderReportPdf(
  report: ReportLayout,
  laboratory: LaboratoryHeader,
  verificationUrl: URL,
  original?: Buffer,
) {
  const bytes = original ?? (await renderStructured(report, laboratory))
  let pdf: PDFDocument
  try {
    pdf = await PDFDocument.load(bytes, { updateMetadata: false })
  } catch {
    throw new AppError(422, 'REPORT_PDF_CANNOT_BE_RENDERED')
  }
  if (original && hasPdfSignature(pdf)) {
    throw new AppError(422, 'ALREADY_SIGNED_ORIGINAL')
  }
  // Verification gets its own page so an imported report never has text covered by a QR.
  const page = pdf.addPage([595.28, 841.89])
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const image = await pdf.embedPng(await QRCode.toBuffer(verificationUrl.href, { width: 320 }))
  page.drawText('Verificação do laudo', {
    x: 48,
    y: 770,
    size: 20,
    font,
    color: rgb(0.05, 0.25, 0.25),
  })
  page.drawText('Aponte a câmera para o QR Code ou informe o código no portal.', {
    x: 48,
    y: 730,
    size: 11,
    font,
  })
  page.drawImage(image, { x: 48, y: 470, width: 226, height: 226 })
  page.drawText(verificationUrl.searchParams.get('code')!, {
    x: 48,
    y: 450,
    size: 10,
    font,
  })
  return Buffer.from(await pdf.save({ updateFieldAppearances: false }))
}
