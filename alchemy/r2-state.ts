import { S3Client } from "bun";
import { type BucketObjects, makeBucketState, type WriteCondition } from "alchemy/State/BucketState";
import { State, StateStoreError } from "alchemy/State/State";
import * as Config from "effect/Config";
import type * as SecureRandom from "effect/crypto/SecureRandom";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Redacted from "effect/Redacted";
import * as Scope from "effect/Scope";

const PRESIGN_SECONDS = 300;

const storeError = (message: string, cause?: unknown) =>
  new StateStoreError({ message, cause: cause instanceof Error ? cause : undefined });

const attempt = <A>(what: string, run: () => Promise<A>) =>
  Effect.tryPromise({ try: run, catch: (cause) => storeError(`R2 state ${what} failed: ${String(cause)}`, cause) });

const conditionHeaders = (condition: WriteCondition | undefined): Record<string, string> =>
  condition === undefined ? {} : "ifAbsent" in condition ? { "If-None-Match": "*" } : { "If-Match": condition.ifVersion };

const tokenId = (accountId: string, token: string) =>
  attempt("token lookup", async () => {
    const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/tokens/verify`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const body = (await response.json()) as { success: boolean; result?: { id?: string } };
    if (!body.success || body.result?.id === undefined) {
      throw new Error(`Cloudflare rejected the deploy token as an account token (HTTP ${response.status})`);
    }
    return body.result.id;
  });

const r2Objects = (client: S3Client): BucketObjects => {
  const listPages = async (prefix: string, delimiter?: string) => {
    const keys: string[] = [];
    const children: string[] = [];
    let continuationToken: string | undefined;
    do {
      const page = await client.list({ prefix, delimiter, continuationToken });
      keys.push(...(page.contents ?? []).map((object) => object.key));
      children.push(...(page.commonPrefixes ?? []).map((common) => common.prefix.slice(prefix.length, -1)));
      continuationToken = page.isTruncated ? page.nextContinuationToken : undefined;
    } while (continuationToken !== undefined);
    return { keys, children };
  };

  const send = (key: string, method: "GET" | "PUT" | "DELETE", init: RequestInit = {}) =>
    fetch(client.presign(key, { method, expiresIn: PRESIGN_SECONDS }), { ...init, method });

  return {
    listKeys: (prefix) => attempt("list", () => listPages(prefix)).pipe(Effect.map(({ keys }) => keys)),
    listChildren: (prefix) =>
      attempt("list", () => listPages(prefix, "/")).pipe(Effect.map(({ children }) => children)),
    read: (key) =>
      attempt(`read of ${key}`, async () => {
        const response = await send(key, "GET", { headers: { "Accept-Encoding": "identity" } });
        if (response.status === 404) return undefined;
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return { text: await response.text(), version: response.headers.get("ETag") ?? "" };
      }),
    write: (key, body, condition) =>
      attempt(`write of ${key}`, async () => {
        const response = await send(key, "PUT", {
          body,
          headers: { "Content-Type": "application/json", ...conditionHeaders(condition) },
        });
        if (response.status === 412) return undefined;
        const version = response.headers.get("ETag");
        if (!response.ok || version === null) throw new Error(`HTTP ${response.status}`);
        return version;
      }),
    delete: (key, ifVersion) =>
      attempt(`delete of ${key}`, async () => {
        const response = await send(key, "DELETE", {
          headers: ifVersion === undefined ? {} : { "If-Match": ifVersion },
        });
        if (!response.ok && response.status !== 404 && response.status !== 412) {
          throw new Error(`HTTP ${response.status}`);
        }
      }),
    deleteMany: (keys) =>
      attempt("batch delete", async () => {
        await Promise.all(keys.map((key) => client.delete(key)));
      }),
  };
};

const connect = (bucket: string) =>
  Effect.gen(function* () {
    const accountId = yield* Config.String("CLOUDFLARE_ACCOUNT_ID");
    const token = Redacted.value(yield* Config.Redacted("CLOUDFLARE_API_TOKEN"));
    const accessKeyId = yield* tokenId(accountId, token);
    return r2Objects(
      new S3Client({
        accessKeyId,
        secretAccessKey: new Bun.CryptoHasher("sha256").update(token).digest("hex"),
        bucket,
        endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      }),
    );
  }).pipe(Effect.mapError((cause) => (cause instanceof StateStoreError ? cause : storeError(String(cause)))));

export const r2State = (bucket: string) =>
  Layer.effect(
    State,
    Effect.gen(function* () {
      const scope = yield* Effect.scope;
      const context = yield* Effect.context<SecureRandom.SecureRandom>();
      const make = Scope.provide(makeBucketState({ id: "r2", label: "R2", objects: connect(bucket) }), scope).pipe(
        Effect.provideContext(context),
      );
      return yield* Effect.cached(make);
    }),
  );
