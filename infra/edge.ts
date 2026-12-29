import * as fs from "node:fs";
import * as path from "node:path";
import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";
import { apiFunction, functionUrl } from "./api";
import { zoneId } from "./email";
import { opts, provider, settings } from "./settings";
import { setBucketPolicy, web } from "./storage";

const { name, domain } = settings;

const certificate = new aws.acm.Certificate(
  "site",
  { domainName: domain, validationMethod: "DNS" },
  opts,
);
const validationOption = certificate.domainValidationOptions.apply(
  (options) => {
    const first = options[0];
    if (!first) throw new Error("ACM returned no DNS validation option");
    return first;
  },
);
const validationRecord = new aws.route53.Record(
  "cert-validation",
  {
    zoneId,
    name: validationOption.resourceRecordName,
    type: validationOption.resourceRecordType,
    records: [validationOption.resourceRecordValue],
    ttl: 300,
    allowOverwrite: true,
  },
  opts,
);
const validation = new aws.acm.CertificateValidation(
  "site",
  {
    certificateArn: certificate.arn,
    validationRecordFqdns: [validationRecord.fqdn],
  },
  opts,
);

function accessControl(key: "s3" | "lambda") {
  return new aws.cloudfront.OriginAccessControl(
    key,
    {
      name: `${name}-${key}`,
      originAccessControlOriginType: key,
      signingBehavior: "always",
      signingProtocol: "sigv4",
    },
    opts,
  );
}

const spa = new aws.cloudfront.Function(
  "spa",
  {
    name: `${name}-spa`,
    runtime: "cloudfront-js-2.0",
    publish: true,
    code: fs.readFileSync(path.join(__dirname, "functions/spa.js"), "utf8"),
  },
  opts,
);

const headers = new aws.cloudfront.ResponseHeadersPolicy(
  "security",
  {
    name: `${name}-security`,
    securityHeadersConfig: {
      strictTransportSecurity: {
        accessControlMaxAgeSec: 31536000,
        override: true,
      },
      contentTypeOptions: { override: true },
      frameOptions: { frameOption: "DENY", override: true },
      // A sign-in link carries its token in the address.
      referrerPolicy: { referrerPolicy: "same-origin", override: true },
    },
    customHeadersConfig: {
      items: [
        {
          header: "Permissions-Policy",
          // The recorder needs the microphone.
          value: "camera=(), geolocation=(), microphone=(self)",
          override: true,
        },
      ],
    },
  },
  opts,
);

// What the API reads. `Host` must not be forwarded to a function URL, and
// x-amz-content-sha256 is used for signing without being listed here.
const apiRequests = new aws.cloudfront.OriginRequestPolicy(
  "api",
  {
    name: `${name}-api`,
    cookiesConfig: { cookieBehavior: "all" },
    queryStringsConfig: { queryStringBehavior: "all" },
    headersConfig: {
      headerBehavior: "whitelist",
      headers: {
        items: [
          "CloudFront-Viewer-Address",
          "Content-Type",
          "Idempotency-Key",
          "Origin",
          "Referer",
          "User-Agent",
          "X-Duration-Ms",
          "X-Take-Source",
        ],
      },
    },
  },
  opts,
);

// AWS managed cache policies.
const caching = aws.cloudfront.getCachePolicyOutput(
  { name: "Managed-CachingOptimized" },
  { provider },
);
const noCaching = aws.cloudfront.getCachePolicyOutput(
  { name: "Managed-CachingDisabled" },
  { provider },
);

export const distribution = new aws.cloudfront.Distribution(
  "site",
  {
    enabled: true,
    comment: domain,
    aliases: [domain],
    defaultRootObject: "index.html",
    httpVersion: "http2and3",
    isIpv6Enabled: true,
    // Volunteers are in Myanmar too, and the cheaper classes leave out Asia.
    priceClass: "PriceClass_All",
    origins: [
      {
        originId: "web",
        domainName: web.bucket.bucketRegionalDomainName,
        originAccessControlId: accessControl("s3").id,
      },
      {
        originId: "api",
        domainName: functionUrl.functionUrl.apply(
          (value) => new URL(value).hostname,
        ),
        originAccessControlId: accessControl("lambda").id,
        customOriginConfig: {
          httpPort: 80,
          httpsPort: 443,
          originProtocolPolicy: "https-only",
          originSslProtocols: ["TLSv1.2"],
        },
      },
    ],
    defaultCacheBehavior: {
      targetOriginId: "web",
      viewerProtocolPolicy: "redirect-to-https",
      allowedMethods: ["GET", "HEAD"],
      cachedMethods: ["GET", "HEAD"],
      compress: true,
      cachePolicyId: caching.apply((policy) => policy.id!),
      responseHeadersPolicyId: headers.id,
      functionAssociations: [
        { eventType: "viewer-request", functionArn: spa.arn },
      ],
    },
    orderedCacheBehaviors: [
      {
        pathPattern: "/api/*",
        targetOriginId: "api",
        viewerProtocolPolicy: "https-only",
        allowedMethods: [
          "GET",
          "HEAD",
          "OPTIONS",
          "PUT",
          "PATCH",
          "POST",
          "DELETE",
        ],
        cachedMethods: ["GET", "HEAD"],
        compress: true,
        cachePolicyId: noCaching.apply((policy) => policy.id!),
        originRequestPolicyId: apiRequests.id,
        responseHeadersPolicyId: headers.id,
      },
    ],
    restrictions: { geoRestriction: { restrictionType: "none" } },
    viewerCertificate: {
      acmCertificateArn: validation.certificateArn,
      sslSupportMethod: "sni-only",
      minimumProtocolVersion: "TLSv1.2_2021",
    },
  },
  opts,
);

setBucketPolicy("web", web, [
  pulumi.output({
    Sid: "AllowCloudFrontRead",
    Effect: "Allow",
    Principal: { Service: "cloudfront.amazonaws.com" },
    Action: "s3:GetObject",
    Resource: pulumi.interpolate`${web.bucket.arn}/*`,
    Condition: { StringEquals: { "AWS:SourceArn": distribution.arn } },
  }),
]);

for (const [key, action] of [
  ["url", "lambda:InvokeFunctionUrl"],
  ["invoke", "lambda:InvokeFunction"],
] as const)
  new aws.lambda.Permission(
    `api-${key}`,
    {
      function: apiFunction.name,
      action,
      principal: "cloudfront.amazonaws.com",
      sourceArn: distribution.arn,
      ...(action === "lambda:InvokeFunctionUrl"
        ? { functionUrlAuthType: "AWS_IAM" }
        : { invokedViaFunctionUrl: true }),
    },
    opts,
  );

for (const type of ["A", "AAAA"])
  new aws.route53.Record(
    `alias-${type}`,
    {
      zoneId,
      name: domain,
      type,
      aliases: [
        {
          name: distribution.domainName,
          zoneId: distribution.hostedZoneId,
          evaluateTargetHealth: false,
        },
      ],
    },
    opts,
  );
