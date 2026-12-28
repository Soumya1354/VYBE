import React, { useMemo, useState } from 'react';
import { Check, Shuffle } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/useAuthStore';
import { useAppStore } from '@/stores/useAppStore';

const SKINS = ['#ffdfc4', '#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffd6e0'];
const HAIR_COLORS = ['#231709', '#5a3825', '#b55239', '#e6be8a', '#7c3aed', '#e11d48', '#0ea5e9', '#1f2937'];
const BG_COLORS = ['#00a884', '#2563eb', '#7c3aed', '#e11d48', '#f59e0b', '#0ea5e9', '#ec4899', '#1f2937'];
const OUTFITS = ['#00a884', '#1d4ed8', '#ec4899', '#7c3aed', '#f97316', '#111827', '#ef4444'];

const HAIR_STYLES = [
  { id: 'short', label: 'Short' },
  { id: 'long', label: 'Long' },
  { id: 'bob', label: 'Bob' },
  { id: 'curly', label: 'Curly' },
  { id: 'bun', label: 'Bun' },
  { id: 'spiky', label: 'Spiky' },
] as const;

const EYE_STYLES = [
  { id: 'cute', label: 'Cute' },
  { id: 'happy', label: 'Happy' },
  { id: 'wink', label: 'Wink' },
  { id: 'cool', label: 'Cool' },
] as const;

const MOUTHS = [
  { id: 'smile', label: 'Smile' },
  { id: 'grin', label: 'Grin' },
  { id: 'cat', label: 'Cute :3' },
  { id: 'chill', label: 'Chill' },
] as const;

const ACCESSORIES = [
  { id: 'none', label: 'None' },
  { id: 'glasses', label: 'Glasses' },
  { id: 'headphones', label: 'Headset' },
  { id: 'crown', label: 'Crown' },
  { id: 'beanie', label: 'Beanie' },
  { id: 'bow', label: 'Bow' },
] as const;

interface AvatarOptions {
  skin: string;
  hairStyle: string;
  hairColor: string;
  eyes: string;
  mouth: string;
  accessory: string;
  outfit: string;
  bg: string;
}

function buildAvatarSvg(o: AvatarOptions): string {
  const hairBack =
    o.hairStyle === 'long'
      ? `<path d="M28 56 Q26 112 40 120 L100 120 Q114 112 112 56 Q112 20 70 20 Q28 20 28 56Z" fill="${o.hairColor}"/>`
      : o.hairStyle === 'bob'
        ? `<path d="M30 58 Q30 98 44 98 L96 98 Q110 98 110 58 Q110 20 70 20 Q30 20 30 58Z" fill="${o.hairColor}"/>`
        : o.hairStyle === 'curly'
          ? `<g fill="${o.hairColor}"><circle cx="38" cy="46" r="18"/><circle cx="102" cy="46" r="18"/><circle cx="50" cy="30" r="18"/><circle cx="90" cy="30" r="18"/><circle cx="70" cy="24" r="18"/><circle cx="34" cy="68" r="14"/><circle cx="106" cy="68" r="14"/></g>`
          : o.hairStyle === 'bun'
            ? `<circle cx="70" cy="20" r="16" fill="${o.hairColor}"/><circle cx="70" cy="54" r="37" fill="${o.hairColor}"/>`
            : `<circle cx="70" cy="54" r="36" fill="${o.hairColor}"/>`;

  const hairFront =
    o.hairStyle === 'spiky'
      ? `<path d="M34 56 L42 22 L56 36 L70 16 L84 36 L98 22 L106 56 Q90 42 70 46 Q50 42 34 56Z" fill="${o.hairColor}"/>`
      : `<path d="M34 56 Q34 26 70 26 Q106 26 106 56 Q94 42 76 46 Q62 48 48 44 Q40 46 34 56Z" fill="${o.hairColor}"/>`;

  const eyes =
    o.eyes === 'happy'
      ? `<path d="M51 64 Q57 57 63 64" stroke="#1f1722" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M77 64 Q83 57 89 64" stroke="#1f1722" stroke-width="3.5" fill="none" stroke-linecap="round"/>`
      : o.eyes === 'wink'
        ? `<circle cx="57" cy="63" r="5" fill="#1f1722"/><circle cx="59" cy="61" r="1.8" fill="#fff"/><path d="M77 64 Q83 58 89 64" stroke="#1f1722" stroke-width="3.5" fill="none" stroke-linecap="round"/>`
        : o.eyes === 'cool'
          ? `<rect x="44" y="56" width="22" height="13" rx="4" fill="#111827"/><rect x="74" y="56" width="22" height="13" rx="4" fill="#111827"/><line x1="66" y1="61" x2="74" y2="61" stroke="#111827" stroke-width="3"/><line x1="48" y1="60" x2="54" y2="60" stroke="#fff" stroke-width="2" opacity="0.55" stroke-linecap="round"/><line x1="78" y1="60" x2="84" y2="60" stroke="#fff" stroke-width="2" opacity="0.55" stroke-linecap="round"/>`
          : `<ellipse cx="57" cy="63" rx="5" ry="6" fill="#1f1722"/><ellipse cx="83" cy="63" rx="5" ry="6" fill="#1f1722"/><circle cx="59" cy="60.5" r="2" fill="#fff"/><circle cx="85" cy="60.5" r="2" fill="#fff"/>`;

  const mouth =
    o.mouth === 'grin'
      ? `<path d="M58 76 Q70 89 82 76 Z" fill="#fff" stroke="#a64b5b" stroke-width="2"/>`
      : o.mouth === 'cat'
        ? `<path d="M60 77 Q65 82 70 77 Q75 82 80 77" stroke="#a64b5b" stroke-width="2.5" fill="none" stroke-linecap="round"/>`
        : o.mouth === 'chill'
          ? `<line x1="62" y1="78" x2="78" y2="78" stroke="#a64b5b" stroke-width="3" stroke-linecap="round"/>`
          : `<path d="M60 76 Q70 86 80 76" stroke="#a64b5b" stroke-width="3" fill="none" stroke-linecap="round"/>`;

  const accessory =
    o.accessory === 'glasses'
      ? `<g fill="none" stroke="#1f2937" stroke-width="3"><circle cx="57" cy="63" r="10"/><circle cx="83" cy="63" r="10"/><line x1="67" y1="63" x2="73" y2="63"/></g>`
      : o.accessory === 'headphones'
        ? `<path d="M31 64 A39 39 0 0 1 109 64" stroke="#1f2937" stroke-width="7" fill="none"/><rect x="24" y="56" width="12" height="24" rx="6" fill="#1f2937"/><rect x="104" y="56" width="12" height="24" rx="6" fill="#1f2937"/><rect x="26" y="61" width="4" height="14" rx="2" fill="#00a884"/><rect x="110" y="61" width="4" height="14" rx="2" fill="#00a884"/>`
        : o.accessory === 'crown'
          ? `<path d="M46 32 L50 14 L62 24 L70 10 L78 24 L90 14 L94 32 Z" fill="#facc15" stroke="#ca8a04" stroke-width="2" stroke-linejoin="round"/>`
          : o.accessory === 'beanie'
            ? `<path d="M32 48 Q70 6 108 48 Z" fill="#f472b6"/><rect x="30" y="42" width="80" height="11" rx="5" fill="#db2777"/><circle cx="70" cy="14" r="8" fill="#ffffff"/>`
            : o.accessory === 'bow'
              ? `<g transform="translate(96,28) rotate(18)"><ellipse cx="-8" cy="0" rx="9" ry="6" fill="#ff5d8f"/><ellipse cx="8" cy="0" rx="9" ry="6" fill="#ff5d8f"/><circle cx="0" cy="0" r="4" fill="#ffc2d4"/></g>`
              : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 140">
    <rect width="140" height="140" rx="70" fill="${o.bg}"/>
    <circle cx="42" cy="28" r="44" fill="#ffffff" opacity="0.09"/>
    ${hairBack}
    <ellipse cx="70" cy="134" rx="44" ry="30" fill="${o.outfit}"/>
    <rect x="61" y="92" width="18" height="20" rx="8" fill="${o.skin}"/>
    <circle cx="38" cy="65" r="7" fill="${o.skin}"/>
    <circle cx="102" cy="65" r="7" fill="${o.skin}"/>
    <circle cx="70" cy="64" r="32" fill="${o.skin}"/>
    ${hairFront}
    <ellipse cx="47" cy="72" rx="5" ry="3" fill="#ff8fa3" opacity="0.55"/>
    <ellipse cx="93" cy="72" rx="5" ry="3" fill="#ff8fa3" opacity="0.55"/>
    ${eyes}
    ${mouth}
    ${accessory}
  </svg>`.replace(/\n\s+/g, '');
}

const pick = <T,>(arr: readonly T[]) => arr[Math.floor(Math.random() * arr.length)];

export const AvatarCreator: React.FC<{ onSaved?: () => void }> = ({ onSaved }) => {
  const { updateUser } = useAuthStore();
  const { toast } = useAppStore();
  const [opts, setOpts] = useState<AvatarOptions>({
    skin: SKINS[0],
    hairStyle: 'long',
    hairColor: HAIR_COLORS[0],
    eyes: 'cute',
    mouth: 'smile',
    accessory: 'headphones',
    outfit: OUTFITS[0],
    bg: BG_COLORS[0],
  });
  const [saving, setSaving] = useState(false);

  const svgStr = useMemo(() => buildAvatarSvg(opts), [opts]);
  const dataUrl = useMemo(() => `data:image/svg+xml;utf8,${encodeURIComponent(svgStr)}`, [svgStr]);

  const randomize = () => {
    setOpts({
      skin: pick(SKINS),
      hairStyle: pick(HAIR_STYLES).id,
      hairColor: pick(HAIR_COLORS),
      eyes: pick(EYE_STYLES).id,
      mouth: pick(MOUTHS).id,
      accessory: pick(ACCESSORIES).id,
      outfit: pick(OUTFITS),
      bg: pick(BG_COLORS),
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await api.patch('/users/me', {
        avatarUrl: dataUrl,
        avatarConfig: {
          style: 'orb',
          primaryColor: opts.bg,
          secondaryColor: opts.outfit,
          accessory: 'none',
        },
      });
      updateUser(res.data.user);
      toast('Avatar saved to your profile!', undefined, 'success');
      onSaved?.();
    } catch (err: any) {
      toast('Could not save avatar', err?.response?.data?.error || 'Try again.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 rounded-2xl border border-vybe bg-header/40 p-4">
      <div className="flex flex-col items-center gap-3 sm:flex-row">
        <img
          src={dataUrl}
          alt="Custom avatar preview"
          className="vybe-avatar-3d h-28 w-28 shrink-0 rounded-full object-cover"
        />
        <div className="flex flex-1 flex-col items-center gap-2 text-center sm:items-start sm:text-left">
          <p className="text-sm font-semibold text-[var(--vybe-text)]">Design Your Avatar</p>
          <p className="text-xs text-subtle">
            Customize look, hair, expression &amp; accessories, then apply directly to your profile.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={randomize}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--vybe-input)] px-3.5 py-1.5 text-xs font-medium text-[var(--vybe-text)] hover:opacity-90"
            >
              <Shuffle className="h-3.5 w-3.5" /> Randomize
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="vybe-btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" /> {saving ? 'Saving…' : 'Use Avatar'}
            </button>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="space-y-3 pt-1">
        <div>
          <p className="mb-1 text-[11px] font-medium text-subtle">Hair Style</p>
          <div className="flex flex-wrap gap-1.5">
            {HAIR_STYLES.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => setOpts({ ...opts, hairStyle: h.id })}
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  opts.hairStyle === h.id ? 'bg-[var(--vybe-accent)] text-white' : 'bg-[var(--vybe-input)] text-muted'
                }`}
              >
                {h.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <p className="mb-1 text-[11px] font-medium text-subtle">Skin Tone</p>
            <div className="flex flex-wrap gap-1.5">
              {SKINS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setOpts({ ...opts, skin: c })}
                  className={`h-6 w-6 rounded-full border-2 ${opts.skin === c ? 'scale-110 border-white' : 'border-transparent'}`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1 text-[11px] font-medium text-subtle">Hair Color</p>
            <div className="flex flex-wrap gap-1.5">
              {HAIR_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setOpts({ ...opts, hairColor: c })}
                  className={`h-6 w-6 rounded-full border-2 ${opts.hairColor === c ? 'scale-110 border-white' : 'border-transparent'}`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <p className="mb-1 text-[11px] font-medium text-subtle">Eyes</p>
            <div className="flex flex-wrap gap-1.5">
              {EYE_STYLES.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => setOpts({ ...opts, eyes: e.id })}
                  className={`rounded-full px-2.5 py-1 text-xs ${
                    opts.eyes === e.id ? 'bg-[var(--vybe-accent)] text-white' : 'bg-[var(--vybe-input)] text-muted'
                  }`}
                >
                  {e.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1 text-[11px] font-medium text-subtle">Expression</p>
            <div className="flex flex-wrap gap-1.5">
              {MOUTHS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setOpts({ ...opts, mouth: m.id })}
                  className={`rounded-full px-2.5 py-1 text-xs ${
                    opts.mouth === m.id ? 'bg-[var(--vybe-accent)] text-white' : 'bg-[var(--vybe-input)] text-muted'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <p className="mb-1 text-[11px] font-medium text-subtle">Accessory</p>
          <div className="flex flex-wrap gap-1.5">
            {ACCESSORIES.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setOpts({ ...opts, accessory: a.id })}
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  opts.accessory === a.id ? 'bg-[var(--vybe-accent)] text-white' : 'bg-[var(--vybe-input)] text-muted'
                }`}
              >
                {a.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <p className="mb-1 text-[11px] font-medium text-subtle">Outfit Color</p>
            <div className="flex flex-wrap gap-1.5">
              {OUTFITS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setOpts({ ...opts, outfit: c })}
                  className={`h-6 w-6 rounded-full border-2 ${opts.outfit === c ? 'scale-110 border-white' : 'border-transparent'}`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1 text-[11px] font-medium text-subtle">Background</p>
            <div className="flex flex-wrap gap-1.5">
              {BG_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setOpts({ ...opts, bg: c })}
                  className={`h-6 w-6 rounded-full border-2 ${opts.bg === c ? 'scale-110 border-white' : 'border-transparent'}`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
