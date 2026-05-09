// PHASE 4: SSE streaming endpoint.
//
// Contract:
//   POST /api/research
//   body: ResearchRequest (validated via zod)
//   200: text/event-stream — `data: {json}\n\n` lines, one per StreamEvent
//   400: { error, issues? } JSON on validation failure (non-streaming)
//
// Each `data:` line is a JSON-encoded `StreamEvent` from the orchestrator.
// The client (lib/streaming.ts) parses these and updates the UI in real time.

import { NextRequest } from "next/server";
import { z } from "zod";
import {
  ResearchInputError,
  runResearchStream,
} from "@/lib/agents/orchestrator";
import type { ResearchRequest } from "@/lib/types";

export const runtime = "nodejs";
// SSE responses must not be statically rendered.
export const dynamic = "force-dynamic";
// Long-running stream: bump Vercel's default 10s function timeout.
export const maxDuration = 60;

// Zod schemas matching lib/types.ts. Kept local to avoid leaking zod into
// non-route code.
const ICPSchema = z.object({
  description: z.string().min(1),
  industry: z.string().optional(),
  role: z.string().optional(),
  companyStage: z.string().optional(),
  signalHint: z.string().optional(),
});

const LeadSchema = z.object({
  id: z.string().min(1),
  name: z.string().optional(),
  role: z.string().optional(),
  company: z.string().min(1),
  companyDomain: z.string().optional(),
  raw: z.string().optional(),
});

const RequestSchema = z
  .object({
    mode: z.enum(["icp", "paste"]),
    icp: ICPSchema.optional(),
    leads: z.array(LeadSchema).optional(),
    pitch: z.string().min(1),
  })
  .refine((v) => (v.mode === "icp" ? !!v.icp : true), {
    message: "icp is required when mode='icp'",
  })
  .refine(
    (v) =>
      v.mode === "paste" ? Array.isArray(v.leads) && v.leads.length > 0 : true,
    { message: "leads[] is required when mode='paste'" },
  );

export async function POST(req: NextRequest): Promise<Response> {
  let parsedBody: unknown;
  try {
    parsedBody = await req.json();
  } catch {
    return jsonResponse({ error: "invalid JSON body" }, 400);
  }

  const validated = RequestSchema.safeParse(parsedBody);
  if (!validated.success) {
    return jsonResponse(
      {
        error: "validation failed",
        issues: validated.error.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      },
      400,
    );
  }

  const request: ResearchRequest = validated.data;

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      const send = (event: unknown) => {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(event)}\n\n`),
        );
      };

      try {
        for await (const event of runResearchStream(request)) {
          send(event);
        }
      } catch (err) {
        const message =
          err instanceof ResearchInputError
            ? err.message
            : err instanceof Error
              ? err.message
              : String(err);
        send({ type: "error", message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      // Ask intermediaries (e.g. Vercel) not to buffer.
      "X-Accel-Buffering": "no",
    },
  });
}

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
