import { useCallback, useEffect, useState } from 'react';
import { api, price } from '../api.js';

const TABS = [
  { id: 'services', label: 'Servicios' },
  { id: 'specialists', label: 'Especialistas' },
  { id: 'branches', label: 'Sucursales' },
  { id: 'schedules', label: 'Horarios' },
  { id: 'users', label: 'Usuarios' },
];

const ROLE_OPTIONS = [
  { value: 'SUPERADMIN', label: 'SuperAdmin' },
  { value: 'RECEPCIONISTA', label: 'Recepción' },
  { value: 'ESPECIALISTA', label: 'Especialista' },
  { value: 'CLIENTE', label: 'Cliente' },
];

const DAY_NAMES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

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

function FormError({ error }) {
  if (!error) return null;
  return (
    <p className="mt-4 border-l-2 border-tone-red bg-pale-red px-3 py-2 text-[12px] text-tone-red">
      {error}
    </p>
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
      if (editing) await api(`/services/${editing}`, { method: 'PUT', body });
      else await api('/services', { method: 'POST', body });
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
              minLength={3}
              maxLength={120}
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
              max="1000000"
              step="0.01"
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
        <FormError error={error} />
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
  const { rows: branches } = useRows('/branches?all=1');
  const [form, setForm] = useState({ name: '', area: '', branch_id: '' });
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);

  function reset() {
    setForm({ name: '', area: '', branch_id: '' });
    setEditing(null);
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = JSON.stringify({
        name: form.name,
        area: form.area || null,
        branch_id: form.branch_id ? Number(form.branch_id) : null,
        active: true,
      });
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
              minLength={3}
              maxLength={120}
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
              required
              minLength={3}
              maxLength={120}
            />
          </div>
          <div className="min-w-[170px]">
            <label className="lbl" htmlFor="sp-branch">Sucursal</label>
            <select
              id="sp-branch"
              className="field"
              value={form.branch_id}
              onChange={(e) => setForm({ ...form, branch_id: e.target.value })}
              required
            >
              <option value="">Selecciona una sucursal…</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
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
        <FormError error={error} />
      </form>

      <div className="mt-6">
        <TableHead>
          <div className="grid grid-cols-[1fr_1fr_1fr_80px_130px] gap-4">
            <span>Nombre</span><span>Área</span><span>Sucursal</span><span>Estado</span><span className="text-right">Acciones</span>
          </div>
        </TableHead>
        {rows.map((row) => (
          <div
            key={row.id}
            className="grid grid-cols-1 items-center gap-2 border-b border-line py-3 sm:grid-cols-[1fr_1fr_1fr_80px_130px] sm:gap-4"
          >
            <span className="text-[13px] text-ink">{row.name}</span>
            <span className="text-[12px] text-muted">{row.area ?? '—'}</span>
            <span className="text-[12px] text-muted">{row.branch_name ?? '—'}</span>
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
                    area: row.area ?? '',
                    branch_id: row.branch_id ?? '',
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

function BranchesTab() {
  const { rows, error, setError, load } = useRows('/branches?all=1');
  const [form, setForm] = useState({ name: '', address: '', phone: '' });
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);

  function reset() {
    setForm({ name: '', address: '', phone: '' });
    setEditing(null);
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = JSON.stringify({
        name: form.name,
        address: form.address || null,
        phone: form.phone || null,
        active: true,
      });
      if (editing) await api(`/branches/${editing}`, { method: 'PUT', body });
      else await api('/branches', { method: 'POST', body });
      reset();
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function deactivate(id) {
    if (!window.confirm('¿Desactivar esta sucursal?')) return;
    try {
      await api(`/branches/${id}`, { method: 'DELETE' });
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
            <label className="lbl" htmlFor="br-name">Sucursal</label>
            <input
              id="br-name"
              className="field"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Sucursal Centro"
              required
              minLength={3}
              maxLength={120}
            />
          </div>
          <div className="min-w-[200px] flex-1">
            <label className="lbl" htmlFor="br-address">Dirección</label>
            <input
              id="br-address"
              className="field"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="Av. Reforma 123"
              required
              minLength={3}
              maxLength={200}
            />
          </div>
          <div className="w-[150px]">
            <label className="lbl" htmlFor="br-phone">Teléfono</label>
            <input
              id="br-phone"
              className="field font-mono text-[12px]"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="Opcional"
              inputMode="tel"
              pattern="[0-9+()\s\-]{7,20}"
              maxLength={20}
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
        <FormError error={error} />
      </form>

      <div className="mt-6">
        <TableHead>
          <div className="grid grid-cols-[1fr_1fr_120px_80px_130px] gap-4">
            <span>Sucursal</span><span>Dirección</span><span>Teléfono</span><span>Estado</span><span className="text-right">Acciones</span>
          </div>
        </TableHead>
        {rows.map((row) => (
          <div
            key={row.id}
            className="grid grid-cols-1 items-center gap-2 border-b border-line py-3 sm:grid-cols-[1fr_1fr_120px_80px_130px] sm:gap-4"
          >
            <span className="text-[13px] text-ink">{row.name}</span>
            <span className="text-[12px] text-muted">{row.address ?? '—'}</span>
            <span className="font-mono text-[11px] text-muted">{row.phone ?? '—'}</span>
            <span>
              <span className={`tag ${row.active ? 'bg-pale-green text-tone-green' : 'bg-pale-red text-tone-red'}`}>
                {row.active ? 'Activa' : 'Inactiva'}
              </span>
            </span>
            <span className="flex gap-4 sm:justify-end">
              <button
                type="button"
                className="btn-quiet text-ink"
                onClick={() => {
                  setEditing(row.id);
                  setForm({ name: row.name, address: row.address ?? '', phone: row.phone ?? '' });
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

const DEFAULT_DAY = { open_time: '09:00', close_time: '19:00', slot_min: 30, active: false };

function SchedulesTab() {
  const { rows, error, setError } = useRows('/schedules?all=1');
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(null);

  useEffect(() => {
    const map = {};
    for (let day = 0; day <= 6; day += 1) {
      const row = rows.find((r) => Number(r.weekday) === day);
      map[day] = row
        ? {
            open_time: String(row.open_time).slice(0, 5),
            close_time: String(row.close_time).slice(0, 5),
            slot_min: row.slot_min,
            active: Boolean(row.active),
          }
        : { ...DEFAULT_DAY };
    }
    setDraft(map);
  }, [rows]);

  function update(day, field) {
    return (e) => {
      setError(null);
      setDraft((prev) => ({
        ...prev,
        [day]: {
          ...prev[day],
          [field]: e.target.type === 'checkbox' ? e.target.checked : e.target.value,
        },
      }));
    };
  }

  async function save(day) {
    setBusy(day);
    setError(null);
    try {
      const row = draft[day];
      const updated = await api(`/schedules/${day}`, {
        method: 'PUT',
        body: JSON.stringify({
          open_time: row.open_time,
          close_time: row.close_time,
          slot_min: Number(row.slot_min),
          active: row.active,
        }),
      });
      // Se actualiza SOLO la fila guardada: las demás ediciones sin guardar
      // (por ejemplo, un check desmarcado) no se pierden.
      setDraft((prev) => ({
        ...prev,
        [day]: {
          open_time: String(updated.open_time).slice(0, 5),
          close_time: String(updated.close_time).slice(0, 5),
          slot_min: updated.slot_min,
          active: Boolean(updated.active),
        },
      }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  if (!draft) {
    return (
      <p className="py-10 text-center font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
        Cargando horario
      </p>
    );
  }

  return (
    <>
      <p className="border border-line bg-surface px-5 py-4 text-[12px] text-muted">
        Define la apertura, el cierre y el intervalo entre citas de cada día. Con esto la
        pantalla de reserva solo muestra horarios posibles.
      </p>

      <div className="mt-4">
        <TableHead>
          <div className="grid grid-cols-[1fr_90px_90px_90px_70px_90px] gap-3">
            <span>Día</span><span>Apertura</span><span>Cierre</span><span>Intervalo</span><span>Activo</span><span className="text-right">Acción</span>
          </div>
        </TableHead>

        {[1, 2, 3, 4, 5, 6, 0].map((day) => (
          <form
            key={day}
            className="grid grid-cols-2 items-center gap-3 border-b border-line py-2.5 sm:grid-cols-[1fr_90px_90px_90px_70px_90px]"
            onSubmit={(event) => {
              event.preventDefault();
              save(day);
            }}
          >
            <span className="col-span-2 text-[13px] text-ink sm:col-span-1">{DAY_NAMES[day]}</span>
            <input
              type="time"
              className="field py-1.5 font-mono text-[11px]"
              value={draft[day].open_time}
              onChange={update(day, 'open_time')}
              aria-label={`Apertura ${DAY_NAMES[day]}`}
              required
            />
            <input
              type="time"
              className="field py-1.5 font-mono text-[11px]"
              value={draft[day].close_time}
              onChange={update(day, 'close_time')}
              aria-label={`Cierre ${DAY_NAMES[day]}`}
              min={draft[day].open_time}
              required
            />
            <input
              type="number"
              min="5"
              max="240"
              step="5"
              className="field py-1.5 font-mono text-[11px]"
              value={draft[day].slot_min}
              onChange={update(day, 'slot_min')}
              aria-label={`Intervalo ${DAY_NAMES[day]}`}
              required
            />
            <label className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.12em] text-muted">
              <input
                type="checkbox"
                checked={draft[day].active}
                onChange={update(day, 'active')}
                aria-label={`Activo ${DAY_NAMES[day]}`}
              />
              Abierto
            </label>
            <button
              type="submit"
              className="btn-quiet justify-self-end text-ink"
              disabled={busy === day}
            >
              {busy === day ? 'Guardando' : 'Guardar'}
            </button>
          </form>
        ))}
      </div>

      <FormError error={error} />
    </>
  );
}

function UsersTab() {
  const { rows, error, setError, load } = useRows('/users');
  const { rows: specialists } = useRows('/specialists?all=1');
  const [form, setForm] = useState({
    name: '',
    email: '',
    role: 'RECEPCIONISTA',
    phone: '',
    password: '',
    specialist_id: '',
  });
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);

  function reset() {
    setForm({
      name: '',
      email: '',
      role: 'RECEPCIONISTA',
      phone: '',
      password: '',
      specialist_id: '',
    });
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
        specialist_id:
          form.role === 'ESPECIALISTA' && form.specialist_id
            ? Number(form.specialist_id)
            : null,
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

  const specialistName = (id) => specialists.find((s) => s.id === id)?.name ?? '—';

  return (
    <>
      <form onSubmit={submit} className="border border-line bg-surface p-5 sm:p-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="lbl" htmlFor="u-name">Nombre</label>
            <input id="u-name" className="field" value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required minLength={3} maxLength={120} />
          </div>
          <div>
            <label className="lbl" htmlFor="u-email">Correo</label>
            <input id="u-email" type="email" className="field" value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required maxLength={160} />
          </div>
          <div>
            <label className="lbl" htmlFor="u-role">Rol</label>
            <select id="u-role" className="field" value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value, specialist_id: '' })}
              required>
              {ROLE_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </div>
          <div>
            <label className="lbl" htmlFor="u-phone">Teléfono</label>
            <input id="u-phone" className="field font-mono text-[12px]" value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="Opcional" inputMode="tel"
              pattern="[0-9+()\s\-]{7,20}" maxLength={20} />
          </div>
          <div>
            <label className="lbl" htmlFor="u-pass">
              Contraseña {editing && <span className="normal-case tracking-normal">(vacío = no cambia)</span>}
            </label>
            <input id="u-pass" type="password" className="field" value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required={!editing} minLength={8} maxLength={72} autoComplete="new-password" />
          </div>
          {form.role === 'ESPECIALISTA' && (
            <div>
              <label className="lbl" htmlFor="u-specialist">Especialista ligado</label>
              <select id="u-specialist" className="field" value={form.specialist_id}
                onChange={(e) => setForm({ ...form, specialist_id: e.target.value })} required>
                <option value="">Selecciona…</option>
                {specialists.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}{s.area ? ` — ${s.area}` : ''}</option>
                ))}
              </select>
            </div>
          )}
          <div className="flex items-end gap-3">
            <button type="submit" className="btn-solid" disabled={busy}>
              {editing ? 'Guardar' : 'Crear'}
            </button>
            {editing && <button type="button" className="btn-line" onClick={reset}>Cancelar</button>}
          </div>
        </div>
        <FormError error={error} />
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
              {row.role === 'ESPECIALISTA' && row.specialist_id
                ? ` · ${specialistName(row.specialist_id)}`
                : ''}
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
                    specialist_id: row.specialist_id ?? '',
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
          Alimenta la aplicación: servicios, personal, sucursales, horarios y cuentas. Lo que se
          desactiva deja de ofrecerse, pero el historial se conserva.
        </p>
      </section>

      <nav className="reveal mt-8 flex flex-wrap gap-x-6 gap-y-2 border-b border-line" style={{ animationDelay: '60ms' }}>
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
        {tab === 'branches' && <BranchesTab />}
        {tab === 'schedules' && <SchedulesTab />}
        {tab === 'users' && <UsersTab />}
      </div>
    </>
  );
}
