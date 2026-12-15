import type { SmtpConfig } from '../types/erp';

/**
 * Resolves the API base URL:
 * 1. Explicit VITE_API_URL (e.g. external Express server on Render/Railway)
 * 2. http://localhost:4000 during local Vite dev
 * 3. Same-origin '' in production (hits Vercel Serverless Functions at /api/smtp/*)
 */
export function getSmtpApiBase(): string {
  const configured = import.meta.env.VITE_API_URL;
  if (configured) return configured.replace(/\/+$/, '');
  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  ) {
    return 'http://localhost:4000';
  }
  return '';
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
