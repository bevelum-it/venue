import crypto from "crypto";

export type StoredFileType = "upload" | "authenticated"; // Cloudinary's names for public and private

/** Cloudinary could not read the file, e.g. a renamed or damaged image. */
export class FileRejectedError extends Error {}

export const isCloudStorageReady = () => Boolean(process.env.CLOUDINARY_URL);

function cloudinaryConfig() {
  const match = /^cloudinary:\/\/(\w+):([\w-]+)@([\w-]+)$/.exec((process.env.CLOUDINARY_URL || "").trim());
  // Never include the value here: it holds the secret, and errors go to the log.
  if (!match) throw new Error("CLOUDINARY_URL must look like cloudinary://API_KEY:API_SECRET@CLOUD_NAME");
  const [, apiKey, apiSecret, cloudName] = match;
  return { apiKey, apiSecret, baseUrl: `https://api.cloudinary.com/v1_1/${cloudName}/image` };
}

export async function callCloudinary(
  action: "upload" | "destroy",
  fields: Record<string, string | Blob>
) {
  const { apiKey, apiSecret, baseUrl } = cloudinaryConfig();
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);

  const res = await fetch(`${baseUrl}/${action}`, {
    method: "POST",
    headers: { Authorization: `Basic ${btoa(`${apiKey}:${apiSecret}`)}` },
    body: form,
    signal: AbortSignal.timeout(30_000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const message = `Cloudinary ${action} failed (${res.status}): ${data?.error?.message}`;
    throw res.status === 400 ? new FileRejectedError(message) : new Error(message);
  }
  return data;
}

/** Stores a public venue photo and returns its address. */
export async function uploadPhoto(venueId: string, file: Blob): Promise<string> {
  const data = await callCloudinary("upload", {
    file,
    public_id: `venueflow/photos/${venueId}/${crypto.randomUUID()}`,
    allowed_formats: "jpg,png,webp,avif,gif",
  });
  return data.secure_url;
}

/** Stores a private paper (PSR, tax). Save the returned values; there is no public address. */
export async function uploadPrivateDocument(venueId: string, file: Blob) {
  const type: StoredFileType = "authenticated";
  const data = await callCloudinary("upload", {
    file,
    type,
    public_id: `venueflow/documents/${venueId}/${crypto.randomUUID()}`,
    allowed_formats: "jpg,png,pdf",
  });
  return { publicId: data.public_id as string, format: data.format as string };
}

export function signCloudinaryParams(params: Record<string, string>, apiSecret: string): string {
  const toSign = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");
  return crypto.createHash("sha1").update(toSign + apiSecret).digest("hex");
}

/** Link to a private paper that stops working after `seconds`. Check the user's role before calling. */
export function privateDocumentUrl(publicId: string, format: string, seconds = 60): string {
  const { apiKey, apiSecret, baseUrl } = cloudinaryConfig();
  const now = Math.floor(Date.now() / 1000);
  const params = {
    public_id: publicId,
    format,
    type: "authenticated",
    timestamp: String(now),
    expires_at: String(now + seconds),
  };
  const query = new URLSearchParams({
    ...params,
    api_key: apiKey,
    signature: signCloudinaryParams(params, apiSecret),
  });
  return `${baseUrl}/download?${query}`;
}
