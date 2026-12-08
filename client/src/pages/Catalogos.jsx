import { useCallback, useEffect, useState } from 'react';
import { api, price } from '../api.js';

const TABS = [
  { id: 'services', label: 'Servicios' },
  { id: 'specialists', label: 'Especialistas' },
  { id: 'users', label: 'Usuarios' },
];

const ROLE_OPTIONS = [
  { value: 'SUPERADMIN', label: 'SuperAdmin' },
  { value: 'RECEPCIONISTA', label: 'Recepción' },
  { value: 'CLIENTE', label: 'Cliente' },
];

function useRows(path) {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      setRows(await api(path));
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  }, [path]);

  useEffect(() => {
    load();
  }, [load]);

  return { rows, error, setError, load };
}

function Toolbar({ children }) {
  return <div className="flex flex-wrap items-end gap-3">{children}</div>;
}

function TableHead({ children }) {
  return (
    <div className="hidden border-b border-line pb-2 font-mono text-[9px] uppercase tracking-[0.16em] text-muted sm:grid">
      {children}
    </div>
  );
}

function ServicesTab() {
  const { rows, error, setError, load } = useRows('/services?all=1');
  const [form, setForm] = useState({ name: '', duration_min: 30, price: 0 });
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);

  function reset() {
    setForm({ name: '', duration_min: 30, price: 0 });
    setEditing(null);
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = JSON.stringify({
        name: form.name,
        duration_min: Number(form.duration_min),
        price: Number(form.price),
        active: true,
      });
      if (editing) {
        await api(`/services/${editing}`, { method: 'PUT', body });
      } else {
        await api('/services', { method: 'POST', body });
      }
      reset();
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function deactivate(id) {
    if (!window.confirm('¿Desactivar este servicio? Las citas históricas se conservan.')) return;
    try {
      await api(`/services/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <form onSubmit={submit} className="border border-line bg-surface p-5 sm:p-6">
        <Toolbar>
          <div className="min-w-[180px] flex-1">
            <label className="lbl" htmlFor="svc-name">Servicio</label>
            <input
              id="svc-name"
              className="field"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Consulta general"
              required
            />
          </div>
          <div className="w-[110px]">
            <label className="lbl" htmlFor="svc-dur">Minutos</label>
            <input
              id="svc-dur"
              type="number"
              min="5"
              max="240"
              className="field font-mono text-[12px]"
              value={form.duration_min}
              onChange={(e) => setForm({ ...form, duration_min: e.target.value })}
              required
            />
          </div>
          <div className="w-[120px]">
            <label className="lbl" htmlFor="svc-price">Precio</label>
            <input
              id="svc-price"
              type="number"
              min="0"
              step="1"
              className="field font-mono text-[12px]"
              value={form.price}
              onChange={(e) => setForm({ ...form, price: e.target.value })}
              required
            />
          </div>
          <button type="submit" className="btn-solid" disabled={busy}>
            {editing ? 'Guardar' : 'Crear'}
          </button>
          {editing && (
            <button type="button" className="btn-line" onClick={reset}>
              Cancelar
            </button>
          )}
        </Toolbar>
        {error && (
          <p className="mt-4 border-l-2 border-tone-red bg-pale-red px-3 py-2 text-[12px] text-tone-red">
            {error}
          </p>
        )}
      </form>

      <div className="mt-6">
        <TableHead>
          <div className="grid grid-cols-[1fr_90px_110px_80px_130px] gap-4">
            <span>Servicio</span><span>Duración</span><span>Precio</span><span>Estado</span><span className="text-right">Acciones</span>
          </div>
        </TableHead>

        {rows.map((row) => (
          <div
            key={row.id}
            className="grid grid-cols-1 items-center gap-2 border-b border-line py-3 sm:grid-cols-[1fr_90px_110px_80px_130px] sm:gap-4"
          >
            <span className="text-[13px] text-ink">{row.name}</span>
            <span className="font-mono text-[11px] text-muted">{row.duration_min} min</span>
            <span className="font-mono text-[11px] text-ink-soft">{price(row.price)}</span>
            <span>
              <span className={`tag ${row.active ? 'bg-pale-green text-tone-green' : 'bg-pale-red text-tone-red'}`}>
                {row.active ? 'Activo' : 'Inactivo'}
              </span>
            </span>
            <span className="flex gap-4 sm:justify-end">
              <button
                type="button"
                className="btn-quiet text-ink"
                onClick={() => {
                  setEditing(row.id);
                  setForm({ name: row.name, duration_min: row.duration_min, price: row.price });
                }}
              >
                Editar
              </button>
              {!!row.active && (
                <button type="button" className="btn-quiet hover:text-tone-red" onClick={() => deactivate(row.id)}>
                  Desactivar
                </button>
              )}
            </span>
          </div>
        ))}
      </div>
    </>
  );
}

function SpecialistsTab() {
  const { rows, error, setError, load } = useRows('/specialists?all=1');
  const [form, setForm] = useState({ name: '', area: '' });
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);

  function reset() {
    setForm({ name: '', area: '' });
    setEditing(null);
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = JSON.stringify({ name: form.name, area: form.area || null, active: true });
      if (editing) await api(`/specialists/${editing}`, { method: 'PUT', body });
      else await api('/specialists', { method: 'POST', body });
      reset();
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function deactivate(id) {
    if (!window.confirm('¿Desactivar a este especialista?')) return;
    try {
      await api(`/specialists/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <form onSubmit={submit} className="border border-line bg-surface p-5 sm:p-6">
        <Toolbar>
          <div className="min-w-[180px] flex-1">
            <label className="lbl" htmlFor="sp-name">Nombre</label>
            <input
              id="sp-name"
              className="field"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Dra. Ana Ruiz"
              required
            />
          </div>
          <div className="min-w-[160px] flex-1">
            <label className="lbl" htmlFor="sp-area">Área</label>
            <input
              id="sp-area"
              className="field"
              value={form.area}
              onChange={(e) => setForm({ ...form, area: e.target.value })}
              placeholder="Veterinaria"
            />
          </div>
          <button type="submit" className="btn-solid" disabled={busy}>
            {editing ? 'Guardar' : 'Crear'}
          </button>
          {editing && (
            <button type="button" className="btn-line" onClick={reset}>
              Cancelar
            </button>
          )}
        </Toolbar>
        {error && (
          <p className="mt-4 border-l-2 border-tone-red bg-pale-red px-3 py-2 text-[12px] text-tone-red">
            {error}
          </p>
        )}
      </form>

      <div className="mt-6">
        <TableHead>
          <div className="grid grid-cols-[1fr_1fr_80px_130px] gap-4">
            <span>Nombre</span><span>Área</span><span>Estado</span><span className="text-right">Acciones</span>
          </div>
        </TableHead>
        {rows.map((row) => (
          <div
            key={row.id}
            className="grid grid-cols-1 items-center gap-2 border-b border-line py-3 sm:grid-cols-[1fr_1fr_80px_130px] sm:gap-4"
          >
            <span className="text-[13px] text-ink">{row.name}</span>
            <span className="text-[12px] text-muted">{row.area ?? '—'}</span>
            <span>
              <span className={`tag ${row.active ? 'bg-pale-green text-tone-green' : 'bg-pale-red text-tone-red'}`}>
                {row.active ? 'Activo' : 'Inactivo'}
              </span>
            </span>
            <span className="flex gap-4 sm:justify-end">
              <button
                type="button"
                className="btn-quiet text-ink"
                onClick={() => {
                  setEditing(row.id);
                  setForm({ name: row.name, area: row.area ?? '' });
                }}
              >
                Editar
              </button>
              {!!row.active && (
                <button type="button" className="btn-quiet hover:text-tone-red" onClick={() => deactivate(row.id)}>
                  Desactivar
                </button>
              )}
            </span>
          </div>
        ))}
      </div>
    </>
  );
}

function UsersTab() {
  const { rows, error, setError, load } = useRows('/users');
  const [form, setForm] = useState({ name: '', email: '', role: 'RECEPCIONISTA', phone: '', password: '' });
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);

  function reset() {
    setForm({ name: '', email: '', role: 'RECEPCIONISTA', phone: '', password: '' });
    setEditing(null);
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const payload = {
        name: form.name,
        email: form.email,
        role: form.role,
        phone: form.phone || null,
        active: true,
      };
      if (form.password) payload.password = form.password;

      const body = JSON.stringify(payload);
      if (editing) await api(`/users/${editing}`, { method: 'PUT', body });
      else await api('/users', { method: 'POST', body });

      reset();
      await load();
    } catch (err) {
      setError(err.details ? err.details.map((d) => d.message).join(' · ') : err.message);
    } finally {
      setBusy(false);
    }
  }

  async function deactivate(id) {
    if (!window.confirm('¿Desactivar esta cuenta? No podrá iniciar sesión.')) return;
    try {
      await api(`/users/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <form onSubmit={submit} className="border border-line bg-surface p-5 sm:p-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="lbl" htmlFor="u-name">Nombre</label>
            <input id="u-name" className="field" value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </div>
          <div>
            <label className="lbl" htmlFor="u-email">Correo</label>
            <input id="u-email" type="email" className="field" value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          </div>
          <div>
            <label className="lbl" htmlFor="u-role">Rol</label>
            <select id="u-role" className="field" value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}>
              {ROLE_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </div>
          <div>
            <label className="lbl" htmlFor="u-phone">Teléfono</label>
            <input id="u-phone" className="field font-mono text-[12px]" value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="Opcional" />
          </div>
          <div>
            <label className="lbl" htmlFor="u-pass">
              Contraseña {editing && <span className="normal-case tracking-normal">(vacío = no cambia)</span>}
            </label>
            <input id="u-pass" type="password" className="field" value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required={!editing} minLength={8} autoComplete="new-password" />
          </div>
          <div className="flex items-end gap-3">
            <button type="submit" className="btn-solid" disabled={busy}>
              {editing ? 'Guardar' : 'Crear'}
            </button>
            {editing && <button type="button" className="btn-line" onClick={reset}>Cancelar</button>}
          </div>
        </div>
        {error && (
          <p className="mt-4 border-l-2 border-tone-red bg-pale-red px-3 py-2 text-[12px] text-tone-red">
            {error}
          </p>
        )}
      </form>

      <div className="mt-6">
        <TableHead>
          <div className="grid grid-cols-[1fr_1fr_110px_80px_130px] gap-4">
            <span>Nombre</span><span>Correo</span><span>Rol</span><span>Estado</span><span className="text-right">Acciones</span>
          </div>
        </TableHead>
        {rows.map((row) => (
          <div
            key={row.id}
            className="grid grid-cols-1 items-center gap-2 border-b border-line py-3 sm:grid-cols-[1fr_1fr_110px_80px_130px] sm:gap-4"
          >
            <span className="text-[13px] text-ink">{row.name}</span>
            <span className="truncate font-mono text-[11px] text-muted">{row.email}</span>
            <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink-soft">
              {ROLE_OPTIONS.find((r) => r.value === row.role)?.label ?? row.role}
            </span>
            <span>
              <span className={`tag ${row.active ? 'bg-pale-green text-tone-green' : 'bg-pale-red text-tone-red'}`}>
                {row.active ? 'Activo' : 'Inactivo'}
              </span>
            </span>
            <span className="flex gap-4 sm:justify-end">
              <button
                type="button"
                className="btn-quiet text-ink"
                onClick={() => {
                  setEditing(row.id);
                  setForm({
                    name: row.name,
                    email: row.email,
                    role: row.role,
                    phone: row.phone ?? '',
                    password: '',
                  });
                }}
              >
                Editar
              </button>
              {!!row.active && (
                <button type="button" className="btn-quiet hover:text-tone-red" onClick={() => deactivate(row.id)}>
                  Desactivar
                </button>
              )}
            </span>
          </div>
        ))}
      </div>
    </>
  );
}

export default function Catalogos() {
  const [tab, setTab] = useState('services');

  return (
    <>
      <section className="reveal">
        <p className="eyebrow">SuperAdmin</p>
        <h1 className="mt-2 text-[2.6rem] sm:text-[3.4rem]">Catálogos</h1>
        <p className="mt-2 max-w-lg text-[13px] text-muted">
          Alimenta la aplicación: servicios, personal y cuentas. Lo que se desactiva deja de
          ofrecerse, pero el historial se conserva.
        </p>
      </section>

      <nav className="reveal mt-8 flex gap-6 border-b border-line" style={{ animationDelay: '60ms' }}>
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`-mb-px border-b px-0 pb-2.5 font-mono text-[10px] uppercase tracking-[0.16em] transition-colors ${
              tab === item.id
                ? 'border-ink text-ink'
                : 'border-transparent text-muted hover:text-ink-soft'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      <div className="reveal mt-6" key={tab} style={{ animationDelay: '80ms' }}>
        {tab === 'services' && <ServicesTab />}
        {tab === 'specialists' && <SpecialistsTab />}
        {tab === 'users' && <UsersTab />}
      </div>
    </>
  );
}
