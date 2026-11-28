import { SpotQuery } from "@/types/spotQuery";

// The query format of the SPOT Chat API: entities and properties by name,
// without OSM filters. See lib/chatQuery.server.ts for the conversion.

export type ChatProperty = { name: string; operator?: string; value?: string };

export type ChatEntity = {
  id: number;
  name: string;
  /** CAP-c12: other kinds of object that count as the same entity ("a cafe or a bar"). */
  alternatives?: string[];
  type?: "nwr" | "cluster";
  properties?: ChatProperty[];
  minPoints?: number;
  maxDistance?: string;
};

export type ChatRelation = {
  source: number;
  target: number;
  type: string;
  value?: string;
};

export type ChatQuery = {
  area:
    | { type: "area"; value: string }
    | { type: "bbox"; value?: string }
    | { type: "circle" | "along"; value: string; radius: string }
    | { type: "areas"; values: string[] };
  entities: ChatEntity[];
  relations?: ChatRelation[];
};

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  /** Set by the chat API on a declined turn; sent back unchanged (the lock). */
  refusal?: string | null;
  signature?: string;
};

export type Helpline = { name: string; phone: string; note?: string };

/** The chat API's `refusal` (API.md, "Declined messages"). */
export type ChatRefusal = {
  category: string;
  locked: boolean;
  url?: string | null;
  helplines?: Helpline[];
};

/** What /api/transformSentence returns when it uses the chat API. */
export type ChatTurnResponse = {
  reply: string;
  query: ChatQuery;
  changed: boolean;
  history: ChatMessage[];
  imr: SpotQuery;
  refusal?: ChatRefusal | null;
};
