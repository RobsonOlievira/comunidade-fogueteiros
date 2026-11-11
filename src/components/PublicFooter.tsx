import React from 'react';
import { Link } from 'react-router-dom';
import { CONTACT_EMAIL, SITE_NAME } from '@/src/config/site';

/**
 * Rodape das paginas publicas (materiais, login, cadastro e paginas legais).
 * Links exigidos pelo AdSense: Politica de Privacidade e Termos de Uso.
 */
export default function PublicFooter({ className }: { className?: string }) {
  return (
    <footer className={`border-t border-glass-border bg-black/20 ${className ?? ''}`}>
      <div className="max-w-6xl mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-3">
        <p className="text-xs text-gray-500">
          © {new Date().getFullYear()} {SITE_NAME}. Todos os direitos reservados.
        </p>
        <nav className="flex items-center gap-4 flex-wrap justify-center">
          <Link to="/materiais" className="text-xs text-gray-400 hover:text-white transition-colors">
            Materiais gratuitos
          </Link>
          <Link to="/privacidade" className="text-xs text-gray-400 hover:text-white transition-colors">
            Política de Privacidade
          </Link>
          <Link to="/termos" className="text-xs text-gray-400 hover:text-white transition-colors">
            Termos de Uso
          </Link>
          <a href={`mailto:${CONTACT_EMAIL}`} className="text-xs text-gray-400 hover:text-white transition-colors">
            Contato
          </a>
        </nav>
      </div>
    </footer>
  );
}
