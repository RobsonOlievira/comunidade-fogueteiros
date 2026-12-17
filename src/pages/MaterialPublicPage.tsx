import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useParams } from 'react-router-dom';
import { DatabaseService, slugifyMaterialTitle } from '@/src/services/database';
import { useAuth } from '@/src/context/AuthContext';
import { Analytics } from '@/src/services/analytics';
import {
  Download, ExternalLink, Play, FileDown, Rocket, ArrowLeft, ArrowRight,
  Copy, Check, Terminal, Link2, Loader2, AlertCircle, User as UserIcon,
  Mail, CheckCircle2, X, LogIn, UserPlus, FileText,
} from 'lucide-react';
import type { Download as DownloadType, DownloadPrompt } from '@/types';
import PublicFooter from '@/src/components/PublicFooter';

function getYouTubeId(url: string): string | null {
  if (!url) return null;
  const patterns = [
    /(?:youtube\.com\/watch\?v=)([a-zA-Z0-9_-]+)/,
    /(?:youtu\.be\/)([a-zA-Z0-9_-]+)/,
    /(?:youtube\.com\/embed\/)([a-zA-Z0-9_-]+)/,
    /(?:youtube\.com\/shorts\/)([a-zA-Z0-9_-]+)/,
  ];
  for (const p of patterns) {
    const m = url.match(p);
    if (m) return m[1];
  }
  return null;
}

const charLength = (s: string): number => [...s].length;

const copyToClipboard = async (text: string): Promise<boolean> => {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fallback abaixo */ }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
};

const downloadPromptFile = (material: DownloadType, prompt: DownloadPrompt) => {
  const fileName = `${material.slug}-${slugifyMaterialTitle(prompt.titulo) || 'prompt'}.txt`;
  const blob = new Blob([prompt.conteudo], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const saveAuthRedirect = (path: string) => {
  // sessionStorage é por aba e sobrevive ao redirect OAuth da mesma aba.
  // O magic link já carrega o hash do destino no próprio emailRedirectTo.
  // Não usar localStorage (vazaria o destino para outras abas/logins).
  try { sessionStorage.setItem('cf_auth_redirect', path); } catch { /* storage indisponível */ }
  try { localStorage.removeItem('cf_auth_redirect'); } catch { /* storage indisponível */ }
};

/**
 * Acessibilidade de modal: torna o app de fundo inerte, prende o foco no
 * diálogo (Tab/Shift+Tab), fecha com Esc e devolve o foco ao gatilho.
 * O modal deve ser renderizado em portal no document.body (fora do #root).
 */
function useModalBehavior(
  dialogRef: React.RefObject<HTMLDivElement>,
  initialFocusRef: React.RefObject<HTMLElement>,
  onClose: () => void,
) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const root = document.getElementById('root');
    const previousActive = document.activeElement as HTMLElement | null;
    if (root) {
      root.setAttribute('inert', '');
      root.setAttribute('aria-hidden', 'true');
    }
    const focusTimer = window.setTimeout(() => initialFocusRef.current?.focus(), 0);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusables = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter(el => el.offsetParent !== null || el === document.activeElement);

      if (focusables.length === 0) {
        e.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!dialog.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown);
      if (root) {
        root.removeAttribute('inert');
        root.removeAttribute('aria-hidden');
      }
      if (previousActive && previousActive !== document.body && document.contains(previousActive)) {
        try { previousActive.focus({ preventScroll: true }); } catch { /* noop */ }
      }
    };
  }, [dialogRef, initialFocusRef]);
}

/* ============================================================
   Lista de recursos do material (painel lateral e modal)
   ============================================================ */
interface MaterialsListProps {
  material: DownloadType;
  onOpenPrompt: (prompt: DownloadPrompt) => void;
  compact?: boolean;
}

function MaterialsList({ material, onOpenPrompt, compact = false }: MaterialsListProps) {
  const prompts = material.prompts || [];
  const extraLinks = material.links || [];
  const hasDeliverable = !!material.deliverable_url;
  const deliverableUrl = material.deliverable_url;
  const deliverableLabel = material.deliverable_type === 'file' ? 'Baixar arquivo do material' : 'Abrir material';
  const totalLinks = extraLinks.length + (hasDeliverable ? 1 : 0);

  const handleDeliverableClick = () => {
    DatabaseService.registrarCliqueDownload(material.id, material.titulo, 'pagina');
    Analytics.downloadComplete(material.id, material.titulo, material.deliverable_type);
  };

  if (prompts.length === 0 && totalLinks === 0) {
    return (
      <p className="text-sm text-gray-500 py-4">
        Este material ainda não tem prompts ou links cadastrados.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {prompts.length > 0 && (
        <section aria-label="Prompts">
          <div className="flex items-center justify-between px-1 pb-2 border-b border-glass-border">
            <span className="text-[11px] uppercase tracking-[0.16em] text-gray-500 font-semibold">Prompt</span>
            <span className="text-[11px] text-gray-500">{prompts.length}</span>
          </div>
          <ul className="mt-2 space-y-1.5">
            {prompts.map(prompt => (
              <li key={prompt.id}>
                <button
                  type="button"
                  onClick={() => onOpenPrompt(prompt)}
                  className="w-full flex items-center gap-3 rounded-lg border border-glass-border bg-white/[0.02] px-3 py-2.5 text-left hover:border-accent-lilac/40 hover:bg-white/[0.05] transition-colors group"
                >
                  <span className="w-7 h-7 rounded-md bg-accent-lilac/15 text-accent-lilac flex items-center justify-center shrink-0" aria-hidden="true">
                    <Terminal className="w-3.5 h-3.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-white truncate">{prompt.titulo || 'Prompt'}</span>
                    <span className="block text-[11px] text-gray-500 truncate">
                      {charLength(prompt.conteudo)} caracteres · texto puro
                    </span>
                  </span>
                  <ArrowRight className="w-4 h-4 text-gray-500 group-hover:text-accent-lilac transition-colors shrink-0" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {totalLinks > 0 && (
        <section aria-label="Ferramentas e links">
          <div className="flex items-center justify-between px-1 pb-2 border-b border-glass-border">
            <span className="text-[11px] uppercase tracking-[0.16em] text-gray-500 font-semibold">Ferramenta / link</span>
            <span className="text-[11px] text-gray-500">{totalLinks}</span>
          </div>
          <ul className="mt-2 space-y-1.5">
            {hasDeliverable && (
              <li>
                <a
                  href={deliverableUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleDeliverableClick}
                  className="w-full flex items-center gap-3 rounded-lg border border-glass-border bg-white/[0.02] px-3 py-2.5 text-left hover:border-accent-cyan/40 hover:bg-white/[0.05] transition-colors group"
                >
                  <span className="w-7 h-7 rounded-md bg-accent-cyan/15 text-accent-cyan flex items-center justify-center shrink-0" aria-hidden="true">
                    {material.deliverable_type === 'file' ? <FileDown className="w-3.5 h-3.5" /> : <ExternalLink className="w-3.5 h-3.5" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-white truncate">{deliverableLabel}</span>
                    <span className="block text-[11px] text-gray-500 truncate">{deliverableUrl}</span>
                  </span>
                  <ArrowRight className="w-4 h-4 text-gray-500 group-hover:text-accent-cyan transition-colors shrink-0" aria-hidden="true" />
                </a>
              </li>
            )}
            {extraLinks.map(link => (
              <li key={link.id}>
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full flex items-center gap-3 rounded-lg border border-glass-border bg-white/[0.02] px-3 py-2.5 text-left hover:border-accent-cyan/40 hover:bg-white/[0.05] transition-colors group"
                >
                  <span className="w-7 h-7 rounded-md bg-accent-cyan/15 text-accent-cyan flex items-center justify-center shrink-0" aria-hidden="true">
                    <Link2 className="w-3.5 h-3.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-white truncate">{link.titulo || link.url}</span>
                    <span className="block text-[11px] text-gray-500 truncate">{link.url}</span>
                  </span>
                  <ArrowRight className="w-4 h-4 text-gray-500 group-hover:text-accent-cyan transition-colors shrink-0" aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      {compact && (
        <p className="text-[11px] text-gray-500 pt-1">
          Acesso liberado: qualquer visitante pode copiar prompts e abrir os links.
        </p>
      )}
    </div>
  );
}

/* ============================================================
   Visualizador de prompt (copiar / baixar .txt)
   ============================================================ */
interface PromptViewerProps {
  material: DownloadType;
  prompt: DownloadPrompt;
  onClose: () => void;
}

function PromptViewerDialog({ material, prompt, onClose }: PromptViewerProps) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const timerRef = useRef<number | null>(null);

  useModalBehavior(dialogRef, closeBtnRef, onClose);

  // Reseta apenas quando muda o prompt (não a cada re-render do contexto de auth).
  useEffect(() => {
    setCopied(false);
    setCopyError(false);
  }, [prompt.id]);

  useEffect(() => () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
  }, []);

  const handleCopy = async () => {
    setCopyError(false);
    const ok = await copyToClipboard(prompt.conteudo);
    if (ok) {
      setCopied(true);
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 2200);
    } else {
      setCopied(false);
      setCopyError(true);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[320] flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="prompt-viewer-title"
        className="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-2xl border border-accent-lilac/30 bg-[#0c0a1a] shadow-2xl overflow-hidden outline-none"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 p-5 pb-3 border-b border-glass-border">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-[0.18em] text-gray-500 font-semibold">Prompt</p>
            <h2 id="prompt-viewer-title" className="font-display text-xl sm:text-2xl font-bold text-white mt-1 break-words">
              {prompt.titulo || 'Prompt'}
            </h2>
            <p className="text-[11px] text-gray-500 mt-1">
              {material.titulo} · {charLength(prompt.conteudo)} caracteres
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Fechar prompt"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 pt-4 overflow-hidden flex-1 min-h-0">
          <pre
            className="w-full max-h-[52vh] overflow-auto whitespace-pre-wrap break-words rounded-xl border border-glass-border bg-black/40 p-4 font-mono text-[13px] leading-relaxed text-gray-100 select-text"
            tabIndex={0}
            aria-label={`Texto do prompt ${prompt.titulo || ''}`}
          >
            {prompt.conteudo}
          </pre>
        </div>

        <div className="p-5 pt-0 flex flex-col gap-2">
          {copyError && (
            <p role="alert" className="text-xs text-amber-300">
              Não foi possível copiar automaticamente neste navegador. Selecione o texto acima e copie manualmente.
            </p>
          )}
          <div className="flex items-center flex-wrap gap-3">
            <button
              type="button"
              onClick={handleCopy}
              className={`flex items-center justify-center gap-2 min-w-[150px] px-5 py-3 rounded-xl text-white font-semibold transition-all shadow-lg ${
                copied
                  ? 'bg-gradient-to-r from-green-500 to-emerald-500 shadow-green-500/20'
                  : 'bg-gradient-to-r from-primary to-accent-cyan hover:opacity-90 shadow-primary/20'
              }`}
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copiado!' : 'Copiar prompt'}
            </button>
            <button
              type="button"
              onClick={() => downloadPromptFile(material, prompt)}
              className="flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-glass-border bg-white/[0.03] text-white font-medium hover:bg-white/[0.08] transition-colors"
            >
              <FileDown className="w-4 h-4" />
              Baixar arquivo ↓
            </button>
            <span className="sr-only" role="status" aria-live="polite">
              {copied ? 'Prompt copiado para a área de transferência.' : ''}
            </span>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/* ============================================================
   Modal "Abrir todos os materiais"
   ============================================================ */
interface AllMaterialsDialogProps {
  material: DownloadType;
  onClose: () => void;
  onOpenPrompt: (prompt: DownloadPrompt) => void;
}

function AllMaterialsDialog({ material, onClose, onOpenPrompt }: AllMaterialsDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  useModalBehavior(dialogRef, closeBtnRef, onClose);

  return createPortal(
    <div
      className="fixed inset-0 z-[310] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 overflow-y-auto"
      onClick={onClose}
      role="presentation"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="all-materials-title"
        className="w-full max-w-2xl my-auto rounded-2xl border border-glass-border bg-[#0c0a1a] shadow-2xl p-5 outline-none"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-gray-500 font-semibold">Materiais do vídeo</p>
            <h2 id="all-materials-title" className="font-display text-xl font-bold text-white mt-1">
              Todos os materiais
            </h2>
            <p className="text-xs text-gray-500 mt-1">
              Acesso liberado. Selecione um recurso para copiar o prompt ou abrir o link.
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Fechar todos os materiais"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <MaterialsList
          material={material}
          compact
          onOpenPrompt={prompt => {
            onClose();
            onOpenPrompt(prompt);
          }}
        />
      </div>
    </div>,
    document.body,
  );
}

/* ============================================================
   Cadastro inline (opcional) para visitante sem conta
   ============================================================ */
function InlineSignup({ materialPath }: { materialPath: string }) {
  const { signInWithMagicLink, signInWithGoogle } = useAuth();
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const sentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (sent) sentRef.current?.focus();
  }, [sent]);

  const clearSignupPendingFor = (normalizedEmail: string) => {
    try {
      const raw = localStorage.getItem('cf_pending_cadastro');
      if (raw) {
        const parsed = JSON.parse(raw);
        if ((parsed?.email || '').trim().toLowerCase() === normalizedEmail) {
          localStorage.removeItem('cf_pending_cadastro');
        }
      }
      sessionStorage.removeItem('cf_pending_cadastro_marker');
      if (sessionStorage.getItem('cf_auth_redirect') === materialPath) {
        sessionStorage.removeItem('cf_auth_redirect');
      }
    } catch { /* storage indisponível */ }
  };

  const handleUsernameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) { setError('Informe seu nome.'); return; }
    if (username.length < 3) { setError('Nome de usuário deve ter pelo menos 3 caracteres (letras minúsculas, números ou _).'); return; }
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) { setError('Informe um e-mail válido.'); return; }
    if (phone && phone.length < 10) { setError('WhatsApp inválido. Informe o DDD e o número, ou deixe em branco.'); return; }

    setSending(true);
    try {
      saveAuthRedirect(materialPath);
      localStorage.setItem('cf_pending_cadastro', JSON.stringify({
        name: name.trim(),
        email: normalizedEmail,
        username: username.trim(),
        phone: phone.replace(/\D/g, ''),
        interests: [],
        createdAt: Date.now(),
      }));
      sessionStorage.setItem('cf_pending_cadastro_marker', '1');
      const err = await signInWithMagicLink(normalizedEmail, 'pagina-material');
      if (err) {
        clearSignupPendingFor(normalizedEmail);
        if (err.includes('already registered') || err.includes('user_already_exists')) {
          setError('Este e-mail já está cadastrado. Tente entrar com ele.');
        } else {
          setError(err);
        }
      } else {
        setSent(true);
      }
    } catch (e: any) {
      clearSignupPendingFor(normalizedEmail);
      setError(e?.message || 'Não foi possível enviar o link mágico. Tente novamente.');
    } finally {
      setSending(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setGoogleLoading(true);
    try {
      saveAuthRedirect(materialPath);
      const normalizedEmail = email.trim().toLowerCase();
      // Google só aplica estes dados se o e-mail da conta Google for igual ao digitado.
      if ((name.trim() || username.trim() || phone) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        localStorage.setItem('cf_pending_cadastro', JSON.stringify({
          name: name.trim(),
          email: normalizedEmail,
          username: username.trim(),
          phone: phone.replace(/\D/g, ''),
          interests: [],
          createdAt: Date.now(),
          provider: 'google',
        }));
      }
      await signInWithGoogle('pagina-material');
    } catch (e: any) {
      setError(e?.message || 'Não foi possível entrar com o Google.');
      setGoogleLoading(false);
    }
  };

  if (sent) {
    return (
      <div
        id="criar-conta"
        ref={sentRef}
        tabIndex={-1}
        role="status"
        aria-live="polite"
        className="scroll-mt-24 rounded-xl border border-green-500/25 bg-green-500/[0.06] p-5 text-center outline-none"
      >
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-green-500/20 mb-3">
          <CheckCircle2 className="w-6 h-6 text-green-400" />
        </div>
        <h3 className="font-display text-lg font-bold text-white">Quase lá!</h3>
        <p className="text-sm text-gray-400 mt-1">
          Enviamos um link mágico para <span className="text-white font-medium break-all">{email}</span>.
        </p>
        <p className="text-xs text-gray-500 mt-1">
          Abra o link no seu e-mail para criar sua conta e voltar para esta página.
        </p>
        <button
          type="button"
          onClick={() => { setSent(false); setError(''); }}
          className="mt-3 text-xs text-accent-lilac hover:underline"
        >
          Usar outro e-mail
        </button>
      </div>
    );
  }

  return (
    <div id="criar-conta" className="scroll-mt-24 rounded-xl border border-glass-border bg-glass p-5">
      <div className="flex items-start gap-3 mb-3">
        <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-primary to-accent-cyan flex items-center justify-center shrink-0">
          <UserPlus className="w-4 h-4 text-white" />
        </div>
        <div>
          <h3 className="font-display text-lg font-bold text-white">Crie sua conta grátis</h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Entre na Comunidade Fogueteiros para acompanhar seus materiais. Copiar prompts e abrir links continua liberado sem login.
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={handleGoogle}
        disabled={googleLoading}
        className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-xl border border-glass-border bg-white/[0.03] hover:bg-white/[0.08] transition-all text-white text-sm font-medium disabled:opacity-60"
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.99.66-2.25 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"/>
          <path fill="#FBBC05" d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.34-2.1V7.07H2.18A11 11 0 0 0 1 12c0 1.77.43 3.45 1.18 4.93l3.66-2.84z"/>
          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"/>
        </svg>
        {googleLoading ? 'Abrindo Google...' : 'Criar conta com Google'}
      </button>

      <div className="relative my-4">
        <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-glass-border" /></div>
        <div className="relative flex justify-center"><span className="px-3 text-[10px] text-gray-500 bg-[#0b0718] uppercase tracking-wider">ou com e-mail</span></div>
      </div>

      {error && (
        <div role="alert" className="mb-3 p-2.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-300 text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-2.5">
        <div>
          <label htmlFor="material-signup-name" className="block text-[11px] uppercase tracking-wider text-gray-500 mb-1">Nome</label>
          <div className="flex items-center gap-2 rounded-lg border border-glass-border bg-white/[0.02] px-3 focus-within:border-accent-lilac/70 focus-within:ring-1 focus-within:ring-accent-lilac/40 transition-colors">
            <UserIcon className="w-4 h-4 text-gray-500 shrink-0" aria-hidden="true" />
            <input
              id="material-signup-name"
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Seu nome"
              autoComplete="name"
              required
              className="w-full py-2.5 bg-transparent text-white text-sm placeholder:text-gray-600 outline-none"
            />
          </div>
        </div>
        <div>
          <label htmlFor="material-signup-username" className="block text-[11px] uppercase tracking-wider text-gray-500 mb-1">Nome de usuário</label>
          <div className="flex items-center gap-2 rounded-lg border border-glass-border bg-white/[0.02] px-3 focus-within:border-accent-lilac/70 focus-within:ring-1 focus-within:ring-accent-lilac/40 transition-colors">
            <span className="text-gray-500 text-sm select-none" aria-hidden="true">@</span>
            <input
              id="material-signup-username"
              type="text"
              value={username}
              onChange={handleUsernameChange}
              placeholder="seunome"
              autoComplete="username"
              maxLength={20}
              required
              className="w-full py-2.5 bg-transparent text-white text-sm placeholder:text-gray-600 outline-none"
            />
          </div>
          <p className="mt-1 text-[10px] text-gray-500">Letras minúsculas, números e _ (mín. 3).</p>
        </div>
        <div>
          <label htmlFor="material-signup-email" className="block text-[11px] uppercase tracking-wider text-gray-500 mb-1">E-mail</label>
          <div className="flex items-center gap-2 rounded-lg border border-glass-border bg-white/[0.02] px-3 focus-within:border-accent-lilac/70 focus-within:ring-1 focus-within:ring-accent-lilac/40 transition-colors">
            <Mail className="w-4 h-4 text-gray-500 shrink-0" aria-hidden="true" />
            <input
              id="material-signup-email"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="seu@email.com"
              autoComplete="email"
              required
              className="w-full py-2.5 bg-transparent text-white text-sm placeholder:text-gray-600 outline-none"
            />
          </div>
        </div>
        <div>
          <label htmlFor="material-signup-phone" className="block text-[11px] uppercase tracking-wider text-gray-500 mb-1">
            WhatsApp <span className="normal-case text-gray-600">(opcional)</span>
          </label>
          <div className="flex items-center gap-2 rounded-lg border border-glass-border bg-white/[0.02] px-3 focus-within:border-accent-lilac/70 focus-within:ring-1 focus-within:ring-accent-lilac/40 transition-colors">
            <span className="text-gray-500 text-xs select-none" aria-hidden="true">+55</span>
            <input
              id="material-signup-phone"
              type="tel"
              inputMode="numeric"
              value={phone}
              onChange={e => setPhone(e.target.value.replace(/\D/g, '').slice(0, 11))}
              placeholder="11999999999"
              autoComplete="tel"
              className="w-full py-2.5 bg-transparent text-white text-sm placeholder:text-gray-600 outline-none"
            />
          </div>
          <p className="mt-1 text-[10px] text-gray-500">Se informar, evita o pedido de WhatsApp no primeiro acesso.</p>
        </div>
        <button
          type="submit"
          disabled={sending}
          className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-gradient-to-r from-primary to-accent-cyan text-white text-sm font-semibold hover:opacity-90 transition-all shadow-lg shadow-primary/20 disabled:opacity-60"
        >
          {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
          {sending ? 'Enviando...' : 'Criar conta grátis'}
        </button>
        <p className="text-[11px] text-gray-500 text-center pt-1">
          Já tem uma conta?{' '}
          <Link
            to="/login"
            state={{ from: materialPath }}
            onClick={() => saveAuthRedirect(materialPath)}
            className="text-accent-lilac hover:underline font-medium"
          >
            Entrar
          </Link>
        </p>
      </form>
    </div>
  );
}

/* ============================================================
   Página pública do material
   ============================================================ */
export default function MaterialPublicPage() {
  const { slug } = useParams<{ slug: string }>();
  const { user, loading: authLoading } = useAuth();
  const [material, setMaterial] = useState<DownloadType | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [activePrompt, setActivePrompt] = useState<DownloadPrompt | null>(null);
  const [showAllMaterials, setShowAllMaterials] = useState(false);

  const normalizedSlug = useMemo(() => (slug || '').trim().toLowerCase(), [slug]);
  const materialPath = `/materiais/${normalizedSlug}`;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(false);
    setMaterial(null);
    setPlaying(false);
    setActivePrompt(null);
    setShowAllMaterials(false);

    DatabaseService.getDownloadBySlug(normalizedSlug)
      .then(result => {
        if (cancelled) return;
        if (result.status === 'found') {
          setMaterial(result.data);
        } else if (result.status === 'error') {
          setLoadError(true);
        }
        setLoading(false);
      })
      .catch(error => {
        // Cinto e suspensório: qualquer rejeição inesperada sai do spinner
        // e mostra o estado de erro com "Tentar novamente".
        console.error('Erro inesperado ao carregar material:', error);
        if (cancelled) return;
        setLoadError(true);
        setLoading(false);
      });

    return () => { cancelled = true; };
  }, [normalizedSlug, reloadKey]);

  useEffect(() => {
    if (loading) return;
    const previousTitle = document.title;
    document.title = material
      ? `${material.titulo} | Olha o Foguete!`
      : loadError
        ? 'Erro ao carregar material | Olha o Foguete!'
        : 'Material não encontrado | Olha o Foguete!';
    return () => { document.title = previousTitle; };
  }, [material, loading, loadError]);

  // Se o usuário acabou de criar conta/entrar, consome o retorno guardado
  // em qualquer um dos storages (inclusive legado em localStorage).
  useEffect(() => {
    if (authLoading || !user) return;
    try {
      const sessionTarget = sessionStorage.getItem('cf_auth_redirect');
      const legacyTarget = localStorage.getItem('cf_auth_redirect');
      if (sessionTarget === materialPath || legacyTarget === materialPath) {
        sessionStorage.removeItem('cf_auth_redirect');
        localStorage.removeItem('cf_auth_redirect');
      }
    } catch { /* storage indisponível */ }
  }, [authLoading, user, materialPath]);

  const closeActivePrompt = useCallback(() => setActivePrompt(null), []);
  const closeAllMaterials = useCallback(() => setShowAllMaterials(false), []);

  const scrollToSignup = () => {
    const target = document.getElementById('criar-conta');
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.setTimeout(() => {
      document.getElementById('material-signup-name')?.focus({ preventScroll: true });
    }, 350);
  };

  const videoId = material ? getYouTubeId(material.youtube_url) : null;
  const promptsCount = material?.prompts?.length || 0;
  const linksCount = (material?.links?.length || 0) + (material?.deliverable_url ? 1 : 0);
  const resourcesCount = promptsCount + linksCount;
  const resourcesLabel = resourcesCount === 1 ? '1 recurso disponível' : `${resourcesCount} recursos disponíveis`;
  const resourcesShort = resourcesCount === 1 ? '1 recurso' : `${resourcesCount} recursos`;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background"
        style={{ backgroundImage: 'radial-gradient(at 10% 10%, rgba(138,43,226,0.15) 0px, transparent 40%), radial-gradient(at 90% 90%, rgba(0,229,255,0.1) 0px, transparent 40%)' }}>
        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-accent-lilac" />
      </div>
    );
  }

  if (!material) {
    return (
      <div className="h-[100dvh] overflow-y-auto flex flex-col bg-background text-white"
        style={{ backgroundImage: 'radial-gradient(at 10% 10%, rgba(138,43,226,0.15) 0px, transparent 40%), radial-gradient(at 90% 90%, rgba(0,229,255,0.1) 0px, transparent 40%)' }}>
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-md text-center rounded-2xl border border-glass-border bg-glass p-8">
            <div className="w-12 h-12 rounded-xl bg-accent-lilac/10 flex items-center justify-center mx-auto mb-4">
              {loadError ? <AlertCircle className="w-6 h-6 text-accent-lilac" /> : <FileText className="w-6 h-6 text-accent-lilac" />}
            </div>
            <h1 className="font-display text-2xl font-bold text-white mb-2">
              {loadError ? 'Não foi possível carregar o material' : 'Material não encontrado'}
            </h1>
            <p className="text-sm text-gray-400 mb-6">
              {loadError
                ? 'Houve uma falha de conexão. Tente novamente em instantes.'
                : 'O link pode estar incorreto ou o material foi removido. Veja todos os materiais disponíveis.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              {loadError && (
                <button
                  type="button"
                  onClick={() => setReloadKey(k => k + 1)}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-primary to-accent-cyan text-white font-semibold hover:opacity-90 transition-all"
                >
                  <ArrowRight className="w-4 h-4" /> Tentar novamente
                </button>
              )}
              <Link
                to="/materiais"
                className={`inline-flex items-center gap-2 px-5 py-3 rounded-xl font-semibold transition-all ${
                  loadError
                    ? 'border border-glass-border bg-white/[0.03] text-white hover:bg-white/[0.08]'
                    : 'bg-gradient-to-r from-primary to-accent-cyan text-white hover:opacity-90'
                }`}
              >
                <ArrowLeft className="w-4 h-4" /> Ver todos os materiais
              </Link>
            </div>
          </div>
        </main>
        <PublicFooter />
      </div>
    );
  }

  return (
    <div className="h-[100dvh] overflow-y-auto flex flex-col bg-background"
      style={{ backgroundImage: 'radial-gradient(at 10% 10%, rgba(138,43,226,0.15) 0px, transparent 40%), radial-gradient(at 90% 90%, rgba(0,229,255,0.1) 0px, transparent 40%)' }}>
      <header className="sticky top-0 z-30 bg-background/80 backdrop-blur-xl border-b border-glass-border">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <Link to="/materiais" className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-accent-cyan flex items-center justify-center shrink-0">
              <Rocket className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-white font-display font-bold text-sm truncate">Olha o Foguete!</p>
              <p className="text-gray-500 text-[10px] -mt-0.5 truncate">Comunidade Fogueteiros</p>
            </div>
          </Link>
          <div className="flex items-center gap-2 shrink-0">
            {authLoading ? (
              <span className="text-[11px] text-gray-500 px-2" aria-label="Verificando sessão">Verificando sessão…</span>
            ) : user ? (
              <Link
                to="/labs"
                className="text-xs px-3 py-2 rounded-lg bg-white/5 border border-glass-border text-gray-200 hover:text-white hover:bg-white/10 transition-all"
              >
                Ir para o app
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  state={{ from: materialPath }}
                  onClick={() => saveAuthRedirect(materialPath)}
                  className="text-xs text-gray-300 hover:text-white px-3 py-2 rounded-lg hover:bg-white/5 transition-all"
                >
                  Entrar
                </Link>
                <button
                  type="button"
                  onClick={scrollToSignup}
                  className="text-xs px-3 py-2 rounded-lg bg-gradient-to-r from-primary to-accent-cyan text-white font-semibold hover:opacity-90 transition-all"
                >
                  Criar conta
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-20">
        <nav aria-label="Navegação" className="flex items-center gap-2 text-xs text-gray-400 mb-4">
          <Link to="/materiais" className="inline-flex items-center gap-1 hover:text-white transition-colors">
            <ArrowLeft className="w-3.5 h-3.5" /> Biblioteca
          </Link>
          <span className="text-gray-600" aria-hidden="true">/</span>
          <span className="text-gray-500">Material</span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] gap-6 items-start">
          <div className="min-w-0">
            {videoId && (
              <div className="rounded-2xl overflow-hidden border border-glass-border bg-black/40 mb-5">
                <div className="relative w-full" style={{ paddingBottom: '56.25%' }}>
                  {playing ? (
                    <iframe
                      src={`https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0`}
                      title={material.titulo}
                      className="absolute inset-0 w-full h-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPlaying(true)}
                      className="absolute inset-0 w-full h-full group cursor-pointer"
                      aria-label={`Assistir ao vídeo: ${material.titulo}`}
                    >
                      <img
                        src={`https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`}
                        alt=""
                        className="absolute inset-0 w-full h-full object-cover"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
                        }}
                      />
                      <span className="absolute inset-0 bg-black/30 group-hover:bg-black/20 transition-all" />
                      <span className="absolute inset-0 flex items-center justify-center">
                        <span className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-accent-lilac/90 flex items-center justify-center shadow-2xl group-hover:scale-110 transition-transform">
                          <Play className="w-7 h-7 sm:w-8 sm:h-8 text-white ml-1" />
                        </span>
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="mb-4">
              <p className="text-[11px] uppercase tracking-[0.18em] text-accent-cyan font-semibold mb-1.5">
                Material gratuito
              </p>
              <h1 className="font-display text-2xl sm:text-3xl md:text-4xl font-bold text-white leading-tight">
                {material.titulo}
              </h1>
              {material.descricao && (
                <p className="text-sm sm:text-base text-gray-400 mt-3 leading-relaxed">
                  {material.descricao}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 mt-4">
              <span className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-full bg-green-500/10 border border-green-500/20 text-green-300">
                <CheckCircle2 className="w-3.5 h-3.5" /> Acesso liberado sem login
              </span>
              <span className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-full bg-white/[0.03] border border-glass-border text-gray-400">
                <Download className="w-3.5 h-3.5" /> {resourcesShort}
              </span>
            </div>
          </div>

          <aside className="w-full space-y-4">
            <div className="rounded-2xl border border-glass-border bg-glass p-4 sm:p-5">
              <p className="text-[11px] uppercase tracking-[0.18em] text-gray-500 font-semibold">Materiais do vídeo</p>
              <h2 className="font-display text-lg sm:text-xl font-bold text-white mt-1">
                {resourcesLabel}
              </h2>
              <p className="text-xs text-gray-400 mt-1">Acesso liberado. Selecione um recurso.</p>

              {resourcesCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowAllMaterials(true)}
                  className="w-full flex items-center justify-center gap-2 mt-3 mb-4 py-2.5 px-4 rounded-xl bg-gradient-to-r from-primary to-accent-cyan text-white text-sm font-semibold hover:opacity-90 transition-all shadow-lg shadow-primary/20"
                >
                  Abrir todos os materiais
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}

              <MaterialsList material={material} onOpenPrompt={setActivePrompt} compact />
            </div>

            {!authLoading && !user && (
              <InlineSignup materialPath={materialPath} />
            )}
          </aside>
        </div>
      </main>

      <PublicFooter />

      {activePrompt && (
        <PromptViewerDialog
          material={material}
          prompt={activePrompt}
          onClose={closeActivePrompt}
        />
      )}

      {showAllMaterials && (
        <AllMaterialsDialog
          material={material}
          onClose={closeAllMaterials}
          onOpenPrompt={setActivePrompt}
        />
      )}
    </div>
  );
}
