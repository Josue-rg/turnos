import { useEffect, useState } from 'react';
import { api, price } from '../api.js';

const SPANS = ['sm:col-span-4', 'sm:col-span-2', 'sm:col-span-3', 'sm:col-span-3'];

export default function Servicios() {
  const [services, setServices] = useState([]);
  const [specialists, setSpecialists] = useState([]);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [svc, esp] = await Promise.all([api('/services'), api('/specialists')]);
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
    <>
      <section className="reveal">
        <p className="eyebrow">Catálogo</p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <h1 className="text-[2.6rem] sm:text-[3.4rem]">Servicios</h1>
          <p className="pb-2 font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
            {services.length} servicios activos
          </p>
        </div>
      </section>

      {error && (
        <p className="mt-6 border-l-2 border-tone-red bg-pale-red px-4 py-2.5 text-[13px] text-tone-red">
          {error}
        </p>
      )}

      {loading ? (
        <p className="py-16 text-center font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
          Cargando catálogo
        </p>
      ) : (
        <section className="reveal mt-8 grid grid-cols-1 gap-px border border-line bg-line sm:grid-cols-6">
          {services.map((service, index) => (
            <article
              key={service.id}
              className={`flex flex-col justify-between bg-surface p-6 sm:p-7 ${SPANS[index % SPANS.length]}`}
            >
              <div>
                <p className="eyebrow">{String(index + 1).padStart(2, '0')}</p>
                <h2 className="mt-3 font-serif text-[1.45rem] leading-tight tracking-[-0.02em] text-ink">
                  {service.name}
                </h2>
              </div>
              <div className="mt-7 flex items-baseline justify-between gap-4 border-t border-line pt-3">
                <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
                  {service.duration_min} min
                </span>
                <span className="font-serif text-[1.1rem] text-ink">{price(service.price)}</span>
              </div>
            </article>
          ))}
        </section>
      )}

      <section className="reveal mt-12" style={{ animationDelay: '120ms' }}>
        <div className="flex items-baseline justify-between border-b border-line pb-2.5">
          <h2 className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">Personal</h2>
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#b3b2ad]">
            {specialists.length} activos
          </span>
        </div>

        <ul className="divide-y divide-line border-b border-line">
          {specialists.map((specialist, index) => (
            <li key={specialist.id} className="flex items-baseline gap-4 py-3.5">
              <span className="font-mono text-[9px] tracking-[0.12em] text-[#b3b2ad]">
                {String(index + 1).padStart(2, '0')}
              </span>
              <span className="text-[14px] text-ink">{specialist.name}</span>
              <span className="ml-auto text-right text-[12px] text-muted">
                {specialist.area}
                {specialist.branch_name ? ` · ${specialist.branch_name}` : ''}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
