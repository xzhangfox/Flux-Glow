import { handleAuth } from '../../server/fluxAuth.js'

// Configuration check (no secrets): can this server see accounts, and if not,
// which setting is wrong?
export const GET = async (req: Request) => (await handleAuth(req, 'auth/status'))!
