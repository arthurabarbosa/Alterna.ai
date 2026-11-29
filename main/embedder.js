// Roda o modelo. No app é um processo separado (utilityProcess): o cálculo é pesado e, no processo
// principal, travava a janela inteira. Fora do Electron (testes em Node) é usado direto.
const os = require("os");
const path = require("path");

const MODEL = "Xenova/paraphrase-multilingual-MiniLM-L12-v2";

let loading = null;
function model() {
  return (loading ||= (async () => {
    const { pipeline, env } = await import("@huggingface/transformers");
    env.localModelPath = path.join(__dirname, "..", "models").replace("app.asar", "app.asar.unpacked") + path.sep;
    env.allowRemoteModels = false;
    // poucos núcleos: o resto do computador (e o vídeo tocando) continua livre
    const threads = Math.max(1, Math.min(4, Math.floor(os.cpus().length / 3)));
    return pipeline("feature-extraction", MODEL, { dtype: "q8", session_options: { intraOpNumThreads: threads, interOpNumThreads: 1 } });
  })().catch((e) => { loading = null; throw e; }));
}

/** vetores de uma lista de textos, num único Float32Array (384 números por texto) */
async function run(texts) {
  const ex = await model();
  // o modelo diferencia maiúsculas: TÍTULO EM CAIXA ALTA virava ruído
  return (await ex(texts.map((t) => t.toLowerCase()), { pooling: "mean", normalize: true })).data;
}

if (process.parentPort) {
  try { os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch {}
  let queue = Promise.resolve();
  process.parentPort.on("message", ({ data: { id, texts } }) => {
    queue = queue.then(async () => {
      try { process.parentPort.postMessage({ id, data: Float32Array.from(await run(texts)) }); }
      catch (e) { process.parentPort.postMessage({ id, error: e.message }); }
    });
  });
}

module.exports = { run };
