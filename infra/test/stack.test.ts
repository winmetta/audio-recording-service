// The program on Pulumi mocks: no AWS access. Build the API first.
import { readFileSync } from "node:fs";
import * as pulumi from "@pulumi/pulumi";
import { beforeAll, describe, expect, it } from "vitest";

const resources: { type: string; name: string; inputs: any }[] = [];
const of = (type: string) =>
  resources.filter((r) => r.type === type).map((r) => r.inputs);

beforeAll(async () => {
  pulumi.runtime.setMocks(
    {
      newResource({ type, name, inputs }) {
        resources.push({ type, name, inputs });
        return {
          id: `${name}-id`,
          state: {
            ...inputs,
            arn: `arn:mock:${name}`,
            bucketRegionalDomainName: `${name}.s3.example.test`,
            domainName: `${name}.example.test`,
            functionUrl: "https://fn.example.test/",
            domainValidationOptions: [
              {
                resourceRecordName: "_v.example.test",
                resourceRecordType: "CNAME",
                resourceRecordValue: "v.example.test",
              },
            ],
            dkimSigningAttributes: { tokens: ["a", "b", "c"] },
          },
        };
      },
      call({ inputs }) {
        return {
          ...inputs,
          accountId: "000000000000",
          zoneId: "Z",
          id: "policy",
          arn: "arn:mock:lookup",
        };
      },
    },
    "audio-recording-service",
    "production",
  );
  delete process.env.BOOTSTRAP_ADMIN_EMAIL;
  const stack = await import("../index.js");
  // Resources are registered asynchronously: wait for the last ones.
  await new Promise<void>((done) =>
    pulumi.all([stack.url, stack.alertTopicArn]).apply(() => done()),
  );
  await new Promise((done) => setTimeout(done, 200));
});

describe("the production stack", () => {
  it("blocks public access to both buckets", () => {
    const blocks = of("aws:s3/bucketPublicAccessBlock:BucketPublicAccessBlock");
    expect(blocks).toHaveLength(2);
    for (const block of blocks)
      expect(block).toMatchObject({
        blockPublicPolicy: true,
        restrictPublicBuckets: true,
      });
  });

  it("protects the tables, keyed as the code expects", () => {
    const tables = of("aws:dynamodb/table:Table");
    expect(tables).toHaveLength(2);
    for (const table of tables)
      expect(table).toMatchObject({
        hashKey: "pk",
        rangeKey: "sk",
        deletionProtectionEnabled: true,
      });
  });

  it("lets only signed requests reach the function", () => {
    expect(of("aws:lambda/functionUrl:FunctionUrl")[0].authorizationType).toBe(
      "AWS_IAM",
    );
    for (const grant of of("aws:lambda/permission:Permission"))
      expect(grant.principal).toBe("cloudfront.amazonaws.com");
  });

  it("names no first admin unless the shell does", () => {
    const [fn] = of("aws:lambda/function:Function");
    expect(fn.environment.variables).not.toHaveProperty(
      "BOOTSTRAP_ADMIN_EMAIL",
    );
    expect(fn.environment.variables.PUBLIC_ORIGIN).toBe(
      "https://record.app.winmetta.org",
    );
  });

  it("forwards every request header the API reads, and not Host", () => {
    const [policy] = of(
      "aws:cloudfront/originRequestPolicy:OriginRequestPolicy",
    );
    const forwarded = policy.headersConfig.headers.items.map((h: string) =>
      h.toLowerCase(),
    );
    const source = ["routes-takes.ts", "production.ts", "http.ts"]
      .map((file) =>
        readFileSync(`${__dirname}/../../apps/api/src/${file}`, "utf8"),
      )
      .join();
    const read = [...source.matchAll(/(?:header|headers\.get)\("([^"]+)"/g)]
      .map((match) => match[1]!)
      // CloudFront sends the length itself; production.ts writes the other.
      .filter((h) => !["content-length", "x-forwarded-for"].includes(h));
    expect(read.length).toBeGreaterThan(3);
    for (const header of read) expect(forwarded).toContain(header);
    expect(forwarded).not.toContain("host");
  });

  it("never lets the function scan a table", () => {
    const role = resources.find(
      (r) => r.type === "aws:iam/rolePolicy:RolePolicy" && r.name === "api",
    )!;
    expect(role.inputs.policy).toContain("dynamodb:Query");
    expect(role.inputs.policy).not.toContain("dynamodb:Scan");
  });

  it("keeps the preview role read-only", () => {
    const role = resources.find(
      (r) => r.type === "aws:iam/rolePolicy:RolePolicy" && r.name === "preview",
    )!;
    expect(role.inputs.policy).not.toMatch(/:(Put|Delete|Update|Create)/);
  });
});

describe("the web app rewrite", () => {
  const code = readFileSync(`${__dirname}/../functions/spa.js`, "utf8");
  const handler = new Function(`${code}; return handler;`)();
  it.each([
    ["/", "/index.html"],
    ["/record/list", "/index.html"],
    ["/logo.svg", "/logo.svg"],
    ["/assets/index-abc.js", "/assets/index-abc.js"],
  ])("serves %s as %s", (uri, expected) => {
    expect(handler({ request: { uri } }).uri).toBe(expected);
  });
});
