import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';

const EMPTY = { name: '', email: '', phone: '', password: '', confirm: '' };

const COPY = {
  login: {
    eyebrow: 'Acceso',
    title: 'Me da anciedad',
    hint: 'Cada rol ve lo que le corresponde: administración, recepción, especialistas o tus propias citas.',
    action: 'Entrar',
  },
  register: {
    eyebrow: 'Nueva cuenta',
    title: 'Crear cuenta',
    hint: 'Regístrate como cliente para reservar y seguir el estado de tus citas.',
    action: 'Crear cuenta',
  },
  setup: {
    eyebrow: 'Primer arranque',
    title: 'Crear administrador',
    hint: 'Todavía no existe ningún SuperAdmin. Crea la primera cuenta para poder configurar la aplicación.',
    action: 'Crear administrador',
  },
};

export default function Login() {
  const { login, signup, setup } = useAuth();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState(null);
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(true);
  const confirmRef = useRef(null);

  useEffect(() => {
    const el = confirmRef.current;
    if (!el) return;
    const mismatch = form.confirm.length > 0 && form.confirm !== form.password;
    el.setCustomValidity(mismatch ? 'Las contraseñas no coinciden' : '');
  }, [form.password, form.confirm]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const status = await api('/auth/setup');
        if (alive && status?.needed) setMode('setup');
      } catch {
        /* si falla la consulta, se muestra el login normal */
      } finally {
        if (alive) setChecking(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  function update(field) {
    return (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));
  }

  function switchMode(next) {
    setMode(next);
    setError(null);
    setForm(EMPTY);
  }

  async function onSubmit(event) {
    event.preventDefault();
    setSending(true);
    setError(null);

    if (mode !== 'login' && form.password !== form.confirm) {
      confirmRef.current?.setCustomValidity('Las contraseñas no coinciden');
      confirmRef.current?.reportValidity();
      setSending(false);
      return;
    }

    try {
      if (mode === 'login') {
        await login(form.email.trim(), form.password);
      } else {
        const payload = {
          name: form.name,
          email: form.email,
          phone: form.phone || null,
          password: form.password,
        };
        if (mode === 'setup') await setup(payload);
        else await signup(payload);
      }
    } catch (err) {
      setError(err.details ? err.details.map((d) => d.message).join(' · ') : err.message);
    } finally {
      setSending(false);
    }
  }

  const copy = COPY[mode];
  const isLogin = mode === 'login';

  return (
    <div className="mx-auto flex min-h-[76vh] max-w-md flex-col justify-center">
      <div className="reveal">
        <p className="eyebrow">{copy.eyebrow}</p>
        <h1 className="mt-2 text-[2.6rem] sm:text-[3.2rem]">{copy.title}</h1>
        <p className="mt-2 text-[13px] text-muted">{copy.hint}</p>
      </div>

      <form
        onSubmit={onSubmit}
        className="reveal mt-8 border border-line bg-surface p-6 sm:p-8"
        style={{ animationDelay: '80ms' }}
      >
        <div className="space-y-5">
          {!isLogin && (
            <div>
              <label className="lbl" htmlFor="name">
                Nombre
              </label>
              <input
                id="name"
                className="field"
                autoComplete="name"
                placeholder="María López"
                value={form.name}
                onChange={update('name')}
                minLength={3}
                maxLength={120}
                required
              />
            </div>
          )}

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
              value={form.email}
              onChange={update('email')}
              maxLength={160}
              required
            />
          </div>

          {!isLogin && (
            <div>
              <label className="lbl" htmlFor="phone">
                Teléfono <span className="normal-case tracking-normal">(opcional)</span>
              </label>
              <input
                id="phone"
                className="field font-mono text-[12px]"
                autoComplete="tel"
                placeholder="7711234567"
                value={form.phone}
                onChange={update('phone')}
                inputMode="tel"
                pattern="[0-9+()\s\-]{7,20}"
                maxLength={20}
              />
            </div>
          )}

          <div>
            <label className="lbl" htmlFor="password">
              Contraseña
            </label>
            <input
              id="password"
              type="password"
              className="field"
              autoComplete={isLogin ? 'current-password' : 'new-password'}
              placeholder="••••••••"
              value={form.password}
              onChange={update('password')}
              minLength={isLogin ? undefined : 8}
              maxLength={72}
              required
            />
          </div>

          {!isLogin && (
            <div>
              <label className="lbl" htmlFor="confirm">
                Confirmar contraseña
              </label>
              <input
                id="confirm"
                ref={confirmRef}
                type="password"
                className="field"
                autoComplete="new-password"
                placeholder="••••••••"
                value={form.confirm}
                onChange={update('confirm')}
                minLength={8}
                maxLength={72}
                required
              />
            </div>
          )}
        </div>

        {error && (
          <p className="mt-5 border-l-2 border-tone-red bg-pale-red px-4 py-2.5 text-[13px] text-tone-red">
            {error}
          </p>
        )}

        <button type="submit" className="btn-solid mt-6 w-full" disabled={sending || checking}>
          {checking ? 'Verificando' : sending ? 'Enviando' : copy.action}
        </button>

        {mode !== 'setup' && (
          <div className="mt-5 flex items-baseline justify-between gap-4 border-t border-line pt-4">
            {isLogin ? (
              <>
                <span className="text-[12px] text-muted">¿No tienes cuenta?</span>
                <button type="button" className="btn-quiet text-ink" onClick={() => switchMode('register')}>
                  Crear cuenta
                </button>
              </>
            ) : (
              <>
                <span className="text-[12px] text-muted">¿Ya tienes cuenta?</span>
                <button type="button" className="btn-quiet text-ink" onClick={() => switchMode('login')}>
                  Iniciar sesión
                </button>
              </>
            )}
          </div>
        )}

        <p className="mt-5 border-t border-line pt-4 font-mono text-[9px] uppercase leading-relaxed tracking-[0.12em] text-muted">
          La sesión se guarda en una cookie httpOnly firmada · expira en 8 horas
        </p>
      </form>
    </div>
  );
}
