// Validated once at boot. Add new variables here AND in /.env.example.
function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env var ${name} (see .env.example)`);
  return v;
}

const secret = req("BETTER_AUTH_SECRET");
if (secret.length < 32) throw new Error("BETTER_AUTH_SECRET must be at least 32 characters");

export const env = {
  DATABASE_URL: req("DATABASE_URL"),
  API_PORT: Number(process.env.API_PORT ?? 3001),
  APP_URL: req("APP_URL"),
  BETTER_AUTH_SECRET: secret,
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID ?? "",
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET ?? "",
  S3_ENDPOINT: req("S3_ENDPOINT"),
  /** Host the browser uses for signed URLs; defaults to S3_ENDPOINT (fine in dev). */
  S3_PUBLIC_ENDPOINT: process.env.S3_PUBLIC_ENDPOINT || req("S3_ENDPOINT"),
  S3_REGION: process.env.S3_REGION ?? "us-east-1",
  S3_BUCKET: req("S3_BUCKET"),
  S3_ACCESS_KEY: req("S3_ACCESS_KEY"),
  S3_SECRET_KEY: req("S3_SECRET_KEY"),
  /** projects/<project>/topics/<topic>; empty = solve events are not published. */
  PUBSUB_TOPIC: process.env.PUBSUB_TOPIC ?? "",
} as const;
