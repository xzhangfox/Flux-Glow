import react from '@vitejs/plugin-react'
import { createReadStream, readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'

// The ONNX runtime for captions made on the device (speech + laughter models), served
// from this site at /ort/ rather than from a CDN.
const ORT_DIR = 'node_modules/onnxruntime-web/dist/'
const ORT_FILES = ['ort-wasm-simd-threaded.asyncify.mjs', 'ort-wasm-simd-threaded.asyncify.wasm']
function ortFiles(): Plugin {
  return {
    name: 'ort-files',
    configureServer(server) {
      server.middlewares.use('/ort/', (req, res, next) => {
        const f = (req.url ?? '').slice(1).split('?')[0]
        if (!ORT_FILES.includes(f)) return next()
        res.setHeader('Content-Type', f.endsWith('.mjs') ? 'text/javascript' : 'application/wasm')
        createReadStream(ORT_DIR + f).pipe(res)
      })
    },
    generateBundle() {
      for (const f of ORT_FILES) this.emitFile({ type: 'asset', fileName: `ort/${f}`, source: readFileSync(ORT_DIR + f) })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), ortFiles()],
})
