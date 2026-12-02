import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, todayISO, timeOf } from '../api.js';

const EMPTY = {
  service_id: '',
  specialist_id: '',
  date: todayISO(),
  time: '09:00',
  client_name: '',
  client_phone: '',
  notes: '',
};

export default function Reservar() {
  const [form, setForm] = useState(EMPTY);
  const [services, setServices] = useState([]);
  const [specialists, setSpecialists] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [created, setCreated] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const [svc, esp] = await Promise.all([
          api('/services'),
          api('/services/specialists'),
        ]);
        setServices(svc);
        setSpecialists(esp);
        setForm((prev) => ({ ...prev, service_id: svc[0]?.id ?? '' }));
      } catch (err) {
        setError(err.message);
      }
    })();
  }, []);

  const selectedService = services.find((s) => String(s.id) === String(form.service_id));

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
          client_name: form.client_name,
          client_phone: form.client_phone,
          starts_at: `${form.date}T${form.time}`,
          notes: form.notes || null,
        }),
      });
      setCreated(appointment);
      setForm((prev) => ({
        ...EMPTY,
        date: prev.date,
        service_id: prev.service_id,
      }));
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (created) {
    return (
      <div className="mx-auto max-w-lg">
        <div className="card p-8 text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-2xl">
            ✓
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900">Cita registrada</h1>
          <p className="mt-1 text-sm text-slate-500">
            {created.client_name} · {created.service_name}
          </p>
          <p className="mt-4 text-3xl font-bold text-brand-700">{timeOf(created.starts_at)}</p>
          <p className="text-sm text-slate-500">{created.starts_at.slice(0, 10)}</p>

          <div className="mt-6 flex justify-center gap-2">
            <Link to="/" className="btn-primary">
              Ver agenda
            </Link>
            <button type="button" className="btn-ghost" onClick={() => setCreated(null)}>
              Reservar otra
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Nueva reserva</h1>
      <p className="mt-1 text-sm text-slate-500">Elige servicio, día y hora. Toma menos de un minuto.</p>

      <form onSubmit={onSubmit} className="card mt-5 space-y-4 p-6">
        <div>
          <label className="label" htmlFor="servicio">
            Servicio
          </label>
          <select
            id="servicio"
            className="input"
            value={form.service_id}
            onChange={update('service_id')}
            required
          >
            {services.length === 0 && <option value="">Sin servicios disponibles</option>}
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} · {s.duration_min} min
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="label" htmlFor="especialista">
            Especialista <span className="font-normal text-slate-400">(opcional)</span>
          </label>
          <select
            id="especialista"
            className="input"
            value={form.specialist_id}
            onChange={update('specialist_id')}
          >
            <option value="">Sin preferencia</option>
            {specialists.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.area ? ` · ${s.area}` : ''}
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="fecha">
              Fecha
            </label>
            <input
              id="fecha"
              type="date"
              className="input"
              min={todayISO()}
              value={form.date}
              onChange={update('date')}
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="hora">
              Hora
            </label>
            <input
              id="hora"
              type="time"
              className="input"
              step="900"
              value={form.time}
              onChange={update('time')}
              required
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="nombre">
              Nombre del cliente
            </label>
            <input
              id="nombre"
              className="input"
              placeholder="Ej. María López"
              value={form.client_name}
              onChange={update('client_name')}
              minLength={3}
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="telefono">
              Teléfono
            </label>
            <input
              id="telefono"
              className="input"
              placeholder="Ej. 7711234567"
              value={form.client_phone}
              onChange={update('client_phone')}
              minLength={7}
              required
            />
          </div>
        </div>

        <div>
          <label className="label" htmlFor="notas">
            Notas <span className="font-normal text-slate-400">(opcional)</span>
          </label>
          <textarea
            id="notas"
            className="input resize-none"
            rows={2}
            maxLength={255}
            value={form.notes}
            onChange={update('notes')}
          />
        </div>

        {selectedService && (
          <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
            Duración estimada: <strong>{selectedService.duration_min} min</strong>
          </p>
        )}

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <button type="submit" className="btn-primary w-full" disabled={saving}>
          {saving ? 'Guardando…' : 'Confirmar reserva'}
        </button>
      </form>
    </div>
  );
}
