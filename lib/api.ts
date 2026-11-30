import { getServerSession } from 'next-auth'
import { authOptions } from './auth'
import { ApiError } from './finance'
import { Prisma } from '@prisma/client'
import { z } from 'zod'
export async function userId() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) throw new ApiError(401, 'Unauthorized')
  return session.user.id
}
export async function api(work: () => Promise<unknown>, status = 200) {
  try {
    return Response.json(await work(), { status })
  } catch (e) {
    if (e instanceof ApiError)
      return Response.json({ error: e.message }, { status: e.status })
    if (e instanceof z.ZodError || e instanceof SyntaxError)
      return Response.json(
        {
          error: 'Invalid input',
          details: e instanceof z.ZodError ? e.flatten() : undefined,
        },
        { status: 400 },
      )
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      ['P2002', 'P2003', 'P2025'].includes(e.code)
    )
      return Response.json(
        { error: 'Conflicting or referenced record' },
        { status: 409 },
      )
    console.error(
      'Request failed',
      e instanceof Error ? e.message : 'Unknown failure',
    )
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}
