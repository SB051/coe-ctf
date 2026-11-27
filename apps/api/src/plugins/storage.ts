import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { Elysia } from "elysia";
import { env } from "../env";

/**
 * Object key convention (store ONLY the key in Postgres, column `*_key`):
 *   <area>/<ownerId>/<uuid>-<safe-filename>
 * areas: avatars (user id) | challenges (challenge id) | media (uploader user id)
 *        | teams (team id) | organizations (org id) | courses (course id)
 * Legacy GridFS files migrate to:  <area>/<ownerId>/legacy-<gridfsId>-<safe-filename>
 */
export type StorageArea = "avatars" | "challenges" | "media" | "teams" | "organizations" | "courses";

export function storageKey(area: StorageArea, ownerId: string, filename: string): string {
  const safe =
    filename
      .normalize("NFKD")
      .replace(/[^\w.\-]+/g, "_")
      .replace(/_+/g, "_")
      .slice(-120) || "file";
  return `${area}/${ownerId}/${crypto.randomUUID()}-${safe}`;
}

const base = {
  region: env.S3_REGION,
  forcePathStyle: true, // MinIO
  credentials: { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY },
};
const s3 = new S3Client({ ...base, endpoint: env.S3_ENDPOINT });
const presigner = new S3Client({ ...base, endpoint: env.S3_PUBLIC_ENDPOINT });

export const storage = {
  async put(key: string, body: Blob | Uint8Array | string, contentType = "application/octet-stream") {
    const bytes = body instanceof Blob ? new Uint8Array(await body.arrayBuffer()) : body;
    await s3.send(new PutObjectCommand({ Bucket: env.S3_BUCKET, Key: key, Body: bytes, ContentType: contentType }));
    return key;
  },
  /**
   * Short-lived GET URL. Pass `downloadName` to force a download with that file name; downloads are
   * served as application/octet-stream unless `contentType` says otherwise, whatever the object was
   * stored with (migrated files, other S3 backends without nosniff).
   */
  signedUrl(key: string, opts: { expiresIn?: number; downloadName?: string; contentType?: string } = {}) {
    return getSignedUrl(
      presigner,
      new GetObjectCommand({
        Bucket: env.S3_BUCKET,
        Key: key,
        ResponseContentDisposition: opts.downloadName
          ? `attachment; filename*=UTF-8''${encodeURIComponent(opts.downloadName)}`
          : undefined,
        ResponseContentType: opts.contentType ?? (opts.downloadName ? "application/octet-stream" : undefined),
      }),
      { expiresIn: opts.expiresIn ?? 300 },
    );
  },
  async delete(key: string) {
    await s3.send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
  },
};

export const storagePlugin = new Elysia({ name: "storage" }).decorate("storage", storage);
