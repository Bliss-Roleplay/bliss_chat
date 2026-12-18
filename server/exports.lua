-- bliss_chat / server/exports.lua

---cfx chat export: exports.bliss_chat:addMessage(target, { args, color?, type? }) (target -1 = everyone).
exports('addMessage', VcChat.addMessage)
exports('registerMessageHook', function(fn)
    return VcChat.registerMessageHook(fn, GetInvokingResource())
end)
exports('registerMode', VcChat.registerMode)
