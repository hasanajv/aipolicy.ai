import nodemailer from 'nodemailer';
import type { Config } from './config.js';
import { log } from './core/log.js';

export interface Mail { to: string; subject: string; text: string; html?: string; headers?: Record<string, string> }
export type Mailer = (mail: Mail) => Promise<void>;

// Never put report content in an e-mail. Used for newsletter confirmations, contact enquiries and the Weekly Briefing
// (which contains only published material).
export function createMailer(cfg: Config['mail'], env: Config['env']): Mailer {
  if (!cfg.smtpUrl) {
    return async (mail) => {
      // Development: print the mail to read it. Production without an e-mail service: say so, but never log the
      // recipient, subject or text (contact messages, names, confirmation and unsubscribe links are personal).
      if (env === 'development') console.log(`[mail:dev] to=${mail.to} subject="${mail.subject}"\n${mail.text}\n`);
      else if (env === 'production') log('warn', 'mail not sent: no e-mail service configured (SMTP_URL)', { component: 'mail' }); // subjects can hold names too
    };
  }
  const transport = nodemailer.createTransport(cfg.smtpUrl);
  return async (mail) => {
    await transport.sendMail({ from: cfg.from, to: mail.to, subject: mail.subject, text: mail.text, html: mail.html, headers: mail.headers });
  };
}
