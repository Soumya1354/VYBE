import React, { useState } from 'react';
import { Music2, Plus, Settings, Trash2 } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';

interface SpotifyItem {
  id: string;
  title: string;
  subtitle: string;
  embedUrl: string;
  isCustom?: boolean;
}

const DEFAULT_PLAYLISTS: SpotifyItem[] = [
  {
    id: 'lofi',
    title: 'Lo-Fi Beats',
    subtitle: 'Chill & Study',
    embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DWWQRwui0ExPn?utm_source=generator&theme=0',
  },
  {
    id: 'today-top',
    title: "Today's Top Hits",
    subtitle: 'Global Pop',
    embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DXcBWIGoYBM5M?utm_source=generator&theme=0',
  },
  {
    id: 'chill',
    title: 'Chill Hits',
    subtitle: 'Relaxed Vibes',
    embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DX4WYpdgoIcn6?utm_source=generator&theme=0',
  },
  {
    id: 'bollywood',
    title: 'Hot Hits Hindi',
    subtitle: 'Bollywood Mix',
    embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DX0XUfTFmNBRM?utm_source=generator&theme=0',
  },
  {
    id: 'coding',
    title: 'Deep Focus',
    subtitle: 'Coding & Work',
    embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DWZeKCadgRdKQ?utm_source=generator&theme=0',
  },
  {
    id: 'workout',
    title: 'Beast Mode',
    subtitle: 'Workout Energy',
    embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DX76Wlfdnj7AP?utm_source=generator&theme=0',
  },
];

function toSpotifyEmbedUrl(raw: string): string | null {
  try {
    const trimmed = raw.trim();
    // Support spotify:playlist:... URIs
    if (trimmed.startsWith('spotify:')) {
      const parts = trimmed.split(':');
      if (parts.length >= 3 && ['track', 'album', 'playlist', 'artist', 'episode', 'show'].includes(parts[1])) {
        return `https://open.spotify.com/embed/${parts[1]}/${parts[2]}?utm_source=generator&theme=0`;
      }
      return null;
    }
    const url = new URL(trimmed);
    if (!url.hostname.includes('spotify.com')) return null;
    const match = url.pathname.match(/\/(track|album|playlist|artist|episode|show)\/([A-Za-z0-9]+)/);
    if (!match) return null;
    return `https://open.spotify.com/embed/${match[1]}/${match[2]}?utm_source=generator&theme=0`;
  } catch {
    return null;
  }
}

const CUSTOM_KEY = 'vybe_spotify_saved';

export const SpotifyPage: React.FC = () => {
  const { setView, toast } = useAppStore();
  const [customList, setCustomList] = useState<SpotifyItem[]>(() => {
    try {
      const saved = localStorage.getItem(CUSTOM_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [active, setActive] = useState<SpotifyItem>(DEFAULT_PLAYLISTS[0]);
  const [linkInput, setLinkInput] = useState('');
  const [labelInput, setLabelInput] = useState('');

  const addLink = (e: React.FormEvent) => {
    e.preventDefault();
    const embedUrl = toSpotifyEmbedUrl(linkInput);
    if (!embedUrl) {
      toast('Invalid Spotify link', 'Paste a track, album, or playlist URL from Spotify.', 'error');
      return;
    }
    const item: SpotifyItem = {
      id: `custom-${Date.now()}`,
      title: labelInput.trim() || 'Saved Spotify Link',
      subtitle: 'Custom',
      embedUrl,
      isCustom: true,
    };
    const next = [item, ...customList];
    setCustomList(next);
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(next));
    setActive(item);
    setLinkInput('');
    setLabelInput('');
    toast('Added to Spotify player!', undefined, 'success');
  };

  const removeCustom = (id: string) => {
    const next = customList.filter((x) => x.id !== id);
    setCustomList(next);
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(next));
    if (active.id === id) setActive(DEFAULT_PLAYLISTS[0]);
  };

  const allItems = [...customList, ...DEFAULT_PLAYLISTS];

  return (
    <div className="mx-auto max-w-3xl pb-10">
      <header className="vybe-header-3d sticky top-0 z-10 flex h-16 items-center justify-between border-b border-vybe bg-header px-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1DB954] text-black">
            <Music2 className="h-4.5 w-4.5" />
          </span>
          <h1 className="text-xl font-bold text-[var(--vybe-text)]">Spotify</h1>
        </div>
        <button
          onClick={() => setView('settings')}
          className="rounded-full p-2 text-muted hover:bg-[var(--vybe-hover)] md:hidden"
          title="Settings"
        >
          <Settings className="h-5 w-5" />
        </button>
      </header>

      <div className="space-y-5 p-4">
        {/* Official Spotify Embed Player */}
        <div className="overflow-hidden rounded-2xl border border-vybe bg-[#121212] shadow-xl">
          <iframe
            key={active.embedUrl}
            src={active.embedUrl}
            width="100%"
            height="352"
            frameBorder="0"
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            loading="lazy"
            title={active.title}
            className="block w-full"
          />
        </div>

        <p className="text-center text-[11px] text-subtle">
          Play previews directly here, or sign in to Spotify in your browser for full-length tracks.
        </p>

        {/* Paste any Spotify URL */}
        <form
          onSubmit={addLink}
          className="space-y-2.5 rounded-2xl border border-vybe bg-header/50 p-3.5"
        >
          <p className="text-xs font-semibold text-[var(--vybe-text)]">
            Play any Spotify song, album, or playlist
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              value={labelInput}
              onChange={(e) => setLabelInput(e.target.value)}
              placeholder="Name (optional)"
              className="vybe-input rounded-xl px-3 py-2 text-sm sm:w-36"
            />
            <input
              required
              value={linkInput}
              onChange={(e) => setLinkInput(e.target.value)}
              placeholder="Paste https://open.spotify.com/track/..."
              className="vybe-input min-w-0 flex-1 rounded-xl px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="inline-flex shrink-0 items-center justify-center gap-1 rounded-xl bg-[#1DB954] px-4 py-2 text-sm font-semibold text-black transition hover:brightness-110"
            >
              <Plus className="h-4 w-4" /> Play
            </button>
          </div>
        </form>

        {/* Playlist Picker */}
        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-subtle">
            Playlists
          </h2>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {allItems.map((item) => {
              const selected = active.id === item.id;
              return (
                <div
                  key={item.id}
                  className={`relative flex items-center justify-between gap-2 rounded-xl border p-3 transition ${
                    selected
                      ? 'border-[#1DB954] bg-[#1DB954]/12'
                      : 'border-vybe bg-header/40 hover:bg-[var(--vybe-hover)]'
                  }`}
                >
                  <button
                    onClick={() => setActive(item)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-sm font-semibold text-[var(--vybe-text)]">
                      {item.title}
                    </p>
                    <p className="truncate text-[11px] text-subtle">{item.subtitle}</p>
                  </button>
                  {item.isCustom && (
                    <button
                      onClick={() => removeCustom(item.id)}
                      className="rounded-full p-1 text-subtle hover:text-[#f15c6d]"
                      title="Remove"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
