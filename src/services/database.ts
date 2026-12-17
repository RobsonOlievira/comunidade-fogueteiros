import { supabase } from './supabaseClient';
import type { ChannelItem, Message, Download, DownloadPrompt, DownloadLink, AcessoCurso, Mencao } from '@/types';

/**
 * Gera o slug canônico a partir do título (mesma regra da função SQL
 * fogueteiros.slugify): sem acentos, minúsculo, apenas [a-z0-9-], máx. 120.
 */
export const slugifyMaterialTitle = (titulo: string): string => {
  const base = (titulo || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120)
    .replace(/-+$/g, '');
  return base || 'material';
};

const normalizePrompts = (raw: unknown): DownloadPrompt[] => {
  const list = typeof raw === 'string' ? (() => { try { return JSON.parse(raw); } catch { return []; } })() : raw;
  if (!Array.isArray(list)) return [];
  return list
    .filter((p): p is Record<string, unknown> => !!p && typeof p === 'object')
    .map((p, index) => ({
      id: typeof p.id === 'string' && p.id ? p.id : `prompt-${index + 1}`,
      titulo: typeof p.titulo === 'string' ? p.titulo : 'Prompt',
      conteudo: typeof p.conteudo === 'string' ? p.conteudo : '',
    }))
    .filter(p => p.conteudo.length > 0);
};

const normalizeLinks = (raw: unknown): DownloadLink[] => {
  const list = typeof raw === 'string' ? (() => { try { return JSON.parse(raw); } catch { return []; } })() : raw;
  if (!Array.isArray(list)) return [];
  return list
    .filter((l): l is Record<string, unknown> => !!l && typeof l === 'object')
    .map((l, index) => ({
      id: typeof l.id === 'string' && l.id ? l.id : `link-${index + 1}`,
      titulo: typeof l.titulo === 'string' ? l.titulo : '',
      url: typeof l.url === 'string' ? l.url : '',
    }))
    .filter(l => /^https?:\/\//i.test(l.url));
};

export type DownloadLookupResult =
  | { status: 'found'; data: Download }
  | { status: 'not_found' }
  | { status: 'error' };

export type DownloadSaveResult =
  | { ok: true }
  | { ok: false; code: 'SLUG_TAKEN' | 'FORBIDDEN' | 'UNKNOWN'; message: string };

const mapDownloadSaveError = (error: any): DownloadSaveResult => {
  const code = error?.code;
  const message = (error?.message || '').toLowerCase();
  if (code === '23505' || message.includes('downloads_slug_key') || message.includes('duplicate key')) {
    return { ok: false, code: 'SLUG_TAKEN', message: 'Este slug já está em uso por outro material.' };
  }
  if (code === '42501' || message.includes('row-level security') || message.includes('permission denied')) {
    return { ok: false, code: 'FORBIDDEN', message: 'Sem permissão para salvar este material.' };
  }
  return { ok: false, code: 'UNKNOWN', message: 'Não foi possível salvar o material. Tente novamente.' };
};

const normalizeDownload = (row: any): Download => ({
  id: row.id,
  titulo: row.titulo,
  descricao: row.descricao || '',
  youtube_url: row.youtube_url || '',
  deliverable_type: row.deliverable_type === 'file' ? 'file' : 'link',
  deliverable_url: row.deliverable_url || '',
  ordem: row.ordem ?? 0,
  criado_em: row.criado_em || '',
  slug: typeof row.slug === 'string' && row.slug ? row.slug : slugifyMaterialTitle(row.titulo || ''),
  prompts: normalizePrompts(row.prompts),
  links: normalizeLinks(row.links),
});

/**
 * Formata um timestamp relativo em pt-BR.
 * - mesmo dia     → "Hoje às HH:MM"
 * - dia anterior  → "Ontem às HH:MM"
 * - mesmo ano     → "DD/MM às HH:MM"
 * - outro ano     → "DD/MM/YY às HH:MM"
 *
 * Aceita Date, ISO string, ou null/undefined (cai no fallback de "agora").
 */
export const formatRelativeTime = (input?: string | Date | null): string => {
  const date = input ? new Date(input) : new Date();
  const now = new Date();

  const hh = date.getHours().toString().padStart(2, '0');
  const mm = date.getMinutes().toString().padStart(2, '0');

  const isSameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);

  if (isSameDay(date, now)) return `Hoje às ${hh}:${mm}`;
  if (isSameDay(date, yesterday)) return `Ontem às ${hh}:${mm}`;

  const dd = date.getDate().toString().padStart(2, '0');
  const mo = (date.getMonth() + 1).toString().padStart(2, '0');
  if (date.getFullYear() === now.getFullYear()) return `${dd}/${mo} às ${hh}:${mm}`;
  const yy = date.getFullYear().toString().slice(-2);
  return `${dd}/${mo}/${yy} às ${hh}:${mm}`;
};

// Mantido por retrocompatibilidade — usa a hora atual.
const formatTime = () => formatRelativeTime(new Date());

export const DatabaseService = {
  async getChannels(): Promise<ChannelItem[]> {
    const { data, error } = await supabase
      .from('canais')
      .select('id, titulo, descricao')
      .order('criado_em');

    if (error) {
      console.error('Erro ao buscar canais:', error);
      return [];
    }

    return (data || []).map(ch => ({ id: ch.id, title: ch.titulo, desc: ch.descricao }));
  },

  async getChannelMessages(channelId: string, perfilId?: string): Promise<Message[]> {
    const { data, error } = await supabase
      .from('mensagens')
      .select('*')
      .eq('canal_id', channelId)
      .order('criado_em', { ascending: true })
      .limit(200);

    if (error) {
      console.error('Erro ao buscar mensagens:', error);
      return [];
    }

    const rawMessages = (data || []) as Array<any>;

    // Hidrata replyTo em batch: 1 query pra buscar os alvos
    const replyIds = Array.from(
      new Set(
        rawMessages
          .map((m) => m.reply_to_mensagem_id)
          .filter((id): id is number | string => id != null),
      ),
    );
    let replyMap = new Map<string, { id: string; author: string; text: string; perfilId: string | null }>();
    if (replyIds.length > 0) {
      const { data: replyRows } = await supabase
        .from('mensagens')
        .select('id, autor, texto, perfil_id')
        .in('id', replyIds);
      replyMap = new Map(
        (replyRows || []).map((r) => [
          String(r.id),
          { id: String(r.id), author: r.autor, text: r.texto, perfilId: r.perfil_id },
        ]),
      );
    }

    const messages: Message[] = rawMessages.map((msg) => {
      const m: Message = {
        id: msg.id,
        author: msg.autor,
        avatar: msg.avatar,
        avatarColor: msg.cor_avatar,
        badge: msg.cracha,
        text: msg.texto,
        time: formatRelativeTime(msg.criado_em),
        perfilId: msg.perfil_id,
        likesCount: msg.likes_count || 0,
        mentions: Array.isArray(msg.mentions) ? (msg.mentions as Mencao[]) : [],
      };
      const replyId = msg.reply_to_mensagem_id;
      if (replyId != null && replyMap.has(String(replyId))) {
        m.replyTo = replyMap.get(String(replyId))!;
      }
      return m;
    });

    if (perfilId && messages.length > 0) {
      const msgIds = messages.map(m => String(m.id));
      const { data: likes } = await supabase
        .from('mensagens_likes')
        .select('mensagem_id')
        .in('mensagem_id', msgIds)
        .eq('perfil_id', perfilId);

      const likedIds = new Set((likes || []).map(l => String(l.mensagem_id)));
      messages.forEach(m => { m.likedByMe = likedIds.has(String(m.id)); });
    }

    return messages;
  },

  async getChannelDetails(channelId: string): Promise<ChannelItem | null> {
    const { data, error } = await supabase
      .from('canais')
      .select('id, titulo, descricao')
      .eq('id', channelId)
      .single();

    if (error || !data) return null;

    return { id: data.id, title: data.titulo, desc: data.descricao };
  },

  async sendMessage(channelId: string, message: Partial<Message>): Promise<Message | null> {
    const newMessage: Record<string, any> = {
      canal_id: channelId,
      autor: message.author || "Robson",
      avatar: message.avatar || "R",
      cor_avatar: message.avatarColor || "color-2",
      cracha: message.badge || "Criador",
      texto: message.text,
      horario: message.time || formatTime()
    };
    if (message.perfilId) newMessage.perfil_id = message.perfilId;
    if (message.replyTo?.id) {
      newMessage.reply_to_mensagem_id = message.replyTo.id;
    }
    if (message.mentions && message.mentions.length > 0) {
      newMessage.mentions = message.mentions;
    }

    const { data, error } = await supabase
      .from('mensagens')
      .insert(newMessage)
      .select()
      .single();

    if (error) {
      console.error('Erro ao enviar mensagem:', error);
      return null;
    }

    return {
      id: data.id,
      author: data.autor,
      avatar: data.avatar,
      avatarColor: data.cor_avatar,
      badge: data.cracha,
      text: data.texto,
      time: data.horario,
      perfilId: data.perfil_id,
      likesCount: 0,
      replyTo: message.replyTo || null,
      mentions: message.mentions || [],
    };
  },

  async likeMessage(mensagemId: string, perfilId: string): Promise<boolean> {
    const { error } = await supabase
      .from('mensagens_likes')
      .insert({ mensagem_id: mensagemId, perfil_id: perfilId });

    if (error && error.code !== '23505') {
      console.error('Erro ao curtir mensagem:', error);
      return false;
    }
    return true;
  },

  async unlikeMessage(mensagemId: string, perfilId: string): Promise<boolean> {
    const { error } = await supabase
      .from('mensagens_likes')
      .delete()
      .eq('mensagem_id', mensagemId)
      .eq('perfil_id', perfilId);

    if (error) {
      console.error('Erro ao descurtir mensagem:', error);
      return false;
    }
    return true;
  },

  async deleteMessage(mensagemId: string): Promise<boolean> {
    const { error } = await supabase
      .from('mensagens')
      .delete()
      .eq('id', mensagemId);

    if (error) {
      console.error('Erro ao deletar mensagem:', error);
      return false;
    }
    return true;
  },

  async getAllChannels(): Promise<any[]> {
    const { data, error } = await supabase
      .from('canais')
      .select('*')
      .order('ordem', { ascending: true });

    if (error) {
      console.error('Erro ao buscar todos os canais:', error);
      return [];
    }
    return data || [];
  },

  async createChannel(channel: { id: string; titulo: string; descricao: string; categoria: string; icone?: string; ordem?: number; pro_only?: boolean }): Promise<boolean> {
    const { error } = await supabase
      .from('canais')
      .insert({
        id: channel.id,
        titulo: channel.titulo,
        descricao: channel.descricao,
        categoria: channel.categoria || 'conversas',
        icone: channel.icone || 'hash',
        ordem: channel.ordem || 0,
        pro_only: channel.pro_only || false,
      });

    if (error) {
      console.error('Erro ao criar canal:', error);
      return false;
    }
    return true;
  },

  async updateChannel(id: string, updates: Partial<{ titulo: string; descricao: string; categoria: string; icone: string; ordem: number; pro_only: boolean }>): Promise<boolean> {
    const { error } = await supabase
      .from('canais')
      .update(updates)
      .eq('id', id);

    if (error) {
      console.error('Erro ao atualizar canal:', error);
      return false;
    }
    return true;
  },

  async deleteChannel(id: string): Promise<boolean> {
    const { error } = await supabase
      .from('canais')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('Erro ao deletar canal:', error);
      return false;
    }
    return true;
  },

  async getDownloads(): Promise<Download[]> {
    const { data, error } = await supabase
      .from('downloads')
      .select('*')
      .order('ordem', { ascending: true });

    if (error) {
      console.error('Erro ao buscar downloads:', error);
      return [];
    }
    return (data || []).map(normalizeDownload);
  },

  async getDownloadBySlug(slug: string): Promise<DownloadLookupResult> {
    const normalized = (slug || '').trim().toLowerCase();
    if (!normalized || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(normalized) || normalized.length > 120) {
      return { status: 'not_found' };
    }
    try {
      const { data, error } = await supabase
        .from('downloads')
        .select('*')
        .eq('slug', normalized)
        .maybeSingle();

      if (error) {
        console.error('Erro ao buscar material por slug:', error);
        return { status: 'error' };
      }
      if (!data) return { status: 'not_found' };
      return { status: 'found', data: normalizeDownload(data) };
    } catch (error) {
      // Falha de rede/offline pode rejeitar o fetch em vez de retornar { error }.
      console.error('Falha de rede ao buscar material por slug:', error);
      return { status: 'error' };
    }
  },

  async createDownload(item: Omit<Download, 'id' | 'criado_em'>): Promise<DownloadSaveResult> {
    const { error } = await supabase
      .from('downloads')
      .insert(item);

    if (error) {
      console.error('Erro ao criar download:', error);
      return mapDownloadSaveError(error);
    }
    return { ok: true };
  },

  async updateDownload(id: string, updates: Partial<Omit<Download, 'id' | 'criado_em'>>): Promise<DownloadSaveResult> {
    const { error } = await supabase
      .from('downloads')
      .update(updates)
      .eq('id', id);

    if (error) {
      console.error('Erro ao atualizar download:', error);
      return mapDownloadSaveError(error);
    }
    return { ok: true };
  },

  async deleteDownload(id: string): Promise<boolean> {
    const { error } = await supabase
      .from('downloads')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('Erro ao deletar download:', error);
      return false;
    }
    return true;
  },

  async registrarCliqueDownload(
    downloadId: string,
    titulo: string,
    origem: 'publico' | 'app' | 'preview' | 'pagina',
  ): Promise<void> {
    const { error } = await supabase
      .from('download_cliques')
      .insert({ download_id: downloadId, titulo, origem });

    if (error) {
      // Silencioso: nunca deve quebrar o clique do usuário.
      console.error('Erro ao registrar clique de download:', error);
    }
  },

  async getCliquesPorDownload(): Promise<Record<string, number>> {
    const { data, error } = await supabase
      .from('download_cliques')
      .select('download_id');

    if (error) {
      console.error('Erro ao buscar cliques de download:', error);
      return {};
    }

    return (data || []).reduce<Record<string, number>>((acc, row: any) => {
      const id = row.download_id as string;
      acc[id] = (acc[id] || 0) + 1;
      return acc;
    }, {});
  },

  async getAcessoCurso(perfilId: string, produtoId: string): Promise<AcessoCurso | null> {
    const { data, error } = await supabase
      .from('acessos_cursos')
      .select('*')
      .eq('perfil_id', perfilId)
      .eq('produto_id', produtoId)
      .gte('expira_em', new Date().toISOString())
      .order('expira_em', { ascending: false })
      .limit(1)
      .single();

    if (error) return null;
    return data;
  },

  async isAlunoAtivo(perfilId: string): Promise<boolean> {
    const { count, error } = await supabase
      .from('acessos_cursos')
      .select('*', { count: 'exact', head: true })
      .eq('perfil_id', perfilId)
      .gte('expira_em', new Date().toISOString());

    if (error) return false;
    return (count || 0) > 0;
  },

  // Returns every active access (not expired) for a profile, so the
  // Courses page can show "ENTRAR NO CURSO" for ones the user owns.
  async getAllAcessosAtivos(perfilId: string): Promise<{ produto_id: string }[]> {
    const { data, error } = await supabase
      .from('acessos_cursos')
      .select('produto_id')
      .eq('perfil_id', perfilId)
      .gte('expira_em', new Date().toISOString());
    if (error) return [];
    return (data || []) as { produto_id: string }[];
  },

  async grantAcesso(perfilId: string, produtoId: string, expiraEm: string): Promise<boolean> {
    const { error } = await supabase
      .from('acessos_cursos')
      .insert({ perfil_id: perfilId, produto_id: produtoId, expira_em: expiraEm });

    if (error) {
      console.error('Erro ao conceder acesso:', error);
      return false;
    }
    return true;
  },

};
