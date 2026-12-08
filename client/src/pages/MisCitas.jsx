import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, timeOf, compactDate } from '../api.js';
import { cacheGet, cacheSet } from '../lib/cache.js';
import { useOnline } from '../lib/online.js';

const STATUS = {
  PENDIENTE: { cls: 'bg-pale-yellow text-tone-yellow', label: 'Pendiente' },
  CONFIRMADA: { cls: 'bg-pale-green text-tone-green', label: 'Confirmada' },
  ATENDIDA: { cls: 'bg-pale-blue text-tone-blue', label: 'Atendida' },
  CANCELADA: { cls: 'bg-pale-red text-tone-red', label: 'Cancelada' },
};

export default function MisCitas() {
  const online = useOnline();
  const [items, setItems] = useState([]);
  const [stale, setStale] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await api('/appointments');
      setItems(rows);
      setStale(false);
      cacheSet('mis-citas', rows);
    } catch (err) {
      const cached = cacheGet('mis-citas');
      if (!online && cached) {
        setItems(cached);
        setStale(true);
      } else {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  }, [online]);

  useEffect(() => {
    load();
  }, [load]);

  async function cancel(id) {
    setBusy(id);
    try {
      const updated = await api(`/appointments/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'CANCELADA' }),
      });
      setItems((prev) => prev.map((item) => (item.id === id ? updated : item)));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <section className="reveal">
        <p className="eyebrow">Mi cuenta</p>
        <h1 className="mt-2 text-[2.6rem] sm:text-[3.4rem]">Mis citas</h1>
        <p className="mt-2 max-w-md text-[13px] text-muted">
          Aquí ves el estado de tus reservas. Puedes cancelar mientras no hayan sido atendidas.
        </p>
      </section>

      {stale && (
        <p className="mt-6 border-l-2 border-tone-yellow bg-pale-yellow px-4 py-2.5 font-mono text-[9px] uppercase tracking-[0.14em] text-tone-yellow">
          Datos guardados · se actualizarán al recuperar la conexión
        </p>
      )}

      {error && (
        <p className="mt-6 border-l-2 border-tone-red bg-pale-red px-4 py-2.5 text-[13px] text-tone-red">
          {error}
        </p>
      )}

      <section className="reveal mt-8" style={{ animationDelay: '80ms' }}>
        {loading ? (
          <p className="py-12 text-center font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
            Cargando citas
          </p>
        ) : items.length === 0 ? (
          <div className="border border-dashed border-line px-6 py-14 text-center">
            <p className="font-serif text-xl text-ink">Todavía no tienes citas</p>
            <p className="mx-auto mt-1.5 max-w-xs text-[13px] text-muted">
              Reserva en menos de un minuto y aquí verás el estado del turno.
            </p>
            <Link to="/reservar" className="btn-solid mt-6">
              Reservar
            </Link>
          </div>
        ) : (
          <ul className="border-t border-line">
            {items.map((item, index) => {
              const style = STATUS[item.status] ?? STATUS.PENDIENTE;
              const cancellable = item.status === 'PENDIENTE' || item.status === 'CONFIRMADA';
              return (
                <li
                  key={item.id}
                  className="reveal grid grid-cols-[1fr_auto] items-center gap-4 border-b border-line py-4 sm:grid-cols-[110px_1fr_120px_auto] sm:gap-6"
                  style={{ animationDelay: `${100 + index * 45}ms` }}
                >
                  <div>
                    <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
                      {compactDate(item.starts_at.slice(0, 10))}
                    </p>
                    <p className="mt-1.5 font-serif text-[1.3rem] leading-tight tracking-[-0.02em] text-ink">
                      {timeOf(item.starts_at)}
                    </p>
                  </div>

                  <div className="min-w-0">
                    <p className="truncate text-[14px] text-ink">{item.service_name}</p>
                    <p className="truncate text-[13px] text-muted">
                      {item.specialist_name ?? 'Sin especialista asignado'}
                      {item.branch_name ? ` · ${item.branch_name}` : ''}
                    </p>
                  </div>

                  <div>
                    <span className={`tag ${style.cls}`}>{style.label}</span>
                  </div>

                  <div className="justify-self-end">
                    {cancellable ? (
                      <button
                        type="button"
                        className="btn-quiet hover:text-tone-red"
                        disabled={busy === item.id || !online}
                        onClick={() => cancel(item.id)}
                      >
                        Cancelar
                      </button>
                    ) : (
                      <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-[#b3b2ad]">
                        —
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
