import { useSearchParams } from 'react-router-dom'
import { StockAlerts } from '../components/StockAlerts'
import {
  ReversePreparation,
  StockPreparationForm,
} from '../components/StockPreparationForm'
import { inventoryService, type Inventory } from '../services/inventory'
import { useEffect, useState } from 'react'
import {
  EventDetails,
  EventForm,
  LotDetails,
  LotForm,
} from '../components/PreparationCatalog'
import { RouteDispatch } from '../components/RouteDispatch'
import { Heading, Modal, Panel } from '../components/common'
import { useAuth } from '../context/AuthContext'
import {
  collectionRoutesService,
  type Route,
  type RouteSummary,
} from '../services/collection-routes'
import {
  preparationService,
  type Device,
  type PrepLot,
  type Rule,
} from '../services/collection-preparation'
import { fieldDateTime } from '../services/field-operations'
import './collection-routes.css'
import './laboratory-worklists.css'

const errorText = (error: unknown) =>
  error instanceof Error
    ? error.message
    : 'Não foi possível carregar os registros.'
type Catalog = Awaited<ReturnType<typeof preparationService.catalog>>

export function LaboratoryOperations({
  routine,
}: {
  routine: 'calibration' | 'bottles'
}) {
  const { user } = useAuth()
  if (user?.role !== 'ADMIN' && user?.role !== 'ANALISTA')
    return <p role="alert">Acesso não autorizado.</p>
  return (
    <OperationContent
      key={routine + user.laboratoryId}
      routine={routine}
      lab={user.laboratoryId}
      admin={user.role === 'ADMIN'}
    />
  )
}

function OperationContent({
  routine,
  lab,
  admin,
}: {
  routine: 'calibration' | 'bottles'
  lab?: string
  admin: boolean
}) {
  const [catalog, setCatalog] = useState<Catalog>()
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [editor, setEditor] = useState<
    | { kind: 'device'; id: string }
    | { kind: 'lot'; lot?: PrepLot }
    | { kind: 'route' }
  >()
  const calibration = routine === 'calibration'
  const [params] = useSearchParams()
  const preparationId = params.get('preparo')
  const [stock, setStock] = useState<Inventory>()
  const [stockError, setStockError] = useState('')
  useEffect(() => {
    if (calibration || !catalog?.stockEnabled) return
    let active = true
    setStockError('')
    inventoryService(lab)
      .overview()
      .then((value) => {
        if (active) setStock(value)
      })
      .catch((error) => {
        if (active) setStockError(errorText(error))
      })
    return () => {
      active = false
    }
  }, [calibration, catalog?.stockEnabled, lab, refresh])
  useEffect(() => {
    if (!calibration && preparationId && catalog)
      document
        .getElementById('preparo-' + preparationId)
        ?.scrollIntoView({ block: 'center' })
  }, [calibration, preparationId, catalog])
  useEffect(() => {
    let active = true
    setError('')
    preparationService
      .catalog(lab)
      .then((data) => {
        if (active) setCatalog(data)
      })
      .catch((error) => {
        if (active) setError(errorText(error))
      })
    return () => {
      active = false
    }
  }, [lab, refresh])

  async function saved() {
    setMessage(calibration ? 'Calibração registrada.' : 'Preparo atualizado.')
    setEditor(undefined)
    setRefresh((n) => n + 1)
  }

  const device =
    editor?.kind === 'device'
      ? catalog?.devices.find((row) => row.id === editor.id)
      : undefined
  return (
    <>
      <Heading
        title={
          calibration ? 'Calibração de equipamentos' : 'Preparo de frascos'
        }
        action={
          <button
            type="button"
            className="button primary"
            disabled={!catalog || (calibration && !catalog.devices.length)}
            onClick={() => {
              setMessage('')
              setEditor(
                calibration ? { kind: 'device', id: '' } : { kind: 'lot' },
              )
            }}
          >
            {calibration ? 'Registrar calibração' : 'Registrar preparo'}
          </button>
        }
      />
      {message && <p role="status">{message}</p>}
      {stock && <StockAlerts stock={stock} compact />}
      {stockError && (
        <p role="alert" className="error">
          {stockError}
        </p>
      )}
      {error && (
        <>
          <p role="alert" className="error">
            {error}
          </p>
          <button
            type="button"
            className="button"
            onClick={() => setRefresh((n) => n + 1)}
          >
            Tentar novamente
          </button>
        </>
      )}
      {!catalog && !error && <p role="status">Carregando registros…</p>}
      {catalog && (
        <Panel title={calibration ? 'Equipamentos' : 'Preparos registrados'}>
          {calibration ? (
            <>
              {!catalog.devices.length && <p>Nenhum equipamento cadastrado.</p>}
              {catalog.devices.map((device) => (
                <details key={device.id} className="preparation-record">
                  <summary>
                    {device.code} · {device.name} ·{' '}
                    {calibrationStatus(device, catalog.rules)}
                  </summary>
                  <p>
                    {device.type}
                    {device.serial ? ' · Série ' + device.serial : ''}
                    {device.active ? '' : ' · Inativo'}
                  </p>
                  <button
                    type="button"
                    className="button small"
                    onClick={() => {
                      setMessage('')
                      setEditor({ kind: 'device', id: device.id })
                    }}
                  >
                    Registrar calibração neste equipamento
                  </button>
                  <h3>Histórico de calibração</h3>
                  {!device.events.some(
                    (event) => event.kind === 'CALIBRATION',
                  ) && <p>Nenhuma calibração registrada.</p>}
                  {device.events
                    .filter((event) => event.kind === 'CALIBRATION')
                    .map((event) => (
                      <details
                        key={event.id}
                        className="preparation-record"
                        id={'evento-' + event.id}
                      >
                        <summary>
                          {fieldDateTime(event.occurredAt)}
                          {device.events.some(
                            (row) => row.supersedesId === event.id,
                          ) && ' · Corrigida'}
                        </summary>
                        <EventDetails event={event} lab={lab} />
                      </details>
                    ))}
                </details>
              ))}
            </>
          ) : (
            <>
              <button
                type="button"
                className="button"
                onClick={() => {
                  setMessage('')
                  setEditor({ kind: 'route' })
                }}
              >
                Vincular lotes à coleta
              </button>
              {!catalog.lots.length && <p>Nenhum preparo registrado.</p>}
              {catalog.lots.map((lot) => (
                <details
                  key={lot.id}
                  id={'preparo-' + lot.id}
                  open={preparationId === lot.id || undefined}
                  className="preparation-record"
                >
                  <summary>
                    {lot.code} · {lot.bottleType} ·{' '}
                    {fieldDateTime(lot.preparedAt)}
                    {lot.stage &&
                      ' · ' +
                        {
                          LEGACY: 'Histórico',
                          DRAFT: 'Rascunho',
                          FINALIZED: 'Finalizado',
                          REVERSED: 'Estornado',
                        }[lot.stage]}
                  </summary>
                  <LotDetails lot={lot} />
                  {((catalog.stockEnabled && lot.stage === 'DRAFT') ||
                    (!catalog.stockEnabled &&
                      (!lot.stage || lot.stage === 'LEGACY'))) && (
                    <button
                      type="button"
                      className="button small"
                      onClick={() => {
                        setMessage('')
                        setEditor({ kind: 'lot', lot })
                      }}
                    >
                      Editar preparo
                    </button>
                  )}
                  {admin && catalog.stockEnabled && (
                    <ReversePreparation lot={lot} lab={lab} saved={saved} />
                  )}
                </details>
              ))}
            </>
          )}
        </Panel>
      )}
      {editor?.kind === 'device' && catalog && (
        <Modal
          title="Registrar calibração"
          onClose={() => setEditor(undefined)}
        >
          <label className="field">
            Equipamento
            <select
              value={editor.id}
              onChange={(event) =>
                setEditor({ kind: 'device', id: event.target.value })
              }
            >
              <option value="">Selecione</option>
              {catalog.devices.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.code} · {row.name}
                  {row.active ? '' : ' · Inativo'}
                </option>
              ))}
            </select>
          </label>
          {device && (
            <EventForm
              key={device.id}
              device={device}
              lab={lab}
              initialKind="CALIBRATION"
              fixedKind
              saved={saved}
            />
          )}
        </Modal>
      )}
      {editor?.kind === 'lot' && (
        <Modal
          title={editor.lot ? 'Editar preparo' : 'Registrar preparo'}
          onClose={() => setEditor(undefined)}
        >
          {catalog?.stockEnabled ? (
            <StockPreparationForm
              key={editor.lot?.id}
              lot={editor.lot}
              lab={lab}
              saved={saved}
            />
          ) : (
            <LotForm lot={editor.lot} lab={lab} saved={saved} />
          )}
        </Modal>
      )}
      {editor?.kind === 'route' && (
        <CollectionPreparation
          lab={lab}
          close={() => {
            setEditor(undefined)
            setRefresh((n) => n + 1)
          }}
        />
      )}
    </>
  )
}

function calibrationStatus(device: Device, rules: Rule[]) {
  const superseded = new Set(device.events.map((event) => event.supersedesId))
  const calibration = device.events.find(
    (event) => event.kind === 'CALIBRATION' && !superseded.has(event.id),
  )
  if (!calibration) return 'Sem calibração'
  const normalize = (value: string) => value.trim().toLocaleLowerCase('pt-BR')
  const intervals = rules
    .filter(
      (rule) =>
        rule.condition === 'CALIBRATION_EXPIRED' &&
        !rule.collectionType &&
        (!rule.deviceType ||
          normalize(rule.deviceType) === normalize(device.type)),
    )
    .flatMap((rule) =>
      rule.intervalHours
        ? [Date.parse(calibration.occurredAt) + rule.intervalHours * 3600000]
        : [],
    )
  const date = Math.min(
    ...intervals,
    calibration.record.nextAt
      ? Date.parse(calibration.record.nextAt)
      : Infinity,
  )
  if (!Number.isFinite(date)) return 'Calibrado · sem vencimento informado'
  return (
    (date <= Date.now() ? 'Vencida em ' : 'Vence em ') +
    fieldDateTime(new Date(date).toISOString())
  )
}

function CollectionPreparation({
  lab,
  close,
}: {
  lab?: string
  close: () => void
}) {
  const [month, setMonth] = useState(() =>
    new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' })
      .format(new Date())
      .slice(0, 7),
  )
  const [routes, setRoutes] = useState<RouteSummary[]>()
  const [selected, setSelected] = useState('')
  const [route, setRoute] = useState<Route>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    if (month)
      collectionRoutesService
        .list(month, lab)
        .then((rows) => {
          if (active)
            setRoutes(
              rows.filter((row) => !row.dispatchedAt && !row.completedAt),
            )
        })
        .catch((error) => {
          if (active) setError(errorText(error))
        })
    return () => {
      active = false
    }
  }, [lab, month])

  async function open() {
    setLoading(true)
    setError('')
    try {
      const result = await collectionRoutesService.detail(selected, lab)
      if (result.dispatchedAt || result.completedAt)
        setError('A coleta já saiu ou foi concluída.')
      else setRoute(result)
    } catch (error) {
      setError(errorText(error))
    } finally {
      setLoading(false)
    }
  }

  if (route)
    return (
      <RouteDispatch
        key={route.id}
        route={route}
        lab={lab}
        onClose={close}
        onSaved={setRoute}
      />
    )
  return (
    <Modal title="Selecionar coleta" onClose={close}>
      <label className="field">
        Mês
        <input
          type="month"
          value={month}
          disabled={loading}
          onChange={(event) => {
            setRoutes(undefined)
            setSelected('')
            setError('')
            setMonth(event.target.value)
          }}
        />
      </label>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {month && !routes && !error && <p role="status">Carregando coletas…</p>}
      {routes?.length === 0 && (
        <p>Nenhuma coleta planejada disponível neste mês.</p>
      )}
      {!!routes?.length && (
        <>
          <label className="field">
            Coleta
            <select
              value={selected}
              disabled={loading}
              onChange={(event) => setSelected(event.target.value)}
            >
              <option value="">Selecione</option>
              {routes.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.plannedDate} · {row.name || row.collector}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="button primary"
            disabled={!selected || loading}
            onClick={() => void open()}
          >
            {loading ? 'Abrindo…' : 'Abrir preparo da coleta'}
          </button>
        </>
      )}
    </Modal>
  )
}
