// bliss_chat: frosted glass panel with channel tabs, command suggestions, and per-PC layout settings.
// Messages are plain text with cfx ^0-^9 colour codes (never HTML).
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { Button, Field, Select, Slider, Toggle, asArray, debugNuiEvent, fetchNui, isEnvBrowser, useNuiEvent } from '@vc/ui';

type Channel = 'all' | 'local' | 'ooc' | 'staff' | 'system';
type FadeMode = 'always' | 'active' | 'hidden';

interface Limits {
  width: { min: number; max: number };
  height: { min: number; max: number };
  textSize: { min: number; max: number };
  opacity: { min: number; max: number };
}

interface Settings {
  left: number;
  top: number;
  width: number;
  height: number;
  textSize: number;
  opacity: number;
  fadeMode: FadeMode;
  timestamps: boolean;
}

interface ChatConfig {
  maxLength: number;
  maxMessages: number;
  fadeSeconds: number;
  history: number;
  suggestionLimit: number;
  types: Record<string, string>;
  channels: Record<string, { enabled: boolean; command: string; type: string }>;
  text: { placeholder: string; newMessages: string; jumpToLatest: string };
  defaults?: Partial<Settings>;
  limits?: Partial<Limits>;
}

interface Message {
  id: number;
  author?: string;
  text: string;
  color?: string;
  type?: string;
  channel: Exclude<Channel, 'all'>;
  multiline?: boolean;
  time: string;
}

interface Suggestion {
  name: string;
  help: string;
  params: { name: string; help: string }[];
}

const DEFAULT_SETTINGS: Settings = {
  left: 24,
  top: 24,
  width: 460,
  height: 280,
  textSize: 13,
  opacity: 62,
  fadeMode: 'active',
  timestamps: false,
};

const DEFAULT_LIMITS: Limits = {
  width: { min: 300, max: 760 },
  height: { min: 140, max: 560 },
  textSize: { min: 10, max: 20 },
  opacity: { min: 10, max: 95 },
};

const DEFAULTS: ChatConfig = {
  maxLength: 256,
  maxMessages: 80,
  fadeSeconds: 12,
  history: 30,
  suggestionLimit: 6,
  types: {
    default: '#b9b3d6',
    ooc: '#2de2e6',
    me: '#ff7bbf',
    do: '#ffd166',
    looc: '#8fd3ff',
    system: '#ff9f43',
    staff: '#ff3ea5',
    error: '#ff4d6d',
    success: '#4ade80',
    info: '#8fd3ff',
  },
  channels: {},
  text: {
    placeholder: 'Say something, or / for commands',
    newMessages: 'New messages',
    jumpToLatest: 'Jump to latest message',
  },
  defaults: DEFAULT_SETTINGS,
  limits: DEFAULT_LIMITS,
};

const TAB_LABELS: Record<Channel, string> = {
  all: 'All',
  local: 'Local',
  ooc: 'OOC',
  staff: 'Staff',
  system: 'System',
};

const CODES: Record<string, string> = {
  '0': '#ffffff', '1': '#ff4d6d', '2': '#4ade80', '3': '#ffd166', '4': '#4da3ff',
  '5': '#2de2e6', '6': '#c06bff', '7': '#ffffff', '8': '#c0392b', '9': '#9aa5c4',
};

const EMPTY_UNREAD: Record<Exclude<Channel, 'all'>, number> = { local: 0, ooc: 0, staff: 0, system: 0 };

function normalizeChannel(value?: string): Exclude<Channel, 'all'> {
  if (value === 'local' || value === 'ooc' || value === 'staff' || value === 'system') return value;
  return 'system';
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function Coded({ text }: { text: string }) {
  const parts = text.split(/(\^[0-9])/);
  let color: string | undefined;
  return (
    <>
      {parts.map((part, i) => {
        if (/^\^[0-9]$/.test(part)) {
          color = CODES[part[1]];
          return null;
        }
        const clean = part.replace(/\^[*_~=r]/g, '');
        return clean ? <span key={i} style={color ? { color } : undefined}>{clean}</span> : null;
      })}
    </>
  );
}

if (isEnvBrowser()) {
  debugNuiEvent('channels', { staff: true }, 100);
  debugNuiEvent('message', { author: '* Maya Vega [4]', text: 'checks her watch and glances down the street.', type: 'me', channel: 'local' }, 180);
  debugNuiEvent('message', { author: 'OOC | Sunny [12]', text: 'Anyone up for a heist later?', type: 'ooc', channel: 'ooc' }, 260);
  debugNuiEvent('message', { author: 'STAFF | Alex [1]', text: 'Report queue is clear.', type: 'staff', channel: 'staff' }, 340);
  debugNuiEvent('message', { author: 'System', text: 'Server restart in ^310 minutes^7.', type: 'system', channel: 'system' }, 420);
  debugNuiEvent('suggestions', [
    { name: '/me', help: 'Describe an in-character action (nearby)', params: [{ name: 'action', help: 'what your character does' }] },
    { name: '/do', help: 'Describe an in-character scene or state (nearby)', params: [{ name: 'description', help: 'what others observe' }] },
  ], 300);
  debugNuiEvent('input', true, 500);
}

export default function App() {
  const [config, setConfig] = useState<ChatConfig>(DEFAULTS);
  const [messages, setMessages] = useState<Message[]>([]);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [allowed, setAllowed] = useState({ staff: false });
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [channel, setChannel] = useState<Channel>('all');
  const [unread, setUnread] = useState<Record<Exclude<Channel, 'all'>, number>>(EMPTY_UNREAD);
  const [lastAt, setLastAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  const nextId = useRef(0);
  const history = useRef<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const channelRef = useRef<Channel>(channel);
  const saveTimer = useRef<number | null>(null);
  const settingsRef = useRef<Settings>(settings);

  channelRef.current = channel;
  settingsRef.current = settings;

  const limits: Limits = useMemo(() => ({
    width: config.limits?.width ?? DEFAULT_LIMITS.width,
    height: config.limits?.height ?? DEFAULT_LIMITS.height,
    textSize: config.limits?.textSize ?? DEFAULT_LIMITS.textSize,
    opacity: config.limits?.opacity ?? DEFAULT_LIMITS.opacity,
  }), [config.limits]);

  const defaults: Settings = useMemo(() => ({
    ...DEFAULT_SETTINGS,
    ...config.defaults,
  }), [config.defaults]);

  useNuiEvent<ChatConfig>('config', (c) =>
    setConfig((prev) => ({
      ...DEFAULTS,
      ...prev,
      ...c,
      types: { ...DEFAULTS.types, ...c.types },
      text: { ...DEFAULTS.text, ...c.text },
    })),
  );

  useNuiEvent<Omit<Message, 'id' | 'time' | 'channel'> & { channel?: string }>('message', (m) => {
    const ch = normalizeChannel(m.channel);
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setMessages((list) => [...list, { ...m, id: ++nextId.current, channel: ch, time }].slice(-config.maxMessages));
    setLastAt(Date.now());
    if (channelRef.current !== 'all' && channelRef.current !== ch) {
      setUnread((prev) => ({ ...prev, [ch]: prev[ch] + 1 }));
    }
  });

  useNuiEvent('clear', () => {
    setMessages([]);
    setUnread(EMPTY_UNREAD);
  });

  useNuiEvent<Suggestion[]>('suggestions', (list) =>
    setSuggestions(asArray(list).map((s) => ({ ...s, help: s.help ?? '', params: asArray(s.params) }))),
  );

  useNuiEvent<boolean>('input', (v) => {
    setOpen(v);
    setLastAt(Date.now());
  });
  useNuiEvent<boolean>('hidden', setHidden);
  useNuiEvent<{ staff: boolean }>('channels', (v) => {
    const staff = v?.staff === true;
    setAllowed({ staff });
    if (!staff && channelRef.current === 'staff') setChannel('all');
  });
  useNuiEvent<Settings>('settings', (v) => setSettings({ ...DEFAULT_SETTINGS, ...v }));
  useNuiEvent<boolean>('settingsOpen', setSettingsOpen);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Close chat or settings with Escape even if the input isn't focused (e.g. after scrolling or resizing).
  useEffect(() => {
    if (!open && !settingsOpen) return;
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (open) {
        fetchNui('close').catch(() => undefined);
      } else if (settingsOpen) {
        setSettingsOpen(false);
        fetchNui('settingsOpen', false).catch(() => undefined);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settingsOpen, open]);

  const persistSettings = useCallback((next: Settings, immediate = false) => {
    setSettings(next);
    if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    if (immediate) {
      saveTimer.current = null;
      fetchNui('settings', next).catch(() => undefined);
      return;
    }
    saveTimer.current = window.setTimeout(() => {
      saveTimer.current = null;
      fetchNui('settings', next).catch(() => undefined);
    }, 150);
  }, []);

  const toggleSettings = useCallback((next: boolean) => {
    setSettingsOpen(next);
    fetchNui('settingsOpen', next).catch(() => undefined);
  }, []);

  const tabs: Channel[] = useMemo(
    () => ['all', 'local', 'ooc', ...(allowed.staff ? (['staff'] as const) : []), 'system'],
    [allowed.staff],
  );

  const selectTab = useCallback((next: Channel) => {
    setChannel(next);
    if (next === 'all') setUnread(EMPTY_UNREAD);
    else setUnread((prev) => (prev[next] ? { ...prev, [next]: 0 } : prev));
    if (open && !settingsOpen) requestAnimationFrame(() => inputRef.current?.focus());
  }, [open, settingsOpen]);

  const cycleTab = useCallback(() => {
    const idx = tabs.indexOf(channelRef.current);
    selectTab(tabs[(idx + 1) % tabs.length]);
  }, [tabs, selectTab]);

  const startDrag = (event: MouseEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest('button')) return;
    event.preventDefault();
    const start = settingsRef.current;
    const offsetX = event.clientX - start.left;
    const offsetY = event.clientY - start.top;
    let latest = start;

    const move = (e: globalThis.MouseEvent) => {
      const maxLeft = Math.max(0, window.innerWidth - latest.width);
      const maxTop = Math.max(0, window.innerHeight - 120);
      latest = {
        ...latest,
        left: clamp(Math.round(e.clientX - offsetX), 0, maxLeft),
        top: clamp(Math.round(e.clientY - offsetY), 0, maxTop),
      };
      setSettings(latest);
    };
    const done = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', done);
      persistSettings(latest, true);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', done);
  };

  const startResize = (event: MouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const start = settingsRef.current;
    const startX = event.clientX;
    const startY = event.clientY;
    let latest = start;

    const move = (e: globalThis.MouseEvent) => {
      latest = {
        ...latest,
        width: clamp(Math.round(start.width + (e.clientX - startX)), limits.width.min, limits.width.max),
        height: clamp(Math.round(start.height + (e.clientY - startY)), limits.height.min, limits.height.max),
      };
      setSettings(latest);
    };
    const done = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', done);
      persistSettings(latest, true);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', done);
  };

  const visibleMessages = useMemo(
    () => (channel === 'all' ? messages : messages.filter((m) => m.channel === channel)),
    [messages, channel],
  );

  const interactive = open || settingsOpen;
  const faded = !interactive && settings.fadeMode === 'active' && config.fadeSeconds > 0 && now - lastAt > config.fadeSeconds * 1000;
  const panelHidden = !interactive && settings.fadeMode === 'hidden';
  const showPanel = messages.length > 0 || interactive;

  if (hidden) return null;

  return (
    <div
      className="pointer-events-none fixed flex flex-col gap-1.5 font-sans select-none"
      style={{ left: settings.left, top: settings.top, width: settings.width }}
    >
      {showPanel && (
        <section
          className={`relative overflow-hidden rounded-xl border backdrop-blur-md transition-opacity duration-700 ${
            interactive ? 'pointer-events-auto border-white/15' : 'pointer-events-none border-transparent'
          } ${faded || panelHidden ? 'opacity-0' : 'opacity-100'}`}
          style={{ background: `rgba(10, 7, 22, ${(interactive ? settings.opacity : Math.max(10, Math.round(settings.opacity * 0.65))) / 100})` }}
        >
          {interactive && (
            <header
              className="flex cursor-move items-center justify-between gap-2 border-b border-white/10 px-2.5 py-1.5"
              onMouseDown={startDrag}
            >
              <nav className="flex flex-wrap items-center gap-1">
                {tabs.map((tab) => {
                  const count = tab === 'all' ? 0 : unread[tab];
                  const active = channel === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={() => selectTab(tab)}
                      className={`flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                        active ? 'bg-vc-pink/25 text-white ring-1 ring-vc-pink/50' : 'text-vc-muted hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <span>{TAB_LABELS[tab]}</span>
                      {count > 0 && (
                        <span className="rounded-full bg-vc-pink px-1.5 text-[9px] font-bold text-white">
                          {count > 9 ? '9+' : count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
              <button
                type="button"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={() => toggleSettings(!settingsOpen)}
                aria-label="Chat settings"
                title="Chat settings (/chatsettings)"
                className={`rounded-md px-1.5 py-0.5 text-sm leading-none transition ${
                  settingsOpen ? 'bg-vc-pink/25 text-white' : 'text-vc-muted hover:bg-white/10 hover:text-white'
                }`}
              >
                ⚙
              </button>
            </header>
          )}

          {settingsOpen && (
            <SettingsPanel
              settings={settings}
              limits={limits}
              onChange={(next, immediate) => persistSettings(next, immediate)}
              onReset={() => persistSettings(defaults, true)}
              onClose={() => toggleSettings(false)}
            />
          )}

          <MessageList
            messages={visibleMessages}
            config={config}
            settings={settings}
            interactive={interactive}
            channel={channel}
          />

          {interactive && (
            <div
              onMouseDown={startResize}
              title="Drag to resize"
              className="absolute right-0 bottom-0 h-3.5 w-3.5 cursor-nwse-resize opacity-50 hover:opacity-100"
              style={{
                background: 'linear-gradient(135deg, transparent 50%, rgba(255, 255, 255, 0.55) 50%, rgba(255, 255, 255, 0.55) 65%, transparent 65%, transparent 78%, rgba(255, 255, 255, 0.55) 78%)',
              }}
            />
          )}
        </section>
      )}

      {open && (
        <ChatInput
          inputRef={inputRef}
          config={config}
          suggestions={suggestions}
          history={history}
          channel={channel}
          cycleTab={cycleTab}
          settingsOpen={settingsOpen}
        />
      )}
    </div>
  );
}

function MessageList({
  messages,
  config,
  settings,
  interactive,
  channel,
}: {
  messages: Message[];
  config: ChatConfig;
  settings: Settings;
  interactive: boolean;
  channel: Channel;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const pinnedRef = useRef(true);
  const [pinned, setPinned] = useState(true);
  const [pendingNew, setPendingNew] = useState(0);
  const prevLenRef = useRef(messages.length);

  const scrollToBottom = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    pinnedRef.current = true;
    setPinned(true);
    setPendingNew(0);
  }, []);

  // Reset scroll to bottom when switching tabs or opening chat.
  useEffect(() => {
    scrollToBottom();
    prevLenRef.current = messages.length;
  }, [channel, interactive, scrollToBottom]);

  useEffect(() => {
    const added = messages.length - prevLenRef.current;
    prevLenRef.current = messages.length;
    if (pinnedRef.current || !interactive) {
      const el = listRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    } else if (added > 0) {
      setPendingNew((n) => n + added);
    }
  }, [messages, interactive]);

  const onScroll = () => {
    const el = listRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
    pinnedRef.current = atBottom;
    setPinned(atBottom);
    if (atBottom) setPendingNew(0);
  };

  return (
    <div className="relative">
      <div
        ref={listRef}
        onScroll={onScroll}
        className={`flex flex-col gap-1 p-2 ${interactive ? 'overflow-y-auto' : 'overflow-hidden'}`}
        style={{
          height: interactive ? settings.height : undefined,
          maxHeight: settings.height,
        }}
      >
        {messages.map((m) => {
          const accent = m.color ?? config.types[m.type ?? 'default'] ?? config.types.default;
          return (
            <div
              key={m.id}
              className="relative rounded-md bg-black/15 py-1 pr-2 pl-3 leading-snug break-words text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.8)]"
              style={{ fontSize: settings.textSize }}
            >
              <span
                className="absolute inset-y-1 left-0 w-0.5 rounded-full"
                style={{ background: accent, boxShadow: `0 0 8px ${accent}` }}
              />
              {settings.timestamps && <time className="mr-1.5 font-mono text-[0.8em] text-white/45">{m.time}</time>}
              {m.author && (
                <span className="mr-1.5 font-bold" style={{ color: accent }}>
                  <Coded text={m.author} />
                </span>
              )}
              <span className={`text-white/90 ${m.multiline ? 'whitespace-pre-wrap' : ''}`}>
                <Coded text={m.text} />
              </span>
            </div>
          );
        })}
      </div>

      {interactive && !pinned && (
        <button
          type="button"
          onClick={scrollToBottom}
          className="absolute right-3 bottom-2 rounded-full border border-vc-pink/50 bg-[#0a0716]/90 px-2.5 py-1 text-[11px] font-medium text-white shadow-lg backdrop-blur-md hover:border-vc-pink"
        >
          ↓ {pendingNew > 0 ? `${pendingNew} ${config.text.newMessages}` : config.text.jumpToLatest}
        </button>
      )}
    </div>
  );
}

function SettingsPanel({
  settings,
  limits,
  onChange,
  onReset,
  onClose,
}: {
  settings: Settings;
  limits: Limits;
  onChange: (next: Settings, immediate?: boolean) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const update = <K extends keyof Settings>(key: K, value: Settings[K], immediate = false) =>
    onChange({ ...settings, [key]: value }, immediate);

  return (
    <div className="flex flex-col gap-2.5 border-b border-white/10 bg-[#0a0716]/85 p-3 text-xs text-white">
      <div className="grid grid-cols-2 gap-2.5">
        <Slider
          label="Width"
          value={settings.width}
          min={limits.width.min}
          max={limits.width.max}
          step={10}
          format={(v) => `${v}px`}
          onChange={(v) => update('width', v)}
        />
        <Slider
          label="Height"
          value={settings.height}
          min={limits.height.min}
          max={limits.height.max}
          step={10}
          format={(v) => `${v}px`}
          onChange={(v) => update('height', v)}
        />
        <Slider
          label="Text size"
          value={settings.textSize}
          min={limits.textSize.min}
          max={limits.textSize.max}
          format={(v) => `${v}px`}
          onChange={(v) => update('textSize', v)}
        />
        <Slider
          label="Background"
          value={settings.opacity}
          min={limits.opacity.min}
          max={limits.opacity.max}
          format={(v) => `${v}%`}
          onChange={(v) => update('opacity', v)}
        />
      </div>

      <div className="grid grid-cols-2 items-end gap-2.5">
        <Field label="Fade mode">
          <Select
            value={settings.fadeMode}
            onChange={(e) => update('fadeMode', e.target.value as FadeMode, true)}
          >
            <option value="always">Always visible</option>
            <option value="active">Only when active</option>
            <option value="hidden">Hidden</option>
          </Select>
        </Field>
        <Toggle
          label="Timestamps"
          checked={settings.timestamps}
          onChange={(v) => update('timestamps', v, true)}
        />
      </div>

      <div className="flex items-center justify-between pt-0.5">
        <span className="text-[11px] text-vc-muted">Drag header to move · corner to resize</span>
        <div className="flex items-center gap-1.5">
          <Button variant="ghost" className="px-2 py-1 text-xs" onClick={onReset}>
            Reset
          </Button>
          <Button variant="secondary" className="px-2.5 py-1 text-xs" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </div>
  );
}

function ChatInput({
  inputRef,
  config,
  suggestions,
  history,
  channel,
  cycleTab,
  settingsOpen,
}: {
  inputRef: { current: HTMLInputElement | null };
  config: ChatConfig;
  suggestions: Suggestion[];
  history: { current: string[] };
  channel: Channel;
  cycleTab: () => void;
  settingsOpen: boolean;
}) {
  const [value, setValue] = useState('');
  const [cursor, setCursor] = useState<number | null>(null);

  useEffect(() => {
    if (!settingsOpen) inputRef.current?.focus();
  }, [inputRef, settingsOpen]);

  const command = value.startsWith('/') ? value.split(' ')[0].toLowerCase() : null;
  const argIndex = value.trimStart().split(/\s+/).length - 2;
  const matches = useMemo(() => {
    if (!command) return [];
    const exact = suggestions.filter((s) => s.name.toLowerCase() === command);
    if (exact.length && argIndex >= 0) return exact;
    return suggestions.filter((s) => s.name.toLowerCase().startsWith(command)).slice(0, config.suggestionLimit);
  }, [command, argIndex, suggestions, config.suggestionLimit]);

  const submit = () => {
    const text = value.trim();
    if (text) history.current = [text, ...history.current.filter((h) => h !== text)].slice(0, config.history);
    fetchNui('submit', { text, channel }).catch(() => undefined);
  };

  const recall = (dir: 1 | -1) => {
    const list = history.current;
    if (!list.length) return;
    const next = cursor === null ? (dir === 1 ? 0 : null) : cursor + dir;
    if (next === null || next < 0) {
      setCursor(null);
      setValue('');
    } else if (next < list.length) {
      setCursor(next);
      setValue(list[next]);
    }
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') return submit();
    if (e.key === 'Escape') return void fetchNui('close').catch(() => undefined);
    if (e.key === 'ArrowUp') return (e.preventDefault(), recall(1));
    if (e.key === 'ArrowDown') return (e.preventDefault(), recall(-1));
    if (e.key === 'Tab') {
      e.preventDefault();
      if (!value) cycleTab();
      else if (matches[0] && argIndex < 0) setValue(`${matches[0].name} `);
    }
  };

  const remaining = config.maxLength - Array.from(value).length;

  return (
    <div className="pointer-events-auto flex flex-col gap-1">
      <div className="flex items-center gap-2 rounded-xl border border-vc-pink/60 bg-[rgba(10,7,22,0.82)] px-3 py-2 shadow-[0_0_16px_rgba(255,62,165,0.3)] backdrop-blur-md">
        <span className="font-mono text-sm font-black text-vc-pink drop-shadow-[0_0_6px_#ff3ea5]">›</span>
        <input
          ref={inputRef}
          value={value}
          onChange={(e) => {
            setValue(Array.from(e.target.value).slice(0, config.maxLength).join(''));
            setCursor(null);
          }}
          onKeyDown={onKey}
          placeholder={config.text.placeholder}
          className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none select-text placeholder:text-vc-muted/70"
        />
        <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-vc-cyan">{TAB_LABELS[channel].toUpperCase()}</span>
        <span className="font-mono text-[10px] text-vc-muted">{remaining}</span>
      </div>

      {matches.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-white/10 bg-[rgba(10,7,22,0.82)] backdrop-blur-md">
          {matches.map((s) => {
            const active = argIndex >= 0 && s.name.toLowerCase() === command;
            const param = active ? s.params[argIndex] : undefined;
            return (
              <div key={s.name} className="border-b border-white/5 px-3 py-1.5 last:border-0">
                <div className="flex flex-wrap items-baseline gap-1.5 text-[13px]">
                  <span className="font-mono font-bold text-vc-cyan">{s.name}</span>
                  {s.params.map((p, i) => (
                    <span
                      key={i}
                      className={`rounded px-1 font-mono text-[11px] ${active && i === argIndex ? 'bg-vc-pink/25 text-white' : 'text-vc-muted'}`}
                    >
                      [{p.name}]
                    </span>
                  ))}
                </div>
                {(param?.help || s.help) && (
                  <div className="text-[11px] text-vc-muted">{param?.help ? `${param.name}: ${param.help}` : s.help}</div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
