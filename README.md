# bliss_chat

![Bliss Chat: frosted glass panel with neon accents, channel tabs and command suggestions](https://raw.githubusercontent.com/Bliss-Roleplay/bliss_chat/main/.github/cover.png)

A chat for FiveM that takes the place of the stock `chat` resource. It has proximity roleplay commands (`/me`, `/do`, `/looc`), floating 3D text above the speaker, channel tabs, staff chat, command suggestions with argument help, and a layout each player can change.

It keeps the stock chat's events and exports (`provide 'chat'`), so resources that depend on `chat` or send its events, like `chat:addMessage`, keep working. Messages are always shown as plain text: template markup is stripped and player input is never treated as HTML.

It works on Qbox and on servers without a framework. See [Supported frameworks](#supported-frameworks).

## Supported frameworks

`bliss_chat` talks to the framework only through `bliss_bridge` (`local bridge = require '@bliss_bridge'`). The bridge picks the adapter when it starts:

- **Qbox** (`qbx_core`): /me and /do show the character's name, staff chat uses ACE, and log lines go to the qbx_core logger.
- **Standalone** (no framework): needs only `ox_lib`. Players are identified by their FiveM license, /me and /do show the player's FiveM name, and staff chat uses ACE.
- **ESX and QBCore**: there is no adapter for them yet, so the bridge runs in standalone mode. It works the same as standalone: the FiveM name is shown, not the character name, and permissions are ACE.

If your Qbox core resource has another name, or you want no framework, set the adapter in `server.cfg` before the bridge starts: `set bliss:bridge:framework "qbx"` or `set bliss:bridge:framework "standalone"`.

## Setup

1. Stop FiveM's stock chat. Both provide `chat`, so they can't run together. Remove `ensure chat` from `server.cfg`. If it has `set resources_useSystemChat true` (txAdmin recipes such as Qbox's add it), change it to `set resources_useSystemChat false`. Otherwise the server starts its built-in chat as well, and it takes the `T` key.
2. Install `ox_lib` (Qbox servers already have it).
3. Install `bliss_lib`, the free library the Bliss products share: download it from https://github.com/Bliss-Roleplay/bliss_lib/releases/latest and put its `bliss_bridge` and `bliss_security` folders in your `resources` folder. Install it once, however many Bliss products you run. `bliss_chat` needs version 1.0.0 or newer, and the console says so if yours is older.

   Upgrading from `bliss_chat` 1.0.0? It came with its own copies of those two folders: delete them and install `bliss_lib` instead.
4. Download `bliss_chat` from https://github.com/Bliss-Roleplay/bliss_chat/releases/latest and put its `bliss_chat` folder in your `resources` folder. It holds only the chat, not the library.
5. Add them to `server.cfg` after `ox_lib` and, on Qbox, after `qbx_core`:

   ```cfg
   ensure ox_lib
   ensure qbx_core        # Qbox only
   ensure bliss_bridge
   ensure bliss_security
   ensure bliss_chat
   ```

   If `qbx_core` is installed but not started when `bliss_bridge` starts, the bridge stops with an error. That is a load order mistake: start `qbx_core` first.

6. Give your staff access to staff chat (`chat.admin` by default):

   ```cfg
   add_ace group.admin chat.admin allow
   ```

   Use any ACE group you have for staff.

## Features

- **Proximity RP & OOC commands:** `/me`, `/do`, and `/looc` reach only players within the configured range and in the same routing bucket. The server checks this with OneSync ped positions. `/ooc` is global. `/me` and `/do` use character names (the player's name when there is no character); `/looc`, `/ooc`, and `/staff` use player names. Server IDs can be toggled with `Config.ShowServerId`.
- **3D overhead text:** `/me` and `/do` lines float above the speaker's head for `Config.Overhead.seconds`. The server sends them only to in-range players; the client draws them only within `Config.Overhead.drawDistance` and while the speaker's ped is visible. Several lines stack per speaker. It can be turned off in config.
- **Channel tabs & staff chat:** Every message is tagged with a channel: `local`, `ooc`, `staff`, or `system` for everything else, including other resources' `chat:addMessage`. The tabs are All, Local, OOC, Staff and System, with unread counters on inactive tabs. The Staff tab only shows when the server confirms the player holds `ServerConfig.StaffPermission`. Click a tab, or press `Tab` while the input is empty, to switch. While typing, `Tab` completes the command. Plain text typed in Local, OOC, or Staff goes to that channel. In All (or System) it follows `ServerConfig.PlainText` (`'ooc'`, `'looc'`, or `'off'`).
- **Per-player layout settings:** Click the gear button in the chat header or run `/chatsettings` to drag the panel, resize it (corner handle or sliders), change text size and background opacity, show timestamps, pick a fade mode (Always visible / Only when active / Hidden), or reset to defaults. Preferences are saved on the player's PC with client resource KVP. `/toggleChat` cycles the three fade modes, like the stock command.
- **Input & scroll:** Opens with `T` (players can rebind it in GTA Settings → Key Bindings → FiveM). `Enter` sends, `Esc` closes, `↑`/`↓` recall history, and scrolling up pins your reading position with a "Jump to latest message" button.
- **Command suggestions:** Every command the player may run (by ACE) is suggested while typing. Scripts add help text and arguments with `chat:addSuggestion`.

## Commands

| Command | Who | What it does | Config |
|---|---|---|---|
| `/me <action>` | Everyone | In-character action to nearby players + overhead text | `Config.Channels.me` |
| `/do <description>` | Everyone | In-character scene/state to nearby players + overhead text | `Config.Channels['do']` |
| `/looc <message>` | Everyone | Local out-of-character chat to nearby players | `Config.Channels.looc` |
| `/ooc <message>` | Everyone | Global out-of-character chat | `Config.Channels.ooc` |
| `/staff <message>` | Staff (`chat.admin`) | Private chat reaching only players with staff chat permission | `Config.Channels.staff`, `ServerConfig.StaffPermission` |
| `/chatsettings` | Everyone | Opens or closes the saved layout settings panel | `Config.Settings` |
| `/toggleChat` | Everyone | Cycles fade mode: Always visible → Only when active → Hidden | `Config.Settings` |

### Avoiding command clashes

If your server already has a resource providing `/me`, `/do`, `/ooc`, or another command, disable or rename that channel in `config.lua`:

```lua
Config.Channels.me.enabled = false      -- leaves /me completely free for another resource
Config.Channels.ooc.command = 'global'  -- renames /ooc to /global
```

The client only registers commands that are enabled, and the server checks `enabled` before it delivers any message.

## Configuration

`config.lua` holds the shared display and command settings. Every client downloads it, so keep secrets out of it. `config.server.lua` holds the server-only rules.

| Key | Default | Purpose |
|---|---:|---|
| `Config.Key` | `'T'` | Default keybind to open the chat input. |
| `Config.MaxLength` | `256` | Maximum UTF-8 characters per submitted line. |
| `Config.MaxMessages` | `80` | Maximum messages kept in the panel. |
| `Config.FadeSeconds` | `12` | Idle seconds before "Only when active" mode fades out (`0` = never). |
| `Config.History` | `30` | Sent lines recalled with Up/Down arrows. |
| `Config.SuggestionLimit` | `6` | Maximum command suggestions shown at once. |
| `Config.Channels.me` | `enabled = true, command = 'me', range = 20.0, type = 'me'` | `/me` toggle, command name, proximity range, and accent type. |
| `Config.Channels['do']` | `enabled = true, command = 'do', range = 20.0, type = 'do'` | `/do` toggle, command name, proximity range, and accent type. |
| `Config.Channels.looc` | `enabled = true, command = 'looc', range = 20.0, type = 'looc'` | `/looc` toggle, command name, proximity range, and accent type. |
| `Config.Channels.ooc` | `enabled = true, command = 'ooc', type = 'ooc'` | `/ooc` toggle, command name, and accent type. |
| `Config.Channels.staff` | `enabled = true, command = 'staff', type = 'staff'` | `/staff` toggle, command name, and accent type. |
| `Config.ShowServerId` | `true` | Append `[serverId]` to speaker names. |
| `Config.Overhead.enabled` | `true` | Enable 3D overhead text for `/me` and `/do`. |
| `Config.Overhead.seconds` | `5` | Seconds each overhead line stays visible. |
| `Config.Overhead.drawDistance` | `18.0` | Maximum client draw distance in game units. |
| `Config.Overhead.maxPerPlayer` | `4` | Maximum stacked overhead lines per speaker. |
| `Config.Settings.key` | `'bliss_chat:settings'` | Client KVP key used to save layout settings. |
| `Config.Settings.defaults` | See `config.lua` | Default position, width, height, text size, opacity, fade mode, and timestamps. |
| `Config.Settings.limits` | See `config.lua` | Smallest and largest width, height, text size and opacity a player can set. |
| `Config.Types` | colour map | Hex accent colours by message `type`. |
| `Config.Text` | See `config.lua` | Client text: key bind name, placeholder, buttons and fade mode messages. |
| `ServerConfig.PlainText` | `'ooc'` | Where plain typed text on All/System goes: `'ooc'`, `'looc'`, or `'off'`. |
| `ServerConfig.OocLabel` / `LoocLabel` / `StaffLabel` | `'OOC'` / `'LOOC'` / `'STAFF'` | Prefixes shown on OOC, LOOC, and staff lines. |
| `ServerConfig.StaffPermission` | `'chat.admin'` | Permission required to read and send staff chat. |
| `ServerConfig.RateLimit` | `{ max = 4, window = 8000 }` | Rate limit for typed lines: `max` lines per `window` ms. |
| `ServerConfig.Text` | See `config.server.lua` | Server messages: the chat title, "plain chat is off", "unknown command" and "no staff permission". |

## Logs

Every `/me`, `/do`, `/looc`, `/ooc` and `/staff` line (typed or by command) is logged under the category `chat`: it prints in the server console, and on Qbox it also goes to the qbx_core logger. To send these lines to a Discord webhook, set a server-only convar in `server.cfg` before the resources start (`set`, never `setr`):

```cfg
set bliss:bridge:webhook:chat "https://discord.com/api/webhooks/..."
```

## Client & Server API

```lua
-- Client
exports.bliss_chat:addMessage({ args = { 'SYSTEM', 'Welcome back.' }, type = 'system' })
exports.bliss_chat:addSuggestion('/wave', 'Wave to someone', { { name = 'name', help = 'Optional name' } })
TriggerEvent('chat:addMessage', { args = { 'SYSTEM', 'Server restart soon.' }, type = 'info' })
local open = exports.bliss_chat:isOpen()

-- Server
exports.bliss_chat:addMessage(target, { args = { 'SYSTEM', 'Hello.' }, type = 'info' }) -- omit target or pass -1 for everyone
```

When `bliss_chat` starts on the client it fires `chat:client:ready`. Resources that add client-side suggestions should add them again on that event, so they survive a chat restart.

## Cfx compatibility

| Stock API | Side | Status | Notes |
|---|---|---|---|
| `chat:addMessage` | Client event | Supported | Supports `args`, RGB `color`, `type`, `channel`, inline/named templates, and `multiline`. Markup is stripped; unmarked messages go to System. |
| `chat:addSuggestion`, `chat:addSuggestions`, `chat:removeSuggestion` | Client events | Supported | Local suggestions; server command suggestions refresh automatically. |
| `chat:addTemplate` | Client event | Partial | Named templates render as plain text with HTML tags removed. |
| `chat:clear` | Client event | Supported | Clears the local message log and unread badges. |
| `chatMessage` | Client event | Partial | Legacy display; prefer `chat:addMessage`. |
| `chatMessage` | Server event | Partial | Emitted for OOC and LOOC lines (typed or by command) and unknown commands, with `author` = player name and `body` = typed text, so legacy handlers can inspect or cancel them. Not for `/me`, `/do` or `/staff`. |
| `chat:addMode`, `chat:removeMode` | Client events | No-op | Accepted with a one-time notice. |
| `addMessage`, `addSuggestion`, `isOpen` | Client exports | Supported | First two match stock chat; `isOpen` is specific to `bliss_chat`. |
| `addMessage` | Server export | Supported | Sends straight to target(s) without running message hooks, matching stock chat. |
| `registerMessageHook` | Server export | Partial | Update, cancel, routing, and automatic cleanup on owner resource stop work; `setSeObject` is a no-op. |
| `registerMode` | Server export | No-op | Chat modes are not supported. |

## Support

Questions, bugs and ideas: the [Bliss Assets Discord](https://discord.gg/ADaMHASTcR).

## Updating

When a newer version is out, the server console says so at start. Download it from https://github.com/Bliss-Roleplay/bliss_chat/releases/latest, then:

1. Stop the server.
2. Replace the `bliss_chat` folder with the new one.
3. Copy your changes from the old `config.lua` and `config.server.lua` into the new ones.
4. Start the server.

Release notes: https://github.com/Bliss-Roleplay/bliss_chat/releases. To turn the check off, set `bliss:chat:updateCheck false` in server.cfg.

## Build the interface

`web/dist` is prebuilt, so the resource runs as it is. The interface source is in `web/src`. To change it, install Node.js 20 or newer, then:

```sh
cd web
npm install
npm run build
```

`npm run dev` serves it in a browser while you work on it.

## License

`bliss_chat` is free and open-source software under the **GNU General Public License v3.0 (GPL-3.0)**. Copyright (c) 2026 Bliss RP. See `LICENSE` for the full license text.

The bridge (`bliss_bridge`) and security engine (`bliss_security`) come with `bliss_lib`, not with `bliss_chat`, and are licensed separately under the **PolyForm Perimeter License 1.0.0** (see their `LICENSE` files).

**Additional permission under GNU GPL version 3, section 7.** If you combine `bliss_chat` with `bliss_bridge` or `bliss_security`, including by loading their code into the same Lua runtime with `require`, the copyright holders of `bliss_chat` give you permission to convey the combined work. `bliss_bridge` and `bliss_security` stay under their own license, and the GNU GPL still applies to all of `bliss_chat`'s own code. You may remove this permission from a modified version of `bliss_chat`; if you do, delete this paragraph.
