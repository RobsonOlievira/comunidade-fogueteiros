export type AdSlotKey = 'sidebarBottom' | 'forumInfeed' | 'chatInfeed' | 'homeInfeed';

export interface AdSlotConfig {
  slotId: string;
  format: 'auto' | 'fluid';
  layoutKey?: string;
}

export const ADSENSE_PUBLISHER_ID = 'ca-pub-1360900082330864';

export const AD_SLOTS: Record<AdSlotKey, AdSlotConfig> = {
  sidebarBottom: {
    slotId: '0000000000',
    format: 'auto',
  },
  forumInfeed: {
    slotId: '0000000000',
    format: 'fluid',
    layoutKey: '-00-00-00-00',
  },
  chatInfeed: {
    slotId: '0000000000',
    format: 'fluid',
    layoutKey: '-00-00-00-00',
  },
  homeInfeed: {
    slotId: '6173032736',
    format: 'auto',
  },
};

export function adsenseEnabled(): boolean {
  return !ADSENSE_PUBLISHER_ID.includes('0000000000');
}

/**
 * Rotas que podem exibir anuncio: apenas paginas publicas com conteudo
 * editorial. Login, cadastro, splash, onboarding, admin, perfil, chat/feed
 * do app e telas de formulario/paywall ficam de fora.
 */
export const AD_CONTENT_ROUTES = ['/materiais', '/materiais-gratis', '/downloads-preview'];

export function adsAllowedOnPath(pathname: string): boolean {
  return AD_CONTENT_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
}