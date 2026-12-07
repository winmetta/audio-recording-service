import { describe, expect, it } from "vitest";
import { MAX_TAKE_BYTES } from "../src/routes-takes.js";
import { setup, WEBM } from "./helpers.js";

const upload = (key = "k1", extra: Record<string, string> = {}) => ({
  "content-type": "audio/webm;codecs=opus",
  "idempotency-key": key,
  "x-duration-ms": "1500",
  ...extra,
});

describe("agreement", () => {
  it("records the acceptance with the current version and separate optional choices", async () => {
    const s = await setup();
    expect((await s.call(s.alice, "GET", "/agreement")).json.accepted).toBe(
      false,
    );
    const res = await s.call(s.alice, "POST", "/agreement/accept", {
      agreementVersion: "v1",
      ageConfirmed: true,
      credit: "display-name",
      displayName: "Alice",
    });
    expect(res.status).toBe(201);
    const stored = await s.store.getAcceptance("alice", "v1");
    expect(stored).toMatchObject({
      credit: "display-name",
      displayName: "Alice",
      acceptedAt: "2026-12-04T12:00:00.000Z",
      // Unticked unless the volunteer says yes, each on its own.
      optional: {
        modelTraining: false,
        voiceSynthesis: false,
        datasetRelease: false,
        publicRelease: false,
      },
    });
    expect((await s.call(s.alice, "GET", "/agreement")).json.accepted).toBe(
      true,
    );
  });

  it("keeps public release separate: ticking it turns on nothing else, and a missing value is no", async () => {
    const s = await setup();
    const res = await s.call(s.alice, "POST", "/agreement/accept", {
      agreementVersion: "v1",
      ageConfirmed: true,
      credit: "anonymous",
      optional: { publicRelease: true },
    });
    expect(res.status).toBe(201);
    expect((await s.store.getAcceptance("alice", "v1"))!.optional).toEqual({
      modelTraining: false,
      voiceSynthesis: false,
      datasetRelease: false,
      publicRelease: true,
    });
  });

  it("requires the age confirmation and a display name when that credit is chosen", async () => {
    const s = await setup();
    const base = { agreementVersion: "v1", credit: "anonymous" };
    expect(
      (
        await s.call(s.alice, "POST", "/agreement/accept", {
          ...base,
          ageConfirmed: false,
        })
      ).status,
    ).toBe(400);
    expect(
      (await s.call(s.alice, "POST", "/agreement/accept", { ...base })).status,
    ).toBe(400);
    expect(
      (
        await s.call(s.alice, "POST", "/agreement/accept", {
          ...base,
          ageConfirmed: true,
          credit: "display-name",
        })
      ).status,
    ).toBe(400);
  });

  it("does not accept an out-of-date version", async () => {
    const s = await setup();
    const res = await s.accept(s.alice, "v0");
    expect(res.status).toBe(409);
    expect(res.json.current).toBe("v1");
  });

  it("serves both language texts with the agreement", async () => {
    const s = await setup();
    const res = await s.call(s.alice, "GET", "/agreement");
    expect(res.json.agreement.texts).toEqual({
      en: "English v1",
      my: "မြန်မာ v1",
    });
  });

  it("publishing needs both texts, and the Myanmar one must be in Myanmar script", async () => {
    const s = await setup();
    const publish = (texts: unknown) =>
      s.call(s.root, "PUT", "/agreement", { version: "v2", texts });
    expect((await publish({ en: "English only" })).status).toBe(400);
    expect((await publish({ en: "", my: "မြန်မာ" })).status).toBe(400);
    expect((await publish({ en: "English", my: "English again" })).status).toBe(
      400,
    );
    expect((await publish({ en: "English", my: "မြန်မာ" })).status).toBe(201);
    expect(
      (await s.call(s.alice, "GET", "/agreement")).json.agreement.texts,
    ).toEqual({ en: "English", my: "မြန်မာ" });
  });

  it("only an admin publishes a version, and everyone must accept the new one", async () => {
    const s = await setup();
    const { request } = await s.makeRequest();
    await s.call(s.alice, "POST", `/requests/${request.id}/claim`);
    await s.accept(s.alice);
    expect(
      (
        await s.call(s.alice, "PUT", "/agreement", {
          version: "v2",
          texts: { en: "English v2", my: "မြန်မာ v2" },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await s.call(s.root, "PUT", "/agreement", {
          version: "v2",
          texts: { en: "English v2", my: "မြန်မာ v2" },
        })
      ).status,
    ).toBe(201);
    const res = await s.call(
      s.alice,
      "POST",
      `/requests/${request.id}/takes`,
      WEBM,
      upload(),
    );
    expect(res.status).toBe(403);
    expect(res.json).toMatchObject({
      error: "agreement-not-accepted",
      current: "v2",
    });
  });
});

describe("take upload", () => {
  async function ready() {
    const s = await setup();
    const { request } = await s.makeRequest();
    await s.call(s.alice, "POST", `/requests/${request.id}/claim`);
    await s.accept(s.alice);
    return { s, request, path: `/requests/${request.id}/takes` };
  }

  it("stores the original privately and records the agreement version and request version", async () => {
    const { s, path } = await ready();
    const res = await s.call(s.alice, "POST", path, WEBM, upload());
    expect(res.status).toBe(201);
    expect(res.json).toMatchObject({
      userId: "alice",
      requestVersion: 1,
      agreementVersion: "v1",
      source: "recorder",
      sizeBytes: WEBM.length,
      status: "submitted",
    });
    // The blob location and idempotency key never leave the server.
    expect(res.json.blobKey).toBeUndefined();
    expect(res.json.idempotencyKey).toBeUndefined();
    expect(s.blobs.keys()).toEqual([`takes/alice/${res.json.id}.webm`]);
    expect((await s.call(s.alice, "GET", "/takes/mine")).json).toHaveLength(1);
    expect((await s.call(s.bob, "GET", "/takes/mine")).json).toEqual([]);
  });

  it("does not create a second take when the same submission is repeated", async () => {
    const { s, path } = await ready();
    const first = await s.call(s.alice, "POST", path, WEBM, upload("same"));
    const second = await s.call(s.alice, "POST", path, WEBM, upload("same"));
    expect(second.status).toBe(200);
    expect(second.json.id).toBe(first.json.id);
    expect((await s.call(s.alice, "GET", "/takes/mine")).json).toHaveLength(1);
    expect(s.blobs.keys()).toHaveLength(1);
  });

  it("requires an idempotency key", async () => {
    const { s, path } = await ready();
    const headers = upload();
    delete (headers as Record<string, string>)["idempotency-key"];
    expect(
      (await s.call(s.alice, "POST", path, WEBM, headers)).json.error,
    ).toBe("idempotency-key-required");
  });

  it("rejects a take from someone who is not assigned or a curator", async () => {
    const { s, path } = await ready();
    await s.accept(s.bob);
    expect((await s.call(s.bob, "POST", path, WEBM, upload())).json.error).toBe(
      "not-assigned",
    );
  });

  it("validates format, size and duration on the server", async () => {
    const { s, path } = await ready();
    const notWebm = new Uint8Array([1, 2, 3, 4, 5, 6]);
    expect(
      (await s.call(s.alice, "POST", path, notWebm, upload("a"))).json.error,
    ).toBe("unsupported-format");
    expect(
      (
        await s.call(
          s.alice,
          "POST",
          path,
          WEBM,
          upload("b", { "content-type": "audio/mpeg" }),
        )
      ).json.error,
    ).toBe("unsupported-format");
    const big = new Uint8Array(MAX_TAKE_BYTES + 1);
    big.set(WEBM);
    expect((await s.call(s.alice, "POST", path, big, upload("c"))).status).toBe(
      413,
    );
    expect(
      (
        await s.call(
          s.alice,
          "POST",
          path,
          WEBM,
          upload("d", { "x-duration-ms": "100" }),
        )
      ).json.error,
    ).toBe("invalid-duration");
    expect(
      (
        await s.call(
          s.alice,
          "POST",
          path,
          WEBM,
          upload("e", { "x-duration-ms": "60000" }),
        )
      ).json.error,
    ).toBe("invalid-duration");
    expect(
      (
        await s.call(
          s.alice,
          "POST",
          path,
          WEBM,
          upload("f", { "x-duration-ms": "abc" }),
        )
      ).json.error,
    ).toBe("invalid-duration");
    // Nothing was stored or recorded for any of the rejected uploads.
    expect(s.blobs.keys()).toEqual([]);
    expect((await s.call(s.alice, "GET", "/takes/mine")).json).toEqual([]);
  });

  it("lets only curators upload a file; contributors record in the browser", async () => {
    const { s, path } = await ready();
    const asFile = upload("g", { "x-take-source": "file" });
    expect((await s.call(s.alice, "POST", path, WEBM, asFile)).json.error).toBe(
      "file-upload-not-allowed",
    );
    await s.accept(s.carol);
    const res = await s.call(s.carol, "POST", path, WEBM, asFile);
    expect(res.status).toBe(201);
    expect(res.json.source).toBe("file");
  });

  it("removes the stored blob if the database record cannot be written", async () => {
    const { s, path } = await ready();
    const failing = s.store.createTake;
    s.store.createTake = async () => {
      throw new Error("database down");
    };
    const res = await s.call(s.alice, "POST", path, WEBM, upload("h"));
    expect(res.status).toBe(500);
    expect(res.json.error).toBe("internal");
    expect(s.blobs.keys()).toEqual([]);
    s.store.createTake = failing;
  });
});

describe("take upload size limit", () => {
  it("stops a chunked upload with no Content-Length at the limit", async () => {
    const s = await setup();
    const { request } = await s.makeRequest();
    await s.call(s.alice, "POST", `/requests/${request.id}/claim`);
    await s.accept(s.alice);
    // A stream body is sent without a Content-Length header.
    const chunk = new Uint8Array(1024 * 1024);
    chunk.set(WEBM);
    let sent = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent++ < 8) controller.enqueue(chunk);
        else controller.close();
      },
    });
    const res = await s.app.request(`/requests/${request.id}/takes`, {
      method: "POST",
      headers: {
        "x-user": "alice",
        "x-roles": "contributor",
        ...upload("chunked"),
      },
      body: stream,
      // @ts-expect-error Node's fetch needs this for a streamed request body.
      duplex: "half",
    });
    expect(res.status).toBe(413);
    expect(s.blobs.keys()).toEqual([]);
    // The server stopped reading at the limit instead of buffering all 8 MB.
    expect(sent).toBeLessThan(8);
  });
});
