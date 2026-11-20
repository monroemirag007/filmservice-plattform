import "server-only";
import nodemailer from "nodemailer";

import type { Mail, Mailer } from "./types";

export type { Mail, Mailer };

/** Entwicklung: Mails erscheinen in der Server-Konsole, nichts verlässt den Rechner. */
class ConsoleMailer implements Mailer {
  async send(mail: Mail) {
    console.info(`\n[mail] an: ${mail.to}\n[mail] betreff: ${mail.subject}\n${mail.text}\n`);
  }
}

class SmtpMailer implements Mailer {
  private transport;
  constructor(url: string, private from: string) {
    this.transport = nodemailer.createTransport(url);
  }
  async send(mail: Mail) {
    await this.transport.sendMail({ from: this.from, ...mail });
  }
}

function createMailer(): Mailer {
  const transport = process.env.MAIL_TRANSPORT ?? "console";
  if (transport === "console") return new ConsoleMailer();
  return new SmtpMailer(transport, process.env.MAIL_FROM ?? "noreply@example.com");
}

export const mailer: Mailer = createMailer();
