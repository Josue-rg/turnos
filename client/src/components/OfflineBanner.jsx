/**
 * Indicador de modo offline. Requisito de la PWA: la interfaz debe avisar
 * cuando no hay conexión, en vez de fallar en silencio.
 */
export default function OfflineBanner({ online }) {
  if (online) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-[#EBDCA8] bg-pale-yellow"
    >
      <div className="mx-auto flex max-w-6xl items-center gap-2.5 px-5 py-2 sm:px-8">
        <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full rounded-full bg-tone-yellow opacity-60" />
        </span>
        <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-tone-yellow">
          Sin conexión · mostrando la última información guardada
        </p>
      </div>
    </div>
  );
}
