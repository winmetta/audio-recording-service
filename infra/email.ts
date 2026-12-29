import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";
import { alerts, alertsPolicy } from "./ops";
import { opts, provider, region, settings } from "./settings";

const { name, domain } = settings;
const zone = aws.route53.getZoneOutput(
  { name: settings.zoneName },
  { provider },
);
export const zoneId = zone.zoneId;
export const sender = `no-reply@${domain}`;
const mailFrom = `mail.${domain}`;

/** Bounces and complaints go to the alert topic. */
export const configurationSet = new aws.sesv2.ConfigurationSet(
  "email",
  { configurationSetName: name },
  opts,
);
new aws.sesv2.ConfigurationSetEventDestination(
  "email-problems",
  {
    configurationSetName: configurationSet.configurationSetName,
    eventDestinationName: "alerts",
    eventDestination: {
      enabled: true,
      matchingEventTypes: ["BOUNCE", "COMPLAINT", "REJECT"],
      snsDestination: { topicArn: alerts.arn },
    },
  },
  // SES checks that it may publish when the destination is made.
  { provider, dependsOn: [alertsPolicy] },
);

export const identity = new aws.sesv2.EmailIdentity(
  "email",
  {
    emailIdentity: domain,
    configurationSetName: configurationSet.configurationSetName,
  },
  opts,
);

function record(
  key: string,
  type: string,
  recordName: pulumi.Input<string>,
  value: pulumi.Input<string>,
) {
  new aws.route53.Record(
    key,
    { zoneId, name: recordName, type, ttl: 300, records: [value] },
    opts,
  );
}

// SES Easy DKIM always issues three tokens.
for (const index of [0, 1, 2]) {
  const token = identity.dkimSigningAttributes.apply(
    (dkim) => dkim.tokens?.[index] ?? "",
  );
  record(
    `dkim-${index}`,
    "CNAME",
    pulumi.interpolate`${token}._domainkey.${domain}`,
    pulumi.interpolate`${token}.dkim.amazonses.com`,
  );
}

new aws.sesv2.EmailIdentityMailFromAttributes(
  "email",
  { emailIdentity: identity.emailIdentity, mailFromDomain: mailFrom },
  opts,
);
record(
  "mail-from-mx",
  "MX",
  mailFrom,
  `10 feedback-smtp.${region}.amazonses.com`,
);
record("mail-from-spf", "TXT", mailFrom, "v=spf1 include:amazonses.com -all");
record("dmarc", "TXT", `_dmarc.${domain}`, "v=DMARC1; p=none");
