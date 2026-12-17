// Lets node run the app's and server's TypeScript as the bundlers do:
// `./x.js` (server) and `./x` (app) imports name `./x.ts` files.
// (node --experimental-strip-types --import ./scripts/ts-resolve.mjs)
import { registerHooks } from 'node:module'

registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx)
    } catch (e) {
      if (!spec.startsWith('.')) throw e
      return next(spec.endsWith('.js') ? spec.slice(0, -3) + '.ts' : spec + '.ts', ctx)
    }
  },
})
