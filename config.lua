-- bliss_chat / config.lua (shared, display only)

Config = {}

Config.Key = 'T'                  -- opens the chat input (players can rebind it in GTA settings → FiveM)
Config.MaxLength = 256            -- characters per typed line
Config.MaxMessages = 80           -- lines kept in the panel
Config.FadeSeconds = 12           -- the panel fades out after this long without new lines (0 = never)
Config.History = 30               -- sent lines recalled with the up / down arrows
Config.SuggestionLimit = 6        -- command suggestions shown at once

-- Set enabled = false on any channel to disable it and leave its command name free for another resource.
-- Change command to rename it. Ranges apply on the server within the same routing bucket.
Config.Channels = {
    me = { enabled = true, command = 'me', range = 20.0, type = 'me', help = 'Describe an in-character action (nearby)', arg = 'action', argHelp = 'what your character does' },
    ['do'] = { enabled = true, command = 'do', range = 20.0, type = 'do', help = 'Describe an in-character scene or state (nearby)', arg = 'description', argHelp = 'what others observe' },
    looc = { enabled = true, command = 'looc', range = 20.0, type = 'looc', help = 'Local out-of-character chat (nearby)', arg = 'message', argHelp = 'text' },
    ooc = { enabled = true, command = 'ooc', type = 'ooc', help = 'Global out-of-character chat', arg = 'message', argHelp = 'text' },
    staff = { enabled = true, command = 'staff', type = 'staff', help = 'Private staff chat', arg = 'message', argHelp = 'text' },
}

Config.ShowServerId = true        -- append [id] to speaker names

-- 3D floating text above speakers for /me and /do lines.
Config.Overhead = {
    enabled = true,
    seconds = 5,
    drawDistance = 18.0,
    maxPerPlayer = 4,
}

-- Per-PC layout settings persisted via client resource KVP.
Config.Settings = {
    key = 'bliss_chat:settings',
    defaults = {
        left = 24,
        top = 24,
        width = 460,
        height = 280,
        textSize = 13,
        opacity = 62,
        fadeMode = 'active',
        timestamps = false,
    },
    limits = {
        width = { min = 300, max = 760 },
        height = { min = 140, max = 560 },
        textSize = { min = 10, max = 20 },
        opacity = { min = 10, max = 95 },
    },
}

Config.Text = {
    keybind = 'Chat: type a message or command',
    placeholder = 'Say something, or / for commands',
    newMessages = 'New messages',
    jumpToLatest = 'Jump to latest message',
    settingsHelp = 'Open chat layout settings',
    toggleHelp = 'Cycle chat visibility (always / active / hidden)',
    fadeModes = {
        always = 'Chat visibility: Always visible',
        active = 'Chat visibility: Only when active',
        hidden = 'Chat visibility: Hidden',
    },
}

-- Accent colour per message type (chat:addMessage { type = '...' }). A message without a type uses its color
-- field (cfx chat RGB) or 'default'.
Config.Types = {
    default = '#b9b3d6',
    ooc     = '#2de2e6',
    me      = '#ff7bbf',
    ['do']  = '#ffd166',
    looc    = '#8fd3ff',
    system  = '#ff9f43',
    staff   = '#ff3ea5',
    error   = '#ff4d6d',
    success = '#4ade80',
    info    = '#8fd3ff',
}
