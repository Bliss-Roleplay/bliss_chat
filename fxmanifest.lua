fx_version 'cerulean'
game 'gta5'
lua54 'yes'
use_experimental_fxv2_oal 'yes'

name 'bliss_chat'
author 'Bliss RP'
description 'Bliss RP chat: frosted glass panel with neon accents, command suggestions with argument help. Drop-in for the cfx chat resource (same events).'

-- Resources that depend on 'chat' (or send its events) keep working: this resource stands in for it.
provide 'chat'

dependencies {
    'ox_lib',
    'bliss_bridge',
    'bliss_security',
}

shared_scripts {
    '@ox_lib/init.lua',
    'config.lua',
}

server_scripts {
    'config.server.lua',
    'server/main.lua',
    'server/exports.lua',
    'server/update_check.lua',
}

client_scripts {
    'client/main.lua',
    'client/exports.lua',
}

ui_page 'web/dist/index.html'

files {
    'web/dist/index.html',
    'web/dist/assets/*',
}
version '1.0.1'
-- Needs the shared lib (bliss_bridge and bliss_security) in at least this version: bliss_bridge checks it at start.
bliss_lib_min '1.0.0'
bliss_lib_url 'https://github.com/Bliss-Roleplay/bliss_lib/releases/latest'

escrow_ignore {
    'config.lua',
    'config.server.lua',
}
