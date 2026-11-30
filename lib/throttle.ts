import { createHash } from 'node:crypto'
import { db } from './db'
export async function allowAuth(value: string): Promise<boolean> {
  const key = createHash('sha256')
    .update(value.trim().toLowerCase())
    .digest('hex')
  // One atomic PostgreSQL statement across all application processes.
  const rows = await db.$queryRaw<
    Array<{ count: number }>
  >`INSERT INTO "AuthAttempt" (key,count,"resetAt") VALUES (${key},1,NOW()+INTERVAL '15 minutes') ON CONFLICT (key) DO UPDATE SET count=CASE WHEN "AuthAttempt"."resetAt"<NOW() THEN 1 ELSE "AuthAttempt".count+1 END,"resetAt"=CASE WHEN "AuthAttempt"."resetAt"<NOW() THEN NOW()+INTERVAL '15 minutes' ELSE "AuthAttempt"."resetAt" END RETURNING count`
  return rows[0].count <= 30
}
