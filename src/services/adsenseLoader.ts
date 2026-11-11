import { ADSENSE_PUBLISHER_ID } from '@/src/config/adsense';

let scriptPromise: Promise<void> | null = null;

/**
 * Carrega o script do AdSense sob demanda.
 *
 * O script NAO deve ser carregado no index.html: se ele estiver presente em
 * todas as rotas, os anuncios automaticos podem ser injetados em telas sem
 * conteudo editorial (login, splash, onboarding, admin), o que viola a
 * politica "Anuncios veiculados pelo Google em telas sem conteudo do editor".
 */
export function loadAdsenseScript(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve();
  }
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-adsense-loader]');
    if (existing) {
      if (existing.dataset.loaded === 'true') {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('AdSense script failed')), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.async = true;
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_PUBLISHER_ID}`;
    script.crossOrigin = 'anonymous';
    script.dataset.adsenseLoader = 'true';
    script.addEventListener('load', () => {
      script.dataset.loaded = 'true';
      resolve();
    }, { once: true });
    script.addEventListener('error', () => {
      scriptPromise = null;
      reject(new Error('AdSense script failed'));
    }, { once: true });
    document.head.appendChild(script);
  });

  return scriptPromise;
}
