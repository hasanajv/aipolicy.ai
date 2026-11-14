import nodemailer from 'nodemailer';
import type { Config } from './config.js';

export interface Mail { to: string; subject: string; text: string; headers?: Record<string, string> }
export type Mailer = (mail: Mail) => Promise<void>;

// Never put report content in an e-mail. Only newsletter confirmations and contact enquiries use this.
export function createMailer(cfg: Config['mail'], env: Config['env']): Mailer {
  if (!cfg.smtpUrl) {
    return async (mail) => {
      if (env !== 'test') console.log(`[mail:dev] to=${mail.to} subject="${mail.subject}"\n${mail.text}\n`);
    };
  }
  const transport = nodemailer.createTransport(cfg.smtpUrl);
  return async (mail) => {
    await transport.sendMail({ from: cfg.from, to: mail.to, subject: mail.subject, text: mail.text, headers: mail.headers });
  };
}
