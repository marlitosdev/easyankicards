/* =====================================================================
 * O ACERVO DE LEIS REAIS (19.232.0)
 *
 * POR QUE EXISTE. Cada correção da limpeza era testada com um exemplo pequeno escrito para ela — e a próxima lei, de
 * outra fonte, quebrava em outro ponto (a multa da Lei 5.900 apagada como cabeçalho, o índice do LegisWeb virando
 * anexo). O acervo é a régua: leis de verdade, salvas como vieram da fonte (Planalto, LegisWeb, PDF…), cada uma com o
 * que se espera do resultado. Toda mudança na limpeza roda contra o acervo inteiro.
 *
 * ONDE MORA. Numa pasta FORA do repositório — ../../acervo-leis (irmã de easyankicards), ou a de EAC_ACERVO —, porque
 * páginas salvas e PDFs podem trazer marca-d'água, login ou dado pessoal. Nada dela vai para o Git. Sem a pasta, a
 * suíte segue (PULADO).
 *
 * CADA CASO é uma subpasta com a fonte (fonte.html / fonte.htm / fonte.txt — o texto que o app extraiu de um PDF ou
 * .docx) e um caso.json:
 *   { "nome", "fonte", "artigos": n | {min,max}, "primeiro", "ultimo", "anexos": n,
 *     "deveFicar": [{ "texto", "vezes"?, "onde"?: "texto" }], "naoDeveFicar": [{ "texto" }],
 *     "metas": { "deveFicar": [...], "naoDeveFicar": [...] } }
 * O que está em "metas" é o que uma fase futura vai resolver: aparece no relatório (pendente / alcançada) sem
 * derrubar a suíte; alcançada, sobe para as expectativas de verdade.
 *
 * O CAMINHO é o mesmo da revisão da colagem com as escolhas padrão: o arquivo → texto (o leitor de .htm do app) →
 * leiPreprocessar → as sugestões marcadas por padrão → leiAplicarPreprocesso → leiLerLei.
 *
 * Sozinho: node tests/acervo.js (o relatório de cada lei).
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const { rodar } = require("./fumaca.js");

function pastaAcervo() {
  return process.env.EAC_ACERVO || path.join(__dirname, "..", "..", "acervo-leis");
}

function rodarCaso(ctx, dir) {
  const { api, janela } = ctx;
  const caso = JSON.parse(fs.readFileSync(path.join(dir, "caso.json"), "utf8"));
  const arq = path.join(dir, caso.fonte || "fonte.html");
  let texto;
  if (/\.html?$/i.test(arq)) texto = (janela.leiTextoDeArquivoHtml || api.leiTextoDeArquivoHtml)(new Uint8Array(fs.readFileSync(arq))).texto;
  else texto = fs.readFileSync(arq, "utf8").replace(/\r\n?/g, "\n");
  const t0 = Date.now();
  const pre = api.leiPreprocessar(texto);
  const dec = {};
  pre.mudancas.forEach((m) => { dec[m.id] = m.grupo === "anexo" ? "separar" : !m.mantido; });
  const res = api.leiAplicarPreprocesso(texto, pre.mudancas, dec);
  const lido = (janela.leiLerLei || api.leiLerLei)(res.texto, { recusados: {} });
  const arts = lido.artigos;
  const ms = Date.now() - t0;
  const anexosTxt = (res.anexos || []).map((a) => (a.titulo || "") + "\n" + (a.texto || "")).join("\n");
  const tudo = res.texto + "\n" + anexosTxt;
  const conta = (onde, x) => { let k = 0, i = -1; while ((i = onde.indexOf(x, i + 1)) >= 0) k++; return k; };
  const itens = [];   /* { ok, txt, meta } */
  const confere = (ok, txt, meta) => itens.push({ ok: !!ok, txt, meta: meta || "" });
  const esperaN = (rot, v, real) => {
    if (v == null) return;
    const ok = typeof v === "number" ? real === v : (real >= (v.min || 0) && real <= (v.max == null ? Infinity : v.max));
    confere(ok, rot + ": " + real + (ok ? "" : " (esperado " + JSON.stringify(v) + ")"));
  };
  const avaliar = (lista, deve, meta) => (lista || []).forEach((e) => {
    const base = e.onde === "texto" ? res.texto : tudo;
    const k = conta(base, e.texto);
    const ok = deve ? (e.vezes != null ? k === e.vezes : k > 0) : k === 0;
    confere(ok, (deve ? "fica" : "sai") + " «" + e.texto.slice(0, 70) + "»" + (e.onde === "texto" ? " (no texto, fora dos anexos)" : "")
      + ": " + k + " vez(es)" + (deve && e.vezes != null ? " de " + e.vezes : ""), meta ? (e.fase || "meta") : "");
  });
  esperaN("artigos", caso.artigos, arts.length);
  if (caso.primeiro != null) confere(arts.length && String(arts[0].num) === String(caso.primeiro), "primeiro artigo: " + (arts[0] && arts[0].num));
  if (caso.ultimo != null) confere(arts.length && String(arts[arts.length - 1].num) === String(caso.ultimo), "último artigo: " + (arts.length && arts[arts.length - 1].num));
  esperaN("anexos", caso.anexos, (res.anexos || []).length);
  /* (19.235.0) as conferências da árvore: "tipo" ou "tipo:sub" → quantos */
  if (caso.arvore) {
    const conta2 = {};
    ((janela.leiConferirArvore || api.leiConferirArvore)(res.texto, arts) || []).forEach((p) => {
      conta2[p.tipo] = (conta2[p.tipo] || 0) + p.n;
      if (p.sub) conta2[p.tipo + ":" + p.sub] = (conta2[p.tipo + ":" + p.sub] || 0) + p.n;
    });
    Object.keys(caso.arvore).forEach((k) => esperaN("árvore " + k, caso.arvore[k], conta2[k] || 0));
  }
  /* (19.245.0) "nomesDivisao": [{ texto }] — um nome de divisão que tem de sair inteiro; "foraMax": quantos trechos fora
   * da leitura no máximo (o preâmbulo, a assinatura) */
  (caso.nomesDivisao || []).forEach((e) => {
    const achou = (lido.divisoes || []).some((d) => String(d.rotulo || "").indexOf(e.texto) >= 0);
    confere(achou, "nome de divisão inteiro «" + e.texto.slice(0, 80) + "»" + (achou ? "" : " (não achado)"));
  });
  if (caso.foraMax != null) esperaN("trechos fora da leitura", { max: caso.foraMax }, (lido.ajustes || []).filter((a) => a.tipo === "fora").length);
  avaliar(caso.deveFicar, true, false);
  avaliar(caso.naoDeveFicar, false, false);
  const metas = caso.metas || {};
  avaliar(metas.deveFicar, true, true);
  avaliar(metas.naoDeveFicar, false, true);
  return { nome: caso.nome || path.basename(dir), dir: path.basename(dir), ms, itens,
    grupos: pre.mudancas.reduce((o, m) => { o[m.grupo] = (o[m.grupo] || 0) + 1; return o; }, {}) };
}

function rodarAcervo() {
  const pasta = pastaAcervo();
  if (!fs.existsSync(pasta)) return { pulado: true, pasta, casos: [] };
  const dirs = fs.readdirSync(pasta).map((d) => path.join(pasta, d))
    .filter((d) => fs.statSync(d).isDirectory() && fs.existsSync(path.join(d, "caso.json"))).sort();
  const ctx = rodar();
  const casos = dirs.map((d) => {
    try { return rodarCaso(ctx, d); } catch (e) { return { nome: path.basename(d), dir: path.basename(d), erro: String(e && e.message || e), itens: [] }; }
  });
  return { pulado: false, pasta, casos };
}

async function testes() {
  const falhas = [];
  let n = 0;
  const r = rodarAcervo();
  if (r.pulado) return Object.assign(falhas, { quantas: 0, pulado: true });
  r.casos.forEach((c) => {
    if (c.erro) { n++; falhas.push(c.dir + ": não rodou — " + c.erro); return; }
    c.itens.filter((x) => !x.meta).forEach((x) => { n++; if (!x.ok) falhas.push(c.dir + ": " + x.txt); });
  });
  return Object.assign(falhas, { quantas: n, casos: r.casos.length });
}

module.exports = { testes, rodarAcervo, pastaAcervo };

if (require.main === module) {
  const r = rodarAcervo();
  if (r.pulado) { console.log("Sem acervo em " + r.pasta + " (defina EAC_ACERVO ou crie a pasta)."); process.exit(0); }
  let falhou = 0, pend = 0, alc = 0;
  r.casos.forEach((c) => {
    console.log("\n■ " + c.nome + "  [" + c.dir + "]" + (c.ms != null ? "  · " + c.ms + " ms" : ""));
    if (c.erro) { console.log("  ✖ não rodou: " + c.erro); falhou++; return; }
    console.log("  sugestões: " + JSON.stringify(c.grupos));
    c.itens.forEach((x) => {
      if (x.meta) { if (x.ok) alc++; else pend++; console.log("  " + (x.ok ? "★ meta alcançada" : "○ meta pendente") + " — " + x.txt + "  [fase " + x.meta + "]"); }
      else { if (!x.ok) falhou++; console.log("  " + (x.ok ? "✓" : "✖") + " " + x.txt); }
    });
  });
  console.log("\n" + r.casos.length + " lei(s) · " + (falhou ? falhou + " falha(s)" : "nenhuma falha") + " · metas: " + pend + " pendente(s), " + alc + " alcançada(s)");
  process.exit(falhou ? 1 : 0);
}
