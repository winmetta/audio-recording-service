import { SendEmailCommand, type SESv2Client } from "@aws-sdk/client-sesv2";
import type { Mailer } from "./mailer.js";

/** Sends plain-text email through Amazon SES. */
export function createSesMailer(
  client: SESv2Client,
  addresses: { from: string; replyTo: string },
): Mailer {
  const text = (data: string) => ({ Data: data, Charset: "UTF-8" });
  return {
    async send(email) {
      await client.send(
        new SendEmailCommand({
          FromEmailAddress: addresses.from,
          ReplyToAddresses: [addresses.replyTo],
          Destination: { ToAddresses: [email.to] },
          Content: {
            Simple: {
              Subject: text(email.subject),
              Body: { Text: text(email.text) },
            },
          },
        }),
      );
    },
  };
}
