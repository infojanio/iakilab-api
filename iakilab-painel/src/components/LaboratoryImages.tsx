import { useRef, useState } from 'react'

type Images = { avatarUrl?: string | null; bannerUrl?: string | null }

function ImageField({ name, label, initial }: { name: keyof Images; label: string; initial?: string | null }) {
  const [value, setValue] = useState(initial ?? '')
  const [error, setError] = useState('')
  const reader = useRef<FileReader>(null)
  const uploaded = value.startsWith('data:image/')
  const preview = uploaded || value.startsWith('https://') ? value : ''

  function selectFile(file?: File) {
    reader.current?.abort()
    setError('')
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 96 * 1024) {
      setError('Selecione uma imagem PNG, JPEG ou WebP de até 96 KB.')
      return
    }
    const upload = new FileReader()
    reader.current = upload
    upload.onload = () => { if (typeof upload.result === 'string') setValue(upload.result) }
    upload.onerror = () => setError('Não foi possível ler a imagem.')
    upload.readAsDataURL(file)
  }

  return <div>
    <input type="hidden" name={name} value={value}/>
    {preview && <img src={preview} alt={label} width={128} height={96} style={{ objectFit: 'contain' }}/>}
    <label className="field">{label} por URL
      <input type="url" pattern="https://.+" maxLength={2048} value={uploaded ? '' : value}
        onChange={(event) => { reader.current?.abort(); setValue(event.target.value.trim()) }}/>
    </label>
    <label className="field">Enviar {label.toLocaleLowerCase('pt-BR')}
      <input type="file" accept="image/png,image/jpeg,image/webp"
        onChange={(event) => { selectFile(event.target.files?.[0]); event.target.value = '' }}/>
    </label>
    {error && <p className="error" role="alert">{error}</p>}
    {value && <button type="button" className="button small" onClick={() => { reader.current?.abort(); setValue('') }}>
      Remover {label.toLocaleLowerCase('pt-BR')}
    </button>}
  </div>
}

export function LaboratoryImages({ avatarUrl, bannerUrl }: Images) {
  return <>
    <ImageField name="avatarUrl" label="Logomarca" initial={avatarUrl}/>
    <ImageField name="bannerUrl" label="Capa" initial={bannerUrl}/>
  </>
}
