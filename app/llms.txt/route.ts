// /llms.txt: a plain summary of Aphrodite for AI assistants and answer engines (the llmstxt.org convention).
import { llmsText } from "../../lib/llms.ts";

export const dynamic = "force-static";

export function GET() {
  return new Response(llmsText(), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
