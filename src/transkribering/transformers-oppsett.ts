// Oppsett av transformers.js / onnxruntime-web, brukt av transkriberingsworkeren.
//
// onnxruntime-web sin wasm-kjøretid hentes fra appens egne filer. Standard er
// å hente den fra en CDN og laste den som en blob-adresse, og begge deler
// blokkeres av appens Content-Security-Policy (script-src 'self'). Derfor
// peker vi på lokale kopier og slår av blob-hurtigbufferen.
import ortMjsUrl from '../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.mjs?url'
import ortWasmUrl from '../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm?url'

type TransformersModul = typeof import('@huggingface/transformers')

let konfigurert = false
export async function lastTransformers(): Promise<TransformersModul> {
  const modul = await import('@huggingface/transformers')
  if (!konfigurert) {
    modul.env.useWasmCache = false
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const onnx = modul.env.backends.onnx as any
    if (onnx?.wasm) onnx.wasm.wasmPaths = { mjs: new URL(ortMjsUrl, self.location.href).href, wasm: new URL(ortWasmUrl, self.location.href).href }
    konfigurert = true
  }
  return modul
}

/** WebGPU finnes, og det er faktisk en GPU å bruke (ikke alle maskiner eller nettlesere har det). */
export async function harBrukbarWebgpu(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('gpu' in navigator)) return false
  try {
    const gpu = (navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } }).gpu
    return Boolean(await gpu?.requestAdapter())
  } catch {
    return false
  }
}
