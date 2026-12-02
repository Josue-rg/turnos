import { useEffect, useState } from 'react';
import { api } from '../api.js';

const currency = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  maximumFractionDigits: 0,
});

export default function Servicios() {
  const [services, setServices] = useState([]);
  const [specialists, setSpecialists] = useState([]);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [svc, esp] = await Promise.all([
          api('/services'),
          api('/services/specialists'),
        ]);
        setServices(svc);
        setSpecialists(esp);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Servicios</h1>
        <p className="mt-1 text-sm text-slate-500">Catálogo activo y personal disponible.</p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="card p-10 text-center text-sm text-slate-400">Cargando…</div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {services.map((s) => (
            <div key={s.id} className="card flex items-start justify-between gap-4 p-5">
              <div>
                <p className="font-semibold text-slate-900">{s.name}</p>
                <p className="mt-0.5 text-sm text-slate-500">{s.duration_min} minutos</p>
              </div>
              <span className="rounded-lg bg-brand-50 px-2.5 py-1 text-sm font-semibold text-brand-700">
                {Number(s.price) === 0 ? 'Sin costo' : currency.format(Number(s.price))}
              </span>
            </div>
          ))}
        </div>
      )}

      <div>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">
          Personal
        </h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {specialists.map((s) => (
            <span
              key={s.id}
              className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700"
            >
              {s.name}
              {s.area && <span className="text-slate-400"> · {s.area}</span>}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
