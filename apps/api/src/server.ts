import { once } from "node:events";
import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { betterAuthPort, createAuth } from "./auth.js";
import { normalizeEmail, roles, type Principal, type Role } from "./domain.js";
import { openLocalStorage } from "./local-storage.js";
import { createDevInbox } from "./mailer.js";
import { inviteFirst, seedSample } from "./seed.js";
import type { AuthPort, Deps } from "./ports.js";

/**
 * Local development only. It trusts two request headers, so it must never run
 * anywhere but a developer's own machine. The server starts in one of two
 * local modes: DEV_AUTH=1 (this header auth) or Better Auth
 * (BETTER_AUTH_SECRET set). Both listen on loopback only and keep data in
 * SQLite, or with STORAGE=aws-local on DynamoDB Local and S3Mock.
 */
const devAuth: AuthPort = {
  async authenticate(headers) {
    const userId = headers.get("x-dev-user");
    if (!userId) return null;
    const requested = (headers.get("x-dev-roles") ?? "contributor").split(",");
    const granted = requested.filter((r): r is Role =>
      (roles as readonly string[]).includes(r),
    );
    const principal: Principal = { userId, roles: granted };
    return principal;
  },
};

const devMode = process.env.DEV_AUTH === "1";
const openSignIn = process.env.OPEN_SIGN_IN !== "0";
const dataMode = devMode
  ? "header-auth"
  : openSignIn
    ? "open-sign-in"
    : "invite-only";
const webOrigin = process.env.WEB_ORIGIN ?? "http://localhost:6020";
const port = Number(process.env.PORT ?? 6021);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be a fixed TCP port between 1 and 65535");
}
const apiUrl = process.env.BETTER_AUTH_URL ?? `http://127.0.0.1:${port}`;
const secret = process.env.BETTER_AUTH_SECRET ?? "";

if (!devMode && secret.length < 32) {
  console.error(
    "Refusing to start. Set DEV_AUTH=1 for header-based dev auth, or set\n" +
      "BETTER_AUTH_SECRET (at least 32 characters) to use Better Auth sign-in.",
  );
  process.exit(1);
}

const bootstrapRoles = new Map<string, Role>();
if (!devMode) {
  for (const [email, role] of [
    [process.env.BOOTSTRAP_ADMIN_EMAIL, "admin"],
    [process.env.BOOTSTRAP_CURATOR_EMAIL, "curator"],
  ] as const) {
    if (!email) continue;
    const address = normalizeEmail(email);
    if (bootstrapRoles.has(address)) {
      throw new Error(
        "BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_CURATOR_EMAIL must be distinct",
      );
    }
    bootstrapRoles.set(address, role);
  }
}

let app: ReturnType<typeof createApp> | undefined;
const server = serve({
  fetch: (request) =>
    app?.fetch(request) ?? new Response("API is starting", { status: 503 }),
  port,
  hostname: "127.0.0.1",
});
// A second process on the same port must fail before touching shared data.
await once(server, "listening");

// Keep header-auth data separate from cookie-auth data, even on the same port.
process.umask(0o077);
// Recovery is explicit and only for a stopped local instance whose first
// sign-in was interrupted before Better Auth wrote the account.
const recoverBootstrap = process.env.RECOVER_BOOTSTRAP_INVITES === "1";
let findAccount: ((email: string) => Promise<boolean>) | undefined;
const storageKind = process.env.STORAGE ?? "sqlite";
const storage = await openLocalStorage({
  kind: storageKind,
  namespace: `${dataMode}/${port}`,
  dataDir: process.env.LOCAL_DATA_DIR ?? "data",
  dynamoEndpoint: process.env.DYNAMODB_ENDPOINT ?? "http://127.0.0.1:6025",
  s3Endpoint: process.env.S3_ENDPOINT ?? "http://127.0.0.1:6028",
  hasAccount: recoverBootstrap ? (email) => findAccount!(email) : undefined,
});
const { store } = storage;
await seedSample(store, new Date());
if (!(await store.getCurrentAgreement()))
  await store.putAgreement({
    version: "draft-0",
    texts: {
      en: [
        "You give Win Metta a licence to use your recordings. It is required to record, and it covers only this:",
        [
          "- Use them in Win Metta's apps and website, lessons, dictionaries and language and Pāḷi study tools, and in the teaching tools and archives of partners Win Metta chooses, for educational, religious-education, charitable and non-commercial purposes.",
          "- Use them to train and test speech recognition and voice dictation for Burmese in Win Metta's own tools. A trained model cannot have one person's recordings taken out of it.",
          "- Keep them private to Win Metta and its partners: they are not published for the public.",
          "- Credit you only the way you choose below. You are not paid, and the licence stays in place if you close your account.",
        ].join("\n"),
      ].join("\n\n"),
      // Draft Burmese text supplied by the maintainer (2026-12-06). It has not
      // been reviewed by native readers or counsel.
      my: [
        "သင်၏ အသံသွင်းချက်များကို အသုံးပြုရန် Win Metta ကို သင် လိုင်စင်ပေးပါသည်။ အသံသွင်းရန်အတွက် ၎င်းသည် လိုအပ်ပြီး အောက်ပါအချက်များကိုသာ အကျုံးဝင်ပါသည်-",
        [
          "* ပညာရေး၊ ဘာသာရေးဆိုင်ရာ ပညာရေး၊ ပရဟိတနှင့် စီးပွားဖြစ်မဟုတ်သော ရည်ရွယ်ချက်များအတွက် Win Metta ၏ အက်ပ်များနှင့် ဝဘ်ဆိုက်၊ သင်ခန်းစာများ၊ အဘိဓာန်များနှင့် ဘာသာစကားနှင့် ပါဠိလေ့လာရေး ကိရိယာများတွင်လည်းကောင်း၊ Win Metta က ရွေးချယ်သည့် မိတ်ဖက်များ၏ သင်ကြားရေး ကိရိယာများနှင့် မှတ်တမ်းတင်ထားရာနေရာများတွင်လည်းကောင်း အသုံးပြုခြင်း။",
          "* Win Metta ကိုယ်ပိုင် ကိရိယာများတွင် မြန်မာဘာသာစကားအတွက် အသံမှတ်သားခြင်း (speech recognition) နှင့် အသံဖြင့် စာရိုက်ခြင်း (voice dictation) တို့ကို လေ့ကျင့်ရန်နှင့် စမ်းသပ်ရန် အသုံးပြုခြင်း။ လေ့ကျင့်ထားသော မော်ဒယ်တစ်ခုမှ လူတစ်ဦးတည်း၏ အသံသွင်းချက်များကို ပြန်လည်ထုတ်ယူ၍ မရနိုင်ပါ။",
          "* Win Metta နှင့် ၎င်း၏ မိတ်ဖက်များအတွင်းသာ သီးသန့်ထားရှိခြင်း- ၎င်းတို့ကို အများပြည်သူအတွက် ထုတ်ပြန်မည် မဟုတ်ပါ။",
          "* အောက်တွင် သင် ရွေးချယ်သည့် နည်းလမ်းအတိုင်းသာ သင့်ကို အသိအမှတ်ပြု ဖော်ပြပါမည်။ သင့်အား ငွေပေးချေမည် မဟုတ်ဘဲ သင်၏ အကောင့်ကို ပိတ်သိမ်းလိုက်လျှင်ပင် လိုင်စင်သည် ဆက်လက်တည်ရှိနေမည် ဖြစ်သည်။",
        ].join("\n"),
      ].join("\n\n"),
    },
    publishedAt: new Date().toISOString(),
  });

let deps: Deps = {
  auth: devAuth,
  store,
  blobs: storage.blobs,
};
let mode = "dev auth";
const inbox = createDevInbox();
if (!devMode) {
  const auth = createAuth({
    store,
    database: storage.authDatabase,
    expiresByTtl: storageKind === "aws-local",
    secret,
    baseURL: apiUrl,
    trustedOrigins: [webOrigin],
    // Local runs let any email sign in as a contributor. OPEN_SIGN_IN=0 turns
    // that off to try the real invitation rule.
    openSignIn,
    async refreshBootstrapInvite(email, now) {
      const role = bootstrapRoles.get(email);
      if (!role) return false;
      await inviteFirst(store, email, role, now);
      return true;
    },
    // Local email capture: mail is kept in the dev inbox, not delivered. Real
    // email delivery is a later slice. Never run this mode on a shared host.
    mailer: {
      async send(email) {
        await inbox.mailer.send(email);
        console.log(
          `Email to ${email.to}: "${email.subject}". Read it at ${webOrigin}/inbox`,
        );
      },
    },
  });
  const context = await auth.$context;
  if (storage.migrate) await context.runMigrations();
  const findUser = async (email: string) =>
    (await context.internalAdapter.findUserByEmail(email))?.user as
      { role?: string | null } | undefined;
  findAccount = async (email) => !!(await findUser(email));
  const rolesToInvite = new Map<string, Role>();
  for (const [email, role] of bootstrapRoles) {
    const account = await findUser(email);
    if (!account) {
      rolesToInvite.set(email, role);
    } else if (account.role !== role) {
      const setting =
        role === "admin" ? "BOOTSTRAP_ADMIN_EMAIL" : "BOOTSTRAP_CURATOR_EMAIL";
      throw new Error(
        `${setting} already belongs to an account with a different role. Choose an unused address to preserve the existing database.`,
      );
    }
  }
  const now = new Date();
  await store.reconcileBootstrapInvitations(bootstrapRoles, now.toISOString());
  for (const [email, role] of rolesToInvite) {
    await inviteFirst(store, email, role, now);
  }
  deps = {
    ...deps,
    auth: betterAuthPort(auth),
    authHandler: auth.handler,
    trustedOrigins: [webOrigin],
    devInbox: inbox,
  };
  mode = `Better Auth${openSignIn ? ", ANY EMAIL CAN SIGN IN" : ""}`;
}
app = createApp(deps);
console.log(
  `API on http://127.0.0.1:${port} (${mode}, ${storage.description})`,
);
