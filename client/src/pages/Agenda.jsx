import { useCallback, useEffect, useState } from 'react';
import { api, todayISO, timeOf, prettyDate } from '../api.js';

const STATUS_STYLE = {
  PENDIENTE: 'bg-amber-50 text-amber-700 ring-amber-200',
  CONFIRMADA: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  ATENDIDA: 'bg-slate-100 text-slate-600 ring-slate-200',
  CANCELADA: 'bg-rose-50 text-rose-700 ring-rose-200',
};

function Badge({ status }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold
                  ring-1 ring-inset ${STATUS_STYLE[status] ?? STATUS_STYLE.PENDIENTE}`}
    >
      {status.charAt(0) + status.slice(1).toLowerCase()}
    </span>
  );
}

export default function Agenda() {
  const [date, setDate] = useState(todayISO());
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await api(`/appointments?date=${date}`));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [date]);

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

  const pendientes = items.filter((i) => i.status === 'PENDIENTE').length;
  const confirmadas = items.filter((i) => i.status === 'CONFIRMADA').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Agenda del día</h1>
          <p className="mt-1 text-sm text-slate-500">
            {prettyDate(date)} · {items.length} cita{items.length === 1 ? '' : 's'}
          </p>
        </div>
        <div>
          <label className="label" htmlFor="fecha">
            Fecha
          </label>
          <input
            id="fecha"
            type="date"
            className="input w-auto"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {[
          { label: 'Total', value: items.length, tone: 'text-slate-900' },
          { label: 'Pendientes', value: pendientes, tone: 'text-amber-600' },
          { label: 'Confirmadas', value: confirmadas, tone: 'text-emerald-600' },
        ].map((stat) => (
          <div key={stat.label} className="card px-4 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
              {stat.label}
            </p>
            <p className={`mt-0.5 text-2xl font-bold ${stat.tone}`}>{stat.value}</p>
          </div>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="card p-10 text-center text-sm text-slate-400">Cargando agenda…</div>
      ) : items.length === 0 ? (
        <div className="card p-10 text-center">
          <p className="text-sm font-medium text-slate-600">Sin citas para este día</p>
          <p className="mt-1 text-sm text-slate-400">
            Cambia la fecha o registra una reserva desde “Reservar”.
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {items.map((item) => (
            <li key={item.id} className="card flex flex-wrap items-center gap-4 p-4">
              <div className="grid w-16 shrink-0 place-items-center rounded-xl bg-brand-50 py-2">
                <span className="text-base font-bold text-brand-700">{timeOf(item.starts_at)}</span>
                <span className="text-[10px] font-medium text-brand-500">
                  {item.duration_min} min
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-slate-900">{item.client_name}</p>
                <p className="truncate text-sm text-slate-500">
                  {item.service_name}
                  {item.specialist_name ? ` · ${item.specialist_name}` : ''}
                </p>
                <p className="text-xs text-slate-400">{item.client_phone}</p>
              </div>

              <Badge status={item.status} />

              <div className="flex gap-2">
                {item.status !== 'CONFIRMADA' && item.status !== 'ATENDIDA' && (
                  <button
                    type="button"
                    className="btn-primary px-3 py-1.5 text-xs"
                    disabled={busy === item.id}
                    onClick={() => changeStatus(item.id, 'CONFIRMADA')}
                  >
                    Confirmar
                  </button>
                )}
                {item.status !== 'CANCELADA' && (
                  <button
                    type="button"
                    className="btn-danger px-3 py-1.5 text-xs"
                    disabled={busy === item.id}
                    onClick={() => changeStatus(item.id, 'CANCELADA')}
                  >
                    Cancelar
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
