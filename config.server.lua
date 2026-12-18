-- bliss_chat / config.server.lua (server only)

ServerConfig = {}

-- Plain text (not a /command) typed in chat when on the All tab. 'ooc', 'looc', or 'off'.
ServerConfig.PlainText = 'ooc'
ServerConfig.OocLabel = 'OOC'
ServerConfig.LoocLabel = 'LOOC'
ServerConfig.StaffLabel = 'STAFF'
ServerConfig.StaffPermission = 'chat.admin'

ServerConfig.RateLimit = { max = 4, window = 8000 }   -- typed lines per window (ms)
ServerConfig.Text = {
    title = 'Chat',
    plainTextOff = 'Plain chat is off. Use a command, your phone or your voice.',
    unknownCommand = 'Unknown command: /%s',
    staffDenied = 'You do not have permission to use staff chat.',
}
