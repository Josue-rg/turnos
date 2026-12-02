import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, todayISO, timeOf, compactDate, price } from '../api.js';
import { useAuth } from '../auth.jsx';

const EMPTY = {
  service_id: '',
  specialist_id: '',
  date: todayISO(),
  time: '09:00',
  client_name: '',
  client_phone: '',
  notes: '',
};

function SummaryRow({ label, value }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line py-2.5">
      <dt className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted">{label}</dt>
      <dd className="text-right text-[13px] text-ink">{value}</dd>
    </div>
  );
}

export default function Reservar() {
  const { user, isStaff } = useAuth();
  const [form, setForm] = useState(EMPTY);
  const [services, setServices] = useState([]);
  const [specialists, setSpecialists] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [created, setCreated] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const [svc, esp] = await Promise.all([api('/services'), api('/specialists')]);
        setServices(svc);
        setSpecialists(esp);
        setForm((prev) => ({ ...prev, service_id: svc[0]?.id ?? '' }));
      } catch (err) {
        setError(err.message);
      }
    })();
  }, []);

  const selectedService = services.find((s) => String(s.id) === String(form.service_id));
  const selectedSpecialist = specialists.find((s) => String(s.id) === String(form.specialist_id));
  const showClientFields = isStaff || !user.phone;

  function update(field) {
    return (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));
  }

  async function onSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setCreated(null);
    try {
      const appointment = await api('/appointments', {
        method: 'POST',
        body: JSON.stringify({
          service_id: Number(form.service_id),
          specialist_id: form.specialist_id ? Number(form.specialist_id) : null,
          client_name: isStaff ? form.client_name : user.name,
          client_phone: form.client_phone || user.phone || '',
          starts_at: `${form.date}T${form.time}`,
          notes: form.notes || null,
        }),
      });
      setCreated(appointment);
      setForm((prev) => ({ ...EMPTY, date: prev.date, service_id: prev.service_id }));
    } catch (err) {
      setError(err.details ? err.details.map((d) => d.message).join(' · ') : err.message);
    } finally {
      setSaving(false);
    }
  }

  if (created) {
    return (
      <div className="reveal mx-auto max-w-md">
        <div className="border border-line bg-surface px-7 py-12 text-center sm:px-10">
          <p className="eyebrow">Registrada</p>
          <p className="mt-4 font-serif text-[3.2rem] leading-none tracking-[-0.03em] text-ink">
            {timeOf(created.starts_at)}
          </p>
          <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
            {compactDate(created.starts_at.slice(0, 10))}
          </p>

          <div className="mt-7 border-t border-line pt-5">
            <p className="text-[14px] text-ink">{created.client_name}</p>
            <p className="text-[13px] text-muted">
              {created.service_name}
              {created.specialist_name ? ` — ${created.specialist_name}` : ''}
            </p>
          </div>

          <p className="mt-5 font-mono text-[9px] uppercase leading-relaxed tracking-[0.12em] text-muted">
            Queda como pendiente hasta que recepción la confirme
          </p>

          <div className="mt-7 flex flex-col gap-2.5">
            <Link to={isStaff ? '/' : '/mis-citas'} className="btn-solid w-full">
              {isStaff ? 'Ver agenda' : 'Ver mis citas'}
            </Link>
            <button type="button" className="btn-line w-full" onClick={() => setCreated(null)}>
              Reservar otra
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <section className="reveal">
        <p className="eyebrow">Nueva reserva</p>
        <h1 className="mt-2 text-[2.6rem] sm:text-[3.4rem]">Reservar</h1>
        <p className="mt-2 max-w-md text-[13px] text-muted">
          Elige servicio, día y hora. La cita queda pendiente y recepción la confirma.
        </p>
      </section>

      <div className="mt-9 grid items-start gap-8 lg:grid-cols-[1fr_300px] lg:gap-12">
        <form
          onSubmit={onSubmit}
          className="reveal border border-line bg-surface p-6 sm:p-8"
          style={{ animationDelay: '80ms' }}
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="lbl" htmlFor="servicio">
                Servicio
              </label>
              <select id="servicio" className="field" value={form.service_id} onChange={update('service_id')} required>
                {services.length === 0 && <option value="">Sin servicios disponibles</option>}
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} — {s.duration_min} min
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="lbl" htmlFor="especialista">
                Especialista
              </label>
              <select id="especialista" className="field" value={form.specialist_id} onChange={update('specialist_id')}>
                <option value="">Sin preferencia</option>
                {specialists.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {s.area ? ` — ${s.area}` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="lbl" htmlFor="fecha">
                Fecha
              </label>
              <input
                id="fecha"
                type="date"
                className="field font-mono text-[11px]"
                min={todayISO()}
                value={form.date}
                onChange={update('date')}
                required
              />
            </div>
            <div>
              <label className="lbl" htmlFor="hora">
                Hora
              </label>
              <input
                id="hora"
                type="time"
                className="field font-mono text-[11px]"
                step="900"
                value={form.time}
                onChange={update('time')}
                required
              />
            </div>

            {!isStaff && (
              <div className="sm:col-span-2 border-l-2 border-line pl-4">
                <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted">A nombre de</p>
                <p className="mt-1 text-[13px] text-ink">
                  {user.name}
                  {user.phone ? ` · ${user.phone}` : ''}
                </p>
              </div>
            )}

            {showClientFields && (
              <>
                <div>
                  <label className="lbl" htmlFor="nombre">
                    {isStaff ? 'Cliente' : 'Teléfono de contacto'}
                  </label>
                  {isStaff ? (
                    <input
                      id="nombre"
                      className="field"
                      placeholder="María López"
                      value={form.client_name}
                      onChange={update('client_name')}
                      minLength={3}
                      required
                    />
                  ) : (
                    <input
                      id="nombre"
                      className="field font-mono text-[12px]"
                      placeholder="7711234567"
                      value={form.client_phone}
                      onChange={update('client_phone')}
                      minLength={7}
                      required
                    />
                  )}
                </div>
                {isStaff && (
                  <div>
                    <label className="lbl" htmlFor="telefono">
                      Teléfono
                    </label>
                    <input
                      id="telefono"
                      className="field font-mono text-[12px]"
                      placeholder="7711234567"
                      value={form.client_phone}
                      onChange={update('client_phone')}
                      minLength={7}
                      required
                    />
                  </div>
                )}
              </>
            )}

            <div className="sm:col-span-2">
              <label className="lbl" htmlFor="notas">
                Notas
              </label>
              <textarea
                id="notas"
                className="field resize-none"
                rows={2}
                maxLength={255}
                placeholder="Opcional"
                value={form.notes}
                onChange={update('notes')}
              />
            </div>
          </div>

          {error && (
            <p className="mt-5 border-l-2 border-tone-red bg-pale-red px-4 py-2.5 text-[13px] text-tone-red">
              {error}
            </p>
          )}

          <button type="submit" className="btn-solid mt-6 w-full" disabled={saving}>
            {saving ? 'Guardando' : 'Confirmar reserva'}
          </button>
        </form>

        <aside
          className="reveal border border-line bg-[#FBFBFA] p-6 lg:sticky lg:top-24"
          style={{ animationDelay: '140ms' }}
        >
          <p className="eyebrow">Resumen</p>
          <p className="mt-2.5 font-serif text-[1.4rem] leading-tight tracking-[-0.02em] text-ink">
            {selectedService?.name ?? 'Selecciona un servicio'}
          </p>

          <dl className="mt-5 border-t border-line">
            <SummaryRow label="Duración" value={`${selectedService?.duration_min ?? 30} min`} />
            <SummaryRow label="Fecha" value={compactDate(form.date)} />
            <SummaryRow label="Hora" value={form.time} />
            <SummaryRow label="Especialista" value={selectedSpecialist?.name ?? 'Sin preferencia'} />
          </dl>

          <div className="mt-4 flex items-baseline justify-between">
            <span className="eyebrow">Total</span>
            <span className="font-serif text-[1.5rem] tracking-[-0.02em] text-ink">
              {price(selectedService?.price)}
            </span>
          </div>

          <p className="mt-5 border-t border-line pt-4 font-mono text-[9px] uppercase leading-relaxed tracking-[0.12em] text-muted">
            Se registra como pendiente hasta que recepción la confirme
          </p>
        </aside>
      </div>
    </>
  );
}
