import { handleAuth } from '../../server/fluxAuth.js'

// GET: who is signed in (and a fresh database token). DELETE: sign out.
export const GET = async (req: Request) => (await handleAuth(req, 'auth/session'))!
export const DELETE = async (req: Request) => (await handleAuth(req, 'auth/session'))!
