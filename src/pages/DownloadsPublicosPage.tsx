import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { DatabaseService } from '@/src/services/database';
import { Download, ExternalLink, Play, FileDown, Lock } from 'lucide-react';
import type { Download as DownloadType } from '@/types';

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

// Token definido em VITE_DOWNLOADS_SECRET. O link secreto é:
// /#/downloads-publicos?secret=SEU_TOKEN
const PUBLIC_SECRET = (import.meta.env.VITE_DOWNLOADS_SECRET as string | undefined) || '';

export default function DownloadsPublicosPage() {
  const [items, setItems] = useState<DownloadType[]>([]);
  const [loading, setLoading] = useState(true);
  const [playing, setPlaying] = useState<string | null>(null);
  const [authed, setAuthed] = useState(false);
  const location = useLocation();

  useEffect(() => {
    const urlParams = new URLSearchParams(location.search);
    const urlSecret = urlParams.get('secret') || '';
    const ok = !!PUBLIC_SECRET && urlSecret === PUBLIC_SECRET;
    setAuthed(ok);

    if (ok) {
      DatabaseService.getDownloads().then(data => {
        setItems(data);
        setLoading(false);
      });
    } else {
      setLoading(false);
    }
  }, [location.search]);

  const handleDeliverable = (item: DownloadType) => {
    if (!item.deliverable_url) return;
    DatabaseService.registrarCliqueDownload(item.id, item.titulo, 'publico');
    if (item.deliverable_type === 'link') {
      window.open(item.deliverable_url, '_blank', 'noopener');
    } else {
      const a = document.createElement('a');
      a.href = item.deliverable_url;
      a.download = '';
      a.target = '_blank';
      a.rel = 'noopener';
      a.click();
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-accent-lilac" />
      </div>
    );
  }

  if (!authed) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-8">
        <div className="w-12 h-12 rounded-xl bg-accent-lilac/10 flex items-center justify-center mb-4">
          <Lock className="w-6 h-6 text-accent-lilac" />
        </div>
        <h1 className="font-display text-2xl font-bold text-white mb-2">Link inválido</h1>
        <p className="text-gray-500 text-center max-w-md">
          Este link secreto não é válido. Use o link completo com o token correto para abrir a pasta de downloads.
        </p>
      </div>
    );
  }

  return (
    <div className="h-screen w-full overflow-y-auto bg-background">
      <div className="max-w-6xl mx-auto p-6">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-accent-cyan flex items-center justify-center">
            <Download className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-white">Downloads</h1>
            <p className="text-gray-500 text-sm">Materiais de apoio das aulas</p>
          </div>
        </div>

        {items.length === 0 && (
          <div className="text-center py-16">
            <Download className="w-12 h-12 text-gray-600 mx-auto mb-3" />
            <p className="text-gray-500">Nenhum material disponível ainda.</p>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {items.map(item => {
            const videoId = getYouTubeId(item.youtube_url);
            const isPlaying = playing === item.id;

            return (
              <div key={item.id} className="rounded-xl border border-glass-border bg-glass overflow-hidden flex flex-col">
                <div className="p-5 flex-1 flex flex-col">
                  <h2 className="font-display text-lg font-semibold text-white mb-1 line-clamp-2">{item.titulo}</h2>
                  {item.descricao && (
                    <p className="text-sm text-gray-400 mb-3 line-clamp-3">{item.descricao}</p>
                  )}

                  {videoId && (
                    <div className="mb-3 -mx-1">
                      {isPlaying ? (
                        <div className="relative rounded-lg overflow-hidden" style={{ paddingBottom: '56.25%' }}>
                          <iframe
                            src={`https://www.youtube.com/embed/${videoId}?autoplay=1`}
                            title={item.titulo}
                            className="absolute inset-0 w-full h-full"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                          />
                        </div>
                      ) : (
                        <button
                          onClick={() => setPlaying(item.id)}
                          className="relative w-full rounded-lg overflow-hidden group cursor-pointer"
                          style={{ paddingBottom: '56.25%' }}
                        >
                          <img
                            src={`https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`}
                            alt=""
                            className="absolute inset-0 w-full h-full object-cover"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
                            }}
                          />
                          <div className="absolute inset-0 flex items-center justify-center bg-black/30 group-hover:bg-black/20 transition-all">
                            <div className="w-12 h-12 rounded-full bg-accent-lilac/90 flex items-center justify-center group-hover:scale-110 transition-transform">
                              <Play className="w-5 h-5 text-white ml-0.5" />
                            </div>
                          </div>
                        </button>
                      )}
                    </div>
                  )}

                  <div className="mt-auto flex items-center justify-between gap-3 flex-wrap pt-3 border-t border-glass-border">
                    <p className="text-xs text-gray-500">
                      {item.deliverable_type === 'link' ? '📁 Google Drive / Mega' : '📦 Download direto'}
                    </p>
                    {item.deliverable_url && (
                      <button
                        onClick={() => handleDeliverable(item)}
                        className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-primary to-accent-cyan text-white text-sm font-semibold hover:opacity-90 transition-all"
                      >
                        {item.deliverable_type === 'link' ? (
                          <>
                            <ExternalLink className="w-4 h-4" />
                            Abrir link
                          </>
                        ) : (
                          <>
                            <FileDown className="w-4 h-4" />
                            Baixar arquivo
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
