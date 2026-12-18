import officialLogo from '../assets/iakilab-login.png'
import { useEffect, useState } from 'react'
import { NavLink, Link, Outlet, useLocation } from 'react-router-dom'
import {
  CalendarDays,
  Gauge,
  Droplet,
  TestTubeDiagonal,
  LayoutDashboard,
  FileText,
  FilePlus2,
  FlaskConical,
  Users,
  ShieldCheck,
  FileSearch,
  Settings2,
  Building2,
  Layers3,
  CreditCard,
  PanelLeftClose,
  ChevronDown,
  ChevronRight,
  Menu,
  ArrowUpRight,
  LogIn,
  LogOut,
  HelpCircle,
  Check,
} from 'lucide-react'
import { Brand, Badge, usePaths, Modal } from './common'
import { useAuth } from '../context/AuthContext'
import {
  analysisLabels,
  analysisPaths,
  analysisWorklists,
  type AnalysisAvailability,
} from '../services/analysis-worklists'

const analysisMenu = [
  {
    kind: 'soil',
    path: analysisPaths.soil,
    label: analysisLabels.soil,
    icon: FlaskConical,
  },
  {
    kind: 'pigments',
    path: analysisPaths.pigments,
    label: analysisLabels.pigments,
    icon: Droplet,
  },
] as const
const operationMenu = [
  {
    path: '/inventory',
    label: 'Estoque de insumos',
    icon: Layers3,
  },
  {
    path: '/equipment-calibration',
    label: 'Calibração de equipamentos',
    icon: Gauge,
  },
  {
    path: '/bottle-preparation',
    label: 'Preparo de frascos',
    icon: TestTubeDiagonal,
  },
  { path: '/equipment', label: 'Equipamentos', icon: Gauge },
]
export const labMenu = [
  { path: '', label: 'Visão geral', icon: LayoutDashboard },
  { path: '/clients', label: 'Clientes', icon: Users },
  { path: '/bench-methods', label: 'Configuração de análises', icon: FlaskConical, authenticatedOnly: true },
  {
    path: '/service-orders',
    label: 'Ordens de serviço',
    icon: FileText,
    authenticatedOnly: true,
  },
  {
    path: '/collection-routes',
    label: 'Cronograma de coletas',
    icon: CalendarDays,
    authenticatedOnly: true,
  },
  { path: '/samples', label: 'Amostras', icon: FlaskConical },
  { path: '/reports/new', label: 'Novo laudo', icon: FilePlus2 },
  { path: '/validation', label: 'Validação', icon: ShieldCheck },
  { path: '/reports', label: 'Laudos', icon: FileText },
]
const platformMenu = [
  { path: '', label: 'Dashboard da plataforma', icon: LayoutDashboard },
  { path: '/laboratories', label: 'Laboratórios', icon: Building2 },
  { path: '/plans', label: 'Planos', icon: Layers3 },
  { path: '/subscriptions', label: 'Assinaturas', icon: CreditCard },
]
export default function Layout() {
  const { base, demo, platform } = usePaths()
  const { user, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const [profile, setProfile] = useState(false)
  const [help, setHelp] = useState(false)
  const [lab, setLab] = useState(false)
  const location = useLocation()
  useEffect(() => {
    setOpen(false)
    setProfile(false)
    setLab(false)
  }, [location])
  const menu = platform
    ? platformMenu
    : demo
      ? labMenu.filter((item) => !item.authenticatedOnly)
      : [
          ...labMenu,
          ...(user?.role === 'ADMIN'
            ? [
                {
                  path: '/certificate-a1',
                  label: 'Certificado A1',
                  icon: ShieldCheck,
                },
              ]
            : []),
        ]
  const labAccess =
    !demo && !platform && (user?.role === 'ADMIN' || user?.role === 'ANALISTA')
  const laboratoryId = user?.laboratoryId
  const [analysisAccess, setAnalysisAccess] = useState<{
    laboratoryId?: string
    values?: AnalysisAvailability
    error?: string
  }>()
  useEffect(() => {
    if (!labAccess) return
    const abort = new AbortController()
    analysisWorklists
      .availability(laboratoryId, abort.signal)
      .then((values) => {
        if (!abort.signal.aborted) setAnalysisAccess({ laboratoryId, values })
      })
      .catch(() => {
        if (!abort.signal.aborted)
          setAnalysisAccess({
            laboratoryId,
            error: 'Não foi possível verificar as fichas habilitadas.',
          })
      })
    return () => abort.abort()
  }, [labAccess, laboratoryId])
  const access =
    labAccess && analysisAccess?.laboratoryId === laboratoryId
      ? analysisAccess
      : undefined
  const analyses = analysisMenu.filter((item) => access?.values?.[item.kind])
  const administration = [
    ...menu.filter(({ path }) => path === '/certificate-a1'),
    { path: '/users', label: 'Usuários', icon: Users },
    { path: '/settings', label: 'Configurações', icon: Settings2 },
  ]
  const sections = platform
    ? [{ label: 'Gestão da plataforma', items: platformMenu }]
    : [
        { label: 'Principal', items: menu.filter(({ path }) => path === '') },
        {
          label: 'Cadastros e os',
          items: menu.filter(({ path }) =>
            ['/clients', '/service-orders', '/bench-methods'].includes(path),
          ),
        },
        {
          label: 'Coletas e amostras',
          items: menu.filter(({ path }) =>
            ['/collection-routes', '/samples'].includes(path),
          ),
        },
        { label: 'Análises', items: analyses },
        {
          label: 'Emissão de laudos',
          items: menu.filter(({ path }) =>
            ['/reports/new', '/validation', '/reports'].includes(path),
          ),
        },
        {
          label: 'Operações do laboratório',
          items: labAccess ? operationMenu : [],
        },
      ]
  const current =
    [...menu, ...analysisMenu, ...operationMenu, ...administration].find(
      (x) =>
        base + x.path === location.pathname ||
        Boolean(
          x.path &&
          [...analysisMenu, ...operationMenu].some(
            (item) => item.path === x.path,
          ) &&
          location.pathname.startsWith(base + x.path + '/'),
        ),
    )?.label ||
    (location.pathname.startsWith(base + '/samples/')
      ? 'Detalhes da amostra'
      : location.pathname.startsWith(base + '/service-orders/')
        ? 'Detalhes da OS'
        : location.pathname.startsWith(base + '/collection-routes/')
          ? 'Detalhes da rota'
          : platform && location.pathname.startsWith(base + '/laboratories/')
            ? 'Detalhes do laboratório'
            : 'Detalhes do laudo')
  return (
    <div className="app-shell">
      {open && (
        <button
          className="nav-scrim"
          aria-label="Fechar menu"
          onClick={() => setOpen(false)}
        />
      )}
      <aside className={'sidebar ' + (open ? 'open' : '')}>
        <Link className="brand-link" to={base}>
          <Brand logoSrc={officialLogo} />
        </Link>
        <div className="workspace">
          <span className="lab-icon">
            <Building2 size={19} />
          </span>
          <div>
            <strong>
              {platform
                ? 'Plataforma IAkiLab'
                : demo
                  ? 'LabMoura'
                  : user?.laboratoryName || 'Laboratório'}
            </strong>
            <small>
              {platform ? 'Administração SaaS' : 'Laboratório ambiental'}
            </small>
          </div>
          <button
            className="icon-button"
            aria-label="Ver contexto do laboratório"
            onClick={() => setLab(!lab)}
          >
            <ChevronDown size={15} />
          </button>
          {lab && (
            <div className="workspace-pop">
              <Check size={16} />{' '}
              {demo ? 'LabMoura · demonstração' : user?.laboratoryName}
              <small>
                Acesso a outros laboratórios depende da autorização do backend.
              </small>
            </div>
          )}
        </div>
        {[...sections, { label: 'Administração', items: administration }]
          .filter(({ items }) => items.length > 0)
          .map(({ label, items }) => (
            <div className="nav-section" key={label}>
              <span className="nav-caption">
                {label.toLocaleUpperCase('pt-BR')}
              </span>
              <nav aria-label={label}>
                {items.map(({ path, label: itemLabel, icon: Icon }) => (
                  <NavLink
                    end={
                      path === '' ||
                      path === '/reports' ||
                      (platform && label !== 'Administração')
                    }
                    key={path}
                    to={base + path}
                    className={({ isActive }) =>
                      'nav-item ' + (isActive ? 'active' : '')
                    }
                  >
                    <Icon size={18} />
                    <span>{itemLabel}</span>
                    {path === '/reports' && demo && <b>24</b>}
                    {path === '/validation' && demo && (
                      <span className="nav-dot" />
                    )}
                  </NavLink>
                ))}
                {label === 'Emissão de laudos' && (
                  <Link className="nav-item" to="/consulta">
                    <FileSearch size={18} />
                    <span>Consulta pública</span>
                    <ArrowUpRight size={14} />
                  </Link>
                )}
              </nav>
            </div>
          ))}
        <div className="sidebar-end">
          {demo && (
            <div className="switch-panel">
              <span>EXPLORE A PLATAFORMA</span>
              <p>
                {platform
                  ? 'Conheça a rotina do laboratório.'
                  : 'Conheça a gestão comercial do SaaS.'}
              </p>
              <Link to={platform ? '/demo/app' : '/demo/platform'}>
                {platform ? 'Painel do laboratório' : 'Painel da plataforma'}
                <ArrowUpRight size={16} />
              </Link>
            </div>
          )}
          <button className="help-link" onClick={() => setHelp(true)}>
            <HelpCircle size={18} />
            Ajuda e suporte
            <ArrowUpRight size={14} />
          </button>
          <div className="sidebar-version">
            <span className="online-dot" /> IAkiLab <span>Fase 1 · v0.1</span>
          </div>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-button mobile-only"
              aria-label="Abrir navegação"
              onClick={() => setOpen(true)}
            >
              <Menu size={21} />
            </button>
            <PanelLeftClose size={18} className="desktop-only" />
            <span>{platform ? 'Plataforma' : 'Laboratório'}</span>
            <ChevronRight size={13} />
            <strong>{current}</strong>
          </div>
          <div className="header-right">
            <Badge tone="demo">
              {demo ? 'DEMONSTRAÇÃO' : 'SESSÃO AUTENTICADA'}
            </Badge>
            <div className="profile-wrap">
              <button
                className="profile-button"
                onClick={() => setProfile(!profile)}
                aria-expanded={profile}
              >
                <span className="avatar">
                  {demo ? 'V' : user?.name.slice(0, 1)}
                </span>
                <span className="profile-text">
                  <strong>{demo ? 'Visitante' : user?.name}</strong>
                  <small>{demo ? 'Explorando a plataforma' : user?.role}</small>
                </span>
                <ChevronDown size={14} />
              </button>
              {profile && (
                <div className="profile-menu">
                  {demo ? (
                    <Link to="/login">
                      <LogIn size={16} />
                      Acessar minha conta
                    </Link>
                  ) : (
                    <button onClick={() => void signOut()}>
                      <LogOut size={16} />
                      Sair da conta
                    </button>
                  )}
                  <Link to="/consulta">
                    <FileSearch size={16} />
                    Consulta pública
                  </Link>
                </div>
              )}
            </div>
          </div>
        </header>
        {demo && (
          <div className="demo-ribbon">
            <span>
              <span className="online-dot" /> Ambiente demonstrativo{' '}
              <span className="ribbon-divider">/</span>
              <span>
                Dados fictícios. Nenhuma operação afeta o laboratório.
              </span>
            </span>
            <Link to="/login">
              Acessar minha conta <ArrowUpRight size={14} />
            </Link>
          </div>
        )}
        <main className="content">
          <Outlet context={access} />
        </main>
        <footer className="app-footer">
          <span>© 2026 IAkiLab · Inteligência para o seu laboratório.</span>
          <span>
            Ambiente {demo ? 'demonstrativo' : 'autenticado'}{' '}
            <span className="online-dot" />
          </span>
        </footer>
      </div>
      {help && (
        <Modal title="Como explorar o IAkiLab" onClose={() => setHelp(false)}>
          <p>
            Consulte os laudos de exemplo, experimente os filtros e preencha as
            quatro etapas do cadastro. Os dados do formulário permanecem apenas
            na memória desta aba.
          </p>
          <p>
            Login, emissão, validação, assinatura e cadastros reais dependem da
            nova API autenticada. Não há envio de dados nesta demonstração.
          </p>
          <Link
            className="button primary"
            to={base + '/settings'}
            onClick={() => setHelp(false)}
          >
            Ver integrações
          </Link>
        </Modal>
      )}
    </div>
  )
}
