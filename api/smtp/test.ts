import type { IncomingMessage, ServerResponse } from 'node:http';
import nodemailer from 'nodemailer';

interface SmtpRequestBody {
  host?: string;
  port?: number;
  encryption?: string;
  username?: string;
}

function readJsonBody(req: IncomingMessage & { body?: unknown }): Promise<SmtpRequestBody> {
  if (req.body && typeof req.body === 'object') {
    return Promise.resolve(req.body as SmtpRequestBody);
  }
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += String(chunk);
    });
    req.on('end', () => {
      try {
        resolve(raw ? (JSON.parse(raw) as SmtpRequestBody) : {});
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
    await transporter.verify();

    return sendJson(res, 200, {
      ok: true,
      testedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      message: `SMTP handshake succeeded (${host}:${port}).`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'SMTP verification failed.';
    return sendJson(res, 400, { ok: false, error: message });
  }
}
