import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";
import { opts, provider, settings } from "./settings";

const { name, production } = settings;

/** A private, encrypted, versioned bucket. Its policy is set by the caller. */
function privateBucket(key: string, bucketName: string) {
  const bucket = new aws.s3.Bucket(
    key,
    { bucket: bucketName, forceDestroy: !production },
    { provider, protect: production },
  );
  // S3 rejects configuration calls made at the same time, so chain them.
  const ownership = new aws.s3.BucketOwnershipControls(
    key,
    { bucket: bucket.id, rule: { objectOwnership: "BucketOwnerEnforced" } },
    opts,
  );
  const publicAccess = new aws.s3.BucketPublicAccessBlock(
    key,
    {
      bucket: bucket.id,
      blockPublicAcls: true,
      ignorePublicAcls: true,
      blockPublicPolicy: true,
      restrictPublicBuckets: true,
    },
    { provider, dependsOn: [ownership] },
  );
  const encryption = new aws.s3.BucketServerSideEncryptionConfiguration(
    key,
    {
      bucket: bucket.id,
      rules: [
        { applyServerSideEncryptionByDefault: { sseAlgorithm: "AES256" } },
      ],
    },
    { provider, dependsOn: [publicAccess] },
  );
  const versioning = new aws.s3.BucketVersioning(
    key,
    { bucket: bucket.id, versioningConfiguration: { status: "Enabled" } },
    { provider, dependsOn: [encryption] },
  );
  const lifecycle = new aws.s3.BucketLifecycleConfiguration(
    key,
    {
      bucket: bucket.id,
      rules: [
        {
          id: "expire-old-versions",
          status: "Enabled",
          filter: {},
          noncurrentVersionExpiration: { noncurrentDays: 30 },
          abortIncompleteMultipartUpload: { daysAfterInitiation: 7 },
        },
      ],
    },
    { provider, dependsOn: [versioning] },
  );
  return { bucket, ready: lifecycle };
}

/** Refuses plain HTTP, plus whatever else the caller allows. */
export function setBucketPolicy(
  key: string,
  { bucket, ready }: ReturnType<typeof privateBucket>,
  statements: aws.iam.PolicyStatement[] | pulumi.Output<unknown>[] = [],
) {
  return new aws.s3.BucketPolicy(
    key,
    {
      bucket: bucket.id,
      policy: pulumi.jsonStringify({
        Version: "2012-10-17",
        Statement: [
          ...statements,
          {
            Sid: "DenyInsecureTransport",
            Effect: "Deny",
            Principal: "*",
            Action: "s3:*",
            Resource: [bucket.arn, pulumi.interpolate`${bucket.arn}/*`],
            Condition: { Bool: { "aws:SecureTransport": "false" } },
          },
        ],
      }),
    },
    { provider, dependsOn: [ready] },
  );
}

export const web = privateBucket("web", `${name}-web`);
export const recordings = privateBucket("recordings", `${name}-recordings`);
setBucketPolicy("recordings", recordings);

/** String keys `pk` and `sk`, as the code and its local stand-ins expect. */
function table(key: string, extra: Partial<aws.dynamodb.TableArgs>) {
  return new aws.dynamodb.Table(
    key,
    {
      name: `${name}-${key}`,
      billingMode: "PAY_PER_REQUEST",
      hashKey: "pk",
      rangeKey: "sk",
      attributes: [
        { name: "pk", type: "S" },
        { name: "sk", type: "S" },
      ],
      deletionProtectionEnabled: production,
      ...extra,
    },
    { provider, protect: production },
  );
}

export const appTable = table("app", {
  pointInTimeRecovery: { enabled: true },
});
/** Sessions and sign-in links expire through TTL. */
export const authTable = table("auth", {
  ttl: { attributeName: "ttl", enabled: true },
});
