import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const persisted: Record<string, unknown>[] = [];
vi.mock("@/lib/errorReporting.server", () => ({
  persistErrorReport: vi.fn(async (report: Record<string, unknown>) => {
    persisted.push(report);
    return "stored";
  }),
}));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("next-auth", () => ({
  getServerSession: vi.fn(async () => ({ user: { name: "Ann", email: "ann@example.org" } })),
}));
vi.mock("next-auth/jwt", () => ({ getToken: vi.fn(async () => "session-token") }));

import { DEFAULT_NLP_MODEL, nlpModel } from "@/lib/nlpModel";

type Call = { url: string; body: Record<string, unknown> };

const stubNlp = (status: number, answer: unknown) => {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init.body)) });
      return new Response(JSON.stringify(answer), { status });
    })
  );
  return calls;
};

const post = (body: unknown) =>
  new NextRequest("http://spot.example/api/transformSentence", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Request-ID": "req-12345678" },
    body: JSON.stringify(body),
  });

describe("INF32: the one-shot path sends the NLP API's production model", () => {
  beforeEach(() => {
    persisted.length = 0;
    vi.stubEnv("NLP_API", "http://nlp.example");
    vi.stubEnv("SPOT_CHAT_API", "");
    vi.stubEnv("REQUEST_LOG", "off");
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("defaults to llmhub, not the removed t5", () => {
    expect(DEFAULT_NLP_MODEL).toBe("llmhub");
    expect(nlpModel({})).toBe("llmhub");
    expect(nlpModel({ NLP_MODEL: "  " })).toBe("llmhub");
    expect(nlpModel({ NLP_MODEL: "other" })).toBe("other");
  });

  it("sends llmhub when NLP_MODEL is unset", async () => {
    vi.stubEnv("NLP_MODEL", "");
    const calls = stubNlp(200, { imr: { nodes: [] } });
    const { POST } = await import("../../src/app/api/transformSentence/route");
    const response = await POST(post({ sentence: "cafes in Bonn" }));
    expect(response.status).toBe(200);
    expect(calls[0].url).toBe("http://nlp.example/transform-sentence-to-imr");
    expect(calls[0].body.model).toBe("llmhub");
  });
});
