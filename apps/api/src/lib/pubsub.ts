import { env } from "../env";

async function ok(res: Response) {
  if (!res.ok) throw new Error(`${new URL(res.url).hostname} ${res.status}`);
  return res;
}

/** Publishes JSON to PUBSUB_TOPIC as the Cloud Run service account. Throws on failure; gives up after 2 s. */
export async function publish(message: object) {
  const signal = AbortSignal.timeout(2000);
  const token = await ok(
    await fetch("http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token", { headers: { "Metadata-Flavor": "Google" }, signal }),
  );
  const { access_token } = (await token.json()) as { access_token: string };
  await ok(
    await fetch(`https://pubsub.googleapis.com/v1/${env.PUBSUB_TOPIC}:publish`, {
      method: "POST",
      headers: { authorization: `Bearer ${access_token}`, "content-type": "application/json" },
      body: JSON.stringify({ messages: [{ data: Buffer.from(JSON.stringify(message)).toString("base64") }] }),
      signal,
    }),
  );
}
