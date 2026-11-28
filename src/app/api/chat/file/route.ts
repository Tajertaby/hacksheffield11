import { NextResponse } from "next/server";
import { ownerFor } from "@/lib/auth/limits";
import { getChatStore } from "@/lib/chat/store";

/** GET /api/chat/file?id= → a chat attachment or generated image, only for the chat's owner. */
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  const owner = await ownerFor(request);
  if (!owner || !id) return NextResponse.json({ error: "File not found." }, { status: 404 });
  try {
    const file = await getChatStore(owner.signedIn).getAttachment(owner.id, id);
    if (!file) return NextResponse.json({ error: "File not found." }, { status: 404 });
    const inline = file.mediaType.startsWith("image/") || file.mediaType === "application/pdf";
    return new NextResponse(Buffer.from(file.data), {
      headers: {
        "Content-Type": file.mediaType,
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${encodeURIComponent(file.name)}"`,
        "Cache-Control": "private, max-age=3600",
        // Uploaded files are served back as data, never run as a page on this site.
        "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("[chat] couldn't load file:", err instanceof Error ? err.message : String(err));
    return NextResponse.json({ error: "Files are unavailable right now." }, { status: 503 });
  }
}
