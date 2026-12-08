import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, todayISO, timeOf, compactDate, price } from '../api.js';
import { useAuth } from '../auth.jsx';

const EMPTY = {
  service_id: '',
  branch_id: '',
  specialist_id: '',
  date: todayISO(),
  time: '',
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
  const { user, canManageAgenda } = useAuth();
  const [form, setForm] = useState(EMPTY);
  const [services, setServices] = useState([]);
  const [specialists, setSpecialists] = useState([]);
  const [branches, setBranches] = useState([]);
  const [slots, setSlots] = useState([]);
  const [slotSpecialist, setSlotSpecialist] = useState(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [created, setCreated] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const [svc, esp, br] = await Promise.all([
          api('/services'),
          api('/specialists'),
          api('/branches'),
        ]);
        setServices(svc);
        setSpecialists(esp);
        setBranches(br);
        setForm((prev) => ({ ...prev, service_id: svc[0]?.id ?? '' }));
      } catch (err) {
        setError(err.message);
      }
    })();
  }, []);

  // Cada cambio de servicio / sucursal / especialista / fecha recalcula horarios.
  useEffect(() => {
    let alive = true;
    if (!form.service_id || !form.date) {
      setSlots([]);
      return () => {
        alive = false;
      };
    }

    setLoadingSlots(true);
    const params = new URLSearchParams({
      date: form.date,
      service_id: String(form.service_id),
    });
    if (form.specialist_id) params.set('specialist_id', String(form.specialist_id));
    if (form.branch_id) params.set('branch_id', String(form.branch_id));

    api(`/availability?${params.toString()}`)
      .then((data) => {
        if (!alive) return;
        setSlots(Array.isArray(data.slots) ? data.slots : []);
        setError(null);
      })
      .catch((err) => {
        if (!alive) return;
        setSlots([]);
        setError(err.message);
      })
      .finally(() => {
        if (alive) setLoadingSlots(false);
      });

    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.service_id, form.specialist_id, form.branch_id, form.date]);

  // Al cambiar de día o filtros, se limpia el horario elegido.
  useEffect(() => {
    setForm((prev) => ({ ...prev, time: '' }));
    setSlotSpecialist(null);
  }, [form.service_id, form.specialist_id, form.branch_id, form.date]);

  const selectedService = services.find((s) => String(s.id) === String(form.service_id));
  const selectedSpecialist = specialists.find((s) => String(s.id) === String(form.specialist_id));
  const selectedBranch = branches.find((b) => String(b.id) === String(form.branch_id));
  const showClientFields = canManageAgenda || !user.phone;

  const visibleSpecialists = form.branch_id
    ? specialists.filter((s) => String(s.branch_id ?? '') === String(form.branch_id))
    : specialists;

  function update(field) {
    return (e) =>
      setForm((prev) => ({
        ...prev,
        [field]: e.target.value,
        ...(field === 'branch_id' ? { specialist_id: '' } : {}),
      }));
  }

  function chooseSlot(slot) {
    setForm((prev) => ({ ...prev, time: slot.time }));
    setSlotSpecialist(slot.specialist_id ?? null);
  }

  async function onSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setCreated(null);
    try {
      if (!form.time) throw new Error('Selecciona un horario disponible');

      const appointment = await api('/appointments', {
        method: 'POST',
        body: JSON.stringify({
          service_id: Number(form.service_id),
          branch_id: form.branch_id ? Number(form.branch_id) : null,
          specialist_id: slotSpecialist ?? (form.specialist_id ? Number(form.specialist_id) : null),
          client_name: canManageAgenda ? form.client_name : user.name,
          client_phone: form.client_phone || user.phone || '',
          starts_at: `${form.date}T${form.time}`,
          notes: form.notes || null,
        }),
      });
      setCreated(appointment);
      setForm((prev) => ({
        ...EMPTY,
        date: prev.date,
        service_id: prev.service_id,
        branch_id: prev.branch_id,
      }));
      setSlotSpecialist(null);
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
            {created.branch_name && (
              <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
                {created.branch_name}
              </p>
            )}
          </div>

          <p className="mt-5 font-mono text-[9px] uppercase leading-relaxed tracking-[0.12em] text-muted">
            Queda como pendiente hasta que recepción la confirme
          </p>

          <div className="mt-7 flex flex-col gap-2.5">
            <Link to={canManageAgenda ? '/' : '/mis-citas'} className="btn-solid w-full">
              {canManageAgenda ? 'Ver agenda' : 'Ver mis citas'}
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
          Elige servicio y día: solo aparecen los horarios que de verdad están libres.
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

            {branches.length > 0 && (
              <div>
                <label className="lbl" htmlFor="sucursal">
                  Sucursal
                </label>
                <select id="sucursal" className="field" value={form.branch_id} onChange={update('branch_id')}>
                  <option value="">Todas</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
            )}

            <div className={branches.length > 0 ? '' : 'sm:col-span-2'}>
              <label className="lbl" htmlFor="especialista">
                Especialista
              </label>
              <select id="especialista" className="field" value={form.specialist_id} onChange={update('specialist_id')}>
                <option value="">Sin preferencia</option>
                {visibleSpecialists.map((s) => (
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

            <div className="sm:col-span-2">
              <p className="lbl">Horarios disponibles</p>
              {loadingSlots ? (
                <p className="py-6 text-center font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
                  Buscando horarios
                </p>
              ) : slots.length === 0 ? (
                <p className="border border-dashed border-line px-4 py-6 text-center text-[12px] text-muted">
                  No hay horarios libres ese día. Prueba otra fecha o sucursal.
                </p>
              ) : (
                <div className="mt-1 grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {slots.map((slot) => (
                    <button
                      key={`${slot.time}-${slot.specialist_id}`}
                      type="button"
                      onClick={() => chooseSlot(slot)}
                      className={`border px-2 py-2 font-mono text-[11px] transition-colors ${
                        form.time === slot.time
                          ? 'border-ink bg-ink text-canvas'
                          : 'border-line text-ink-soft hover:border-ink hover:text-ink'
                      }`}
                    >
                      {slot.time}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {!canManageAgenda && (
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
                    {canManageAgenda ? 'Cliente' : 'Teléfono de contacto'}
                  </label>
                  {canManageAgenda ? (
                    <input
                      id="nombre"
                      className="field"
                      placeholder="María López"
                      value={form.client_name}
                      onChange={update('client_name')}
                      minLength={3}
                      maxLength={120}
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
                      maxLength={20}
                      inputMode="tel"
                      pattern="[0-9+()\s\-]{7,20}"
                      required
                    />
                  )}
                </div>
                {canManageAgenda && (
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
                      maxLength={20}
                      inputMode="tel"
                      pattern="[0-9+()\s\-]{7,20}"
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

          <button type="submit" className="btn-solid mt-6 w-full" disabled={saving || !form.time}>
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
            <SummaryRow label="Hora" value={form.time || 'Elige un horario'} />
            <SummaryRow label="Sucursal" value={selectedBranch?.name ?? 'Cualquiera'} />
            <SummaryRow
              label="Especialista"
              value={
                slotSpecialist
                  ? specialists.find((s) => s.id === slotSpecialist)?.name ?? selectedSpecialist?.name ?? 'Asignado'
                  : selectedSpecialist?.name ?? 'Se asigna al confirmar'
              }
            />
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
