/**
 * Message protocol for peer-to-peer communication.
 * Uses newline-delimited JSON (NDJSON) over TCP.
 */

export interface PaymentMessage {
  type: 'payment';
  amount: number;
}

export interface AuthMessage {
  type: 'auth';
  password: string;
}

export interface AuthResultMessage {
  type: 'auth_result';
  success: boolean;
}

export type Message = PaymentMessage | AuthMessage | AuthResultMessage;

export function encodeMessage(msg: Message): string {
  return JSON.stringify(msg) + '\n';
}

export function decodeMessage(raw: string): Message | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (typeof parsed !== 'object' || parsed === null || !('type' in parsed)) {
      return null;
    }

    switch (parsed.type) {
      case 'payment':
        if (typeof parsed.amount === 'number') {
          return { type: 'payment', amount: parsed.amount };
        }
        return null;

      case 'auth':
        if (typeof parsed.password === 'string') {
          return { type: 'auth', password: parsed.password };
        }
        return null;

      case 'auth_result':
        if (typeof parsed.success === 'boolean') {
          return { type: 'auth_result', success: parsed.success };
        }
        return null;

      default:
        return null;
    }
  } catch {
    return null;
  }
}