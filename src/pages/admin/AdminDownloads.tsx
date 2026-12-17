import React, { useEffect, useState } from 'react';
import { DatabaseService, slugifyMaterialTitle } from '@/src/services/database';
import {
  Plus, Edit2, Trash2, Download, Check, X, ExternalLink, FileDown, MousePointerClick,
  Copy, ArrowUp, ArrowDown, Terminal, AlertCircle, Loader2,
} from 'lucide-react';
import type { Download as DownloadType, DownloadPrompt, DownloadLink } from '@/types';

interface FormData {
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

const makeEmptyForm = (): FormData => ({
  titulo: '',
  descricao: '',
  youtube_url: '',
  deliverable_type: 'link',
  deliverable_url: '',
  ordem: 0,
  slug: '',
  prompts: [],
  links: [],
});

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const URL_RE = /^https?:\/\/[^\s"<>]+$/i;
const charLength = (value: string): number => [...value].length;

const copyToClipboard = async (text: string): Promise<boolean> => {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* tenta fallback abaixo */ }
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

const inputClass =
  'w-full px-3 py-2 rounded-lg border border-glass-border bg-white/[0.02] text-white text-sm placeholder:text-gray-600 outline-none focus:border-accent-lilac/70 focus:ring-1 focus:ring-accent-lilac/40 transition-colors';
const labelClass = 'text-xs text-gray-500 mb-1 block';
const smallBtn =
  'p-1.5 rounded-md text-gray-500 hover:text-white hover:bg-white/5 transition-colors disabled:opacity-30 disabled:hover:bg-transparent';

export default function AdminDownloads() {
  const [items, setItems] = useState<DownloadType[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormData>(makeEmptyForm);
  const [cliques, setCliques] = useState<Record<string, number>>({});
  const [slugTouched, setSlugTouched] = useState(false);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const [data, counts] = await Promise.all([
      DatabaseService.getDownloads(),
      DatabaseService.getCliquesPorDownload(),
    ]);
    setItems(data);
    setCliques(counts);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const resetFormState = () => {
    setFormError('');
    setSaving(false);
  };

  const openCreate = () => {
    setForm(makeEmptyForm());
    setEditingId(null);
    setSlugTouched(false);
    resetFormState();
    setShowForm(true);
  };

  const openEdit = (item: DownloadType) => {
    setForm({
      titulo: item.titulo,
      descricao: item.descricao,
      youtube_url: item.youtube_url,
      deliverable_type: item.deliverable_type,
      deliverable_url: item.deliverable_url,
      ordem: item.ordem,
      slug: item.slug || slugifyMaterialTitle(item.titulo),
      prompts: (item.prompts || []).map(p => ({ ...p, id: p.id || makeId() })),
      links: (item.links || []).map(l => ({ ...l, id: l.id || makeId() })),
    });
    setEditingId(item.id);
    setSlugTouched(true);
    resetFormState();
    setShowForm(true);
  };

  const handleTituloChange = (value: string) => {
    setForm(prev => {
      const autoSlug = !editingId && !slugTouched && value.trim()
        ? slugifyMaterialTitle(value)
        : prev.slug;
      return { ...prev, titulo: value, slug: autoSlug };
    });
  };

  const handleSlugChange = (value: string) => {
    setSlugTouched(true);
    setForm(prev => ({
      ...prev,
      slug: value.toLowerCase().replace(/[^a-z0-9-]/g, '').replace(/--+/g, '-').slice(0, 120),
    }));
  };

  const regenerateSlug = () => {
    if (!form.titulo.trim()) return;
    setSlugTouched(false);
    setForm(prev => ({ ...prev, slug: slugifyMaterialTitle(prev.titulo) }));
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

  const updatePrompt = (id: string, patch: Partial<DownloadPrompt>) => {
    setForm(prev => ({
      ...prev,
      prompts: prev.prompts.map(p => (p.id === id ? { ...p, ...patch } : p)),
    }));
  };

  const removePrompt = (id: string) => {
    setForm(prev => ({ ...prev, prompts: prev.prompts.filter(p => p.id !== id) }));
  };

  const addPrompt = () => {
    setForm(prev => ({
      ...prev,
      prompts: [...prev.prompts, { id: makeId(), titulo: 'PROMPTS USADOS', conteudo: '' }],
    }));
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

  const updateLink = (id: string, patch: Partial<DownloadLink>) => {
    setForm(prev => ({
      ...prev,
      links: prev.links.map(l => (l.id === id ? { ...l, ...patch } : l)),
    }));
  };

  const removeLink = (id: string) => {
    setForm(prev => ({ ...prev, links: prev.links.filter(l => l.id !== id) }));
  };

  const addLink = () => {
    setForm(prev => ({ ...prev, links: [...prev.links, { id: makeId(), titulo: '', url: '' }] }));
  };

  const buildPayload = (): { payload: Omit<DownloadType, 'id' | 'criado_em'> | null; error: string } => {
    const slug = form.slug.trim().toLowerCase();
    if (!form.titulo.trim()) return { payload: null, error: 'Informe o título do material.' };
    if (!slug) return { payload: null, error: 'Informe o slug do link público.' };
    if (!SLUG_RE.test(slug) || slug.length > 120) {
      return { payload: null, error: 'Slug inválido. Use apenas letras minúsculas, números e hífens (máx. 120 caracteres, sem hífen no início/fim).' };
    }

    if (form.prompts.length > 50) {
      return { payload: null, error: 'Máximo de 50 prompts por material.' };
    }
    const prompts: DownloadPrompt[] = [];
    for (let i = 0; i < form.prompts.length; i += 1) {
      const p = form.prompts[i];
      const titulo = p.titulo.trim();
      const isEmptyRow = !titulo && !p.conteudo.trim();
      if (isEmptyRow) continue;
      if (!titulo) return { payload: null, error: `Prompt ${i + 1}: informe um título.` };
      if (charLength(titulo) > 160) return { payload: null, error: `Prompt ${i + 1}: o título deve ter no máximo 160 caracteres.` };
      if (!p.conteudo.trim()) return { payload: null, error: `Prompt ${i + 1}: informe o texto do prompt.` };
      if (charLength(p.conteudo) > 50000) return { payload: null, error: `Prompt ${i + 1}: o texto deve ter no máximo 50.000 caracteres.` };
      prompts.push({ id: p.id || makeId(), titulo, conteudo: p.conteudo });
    }

    if (form.links.length > 30) {
      return { payload: null, error: 'Máximo de 30 links extras por material.' };
    }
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

  const handleSave = async () => {
    setFormError('');
    const { payload, error } = buildPayload();
    if (error || !payload) {
      setFormError(error || 'Verifique os campos do formulário.');
      return;
    }

    setSaving(true);
    try {
      const lookup = await DatabaseService.getDownloadBySlug(payload.slug);
      if (lookup.status === 'error') {
        setFormError('Não foi possível validar o slug agora. Verifique sua conexão e tente novamente.');
        return;
      }
      if (lookup.status === 'found' && lookup.data.id !== editingId) {
        setFormError(`O slug "${payload.slug}" já está em uso por outro material. Escolha outro slug.`);
        return;
      }

      const result = editingId
        ? await DatabaseService.updateDownload(editingId, payload)
        : await DatabaseService.createDownload(payload);

      if (result.ok) {
        setShowForm(false);
        await load();
      } else if (result.code === 'SLUG_TAKEN') {
        setFormError(`O slug "${payload.slug}" já está em uso por outro material. Escolha outro slug.`);
      } else if (result.code === 'FORBIDDEN') {
        setFormError('Sua conta não tem permissão para salvar materiais (apenas admin/mod).');
      } else {
        setFormError(result.message || 'Não foi possível salvar o material. Verifique sua conexão e tente novamente.');
      }
    } catch {
      setFormError('Não foi possível salvar o material. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Deletar este material?')) return;
    await DatabaseService.deleteDownload(id);
    load();
  };

  const handleCopyLink = async (item: DownloadType) => {
    const slug = item.slug || slugifyMaterialTitle(item.titulo);
    const url = `${window.location.origin}${window.location.pathname.replace(/index\.html$/, '')}#/materiais/${slug}`;
    const ok = await copyToClipboard(url);
    if (ok) {
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(prev => (prev === item.id ? null : prev)), 2000);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-6">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="font-display text-2xl font-bold text-white">Downloads</h1>
            <p className="text-xs text-gray-500 mt-1 flex items-center gap-1.5">
              <MousePointerClick className="w-3.5 h-3.5 text-accent-lilac" />
              {Object.values(cliques).reduce((a, b) => a + b, 0)} cliques no total
            </p>
          </div>
          <button
            onClick={openCreate}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-primary to-accent-cyan text-white text-sm font-semibold hover:opacity-90 transition-all"
          >
            <Plus className="w-4 h-4" /> Novo Material
          </button>
        </div>

        {showForm && (
          <div className="mb-6 p-4 rounded-xl border border-accent-lilac/20 bg-accent-lilac/5">
            <h2 className="text-sm font-semibold text-white mb-3">{editingId ? 'Editar Material' : 'Novo Material'}</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="md:col-span-2">
                <label className={labelClass} htmlFor="download-titulo">Título</label>
                <input
                  id="download-titulo"
                  type="text"
                  value={form.titulo}
                  onChange={e => handleTituloChange(e.target.value)}
                  placeholder="Título do material"
                  className={inputClass}
                />
              </div>

              <div className="md:col-span-2">
                <label className={labelClass} htmlFor="download-slug">Slug do link público</label>
                <div className="flex items-center gap-2">
                  <div className="flex-1 flex items-center rounded-lg border border-glass-border bg-white/[0.02] focus-within:border-accent-lilac/50 transition-colors">
                    <span className="pl-3 text-xs text-gray-500 whitespace-nowrap select-none">/#/materiais/</span>
                    <input
                      id="download-slug"
                      type="text"
                      value={form.slug}
                      onChange={e => handleSlugChange(e.target.value)}
                      placeholder="titulo-do-material"
                      className="w-full px-1.5 py-2 bg-transparent text-white text-sm placeholder:text-gray-600 outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={regenerateSlug}
                    disabled={!form.titulo.trim()}
                    className="px-3 py-2 rounded-lg border border-glass-border bg-white/[0.02] text-xs text-gray-300 hover:text-white hover:bg-white/5 transition-colors disabled:opacity-40 whitespace-nowrap"
                  >
                    Gerar do título
                  </button>
                </div>
                <p className="text-[11px] text-gray-500 mt-1">
                  Gerado automaticamente pelo título. {editingId
                    ? 'Alterar o slug quebra links já compartilhados.'
                    : 'Você pode ajustar antes de salvar; o link ficará disponível para qualquer visitante.'}
                </p>
              </div>

              <div className="md:col-span-2">
                <label className={labelClass} htmlFor="download-descricao">Descrição</label>
                <input
                  id="download-descricao"
                  type="text"
                  value={form.descricao}
                  onChange={e => setForm(f => ({ ...f, descricao: e.target.value }))}
                  placeholder="Breve descrição do conteúdo"
                  className={inputClass}
                />
              </div>

              <div className="md:col-span-2">
                <label className={labelClass} htmlFor="download-youtube">Link do YouTube</label>
                <input
                  id="download-youtube"
                  type="text"
                  value={form.youtube_url}
                  onChange={e => setForm(f => ({ ...f, youtube_url: e.target.value }))}
                  placeholder="https://youtube.com/watch?v=..."
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass} htmlFor="download-tipo">Tipo de entregável</label>
                <select
                  id="download-tipo"
                  value={form.deliverable_type}
                  onChange={e => setForm(f => ({ ...f, deliverable_type: e.target.value as 'link' | 'file' }))}
                  className={inputClass}
                >
                  <option value="link">Link externo (Google Drive)</option>
                  <option value="file">Download direto</option>
                </select>
              </div>

              <div>
                <label className={labelClass} htmlFor="download-ordem">Ordem</label>
                <input
                  id="download-ordem"
                  type="number"
                  value={form.ordem}
                  onChange={e => setForm(f => ({ ...f, ordem: parseInt(e.target.value) || 0 }))}
                  className={inputClass}
                />
              </div>

              <div className="md:col-span-2">
                <label className={labelClass} htmlFor="download-url">
                  {form.deliverable_type === 'link' ? 'URL do Google Drive' : 'URL do arquivo'}
                </label>
                <input
                  id="download-url"
                  type="text"
                  value={form.deliverable_url}
                  onChange={e => setForm(f => ({ ...f, deliverable_url: e.target.value }))}
                  placeholder={form.deliverable_type === 'link' ? 'https://drive.google.com/...' : 'https://...'}
                  className={inputClass}
                />
                <p className="text-[11px] text-gray-500 mt-1">
                  Este é o botão principal de download que já existe. Ele também aparece na página do material, junto com os links extras.
                </p>
              </div>

              {/* Prompts */}
              <div className="md:col-span-2 mt-2 pt-4 border-t border-glass-border">
                <div className="flex items-center justify-between gap-3 mb-1">
                  <div>
                    <h3 className="text-sm font-semibold text-white flex items-center gap-1.5">
                      <Terminal className="w-4 h-4 text-accent-lilac" />
                      Prompts em texto puro
                    </h3>
                    <p className="text-[11px] text-gray-500 mt-0.5">
                      Cada prompt aparece na página do material com botão de copiar e baixar .txt. A ordem de exibição é a ordem desta lista.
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
                  <p className="text-xs text-gray-600 mt-3">Nenhum prompt cadastrado. Clique em “Adicionar prompt”.</p>
                )}

                <div className="space-y-3 mt-3">
                  {form.prompts.map((p, index) => (
                    <div key={p.id} className="rounded-lg border border-glass-border bg-white/[0.02] p-3">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-[11px] uppercase tracking-wider text-gray-500 font-semibold">Prompt {index + 1}</span>
                        <div className="flex items-center gap-1">
                          <button type="button" className={smallBtn} onClick={() => movePrompt(index, -1)} disabled={index === 0} aria-label="Mover prompt para cima" title="Mover para cima">
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" className={smallBtn} onClick={() => movePrompt(index, 1)} disabled={index === form.prompts.length - 1} aria-label="Mover prompt para baixo" title="Mover para baixo">
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" className={`${smallBtn} hover:text-red-400 hover:bg-red-400/10`} onClick={() => removePrompt(p.id)} aria-label="Remover prompt" title="Remover prompt">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 gap-2">
                        <div>
                          <label className={labelClass} htmlFor={`prompt-titulo-${p.id}`}>Título do prompt</label>
                          <input
                            id={`prompt-titulo-${p.id}`}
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
                            <label className={labelClass} htmlFor={`prompt-texto-${p.id}`}>Texto do prompt (texto puro)</label>
                            <span className="text-[10px] text-gray-600">{charLength(p.conteudo)}/50000</span>
                          </div>
                          <textarea
                            id={`prompt-texto-${p.id}`}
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

              {/* Links extras */}
              <div className="md:col-span-2 mt-1 pt-4 border-t border-glass-border">
                <div className="flex items-center justify-between gap-3 mb-1">
                  <div>
                    <h3 className="text-sm font-semibold text-white flex items-center gap-1.5">
                      <ExternalLink className="w-4 h-4 text-accent-lilac" />
                      Links extras (ferramentas / recursos)
                    </h3>
                    <p className="text-[11px] text-gray-500 mt-0.5">
                      Aparecem na página do material no grupo “Ferramenta / link”, além do entregável principal.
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
                          <button type="button" className={smallBtn} onClick={() => moveLink(index, -1)} disabled={index === 0} aria-label="Mover link para cima" title="Mover para cima">
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" className={smallBtn} onClick={() => moveLink(index, 1)} disabled={index === form.links.length - 1} aria-label="Mover link para baixo" title="Mover para baixo">
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" className={`${smallBtn} hover:text-red-400 hover:bg-red-400/10`} onClick={() => removeLink(l.id)} aria-label="Remover link" title="Remover link">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-[1fr_1.4fr] gap-2">
                        <div>
                          <label className={labelClass} htmlFor={`link-titulo-${l.id}`}>Título (opcional)</label>
                          <input
                            id={`link-titulo-${l.id}`}
                            type="text"
                            value={l.titulo}
                            onChange={e => updateLink(l.id, { titulo: e.target.value })}
                            placeholder="Ex.: OpenCode"
                            maxLength={160}
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className={labelClass} htmlFor={`link-url-${l.id}`}>URL (http:// ou https://)</label>
                          <input
                            id={`link-url-${l.id}`}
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

            {formError && (
              <div role="alert" className="mt-4 p-3 rounded-lg border border-red-500/30 bg-red-500/10 text-red-300 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <div className="flex gap-2 mt-4">
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent-lilac text-white text-sm font-semibold hover:opacity-90 transition-all disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                {saving ? 'Salvando...' : 'Salvar'}
              </button>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                disabled={saving}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-gray-400 hover:text-white transition-all disabled:opacity-40"
              >
                <X className="w-4 h-4" /> Cancelar
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-accent-lilac" />
          </div>
        ) : (
          <div className="space-y-2">
            {items.map(item => (
              <div key={item.id} className="flex items-center gap-3 p-4 rounded-xl border border-glass-border bg-glass group flex-wrap">
                <div className="w-9 h-9 rounded-lg bg-accent-lilac/10 flex items-center justify-center flex-shrink-0">
                  <Download className="w-4 h-4 text-accent-lilac" />
                </div>
                <div className="flex-1 min-w-0">
                  <span className="text-sm font-medium text-white">{item.titulo}</span>
                  <p className="text-xs text-gray-500 mt-0.5 break-words">
                    {item.descricao && `${item.descricao} · `}
                    ordem: {item.ordem} · tipo: {item.deliverable_type === 'link' ? 'Google Drive' : 'Download direto'}
                    {' · '}
                    {(item.prompts?.length || 0)} prompt(s) · {(item.links?.length || 0)} link(s) extra
                  </p>
                  <p className="text-[11px] text-accent-cyan/80 mt-1 font-mono break-all max-w-full">
                    /#/materiais/{item.slug}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleCopyLink(item)}
                  className="flex items-center gap-1 text-xs text-gray-300 px-2.5 py-1 rounded-lg bg-white/5 border border-glass-border hover:border-accent-lilac/40 hover:text-white transition-colors flex-shrink-0"
                  title="Copiar link público desta página"
                >
                  {copiedId === item.id ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5 text-accent-lilac" />}
                  {copiedId === item.id ? 'Copiado!' : 'Copiar link'}
                </button>

                <span
                  className="flex items-center gap-1 text-xs text-gray-300 px-2.5 py-1 rounded-lg bg-white/5 border border-glass-border flex-shrink-0"
                  title="Cliques neste material"
                >
                  <MousePointerClick className="w-3.5 h-3.5 text-accent-lilac" />
                  {cliques[item.id] || 0}
                </span>

                <div className="flex gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-all">
                  <button type="button" onClick={() => openEdit(item)} aria-label={`Editar ${item.titulo}`} title="Editar" className="p-2 rounded-lg text-gray-600 hover:text-accent-lilac hover:bg-accent-lilac/10 transition-all">
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button type="button" onClick={() => handleDelete(item.id)} aria-label={`Deletar ${item.titulo}`} title="Deletar" className="p-2 rounded-lg text-gray-600 hover:text-red-400 hover:bg-red-400/10 transition-all">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
