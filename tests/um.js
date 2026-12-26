/* RODA SÓ ALGUNS TESTES, pelo nome do arquivo:  node tests/um.js mcp-conversas extensao
 * Serve para conferir uma correção sem esperar a suíte inteira (tests/rodar.js), que continua sendo a palavra final. */
const path = require("path");
const { comVigia, anunciar } = require("./vigia.js");
const nomes = process.argv.slice(2);
let terminou = false;
process.on("exit", (c) => { if (!terminou && !c) { console.log("NÃO TERMINOU: um teste ficou esperando para sempre."); process.exitCode = 1; } });
(async () => {
  let ruins = nomes.length ? 0 : 1;
  if (!nomes.length) console.log("Diga o nome do teste. Exemplo: node tests/um.js mcp-conversas");
  for (const n of nomes) {
    let falhas;
    try { falhas = await comVigia(Promise.resolve(require(path.join(__dirname, n + ".js")).testes()), n); }
    catch (e) { falhas = [(e && e.stack) || String(e)]; }
    console.log((falhas.length ? "  FALHOU  " : "  ok      ") + n);
    falhas.forEach((f) => console.log("            " + f));
    anunciar(n, falhas);
    if (falhas.length) ruins++;
  }
  terminou = true;
  process.exit(ruins ? 1 : 0);
})();
