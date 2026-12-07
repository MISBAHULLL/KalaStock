import { Injectable } from "@nestjs/common";
import { redactSensitiveError } from "./notifications.helpers";

export const TELEGRAM_SENDER_TOKEN = "KALASTOCK_TELEGRAM_SENDER";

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
@Injectable()
export class HttpTelegramSender implements TelegramSenderPort {
  async sendMessage(input: TelegramSendInput): Promise<TelegramSendResult> {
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

      const data = (await response.json()) as { result?: { message_id?: number } };
      return {
        ...(data.result?.message_id !== undefined
          ? { messageId: String(data.result.message_id) }
          : {}),
      };
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message : String(err);
      throw new Error(redactSensitiveError(rawMessage));
    }
  }
}
