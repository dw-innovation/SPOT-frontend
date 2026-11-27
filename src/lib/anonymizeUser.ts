import crypto from "crypto";
import { Session } from "next-auth";

type Env = Record<string, string | undefined>;

const sha256 = (text: string) =>
  crypto.createHash("sha256").update(text).digest("hex");

const list = (value: string | undefined) =>
  (value ?? "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

// The ids before FE19: 5 hex characters (20 bits) of a hash of the display
// name, and any name containing "kid2" kept in plain text as a test account.
const nameBasedId = (session: Session, env: Env): string | undefined => {
  const userName = session.user?.name;
  if (!userName) return undefined;
  const userEmail = session.user?.email || "";
  const isKid2 = userName.toLowerCase().includes("kid2");
  const prefix = [
    userEmail.toLowerCase().endsWith("@dw.com") ? "DW" : null,
    isKid2 ? "KID2" : null,
  ]
    .filter(Boolean)
    .join("-");
  const hash = sha256(userName + (env.APP_SALT || ""));
  return isKid2 ? userName : prefix ? `${prefix}-${hash.slice(-5)}` : hash.slice(-5);
};

/**
 * A stable, pseudonymous user id for the logs and the analytics (FE19).
 *
 * - Made from the account (the email, or the user name of a shared account),
 *   not the display name: two people with the same name no longer share an
 *   id. 16 hex characters (64 bits) of a salted hash instead of 5, so ids do
 *   not collide in the user counts. DW accounts keep the "DW-" prefix.
 * - Test accounts are the ones listed in TEST_ACCOUNTS (user names or emails,
 *   comma-separated) and keep their name as id; a name that merely contains
 *   "kid2" is an ordinary user now.
 * - USER_ID_SCHEME=name gives the ids of before, for a dashboard that has to
 *   continue an old series.
 */
export const anonymizeUser = (
  session: Session | null,
  env: Env = process.env
): string | undefined => {
  if (!session?.user) return undefined;
  if (env.USER_ID_SCHEME === "name") return nameBasedId(session, env);

  const name = session.user.name?.trim() || "";
  const account = (session.user.email?.trim() || name).toLowerCase();
  if (!account) return undefined;

  const tests = list(env.TEST_ACCOUNTS);
  if (tests.includes(account) || (name && tests.includes(name.toLowerCase()))) {
    return name || account;
  }

  const hash = sha256(`${env.APP_SALT || ""}:${account}`).slice(0, 16);
  return account.endsWith("@dw.com") ? `DW-${hash}` : hash;
};
