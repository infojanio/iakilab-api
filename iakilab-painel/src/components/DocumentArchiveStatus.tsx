import type { DocumentArchive } from '../types/document-archive'
import { Badge } from './common'

export function DocumentArchiveStatus({archive}:{archive?:DocumentArchive|null}) {
 if(!archive)return <Badge>Sem cópia externa registrada</Badge>
 if(archive.status==='ARCHIVED')return <>
  <Badge tone="assinado">Arquivado</Badge>
  {archive.archivedAt&&<time dateTime={archive.archivedAt}>{new Date(archive.archivedAt).toLocaleString('pt-BR')}</time>}
 </>
 if(archive.status==='FAILED')return <>
  <Badge tone="aguardando_validacao">Falha no arquivamento</Badge>
  <span>Quando a falha afeta apenas a cópia externa, o PDF continua disponível no armazenamento principal.</span>
 </>
 return <Badge tone="aguardando_validacao">Arquivamento pendente</Badge>
}
