import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { MANAGEMENT_ROLES, requireVenueRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";

const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
};

const MAX_DISK_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_INLINE_BYTES = 2 * 1024 * 1024; // 2 MB on serverless read-only fs

export async function POST(req: NextRequest) {
  try {
    const session = await requireVenueRole(MANAGEMENT_ROLES);
    const formData = await req.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "Image file is required." }, { status: 400 });
    }

    const ext = ALLOWED_TYPES[file.type];
    if (!ext) {
      return NextResponse.json(
        { error: "Unsupported image format. Use JPG, PNG, WEBP, AVIF, or GIF." },
        { status: 400 }
      );
    }

    const useInline =
      process.env.VERCEL === "1" && process.env.STORAGE_MODE !== "local";

    const maxBytes = useInline ? MAX_INLINE_BYTES : MAX_DISK_BYTES;
    if (file.size > maxBytes) {
      return NextResponse.json(
        {
          error: useInline
            ? "Image exceeds 2 MB limit for serverless inline storage."
            : "Image exceeds 5 MB upload limit.",
        },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    if (useInline) {
      const dataUrl = `data:${file.type};base64,${buffer.toString("base64")}`;
      return NextResponse.json({ url: dataUrl, mode: "inline" }, { status: 201 });
    }

    const safeVenueDir = session.venueId.replace(/[^a-zA-Z0-9_-]/g, "");
    const rawBase = path.basename(file.name, path.extname(file.name));
    const safeBase = rawBase.toLowerCase().replace(/[^a-z0-9-_]+/g, "-").slice(0, 40) || "photo";
    const fileName = `${Date.now()}-${safeBase}.${ext}`;

    const uploadDir = path.join(process.cwd(), "public", "uploads", safeVenueDir);
    await mkdir(uploadDir, { recursive: true });
    await writeFile(path.join(uploadDir, fileName), buffer);

    return NextResponse.json(
      { url: `/uploads/${safeVenueDir}/${fileName}`, mode: "disk" },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
