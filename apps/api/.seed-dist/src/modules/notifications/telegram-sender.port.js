"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.HttpTelegramSender = exports.TELEGRAM_SENDER_TOKEN = void 0;
const common_1 = require("@nestjs/common");
const notifications_helpers_1 = require("./notifications.helpers");
exports.TELEGRAM_SENDER_TOKEN = "KALASTOCK_TELEGRAM_SENDER";
/**
 * Default Telegram Bot API HTTP adapter with strict timeout and token redaction (T31, T42).
 * Never logs or exposes TELEGRAM_BOT_TOKEN in thrown errors.
 */
let HttpTelegramSender = class HttpTelegramSender {
    async sendMessage(input) {
        const botToken = process.env["TELEGRAM_BOT_TOKEN"];
        if (!botToken) {
            throw new Error("Telegram bot token tidak dikonfigurasi pada environment server.");
        }
        const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
        try {
            const response = await fetch(url, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    chat_id: input.chatId,
                    text: input.text,
                }),
                signal: AbortSignal.timeout(5_000),
            });
            if (!response.ok) {
                throw new Error(`Telegram API HTTP ${response.status}`);
            }
            const data = (await response.json());
            return {
                ...(data.result?.message_id !== undefined
                    ? { messageId: String(data.result.message_id) }
                    : {}),
            };
        }
        catch (err) {
            const rawMessage = err instanceof Error ? err.message : String(err);
            throw new Error((0, notifications_helpers_1.redactSensitiveError)(rawMessage));
        }
    }
};
exports.HttpTelegramSender = HttpTelegramSender;
exports.HttpTelegramSender = HttpTelegramSender = __decorate([
    (0, common_1.Injectable)()
], HttpTelegramSender);
//# sourceMappingURL=telegram-sender.port.js.map