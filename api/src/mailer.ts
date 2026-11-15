import nodemailer from 'nodemailer';
import type { Config } from './config.js';

export interface Mail { to: string; subject: string; text: string; html?: string; headers?: Record<string, string> }
export type Mailer = (mail: Mail) => Promise<void>;

// Never put report content in an e-mail. Used for newsletter confirmations, contact enquiries and the Weekly Briefing
// (which contains only published material).
export function createMailer(cfg: Config['mail'], env: Config['env']): Mailer {
  if (!cfg.smtpUrl) {
    return async (mail) => {
      if (env !== 'test') console.log(`[mail:dev] to=${mail.to} subject="${mail.subject}"\n${mail.text}\n`);
    };
  }
  const transport = nodemailer.createTransport(cfg.smtpUrl);
  return async (mail) => {
    await transport.sendMail({ from: cfg.from, to: mail.to, subject: mail.subject, text: mail.text, html: mail.html, headers: mail.headers });
  };
}
