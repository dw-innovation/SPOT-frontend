import { connectToDatabase } from "@/lib/db";

import { CONSENT_VERSION } from "./consent";

type Env = Record<string, string | undefined>;

// The stored answers (`consents`): one document per user id, the latest
// answer with its time and the wording's version, and the earlier answers
// (the last 50) so a record's consent can be traced back.
export type StoredConsent = {
  _id: string;
  agreed: boolean;
  version: string;
  date: Date;
  history?: { agreed: boolean; version: string; date: Date }[];
};

/** How long a request waits for the stored answer before it counts as "no" (ms). */
export const CONSENT_WAIT_MS = 1_000;

const withTimeout = <T>(work: Promise<T>, ms: number, fallback: T): Promise<T> =>
  Promise.race([
    work,
    new Promise<T>((resolve) => {
      const timer = setTimeout(() => resolve(fallback), ms);
      timer.unref?.();
    }),
  ]);

const collection = async () =>
  (await connectToDatabase()).collection<StoredConsent>("consents");

/**
 * The user's answer, or undefined when they have not answered or it cannot be
 * read (the database is down, slow or the user is unknown). Undefined counts
 * as "no": without a stored agreement nothing is stored with text.
 */
export const readConsent = async (
  userId: string | undefined
): Promise<StoredConsent | undefined> => {
  if (!userId) return undefined;
  const work = (async () => {
    try {
      const doc = await (await collection()).findOne({ _id: userId });
      return doc ?? undefined;
    } catch (e) {
      console.error("readConsent failed:", e instanceof Error ? e.message : e);
      return undefined;
    }
  })();
  return withTimeout(work, CONSENT_WAIT_MS, undefined);
};

/** Whether the user agreed to the current way of storing (any version counts). */
export const hasAgreed = (consent: StoredConsent | undefined): boolean =>
  consent?.agreed === true;

/** Stores an answer (given or withdrawn); throws when the database fails. */
export const writeConsent = async (
  userId: string,
  agreed: boolean,
  now: Date = new Date()
): Promise<StoredConsent> => {
  const entry = { agreed, version: CONSENT_VERSION, date: now };
  await (await collection()).updateOne(
    { _id: userId },
    {
      $set: entry,
      $push: { history: { $each: [entry], $slice: -50 } },
    },
    { upsert: true }
  );
  return { _id: userId, ...entry };
};

/**
 * Whether the text of a message declined as self-harm may be stored when the
 * user agreed (health data, GDPR Art. 9: a decision for the team). Off unless
 * LOG_SELF_HARM_TEXT is "on".
 */
export const selfHarmTextAllowed = (env: Env = process.env) =>
  ["1", "on", "true", "yes"].includes(env.LOG_SELF_HARM_TEXT?.trim().toLowerCase() ?? "");
