import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, todayISO, timeOf, longDate } from '../api.js';
import { cacheGet, cacheSet } from '../lib/cache.js';
import { useOnline } from '../lib/online.js';

const STATUS = {
  PENDIENTE: { cls: 'bg-pale-yellow text-tone-yellow', label: 'Pendiente' },
  CONFIRMADA: { cls: 'bg-pale-green text-tone-green', label: 'Confirmada' },
  ATENDIDA: { cls: 'bg-pale-blue text-tone-blue', label: 'Atendida' },
  CANCELADA: { cls: 'bg-pale-red text-tone-red', label: 'Cancelada' },
};

function Tag({ status }) {
  const style = STATUS[status] ?? STATUS.PENDIENTE;
  return <span className={`tag ${style.cls}`}>{style.label}</span>;
}

/** "ahora" en formato local que acepta <input type="datetime-local">. */
function nowLocalInput() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes(),
  )}`;
}

function CheckIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="M1.75 6.4 4.4 9 10.25 3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CrossIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="M2.5 2.5l7 7m0-7l-7 7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export default function Agenda() {
  const online = useOnline();
  const [date, setDate] = useState(todayISO());
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(null);
  const [reschedule, setReschedule] = useState(null);
  const minDateTime = nowLocalInput();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await api(`/appointments?date=${date}`);
      setItems(rows);
      setStale(false);
      cacheSet(`agenda:${date}`, rows);
    } catch (err) {
      const cached = cacheGet(`agenda:${date}`);
      if (!online && cached) {
        setItems(cached);
        setStale(true);
      } else {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  }, [date, online]);

  useEffect(() => {
    load();
  }, [load]);

  async function changeStatus(id, status) {
    setBusy(id);
    try {
      const updated = await api(`/appointments/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setItems((prev) => prev.map((item) => (item.id === id ? updated : item)));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  async function saveReschedule() {
    if (!reschedule) return;
    setBusy(reschedule.id);
    try {
      const updated = await api(`/appointments/${reschedule.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ starts_at: reschedule.value }),
      });
      setItems((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setReschedule(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  const pendientes = items.filter((i) => i.status === 'PENDIENTE').length;
  const confirmadas = items.filter((i) => i.status === 'CONFIRMADA').length;

  return (
    <>
      <section className="reveal">
        <p className="eyebrow">{longDate(date)}</p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
          <h1 className="text-[2.6rem] sm:text-[3.4rem]">Agenda</h1>
          <div className="w-[172px]">
            <label className="lbl" htmlFor="fecha">
              Fecha
            </label>
            <input
              id="fecha"
              type="date"
              className="field font-mono text-[11px] tracking-wide"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
        </div>
      </section>

      <section
        className="reveal mt-9 grid grid-cols-3 divide-x divide-line border border-line bg-surface"
        style={{ animationDelay: '80ms' }}
      >
        {[
          { label: 'Total', value: items.length },
          { label: 'Pendientes', value: pendientes },
          { label: 'Confirmadas', value: confirmadas },
        ].map((stat) => (
          <div key={stat.label} className="min-w-0 px-3 py-4 sm:px-7 sm:py-6">
            <p className="eyebrow truncate">{stat.label}</p>
            <p className="mt-1.5 font-serif text-[1.65rem] tracking-[-0.03em] text-ink sm:text-[2.5rem]">
              {String(stat.value).padStart(2, '0')}
            </p>
          </div>
        ))}
      </section>

      <section className="reveal mt-10" style={{ animationDelay: '140ms' }}>
        <div className="flex items-baseline justify-between border-b border-line pb-2.5">
          <h2 className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">Citas del día</h2>
          <Link to="/reservar" className="btn-quiet">
            + Nueva
          </Link>
        </div>

        {stale && (
          <p className="mt-4 border-l-2 border-tone-yellow bg-pale-yellow px-4 py-2.5 font-mono text-[9px] uppercase tracking-[0.14em] text-tone-yellow">
            Datos guardados · sin conexión
          </p>
        )}

        {error && (
          <p className="mt-4 border-l-2 border-tone-red bg-pale-red px-4 py-2.5 text-[13px] text-tone-red">
            {error}
          </p>
        )}

        {loading ? (
          <p className="py-12 text-center font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
            Cargando agenda
          </p>
        ) : items.length === 0 ? (
          <div className="mt-6 border border-dashed border-line px-6 py-14 text-center">
            <p className="font-serif text-xl text-ink">Sin citas para este día</p>
            <p className="mx-auto mt-1.5 max-w-xs text-[13px] text-muted">
              Cambia la fecha o registra una reserva para comenzar la agenda.
            </p>
            <Link to="/reservar" className="btn-solid mt-6">
              Registrar reserva
            </Link>
          </div>
        ) : (
          <ul>
            {items.map((item, index) => (
              <li
                key={item.id}
                className="reveal grid grid-cols-[62px_1fr] items-start gap-x-4 gap-y-3 border-b border-line py-5 sm:grid-cols-[88px_1fr_128px_auto] sm:items-center sm:gap-x-6"
                style={{ animationDelay: `${180 + index * 45}ms` }}
              >
                <div>
                  <p className="font-serif text-[1.35rem] leading-none tracking-[-0.02em] text-ink">
                    {timeOf(item.starts_at)}
                  </p>
                  <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-[#a8a7a2]">
                    {item.duration_min} min
                  </p>
                </div>

                <div className="min-w-0">
                  <p className="truncate text-[14px] font-medium text-ink">{item.client_name}</p>
                  <p className="truncate text-[13px] text-muted">
                    {item.service_name}
                    {item.specialist_name ? ` — ${item.specialist_name}` : ''}
                    {item.branch_name ? ` · ${item.branch_name}` : ''}
                  </p>
                  <p className="mt-0.5 font-mono text-[10px] tracking-wide text-[#a8a7a2]">
                    {item.client_phone}
                  </p>
                </div>

                <div className="col-span-2 sm:col-span-1">
                  <Tag status={item.status} />
                </div>

                <div className="col-span-2 flex flex-wrap items-center gap-x-5 gap-y-2 sm:col-span-1 sm:justify-end">
                  {reschedule?.id === item.id ? (
                    <form
                      className="flex w-full flex-wrap items-center gap-x-5 gap-y-2 sm:justify-end"
                      onSubmit={(event) => {
                        event.preventDefault();
                        saveReschedule();
                      }}
                    >
                      <input
                        type="datetime-local"
                        className="field w-[190px] py-1.5 font-mono text-[11px]"
                        value={reschedule.value}
                        onChange={(e) => setReschedule({ ...reschedule, value: e.target.value })}
                        min={minDateTime}
                        required
                      />
                      <button
                        type="submit"
                        className="btn-quiet text-ink hover:opacity-60"
                        disabled={busy === item.id}
                      >
                        Guardar
                      </button>
                      <button type="button" className="btn-quiet" onClick={() => setReschedule(null)}>
                        Descartar
                      </button>
                    </form>
                  ) : (
                    <>
                      {item.status === 'PENDIENTE' && (
                        <button
                          type="button"
                          className="btn-quiet text-ink hover:opacity-60"
                          disabled={busy === item.id}
                          onClick={() => changeStatus(item.id, 'CONFIRMADA')}
                        >
                          <CheckIcon />
                          Confirmar
                        </button>
                      )}
                      {(item.status === 'PENDIENTE' || item.status === 'CONFIRMADA') && (
                        <button
                          type="button"
                          className="btn-quiet text-ink hover:opacity-60"
                          disabled={busy === item.id}
                          onClick={() => changeStatus(item.id, 'ATENDIDA')}
                        >
                          <CheckIcon />
                          Atendida
                        </button>
                      )}
                      {item.status !== 'CANCELADA' && item.status !== 'ATENDIDA' && (
                        <button
                          type="button"
                          className="btn-quiet"
                          disabled={busy === item.id}
                          onClick={() =>
                            setReschedule({
                              id: item.id,
                              value: String(item.starts_at).slice(0, 16).replace(' ', 'T'),
                            })
                          }
                        >
                          Reagendar
                        </button>
                      )}
                      {item.status !== 'CANCELADA' && item.status !== 'ATENDIDA' && (
                        <button
                          type="button"
                          className="btn-quiet hover:text-tone-red"
                          disabled={busy === item.id}
                          onClick={() => changeStatus(item.id, 'CANCELADA')}
                        >
                          <CrossIcon />
                          Cancelar
                        </button>
                      )}
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
