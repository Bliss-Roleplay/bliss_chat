-- bliss_chat / server/main.lua
-- Proximity RP channels (/me, /do, /looc), global /ooc, staff chat, cfx chat compatibility, and message hooks.

local bridge = require '@bliss_bridge'
local hooks, nextHook = {}, 0
local modeWarningPrinted = false
local RAW_TEXT_CAP = 4096

local VALID_CHANNELS = { me = true, ['do'] = true, looc = true, ooc = true, staff = true }
local LOCAL_CHANNELS = { me = true, ['do'] = true, looc = true }

local function send(target, message)
    TriggerClientEvent('chat:addMessage', target, message)
end

local function normalizeText(value, maxLength)
    if type(value) ~= 'string' or #value > RAW_TEXT_CAP then return nil end
    local ok, length = pcall(utf8.len, value)
    if not ok or not length then return nil end
    value = value:gsub('[%c]', ' '):gsub('^%s+', ''):gsub('%s+$', '')
    if value == '' then return nil end
    ok, length = pcall(utf8.len, value)
    if not ok or not length then return nil end
    if length > maxLength then
        local endByte = utf8.offset(value, maxLength + 1)
        value = value:sub(1, endByte and endByte - 1 or #value)
    end
    return value
end

local function route(target, message)
    if type(target) == 'table' then
        for _, player in ipairs(target) do send(player, message) end
    elseif type(target) == 'number' then
        send(target, message)
    end
end

local function routeOverhead(target, payload)
    if type(target) == 'table' then
        for _, player in ipairs(target) do
            TriggerClientEvent('bliss_chat:client:overhead', player, payload)
        end
    elseif type(target) == 'number' then
        TriggerClientEvent('bliss_chat:client:overhead', target, payload)
    end
end

local function runHooks(src, message, target)
    local canceled = false
    local routing = target
    local hookRef = {
        updateMessage = function(updated)
            if type(updated) == 'table' then message = updated end
        end,
        cancel = function() canceled = true end,
        setRouting = function(nextTarget)
            if type(nextTarget) == 'number' or type(nextTarget) == 'table' then routing = nextTarget end
        end,
        setSeObject = function() end,
    }

    for _, entry in ipairs(hooks) do
        local ok, err = pcall(entry.fn, src, message, hookRef)
        if not ok then
            bridge.log('errors', 'chat_hook_error', 'warn', src, { resource = entry.owner, error = tostring(err) })
        end
        if canceled then break end
    end
    return message, routing, canceled
end

-- A player's line, as stock chat routes it: hooks first, then (with an author) the legacy chatMessage event
-- (author = the player's name, body = the text), which any handler can cancel to take the line over. Without a target
-- it is not shown.
local function deliver(src, message, target, author, body)
    local outMessage, routing, canceled = runHooks(src, message, target)
    if canceled then return false end
    if author then
        TriggerEvent('chatMessage', src, author, body)
        if WasEventCanceled() then return false end
    end
    if routing then route(routing, outMessage) end
    return true, outMessage, routing
end

VcChat = VcChat or {}
VcChat.normalizeText = normalizeText
VcChat.runHooks = runHooks
VcChat.deliver = deliver

function VcChat.registerMessageHook(fn, owner)
    if fn == nil then return false end
    nextHook = nextHook + 1
    hooks[#hooks + 1] = { id = nextHook, fn = fn, owner = owner or 'unknown' }
    return true
end

local function warnModes()
    if modeWarningPrinted then return end
    modeWarningPrinted = true
    print(('chat modes are not supported by %s'):format(GetCurrentResourceName()))
end

function VcChat.registerMode()
    warnModes()
    return false
end

local function removeOwner(owner)
    for i = #hooks, 1, -1 do
        if hooks[i].owner == owner then table.remove(hooks, i) end
    end
end

AddEventHandler('onResourceStop', removeOwner)
AddEventHandler('chat:addMode', warnModes)
AddEventHandler('chat:removeMode', warnModes)

local function fallbackName(src)
    return GetPlayerName(src) or ('#%d'):format(src)
end

local function playerName(src, useCharacter)
    return (useCharacter and bridge.getCharacterName(src)) or fallbackName(src)
end

local function targetsInRange(src, range)
    local sourcePed = GetPlayerPed(src)
    if sourcePed == 0 then return {} end
    local sourceCoords = GetEntityCoords(sourcePed)
    local bucket = GetPlayerRoutingBucket(src)
    local targets = {}
    for _, id in ipairs(GetPlayers()) do
        local target = tonumber(id)
        if target and GetPlayerRoutingBucket(target) == bucket then
            local ped = GetPlayerPed(target)
            if ped ~= 0 and #(GetEntityCoords(ped) - sourceCoords) <= range then
                targets[#targets + 1] = target
            end
        end
    end
    return targets
end

local function staffTargets()
    local targets = {}
    for _, id in ipairs(GetPlayers()) do
        local player = tonumber(id)
        if player and bridge.can(player, ServerConfig.StaffPermission) then
            targets[#targets + 1] = player
        end
    end
    return targets
end

local function messageFor(src, channel, text)
    local cfg = Config.Channels[channel]
    local name = playerName(src, channel == 'me' or channel == 'do')
    if Config.ShowServerId then name = ('%s [%d]'):format(name, src) end

    local label
    if channel == 'me' then
        label = ('* %s'):format(name)
    elseif channel == 'do' then
        label = name
    elseif channel == 'looc' then
        label = ('%s | %s'):format(ServerConfig.LoocLabel, name)
    elseif channel == 'staff' then
        label = ('%s | %s'):format(ServerConfig.StaffLabel, name)
    else
        label = ('%s | %s'):format(ServerConfig.OocLabel, name)
    end

    return {
        channel = LOCAL_CHANNELS[channel] and 'local' or channel,
        type = cfg.type,
        multiline = true,
        args = { label, text },
    }
end

local function deliverChannel(src, channel, rawText)
    local cfg = Config.Channels[channel]
    if not cfg or cfg.enabled ~= true then return false, 'disabled' end
    if channel == 'staff' and not bridge.can(src, ServerConfig.StaffPermission) then
        return false, 'no_permission'
    end

    local text = normalizeText(rawText, Config.MaxLength)
    if not text or text:sub(1, 1) == '/' then return false, 'invalid_text' end

    local target
    if LOCAL_CHANNELS[channel] then
        target = targetsInRange(src, tonumber(cfg.range) or 20.0)
    elseif channel == 'staff' then
        target = staffTargets()
    else
        target = -1
    end

    -- Only the chat lines (OOC, LOOC) reach legacy chatMessage handlers: an old proximity chat script that cancels and
    -- re-sends lines would otherwise leak /staff, and /me and /do are commands in stock chat.
    local message = messageFor(src, channel, text)
    local legacyAuthor = (channel == 'ooc' or channel == 'looc') and fallbackName(src) or nil
    local ok, _, finalRouting = deliver(src, message, target, legacyAuthor, text)
    if not ok then return false, 'canceled' end

    bridge.log('chat', ('channel_%s'):format(channel), 'info', src, { text = text })
    if Config.Overhead.enabled and (channel == 'me' or channel == 'do') and finalRouting then
        routeOverhead(finalRouting, {
            source = src,
            text = text,
            type = channel,
            seconds = Config.Overhead.seconds,
        })
    end
    return true
end

bridge.registerSecureEvent('bliss_chat:server:say', {
    requireCharacter = false,
    rateLimit = ServerConfig.RateLimit,
    schema = { channel = 'string', text = 'string' },
}, function(src, payload)
    local channel = payload.channel
    if channel == 'all' or channel == 'system' then channel = ServerConfig.PlainText end
    if channel == 'local' then channel = 'looc' end
    if channel == 'off' then
        send(src, { channel = 'system', type = 'error', args = { ServerConfig.Text.title, ServerConfig.Text.plainTextOff } })
        return
    end
    if not VALID_CHANNELS[channel] then return end

    local ok, reason = deliverChannel(src, channel, payload.text)
    if not ok and reason == 'no_permission' then
        send(src, { channel = 'system', type = 'error', args = { ServerConfig.Text.title, ServerConfig.Text.staffDenied } })
    end
end)

VcChat.deliverChannel = deliverChannel

local function sendChannelAccess(src)
    TriggerClientEvent('bliss_chat:client:channels', src, {
        staff = bridge.can(src, ServerConfig.StaffPermission),
    })
end

-- An unregistered /command reaches the stock fallback event.
AddEventHandler('__cfx_internal:commandFallback', function(command)
    local src = source
    if type(command) ~= 'string' then return CancelEvent() end
    -- Legacy scripts may take the line over (chatMessage); otherwise only the player sees "Unknown command".
    if deliver(src, { multiline = true, args = { '/' .. command } }, nil, GetPlayerName(src) or '', '/' .. command) then
        send(src, {
            channel = 'system',
            type = 'error',
            args = { ServerConfig.Text.title, (ServerConfig.Text.unknownCommand):format((command:match('^%S+') or ''):sub(1, 32)) },
        })
    end
    CancelEvent()
end)

-- Unrestricted commands are visible to everyone; restricted commands require their command.<name> ACE.
local function suggestionsFor(src)
    local list = {}
    for _, command in ipairs(GetRegisteredCommands()) do
        local name = command.name
        if name:match('^[%w_%-]+$') and name:sub(1, 1) ~= '_' and (not command.restricted or IsPlayerAceAllowed(src, ('command.%s'):format(name))) then
            list[#list + 1] = { name = '/' .. name, help = '' }
        end
    end
    return list
end

local function refresh(src)
    TriggerClientEvent('bliss_chat:client:commands', src, suggestionsFor(src))
    sendChannelAccess(src)
end

bridge.registerSecureEvent('bliss_chat:server:init', { requireCharacter = false, rateLimit = { max = 3, window = 10000 } }, refresh)
bridge.onCharacterLoaded(function(src) refresh(src) end)

local pending = false
local function refreshAll()
    if pending then return end
    pending = true
    SetTimeout(2000, function()
        pending = false
        for _, id in ipairs(GetPlayers()) do refresh(tonumber(id)) end
    end)
end
AddEventHandler('onServerResourceStart', refreshAll)
AddEventHandler('onServerResourceStop', refreshAll)

-- Like stock chat, a resource's message goes straight out: message hooks see only player lines.
function VcChat.addMessage(target, message)
    if message == nil then message, target = target, -1 end
    if type(message) == 'string' then message = { args = { message } } end
    if type(message) ~= 'table' then return end
    route(target or -1, message)
end
