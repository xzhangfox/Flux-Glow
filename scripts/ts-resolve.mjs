// Lets node run the server code as Vercel does: `./x.js` imports there name
// `./x.ts` files. (node --import ./scripts/ts-resolve.mjs)
import { registerHooks } from 'node:module'

registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx)
    } catch (e) {
      if (spec.startsWith('.') && spec.endsWith('.js')) return next(spec.slice(0, -3) + '.ts', ctx)
      throw e
    }
  },
})
