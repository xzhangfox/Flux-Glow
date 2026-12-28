import { handleAuth } from '../../server/fluxAuth.js'

// The shared Flux AI ledger: accepting the AI usage policy (flux-billing/ledger.ts handleBilling).
export const POST = async (req: Request) => (await handleAuth(req, 'billing/consent'))!
