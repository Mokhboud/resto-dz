import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<unknown>;
}

// The browser sends this once, maybe before the page is drawn, so listen right away
let installEvent: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const setInstallEvent = (event: InstallPromptEvent | null) => {
  installEvent = event;
  listeners.forEach((listener) => listener());
};
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  setInstallEvent(event as InstallPromptEvent);
});
window.addEventListener('appinstalled', () => setInstallEvent(null));

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Shown only where the browser can install the site and it is not installed yet */
export default function InstallButton() {
  const { t } = useTranslation();
  const event = useSyncExternalStore(subscribe, () => installEvent);
  if (!event) return null;

  return (
    <button
      type="button"
      onClick={() => {
        // The browser allows each event to be used only once
        setInstallEvent(null);
        event.prompt().catch(() => {});
      }}
      className="block mx-auto mb-4 px-4 py-2 bg-orange-600 text-white rounded-md hover:bg-orange-700"
    >
      📲 {t('footer.install')}
    </button>
  );
}
