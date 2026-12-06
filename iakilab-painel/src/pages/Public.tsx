import './login.css'
import loginLogo from '../assets/iakilab-login.png'
import {publicReportsService,type PublicReport} from '../services/resources'
import {useEffect,useRef,useState,type FormEvent} from 'react'
import {Link,useLocation,useNavigate,useSearchParams} from 'react-router-dom'
import {Eye,EyeOff,ArrowRight,ShieldCheck,FlaskConical,FileSearch,Search,ArrowUpRight,QrCode} from 'lucide-react'
import {Brand,Badge,Notice} from '../components/common'
import {useAuth} from '../context/AuthContext'
import {authService} from '../services/auth'
import {ApiError,SECURE_API_ENABLED} from '../services/api'
export function Login() {
 const { signIn, isLoading } = useAuth()
 const navigate = useNavigate()
 const { state } = useLocation()
 const requestedPath = state?.returnTo
 const returnTo = typeof requestedPath === 'string' && /^\/(app|platform)(?:[/?#]|$)/.test(requestedPath) && !requestedPath.includes('\\')
  ? requestedPath : '/app'
 const [showPassword, setShowPassword] = useState(false)
 const [email, setEmail] = useState('')
 const [laboratories, setLaboratories] = useState<{id:string;name:string}[]>([])
 const [laboratoryId, setLaboratoryId] = useState('')
 const emailField = useRef<HTMLInputElement>(null)
 const [password, setPassword] = useState('')
 const [error, setError] = useState('')
 const [recover, setRecover] = useState(false)
 const [recovering, setRecovering] = useState(false)
 const [message, setMessage] = useState('')
 const pending = isLoading || recovering
 const brand = <div className="login-brand">
  <img src={loginLogo} width={1254} height={1254} alt="IAkiLab"/>
  <small>INTELIGÊNCIA LABORATORIAL</small>
 </div>

 function changeMode(next: boolean) {
  setLaboratories([])
  setLaboratoryId('')
  setRecover(next)
  setError('')
  setMessage('')
  emailField.current?.focus()
 }

 async function submit(event: FormEvent<HTMLFormElement>) {
  event.preventDefault()
  if (pending) return
  setError('')
  setMessage('')
  if (!SECURE_API_ENABLED) {
   setPassword('')
   setError(recover ? 'A recuperação de senha está indisponível neste endereço.' : 'O acesso ao laboratório está indisponível neste endereço.')
   return
  }
  if (recover) setRecovering(true)
  try {
   if (recover) {
    await authService.recover(email)
    setMessage('Se houver uma conta para este e-mail, você receberá as instruções.')
   } else {
    await signIn(email, password, laboratoryId || undefined)
    setPassword('')
    navigate(returnTo, { replace: true })
   }
  } catch (reason) {
   const detail = reason instanceof ApiError ? reason.detail as {code?:string;laboratories?:{id:string;name:string}[]} | null : null
   if (!recover && detail?.code === 'LABORATORY_SELECTION_REQUIRED' && Array.isArray(detail.laboratories)) {
    setLaboratories(detail.laboratories)
    return
   }
   setError(reason instanceof Error ? reason.message : recover ? 'Não foi possível solicitar a recuperação.' : 'Não foi possível entrar.')
  } finally {
   if (recover) setRecovering(false)
  }
 }

 return <div className="login-page">
  <aside className="login-visual">
   {brand}
   <div className="login-copy">
    <h2>Da amostra <em>ao laudo.</em></h2>
    <p>Acompanhe as coletas, as amostras e os resultados do seu laboratório.</p>
    <div className="login-feature">
     <span><FlaskConical size={20} aria-hidden="true"/></span>
     <div><strong>Amostras rastreáveis</strong><small>Consulte o histórico de cada etapa.</small></div>
    </div>
    <div className="login-feature">
     <span><ShieldCheck size={20} aria-hidden="true"/></span>
     <div><strong>Laudos com assinatura digital</strong><small>Confira a validação e a emissão dos documentos.</small></div>
    </div>
   </div>
   <footer>IAkiLab © 2026</footer>
   <div className="visual-ring ring-one" aria-hidden="true"/>
   <div className="visual-ring ring-two" aria-hidden="true"/>
  </aside>
  <main className="login-main">
   <header className="login-top">
    <div className="login-mobile-brand">{brand}</div>
    <Link to="/consulta">Verificar um laudo<ArrowUpRight size={16} aria-hidden="true"/></Link>
   </header>
   <div className="login-card">
    <h1>{recover ? 'Recupere seu acesso' : 'Entrar'}</h1>
    <p>{recover ? 'Informe o e-mail vinculado à sua conta.' : 'Acesse o painel do seu laboratório.'}</p>
    <form onSubmit={submit} aria-busy={pending}>
     {error && <div className="error" role="alert">{error}</div>}
     <div className="field">
      <label htmlFor="login-email">E-mail</label>
      <input id="login-email" ref={emailField} required type="email" autoComplete="username"
       placeholder="voce@laboratorio.com.br" value={email} onChange={event => {
        setEmail(event.target.value)
        setLaboratories([])
        setLaboratoryId('')
       }}/>
     </div>
     {!recover && <>
      <div className="field">
       <label htmlFor="login-password">Senha</label>
       <div className="password-input">
        <input id="login-password" required minLength={6} type={showPassword ? 'text' : 'password'}
         autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)}/>
        <button type="button" aria-controls="login-password" aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
         onClick={() => setShowPassword(value => !value)}>
         {showPassword ? <EyeOff size={20} aria-hidden="true"/> : <Eye size={20} aria-hidden="true"/>}
        </button>
       </div>
      </div>
      {laboratories.length > 0 && <label className="field">Laboratório
       <select required value={laboratoryId} onChange={event => setLaboratoryId(event.target.value)}>
        <option value="">Selecione o laboratório</option>
        {laboratories.map(lab => <option key={lab.id} value={lab.id}>{lab.name}</option>)}
       </select>
      </label>}
      <button type="button" className="forgot" disabled={pending} onClick={() => changeMode(true)}>Esqueceu sua senha?</button>
     </>}
     <button className="button primary login-submit" type="submit" disabled={pending}>
      {isLoading ? 'Validando sessão…' : recovering ? 'Enviando instruções…' : recover ? 'Enviar instruções' : 'Entrar'}
      <ArrowRight size={18} aria-hidden="true"/>
     </button>
    </form>
    {message && <div className="notice" role="status">{message}</div>}
    {recover && <button className="text-button login-back" disabled={pending} onClick={() => changeMode(false)}>Voltar ao login</button>}
    {!SECURE_API_ENABLED && <Notice>O acesso ao laboratório está indisponível neste endereço.</Notice>}
    <div className="login-demo">
     <Link to="/demo/app">Explorar demonstração<ArrowUpRight size={16} aria-hidden="true"/></Link>
     <p>A demonstração usa dados fictícios.</p>
     <img className="login-demo-logo" src={loginLogo} width={1254} height={1254} alt="IAkiLab"/>
    </div>
   </div>
  </main>
 </div>
}
export function PublicConsult() {
 const [params]=useSearchParams()
 const {key}=useLocation()
 const initial=params.get('code')||''
 const [code,setCode]=useState(initial)
 const [submitted,setSubmitted]=useState(initial)
 const [attempt,setAttempt]=useState(0)
 const [state,setState]=useState<{code:string;attempt:number;report?:PublicReport;error?:string}>()
 useEffect(()=>{
  setCode(initial)
  setSubmitted(initial)
 },[initial,key])
 useEffect(()=>{
  if(!submitted||submitted==='DEMO-IAKILAB')return
  let active=true
  publicReportsService.verify(submitted).then(report=>{
   if(active)setState({code:submitted,attempt,report})
  }).catch(error=>{
   if(active)setState({code:submitted,attempt,error:error.message})
  })
  return()=>{active=false}
 },[submitted,attempt])
 const result=state?.code===submitted&&state.attempt===attempt?state:undefined
 const demo=submitted==='DEMO-IAKILAB'
 const pending=Boolean(submitted&&!demo&&!result)
 return <div className="public-page">
  <header><Link className="brand-link" to="/login"><Brand/></Link><Link className="button" to="/login">Área do laboratório<ArrowUpRight size={16}/></Link></header>
  <main>
   <span className="public-search-icon"><FileSearch size={32}/></span>
   <h1>Verificar um laudo</h1>
   <p>Use o código de verificação presente no documento.</p>
   <div className="consult-card"><form onSubmit={event=>{
    event.preventDefault()
    setSubmitted(code.trim())
    setAttempt(value=>value+1)
   }}>
    <label className="field">Código de verificação<div className="consult-input"><QrCode size={20}/>
     <input required value={code} onChange={event=>{setCode(event.target.value);setSubmitted('')}}/>
    </div></label>
    <button className="button primary" disabled={pending}><Search size={17}/>{pending?'Verificando…':'Verificar documento'}</button>
   </form>
    {!SECURE_API_ENABLED&&<button className="code-button" onClick={()=>{setCode('DEMO-IAKILAB');setSubmitted('DEMO-IAKILAB')}}>Ver exemplo fictício</button>}
    {result?.error&&<p className="error" role="alert">{result.error}</p>}
    {demo&&<div className="consult-result" role="status"><Badge tone="demo">EXEMPLO FICTÍCIO</Badge><h3>Documento demonstrativo</h3></div>}
    {result?.report&&<div className="consult-result" role="status">
     <h3>{result.report.identification}</h3><p>Assinatura digital verificada na emissão.</p>
     <Badge tone={result.report.documentStatus==='SUPERSEDED'?'neutral':'assinado'}>
      {result.report.documentStatus==='SUPERSEDED'?'Substituído':'Vigente'}
     </Badge>
     <a className="button primary" href={result.report.downloadUrl} referrerPolicy="no-referrer">
      {result.report.documentStatus==='SUPERSEDED'?'Baixar PDF original':'Baixar PDF assinado'}
     </a>
     {result.report.currentCode&&<Link className="button" to={'/consulta?'+new URLSearchParams({code:result.report.currentCode})}>
      Consultar versão vigente<ArrowRight size={16}/>
     </Link>}
    </div>}
   </div>
  </main>
  <footer>IAkiLab <Link to="/demo/app">Conheça a plataforma<ArrowRight size={14}/></Link></footer>
 </div>
}
