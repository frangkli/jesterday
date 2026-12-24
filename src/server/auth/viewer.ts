import { db } from "../db.ts";
import { env } from "../env.ts";
import { newcomerAccount, sampleViewer } from "../local/session.ts";
import { currentAccount } from "./clerk.ts";
import { findUser } from "./logins.ts";

/** The account that sent this request. One without a profile is not a user yet. */
export const accountOf = async (headers: Headers): Promise<string | null> =>
  (env().LOCAL_TOOLS && newcomerAccount(headers)) || currentAccount();

/** Who sent this request: one of our user ids, or null when signed out or without a finished profile. */
export async function viewerOf(headers: Headers): Promise<string | null> {
  const sample = env().LOCAL_TOOLS ? await sampleViewer(db(), headers) : null;
  if (sample) return sample;
  const account = await accountOf(headers);
  return account && (await findUser(db(), account));
}
