import { Link, NavLink, Route, Routes } from 'react-router-dom';
import Agenda from './pages/Agenda.jsx';
import Reservar from './pages/Reservar.jsx';
import Servicios from './pages/Servicios.jsx';

const links = [
  { to: '/', label: 'Agenda', end: true },
  { to: '/reservar', label: 'Reservar' },
  { to: '/servicios', label: 'Servicios' },
];

function Mark() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <rect x="1.25" y="3.25" width="15.5" height="13.5" rx="2" stroke="currentColor" strokeWidth="1.3" />
      <path d="M1.25 7.5h15.5" stroke="currentColor" strokeWidth="1.3" />
      <path d="M5.5 1.5v3M12.5 1.5v3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M5 11h3M5 13.5h6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

export default function App() {
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-line bg-canvas/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:gap-6 sm:px-8">
          <Link to="/" className="flex shrink-0 items-center gap-2.5 text-ink">
            <Mark />
            <span className="font-serif text-[19px] tracking-[-0.02em]">Turnos</span>
            <span className="hidden border-l border-line pl-2.5 font-mono text-[9px] uppercase tracking-[0.2em] text-muted sm:inline">
              Gestor de citas
            </span>
          </Link>

          <nav className="flex items-center gap-4 sm:gap-8">
            {links.map((link) => (
              <NavLink key={link.to} to={link.to} end={link.end}>
                {({ isActive }) => (
                  <span
                    className={`relative inline-block font-mono text-[10px] uppercase tracking-[0.16em] transition-colors ${
                      isActive ? 'text-ink' : 'text-muted hover:text-ink-soft'
                    }`}
                  >
                    {link.label}
                    {isActive && (
                      <span className="absolute -bottom-1.5 left-0 h-px w-full bg-ink" aria-hidden="true" />
                    )}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-14">
        <Routes>
          <Route path="/" element={<Agenda />} />
          <Route path="/reservar" element={<Reservar />} />
          <Route path="/servicios" element={<Servicios />} />
          <Route
            path="*"
            element={
              <div className="reveal border border-line bg-surface px-8 py-16 text-center">
                <p className="eyebrow">404</p>
                <h1 className="mt-3 text-3xl">Página no encontrada</h1>
                <p className="mt-2 text-sm text-muted">
                  La ruta existe en el navegador pero no en la aplicación.
                </p>
                <Link to="/" className="btn-line mt-6">
                  Volver a la agenda
                </Link>
              </div>
            }
          />
        </Routes>
      </main>

      <footer className="mx-auto max-w-6xl px-5 pb-12 pt-4 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
          <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted">
            Turnos · aplicación instalable
          </p>
          <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-[#b3b2ad]">
            Consultorio · laboratorio · servicio local
          </p>
        </div>
      </footer>
    </div>
  );
}
