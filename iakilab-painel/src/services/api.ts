import { stockMessages } from './stock-messages'
import { issuanceFailureMessage, signingErrors } from './report-signing'

export const API_URL = (import.meta.env.VITE_API_URL ?? '').trim().replace(/\/+$/, '')
export const SECURE_API_ENABLED = import.meta.env.VITE_SECURE_API_ENABLED === 'true' && Boolean(API_URL)

let accessToken: string | null = null
let sessionGeneration = 0
export const setAccessToken = (token: string | null, newSession = false) => {
  if (!token || newSession) sessionGeneration++
  accessToken = token
}
export const notAvailable = (): never => { throw new Error('Integração em desenvolvimento. Nenhum dado foi enviado ou salvo.') }

let renewAccessToken: (() => Promise<void>) | undefined
export const setSessionRenewal = (renew?: () => Promise<void>) => { renewAccessToken = renew }

export class ApiError extends Error {
  constructor(message: string, public status: number, public retryAt?: number, public detail?: unknown) { super(message) }
}

async function readResponse<T>(
  path: string,
  init: RequestInit,
  decode: (response: Response) => Promise<T>,
  {authenticated = true, timeoutMs = 15000, retrySession = true, sessionToken = undefined as string | undefined} = {},
): Promise<T> {
  if (!SECURE_API_ENABLED) return notAvailable()
  const controller = new AbortController()
  const abort = () => controller.abort()
  if (init.signal?.aborted) abort()
  else init.signal?.addEventListener('abort', abort, { once: true })
  const timeout = setTimeout(abort, timeoutMs)
  const headers = new Headers(init.headers)
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const generationAtRequest = sessionGeneration
  const tokenAtRequest = authenticated ? sessionToken ?? accessToken : null
  if (tokenAtRequest) headers.set('Authorization', 'Bearer ' + tokenAtRequest)
  try {
    const response = await fetch(API_URL + path, {
      ...init, headers, signal: controller.signal, credentials: authenticated ? 'include' : 'omit', redirect: 'error',
    })
    if (!response.ok) {
      const canRenew = !/^\/(sessions|password)(?:\/|$)/.test(path) && path !== '/users/me'
      if (response.status === 401 && tokenAtRequest && canRenew && retrySession && renewAccessToken && generationAtRequest === sessionGeneration) {
        if (accessToken === tokenAtRequest) await renewAccessToken()
        if (accessToken && generationAtRequest === sessionGeneration) return readResponse(path, init, decode, { authenticated, timeoutMs, retrySession: false })
      }
      if (response.status === 401 && tokenAtRequest && accessToken === tokenAtRequest && canRenew && generationAtRequest === sessionGeneration) {
        setAccessToken(null)
        window.dispatchEvent(new Event('iakilab:unauthorized'))
      }
      const platformBackup = path === '/platform/backup'
      const issuance = path.endsWith('/issue') || path.includes('/issue?')
      const draftImport = path.startsWith('/reports/drafts/import-pdf')
      const orderDraft = /^\/reports\/(?:drafts|[^/?]+\/submit)(?:\?|$)/.test(path) ||
        (init.method === 'PATCH' && /^\/reports\/[^/?]+(?:\?|$)/.test(path))
      const officialOrder = /\/official-pdfs(?:[/?]|$)/.test(path)
      const methodBench = /^\/bench(?:\?|$)/.test(path) || /^\/service-orders\/[^/]+\/samples\//.test(path)
      const a1Configuration = path.startsWith('/reports/a1/configuration')
      const sampleWorkflow = /^\/samples\/[^/]+\/(inspection|analysis\/(start|result))(?:\?|$)/.test(path)
      const rectification = /^\/reports\/[^/]+\/(rectifications|rectification-pdf)(?:\?|$)/.test(path)
      const stock = path.startsWith('/inventory')
      const collectionRoute = path.startsWith('/collection-routes')
      const managingUser = (path === '/users' && init.method === 'POST') ||
        (path.startsWith('/users/') && (init.method === 'PATCH' || init.method === 'DELETE'))
      const managingPlatform = /^\/(laboratories|subscriptions|plans)(?:[/?]|$)/.test(path)
      const detail = platformBackup || path === '/sessions' || managingPlatform || managingUser || issuance || draftImport || orderDraft || methodBench || officialOrder || a1Configuration || sampleWorkflow || rectification || collectionRoute || stock ? await response.json().catch(() => null) : null
      const known = typeof detail?.code === 'string' && Object.hasOwn(signingErrors, detail.code)
      const duplicateImport = draftImport && response.status === 409 && detail?.code === 'DUPLICATE_RECORD'
      const workflowMessage = sampleWorkflow ? ({
        ORDER_BULK_POINTS_CHANGED: 'Um dos pontos não pertence a esta OS ou já mudou. Atualize a página e confira a seleção.',
        ORDER_ROUTES_CHANGED: 'As rotas desta OS mudaram. Atualize a lista e confira antes de continuar.',
        ORDER_DISPATCH_PENDING: 'Registre a saída de todas as rotas antes de confirmar os impressos.',
        ORDER_PRINTING_REQUIRED: 'Confirme a impressão da OS, das fichas e das etiquetas antes do recebimento.',
        ORDER_RECEPTION_CHANGED: 'O recebimento mudou. Reabra a OS para conferir as caixas e amostras pendentes.',
        ORDER_COLLECTION_PENDING: 'Registre a execução dos pontos da rota antes de concluir o recebimento.',
        ORDER_RECEPTION_EMPTY: 'Esta OS não tem amostras para receber.',
        ORDER_ALREADY_CLOSED: 'Esta ordem de serviço já foi encerrada.',
        ORDER_PLANNING_UNAVAILABLE: 'Esta ordem de serviço não está disponível para planejar coleta.',
        FIELD_BOX_RECEIPT_REQUIRED: 'Registre a chegada da caixa e selecione-a antes da inspeção.',
        FIELD_RECEIVED_BOTTLES_INVALID: 'Confira os frascos. Se houver falta, informe a divergência e registre ressalva ou rejeição.',
        SAMPLE_ALREADY_INSPECTED: 'A inspeção já foi registrada. Confira o histórico da amostra.',
        SAMPLE_REJECTED: 'A amostra foi rejeitada e está disponível para avaliação de recoleta.',
        SAMPLE_INSPECTION_REQUIRED: 'Registre a inspeção antes de iniciar a análise.',
        SAMPLE_ANALYSIS_STATE_CONFLICT: 'A etapa de análise mudou. Confira a situação da amostra.',
      } as Record<string,string>)[detail?.code] : undefined
      const rectificationMessage = rectification || issuance ? ({
        RECTIFICATION_DISABLED: 'A retificação está desativada neste ambiente.',
        RECTIFICATION_ALREADY_EXISTS: 'Já existe uma versão posterior. Abra o histórico do laudo para continuar.',
        RECTIFICATION_REQUIRES_ISSUED_REPORT: 'A retificação só pode partir de um laudo emitido.',
        ALREADY_SIGNED_ORIGINAL: 'Envie o PDF corrigido exportado sem assinatura digital.',
        INVALID_PDF: 'Não foi possível ler o PDF corrigido.',
      } as Record<string,string>)[detail?.code] : undefined
      const userMessage = managingUser ? ({
        EMAIL_ALREADY_REGISTERED: 'Este e-mail já está cadastrado.',
        INVALID_LABORATORY_ROLE: 'Selecione o perfil ADMIN ou ANALISTA.',
        INVALID_LABORATORY_ID: 'Selecione um laboratório válido.',
        ACTIVE_LABORATORY_NOT_FOUND: 'O laboratório selecionado não está disponível.',
        LABORATORY_USER_NOT_FOUND: 'Usuário não encontrado no laboratório selecionado.',
        INVALID_REQUEST: 'Revise os dados do usuário.',
      } as Record<string,string>)[detail?.code] : undefined
      const collectionMessage = collectionRoute ? ({
        COLLECTION_PREPARATION_BLOCKED: detail?.message || 'Regularize as pendências antes da saída.',
        PREPARATION_INVALID_BOTTLE: 'As associações incluem um frasco que não pertence mais à rota. Confira o planejamento.',
        PREPARATION_REFERENCE_NOT_FOUND: 'Um aparelho, evento ou lote selecionado está indisponível neste laboratório.',
        PREPARATION_INVALID_ADJUSTMENT: 'Selecione um ajuste anterior deste aparelho.',
        PREPARATION_FUTURE_EVENT: 'Informe uma data e hora de evento já ocorrido.',
        EQUIPMENT_RELEASE_REQUIRES_EVIDENCE: 'Conclua a manutenção e registre uma verificação aprovada ou calibração conforme após a intervenção antes de liberar o equipamento.',
        INVALID_PDF: 'Selecione um arquivo PDF válido.',
        PDF_REQUIRED: 'Selecione a evidência em formato PDF.',
        PAYLOAD_TOO_LARGE: 'O arquivo excede o limite do envio.',
        FIELD_RECORD_REQUIRED: 'Preencha a ficha de campo antes de salvar.',
        FIELD_MEASUREMENT_REQUIRED: 'Preencha as medições obrigatórias para o ponto e as amostras coletadas.',
        FIELD_MEASUREMENT_INVALID: 'Confira os parâmetros, valores e horários conforme o perfil de coleta.',
        FIELD_BOX_RECEIPT_UNAVAILABLE: 'A caixa já foi recebida ou a rota ainda não tem frascos coletados.',
        FIELD_RECOLLECTION_UNAVAILABLE: 'A amostra já tem substituta programada ou não está rejeitada.',
        COLLECTION_SAMPLE_UNAVAILABLE: 'Uma das amostras está indisponível. Confira as amostras da OS e reabra o planejamento.',
        FIELD_SAMPLE_NUMBERS_EXHAUSTED: 'O laboratório atingiu o limite de números de amostra de quatro dígitos.',
        COLLECTION_ROUTE_NOT_EDITABLE: 'A rota já saiu para campo. Atualize o detalhe.',
        COLLECTION_ROUTE_ALREADY_DISPATCHED: 'A saída já foi registrada. Atualize o detalhe.',
        COLLECTION_STOP_NOT_EXECUTABLE: 'A execução já foi registrada ou a saída da rota ainda está pendente.',
        COLLECTION_STOP_NOT_RESCHEDULABLE: 'O ponto já foi remarcado ou precisa de um registro de coleta parcial ou não realizada.',
        COLLECTION_INVALID_COLLECTOR: 'Selecione um coletador ativo deste laboratório.',
        COLLECTION_INVALID_BOTTLES: 'Confira os frascos. A execução parcial exige uma parte dos frascos previstos.',
        COLLECTION_ORDER_LINK_CONFLICT: 'Uma das amostras está indisponível ou vinculada a outra OS. Nenhuma alteração foi salva.',
        COLLECTION_EXECUTION_PENDING: 'A rota já foi concluída ou ainda tem pontos sem execução.',
        COLLECTION_INVALID_STOP_ORDER: 'A ordem informada precisa incluir todos os pontos desta rota.',
        DUPLICATE_RECORD: path.includes('/preparation/') ? 'O código já está cadastrado ou o evento já foi corrigido.' : 'O planejamento foi atualizado por outra sessão. Atualize a página.',
        INVALID_REQUEST: 'Revise os dados preenchidos.',
      } as Record<string,string>)[detail?.code] : undefined
      const stalePdfUpload = rectification && detail?.code === 'REPORT_REVISION_OR_STAGE_CONFLICT'
      const platformMessage = managingPlatform || managingUser ? ({
        REPORT_ZIP_EMPTY: 'Nenhum laudo assinado foi emitido no período selecionado.',
        REPORT_ZIP_FILE_UNAVAILABLE: 'Um PDF está indisponível ou não passou na verificação de integridade. Nenhum ZIP foi entregue.',
        REPORT_ZIP_FAILED: 'Não foi possível gerar o ZIP. Tente novamente.',
        LABORATORY_USER_LIMIT_REACHED: 'O limite de vínculos ativos do plano foi atingido.',
        SUBSCRIPTION_SAME_PLAN: 'Selecione um plano diferente do atual.',
        SUBSCRIPTION_PERIOD_OVERLAP: 'O período informado se sobrepõe a outra vigência.',
        SUBSCRIPTION_NOT_CURRENT: 'A vigência mudou. Atualize a página e confira a assinatura.',
        SUBSCRIPTION_HAS_FUTURE_PERIOD: 'Cancele o período futuro antes de programar o encerramento.',
        SUBSCRIPTION_CANCELLATION_SCHEDULED: 'Desfaça o cancelamento programado antes de renovar.',
        INVALID_SUBSCRIPTION_PERIOD: 'Confira as datas da vigência.',
        ACTIVE_LABORATORY_OR_PLAN_NOT_FOUND: 'O laboratório ou plano selecionado está indisponível.',
        ACTIVE_USER_NOT_FOUND: 'Nenhuma conta ativa foi encontrada para o e-mail informado.',
      } as Record<string,string>)[detail?.code] : undefined
      const orderDraftMessage = orderDraft || methodBench || officialOrder || issuance ? ({
        REPORT_SOURCE_MATRIX: 'Confira se todas as amostras pertencem à matriz do modelo.',
        REPORT_SOURCE_SAMPLES: 'Uma ou mais amostras estão indisponíveis para este laudo.',
        REPORT_SOURCE_PENDING: 'Registre os resultados pendentes na bancada e atualize o rascunho antes de enviá-lo à revisão.',
        REPORT_SOURCE_REQUIRED: 'Confira datas, identificação e resultados obrigatórios de cada amostra antes de enviar à revisão.',
        SOIL_INSPECTION_REQUIRED: 'A amostra precisa ser aceita ou aceita com ressalva no recebimento.',
        SOIL_UNIT_CLARIFICATION: 'A unidade mg/cm³ exige esclarecimento técnico. Confira a unidade de origem antes de calcular.',
        REPORT_SOIL_APPROVAL_REQUIRED: 'Aplique as fichas de solo aprovadas de todas as amostras antes de enviar o laudo à revisão.',
        OFFICIAL_ORDER_NOT_CLOSED:'Encerre o recebimento da OS antes de gerar a via oficial.',
        OFFICIAL_ORDER_VERSION_CHANGED:'A versão mudou. Atualize a situação antes de gerar outra via.',
        BENCH_ALREADY_CONSUMED:'Já existe uma baixa deste lote para o ensaio. Confira o histórico de estoque.',
        BENCH_BATCH_METHOD:'Selecione ensaios da mesma versão de método.',
        BENCH_REVISION_CONFLICT:'Uma revisão mudou. Recarregue os registros antes de salvar.',
        BENCH_INSPECTION:'O preenchimento depende do aceite na inspeção.',
        BENCH_SOIL_SOURCE_CHANGED:'A ficha primária precisa estar aprovada na revisão vinculada. Atualize a origem dos indicadores e confira o cálculo.',
        BENCH_INCOMPLETE:'Confira entradas pendentes e alertas antes de enviar à revisão.',
        BENCH_CALCULATION_REQUIRED:'Esta versão exige um teste de cálculo antes da aprovação.',
        BENCH_KNOWN_CASE:'Os valores esperados precisam corresponder aos resultados do caso conhecido.',
        BENCH_SAMPLE_LINKED:'A amostra tem ensaios atribuídos e deve permanecer vinculada à OS.',
        BENCH_INPUT_MISSING:'Confira as entradas necessárias e selecione a revisão aprovada da ficha primária desta amostra.',
        BENCH_PROCEDURE_REQUIRED:detail?.message || 'Vincule o método analítico aprovado.',
        BENCH_PACKAGE_INVALID:'Confira a vigência, a matriz, as versões e os itens obrigatórios do pacote.',
        BENCH_ASSIGNMENT:'Confira a matriz, o recebimento e a aprovação da versão do método.',
        REPORT_BENCH_CHANGED:'Aplique e confira as revisões aprovadas dos ensaios antes de prosseguir.',
        REPORT_SOIL_ANALYSIS_CHANGED: 'A análise de solo mudou desde a conferência. Atualize o rascunho com as novas fichas aprovadas.',
        REPORT_CALCULATION_REQUIRED: 'Confira se a OS foi encerrada e se todas as amostras têm uma ficha de cálculo aprovada e apta.',
        REPORT_CALCULATION_REFRESH: 'Os resultados do laudo devem corresponder à ficha aprovada. Atualize da origem e confira os cálculos.',
        REPORT_SOURCE_REFRESH: 'Os resultados da origem mudaram. Abra a edição, use Atualizar da origem e salve o rascunho.',
        REPORT_SOURCE_CONFLICT: 'O vínculo das amostras deste rascunho não pode ser alterado.',
        REPORT_RESULTS_REQUIRED: 'Registre os resultados antes de enviar à revisão.',
      } as Record<string,string>)[detail?.code] : undefined
      const backupMessage = platformBackup ? ({
        BACKUP_DISABLED:'A exportação pelo painel está desativada neste ambiente.',
        BACKUP_IN_PROGRESS:'Já existe um backup em andamento.',
        BACKUP_DRAIN_TIMEOUT:'O backup não começou. Após 30 segundos, ainda havia operações em andamento. A pausa foi liberada. Aguarde a conclusão das operações e tente novamente.',
        BACKUP_EXPORT_FAILED:'A exportação falhou. Confira a configuração do backup, as ferramentas, o espaço e o volume no servidor.',
      } as Record<string,string>)[detail?.code] : undefined
      const stockMessage = stock ? stockMessages[detail?.code] : undefined
      const message = backupMessage ?? stockMessage ?? orderDraftMessage ?? platformMessage ?? collectionMessage ?? userMessage ?? (stalePdfUpload ? 'A versão do rascunho mudou. Recarregue o laudo antes de anexar o PDF.' : rectificationMessage) ?? workflowMessage ?? (duplicateImport
        ? 'Já existe um laudo com esse número neste laboratório. Abra o laudo existente na lista ou informe outro número se este for um novo laudo.'
        : known ? issuance ? issuanceFailureMessage(detail.code) : signingErrors[detail.code] : undefined) ?? {
        401: path === '/sessions' ? 'E-mail ou senha inválidos.' : 'Sessão expirada. Entre novamente.',
        403: 'Acesso não autorizado.',
        404: 'Registro não encontrado.',
        409: 'O documento ainda não está disponível.',
        429: 'Muitas solicitações. Aguarde um momento e tente novamente.',
      }[response.status] ?? `Não foi possível concluir a consulta (HTTP ${response.status}).`
      const retryAfter = response.headers.get('Retry-After')
      const retryAt = retryAfter && /^\d+$/.test(retryAfter) ? Date.now() + Number(retryAfter) * 1000
        : retryAfter ? Date.parse(retryAfter) : undefined
      throw new ApiError(message, response.status, Number.isFinite(retryAt) ? retryAt : undefined, path === '/sessions' ? detail : undefined)
    }
    return await decode(response)
  } catch (error) {
    if (error instanceof ApiError) throw error
    throw new Error('Não foi possível conectar à API. Verifique a conexão e tente novamente.')
  } finally {
    clearTimeout(timeout)
    init.signal?.removeEventListener('abort', abort)
  }
}

export function request<T>(path: string, init: RequestInit = {}, options?: {authenticated?:boolean;timeoutMs?:number;sessionToken?:string}): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')
  return readResponse(path, { ...init, headers }, async response => (
    response.status === 204 ? undefined as T : await response.json() as T
  ), options)
}

export function authorizedPdfUrl(value?: string): string | null {
  if (!value || !SECURE_API_ENABLED) return null
  try {
    const base = new URL(API_URL + '/')
    const pdf = new URL(value, base)
    if (pdf.origin !== base.origin || !['https:', 'http:'].includes(pdf.protocol) || pdf.username || pdf.password) return null
    const prefix = base.pathname + 'pdf/'
    if (!pdf.pathname.startsWith(prefix) || !/^[a-f0-9-]{36}$/i.test(pdf.pathname.slice(prefix.length))) return null
    return pdf.href
  } catch {
    return null
  }
}

export async function requestPdf(value: string): Promise<Blob> {
  const authorized = authorizedPdfUrl(value)
  if (!authorized || !accessToken) throw new ApiError('PDF indisponível nesta sessão.', 403)
  const path = authorized.slice(API_URL.length)
  return readResponse(path, { headers: { Accept: 'application/pdf' } }, decodePdf)
}

export function requestReportPreview(path: string, init: RequestInit = {}, signal?: AbortSignal): Promise<Blob> {
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/pdf')
  return readResponse(path, { ...init, headers, signal }, decodePdf, { timeoutMs: 30_000 })
}

async function decodePdf(response: Response) {
  if (response.headers.get('Content-Type')?.split(';')[0].trim() !== 'application/pdf') {
    throw new ApiError('A API não retornou um PDF válido.', 502)
  }
  return response.blob()
}


export function downloadPlatformBackup() {
 return readResponse('/platform/backup', {
  method:'POST', headers:{'Content-Type':'application/json',Accept:'application/octet-stream'},
  body:JSON.stringify({confirmed:true}),
 }, async response=>{
  const sha256=response.headers.get('X-Iakilab-Backup-Sha256')??''
  const filename=/filename="(iakilab-[0-9TZ-]+\.age)"/.exec(response.headers.get('Content-Disposition')??'')?.[1]
  if(!filename||!/^[a-f0-9]{64}$/.test(sha256)||response.headers.get('Content-Type')!=='application/octet-stream')
   throw new ApiError('A API retornou um pacote de backup inesperado.',502)
  return {filename,sha256,blob:await response.blob()}
 },{timeoutMs:540_000})
}

export function downloadLaboratoryReports(id: string, from: string, signal?: AbortSignal) {
  const path = '/laboratories/' + encodeURIComponent(id) + '/reports.zip'
  const query = from ? '?from=' + encodeURIComponent(from) : ''
  return readResponse(path + query, { signal, headers: { Accept: 'application/zip' } }, async response => {
    const filename = 'laudos-' + id.toLowerCase() + '.zip'
    if (response.headers.get('Content-Type') !== 'application/zip' ||
        response.headers.get('Content-Disposition') !== 'attachment; filename="' + filename + '"')
      throw new ApiError('A API não retornou o ZIP esperado.', 502)
    const blob = await response.blob()
    if (!blob.size || (response.headers.has('Content-Length') && Number(response.headers.get('Content-Length')) !== blob.size))
      throw new ApiError('O download do ZIP ficou incompleto. Tente novamente.', 502)
    return { filename, blob }
  }, { timeoutMs: 540_000 })
}
