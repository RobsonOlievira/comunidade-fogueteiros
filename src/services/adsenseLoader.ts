import { ADSENSE_PUBLISHER_ID } from '@/src/config/adsense';

let scriptPromise: Promise<void> | null = null;
let scriptLoaded = false;
const SCRIPT_ID = 'cf-adsense-script';

/** True quando o script do AdSense ja foi carregado nesta pagina. */
export function isAdsenseLoaded(): boolean {
  return scriptLoaded;
}

/**
 * True se o script do AdSense foi pedido (carregando ou carregado).
 * Usado para recarregar a pagina ao sair de uma tela com anuncio, mesmo
 * quando o script ainda esta no meio do carregamento.
 */
export function isAdsenseActive(): boolean {
  if (scriptLoaded) return true;
  if (typeof document === 'undefined') return false;
  return !!document.getElementById(SCRIPT_ID);
}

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
  if (scriptLoaded) return Promise.resolve();

  scriptPromise = new Promise<void>((resolve, reject) => {
    // O AdSense recusa atributos data-* proprios na tag do script
    // ("AdSense head tag doesn't support data-adsense-loader attribute"),
    // entao o estado fica em variavel de modulo e o id padrao e usado
    // apenas para achar a tag existente.
    const existing = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', () => { scriptLoaded = true; resolve(); }, { once: true });
      existing.addEventListener('error', () => reject(new Error('AdSense script failed')), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.id = SCRIPT_ID;
    script.async = true;
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_PUBLISHER_ID}`;
    script.crossOrigin = 'anonymous';
    script.addEventListener('load', () => {
      scriptLoaded = true;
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
