export declare const TELEGRAM_SENDER_TOKEN = "KALASTOCK_TELEGRAM_SENDER";
export interface TelegramSendInput {
    readonly chatId: string;
    readonly text: string;
}
export interface TelegramSendResult {
    readonly messageId?: string;
}
export interface TelegramSenderPort {
    sendMessage(input: TelegramSendInput): Promise<TelegramSendResult>;
}
/**
 * Default Telegram Bot API HTTP adapter with strict timeout and token redaction (T31, T42).
 * Never logs or exposes TELEGRAM_BOT_TOKEN in thrown errors.
 */
export declare class HttpTelegramSender implements TelegramSenderPort {
    sendMessage(input: TelegramSendInput): Promise<TelegramSendResult>;
}
//# sourceMappingURL=telegram-sender.port.d.ts.map