import React, { useMemo, useState } from 'react';
import { Clock, Search, X } from 'lucide-react';

interface EmojiCategory {
  id: string;
  icon: string;
  label: string;
  emojis: string[];
}

const CATEGORIES: EmojiCategory[] = [
  {
    id: 'smileys',
    icon: '😀',
    label: 'Smileys',
    emojis: [
      '😀','😃','😄','😁','😆','😅','🤣','😂','🙂','🙃','🫠','😉','😊','😇',
      '🥰','😍','🤩','😘','😗','☺️','😚','😙','🥲','😋','😛','😜','🤪','😝',
      '🤑','🤗','🤭','🫢','🫣','🤫','🤔','🫡','🤐','🤨','😐','😑','😶','🫥',
      '😏','😒','🙄','😬','😮‍💨','🤥','🫨','😌','😔','😪','🤤','😴','😷','🤒',
      '🤕','🤢','🤮','🤧','🥵','🥶','🥴','😵','😵‍💫','🤯','🤠','🥳','🥸','😎',
      '🤓','🧐','😕','🫤','😟','🙁','☹️','😮','😯','😲','😳','🥺','🥹','😦',
      '😧','😨','😰','😥','😢','😭','😱','😖','😣','😞','😓','😩','😫','🥱',
      '😤','😡','😠','🤬','😈','👿','💀','☠️','💩','🤡','👹','👺','👻','👽',
      '👾','🤖','😺','😸','😹','😻','😼','😽','🙀','😿','😾',
    ],
  },
  {
    id: 'gestures',
    icon: '👋',
    label: 'People & Hands',
    emojis: [
      '👋','🤚','🖐️','✋','🖖','🫱','🫲','🫳','🫴','👌','🤌','🤏','✌️','🤞',
      '🫰','🤟','🤘','🤙','👈','👉','👆','🖕','👇','☝️','🫵','👍','👎','✊',
      '👊','🤛','🤜','👏','🙌','🫶','👐','🤲','🤝','🙏','✍️','💅','🤳','💪',
      '🦾','👂','👃','🧠','🫀','🫁','🦷','👀','👁️','👅','👄','🫦','👶','🧒',
      '👦','👧','🧑','👱','👨','👩','🧓','👴','👵','🙍','🙅','🙆','💁','🙋',
      '🤷','🤦','🙇','💃','🕺','🧑‍💻','👨‍🎓','👩‍🎓','👮','🕵️','🦸','🧙','🧚','👑',
    ],
  },
  {
    id: 'hearts',
    icon: '❤️',
    label: 'Hearts & Love',
    emojis: [
      '❤️','🧡','💛','💚','💙','💜','🖤','🤍','🤎','🩷','🩵','🩶','💔','❤️‍🔥',
      '❤️‍🩹','❣️','💕','💞','💓','💗','💖','💘','💝','💟','💌','💋','💯','💢',
      '💥','💫','💦','💨','🕳️','💬','👁️‍🗨️','🗨️','🗯️','💭','💤','✨','🌟','⭐',
    ],
  },
  {
    id: 'animals',
    icon: '🐶',
    label: 'Animals & Nature',
    emojis: [
      '🐶','🐱','🐭','🐹','🐰','🦊','🐻','🐼','🐻‍❄️','🐨','🐯','🦁','🐮','🐷',
      '🐸','🐵','🙈','🙉','🙊','🐔','🐧','🐦','🐤','🦆','🦅','🦉','🦇','🐺',
      '🐗','🐴','🦄','🐝','🪱','🐛','🦋','🐌','🐞','🐜','🦟','🐢','🐍','🦎',
      '🦖','🦕','🐙','🦑','🦐','🦞','🦀','🐡','🐠','🐟','🐬','🐳','🦈','🐊',
      '🌸','💐','🌷','🌹','🌺','🌻','🌼','🌱','🌲','🌳','🌴','🌵','🍁','🍂',
      '🍀','🌈','☀️','🌤️','⛅','🌧️','⛈️','❄️','☃️','⛄','🔥','💧','🌊','🌙',
    ],
  },
  {
    id: 'food',
    icon: '🍕',
    label: 'Food & Drink',
    emojis: [
      '🍏','🍎','🍐','🍊','🍋','🍌','🍉','🍇','🍓','🫐','🍈','🍒','🍑','🥭',
      '🍍','🥥','🥝','🍅','🥑','🥦','🥬','🥒','🌶️','🌽','🥕','🧄','🧅','🥔',
      '🍞','🥐','🥖','🥨','🥯','🥞','🧇','🧀','🍗','🍖','🌭','🍔','🍟','🍕',
      '🥪','🌮','🌯','🥗','🍜','🍝','🍣','🍱','🍛','🍚','🍙','🍦','🍧','🍨',
      '🍩','🍪','🎂','🍰','🧁','🥧','🍫','🍬','🍭','☕','🍵','🧋','🥤','🧃',
      '🍺','🍻','🥂','🍷','🍸','🍹',
    ],
  },
  {
    id: 'activities',
    icon: '🎮',
    label: 'Activities',
    emojis: [
      '⚽','🏀','🏈','⚾','🥎','🎾','🏐','🏉','🥏','🎱','🏓','🏸','🏒','🏏',
      '⛳','🏹','🎣','🥊','🥋','🛹','🛼','🎿','🏂','🏋️','🤸','🏆','🥇','🥈',
      '🥉','🏅','🎖️','🎫','🎟️','🎪','🎭','🎨','🎬','🎤','🎧','🎼','🎹','🥁',
      '🎷','🎺','🎸','🎻','🎲','♟️','🎯','🎳','🎮','🎰','🧩','🎉','🎊','🎁',
    ],
  },
  {
    id: 'travel',
    icon: '🚀',
    label: 'Travel & Places',
    emojis: [
      '🚗','🚕','🚙','🚌','🚎','🏎️','🚓','🚑','🚒','🚐','🚚','🚜','🛵','🚲',
      '🛴','🚂','🚆','🚇','🚊','✈️','🛫','🛬','🚀','🛸','🚁','⛵','🚤','🛳️',
      '⚓','⛽','🚧','🚦','🏠','🏡','🏢','🏣','🏥','🏦','🏨','🏫','🏛️','⛪',
      '🕌','🛕','🗼','🗽','🗿','🌅','🌄','🌠','🎇','🎆','🌇','🌆','🏙️','🌃',
      '🌉','🌌','🗺️','🧭','🌍','🌎','🌏',
    ],
  },
  {
    id: 'objects',
    icon: '💻',
    label: 'Objects',
    emojis: [
      '⌚','📱','📲','💻','⌨️','🖥️','🖨️','🖱️','💾','💿','📷','📸','📹','🎥',
      '📞','☎️','📺','📻','⏰','⏱️','⌛','🔋','🔌','💡','🔦','🕯️','💸','💵',
      '💳','💎','⚖️','🔧','🔨','🛠️','⚙️','🔐','🔒','🔓','🔑','🗝️','🛡️','⚔️',
      '📦','📫','✏️','✒️','📝','📁','📂','📅','📆','📊','📈','📉','📋','📌',
      '📍','📎','✂️','📚','📖','🔖','🏷️','🔔','🎵','🎶','🔊','📢',
    ],
  },
  {
    id: 'symbols',
    icon: '✅',
    label: 'Symbols & Flags',
    emojis: [
      '✅','☑️','✔️','❌','❎','➕','➖','➗','✖️','♾️','💲','💱','™️','©️','®️',
      '‼️','⁉️','❓','❔','❕','❗','⚠️','⛔','🚫','🔞','♻️','✳️','❇️','🔰',
      '▶️','⏸️','⏹️','⏭️','⏮️','🔀','🔁','🔂','🔄','⬆️','⬇️','⬅️','➡️','↗️',
      '↘️','↙️','↖️','↕️','↔️','🇮🇳','🇺🇸','🇬🇧','🇨🇦','🇦🇺','🇯🇵','🇰🇷','🇩🇪','🇫🇷',
      '🇧🇷','🇮🇹','🇪🇸','🇷🇺','🇨🇳','🇸🇬','🇦🇪','🏳️','🏴','🏁',
    ],
  },
];

// Lightweight search keyword tags for popular emojis
const KEYWORDS: Record<string, string> = {
  '😀': 'happy smile grin', '😂': 'laugh cry funny lol', '🤣': 'rofl laugh funny',
  '😍': 'love heart eyes', '🥰': 'love cute', '😎': 'cool sunglasses',
  '😭': 'cry sad tears', '😡': 'angry mad', '🤔': 'think hmm',
  '👍': 'thumbs up ok good yes', '👎': 'thumbs down bad no', '🙏': 'please thanks pray namaste',
  '❤️': 'heart love red', '🔥': 'fire hot lit', '🎉': 'party celebrate',
  '✨': 'sparkle magic star', '❄️': 'snow winter cold', '☕': 'coffee chai tea',
  '🍕': 'pizza food', '🎮': 'game play', '🚀': 'rocket launch space',
  '💻': 'laptop code computer', '🎵': 'music song', '✅': 'check done yes',
  '🇮🇳': 'india flag', '🇺🇸': 'usa america flag', '💯': '100 hundred perfect',
  '👑': 'crown king queen', '💀': 'skull dead', '🎂': 'cake birthday',
};

const RECENT_KEY = 'vybe_recent_emojis';

export const EmojiPicker: React.FC<{
  onSelect: (emoji: string) => void;
  onClose?: () => void;
}> = ({ onSelect, onClose }) => {
  const [activeCat, setActiveCat] = useState('smileys');
  const [query, setQuery] = useState('');
  const [recent, setRecent] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(RECENT_KEY);
      return saved ? JSON.parse(saved) : ['😂', '❤️', '👍', '🔥', '🙏', '✨', '🎉', '😎'];
    } catch {
      return ['😂', '❤️', '👍', '🔥'];
    }
  });

  const handlePick = (emoji: string) => {
    onSelect(emoji);
    setRecent((prev) => {
      const next = [emoji, ...prev.filter((e) => e !== emoji)].slice(0, 16);
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const allEmojis = useMemo(() => CATEGORIES.flatMap((c) => c.emojis), []);

  const displayed = useMemo(() => {
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      return allEmojis.filter((e) => {
        const kw = KEYWORDS[e] || '';
        return kw.includes(q) || e === q;
      });
    }
    if (activeCat === 'recent') return recent;
    return CATEGORIES.find((c) => c.id === activeCat)?.emojis || [];
  }, [activeCat, query, recent, allEmojis]);

  return (
    <div className="border-t border-vybe bg-panel">
      {/* Search bar */}
      <div className="flex items-center gap-2 border-b border-vybe px-3 py-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-subtle" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search emojis (e.g. love, fire, india, lol)…"
            className="vybe-input w-full rounded-lg py-1.5 pl-8 pr-2 text-xs"
          />
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-subtle hover:text-[var(--vybe-text)]"
            aria-label="Close emoji picker"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Category tabs */}
      {!query && (
        <div className="flex items-center gap-0.5 overflow-x-auto border-b border-vybe px-2 py-1">
          <button
            type="button"
            onClick={() => setActiveCat('recent')}
            className={`shrink-0 rounded-lg px-2 py-1 text-sm ${
              activeCat === 'recent' ? 'bg-accent-soft text-[var(--vybe-accent)]' : 'text-subtle'
            }`}
            title="Recent"
          >
            <Clock className="h-4 w-4" />
          </button>
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setActiveCat(c.id)}
              className={`shrink-0 rounded-lg px-2 py-1 text-base transition ${
                activeCat === c.id ? 'bg-accent-soft' : 'opacity-70 hover:opacity-100'
              }`}
              title={c.label}
            >
              {c.icon}
            </button>
          ))}
        </div>
      )}

      {/* Emoji grid */}
      <div className="grid max-h-52 grid-cols-8 gap-0.5 overflow-y-auto p-2 sm:grid-cols-10 md:grid-cols-12">
        {displayed.length === 0 ? (
          <p className="col-span-full py-6 text-center text-xs text-subtle">
            No matching emojis found.
          </p>
        ) : (
          displayed.map((em, idx) => (
            <button
              key={`${em}-${idx}`}
              type="button"
              onClick={() => handlePick(em)}
              className="flex h-9 w-full items-center justify-center rounded-lg text-2xl transition hover:scale-115 hover:bg-[var(--vybe-hover)]"
            >
              {em}
            </button>
          ))
        )}
      </div>
    </div>
  );
};
