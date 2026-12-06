import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { request } from '../services/api'

export function DefinePassword() {
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token'))
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [completed, setCompleted] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!token || saving) return
    if (password !== confirmation) {
      setError('As senhas devem ser iguais.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await request('/password/reset', {
        method: 'POST',
        body: JSON.stringify({ token, newPassword: password }),
      }, { authenticated: false })
      setPassword('')
      setConfirmation('')
      window.history.replaceState(null, '', window.location.pathname)
      setCompleted(true)
    } catch {
      setError('Não foi possível definir a senha. Se o link expirou ou já foi usado, solicite outro.')
    } finally {
      setSaving(false)
    }
  }

  return <main className="login-main">
    <div className="login-card">
      <h1>Definir senha</h1>
      {completed ? <p role="status">Senha definida. Você já pode acessar sua conta.</p> : !token
        ? <p role="alert">O link de definição de senha está incompleto.</p>
        : <form onSubmit={submit}>
          <fieldset disabled={saving}>
            <label className="field">Nova senha<input required type="password" autoComplete="new-password"
              minLength={6} maxLength={72} value={password} onChange={(event) => setPassword(event.target.value)}/></label>
            <label className="field">Confirmar senha<input required type="password" autoComplete="new-password"
              minLength={6} maxLength={72} value={confirmation} onChange={(event) => setConfirmation(event.target.value)}/></label>
            {error && <p className="error" role="alert">{error}</p>}
            <button className="button primary" type="submit">Salvar senha</button>
          </fieldset>
        </form>}
      <Link className="button" to="/login">Ir para o login</Link>
    </div>
  </main>
}
