// Baixa o modelo de similaridade para models/ (grande demais para o Git). Roda sozinho no npm install.
// Origem: https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2
// Conversão de sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2 (licença Apache-2.0).
const fs = require("fs");
const path = require("path");

const NAME = "Xenova/paraphrase-multilingual-MiniLM-L12-v2";
const FILES = ["config.json", "tokenizer.json", "tokenizer_config.json", "onnx/model_quantized.onnx"];

(async () => {
  for (const f of FILES) {
    const out = path.join(__dirname, "..", "models", NAME, f);
    if (fs.existsSync(out)) continue;
    console.log("baixando", f);
    const r = await fetch(`https://huggingface.co/${NAME}/resolve/main/${f}`);
    if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out + ".part", Buffer.from(await r.arrayBuffer()));
    fs.renameSync(out + ".part", out);
  }
})().catch((e) => { console.error("Não deu para baixar o modelo:", e.message); process.exit(1); });
