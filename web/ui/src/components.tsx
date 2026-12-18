import { useEffect, useState, type ButtonHTMLAttributes, type ComponentProps, type ReactNode } from 'react';

const cx = (...classes: (string | false | null | undefined)[]) => classes.filter(Boolean).join(' ');

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';

const variants: Record<Variant, string> = {
  primary: 'bg-vc-pink text-white hover:brightness-110',
  secondary: 'bg-vc-raised text-vc-text border border-vc-border hover:border-vc-cyan',
  danger: 'bg-vc-danger/90 text-white hover:bg-vc-danger',
  ghost: 'text-vc-muted hover:text-vc-text',
};

export function Button({ variant = 'secondary', className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      className={cx(
        'rounded-md px-3 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40',
        variants[variant],
        className,
      )}
      {...props}
    />
  );
}

/**
 * A button for a step that cannot be undone (remove, delete): the first click arms it ("Sure? Click again"), a
 * second click within `armMs` runs `onConfirm`. It disarms by itself, so a stray click never removes anything.
 */
export function ConfirmButton({
  onConfirm,
  confirmLabel = 'Sure? Click again',
  armMs = 4000,
  variant = 'danger',
  children,
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> & { onConfirm: () => void; confirmLabel?: ReactNode; armMs?: number; variant?: Variant }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), armMs);
    return () => clearTimeout(timer);
  }, [armed, armMs]);
  return (
    <Button
      variant={armed ? 'danger' : variant}
      onClick={() => {
        if (!armed) return setArmed(true);
        setArmed(false);
        onConfirm();
      }}
      {...props}>
      {armed ? confirmLabel : children}
    </Button>
  );
}

export function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="rounded-lg border border-vc-border bg-vc-surface p-3">
      <header className="mb-2 flex items-center justify-between">
        <h3 className="text-xs font-semibold tracking-widest text-vc-cyan uppercase">{title}</h3>
        {aside}
      </header>
      <div className="flex flex-col gap-2">{children}</div>
    </section>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-xs text-vc-muted">
      {label}
      {children}
    </label>
  );
}

/**
 * Form field options shared by Input, Select and Textarea.
 * fieldSize 'lg' is the roomy size for data-entry screens (MDT); fit drops w-full so a Select beside a flex-1
 * Input keeps its natural width instead of squeezing the Input into a sliver.
 */
export interface FieldOptions {
  fieldSize?: 'sm' | 'lg';
  fit?: boolean;
}

/** A width class the caller passes (w-24, w-1/3...) replaces the default w-full: both in one class list leave the
 * winner to CSS order, which squeezed the field beside it into a sliver. */
const hasWidth = (className?: string) => !!className && /(^|\s)w-\S+/.test(className);

const fieldClass = ({ fieldSize = 'sm', fit }: FieldOptions, className?: string) =>
  cx(
    'rounded-md border border-vc-border bg-vc-bg text-sm text-vc-text outline-none focus:border-vc-pink select-text disabled:opacity-50',
    fit ? 'w-auto shrink-0' : hasWidth(className) ? 'min-w-0 shrink-0' : 'w-full min-w-0',
    fieldSize === 'lg' ? 'min-h-10 px-3.5 py-2.5' : 'px-2 py-1.5',
  );

export function Input({ className, fieldSize, fit, ...props }: ComponentProps<'input'> & FieldOptions) {
  return <input className={cx(fieldClass({ fieldSize, fit }, className), className)} {...props} />;
}

export function Select({ className, fieldSize, fit, ...props }: ComponentProps<'select'> & FieldOptions) {
  return <select className={cx(fieldClass({ fieldSize, fit }, className), 'cursor-pointer', className)} {...props} />;
}

export function Textarea({ className, fieldSize, ...props }: ComponentProps<'textarea'> & Omit<FieldOptions, 'fit'>) {
  return <textarea className={cx(fieldClass({ fieldSize }), 'resize-y leading-relaxed', className)} {...props} />;
}

// ─── Avatars ────────────────────────────────────────────────────

const AVATAR_COLORS = ['#ff3ea5', '#2de2e6', '#ff9f43', '#a78bfa', '#4ade80', '#facc15', '#f472b6', '#38bdf8', '#fb7185', '#34d399'];

/** Stable color for an id (character id, user id): the same person has the same color everywhere. */
export const avatarColor = (seed: number) => AVATAR_COLORS[Math.abs(Math.imul(seed | 0, 2654435761)) % AVATAR_COLORS.length];

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '?';

/** Round photo, or the person's initials on their color when there is no photo or it fails to load. */
export function Avatar({ seed, name, src, size = 28, className }: { seed: number; name: string; src?: string | null; size?: number; className?: string }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [src]);
  const style = { width: size, height: size, fontSize: Math.max(9, Math.round(size * 0.4)) };
  if (src && !broken) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        draggable={false}
        onError={() => setBroken(true)}
        className={cx('shrink-0 rounded-full bg-vc-bg object-cover', className)}
        style={style}
      />
    );
  }
  return (
    <span
      aria-label={name}
      className={cx('grid shrink-0 place-items-center rounded-full font-bold text-black select-none', className)}
      style={{ ...style, background: avatarColor(seed) }}
    >
      {initials(name)}
    </span>
  );
}

export interface StackPerson {
  key: string | number;
  seed: number;
  name: string;
  src?: string | null;
  /** Hover card content. */
  tooltip?: ReactNode;
  /** Pulsing dot (typing). */
  active?: boolean;
  /** Faded (away, idle tab). */
  dim?: boolean;
}

/** Overlapping avatars with a hover card each, "+N" past `max`. */
export function AvatarStack({ people, max = 5, size = 28, align = 'right' }: { people: StackPerson[]; max?: number; size?: number; align?: 'left' | 'right' }) {
  if (people.length === 0) return null;
  const shown = people.slice(0, max);
  const extra = people.length - shown.length;
  return (
    <div className="flex items-center -space-x-2">
      {shown.map((p) => (
        <div key={p.key} className="group relative" tabIndex={0}>
          <Avatar seed={p.seed} name={p.name} src={p.src} size={size} className={cx('ring-2 ring-[#07050f] transition', p.dim && 'opacity-45 grayscale')} />
          {p.active && <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400 ring-2 ring-[#07050f]" />}
          {p.tooltip && (
            <div
              className={cx(
                'pointer-events-none absolute top-full z-50 mt-2 hidden w-max max-w-64 rounded-lg border border-vc-border bg-[#0d0a1c] px-3 py-2 text-left text-xs shadow-2xl group-hover:block group-focus:block',
                align === 'right' ? 'right-0' : 'left-0',
              )}
            >
              {p.tooltip}
            </div>
          )}
        </div>
      ))}
      {extra > 0 && (
        <span
          className="grid shrink-0 place-items-center rounded-full bg-vc-raised font-semibold text-vc-muted ring-2 ring-[#07050f]"
          style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
          title={people.slice(max).map((p) => p.name).join(', ')}
        >
          +{extra}
        </span>
      )}
    </div>
  );
}

export function Toggle({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex items-center justify-between rounded-md bg-vc-bg px-3 py-2 text-sm disabled:opacity-40"
    >
      <span className="capitalize">{label}</span>
      <span className={cx('relative h-5 w-9 rounded-full transition', checked ? 'bg-vc-pink' : 'bg-vc-border')}>
        <span className={cx('absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all', checked ? 'left-4.5' : 'left-0.5')} />
      </span>
    </button>
  );
}

export function Tabs<T extends string>({ tabs, active, onChange }: { tabs: { id: T; label: string }[]; active: T; onChange: (id: T) => void }) {
  return (
    <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-vc-border px-3">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => onChange(t.id)}
          className={cx(
            '-mb-px shrink-0 border-b-2 px-3 py-2 text-sm whitespace-nowrap transition',
            active === t.id ? 'border-vc-pink text-vc-text' : 'border-transparent text-vc-muted hover:text-vc-text',
          )}
        >
          {t.label}
        </button>
      ))}
    </nav>
  );
}

export function Chip({ children, onClick }: { children: ReactNode; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} className="rounded-full border border-vc-border px-2 py-0.5 font-mono text-xs text-vc-muted hover:border-vc-cyan hover:text-vc-text">
      {children}
    </button>
  );
}

const PILL_TONES = {
  success: 'border-vc-success/60 bg-vc-success/10 text-vc-success',
  info: 'border-vc-cyan/60 bg-vc-cyan/10 text-vc-cyan',
  warn: 'border-vc-sunset/60 bg-vc-sunset/10 text-vc-sunset',
  muted: 'border-vc-border text-vc-muted',
} as const;

/** Small read-only status label (e.g. "Whitelisted (Discord Role)"). */
export function Pill({ tone = 'muted', title, children }: { tone?: keyof typeof PILL_TONES; title?: string; children: ReactNode }) {
  return <span title={title} className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${PILL_TONES[tone]}`}>{children}</span>;
}

/** Labelled range input. */
export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
}) {
  return (
    <label className="flex flex-col gap-1 text-xs text-vc-muted">
      <span className="flex justify-between">
        {label}
        <span className="font-mono text-vc-text">{format ? format(value) : value}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-vc-pink"
      />
    </label>
  );
}

/** ‹ value › picker for indexed options (drawables, textures, colours). Wraps around at both ends. */
export function Stepper({
  label,
  value,
  min = 0,
  count,
  onChange,
  noneLabel,
}: {
  label: string;
  value: number;
  /** Lowest value. Use -1 with noneLabel for "none" options (props, overlays). */
  min?: number;
  /** Number of values from 0 upwards (game counts). Values run min .. count - 1. */
  count: number;
  onChange: (v: number) => void;
  noneLabel?: string;
}) {
  const max = Math.max(min, count - 1);
  const step = (dir: number) => {
    let next = value + dir;
    if (next > max) next = min;
    if (next < min) next = max;
    onChange(next);
  };
  const disabled = max <= min;
  const display = value < 0 && noneLabel ? noneLabel : `${value} / ${Math.max(0, count - 1)}`;

  return (
    <div className="flex items-center justify-between gap-2 rounded-md bg-vc-bg px-2 py-1.5 text-sm">
      <span className="truncate text-xs text-vc-muted">{label}</span>
      <div className="flex items-center gap-1">
        <button type="button" disabled={disabled} onClick={() => step(-1)} className="h-6 w-6 rounded text-vc-cyan hover:bg-vc-raised disabled:opacity-30">
          ‹
        </button>
        <span className="min-w-16 text-center font-mono text-xs">{display}</span>
        <button type="button" disabled={disabled} onClick={() => step(1)} className="h-6 w-6 rounded text-vc-cyan hover:bg-vc-raised disabled:opacity-30">
          ›
        </button>
      </div>
    </div>
  );
}

export interface Swatch {
  id: number;
  /** CSS colour. Without one the swatch shows its number (e.g. clothing variants). */
  color?: string;
  label?: string;
  disabled?: boolean;
}

/** Row of selectable colour (or numbered) swatches: hair / makeup / eye palettes, clothing variants. */
export function Swatches({
  items,
  value,
  onChange,
  size = 26,
  label,
}: {
  items: Swatch[];
  value: number;
  onChange: (id: number) => void;
  size?: number;
  label?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <span className="text-xs text-vc-muted">
          {label}
          <span className="ml-1.5 text-vc-text">{items.find((i) => i.id === value)?.label ?? (value >= 0 ? `#${value}` : '')}</span>
        </span>
      )}
      <div className="flex flex-wrap gap-1.5">
        {items.map((s) => {
          const selected = s.id === value;
          return (
            <button
              key={s.id}
              type="button"
              title={s.label ?? `#${s.id}`}
              disabled={s.disabled}
              onClick={() => onChange(s.id)}
              style={{ width: size, height: size, background: s.color }}
              className={cx(
                'grid shrink-0 place-items-center rounded-full font-mono text-[10px] transition disabled:opacity-25',
                s.color ? 'ring-1 ring-white/15' : 'bg-vc-bg text-vc-muted ring-1 ring-vc-border hover:text-vc-text',
                selected && 'scale-110 ring-2 ring-vc-pink ring-offset-2 ring-offset-[#07050f]',
                selected && !s.color && 'text-white',
              )}
            >
              {s.color ? null : s.id}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface ThumbItem {
  id: string | number;
  /** Shown under the tile, and in the fallback. */
  label?: string;
  /** Image URL. Missing or failing to load → styled ID / name fallback. */
  src?: string;
}

/** Picker grid of image thumbnails with a clean fallback for items that have no image yet. */
export function ThumbGrid({
  items,
  isSelected,
  onSelect,
  onHover,
  columns = 4,
  maxHeight = 260,
}: {
  items: ThumbItem[];
  isSelected: (id: ThumbItem['id']) => boolean;
  onSelect: (id: ThumbItem['id']) => void;
  onHover?: (id: ThumbItem['id']) => void;
  columns?: number;
  maxHeight?: number;
}) {
  // Remember failed images so a missing file is requested once, not on every render.
  const [failed, setFailed] = useState<Set<string>>(() => new Set());

  return (
    <div className="grid gap-1.5 overflow-y-auto pr-1" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, maxHeight }}>
      {items.map((item) => {
        const selected = isSelected(item.id);
        const showImage = item.src && !failed.has(item.src);
        return (
          <button
            key={item.id}
            type="button"
            title={item.label ?? String(item.id)}
            onClick={() => onSelect(item.id)}
            onMouseEnter={onHover ? () => onHover(item.id) : undefined}
            className={cx(
              'group relative flex aspect-square flex-col overflow-hidden rounded-md border bg-vc-bg transition',
              selected ? 'border-vc-pink shadow-[0_0_0_1px] shadow-vc-pink' : 'border-vc-border hover:border-vc-cyan',
            )}
          >
            {showImage ? (
              <img
                src={item.src}
                alt=""
                loading="lazy"
                draggable={false}
                className="h-full w-full object-cover"
                onError={() => setFailed((prev) => new Set(prev).add(item.src!))}
              />
            ) : (
              <span className="flex h-full w-full flex-col items-center justify-center gap-0.5 bg-linear-to-br from-vc-surface to-vc-raised px-1">
                <span className={cx('font-mono text-sm font-semibold', selected ? 'text-vc-pink' : 'text-vc-cyan')}>
                  {typeof item.id === 'number' ? (item.id < 0 ? '—' : `#${item.id}`) : '•'}
                </span>
                {item.label && <span className="line-clamp-2 text-center text-[9px] leading-tight text-vc-muted">{item.label}</span>}
              </span>
            )}
            {showImage && item.label && (
              <span className="absolute inset-x-0 bottom-0 truncate bg-vc-bg/80 px-1 text-[9px] text-vc-muted">{item.label}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}


type Glow = 'pink' | 'cyan' | 'sunset' | 'none';

const glows: Record<Glow, string> = {
  pink: 'border-vc-pink/35 shadow-[0_0_16px_rgba(255,62,165,0.22)]',
  cyan: 'border-vc-cyan/35 shadow-[0_0_16px_rgba(45,226,230,0.22)]',
  sunset: 'border-vc-sunset/40 shadow-[0_0_16px_rgba(255,159,67,0.22)]',
  none: 'border-white/10',
};

/** Dark frosted-glass backing: keeps neon text readable over bright daytime scenes. */
export function Glass({ glow = 'none', className, children }: { glow?: Glow; className?: string; children: ReactNode }) {
  return <div className={cx('border bg-[rgba(10,7,22,0.78)] backdrop-blur-md', glows[glow], className)}>{children}</div>;
}

/** Keyboard key chip, e.g. <KeyCap>E</KeyCap>. */
export function KeyCap({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cx(
        'inline-flex h-7 min-w-7 items-center justify-center rounded-md border border-vc-pink bg-vc-pink/20 px-1.5 font-mono text-sm font-bold text-white shadow-[0_0_10px_rgba(255,62,165,0.55)]',
        className,
      )}
    >
      {children}
    </kbd>
  );
}

/** Neon gradient bar, value 0-100. */
export function ProgressBar({ value, className, animateMs }: { value: number; className?: string; animateMs?: number }) {
  return (
    <div className={cx('h-2 w-full overflow-hidden rounded-full bg-white/10', className)}>
      <div
        className="h-full rounded-full bg-linear-to-r from-vc-pink via-vc-sunset to-vc-cyan shadow-[0_0_10px_rgba(255,62,165,0.6)]"
        style={{ width: `${Math.max(0, Math.min(100, value))}%`, transition: animateMs ? `width ${animateMs}ms linear` : 'width 200ms ease' }}
      />
    </div>
  );
}

/** Whole-number amount picker (crafting batches, register orders, stock orders). Clamped to min..max. */
export function Quantity({ value, min = 1, max, onChange, className }: { value: number; min?: number; max: number; onChange: (v: number) => void; className?: string }) {
  const clamp = (v: number) => Math.min(Math.max(min, max), Math.max(min, Math.floor(v) || min));
  return (
    <div className={cx('flex items-center overflow-hidden rounded-md border border-vc-border bg-vc-bg', className)}>
      <button type="button" className="px-2.5 py-1 text-vc-muted hover:text-vc-text disabled:opacity-40" disabled={value <= min} onClick={() => onChange(clamp(value - 1))}>
        −
      </button>
      <input
        type="number"
        className="w-12 bg-transparent text-center font-mono text-sm outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
        value={value}
        min={min}
        max={max}
        onChange={(e) => onChange(clamp(Number(e.target.value)))}
      />
      <button type="button" className="px-2.5 py-1 text-vc-muted hover:text-vc-text disabled:opacity-40" disabled={value >= max} onClick={() => onChange(clamp(value + 1))}>
        +
      </button>
    </div>
  );
}
