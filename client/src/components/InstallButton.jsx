import { useEffect, useState } from 'react';

/**
 * Botón de instalación de la PWA. Solo aparece si el navegador ofrece
 * el evento y la app no está ya instalada.
 */
export default function InstallButton() {
  const [promptEvent, setPromptEvent] = useState(null);

  useEffect(() => {
    const handler = (event) => {
      event.preventDefault();
      setPromptEvent(event);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  if (!promptEvent) return null;

  async function install() {
    promptEvent.prompt();
    await promptEvent.userChoice.catch(() => undefined);
    setPromptEvent(null);
  }

  return (
    <button type="button" onClick={install} className="btn-quiet text-ink hover:opacity-60">
      Instalar
    </button>
  );
}
