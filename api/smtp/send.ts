import type { IncomingMessage, ServerResponse } from 'node:http';
import nodemailer from 'nodemailer';

interface SmtpSendBody {
  to?: string;
  subject?: string;
  text?: string;
  html?: string;
  host?: string;
  port?: number;
  encryption?: string;
  username?: string;
}

function readJsonBody(req: IncomingMessage & { body?: unknown }): Promise<SmtpSendBody> {
  if (req.body && typeof req.body === 'object') {
    return Promise.resolve(req.body as SmtpSendBody);
  }
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += String(chunk);
    });
    req.on('end', () => {
      try {
        resolve(raw ? (JSON.parse(raw) as SmtpSendBody) : {});
      } catch {
        resolve({});
      }
    });
  });
}

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== 'POST') {
    return sendJson(res, 405, { ok: false, error: 'Method not allowed' });
  }

  try {
    const body = await readJsonBody(req);
    const { to, subject, text, html } = body;
    if (!to || !subject || (!text && !html)) {
      return sendJson(res, 400, { ok: false, error: 'Missing to, subject, or body.' });
    }

    const host = (body.host || process.env.SMTP_HOST || 'smtp.triforcegs.com.ph').trim();
    const port = Number(body.port || process.env.SMTP_PORT || 587);
    const secure = body.encryption === 'SSL' || port === 465 || process.env.SMTP_SECURE === 'true';
    const user = (body.username || process.env.SMTP_USER || '').trim();
    const pass = process.env.SMTP_PASS || '';

    if (!pass) {
      return sendJson(res, 400, {
        ok: false,
        error: 'SMTP_PASS is not configured in environment variables.',
      });
    }

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: user ? { user, pass } : undefined,
    });
    const from = (user || process.env.SMTP_FROM || process.env.SMTP_USER || 'michael@triforcegs.com.ph').trim();
    const info = await transporter.sendMail({
      from,
      to,
      subject,
      text,
      html,
    });

    return sendJson(res, 200, {
      ok: true,
      messageId: info.messageId,
      sentAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to dispatch SMTP email.';
    return sendJson(res, 500, { ok: false, error: message });
  }
}
