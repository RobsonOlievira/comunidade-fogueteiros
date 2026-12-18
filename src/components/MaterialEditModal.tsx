import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DatabaseService, slugifyMaterialTitle } from '@/src/services/database';
import { useModalBehavior } from '@/src/hooks/useModalBehavior';
import {
  X, Check, Loader2, AlertCircle, Plus, Trash2, ArrowUp, ArrowDown,
  Terminal, ExternalLink, Pencil,
} from 'lucide-react';
import type { Download, DownloadPrompt, DownloadLink } from '@/types';

interface MaterialEditModalProps {
  material: Download;
  onClose: () => void;
  onSaved: (newSlug: string) => void | Promise<void>;
}

interface EditForm {
  titulo: string;
  descricao: string;
  youtube_url: string;
  deliverable_type: 'link' | 'file';
  deliverable_url: string;
  ordem: number;
  slug: string;
  prompts: DownloadPrompt[];
  links: DownloadLink[];
}

const makeId = (): string => {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const URL_RE = /^https?:\/\/[^\s"<>]+$/i;
const charLength = (value: string): number => [...value].length;

const inputClass =
  'w-full px-3 py-2 rounded-lg border border-glass-border bg-white/[0.03] text-white text-sm placeholder:text-gray-600 outline-none focus:border-accent-lilac/70 focus:ring-1 focus:ring-accent-lilac/40 transition-colors';
const labelClass = 'text-xs text-gray-400 mb-1 block';
const smallBtn =
  'p-1.5 rounded-md text-gray-500 hover:text-white hover:bg-white/5 transition-colors disabled:opacity-30 disabled:hover:bg-transparent';

const initialForm = (material: Download): EditForm => ({
  titulo: material.titulo || '',
  descricao: material.descricao || '',
  youtube_url: material.youtube_url || '',
  deliverable_type: material.deliverable_type === 'file' ? 'file' : 'link',
  deliverable_url: material.deliverable_url || '',
  ordem: material.ordem ?? 0,
  slug: material.slug || slugifyMaterialTitle(material.titulo || ''),
  prompts: (material.prompts || []).map(p => ({ ...p, id: p.id || makeId() })),
  links: (material.links || []).map(l => ({ ...l, id: l.id || makeId() })),
});

export default function MaterialEditModal({ material, onClose, onSaved }: MaterialEditModalProps) {
  const [form, setForm] = useState<EditForm>(() => initialForm(material));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const savingRef = useRef(false);
  savingRef.current = saving;

  const requestClose = () => {
    if (!savingRef.current) onClose();
  };
  useModalBehavior(dialogRef, titleRef, requestClose);

  const handleSlugChange = (value: string) => {
    setForm(prev => ({
      ...prev,
      slug: value.toLowerCase().replace(/[^a-z0-9-]/g, '').replace(/--+/g, '-').slice(0, 120),
    }));
  };

  const addPrompt = () => {
    setForm(prev => ({
      ...prev,
      prompts: [...prev.prompts, { id: makeId(), titulo: 'PROMPTS USADOS', conteudo: '' }],
    }));
  };
  const updatePrompt = (id: string, patch: Partial<DownloadPrompt>) => {
    setForm(prev => ({ ...prev, prompts: prev.prompts.map(p => (p.id === id ? { ...p, ...patch } : p)) }));
  };
  const removePrompt = (id: string) => {
    setForm(prev => ({ ...prev, prompts: prev.prompts.filter(p => p.id !== id) }));
  };
  const movePrompt = (index: number, direction: -1 | 1) => {
    setForm(prev => {
      const next = [...prev.prompts];
      const target = index + direction;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return { ...prev, prompts: next };
    });
  };

  const addLink = () => {
    setForm(prev => ({ ...prev, links: [...prev.links, { id: makeId(), titulo: '', url: '' }] }));
  };
  const updateLink = (id: string, patch: Partial<DownloadLink>) => {
    setForm(prev => ({ ...prev, links: prev.links.map(l => (l.id === id ? { ...l, ...patch } : l)) }));
  };
  const removeLink = (id: string) => {
    setForm(prev => ({ ...prev, links: prev.links.filter(l => l.id !== id) }));
  };
  const moveLink = (index: number, direction: -1 | 1) => {
    setForm(prev => {
      const next = [...prev.links];
      const target = index + direction;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return { ...prev, links: next };
    });
  };

  const buildPayload = (): { payload: Omit<Download, 'id' | 'criado_em'> | null; error: string } => {
    const slug = form.slug.trim().toLowerCase();
    if (!form.titulo.trim()) return { payload: null, error: 'Informe o título do material.' };
    if (!slug) return { payload: null, error: 'Informe o slug do link público.' };
    if (!SLUG_RE.test(slug) || slug.length > 120) {
      return { payload: null, error: 'Slug inválido. Use apenas letras minúsculas, números e hífens (máx. 120 caracteres, sem hífen no início/fim).' };
    }

    if (form.prompts.length > 50) return { payload: null, error: 'Máximo de 50 prompts por material.' };
    const prompts: DownloadPrompt[] = [];
    for (let i = 0; i < form.prompts.length; i += 1) {
      const p = form.prompts[i];
      const titulo = p.titulo.trim();
      if (!titulo && !p.conteudo.trim()) continue;
      if (!titulo) return { payload: null, error: `Prompt ${i + 1}: informe um título.` };
      if (charLength(titulo) > 160) return { payload: null, error: `Prompt ${i + 1}: o título deve ter no máximo 160 caracteres.` };
      if (!p.conteudo.trim()) return { payload: null, error: `Prompt ${i + 1}: informe o texto do prompt.` };
      if (charLength(p.conteudo) > 50000) return { payload: null, error: `Prompt ${i + 1}: o texto deve ter no máximo 50.000 caracteres.` };
      prompts.push({ id: p.id || makeId(), titulo, conteudo: p.conteudo });
    }

    if (form.links.length > 30) return { payload: null, error: 'Máximo de 30 links extras por material.' };
    const links: DownloadLink[] = [];
    for (let i = 0; i < form.links.length; i += 1) {
      const l = form.links[i];
      const rawUrl = l.url.trim();
      let titulo = l.titulo.trim();
      if (!rawUrl && !titulo) continue;
      if (!rawUrl) return { payload: null, error: `Link ${i + 1}: informe a URL.` };
      if (!URL_RE.test(rawUrl)) return { payload: null, error: `Link ${i + 1}: use uma URL válida começando por http:// ou https:// (sem espaços).` };
      try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('protocol');
        if (!titulo) titulo = parsed.hostname.replace(/^www\./, '');
      } catch {
        return { payload: null, error: `Link ${i + 1}: URL inválida.` };
      }
      if (charLength(titulo) > 160) return { payload: null, error: `Link ${i + 1}: o título deve ter no máximo 160 caracteres.` };
      if (rawUrl.length < 8 || rawUrl.length > 2048) return { payload: null, error: `Link ${i + 1}: a URL deve ter entre 8 e 2048 caracteres.` };
      links.push({ id: l.id || makeId(), titulo, url: rawUrl });
    }

    return {
      payload: {
        titulo: form.titulo.trim(),
        descricao: form.descricao,
        youtube_url: form.youtube_url.trim(),
        deliverable_type: form.deliverable_type,
        deliverable_url: form.deliverable_url.trim(),
        ordem: Number.isFinite(form.ordem) ? form.ordem : 0,
        slug,
        prompts,
        links,
      },
      error: '',
    };
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (saving) return;
    setError('');
    const built = buildPayload();
    if (!built.payload) {
      setError(built.error || 'Verifique os campos do formulário.');
      return;
    }
    const payload = built.payload;
    setSaving(true);
    try {
      const lookup = await DatabaseService.getDownloadBySlug(payload.slug);
      if (lookup.status === 'error') {
        setError('Não foi possível validar o slug agora. Verifique sua conexão e tente novamente.');
        return;
      }
      if (lookup.status === 'found' && lookup.data.id !== material.id) {
        setError(`O slug "${payload.slug}" já está em uso por outro material. Escolha outro slug.`);
        return;
      }
      const result = await DatabaseService.updateDownload(material.id, payload);
      if (!result.ok) {
        if (result.code === 'SLUG_TAKEN') {
          setError(`O slug "${payload.slug}" já está em uso por outro material. Escolha outro slug.`);
        } else if (result.code === 'FORBIDDEN') {
          setError('Sua conta não tem permissão para editar materiais (apenas admin/mod).');
        } else {
          setError(result.message || 'Não foi possível salvar o material. Tente novamente.');
        }
        return;
      }
      await onSaved(payload.slug);
    } catch {
      setError('Não foi possível salvar o material. Verifique sua conexão e tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[330] flex items-start justify-center overflow-y-auto bg-black/80 backdrop-blur-md p-3 sm:p-4"
      onClick={requestClose}
      role="presentation"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="material-edit-title"
        className="my-4 sm:my-8 w-full max-w-3xl rounded-2xl border border-accent-lilac/30 bg-[#0c0a1a] shadow-2xl outline-none"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 p-5 pb-4 border-b border-glass-border">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-[0.18em] text-accent-lilac font-semibold flex items-center gap-1.5">
              <Pencil className="w-3.5 h-3.5" /> Editar material
            </p>
            <h2 id="material-edit-title" className="font-display text-xl sm:text-2xl font-bold text-white mt-1 break-words">
              {form.titulo || 'Material'}
            </h2>
            <p className="text-[11px] text-gray-500 mt-1">
              As alterações aparecem imediatamente nesta página.
            </p>
          </div>
          <button
            type="button"
            onClick={requestClose}
            disabled={saving}
            aria-label="Fechar edição"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 transition-colors shrink-0 disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 pt-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className={labelClass} htmlFor="edit-material-titulo">Título</label>
              <input
                ref={titleRef}
                id="edit-material-titulo"
                type="text"
                value={form.titulo}
                onChange={e => setForm(f => ({ ...f, titulo: e.target.value }))}
                placeholder="Título do material"
                className={inputClass}
              />
            </div>

            <div className="sm:col-span-2">
              <label className={labelClass} htmlFor="edit-material-youtube">Link do YouTube (vídeo no topo da página)</label>
              <input
                id="edit-material-youtube"
                type="text"
                value={form.youtube_url}
                onChange={e => setForm(f => ({ ...f, youtube_url: e.target.value }))}
                placeholder="https://youtube.com/watch?v=..."
                className={inputClass}
              />
            </div>

            <div className="sm:col-span-2">
              <label className={labelClass} htmlFor="edit-material-descricao">Descrição</label>
              <input
                id="edit-material-descricao"
                type="text"
                value={form.descricao}
                onChange={e => setForm(f => ({ ...f, descricao: e.target.value }))}
                placeholder="Breve descrição do conteúdo"
                className={inputClass}
              />
            </div>

            <div className="sm:col-span-2">
              <label className={labelClass} htmlFor="edit-material-slug">Slug do link público</label>
              <div className="flex items-center gap-2">
                <div className="flex-1 min-w-0 flex items-center rounded-lg border border-glass-border bg-white/[0.03] focus-within:border-accent-lilac/70 focus-within:ring-1 focus-within:ring-accent-lilac/40 transition-colors">
                  <span className="pl-3 text-xs text-gray-500 whitespace-nowrap select-none">/#/materiais/</span>
                  <input
                    id="edit-material-slug"
                    type="text"
                    value={form.slug}
                    onChange={e => handleSlugChange(e.target.value)}
                    placeholder="titulo-do-material"
                    className="w-full min-w-0 px-1.5 py-2 bg-transparent text-white text-sm placeholder:text-gray-600 outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setForm(f => ({ ...f, slug: slugifyMaterialTitle(f.titulo) }))}
                  disabled={!form.titulo.trim()}
                  className="px-3 py-2 rounded-lg border border-glass-border bg-white/[0.03] text-xs text-gray-300 hover:text-white hover:bg-white/[0.08] transition-colors disabled:opacity-40 whitespace-nowrap"
                >
                  Gerar do título
                </button>
              </div>
              <p className="text-[11px] text-gray-500 mt-1">
                Alterar o slug quebra links já compartilhados. Se mudar, a página nova abre neste endereço novo.
              </p>
            </div>

            <div>
              <label className={labelClass} htmlFor="edit-material-tipo">Tipo de entregável</label>
              <select
                id="edit-material-tipo"
                value={form.deliverable_type}
                onChange={e => setForm(f => ({ ...f, deliverable_type: e.target.value as 'link' | 'file' }))}
                className={inputClass}
              >
                <option value="link">Link externo (Google Drive)</option>
                <option value="file">Download direto</option>
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="edit-material-ordem">Ordem</label>
              <input
                id="edit-material-ordem"
                type="number"
                value={form.ordem}
                onChange={e => setForm(f => ({ ...f, ordem: parseInt(e.target.value, 10) || 0 }))}
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass} htmlFor="edit-material-url">
                {form.deliverable_type === 'link' ? 'URL do Google Drive (entregável principal)' : 'URL do arquivo (entregável principal)'}
              </label>
              <input
                id="edit-material-url"
                type="text"
                value={form.deliverable_url}
                onChange={e => setForm(f => ({ ...f, deliverable_url: e.target.value }))}
                placeholder={form.deliverable_type === 'link' ? 'https://drive.google.com/...' : 'https://...'}
                className={inputClass}
              />
            </div>

            <div className="sm:col-span-2 mt-2 pt-4 border-t border-glass-border">
              <div className="flex items-center justify-between gap-3 mb-1">
                <div>
                  <h3 className="text-sm font-semibold text-white flex items-center gap-1.5">
                    <Terminal className="w-4 h-4 text-accent-lilac" /> Prompts em texto puro
                  </h3>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Aparecem na página com botão de copiar e baixar .txt.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addPrompt}
                  disabled={form.prompts.length >= 50}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-accent-lilac/30 bg-accent-lilac/10 text-accent-lilac text-xs font-semibold hover:bg-accent-lilac/20 transition-colors disabled:opacity-40 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" /> Adicionar prompt
                </button>
              </div>
              {form.prompts.length === 0 && (
                <p className="text-xs text-gray-600 mt-3">Nenhum prompt cadastrado.</p>
              )}
              <div className="space-y-3 mt-3">
                {form.prompts.map((p, index) => (
                  <div key={p.id} className="rounded-lg border border-glass-border bg-white/[0.02] p-3">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-[11px] uppercase tracking-wider text-gray-500 font-semibold">Prompt {index + 1}</span>
                      <div className="flex items-center gap-1">
                        <button type="button" className={smallBtn} onClick={() => movePrompt(index, -1)} disabled={index === 0} aria-label="Mover prompt para cima">
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" className={smallBtn} onClick={() => movePrompt(index, 1)} disabled={index === form.prompts.length - 1} aria-label="Mover prompt para baixo">
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" className={`${smallBtn} hover:text-red-400 hover:bg-red-400/10`} onClick={() => removePrompt(p.id)} aria-label="Remover prompt">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-2">
                      <div>
                        <label className={labelClass} htmlFor={`edit-prompt-titulo-${p.id}`}>Título do prompt</label>
                        <input
                          id={`edit-prompt-titulo-${p.id}`}
                          type="text"
                          value={p.titulo}
                          onChange={e => updatePrompt(p.id, { titulo: e.target.value })}
                          placeholder="Ex.: PROMPTS USADOS"
                          maxLength={160}
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <div className="flex items-center justify-between">
                          <label className={labelClass} htmlFor={`edit-prompt-texto-${p.id}`}>Texto do prompt (texto puro)</label>
                          <span className="text-[10px] text-gray-600">{charLength(p.conteudo)}/50000</span>
                        </div>
                        <textarea
                          id={`edit-prompt-texto-${p.id}`}
                          value={p.conteudo}
                          onChange={e => updatePrompt(p.id, { conteudo: e.target.value })}
                          rows={5}
                          placeholder="Cole aqui o prompt completo..."
                          className={`${inputClass} font-mono text-xs leading-relaxed resize-y`}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="sm:col-span-2 mt-1 pt-4 border-t border-glass-border">
              <div className="flex items-center justify-between gap-3 mb-1">
                <div>
                  <h3 className="text-sm font-semibold text-white flex items-center gap-1.5">
                    <ExternalLink className="w-4 h-4 text-accent-lilac" /> Links extras (ferramentas / recursos)
                  </h3>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Aparecem no grupo “Ferramenta / link”, além do entregável principal.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addLink}
                  disabled={form.links.length >= 30}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-accent-lilac/30 bg-accent-lilac/10 text-accent-lilac text-xs font-semibold hover:bg-accent-lilac/20 transition-colors disabled:opacity-40 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" /> Adicionar link
                </button>
              </div>
              {form.links.length === 0 && (
                <p className="text-xs text-gray-600 mt-3">Nenhum link extra cadastrado.</p>
              )}
              <div className="space-y-2 mt-3">
                {form.links.map((l, index) => (
                  <div key={l.id} className="rounded-lg border border-glass-border bg-white/[0.02] p-3">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-[11px] uppercase tracking-wider text-gray-500 font-semibold">Link {index + 1}</span>
                      <div className="flex items-center gap-1">
                        <button type="button" className={smallBtn} onClick={() => moveLink(index, -1)} disabled={index === 0} aria-label="Mover link para cima">
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" className={smallBtn} onClick={() => moveLink(index, 1)} disabled={index === form.links.length - 1} aria-label="Mover link para baixo">
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" className={`${smallBtn} hover:text-red-400 hover:bg-red-400/10`} onClick={() => removeLink(l.id)} aria-label="Remover link">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_1.4fr] gap-2">
                      <div>
                        <label className={labelClass} htmlFor={`edit-link-titulo-${l.id}`}>Título (opcional)</label>
                        <input
                          id={`edit-link-titulo-${l.id}`}
                          type="text"
                          value={l.titulo}
                          onChange={e => updateLink(l.id, { titulo: e.target.value })}
                          placeholder="Ex.: OpenCode"
                          maxLength={160}
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className={labelClass} htmlFor={`edit-link-url-${l.id}`}>URL (http:// ou https://)</label>
                        <input
                          id={`edit-link-url-${l.id}`}
                          type="url"
                          value={l.url}
                          onChange={e => updateLink(l.id, { url: e.target.value })}
                          placeholder="https://..."
                          className={inputClass}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {error && (
            <div role="alert" className="mt-4 p-3 rounded-lg border border-red-500/30 bg-red-500/10 text-red-300 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 mt-5 pt-4 border-t border-glass-border">
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-primary to-accent-cyan text-white text-sm font-semibold hover:opacity-90 transition-all shadow-lg shadow-primary/20 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              {saving ? 'Salvando...' : 'Salvar alterações'}
            </button>
            <button
              type="button"
              onClick={requestClose}
              disabled={saving}
              className="px-5 py-2.5 rounded-xl border border-glass-border bg-white/[0.03] text-white text-sm font-medium hover:bg-white/[0.08] transition-colors disabled:opacity-40"
            >
              Cancelar
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
