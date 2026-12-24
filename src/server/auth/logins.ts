import type { Database } from "../db.ts";

const PROVIDER = "clerk";

/** The user that a Clerk account belongs to, or null before their profile is made. */
export async function findUser(db: Database, account: string): Promise<string | null> {
  const login = await db
    .selectFrom("logins")
    .select("userId")
    .where("provider", "=", PROVIDER)
    .where("subject", "=", account)
    .executeTakeFirst();
  return login?.userId ?? null;
}

export const addLogin = (tx: Database, account: string, userId: string) =>
  tx.insertInto("logins").values({ provider: PROVIDER, subject: account, userId }).execute();

export async function accountsOf(db: Database, userId: string): Promise<string[]> {
  const logins = await db
    .selectFrom("logins")
    .select("subject")
    .where("provider", "=", PROVIDER)
    .where("userId", "=", userId)
    .execute();
  return logins.map((login) => login.subject);
}
