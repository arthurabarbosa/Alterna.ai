// Pasta de dados: %APPDATA%\Alterna.ai. Quem vem de uma versão antiga tem a pasta "Foco", que é renomeada uma única vez.
const fs = require("fs");
const path = require("path");

function dataDir(appData) {
  const dir = path.join(appData, "Alterna.ai");
  const old = path.join(appData, "Foco");
  if (fs.existsSync(dir) || !fs.existsSync(old)) return dir;
  try {
    fs.renameSync(old, dir);
    return dir;
  } catch {
    // em uso (versão antiga aberta, por exemplo): segue na pasta antiga e tenta de novo na próxima abertura
    return fs.existsSync(dir) ? dir : old;
  }
}

module.exports = { dataDir };
