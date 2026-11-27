// The user's agreement to store what they type (the logging decision of
// 27 Nov 2026). Shared by the browser and the server.
//
// With the agreement every record keeps the prompt and the search; without it
// a request is recorded without text. The answer is kept per user on the
// server (`consents`, by user id) and sent to the NLP and the chat API with
// every request in CONSENT_HEADER ("yes" or "no"; no header means no).
//
// PLACEHOLDER WORDING: the texts below are drafts for the team's and legal
// review, not final. Bump CONSENT_VERSION whenever the wording changes; every
// record stores the version the user answered.

export const CONSENT_VERSION = "draft-2026-11-27";

export const CONSENT_HEADER = "X-Spot-Log-Consent";
/** The version of the wording the user agreed to, sent with "yes" (the NLP stores it). */
export const CONSENT_VERSION_HEADER = "X-Spot-Log-Consent-Version";

export type ConsentAnswer = {
  /** null: not asked yet (no message may be sent). */
  agreed: boolean | null;
  version: string | null;
  date: string | null;
};

/** The header's value for an answer: anything but an agreement is "no". */
export const consentHeaderValue = (agreed: boolean | null | undefined) =>
  agreed === true ? "yes" : "no";

/** Both headers for an answer: the version only with an agreement. */
export const consentHeaders = (
  consent: { agreed?: boolean | null; version?: string | null } | null | undefined
): Record<string, string> => ({
  [CONSENT_HEADER]: consentHeaderValue(consent?.agreed),
  ...(consent?.agreed === true && consent.version ? { [CONSENT_VERSION_HEADER]: consent.version } : {}),
});

/** Reads the header as the services do: only "yes" is an agreement. */
export const consentFromHeader = (value: string | null | undefined): boolean =>
  value?.trim().toLowerCase() === "yes";

export const CONSENT_TEXT = {
  // The AI notice (safeguards P1; the EU AI Act's transparency duty).
  aiNotice:
    "SPOT's search assistant is an AI system. It turns what you type into a map search and can make mistakes: check the search it shows before you rely on the results.",
  question: "May SPOT store what you type?",
  explanation:
    "If you agree, SPOT stores your messages and the searches made from them with your pseudonymous user id, to find and fix mistakes and to improve the search. If you do not agree, SPOT still works the same, and only records that a request was made (time, duration, errors), without its text. You can change your answer at any time in the menu.",
  agree: "Yes, store what I type",
  decline: "No, do not store it",
  placeholderNote: "Draft wording, pending legal review.",
  wordingChanged: "The wording of this question has changed since you agreed. Please answer again.",
  feedbackNeedsConsent:
    "Comments are stored only if you allow storing what you type (in the menu). Your thumbs vote is kept without your search.",
  storedOn: "Storing what you type: on",
  storedOff: "Storing what you type: off",
} as const;
