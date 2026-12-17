import { handleAuth } from '../../server/fluxAuth.js'
import { newGlowUser } from '../../server/glowUser.js'

export const POST = async (req: Request) => (await handleAuth(req, 'auth/login', { appName: 'Flux Glow', newUserDefaults: newGlowUser }))!
