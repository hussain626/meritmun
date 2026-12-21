import { readFile } from "node:fs/promises";
import path from "node:path";
import { certificateState } from "@/lib/delegate/certificate";
import { getDelegate } from "@/lib/delegate/session";

/**
 * The blank certificate, which carries signatures: only for a signed-in
 * delegate whose own certificate is open, never a public file.
 */
export async function GET() {
  const delegate = await getDelegate();
  if (!delegate) return new Response("Sign in first.", { status: 401 });
  if (!certificateState(delegate).ready) {
    return new Response("Your certificate is not open yet.", { status: 403 });
  }
  const file = await readFile(
    path.join(process.cwd(), "assets", "certificate", "participation.jpg"),
  );
  return new Response(new Uint8Array(file), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store" },
  });
}
