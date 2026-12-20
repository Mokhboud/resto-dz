import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

/** Opens the share menu of the phone, or copies the link where there is none */
export default function ShareButton({ title, url, className }: { title: string; url: string; className: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 3000);
    return () => clearTimeout(timer);
  }, [copied]);

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (err) {
        // The visitor closed the share menu
        if ((err as Error).name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // No access to the clipboard: show the link so it can be copied by hand
      window.prompt(t('details.share'), url);
    }
  };

  return (
    <button type="button" onClick={share} className={className}>
      <span aria-live="polite">{copied ? `✅ ${t('details.linkCopied')}` : `🔗 ${t('details.share')}`}</span>
    </button>
  );
}
