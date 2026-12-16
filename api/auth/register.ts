import { handleAuth } from '../../server/fluxAuth.js'
import { newGlowUser } from '../../server/glowUser.js'

export const POST = async (req: Request) => (await handleAuth(req, 'auth/register', { appName: 'Flux Glow', newUserDefaults: newGlowUser }))!
