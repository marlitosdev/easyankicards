/* =====================================================================
 * ✦ A LEI ESTÁ ATUALIZADA? (19.226.0)
 *
 * O PEDIDO: "avalie como seria criar um prompt para avaliar a integridade de uma lei e se está atualizada; a solução
 * deve ser robusta e moderna" — e "implemente".
 *
 * O QUE PRECISA SER VERDADE:
 *  V1. a impressão digital: data e cabeçalho da lei, artigos, e a trilha de normas alteradoras (notas do texto e
 *      alterações registradas), ordenada, com a última; a própria lei não entra na trilha;
 *  V2. o pedido leva a impressão digital e NÃO o texto da lei; diz a data de hoje, exige pesquisa (SEM_BUSCA se não
 *      puder) e fixa o formato;
 *  V3. a leitura confere cada norma: número e ano, ano possível, artigos que existem no texto (menos os acrescentados),
 *      fonte oficial; as que já constam no texto são separadas; dúvidas vêm à parte;
 *  V4. contradições e respostas sem valor são ditas: "atualizada" com norma nova, "atualizada" sem fonte, SEM_BUSCA,
 *      formato errado;
 *  V5. guardar grava o selo na lei e NUNCA o texto; o pendente some quando a alteradora entra na lei;
 *  V6. "colar esta alteradora" abre a atualização no modo alteradora com o nome da norma preenchido;
 *  V7. o botão do Gemini manda o mesmo pedido com a busca do Google e a resposta é lida sozinha;
 *  V8. o menu da lei tem o botão, e o selo aparece na faixa de procedência.
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const achar = (raiz, f, acc) => { const out = acc || []; if (!raiz) return out; Array.from(raiz.children || []).forEach((x) => { if (f(x)) out.push(x); achar(x, f, out); }); return out; };
  const porId = (raiz, id) => achar(raiz, (x) => x.id === id)[0] || null;
  const NL = String.fromCharCode(10);
  const TEXTO = ["LEI COMPLEMENTAR Nº 999, DE 10 DE MARÇO DE 2020", "",
    "Dispõe sobre o imposto de teste e dá outras providências.", "",
    "Art. 1º Esta Lei dispõe sobre o imposto de teste.", "",
    "Art. 2º O prazo de recolhimento é de quinze dias.  (Redação dada pela Lei Complementar nº 1.001, de 2022)", "",
    "Art. 2º-A Fica instituído o cadastro de contribuintes.  (Incluído pela Lei Complementar nº 1.002, de 15 de junho de 2023)", "",
    "Parágrafo único. O cadastro é público.  (Incluído pela Lei Complementar nº 1.002, de 15 de junho de 2023)", "",
    "Art. 3º Esta Lei entra em vigor na data de sua publicação."].join(NL);
  const nova = (api) => {
    api.matIniciar(); api.leiIniciar();
    api.leiGuardar({ id: "lei_lc999", nome: "Lei Complementar 999/2020", especie: "Lei Complementar", numero: "999", texto: TEXTO, consultadaEm: "2024-01-05", fonte: "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp999.htm" });
    return api.leiDe("lei_lc999");
  };
  const RESP = ["**SITUAÇÃO:** Desatualizada",
    "CONFERIDO EM: https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp999.htm (compilação de 2025)",
    "[ALTERACAO]", "NORMA: Lei Complementar nº 1.003, de 2 de fevereiro de 2025", "EFEITO: ALTERA", "DISPOSITIVOS: art. 2º; art. 3º", "VIGÊNCIA: 1º de janeiro de 2026", "FONTE: https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp1003.htm", "[/ALTERACAO]",
    "[ALTERACAO]", "NORMA: Lei nº 5, de 2019", "EFEITO: REVOGA", "DISPOSITIVOS: art. 77", "FONTE: https://blog.exemplo.com/lei", "[/ALTERACAO]",
    "[ALTERACAO]", "NORMA: Lei Complementar nº 1.001, de 2022", "EFEITO: ALTERA", "DISPOSITIVOS: art. 2º", "FONTE: https://www.planalto.gov.br/x", "[/ALTERACAO]",
    "[ALTERACAO]", "NORMA: Lei Complementar nº 1.004, de 3 de março de 2025", "EFEITO: ACRESCENTA", "DISPOSITIVOS: art. 2º-B", "FONTE: https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp1004.htm", "[/ALTERACAO]",
    "[DUVIDA]", "- Não achei o diário oficial da regulamentação.", "[/DUVIDA]"].join(NL);

  /* ---- V1 / V2 ---- */
  {
    const { api } = rodar();
    const l = nova(api);
    const d = api.lvgDigital(l);
    ok(d.data === "2020-03-10" && /Dispõe sobre o imposto de teste/.test(d.cab) && d.nArt === 4, "V1 data, cabeçalho e artigos: " + JSON.stringify([d.data, d.nArt]));
    ok(d.normas.length === 2 && d.normas[0].chave === "lc|1001" && d.normas[1].chave === "lc|1002" && d.normas[1].n === 2 && d.normas[1].data === "2023-06-15",
      "V1a a trilha das notas, em ordem, com contagem e data: " + JSON.stringify(d.normas.map((o) => [o.chave, o.n, o.data])));
    ok(d.ultima && d.ultima.chave === "lc|1002" && JSON.stringify(d.normas[1].arts) === JSON.stringify(["2º-A"]), "V1b a última e o artigo de exemplo");
    ok(!d.normas.some((o) => o.chave === d.self), "V1c a própria lei não entra na trilha");
    const p = api.lvgPedido(l, "2026-12-01");
    ok(/hoje, 01\/12\/2026/.test(p) && /LEI: Lei Complementar 999\/2020/.test(p) && /DATA DA LEI: 10\/03\/2020/.test(p) && /4 artigos \(do art\. 1º ao art\. 3º\)/.test(p),
      "V2 o pedido leva a impressão digital");
    ok(/- Lei Complementar nº 1\.001, de 2022 — 1 nota\(s\); ex\.: art\. 2º/.test(p) && /A ÚLTIMA ALTERAÇÃO QUE O TEXTO CONHECE: Lei Complementar nº 1\.002, de 15 de junho de 2023/.test(p),
      "V2a a trilha e a última no pedido");
    ok(!/quinze dias/.test(p) && !/cadastro é público/.test(p), "V2b o texto da lei NÃO vai no pedido");
    ok(/SEM_BUSCA/.test(p) && /Não responda de memória/.test(p) && /\[ALTERACAO\]/.test(p) && /Não reescreva nem transcreva a lei/.test(p), "V2c pesquisa obrigatória, formato fixo, sem reescrever");
  }

  /* ---- V3 / V4 a leitura ---- */
  {
    const { api } = rodar();
    const l = nova(api);
    const r = api.lvgLer(RESP, l);
    ok(r.situacao === "DESATUALIZADA" && /planalto/.test(r.conferido), "V3 situação (com negrito) e onde conferiu");
    ok(r.itens.length === 4 && r.novas.length === 3 && r.itens.filter((x) => x.conhecida).length === 1, "V3a a que já consta no texto é separada: " + r.itens.map((x) => x.norma + (x.conhecida ? "*" : "")).join(" | "));
    const a = r.itens[0], b = r.itens[1], c4 = r.itens[3];
    ok(a.ok === true && a.efeito === "ALTERA" && a.checks.every((k) => k.ok), "V3b norma boa: número, ano, artigos e fonte oficial conferem");
    ok(b.ok === false && b.checks.find((k) => k.k === "data").ok === false && b.checks.find((k) => k.k === "disp").ok === false && JSON.stringify(b.faltam) === "[\"77\"]" && b.checks.find((k) => k.k === "fonte").ok === false,
      "V3c norma ruim: ano antes da lei, artigo que não existe, fonte não oficial: " + JSON.stringify(b.checks));
    ok(c4.ok === true && !c4.checks.some((k) => k.k === "disp"), "V3d ACRESCENTA não exige que o artigo já exista");
    ok(r.duvidas.length === 1 && /diário oficial/.test(r.duvidas[0]), "V3e as dúvidas à parte");
    ok(JSON.stringify(api.lvgArtsDe("arts. 20, 21 e 22; art. 15, § 2º; art. 2º-A, II")) === JSON.stringify(["20", "21", "22", "15", "2-A"]), "V3f os dispositivos: " + JSON.stringify(api.lvgArtsDe("arts. 20, 21 e 22; art. 15, § 2º; art. 2º-A, II")));
    const r2 = api.lvgLer("SITUAÇÃO: ATUALIZADA\nCONFERIDO EM: planalto, compilação recente\n[ALTERACAO]\nNORMA: Lei Complementar nº 1.003, de 2025\nEFEITO: ALTERA\nDISPOSITIVOS: art. 2º\nFONTE: https://www.planalto.gov.br/a\n[/ALTERACAO]", l);
    ok(r2.avisos.indexOf("contradiz") >= 0 && r2.avisos.indexOf("sem_fonte") >= 0, "V4 'atualizada' com norma nova e sem URL oficial: as duas coisas ditas");
    ok(api.lvgLer("SITUAÇÃO: ATUALIZADA\nCONFERIDO EM: https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp999.htm", l).avisos.length === 0, "V4a 'atualizada' com fonte oficial e nada novo: sem aviso");
    ok(api.lvgLer("SITUAÇÃO: SEM_BUSCA", l).situacao === "SEM_BUSCA" && api.lvgLer("SITUAÇÃO: sem busca", l).situacao === "SEM_BUSCA", "V4b SEM_BUSCA reconhecido");
    ok(api.lvgLer("A lei está ok.", l).erro === "formato", "V4c sem a linha SITUAÇÃO: formato");
    /* da biblioteca real: ano com dois dígitos ("LC 032/12", "de 15/08/95") e artigo guardado como "8O-A" */
    const r3 = api.lvgLer(["SITUAÇÃO: DESATUALIZADA", "[ALTERACAO]", "NORMA: Lei Complementar 032/12", "EFEITO: ALTERA", "DISPOSITIVOS: art. 2º-A",
      "FONTE: https://www.planalto.gov.br/a", "[/ALTERACAO]", "[ALTERACAO]", "NORMA: Emenda nº 8, de 15/08/95", "EFEITO: ALTERA", "DISPOSITIVOS: art. 1º", "[/ALTERACAO]"].join(NL), l);
    ok(r3.itens[0].ano === "2012" && r3.itens[1].ano === "1995" && r3.itens[0].faltam.length === 0, "V4d ano com dois dígitos e o 2º-A achado: " + JSON.stringify(r3.itens.map((x) => [x.ano, x.faltam])));
    const l8 = Object.assign({}, l, { id: "lei_lc999b", texto: l.texto.replace("Art. 2º-A Fica", "Art. 2O-A Fica") });
    ok(api.lvgLer(["SITUAÇÃO: DESATUALIZADA", "[ALTERACAO]", "NORMA: Lei Complementar nº 1.005, de 2025", "EFEITO: ALTERA", "DISPOSITIVOS: art. 2º-A", "[/ALTERACAO]"].join(NL), l8).itens[0].faltam.length === 0,
      "V4e o artigo guardado como 2O-A também é achado");
  }

  /* ---- V5 / V6 / V8 a tela, o selo e os caminhos ---- */
  {
    const { api } = rodar();
    const l = nova(api);
    api.leiAbrirAvulsa("lei_lc999");
    const proc = api.$("leiProc");
    ok(!!porId(proc, "btnLeiVigencia"), "V8 o menu 'fonte e versão' tem o ✦ está atualizada?");
    ok(!porId(proc, "btnLeiVgSelo"), "V8a sem conferência, sem selo");
    porId(proc, "btnLeiVigencia").onclick();
    ok(api.$("dlgLeiVig").open === true && /2 norma\(s\) alteradora\(s\)/.test(api.$("lvgDigital").textContent) && api.$("btnLvgGuardar").disabled === true,
      "V5 a janela abre com o que o app sabe, e guardar só depois de ler");
    api.$("lvgResp").value = RESP;
    api.$("btnLvgLer").onclick();
    const res = api.$("lvgRes");
    ok(/A IA apontou 3 norma\(s\)/.test(res.textContent) && /já consta no texto/.test(res.textContent) && /artigo\(s\) que não existem no texto guardado: 77/.test(res.textContent) && /Nada foi aplicado ao texto/.test(res.textContent),
      "V5a o resultado: novas, a que já consta, o que não confere, e nada aplicado");
    ok(porId(res, "btnLvgAlt_0") && porId(res, "btnLvgCompilada") && api.$("btnLvgGuardar").disabled === false, "V5b os caminhos e o guardar");
    const antes = api.leiDe("lei_lc999").texto;
    api.$("btnLvgGuardar").onclick();
    const l2 = api.leiDe("lei_lc999");
    ok(l2.texto === antes && l2.vigenciaIA && l2.vigenciaIA.situacao === "DESATUALIZADA" && l2.vigenciaIA.novas.length === 3 && l2.vigenciaIA.em, "V5c guardar grava o selo e não toca no texto");
    const s1 = api.lvgSelo(l2);
    ok(s1 && s1.k === "pend" && /3 alteração\(ões\) a aplicar/.test(s1.txt), "V5d o selo: pendentes");
    ok(!!porId(api.$("leiProc"), "btnLeiVgSelo"), "V8b o selo aparece na faixa de procedência");
    /* a alteradora aplicada (o histórico da lei passa a citá-la): o pendente some */
    api.leiGuardar({ id: "lei_lc999", alteracoes: { "2": { texto: "Art. 2º O prazo é de vinte dias.", fonteAlteracao: "Lei Complementar nº 1.003, de 2025", data: "2026-12-01", historico: [] } } });
    ok(api.lvgPendentes(api.leiDe("lei_lc999")).length === 2, "V5e aplicada a LC 1.003, sobram 2 pendentes");
    /* colar esta alteradora */
    api.lvgAbrir("lei_lc999");
    api.$("lvgResp").value = RESP;
    api.$("btnLvgLer").onclick();
    ok(/já consta no texto/.test(achar(api.$("lvgRes"), (x) => /lvg-item conhecida/.test(String(x.className || ""))).map((x) => x.textContent).join(" ")) && achar(api.$("lvgRes"), (x) => /lvg-item conhecida/.test(String(x.className || ""))).length === 2, "V5f a LC 1.003 aplicada passa a constar como já no texto");
    porId(api.$("lvgRes"), "btnLvgAlt_0").onclick();
    ok(api.$("dlgLeiVig").open === false && api.$("dlgLeiAtualizar").open === true && api.$("leiUpdModoAlt").checked === true && api.$("leiUpdFonte").value === "Lei nº 5, de 2019",
      "V6 colar a alteradora: a atualização abre no modo alteradora, com o nome da norma preenchido (a LC 1.003, já aplicada, saiu das novas)");
  }

  /* ---- V7 o Gemini direto ---- */
  {
    const { api, janela: J } = rodar();
    const chamadas = [];
    J.fetch = async (url, op) => {
      chamadas.push({ url, op, corpo: JSON.parse(op.body) });
      return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: "SITUAÇÃO: ATUALIZADA\nCONFERIDO EM: https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp999.htm" }] }, finishReason: "STOP",
        groundingMetadata: { groundingChunks: [{ web: { title: "planalto.gov.br", uri: "https://vertexaisearch.cloud.google.com/redir/x" } }] } }], usageMetadata: {}, modelVersion: "gemini-teste" }) };
    };
    api.vzGuardarChave("AIzaTESTE123456");
    api.jurIaLigar(true);
    nova(api);
    api.lvgAbrir("lei_lc999");
    const bt = porId(api.$("lvgGemini"), "lvgGm_bt");
    ok(!!bt, "V7 com o Gemini ligado, o botão aparece");
    if (bt) {
      await bt.onclick();
      const ped = chamadas[0] && chamadas[0].corpo.contents[0].parts[0].text;
      ok(chamadas.length === 1 && /impressão digital/.test(ped) && !/quinze dias/.test(ped) && JSON.stringify(chamadas[0].corpo.tools || []).indexOf("google_search") >= 0,
        "V7a o mesmo pedido, sem o texto, com a busca do Google");
      const c = api.lvgCtxAtual();
      ok(c.res && c.res.situacao === "ATUALIZADA" && c.busca === true && c.res.avisos.length === 0 && /busca do Google/.test(api.$("lvgRes").textContent), "V7b lida sozinha, com a busca registrada");
      api.lvgGuardar();
      const s = api.lvgSelo(api.leiDe("lei_lc999"));
      ok(s && s.k === "ok" && s.cls === "ok", "V7c o selo: atualizada");
    }
  }

  /* ---- textos e estilo ---- */
  {
    const { api } = rodar();
    ["lvg_menu", "lvg_titulo", "lvg_ajuda", "lvg_pedido", "lvg_r_desatualizada", "lvg_r_sem_busca", "lvg_ck_disp_nao", "lvg_selo_pend", "lvg_colar_alt", "lvg_ef_vigencia"].forEach((k) =>
      ["pt", "en"].forEach((lg) => { api.setLanguage(lg); ok(api.t(k) && api.t(k) !== k, "V9 falta " + k + " em " + lg); }));
    api.setLanguage("pt");
    const html = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
    const sw = fs.readFileSync(path.join(__dirname, "..", "docs", "sw.js"), "utf8");
    ok(/id="dlgLeiVig"/.test(html) && /<script src="lei-vigencia\.js"><\/script>/.test(html) && /"lei-vigencia\.js"/.test(sw) && /\.lvg-item\{/.test(html) && /\.lvg-selo\.ok\{/.test(html),
      "V9a a janela, o script (também no cache offline) e o estilo");
  }
  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };
