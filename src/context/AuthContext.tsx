import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase, getSessionFromStorage } from '@/src/services/supabaseClient';
import { consumeAuthTokenHashFromUrl } from '@/src/services/authConfirm';
import { Analytics } from '@/src/services/analytics';

const APP_B_CHECK_URL = 'https://ghdpmlmescgdhvrdqfiz.supabase.co/functions/v1/check-student-status'
const SITE_URL = typeof window !== 'undefined' ? window.location.origin : ''

interface AppBStatus {
  isStudent: boolean
  appBUserId?: string
  name?: string
  subscriptionStatus?: string
  acessoLiberado?: boolean
  meusCursos?: string[]
  dataExpiracao?: string
}

interface User {
  id: string;
  email: string;
  name: string;
  avatar: string;
  avatarUrl?: string;
  apelido?: string;
  needsOnboarding: boolean;
}

// Fases do loading. 'session' = restaurando token, 'profile' = carregando
// perfil do user, 'ready' = tudo carregado, 'error' = timeout/falha.
type LoadingPhase = 'session' | 'profile' | 'ready' | 'error';

interface AuthContextType {
  user: User | null;
  // Mantemos `loading: true` enquanto não temos certeza se há user logado
  // ou não. Isso é o que o App.tsx usa pra decidir se mostra splash ou
  // rotas. Diferente do que era antes: agora `loading` vira false assim
  // que a SESSION resolve (com ou sem user), e o profile carrega em
  // background sem bloquear o app shell.
  loading: boolean;
  // Fase granular pra mostrar feedback textual no splash.
  phase: LoadingPhase;
  phaseMessage: string;
  cargo: string | null;
  cargoLoaded: boolean;
  isPro: boolean;
  appBStatus: AppBStatus | null;
  needsOnboarding: boolean;
  signInWithMagicLink: (email: string, origem?: string) => Promise<string | null>;
  signInWithGoogle: (origem?: string) => Promise<void>;
  completeOnboarding: (apelido: string, whatsapp: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  // Permite ao usuário forçar "ir pra tela de login" se o app travou.
  resetAuth: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  phase: 'session',
  phaseMessage: 'Iniciando...',
  cargo: null,
  cargoLoaded: false,
  isPro: false,
  appBStatus: null,
  needsOnboarding: false,
  signInWithMagicLink: async () => null,
  signInWithGoogle: async () => {},
  completeOnboarding: async () => null,
  signOut: async () => {},
  resetAuth: async () => {},
});

const checkAppBStudent = async (email: string, accessToken: string): Promise<AppBStatus | null> => {
  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 10000)

    const res = await fetch(APP_B_CHECK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ email }),
      signal: controller.signal,
    })
    clearTimeout(timeout)

    if (!res.ok) return null
    return await res.json() as AppBStatus
  } catch (err) {
    console.error('[Auth] App B check error:', err)
    return null
  }
}

const syncAppBToProfile = async (userId: string, status: AppBStatus) => {
  if (!status.isStudent) return
  await supabase.from('perfis').update({
    app_b_id: status.appBUserId,
    vinculado_app_b: true,
    origem: 'app_b',
    pro: true,
  }).eq('id', userId)
}

const ensurePerfil = async (sessionUser: any, origem: string = 'organico'): Promise<{ needsOnboarding: boolean; apelido?: string }> => {
  try {
    const { id, email, user_metadata } = sessionUser;
    const metaName: string =
      user_metadata?.full_name || user_metadata?.name || email?.split('@')[0] || 'Membro';
    const avatarUrl: string = user_metadata?.avatar_url || user_metadata?.picture || '';
    const metaApelido: string | undefined = user_metadata?.preferred_username || user_metadata?.user_name;

    const pendingRaw = localStorage.getItem('cf_pending_cadastro');
    const pending = pendingRaw ? (() => { try { return JSON.parse(pendingRaw); } catch { return null; } })() : null;
    const emailNorm = (email || '').trim().toLowerCase();
    const pendingEmail = typeof pending?.email === 'string' ? pending.email.trim().toLowerCase() : '';
    const createdAtRaw = pending?.createdAt;
    const pendingCreatedAt = typeof createdAtRaw === 'number'
      ? createdAtRaw
      : (typeof createdAtRaw === 'string' ? Date.parse(createdAtRaw) : NaN);
    const nowMs = Date.now();
    const PENDING_TTL_MS = 24 * 60 * 60 * 1000;
    // Válido somente com createdAt presente, numérico/parseável, não futuro
    // (tolerância de 5 min) e com idade <= 24h. Pending antigo de /registrar
    // ou com data inválida é descartado.
    const pendingFresh = Number.isFinite(pendingCreatedAt)
      && pendingCreatedAt <= nowMs + 5 * 60 * 1000
      && nowMs - pendingCreatedAt <= PENDING_TTL_MS;
    const pendingInvalid = !!pendingRaw && (!pending || !pendingFresh);
    if (pendingInvalid) {
      try { localStorage.removeItem('cf_pending_cadastro'); } catch {}
      try { sessionStorage.removeItem('cf_pending_cadastro_marker'); } catch {}
    }
    // Aplica o cadastro pendente somente quando o e-mail confere (inclusive
    // quando o link mágico é aberto em outra aba, onde não há marker de sessão).
    const effectivePending = pending && pendingFresh && pendingEmail === emailNorm ? pending : null;
    const isPendingForThisUser = !!effectivePending;

    const { data: existing, error: selectError } = await supabase
      .from('perfis')
      .select('id, apelido, telefone, tech_stack, avatar_url, app_b_id, origem_cadastro')
      .eq('id', id)
      .maybeSingle();

    if (selectError) {
      console.error('[Auth] erro select perfil:', selectError.message);
      return { needsOnboarding: true };
    }

    if (!existing) {
      let baseApelido = (effectivePending?.username || metaApelido || email?.split('@')[0] || metaName.split(' ')[0] || 'membro')
        .toString()
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '')
        .slice(0, 20) || 'membro';

      let apelido = baseApelido;
      let suffix = 0;
      while (suffix < 100) {
        const { data: dup } = await supabase
          .from('perfis')
          .select('id')
          .eq('apelido', apelido)
          .neq('id', id)
          .maybeSingle();
        if (!dup) break;
        suffix += 1;
        apelido = `${baseApelido}${suffix}`;
      }

      const fullName = effectivePending?.name || metaName;
      const telefone = effectivePending?.phone || '';
      const techStack = effectivePending?.interests || [];

      const { error: insertError } = await supabase.from('perfis').insert({
        id,
        nome: fullName,
        email: email || '',
        apelido,
        telefone,
        cargo: 'membro',
        xp: 0,
        nivel: 1,
        cor_avatar: 'color-4',
        cracha: '',
        bio: '',
        avatar_url: avatarUrl,
        tech_stack: techStack,
        origem_cadastro: origem,
        criado_em: new Date().toISOString(),
        atualizado_em: new Date().toISOString(),
      });

      if (insertError) {
        const isDuplicate = insertError.code === '23505'
          || /duplicate|already exists|já existe/i.test(insertError.message || '');
        if (isDuplicate) {
          // Pode ter sido criado em concorrência (ex.: outro listener/aba).
          const { data: refreshed } = await supabase
            .from('perfis')
            .select('id, apelido, telefone')
            .eq('id', id)
            .maybeSingle();
          if (refreshed) {
            if (isPendingForThisUser) {
              try { localStorage.removeItem('cf_pending_cadastro'); } catch {}
              try { sessionStorage.removeItem('cf_pending_cadastro_marker'); } catch {}
            }
            const refreshedApelido = refreshed.apelido || apelido;
            return {
              needsOnboarding: !refreshedApelido?.trim() || !refreshed.telefone?.trim(),
              apelido: refreshedApelido || undefined,
            };
          }
        }
        // Mantém o pending para recuperação (OnboardingModal/upsert em completeOnboarding).
        console.error('[Auth] Erro ao criar perfil:', insertError.message);
        return { needsOnboarding: true };
      }

      if (isPendingForThisUser) {
        try { localStorage.removeItem('cf_pending_cadastro'); } catch {}
        try { sessionStorage.removeItem('cf_pending_cadastro_marker'); } catch {}
      }

      return { needsOnboarding: !telefone, apelido };
    }

    if (isPendingForThisUser && effectivePending) {
      const updates: any = { atualizado_em: new Date().toISOString() };
      if (!existing.apelido && effectivePending.username) updates.apelido = effectivePending.username;
      if (!existing.telefone && effectivePending.phone) updates.telefone = effectivePending.phone;
      if ((!existing.tech_stack || existing.tech_stack.length === 0) && effectivePending.interests?.length) {
        updates.tech_stack = effectivePending.interests;
      }
      if (Object.keys(updates).length > 1) {
        try {
          const { error: pendingUpdateError } = await supabase
            .from('perfis')
            .update(updates)
            .eq('id', id);
          if (!pendingUpdateError) {
            if (updates.apelido) existing.apelido = updates.apelido;
            if (updates.telefone) existing.telefone = updates.telefone;
            if (updates.tech_stack) existing.tech_stack = updates.tech_stack;
            try { localStorage.removeItem('cf_pending_cadastro'); } catch {}
            try { sessionStorage.removeItem('cf_pending_cadastro_marker'); } catch {}
          } else {
            console.warn('[Auth] pending update falhou:', pendingUpdateError.message);
          }
        } catch (e: any) {
          console.warn('[Auth] pending update falhou:', e?.message);
        }
      } else {
        try { localStorage.removeItem('cf_pending_cadastro'); } catch {}
        try { sessionStorage.removeItem('cf_pending_cadastro_marker'); } catch {}
      }
    }

    // If the perfil already exists but is missing the Google avatar
    // (because the user logged in with email/magic-link first and the
    // avatar was never persisted), backfill it from user_metadata.
    // Fire-and-forget pra não travar o caminho de "user já tem cadastro".
    if (existing && !existing.avatar_url && avatarUrl) {
      supabase
        .from('perfis')
        .update({ avatar_url: avatarUrl, atualizado_em: new Date().toISOString() })
        .eq('id', id)
        .then(
          () => { /* ok */ },
          (e: any) => console.warn('[Auth] avatar backfill falhou (não-bloqueante):', e?.message),
        );
    }

    const needsOnboarding = !existing.apelido?.trim() || !existing.telefone?.trim();
    return { needsOnboarding, apelido: existing.apelido };
  } catch (err) {
    console.error('[Auth] ensurePerfil falhou:', err);
    return { needsOnboarding: true };
  }
};

const buildUser = (sessionUser: any, apelido?: string, needsOnboarding = false): User => ({
  id: sessionUser.id,
  email: sessionUser.email || '',
  name:
    sessionUser.user_metadata?.full_name ||
    sessionUser.user_metadata?.name ||
    sessionUser.email?.split('@')[0] ||
    'Membro',
  avatar:
    sessionUser.user_metadata?.avatar_url ||
    sessionUser.user_metadata?.picture ||
    '',
  avatarUrl:
    sessionUser.user_metadata?.avatar_url ||
    sessionUser.user_metadata?.picture ||
    '',
  apelido,
  needsOnboarding,
});

const PHASE_MESSAGES: Record<LoadingPhase, string> = {
  session: 'Verificando sessão...',
  profile: 'Carregando perfil...',
  ready: 'Pronto',
  error: 'Não foi possível carregar o app',
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [phase, setPhase] = useState<LoadingPhase>('session');
  const [phaseMessage, setPhaseMessage] = useState<string>(PHASE_MESSAGES.session);
  const [cargo, setCargo] = useState<string | null>(null);
  const [cargoLoaded, setCargoLoaded] = useState(false);
  const [isPro, setIsPro] = useState(false);
  const [appBStatus, setAppBStatus] = useState<AppBStatus | null>(null);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);

  // Helper pra mudar fase + log com timestamp (debug-friendly).
  const setPhaseAndLog = (next: LoadingPhase, extra?: string) => {
    const t = Date.now();
    setPhase(next);
    setPhaseMessage(PHASE_MESSAGES[next]);
    if (import.meta.env.DEV) {
      console.log(`[Auth] phase=${next} t=${t}${extra ? ' ' + extra : ''}`);
    }
  };

  const fetchPerfil = (userId: string) => {
    if (import.meta.env.DEV) console.log(`[Auth] fetchPerfil start userId=${userId.slice(0,8)}`);
    supabase
      .from('perfis')
      .select('cargo, pro, avatar_url')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data }) => {
        if (import.meta.env.DEV) console.log(`[Auth] fetchPerfil done cargo=${data?.cargo} avatar=${!!data?.avatar_url}`);
        setCargo(data?.cargo || null);
        setIsPro(data?.pro === true);
        setCargoLoaded(true);
        if (data?.avatar_url) {
          setUser(prev => {
            if (!prev || prev.avatarUrl === data.avatar_url) return prev;
            if (import.meta.env.DEV) console.log(`[Auth] fetchPerfil updating avatarUrl`);
            return { ...prev, avatarUrl: data.avatar_url };
          });
        }
      })
      .catch((err) => {
        if (import.meta.env.DEV) console.log(`[Auth] fetchPerfil ERROR`, err);
        setCargo(null);
        setIsPro(false);
        setCargoLoaded(true);
      });
  };

  const userIdRef = React.useRef<string | null>(null);
  const userDataRef = React.useRef<{ email: string; name: string; avatarUrl: string; apelido?: string; needsOnboarding: boolean } | null>(null);
  const perfilFetchedRef = React.useRef<string | null>(null);
  const applyCountRef = React.useRef(0);

  // Wrapper com timeout duro. Importante: nunca trava pra sempre.
  const withTimeout = <T,>(promise: Promise<T>, ms: number, label: string): Promise<T> => {
    return Promise.race([
      promise,
      new Promise<T>((_, reject) =>
        setTimeout(() => reject(new Error(`${label} timeout (${ms}ms)`)), ms)
      ),
    ]);
  };

  const applyUser = async (sessionUser: any, checkStudent: boolean, accessToken?: string) => {
    applyCountRef.current += 1;
    const cid = applyCountRef.current;
    if (import.meta.env.DEV) console.log(`[Auth] applyUser #${cid} id=${sessionUser.id?.slice(0,8)}`);

    if (userIdRef.current === sessionUser.id) {
      if (import.meta.env.DEV) console.log(`[Auth] applyUser #${cid} SKIP (same user.id)`);
      return;
    }
    userIdRef.current = sessionUser.id;

    // Vamos para fase 'profile' — temos o user, agora carregamos o perfil
    setPhaseAndLog('profile', `applyUser #${cid} ensurePerfil start`);

    const { needsOnboarding: need, apelido } = await ensurePerfil(sessionUser);
    const metaName =
      sessionUser.user_metadata?.full_name ||
      sessionUser.user_metadata?.name ||
      sessionUser.email?.split('@')[0] ||
      'Membro';
    const metaAvatar =
      sessionUser.user_metadata?.avatar_url ||
      sessionUser.user_metadata?.picture ||
      '';

    const lastData = userDataRef.current;
    if (
      lastData &&
      lastData.email === (sessionUser.email || '') &&
      lastData.name === metaName &&
      lastData.avatarUrl === metaAvatar &&
      lastData.apelido === apelido &&
      lastData.needsOnboarding === need
    ) {
      return;
    }
    userDataRef.current = {
      email: sessionUser.email || '',
      name: metaName,
      avatarUrl: metaAvatar,
      apelido,
      needsOnboarding: need,
    };

    setUser(buildUser(sessionUser, apelido, need));
    setNeedsOnboarding(need);

    if (perfilFetchedRef.current !== sessionUser.id) {
      perfilFetchedRef.current = sessionUser.id;
      if (import.meta.env.DEV) console.log(`[Auth] applyUser #${cid} calling fetchPerfil`);
      fetchPerfil(sessionUser.id);
    } else {
      if (import.meta.env.DEV) console.log(`[Auth] applyUser #${cid} SKIP fetchPerfil (already fetched)`);
    }

    // Fire-and-forget: check student status in background so it never
    // blocks the auth initialization. The user sees the app immediately.
    if (checkStudent && accessToken) {
      checkAppBStudent(sessionUser.email || '', accessToken).then((status) => {
        if (status?.isStudent) {
          syncAppBToProfile(sessionUser.id, status);
          setAppBStatus(status);
        }
      });
    }
  };

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      const start = Date.now();
      setPhaseAndLog('session', 'init start');

      try {
        // Antes de ler a sessão: se a URL traz um `token_hash` (link do
        // e-mail de boas-vindas), fecha o login via verifyOtp. Isso só
        // acontece no clique do link — em qualquer outro boot retorna na
        // hora. Precisa vir ANTES de getSessionFromStorage porque é o
        // verifyOtp que grava a sessão no storage.
        await consumeAuthTokenHashFromUrl();

        // Lê normalmente a sessão persistida no localStorage (rápido).
        let session = getSessionFromStorage();

        // Callback PKCE (Google OAuth / link mágico): o auth-js troca o `code`
        // de forma assíncrona via detectSessionInUrl. Sem aguardar aqui, o app
        // libera a rota raiz como anônimo e cai em /materiais antes do SIGNED_IN,
        // perdendo o destino salvo para o PostAuthRedirect.
        const callbackUrl = `${window.location.search || ''}${window.location.hash || ''}`;
        const hasPkceCallback = /[?&#](code|error|error_description|error_code)=/.test(callbackUrl);
        if (!session?.user && hasPkceCallback) {
          try {
            const { data, error } = await withTimeout(supabase.auth.getSession(), 12000, 'getSession(PKCE)');
            if (error) console.warn('[Auth] getSession callback error:', error.message);
            if (data?.session?.user) {
              session = {
                access_token: data.session.access_token,
                refresh_token: data.session.refresh_token,
                user: data.session.user,
              };
            }
          } catch (e: any) {
            console.warn('[Auth] aguardar sessão do callback PKCE falhou:', e?.message);
          }
        }
        if (cancelled) return;
        if (import.meta.env.DEV) {
          console.log(`[Auth] getSession resolved in ${Date.now() - start}ms hasUser=${!!session?.user}`);
        }

        if (session?.user) {
          // IMPORTANTE: liberamos o app shell IMEDIATAMENTE porque temos
          // user válido na session. O perfil completo carrega em
          // background. Isso elimina o "loading de 25s".
          const minimalUser = buildUser(session.user, undefined, false);
          if (cancelled) return;
          setUser(minimalUser);
          setLoading(false); // ← app shell já pode renderizar
          if (import.meta.env.DEV) {
            console.log(`[Auth] session phase done in ${Date.now() - start}ms, releasing shell, fetching profile in background`);
          }

          // Agora carrega o perfil completo em background, sem bloquear.
          // Safety fallback: se applyUser travar por >10s (RLS, rede, lock),
          // fechamos a modal por segurança para não bloquear o usuário.
          let safetyTimer: ReturnType<typeof setTimeout> | undefined;
          safetyTimer = setTimeout(() => {
            console.warn('[Auth] applyUser safety fallback triggered — forcing modal closed');
            setNeedsOnboarding(false);
          }, 10000);

          applyUser(session.user, true, session.access_token)
            .then(() => { if (safetyTimer) clearTimeout(safetyTimer); })
            .catch((e) => {
              console.warn('[Auth] applyUser background failed:', e?.message);
              setNeedsOnboarding(false);
              if (safetyTimer) clearTimeout(safetyTimer);
            })
            .finally(() => {
              if (!cancelled) setPhaseAndLog('ready');
            });
        } else {
          // Sem sessão, vai pra tela de login
          if (import.meta.env.DEV) {
            console.log(`[Auth] no session, going to login in ${Date.now() - start}ms`);
          }
          setLoading(false);
          setPhaseAndLog('ready');
        }
      } catch (err: any) {
        console.warn('[Auth] init falhou:', err?.message);
        if (cancelled) return;
        // Se getSession deu timeout (5s), assumimos logged out e liberamos
        // o app shell. O SIGNED_IN event (se vier) vai popular depois.
        setLoading(false);
        setPhaseAndLog('ready', 'init error → assuming logged out');
      }
    };

    init();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (cancelled) return;
      if (import.meta.env.DEV) console.log(`[Auth] onAuthStateChange event=${event} hasUser=${!!session?.user}`);

      if (session?.user) {
        if (event === 'SIGNED_IN') {
          const isNewUser = !!session.user.created_at &&
            (Date.now() - new Date(session.user.created_at).getTime() < 60_000);
          const provider = (session.user.app_metadata?.provider as string) || 'email';
          const method: 'google' | 'magic_link' = provider === 'google' ? 'google' : 'magic_link';
          const origem = sessionStorage.getItem('cf_origem_cadastro') || undefined;
          if (isNewUser) Analytics.signUp(method, origem);
          else Analytics.login(method, origem);
          sessionStorage.removeItem('cf_origem_cadastro');

          supabase
            .from('perfis')
            .update({ ultimo_acesso_em: new Date().toISOString() })
            .eq('id', session.user.id)
            .then(() => {});

          // Mesmo princípio: libera shell IMEDIATAMENTE se ainda não
          // temos user, e carrega perfil em background.
          if (!userIdRef.current) {
            setUser(buildUser(session.user, undefined, false));
            setLoading(false);
          }

          try {
            await withTimeout(
              applyUser(session.user, true, session.access_token),
              8000,
              'applyUser(SIGNED_IN)'
            );
          } catch (e: any) {
            console.warn('[Auth] SIGNED_IN applyUser failed/timed out:', e?.message);
            // Fallback de segurança: se applyUser falhou por timeout/error,
            // fechamos a modal mesmo sem ter confirmado o perfil.
            // O cenário "perfil existe mas está bloqueado por timeout" é pior
            // que "mostrar comunidade sem perfil completo" — o usuário pode
            // preencher o perfil depois na página de perfil.
            setNeedsOnboarding(false);
          } finally {
            if (!cancelled) setPhaseAndLog('ready');
          }
        } else if (event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') {
          // INITIAL_SESSION duplica o getSession; não precisa rodar de novo.
          // TOKEN_REFRESHED não precisa re-apply.
          if (event === 'INITIAL_SESSION' && !userIdRef.current) {
            try {
              await withTimeout(
                applyUser(session.user, event === 'INITIAL_SESSION', session.access_token),
                8000,
                'applyUser(INITIAL_SESSION)'
              );
            } catch (e: any) {
              console.warn('[Auth] applyUser failed/timed out:', e?.message);
              // Fallback de segurança: fecha a modal se applyUser não conseguiu
              // rodar (evita modal travada permanentemente por timeout de rede/RLS)
              setNeedsOnboarding(false);
            } finally {
              if (!cancelled) setPhaseAndLog('ready');
            }
          }
        } else if (event === 'USER_UPDATED') {
          try {
            await withTimeout(
              applyUser(session.user, false, session.access_token),
              8000,
              'applyUser(USER_UPDATED)'
            );
          } catch (e: any) {
            console.warn('[Auth] USER_UPDATED applyUser failed/timed out:', e?.message);
          }
        }
      } else {
        if (userIdRef.current !== null) {
          userIdRef.current = null;
          userDataRef.current = null;
          perfilFetchedRef.current = null;
          setUser(null);
          setCargo(null);
          setCargoLoaded(true);
          setNeedsOnboarding(false);
          setAppBStatus(null);
        }
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  const signInWithMagicLink = async (email: string, origem: string = 'organico'): Promise<string | null> => {
    const emailNorm = (email || '').trim().toLowerCase();
    sessionStorage.setItem('cf_origem_cadastro', origem);
    sessionStorage.setItem('cf_pending_cadastro_marker', '1');
    // If the user was redirected here from a protected page, send the magic
    // link back to that page after they click it in their email.
    const redirectHash = (() => {
      try {
        const target = sessionStorage.getItem('cf_auth_redirect');
        return target ? target.replace(/^#/, '') : '';
      } catch { return ''; }
    })();

    // Link gerado pelo PRÓPRIO cliente (signInWithOtp): o auth-js gera o
    // code_challenge, guarda o verifier no storage e envia code_challenge no
    // corpo da request, então o link do email fecha o fluxo PKCE no retorno.
    // (A edge function welcome-with-magic-link usa admin.generateLink, que
    // gera link implicit-style — incompatível com o flowType pkce.)
    const { error } = await supabase.auth.signInWithOtp({
      email: emailNorm,
      options: {
        emailRedirectTo: SITE_URL + (SITE_URL.endsWith('/') ? '' : '/') + (redirectHash ? '#' + redirectHash : ''),
      },
    });

    return error?.message || null;
  };

  const signInWithGoogle = async (origem: string = 'organico') => {
    sessionStorage.setItem('cf_origem_cadastro', origem);
    // The Google OAuth provider strips the URL fragment, so passing '#/labs'
    // in redirectTo would silently drop the path. Instead, we always send
    // users back to the SPA root and let Login.tsx / Register.tsx's existing
    // `cf_auth_redirect` useEffect (which reads sessionStorage on mount)
    // navigate to the originally requested page after the session is set.
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: SITE_URL + (SITE_URL.endsWith('/') ? '' : '/') },
    });
  };

  const completeOnboarding = async (apelido: string, whatsapp: string): Promise<string | null> => {
    if (!user) return 'Não autenticado';

    const cleanApelido = apelido.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (cleanApelido.length < 3) return 'Nome de usuário deve ter pelo menos 3 caracteres';

    const cleanPhone = whatsapp.replace(/\D/g, '');
    if (cleanPhone.length < 10) return 'WhatsApp inválido';

    const { data: dup } = await supabase
      .from('perfis')
      .select('id')
      .eq('apelido', cleanApelido)
      .neq('id', user.id)
      .maybeSingle();
    if (dup) return 'Este nome de usuário já está em uso';

    const nowIso = new Date().toISOString();
    const { data: updatedRows, error } = await supabase
      .from('perfis')
      .update({
        apelido: cleanApelido,
        telefone: cleanPhone,
        atualizado_em: nowIso,
      })
      .eq('id', user.id)
      .select('id');

    if (error) return error.message;

    if (!updatedRows || updatedRows.length === 0) {
      // O perfil pode não existir (ex.: insert anterior falhou por rede/RLS).
      // Cria o perfil mínimo em vez de fechar o onboarding sem linha em perfis.
      const { error: insertError } = await supabase.from('perfis').insert({
        id: user.id,
        nome: user.name || (user.email ? user.email.split('@')[0] : 'Membro'),
        email: (user.email || '').trim().toLowerCase(),
        apelido: cleanApelido,
        telefone: cleanPhone,
        cargo: 'membro',
        xp: 0,
        nivel: 1,
        cor_avatar: 'color-4',
        cracha: '',
        bio: '',
        avatar_url: user.avatarUrl || '',
        tech_stack: [],
        origem_cadastro: 'organico',
        criado_em: nowIso,
        atualizado_em: nowIso,
      });
      if (insertError) return insertError.message;
    }

    // Consome o pending somente se pertencer a este e-mail.
    try {
      const rawPending = localStorage.getItem('cf_pending_cadastro');
      if (rawPending) {
        const parsedPending = JSON.parse(rawPending);
        if ((parsedPending?.email || '').trim().toLowerCase() === (user.email || '').trim().toLowerCase()) {
          localStorage.removeItem('cf_pending_cadastro');
          sessionStorage.removeItem('cf_pending_cadastro_marker');
        }
      }
    } catch { /* storage indisponível: não bloqueia */ }

    const wasGoogle = user?.avatarUrl?.includes('googleusercontent.com') || user?.avatarUrl?.includes('google');
    Analytics.onboardingComplete(wasGoogle ? 'google' : 'magic_link');

    setUser({ ...user, apelido: cleanApelido, needsOnboarding: false });
    setNeedsOnboarding(false);
    return null;
  };

  const signOut = async () => {
    if (needsOnboarding) {
      console.warn('[Auth] signOut bloqueado: complete o cadastro primeiro');
      return;
    }
    try {
      await supabase.auth.signOut();
    } catch {}
    try { sessionStorage.removeItem('cf_auth_redirect'); } catch {}
    try { localStorage.removeItem('cf_auth_redirect'); } catch {}
    Analytics.logout();
    setUser(null);
    setCargo(null);
    setCargoLoaded(false);
    setAppBStatus(null);
    setNeedsOnboarding(false);
  };

  // Botão "tentar de novo" do splash de erro
  const resetAuth = async () => {
    setPhaseAndLog('session', 'resetAuth');
    try { await supabase.auth.signOut(); } catch {}
    setUser(null);
    setCargo(null);
    setCargoLoaded(false);
    setLoading(true);
    // Re-init
    setTimeout(() => window.location.reload(), 100);
  };

  return (
    <AuthContext.Provider value={{
      user, loading, phase, phaseMessage, cargo, cargoLoaded, isPro, appBStatus, needsOnboarding,
      signInWithMagicLink, signInWithGoogle, completeOnboarding, signOut, resetAuth
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
