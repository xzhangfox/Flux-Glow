import { handleAuth } from '../../server/fluxAuth.js'

// The shared Flux AI ledger: balance and recent receipts (flux-billing/ledger.ts handleBilling).
export const GET = async (req: Request) => (await handleAuth(req, 'billing/usage'))!
