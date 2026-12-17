export interface Channel {
  id: string
  titulo: string
  descricao: string
}

export interface ChannelItem {
  id: string
  title: string
  desc: string
}

export interface Mencao {
  perfilId: string
  apelido: string
  nome: string
}

export interface Message {
  id: string
  author: string
  avatar: string
  avatarColor: string
  badge: string
  text: string
  time: string
  perfilId?: string
  likesCount?: number
  likedByMe?: boolean
  // Reply/mentions (migration 003)
  replyTo?: {
    id: string
    author: string
    text: string
    perfilId?: string | null
  } | null
  mentions?: Mencao[]
}

export interface Perfil {
  id: string
  nome: string
  apelido?: string
  bio?: string
  avatar_url?: string
  cor_avatar: string
  cracha: string
  nivel: number
  xp: number
  tech_stack: string[]
  cargo: string
  criado_em: string
  atualizado_em: string
  origem?: string
  app_b_id?: string
  vinculado_app_b?: boolean
  pro?: boolean
}

export interface Voto {
  id: string
  perfil_id: string
  alvo_id: string
  tipo_alvo: 'thread' | 'comentario'
  valor: 1 | -1
}

export interface Conquista {
  id: string
  nome: string
  descricao: string
  icone: string
  tipo: string
  requisito: number
  ordem: number
  criado_em: string
}

export interface PerfilConquista {
  id: string
  perfil_id: string
  conquista_id: string
  criado_em: string
}

export interface Notificacao {
  id: string
  perfil_id: string
  tipo: string
  titulo: string
  conteudo: string
  lida: boolean
  link: string
  criado_em: string
}

export interface Thread {
  id: string
  titulo: string
  conteudo: string
  autor: string
  avatar: string
  cor_avatar: string
  perfil_id?: string
  upvotes: number
  num_comentarios: number
  tags: string[]
  criado_em: string
}

export interface Comentario {
  id: string
  thread_id: string
  perfil_id?: string
  autor: string
  avatar: string
  cor_avatar: string
  conteudo: string
  upvotes: number
  criado_em: string
  // Reply/mentions (migration 003)
  reply_to_comentario_id?: string | null
  replyTo?: {
    id: string
    autor: string
    conteudo: string
    perfil_id?: string | null
  } | null
  mentions?: Mencao[]
}

export interface DownloadPrompt {
  id: string
  titulo: string
  conteudo: string
}

export interface DownloadLink {
  id: string
  titulo: string
  url: string
}

export interface Download {
  id: string
  titulo: string
  descricao: string
  youtube_url: string
  deliverable_type: 'link' | 'file'
  deliverable_url: string
  ordem: number
  criado_em: string
  /** Identificador da página pública: /#/materiais/<slug> */
  slug: string
  /** Prompts em texto puro, exibidos/copiáveis na página do material */
  prompts: DownloadPrompt[]
  /** Links extras (ferramentas/recursos) da página do material */
  links: DownloadLink[]
}

export interface AcessoCurso {
  id: string
  perfil_id: string
  produto_id: string
  expira_em: string
  criado_em: string
}

export interface UserProfile {
  id: string
  name: string
  email: string
  avatar: string
  avatarColor: string
  badge: string
  bio: string
  techStack: string[]
  level: number
  xp: number
  xpToNext: number
}
