import { EquipmentList, EquipmentEditor, EquipmentDetail } from './pages/EquipmentManagement'
import Inventory from './pages/Inventory'
import { AnalysisWorkPage } from './pages/AnalysisWorklists'
import { LaboratoryOperations } from './pages/LaboratoryOperations'
import {Navigate,Route,Routes,Outlet,useLocation} from 'react-router-dom'
import {AuthProvider,PrivateRoute,useAuth} from './context/AuthContext'
import Layout from './components/Layout'
import CertificateA1 from './pages/CertificateA1'
import { ServiceOrders, NewServiceOrder, OrderDetail } from './pages/ServiceOrders'
import { CollectionSchedule, CollectionRouteDetail } from './pages/CollectionRoutes'
import SampleDetail from './pages/SampleDetail'
import Dashboard from './pages/Dashboard'
import {Reports,ReportDetail} from './pages/Reports'
import BenchMethods from './pages/BenchMethods'
import OrderCalculations from './pages/OrderCalculations'
import NewReport,{EditReport} from './pages/NewReport'
import {Resources,Plans,PlatformDashboard,Validation,Settings} from './pages/Resources'
import {DefinePassword} from './pages/DefinePassword'
import {PlatformLaboratory} from './pages/PlatformLaboratory'
import {Login,PublicConsult} from './pages/Public'
function LabGate(){const {user}=useAuth();return user?.role==='SUPER_ADMIN'?<Navigate to="/platform" replace/>:<Outlet/>}
function LabIndex(){const {user}=useAuth();return user?.role==='SUPER_ADMIN'?<Navigate to="/platform" replace/>:<Dashboard/>}
function LabRoutes(){return <><Route index element={<LabIndex/>}/><Route path="reports" element={<Reports/>}/><Route path="reports/new" element={<NewReport/>}/><Route path="certificate-a1" element={<CertificateA1/>}/><Route path="reports/:id" element={<ReportDetail/>}/><Route path="reports/:id/edit" element={<EditReport/>}/><Route path="clients" element={<Resources type="clients"/>}/><Route path="service-orders" element={<ServiceOrders/>}/><Route path="service-orders/new" element={<NewServiceOrder/>}/><Route path="service-orders/:id" element={<OrderDetail/>}/><Route path="collection-routes" element={<CollectionSchedule/>}/><Route path="collection-routes/:id" element={<CollectionRouteDetail/>}/><Route path="samples" element={<Resources type="samples"/>}/><Route path="samples/:id" element={<SampleDetail/>}/><Route path="validation" element={<Validation/>}/><Route path="users" element={<Resources type="users"/>}/><Route path="settings" element={<Settings/>}/><Route path="laudos" element={<Legacy target="reports"/>}/><Route path="laudos/:id" element={<LegacyDetail/>}/><Route path="novo" element={<Legacy target="reports/new"/>}/><Route path="clientes" element={<Legacy target="clients"/>}/><Route path="amostras" element={<Legacy target="samples"/>}/><Route path="validacao" element={<Legacy target="validation"/>}/><Route path="configuracoes" element={<Legacy target="settings"/>}/></>}
import {useParams} from 'react-router-dom'
function Legacy({target}:{target:string}){const {pathname}=useLocation();return <Navigate to={(pathname.startsWith('/demo')?'/demo/app/':'/app/')+target} replace/>}
function LegacyDetail(){const {id}=useParams();return <Legacy target={'reports/'+id}/>}
function platformRoutes(authenticated = false){return <><Route index element={<PlatformDashboard/>}/><Route path="laboratories" element={<Resources type="laboratories"/>}/>{authenticated && <Route path="laboratories/:id" element={<PlatformLaboratory/>}/>}<Route path="plans" element={<Plans/>}/><Route path="subscriptions" element={<Resources type="subscriptions"/>}/><Route path="users" element={<Resources type="users"/>}/><Route path="settings" element={<Settings/>}/></>}
export default function App(){return <AuthProvider><Routes><Route path="/" element={<Navigate to="/demo/app" replace/>}/><Route path="/login" element={<Login/>}/><Route path="/definir-senha" element={<DefinePassword/>}/><Route path="/consulta" element={<PublicConsult/>}/><Route path="/demo" element={<Outlet/>}><Route path="app" element={<Layout/>}>{LabRoutes()}</Route><Route path="platform" element={<Layout/>}>{platformRoutes()}</Route></Route><Route element={<PrivateRoute roles={['ADMIN','ANALISTA','SUPER_ADMIN']}/>}><Route element={<LabGate/>}><Route path="/app" element={<Layout/>}>{LabRoutes()}
 <Route path="bench-methods" element={<BenchMethods/>}/>
 <Route path="service-orders/:id/calculations" element={<OrderCalculations/>}/>
 <Route path="soil-analysis" element={<AnalysisWorkPage kind="soil"/>}/>
 <Route path="soil-analysis/:sampleId" element={<AnalysisWorkPage kind="soil" view="sample"/>}/>
 <Route path="pigment-analysis" element={<AnalysisWorkPage kind="pigments"/>}/>
 <Route path="pigment-analysis/batch" element={<AnalysisWorkPage kind="pigments" view="batch"/>}/>
 <Route path="pigment-analysis/:sampleId" element={<AnalysisWorkPage kind="pigments" view="sample"/>}/>
 <Route path="equipment" element={<EquipmentList/>}/>
 <Route path="equipment/new" element={<EquipmentEditor/>}/>
 <Route path="equipment/:id" element={<EquipmentDetail/>}/>
 <Route path="equipment/:id/edit" element={<EquipmentEditor/>}/>
 <Route path="equipment-calibration" element={<LaboratoryOperations routine="calibration"/>}/>
 <Route path="inventory" element={<Inventory/>}/>
 <Route path="bottle-preparation" element={<LaboratoryOperations routine="bottles"/>}/>
 </Route></Route></Route><Route element={<PrivateRoute roles={['SUPER_ADMIN']}/>}><Route path="/platform" element={<Layout/>}>{platformRoutes(true)}</Route></Route><Route path="*" element={<Navigate to="/login" replace/>}/></Routes></AuthProvider>}
