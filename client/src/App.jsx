import { NavLink, Route, Routes } from 'react-router-dom';
import Agenda from './pages/Agenda.jsx';
import Reservar from './pages/Reservar.jsx';
import Servicios from './pages/Servicios.jsx';

const links = [
  { to: '/', label: 'Agenda', end: true },
  { to: '/reservar', label: 'Reservar' },
  { to: '/servicios', label: 'Servicios' },
];

export default function App() {
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-600 text-sm font-bold text-white">
              T
            </span>
            <div className="leading-tight">
              <p className="text-sm font-bold text-slate-900">Turnos</p>
              <p className="text-[11px] text-slate-500">Gestor de citas</p>
            </div>
          </div>

          <nav className="flex gap-1 rounded-xl bg-slate-100 p-1">
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    isActive
                      ? 'bg-white text-brand-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6">
        <Routes>
          <Route path="/" element={<Agenda />} />
          <Route path="/reservar" element={<Reservar />} />
          <Route path="/servicios" element={<Servicios />} />
          <Route
            path="*"
            element={
              <div className="card p-8 text-center">
                <p className="text-lg font-semibold">Página no encontrada</p>
                <p className="mt-1 text-sm text-slate-500">
                  La ruta existe en el navegador pero no en la app.
                </p>
              </div>
            }
          />
        </Routes>
      </main>

      <footer className="mx-auto max-w-5xl px-4 pb-10 pt-4 text-center text-xs text-slate-400">
        Turnos · PWA · instalable desde el navegador
      </footer>
    </div>
  );
}
