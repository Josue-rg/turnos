import { Link, Navigate, NavLink, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import { useOnline } from './lib/online.js';
import OfflineBanner from './components/OfflineBanner.jsx';
import InstallButton from './components/InstallButton.jsx';
import Login from './pages/Login.jsx';
import Agenda from './pages/Agenda.jsx';
import MisCitas from './pages/MisCitas.jsx';
import Reservar from './pages/Reservar.jsx';
import Servicios from './pages/Servicios.jsx';
import Catalogos from './pages/Catalogos.jsx';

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

const ROLE_LABEL = {
  SUPERADMIN: 'SuperAdmin',
  RECEPCIONISTA: 'Recepción',
  ESPECIALISTA: 'Especialista',
  CLIENTE: 'Cliente',
};

function Shell({ children }) {
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-line bg-canvas/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:gap-6 sm:px-8">
          <div className="flex shrink-0 items-center gap-2.5 text-ink">
            <Mark />
            <span className="font-serif text-[19px] tracking-[-0.02em]">Turnos</span>
            <span className="hidden border-l border-line pl-2.5 font-mono text-[9px] uppercase tracking-[0.2em] text-muted sm:inline">
              Gestor de citas
            </span>
          </div>
          {children}
        </div>
      </header>
      <OfflineBanner online={useOnline()} />
    </div>
  );
}

export default function App() {
  const { user, loading, logout, canManageAgenda, isAdmin } = useAuth();

  if (loading) {
    return (
      <Shell>
        <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted">
          Cargando
        </span>
      </Shell>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen">
        <header className="border-b border-line">
          <div className="mx-auto flex max-w-6xl items-center gap-2.5 px-5 py-4 text-ink sm:px-8">
            <Mark />
            <span className="font-serif text-[19px] tracking-[-0.02em]">Turnos</span>
            <span className="hidden border-l border-line pl-2.5 font-mono text-[9px] uppercase tracking-[0.2em] text-muted sm:inline">
              Gestor de citas
            </span>
          </div>
        </header>
        <OfflineBanner online={useOnline()} />
        <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
          <Login />
        </main>
      </div>
    );
  }

  const links = canManageAgenda
    ? [
        { to: '/', label: 'Agenda', end: true },
        { to: '/reservar', label: 'Reservar' },
        { to: '/servicios', label: 'Servicios' },
        ...(isAdmin ? [{ to: '/catalogos', label: 'Catálogos' }] : []),
      ]
    : [
        { to: '/mis-citas', label: 'Mis citas' },
        { to: '/reservar', label: 'Reservar' },
        { to: '/servicios', label: 'Servicios' },
      ];

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-line bg-canvas/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-3 px-5 py-4 sm:px-8">
          <Link to={canManageAgenda ? '/' : '/mis-citas'} className="flex shrink-0 items-center gap-2.5 text-ink">
            <Mark />
            <span className="font-serif text-[19px] tracking-[-0.02em]">Turnos</span>
            <span className="hidden border-l border-line pl-2.5 font-mono text-[9px] uppercase tracking-[0.2em] text-muted lg:inline">
              Gestor de citas
            </span>
          </Link>

          <nav className="order-3 flex w-full items-center gap-4 border-t border-line pt-3 sm:gap-6 lg:order-none lg:w-auto lg:border-0 lg:pt-0">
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

          <div className="flex items-center gap-3 sm:gap-4">
            <div className="text-right leading-tight">
              <p className="max-w-[110px] truncate text-[12px] text-ink">{user.name}</p>
              <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
                {ROLE_LABEL[user.role] ?? user.role}
              </p>
            </div>
            <InstallButton />
            <button type="button" onClick={logout} className="btn-quiet border-l border-line pl-3.5">
              Salir
            </button>
          </div>
        </div>
      </header>

      <OfflineBanner online={useOnline()} />

      <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-14">
        <Routes>
          <Route path="/" element={canManageAgenda ? <Agenda /> : <Navigate to="/mis-citas" replace />} />
          <Route path="/mis-citas" element={<MisCitas />} />
          <Route path="/reservar" element={<Reservar />} />
          <Route path="/servicios" element={<Servicios />} />
          <Route path="/catalogos" element={isAdmin ? <Catalogos /> : <Navigate to="/" replace />} />
          <Route
            path="*"
            element={
              <div className="reveal border border-line bg-surface px-8 py-16 text-center">
                <p className="eyebrow">404</p>
                <h1 className="mt-3 text-3xl">Página no encontrada</h1>
                <p className="mt-2 text-sm text-muted">
                  La ruta existe en el navegador pero no en la aplicación.
                </p>
                <Link to={canManageAgenda ? '/' : '/mis-citas'} className="btn-line mt-6">
                  Volver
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
