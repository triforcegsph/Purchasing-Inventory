import type { SmtpConfig } from '../types/erp';
import { getApiBase } from './apiSync';

/**
 * Resolves the API base URL via shared getApiBase().
 */
export function getSmtpApiBase(): string {
  return getApiBase();
}

export async function testSmtpConnection(smtp: SmtpConfig): Promise<{
  ok: boolean;
  testedAt?: string;
  error?: string;
}> {
  const resp = await fetch(`${getSmtpApiBase()}/api/smtp/test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      host: smtp.host,
      port: smtp.port,
      encryption: smtp.encryption,
      username: smtp.username,
    }),
  });
  return resp.json();
}

export async function sendSmtpEmail(
  smtp: SmtpConfig,
  payload: { to: string; subject: string; text: string }
): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const resp = await fetch(`${getSmtpApiBase()}/api/smtp/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      host: smtp.host,
      port: smtp.port,
      encryption: smtp.encryption,
      username: smtp.username,
      to: payload.to,
      subject: payload.subject,
      text: payload.text,
    }),
  });
  return resp.json();
}
