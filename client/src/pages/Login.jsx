import { useState } from 'react';
import { useAuth } from '../auth.jsx';

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [sending, setSending] = useState(false);

  async function onSubmit(event) {
    event.preventDefault();
    setSending(true);
    setError(null);
    try {
      await login(email.trim(), password);
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[76vh] max-w-md flex-col justify-center">
      <div className="reveal">
        <p className="eyebrow">Acceso</p>
        <h1 className="mt-2 text-[2.6rem] sm:text-[3.2rem]">Iniciar sesión</h1>
        <p className="mt-2 text-[13px] text-muted">
          Cada rol ve lo que le corresponde: administración, recepción o sus propias citas.
        </p>
      </div>

      <form
        onSubmit={onSubmit}
        className="reveal mt-8 border border-line bg-surface p-6 sm:p-8"
        style={{ animationDelay: '80ms' }}
      >
        <div className="space-y-5">
          <div>
            <label className="lbl" htmlFor="email">
              Correo
            </label>
            <input
              id="email"
              type="email"
              className="field"
              autoComplete="username"
              placeholder="recepcion@turnos.mx"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div>
            <label className="lbl" htmlFor="password">
              Contraseña
            </label>
            <input
              id="password"
              type="password"
              className="field"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
        </div>

        {error && (
          <p className="mt-5 border-l-2 border-tone-red bg-pale-red px-4 py-2.5 text-[13px] text-tone-red">
            {error}
          </p>
        )}

        <button type="submit" className="btn-solid mt-6 w-full" disabled={sending}>
          {sending ? 'Entrando' : 'Entrar'}
        </button>

        <p className="mt-5 border-t border-line pt-4 font-mono text-[9px] uppercase leading-relaxed tracking-[0.12em] text-muted">
          La sesión se guarda en una cookie httpOnly firmada · expira en 8 horas
        </p>
      </form>
    </div>
  );
}
