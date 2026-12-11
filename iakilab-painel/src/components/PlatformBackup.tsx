import { useEffect, useState } from 'react'
import { downloadPlatformBackup, request } from '../services/api'
import { Modal, Panel } from './common'

const path = '/platform/backup'
const errorText = (error: unknown) => error instanceof Error ? error.message : 'Não foi possível concluir a operação.'

export function PlatformBackup() {
 const [availability,setAvailability]=useState<{enabled:boolean;exporting:boolean}>()
 const [refresh,setRefresh]=useState(0)
 const [busy,setBusy]=useState(false)
 const [confirm,setConfirm]=useState(false)
 const [maintenance,setMaintenance]=useState(false)
 const [error,setError]=useState('')
 const [expected,setExpected]=useState('')
 const [file,setFile]=useState<File>()
 const [verification,setVerification]=useState('')
 const [verifying,setVerifying]=useState(false)
 const [downloaded,setDownloaded]=useState('')
 useEffect(()=>{
  let active=true
  request<{enabled:boolean;exporting:boolean}>(path).then(value=>{if(active)setAvailability(value)})
   .catch(error=>{if(active)setError(errorText(error))})
  return ()=>{active=false}
 },[refresh])

 async function generate(){
  setBusy(true);setError('');setDownloaded('')
  try{
   const result=await downloadPlatformBackup()
   const url=URL.createObjectURL(result.blob)
   const link=document.createElement('a')
   link.href=url
   link.download=result.filename
   link.click()
   window.setTimeout(()=>URL.revokeObjectURL(url),60_000)
   setExpected(result.sha256)
   setVerification('')
   setDownloaded(result.filename)
  }catch(error){setError(errorText(error))}
  finally{setBusy(false);setConfirm(false);setMaintenance(false);setRefresh(value=>value+1)}
 }

 async function verify(){
  if(!file||busy)return
  setVerifying(true);setVerification('')
  try{
   if(file.size>256*1024*1024){
    setVerification('Para pacotes acima de 256 MiB, compare o SHA-256 com sha256sum no notebook.')
    return
   }
   const bytes=await crypto.subtle.digest('SHA-256',await file.arrayBuffer())
   const digest=Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('')
   setVerification(digest===expected.trim().toLowerCase()
    ?'SHA-256 conferido. O arquivo coincide com o pacote exportado.'
    :'O SHA-256 diverge. Separe este arquivo e confira o hash registrado.')
  }catch(error){setVerification(errorText(error))}
  finally{setVerifying(false)}
 }

 return <Panel title="Backup e restauração">
  <section>
   <h3>Backup completo da plataforma</h3>
   <p>O pacote .age reúne o banco e o volume de todos os laboratórios.</p>
   {error&&<p className="error" role="alert">{error}</p>}
   {!availability&&!error&&<p role="status">Consultando disponibilidade…</p>}
   {availability&&!availability.enabled&&<p>A exportação pelo painel está desativada neste ambiente. Use o comando administrativo no notebook.</p>}
   {availability?.exporting&&!busy&&<p role="status">Há uma exportação em andamento.</p>}
   <div className="order-row-actions">
    <button className="button primary" disabled={busy||verifying||!availability?.enabled||availability.exporting}
     onClick={()=>setConfirm(true)}>{busy?'Preparando backup…':'Gerar e baixar backup'}</button>
    <button className="button" disabled={busy} onClick={()=>{setError('');setRefresh(value=>value+1)}}>Atualizar situação</button>
   </div>
   {downloaded&&<p role="status">Download iniciado. Guarde {downloaded} e registre o SHA-256 abaixo em separado.</p>}
  </section>
  <section>
   <h3>Conferir o arquivo baixado</h3>
   <p>A comparação do SHA-256 é feita no navegador. Use o comando de verificação no notebook para abrir o pacote com a identidade do cofre.</p>
   <form onSubmit={event=>{event.preventDefault();void verify()}}>
    <label className="field">SHA-256 esperado<input required pattern="[0-9a-fA-F]{64}" maxLength={64} spellCheck={false}
     value={expected} disabled={verifying} onChange={event=>{setExpected(event.target.value);setVerification('')}}/></label>
    <label className="field">Pacote .age<input required type="file" accept=".age" disabled={verifying}
     onChange={event=>{setFile(event.target.files?.[0]);setVerification('')}}/></label>
    <button className="button" disabled={busy||verifying||!file}>{verifying?'Conferindo…':'Conferir SHA-256'}</button>
   </form>
   {verification&&<p role="status">{verification}</p>}
  </section>
  <details>
   <summary>Preparar restauração isolada</summary>
   <ol>
    <li>Recupere o pacote e a identidade age do cofre. Execute no notebook a partir da pasta da API.</li>
    <li>Verifique a criptografia, o inventário e o catálogo do dump.
     <pre><code>python3 scripts/backup-local.py verify --package backup.age --identity /cofre/recuperacao.agekey</code></pre>
    </li>
    <li>Prepare um PostgreSQL local vazio e um caminho de volume novo. Ajuste a porta e o usuário para o ambiente isolado.
     <pre><code>python3 scripts/backup-local.py restore --isolated --package backup.age --identity /cofre/recuperacao.agekey --port 55432 --database iakilab --user iakilab_restore --volume /dados/ensaio/iakilab-pdfs</code></pre>
    </li>
    <li>Configure a API restaurada com os segredos do cofre, incluindo a chave A1 original quando aplicável. Confira login, OS, hashes, assinaturas e consulta pública antes de qualquer mudança de tráfego.</li>
   </ol>
  </details>
  {confirm&&<Modal title="Gerar backup completo da plataforma?" onClose={()=>{if(!busy)setConfirm(false)}}>
   <p>Durante a exportação, esta API aguarda as requisições ativas e recusa novos acessos. Planeje uma janela de manutenção.</p>
   <label><input type="checkbox" checked={maintenance} disabled={busy} onChange={event=>setMaintenance(event.target.checked)}/>
    Confirmei a instância única e pausei os outros processos que gravam no banco e no volume.
   </label>
   <div className="modal-actions">
    <button className="button" disabled={busy} onClick={()=>setConfirm(false)}>Cancelar</button>
    <button className="button primary" disabled={busy||!maintenance} onClick={()=>void generate()}>
     {busy?'Preparando backup…':'Confirmar e baixar'}
    </button>
   </div>
  </Modal>}
 </Panel>
}
