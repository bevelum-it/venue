import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { MANAGEMENT_ROLES, requireVenueRole } from "@/lib/auth";
import { FileRejectedError, isCloudStorageReady, uploadPhoto } from "@/lib/storage";
import { handleApiError } from "@/lib/api-utils";

const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
};

const MAX_BYTES = 4 * 1024 * 1024; // Vercel refuses requests over 4.5 MB

async function savePhotoToDisk(venueId: string, file: File): Promise<string> {
  const fileName = `${crypto.randomUUID()}.${ALLOWED_TYPES[file.type]}`;
  const uploadDir = path.join(process.cwd(), "public", "uploads", venueId);
  await mkdir(uploadDir, { recursive: true });
  await writeFile(path.join(uploadDir, fileName), Buffer.from(await file.arrayBuffer()));
  return `/uploads/${venueId}/${fileName}`;
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireVenueRole(MANAGEMENT_ROLES);
    const formData = await req.formData().catch(() => null); // not a form at all
    const file = formData?.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Image file is required." }, { status: 400 });
    }
    if (!ALLOWED_TYPES[file.type]) {
      return NextResponse.json(
        { error: "Unsupported image format. Use JPG, PNG, WEBP, AVIF, or GIF." },
        { status: 400 }
      );
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "Image exceeds the 4 MB limit." }, { status: 400 });
    }
    if (process.env.VERCEL && !isCloudStorageReady()) {
      return NextResponse.json({ error: "Photo storage is not set up yet." }, { status: 503 });
    }

    const url = isCloudStorageReady()
      ? await uploadPhoto(session.venueId, file)
      : await savePhotoToDisk(session.venueId, file);
    return NextResponse.json({ url }, { status: 201 });
  } catch (err) {
    if (err instanceof FileRejectedError) {
      console.error("[Upload]", err.message);
      return NextResponse.json({ error: "This file is not a readable image." }, { status: 400 });
    }
    return handleApiError(err);
  }
}
