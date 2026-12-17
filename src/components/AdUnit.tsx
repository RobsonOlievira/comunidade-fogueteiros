import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ADSENSE_PUBLISHER_ID, AD_SLOTS, adsenseEnabled, adsAllowedOnPath, type AdSlotKey } from '@/src/config/adsense';
import { loadAdsenseScript } from '@/src/services/adsenseLoader';

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

interface AdUnitProps {
  slot: AdSlotKey;
  className?: string;
}

/**
 * O gate de rota fica em config/adsense.ts (adsAllowedOnPath) para que
 * AppRoutes tambem possa limpar o AdSense ao sair de uma pagina de conteudo.
 */

export default function AdUnit({ slot, className }: AdUnitProps) {
  const insRef = useRef<HTMLModElement>(null);
  const location = useLocation();
  const conf = AD_SLOTS[slot];
  const ready = adsenseEnabled() && !!conf && !conf.slotId.includes('0000000000');
  const allowed = ready && adsAllowedOnPath(location.pathname);
  const [scriptReady, setScriptReady] = useState(false);

  useEffect(() => {
    if (!allowed) return;
    let cancelled = false;
    loadAdsenseScript()
      .then(() => { if (!cancelled) setScriptReady(true); })
      .catch((err) => console.warn('[AdSense] falha ao carregar script:', err));
    return () => { cancelled = true; };
  }, [allowed]);

  useEffect(() => {
    if (!allowed || !scriptReady) return;
    const el = insRef.current;
    if (!el || el.dataset.adsensePushed === 'true') return;
    el.dataset.adsensePushed = 'true';
    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
    } catch (err) {
      console.warn('[AdSense] falha ao registrar slot', slot, err);
      delete el.dataset.adsensePushed;
    }
  }, [allowed, scriptReady, slot]);

  if (!allowed) return null;

  return (
    <ins
      ref={insRef}
      className={`adsbygoogle ${className ?? ''}`}
      style={{ display: 'block' }}
      data-ad-client={ADSENSE_PUBLISHER_ID}
      data-ad-slot={conf.slotId}
      data-ad-format={conf.format}
      data-ad-layout-key={conf.layoutKey}
      data-full-width-responsive={conf.format === 'auto' ? 'true' : undefined}
    />
  );
}
