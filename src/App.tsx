import React, { useEffect } from 'react';
import { HashRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/src/context/AuthContext';
import { ThemeProvider } from '@/src/context/ThemeContext';
import { Analytics } from '@/src/services/analytics';
import MainLayout from '@/src/components/MainLayout';
import AdminLayout from '@/src/components/AdminLayout';
import AdminRoute from '@/src/components/AdminRoute';
import Login from '@/src/pages/Login';
import Register from '@/src/pages/Register';
import ChatPage from '@/src/pages/ChatPage';
import Feed from '@/src/pages/Feed';
import ThreadPage from '@/src/pages/ThreadPage';
import NewThread from '@/src/pages/NewThread';
import Profile from '@/src/pages/Profile';
import AdminDashboard from '@/src/pages/admin/AdminDashboard';
import AdminUsers from '@/src/pages/admin/AdminUsers';
import AdminContent from '@/src/pages/admin/AdminContent';
import AdminCourses from '@/src/pages/admin/AdminCourses';
import AdminChannels from '@/src/pages/admin/AdminChannels';
import AdminDownloads from '@/src/pages/admin/AdminDownloads';
import DownloadsPage from '@/src/pages/DownloadsPage';
import CoursesPage from '@/src/pages/CoursesPage';
import CourseDetailPage from '@/src/pages/CourseDetailPage';
import OnboardingModal from '@/src/components/OnboardingModal';
import DownloadsPreviewPage from '@/src/pages/DownloadsPreviewPage';
import DownloadsPublicosPage from '@/src/pages/DownloadsPublicosPage';
import MaterialPublicPage from '@/src/pages/MaterialPublicPage';
import PrivacyPage from '@/src/pages/PrivacyPage';
import TermsPage from '@/src/pages/TermsPage';
import InstallPrompt from '@/src/components/InstallPrompt';
import { adsAllowedOnPath } from '@/src/config/adsense';
import { isAdsenseActive } from '@/src/services/adsenseLoader';

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('[PWA] SW registration failed:', err)
    })
  })
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (import.meta.env.DEV) console.log(`[ProtectedRoute] render loading=${loading} user=${!!user} path=${location.pathname} hash=${location.hash}`);
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-accent-lilac" />
      </div>
    );
  }
  if (!user) {
    // Persist the intended destination so Login/Register can return there
    // after the user finishes creating their account. HashRouter means the
    // route lives in the URL fragment, so we save the hash (e.g. '#/labs')
    // and strip the leading '#' to get the hash router path.
    const intended = location.hash ? location.hash.replace(/^#/, '') : location.pathname;
    try { sessionStorage.setItem('cf_auth_redirect', intended); } catch {}
    return <Navigate to="/login" replace state={{ from: intended }} />;
  }
  return <>{children}</>;
}

// Lê o destino pós-autenticação guardado por ProtectedRoute / cadastro inline,
// aceitando apenas caminhos internos do HashRouter (evita open redirect).
function peekSafeAuthRedirect(): string | null {
  // Somente sessionStorage: é por aba, sobrevive ao redirect OAuth da mesma
  // aba e não vaza destino para logins posteriores em outras abas.
  let raw: string | null = null;
  try { raw = sessionStorage.getItem('cf_auth_redirect'); } catch {}
  if (!raw) return null;
  let target = raw.trim();
  if (target.startsWith('#')) target = target.slice(1);
  if (!target.startsWith('/') || target.startsWith('//') || target.startsWith('/\\')) return null;
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(target)) return null;
  return target;
}

function clearAuthRedirect() {
  try { sessionStorage.removeItem('cf_auth_redirect'); } catch {}
  try { localStorage.removeItem('cf_auth_redirect'); } catch {}
}

/**
 * Resolve o retorno após OAuth (Google volta sempre para a raiz) e após
 * magic link aberto numa rota pública: se houver destino interno salvo,
 * volta para ele; senão mantém o comportamento antigo de ir para /labs.
 */
function PostAuthRedirect() {
  const [target] = React.useState<string | null>(() => peekSafeAuthRedirect());
  React.useEffect(() => { clearAuthRedirect(); }, []);
  const finalPath = target && target !== '/' ? target : '/labs';
  return <Navigate to={finalPath} replace />;
}

function AppRoutes() {
  const { user, loading, phase, phaseMessage } = useAuth();
  const location = useLocation();
  const renderCountRef = React.useRef(0);
  renderCountRef.current += 1;
  const renderCount = renderCountRef.current;

  // We no longer block the app shell while getSession() resolves: the
  // AuthProvider now flips loading=false immediately, so this 'stuck'
  // overlay is no longer reachable. Kept as a safety net for the
  // initial mount (it can still fire before the useEffect runs).
  const [stuck, setStuck] = React.useState(false);
  React.useEffect(() => {
    if (!loading) { setStuck(false); return; }
    const t = setTimeout(() => setStuck(true), 30000);
    return () => clearTimeout(t);
  }, [loading]);

  useEffect(() => {
    if (import.meta.env.DEV) console.log(`[AppRoutes] render #${renderCount} path=${location.pathname} loading=${loading} user=${!!user}`);
    Analytics.pageView(location.pathname, document.title);
  }, [location.pathname, loading, user]);

  // AdSense: ao sair de uma pagina com anuncio para login/cadastro/qualquer
  // tela sem conteudo, recarrega a pagina. Sem recarregar, o script do
  // AdSense (e o Auto ads da conta) continua ativo no SPA e pode injetar
  // anuncio na tela de login — exatamente a violacao "anuncios em telas sem
  // conteudo do editor". Carga limpa de /login nao carrega o script.
  const prevPathRef = React.useRef(location.pathname);
  React.useEffect(() => {
    const prev = prevPathRef.current;
    prevPathRef.current = location.pathname;
    if (
      prev !== location.pathname &&
      isAdsenseActive() &&
      adsAllowedOnPath(prev) &&
      !adsAllowedOnPath(location.pathname)
    ) {
      window.location.reload();
    }
  }, [location.pathname]);

  if (import.meta.env.DEV && renderCount > 30) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-red-950 p-4">
        <div className="max-w-2xl text-white">
          <h1 className="text-2xl font-bold mb-3">🔴 Loop detectado ({renderCount} renders)</h1>
          <p className="mb-2">O AppRoutes renderizou mais de 30 vezes. Causa provável:</p>
          <ul className="list-disc pl-6 mb-3 text-sm space-y-1">
            <li>useEffect que muda state em loop</li>
            <li>setState em render direto</li>
            <li>Listener sem cleanup que re-monta</li>
          </ul>
          <p className="text-xs text-gray-300 mb-3">Abra o DevTools → Console pra ver os logs com prefixo [AppRoutes], [Auth], [ChatPage] etc.</p>
          <button onClick={() => window.location.reload()} className="px-4 py-2 bg-white text-red-950 rounded font-semibold">Recarregar página</button>
        </div>
      </div>
    );
  }

  if (loading && stuck) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-red-950 p-4">
        <div className="max-w-md text-center text-white">
          <div className="text-5xl mb-3">⏱️</div>
          <h1 className="text-xl font-bold mb-2">Carregamento travado</h1>
          <p className="text-sm text-gray-300 mb-4">
            O app não conseguiu restaurar sua sessão em 10s. Isso geralmente é causado por:
          </p>
          <ul className="text-xs text-left text-gray-300 mb-4 space-y-1 list-disc pl-6">
            <li>AdBlock bloqueando supabase.co/auth</li>
            <li>Token expirado no localStorage</li>
            <li>Problema de rede</li>
          </ul>
          <div className="flex gap-2 justify-center">
            <button
              onClick={() => {
                localStorage.clear();
                sessionStorage.clear();
                window.location.reload();
              }}
              className="px-4 py-2 bg-white text-red-950 rounded font-semibold text-sm"
            >
              Limpar cache e recarregar
            </button>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-white/10 text-white rounded font-semibold text-sm"
            >
              Tentar de novo
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <AuthSplash
        phase={phase}
        phaseMessage={phaseMessage}
        renderCount={renderCount}
        location={location}
        stuck={stuck}
      />
    );
  }

  return (
    <>
      {import.meta.env.DEV && (
        <div className="fixed bottom-2 right-2 z-[9999] px-2 py-1 bg-black/80 text-white text-[10px] rounded font-mono pointer-events-none">
          render #{renderCount} • {location.pathname} • {user ? 'logged' : 'anon'}
        </div>
      )}
      <Routes>
        <Route path="/login" element={user ? <PostAuthRedirect /> : <Login />} />
        <Route path="/registrar" element={user ? <PostAuthRedirect /> : <Register />} />
        <Route path="/materiais/:slug" element={<MaterialPublicPage />} />
        <Route path="/materiais" element={<DownloadsPreviewPage />} />
        <Route path="/materiais-gratis" element={<DownloadsPreviewPage />} />
        <Route path="/downloads-preview" element={<DownloadsPreviewPage />} />
        <Route path="/downloads-publicos" element={<DownloadsPublicosPage />} />
        <Route path="/privacidade" element={<PrivacyPage />} />
        <Route path="/termos" element={<TermsPage />} />
        <Route element={<ProtectedRoute><MainLayout /></ProtectedRoute>}>
          <Route path="/labs" element={<ChatPage />} />
          <Route path="/labs/:channelId" element={<ChatPage />} />
          <Route path="/feed" element={<Feed />} />
          <Route path="/thread/:id" element={<ThreadPage />} />
          <Route path="/nova-thread" element={<NewThread />} />
          <Route path="/cursos" element={<CoursesPage />} />
          <Route path="/cursos/:id" element={<CourseDetailPage />} />
          <Route path="/downloads" element={<DownloadsPage />} />
          <Route path="/perfil" element={<Profile />} />
        </Route>
        <Route element={<ProtectedRoute><AdminRoute><AdminLayout /></AdminRoute></ProtectedRoute>}>
          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="/admin/usuarios" element={<AdminUsers />} />
          <Route path="/admin/cursos" element={<AdminCourses />} />
          <Route path="/admin/conteudo" element={<AdminContent />} />
          <Route path="/admin/canais" element={<AdminChannels />} />
          <Route path="/admin/downloads" element={<AdminDownloads />} />
        </Route>
        <Route path="*" element={
          // Se o usuário está logado, resolve o retorno pós-auth (Google/login)
          // ou vai pra /labs. Se está carregando, mostra splash curto. Se é
          // visitante, cai em /materiais — página pública com conteúdo — em vez
          // da tela de login (tela sem conteúdo editorial, que o AdSense não permite monetizar).
          loading
            ? <AuthSplash phase={phase} phaseMessage={phaseMessage} />
            : user ? <PostAuthRedirect /> : <Navigate to="/materiais" replace />
        } />
      </Routes>
    </>
  );
}

// Catch-all route: while the auth session is being resolved, show a
// brief splash. This prevents the user from bouncing through /login
// (then back to the intended page) when the magic-link session is
// restored in the background.
function AuthSplash({
  phase = 'session',
  phaseMessage = 'Verificando sessão…',
  renderCount,
  location,
  stuck = false,
}: {
  phase?: 'session' | 'profile' | 'ready' | 'error';
  phaseMessage?: string;
  renderCount?: number;
  location?: { pathname: string };
  stuck?: boolean;
}) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background gap-3">
      <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-accent-lilac" />
      <p className="text-xs text-gray-500">{phaseMessage}</p>
      {import.meta.env.DEV && renderCount !== undefined && location && (
        <div className="fixed bottom-2 right-2 z-[9999] px-2 py-1 bg-black/80 text-white text-[10px] rounded font-mono pointer-events-none">
          render #{renderCount} • {location.pathname} • phase={phase}{stuck ? ' • STUCK' : ''}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <HashRouter>
          <AppRoutes />
        </HashRouter>
        <OnboardingModal />
        <InstallPrompt />
      </AuthProvider>
    </ThemeProvider>
  );
}
