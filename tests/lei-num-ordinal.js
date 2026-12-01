/* =====================================================================
 * O ART. 8º-A É UM SÓ (19.227.0)
 *
 * O ACHADO (na conferência "está atualizada?" com a biblioteca real): a LC 116 guardada tinha os artigos "8O-A" e
 * "8º-B". O Planalto escreve "Art. 8o-A" e "Art. 8º-B"; a identidade do artigo (leiNumNormal) só tirava o ordinal do
 * FIM ("1º" → "1"), e o mesmo artigo virava três: "8O-A" no texto, "8º-A" numa citação, "8-A" noutra. A citação
 * "art. 8º-A" não achava o artigo.
 *
 * O QUE PRECISA SER VERDADE:
 *  N1. "8o-A", "8O-A", "8º-A", "8°-A", "8ª-A" e "8-A" são "8-A"; o resto da identidade não muda;
 *  N2. o texto do Planalto dá os artigos 8-A e 8-B, mostrados como "8º-A" e "8º-B";
 *  N3. a citação "art. 8º-A" (ou "8-A") acha o artigo "Art. 8o-A", e a nota dele;
 *  N4. o que foi guardado com o número antigo é renomeado: notas por artigo, alterações, repetidos conferidos, "onde
 *      parei" e os ★ importantes; chave nova que já existe não é sobrescrita; rodar de novo não muda nada;
 *  N5. o restauro de um backup antigo também renomeia.
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const NL = String.fromCharCode(10);
  const LEI = ["LEI COMPLEMENTAR Nº 116, DE 31 DE JULHO DE 2003", "",
    "Art. 8o Alíquotas máximas.", "",
    "Art. 8o-A A alíquota mínima do Imposto Sobre Serviços de Qualquer Natureza é de 2% (dois por cento).", "",
    "Art. 8º-B Os Municípios revogarão os dispositivos que contrariem o disposto no art. 8o-A.", "",
    "Art. 9o Esta Lei Complementar entra em vigor na data de sua publicação."].join(NL);

  /* N1 */
  {
    const { api } = rodar();
    const iguais = ["8o-A", "8O-A", "8º-A", "8°-A", "8ª-A", "8-A", "8 º - A", "8º–A"].map((x) => api.leiNumNormal(x));
    ok(iguais.every((x) => x === "8-A"), "N1 todas as grafias do 8º-A dão 8-A: " + JSON.stringify(iguais));
    ok(api.leiNumNormal("8º") === "8" && api.leiNumNormal("10") === "10" && api.leiNumNormal("5º-A-B") === "5-A-B" && api.leiNumNormal("1.º") !== "",
      "N1a o resto da identidade não muda: " + [api.leiNumNormal("8º"), api.leiNumNormal("5º-A-B")].join(","));
    ok(api.leiNumCruLimpo("8o-A") === "8º-A" && api.leiNumCruLimpo("8O-A") === "8º-A" && api.leiNumCruLimpo("42O") === "42º", "N1b o número como se mostra: 8º-A");
  }

  /* N2 / N3 */
  {
    const { api } = rodar();
    api.matIniciar(); api.leiIniciar();
    api.leiGuardar({ id: "lei_lc116t", nome: "LC 116/2003 teste", texto: LEI });
    const l = api.leiDe("lei_lc116t");
    const nums = api.leiArtigosEfetivos(l).map((a) => a.num);
    ok(JSON.stringify(nums) === JSON.stringify(["8", "8-A", "8-B", "9"]), "N2 os artigos: " + JSON.stringify(nums));
    ok(api.leiArtigos(LEI).filter((a) => a.num === "8-A")[0].numCru === "8º-A", "N2a o 8o-A se mostra como 8º-A: " + api.leiArtigos(LEI).map((a) => a.numCru).join(" "));
    ok(api.leiTemArtigo(l, "8º-A") && api.leiTemArtigo(l, "8-A") && api.leiTemArtigo(l, "8o-A") && api.leiTemArtigo(l, "8º-B"), "N3 a citação acha o artigo, escrita de qualquer jeito");
    api.leiNotaGuardar("lei_lc116t", "8º-A", "alíquota mínima de 2%");
    ok(api.leiNotaDeEm(api.leiDe("lei_lc116t"), "8o-A") === "alíquota mínima de 2%" && api.leiNotaDeEm(api.leiDe("lei_lc116t"), "8-A") === "alíquota mínima de 2%",
      "N3a a nota guardada pelo 8º-A é a do 8o-A e a do 8-A");
  }

  /* N4 a migração */
  {
    const { api } = rodar();
    api.matIniciar(); api.leiIniciar();
    api.leiGuardar({ id: "lei_velha", nome: "LC 116/2003 velha", texto: LEI,
      notasArtigos: { "8O-A": "nota do 8-A", "8º-B": "nota do 8-B", "9": "nota do 9" },
      alteracoes: { "8º-B": { texto: "Art. 8º-B Outra redação.", fonteAlteracao: "LC 157/2016" } },
      repetidosOk: ["8O-A", "9"], parei: "8O-A" });
    api.leiGuardar({ id: "lei_conflito", nome: "Outra", texto: LEI, notasArtigos: { "8O-A": "velha", "8-A": "nova" } });
    api.loja.setItem("eac_lei_importantes", JSON.stringify({ "lei_velha|": { arts: { "8O-A": { de: "voce" }, "9": { de: "ia" } } } }));
    const nMig = api.leisMigrarNumOrdinal();
    const l = api.leiDe("lei_velha");
    ok(nMig === 3, "N4 renomeou nas duas leis e nos importantes: " + nMig);
    ok(JSON.stringify(Object.keys(l.notasArtigos).sort()) === JSON.stringify(["8-A", "8-B", "9"]) && l.notasArtigos["8-A"] === "nota do 8-A",
      "N4a as notas: " + JSON.stringify(l.notasArtigos));
    ok(l.alteracoes["8-B"] && !l.alteracoes["8º-B"] && JSON.stringify(l.repetidosOk) === JSON.stringify(["8-A", "9"]) && l.parei === "8-A",
      "N4b alterações, repetidos conferidos e onde parei: " + JSON.stringify([Object.keys(l.alteracoes), l.repetidosOk, l.parei]));
    ok(l.texto === LEI, "N4c o texto da lei não muda");
    ok(JSON.stringify(api.leiDe("lei_conflito").notasArtigos) === JSON.stringify({ "8-A": "nova" }), "N4d a chave nova que já existe não é sobrescrita");
    const imp = JSON.parse(api.loja.getItem("eac_lei_importantes"));
    ok(JSON.stringify(Object.keys(imp["lei_velha|"].arts).sort()) === JSON.stringify(["8-A", "9"]), "N4e os ★ importantes: " + JSON.stringify(imp));
    ok(api.leisMigrarNumOrdinal() === 0, "N4f rodar de novo não muda nada");
    ok(api.leiNotaDeEm(api.leiDe("lei_velha"), "8º-A") === "nota do 8-A", "N4g depois de migrar, a citação 8º-A acha a nota antiga");
  }

  /* N5 */
  {
    const src = fs.readFileSync(path.join(__dirname, "..", "docs", "backup.js"), "utf8");
    const ls = fs.readFileSync(path.join(__dirname, "..", "docs", "lei-seca.js"), "utf8");
    ok(/leisMigrarNumOrdinal\(\)[^\n]*\n\s*return aplicar\.length;/.test(src), "N5 o restauro do backup renomeia os números antigos");
    ok(/leisIdbMigrar\(\)\)\.then\(\(\) => \{ try \{ leisMigrarNumOrdinal\(\); \}/.test(ls), "N5a e ao carregar as leis");
  }
  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };
