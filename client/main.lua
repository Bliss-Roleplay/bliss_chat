-- bliss_chat / client/main.lua
-- The chat panel, RP commands, overhead 3D text, and saved layout settings.
-- Speaks the cfx chat events, so every resource that used 'chat' still works:
--   chat:addMessage({ args, color?, template?, type? })  · chatMessage(author, color, text)
--   chat:addSuggestion(name, help, params) · chat:addSuggestions(list) · chat:removeSuggestion(name) · chat:clear
-- Messages are shown as text, never HTML: a template's {0} {1} are filled in and its tags are stripped.

local bridge = require '@bliss_bridge'

VcChat = {}

local open = false
local settingsOpen = false
local suggestions = {}    -- [name] = { name, help, params }
local serverCommands = {} -- names last sent by the server (replaced on each refresh)
local templates = {}
local dirty = false
local modeWarnings = {}
local hidden = false
local allowedChannels = { staff = false }
local overhead = {}
local overheadRunning = false

local VALID_CHANNELS = { ['local'] = true, ooc = true, staff = true, system = true }
local FADE_MODES = { 'always', 'active', 'hidden' }

local function copyDefaults()
    local copy = {}
    for k, v in pairs(Config.Settings.defaults) do copy[k] = v end
    return copy
end

local settings = copyDefaults()

local function nui(action, data) SendNUIMessage({ action = action, data = data }) end

local function syncFocus()
    local active = open or settingsOpen
    SetNuiFocus(active, active)
end

local function clamp(value, min, max) return math.min(max, math.max(min, value)) end

local function sanitizeSettings(raw)
    local next = copyDefaults()
    if type(raw) ~= 'table' then return next end
    local limits = Config.Settings.limits
    local left = tonumber(raw.left)
    local top = tonumber(raw.top)
    local width = tonumber(raw.width)
    local height = tonumber(raw.height)
    local textSize = tonumber(raw.textSize)
    local opacity = tonumber(raw.opacity)

    if left then next.left = math.max(0, math.floor(left)) end
    if top then next.top = math.max(0, math.floor(top)) end
    if width then next.width = clamp(math.floor(width), limits.width.min, limits.width.max) end
    if height then next.height = clamp(math.floor(height), limits.height.min, limits.height.max) end
    if textSize then next.textSize = clamp(math.floor(textSize), limits.textSize.min, limits.textSize.max) end
    if opacity then next.opacity = clamp(math.floor(opacity), limits.opacity.min, limits.opacity.max) end
    if raw.fadeMode == 'always' or raw.fadeMode == 'active' or raw.fadeMode == 'hidden' then
        next.fadeMode = raw.fadeMode
    end
    if type(raw.timestamps) == 'boolean' then next.timestamps = raw.timestamps end
    return next
end

local function saveSettings(next)
    settings = sanitizeSettings(next)
    SetResourceKvp(Config.Settings.key, json.encode(settings))
    nui('settings', settings)
end

function VcChat.pushConfig()
    nui('config', {
        maxLength = Config.MaxLength,
        maxMessages = Config.MaxMessages,
        fadeSeconds = Config.FadeSeconds,
        history = Config.History,
        suggestionLimit = Config.SuggestionLimit,
        types = Config.Types,
        text = Config.Text,
        channels = Config.Channels,
        showServerId = Config.ShowServerId,
        overhead = Config.Overhead,
        defaults = Config.Settings.defaults,
        limits = Config.Settings.limits,
    })
end

-- ─── Messages ───────────────────────────────────────────────
local function text(v)
    if v == nil then return nil end
    local value = tostring(v)
    local ok, length = pcall(utf8.len, value)
    if not ok or not length then return '' end
    if length > 1000 then value = value:sub(1, utf8.offset(value, 1001) - 1) end
    return value
end

local function truncateUtf8(value, maxChars)
    local ok, length = pcall(utf8.len, value)
    if not ok or not length then return '' end
    if length <= maxChars then return value end
    local cut = utf8.offset(value, maxChars + 1)
    return (cut and value:sub(1, cut - 1) or value) .. '...'
end

local function fillTemplate(template, args)
    -- Strip template markup before inserting values so angle brackets from message text stay ordinary text.
    template = template:gsub('<[^>]*>', '')
    return template:gsub('{(%d+)}', function(n) return args[tonumber(n) + 1] or '' end)
end

local function channelFor(message)
    if type(message.channel) == 'string' and VALID_CHANNELS[message.channel] then
        return message.channel
    end
    local msgType = message.type
    if msgType == 'me' or msgType == 'do' or msgType == 'looc' then return 'local' end
    if msgType == 'ooc' then return 'ooc' end
    if msgType == 'staff' then return 'staff' end
    return 'system'
end

local function addMessage(message)
    if type(message) == 'string' then message = { args = { message } } end
    if type(message) ~= 'table' then return end
    local args = {}
    for i, a in ipairs(type(message.args) == 'table' and message.args or {}) do args[i] = text(a) end

    local author, body
    local template = type(message.template) == 'string' and message.template or nil
    if not template and type(message.templateId) == 'string' then template = templates[message.templateId] end
    if template then
        body = fillTemplate(template, args)
    elseif #args >= 2 then
        author = args[1]
        body = table.concat(args, ' ', 2)
    else
        body = args[1] or text(message.message) or ''
    end
    body = text(body) or ''
    if body == '' and not author then return end

    local color = message.color
    if type(color) == 'table' and #color >= 3 then
        color = ('#%02x%02x%02x'):format(
            math.floor(tonumber(color[1]) or 255) & 255,
            math.floor(tonumber(color[2]) or 255) & 255,
            math.floor(tonumber(color[3]) or 255) & 255
        )
    else
        color = nil
    end

    nui('message', {
        author = author,
        text = body,
        color = color,
        type = type(message.type) == 'string' and Config.Types[message.type] and message.type or nil,
        channel = channelFor(message),
        multiline = message.multiline == true,
    })
end

RegisterNetEvent('chat:addMessage', addMessage)
RegisterNetEvent('chatMessage', function(author, color, body)
    addMessage({ color = color, args = (author and author ~= '') and { author, body } or { body } })
end)
RegisterNetEvent('chat:clear', function() nui('clear') end)
RegisterNetEvent('chat:addTemplate', function(id, html)
    if type(id) == 'string' and id ~= '' and type(html) == 'string' then templates[id] = html end
end)

local function unsupportedMode(event)
    if modeWarnings[event] then return end
    modeWarnings[event] = true
    print(('chat modes are not supported by %s'):format(cache.resource))
end
RegisterNetEvent('chat:addMode', function() unsupportedMode('chat:addMode') end)
RegisterNetEvent('chat:removeMode', function() unsupportedMode('chat:removeMode') end)

-- ─── Suggestions ────────────────────────────────────────────
local function pushSuggestions()
    if not dirty or hidden or not open then return end
    dirty = false
    local list = {}
    for _, s in pairs(suggestions) do list[#list + 1] = s end
    table.sort(list, function(a, b) return a.name < b.name end)
    nui('suggestions', list)
end

local function addSuggestion(name, help, params)
    if type(name) ~= 'string' or name == '' then return end
    if name:sub(1, 1) ~= '/' then name = '/' .. name end
    local list = {}
    for i, p in ipairs(type(params) == 'table' and params or {}) do
        list[i] = { name = text(p.name) or '', help = text(p.help) or '' }
    end
    local current = suggestions[name]
    -- A bare refresh entry (from the command list) never overwrites real help text.
    if current and (help == nil or help == '') and #list == 0 then return end
    suggestions[name] = { name = name, help = text(help) or '', params = list }
    dirty = true
end

local function removeSuggestion(name)
    if type(name) ~= 'string' then return end
    if name:sub(1, 1) ~= '/' then name = '/' .. name end
    if suggestions[name] then suggestions[name] = nil; dirty = true end
end

RegisterNetEvent('chat:addSuggestion', addSuggestion)
RegisterNetEvent('chat:addSuggestions', function(list)
    for _, s in ipairs(type(list) == 'table' and list or {}) do
        if type(s) == 'table' then addSuggestion(s.name, s.help, s.params) end
    end
end)
RegisterNetEvent('chat:removeSuggestion', removeSuggestion)
VcChat.addSuggestion = addSuggestion

local function syncStaffSuggestion()
    local cfg = Config.Channels.staff
    if not cfg or not cfg.enabled or type(cfg.command) ~= 'string' or cfg.command == '' then return end
    if allowedChannels.staff then
        addSuggestion('/' .. cfg.command, cfg.help, { { name = cfg.arg, help = cfg.argHelp } })
    else
        removeSuggestion('/' .. cfg.command)
    end
    pushSuggestions()
end

RegisterNetEvent('bliss_chat:client:channels', function(channels)
    allowedChannels = { staff = type(channels) == 'table' and channels.staff == true }
    nui('channels', allowedChannels)
    syncStaffSuggestion()
end)

-- Server commands this player may run (filtered by ACE on the server). Replaces the previous list.
RegisterNetEvent('bliss_chat:client:commands', function(list)
    if type(list) ~= 'table' then return end
    local fresh = {}
    for _, s in ipairs(list) do
        if type(s) == 'table' and type(s.name) == 'string' then fresh[s.name] = true; addSuggestion(s.name) end
    end
    for name in pairs(serverCommands) do
        local s = suggestions[name]
        if not fresh[name] and s and s.help == '' and #s.params == 0 then suggestions[name] = nil; dirty = true end
    end
    serverCommands = fresh
    pushSuggestions()
end)

local function refreshClientCommands()
    local staffCmd = Config.Channels.staff and Config.Channels.staff.enabled and Config.Channels.staff.command or nil
    for _, c in ipairs(GetRegisteredCommands()) do
        local name = c.name
        if name:match('^[%w_%-]+$') and name:sub(1, 1) ~= '_' then
            if not (staffCmd and name == staffCmd and not allowedChannels.staff) then
                addSuggestion('/' .. name)
            end
        end
    end
end

-- ─── Overhead 3D text ───────────────────────────────────────
local function hexToRgb(hex)
    if type(hex) ~= 'string' then return 255, 255, 255 end
    local r, g, b = hex:match('^#?(%x%x)(%x%x)(%x%x)$')
    if not r then return 255, 255, 255 end
    return tonumber(r, 16) or 255, tonumber(g, 16) or 255, tonumber(b, 16) or 255
end

local function startOverheadLoop()
    if overheadRunning then return end
    overheadRunning = true

    CreateThread(function()
        local GetGameTimer = GetGameTimer
        local GetPlayerFromServerId = GetPlayerFromServerId
        local GetPlayerPed = GetPlayerPed
        local PlayerPedId = PlayerPedId
        local DoesEntityExist = DoesEntityExist
        local IsEntityVisible = IsEntityVisible
        local IsEntityOnScreen = IsEntityOnScreen
        local GetEntityCoords = GetEntityCoords
        local SetDrawOrigin = SetDrawOrigin
        local SetTextScale = SetTextScale
        local SetTextFont = SetTextFont
        local SetTextCentre = SetTextCentre
        local SetTextColour = SetTextColour
        local SetTextOutline = SetTextOutline
        local BeginTextCommandDisplayText = BeginTextCommandDisplayText
        local AddTextComponentSubstringPlayerName = AddTextComponentSubstringPlayerName
        local EndTextCommandDisplayText = EndTextCommandDisplayText
        local ClearDrawOrigin = ClearDrawOrigin
        local Wait = Wait

        while #overhead > 0 do
            local now = GetGameTimer()
            for i = #overhead, 1, -1 do
                if overhead[i].expires <= now then table.remove(overhead, i) end
            end
            if #overhead == 0 then break end

            local drew = false
            if Config.Overhead.enabled and not hidden then
                local meCoords = GetEntityCoords(PlayerPedId())
                local maxDist = Config.Overhead.drawDistance
                local stacks = {}
                for i = #overhead, 1, -1 do
                    local line = overhead[i]
                    local player = GetPlayerFromServerId(line.source)
                    local ped = player ~= -1 and GetPlayerPed(player) or 0
                    if ped ~= 0 and DoesEntityExist(ped) and IsEntityVisible(ped) and IsEntityOnScreen(ped) then
                        local coords = GetEntityCoords(ped)
                        if #(coords - meCoords) <= maxDist then
                            drew = true
                            local slot = (stacks[line.source] or 0) + 1
                            stacks[line.source] = slot
                            SetDrawOrigin(coords.x, coords.y, coords.z + 1.05, 0)
                            SetTextScale(0.32, 0.32)
                            SetTextFont(4)
                            SetTextCentre(true)
                            SetTextColour(line.r, line.g, line.b, 235)
                            SetTextOutline()
                            BeginTextCommandDisplayText('STRING')
                            AddTextComponentSubstringPlayerName(line.display)
                            EndTextCommandDisplayText(0.0, -0.028 * (slot - 1))
                            ClearDrawOrigin()
                        end
                    end
                end
            end

            Wait(drew and 0 or 250)
        end
        overheadRunning = false
    end)
end

RegisterNetEvent('bliss_chat:client:overhead', function(line)
    if not Config.Overhead.enabled then return end
    if type(line) ~= 'table' or type(line.source) ~= 'number' or type(line.text) ~= 'string' then return end

    -- GTA text formatting codes (~r~, ~n~, ...) would let a player restyle the text over their head.
    local body = truncateUtf8(line.text:gsub('~', ''), 94)
    if body == '' then return end
    local display = line.type == 'do' and body or ('* %s'):format(body)
    local r, g, b = hexToRgb(Config.Types[line.type])

    local cap = Config.Overhead.maxPerPlayer
    local count = 0
    local oldestIndex
    for i = 1, #overhead do
        if overhead[i].source == line.source then
            count = count + 1
            if not oldestIndex then oldestIndex = i end
        end
    end
    if count >= cap and oldestIndex then table.remove(overhead, oldestIndex) end

    overhead[#overhead + 1] = {
        source = line.source,
        display = display,
        r = r,
        g = g,
        b = b,
        expires = GetGameTimer() + (tonumber(line.seconds) or Config.Overhead.seconds) * 1000,
    }
    startOverheadLoop()
end)

-- ─── Input & Settings ───────────────────────────────────────
local function setOpen(on)
    if open == on then return end
    open = on
    syncFocus()
    if on then
        refreshClientCommands()
        pushSuggestions()
    end
    nui('input', on)
end

local function setSettingsOpen(on)
    local next = on == true
    if settingsOpen == next then return end
    settingsOpen = next
    syncFocus()
    nui('settingsOpen', settingsOpen)
end

local function canOpen()
    if open or IsPauseMenuActive() or IsNuiFocused() then return false end
    return true
end

lib.addKeybind({
    name = 'bliss_chat_open',
    description = Config.Text.keybind,
    defaultKey = Config.Key,
    onReleased = function() if canOpen() then setOpen(true) end end,
})

RegisterNUICallback('submit', function(body, cb)
    cb(true)
    if settingsOpen then setSettingsOpen(false) end
    setOpen(false)
    local line = type(body) == 'table' and type(body.text) == 'string' and body.text or ''
    line = line:gsub('[%c]', ' '):gsub('^%s+', ''):gsub('%s+$', '')
    local ok, length = pcall(utf8.len, line)
    if not ok or not length then return end
    if length > Config.MaxLength then line = line:sub(1, utf8.offset(line, Config.MaxLength + 1) - 1) end
    if line == '' then return end
    if line:sub(1, 1) == '/' then
        ExecuteCommand(line:sub(2))
    else
        local channel = type(body.channel) == 'string' and body.channel or 'all'
        TriggerServerEvent('bliss_chat:server:say', { channel = channel, text = line })
    end
end)

RegisterNUICallback('settings', function(body, cb)
    cb(true)
    if type(body) ~= 'table' then return end
    saveSettings(body)
end)

RegisterNUICallback('settingsOpen', function(body, cb)
    cb(true)
    setSettingsOpen(body == true)
end)

RegisterNUICallback('close', function(_, cb)
    cb(true)
    open = false
    settingsOpen = false
    syncFocus()
    nui('input', false)
    nui('settingsOpen', false)
end)

local function loadSettings()
    local saved = GetResourceKvpString(Config.Settings.key)
    if saved and saved ~= '' then
        local ok, value = pcall(json.decode, saved)
        if ok and type(value) == 'table' then
            settings = sanitizeSettings(value)
        end
    end
    nui('settings', settings)
end

local function cycleFadeMode()
    local nextMode = FADE_MODES[1]
    for i, mode in ipairs(FADE_MODES) do
        if settings.fadeMode == mode then
            nextMode = FADE_MODES[i % #FADE_MODES + 1]
            break
        end
    end
    settings.fadeMode = nextMode
    saveSettings(settings)
    bridge.notify({ description = Config.Text.fadeModes[nextMode] or nextMode, type = 'info', duration = 2000 })
end

RegisterCommand('chatsettings', function()
    if hidden then return end
    setSettingsOpen(not settingsOpen)
end, false)
addSuggestion('/chatsettings', Config.Text.settingsHelp)

RegisterCommand('toggleChat', cycleFadeMode, false)
addSuggestion('/toggleChat', Config.Text.toggleHelp)

for channel, definition in pairs(Config.Channels) do
    if definition.enabled and type(definition.command) == 'string' and definition.command:match('^[%w_%-]+$') then
        RegisterCommand(definition.command, function(_, args, raw)
            local msg = type(raw) == 'string' and raw:match('^%S+%s+(.+)$') or table.concat(args or {}, ' ')
            if msg and msg ~= '' then TriggerServerEvent('bliss_chat:server:say', { channel = channel, text = msg }) end
        end, false)
        if channel ~= 'staff' then
            addSuggestion('/' .. definition.command, definition.help, { { name = definition.arg, help = definition.argHelp } })
        end
    end
end

-- Hidden behind the pause menu and full-screen menus.
CreateThread(function()
    while true do
        local now = IsPauseMenuActive() or IsScreenFadedOut()
        if now ~= hidden then
            hidden = now
            nui('hidden', now)
            if now and (open or settingsOpen) then
                open = false
                settingsOpen = false
                syncFocus()
                nui('input', false)
                nui('settingsOpen', false)
            end
        end
        pushSuggestions()
        Wait(400)
    end
end)

CreateThread(function()
    SetTextChatEnabled(false)
    Wait(500)
    VcChat.pushConfig()
    loadSettings()
    TriggerEvent('chat:client:ready')
    TriggerServerEvent('bliss_chat:server:init')
end)

AddEventHandler('onResourceStop', function(resource)
    if resource == cache.resource and (open or settingsOpen) then SetNuiFocus(false, false) end
end)

VcChat.addMessage = addMessage
function VcChat.isOpen() return open end
