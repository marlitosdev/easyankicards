/* =====================================================================
 * A ÁRVORE DA LEI, CONFERIDA ANTES DE GRAVAR (19.235.0)
 *
 * As conferências olhavam a numeração dos artigos, os anexos e o tamanho. Faltava olhar DENTRO da árvore: na Lei
 * 5.900/1996 do LegisWeb, o § 1º do Art. 18 aparece duas vezes (a redação antiga ficou, sem risco); na LC 123 do
 * Planalto, o inciso II do Art. 41 também.
 *
 * O QUE PRECISA SER VERDADE:
 *  A1. artigo só com o número (sem texto, sem estar revogado/vetado) é apontado;
 *  A2. dentro do artigo: §, inciso e alínea que repetem (aviso) ou pulam (leve); a lista que recomeça (novo inciso, novo
 *      §) não é erro; número com letra (§ 1º-A, IV-A) e nota de redação não contam;
 *  A3. divisões fora de ordem no mesmo nível (CAPÍTULO III depois do I), contando de novo em cada divisão de cima;
 *  A4. linha com cara de site que escapou (0800, login, cookies) é apontada;
 *  A5. lei limpa: nenhum ponto;
 *  A6. na revisão: os pontos aparecem com "ver no texto", e o pedido à IA leva o trecho de cada um.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const NL = String.fromCharCode(10);
  const { api } = rodar();
  api.matIniciar && api.matIniciar(); api.leiIniciar && api.leiIniciar();
  const conf = (L) => { const tx = L.join(NL); return api.leiConferirArvore(tx, api.leiLerLei(tx, { recusados: {} }).artigos); };
  const de = (lst, tipo, sub) => lst.filter((p) => p.tipo === tipo && (!sub || p.sub === sub))[0];

  /* A5: lei limpa */
  const LIMPA = ["TÍTULO I", "CAPÍTULO I - DAS DISPOSIÇÕES GERAIS", "Art. 1º Esta Lei trata do teste.",
    "§ 1º Primeiro parágrafo:", "I - inciso um;", "a) alínea a;", "b) alínea b;", "II - inciso dois;", "a) outra alínea a;", "§ 1º-A Parágrafo com letra.", "§ 2º Segundo parágrafo.",
    "(Redação dada pela Lei nº 2, de 2021)", "Art. 2º Outro artigo.", "Parágrafo único. Único.", "CAPÍTULO II - DOS PRAZOS", "Art. 3º Prazo de 30 dias.", "I - um;", "IV-A - inciso com letra;",
    "TÍTULO II", "CAPÍTULO I - DE NOVO O PRIMEIRO", "Art. 4º Texto.", "Art. 5º (Revogado pela Lei nº 9, de 2020)",
    /* o texto que começa com maiúscula curta ("Um.") não é artigo vazio */
    "Art. 6º Um.", "Art. 6º-A. Os demais."];
  ok(conf(LIMPA).length === 0, "A5 lei limpa: nenhum ponto (lista que recomeça, número com letra, nota, capítulo que recomeça no outro título, revogado): " + JSON.stringify(conf(LIMPA)));

  /* A1 a A4: cada problema plantado */
  const RUIM = ["TÍTULO I", "CAPÍTULO I - UM", "Art. 1º Texto do artigo:", "§ 1º Redação antiga do parágrafo.", "I - um;", "§ 1º Redação nova do parágrafo.",
    "Art. 2º Texto:", "I - um;", "II - dois;", "IV - quatro;", "a) a;", "c) c;",
    "Art. 3º", "Art. 4º Texto.", "CAPÍTULO III - TRÊS", "Art. 5º Texto.",
    "Ligue grátis 0800 202 5544", "Utilizamos cookies para melhorar sua experiência."];
  const r = conf(RUIM);
  const vz = de(r, "artigo_vazio");
  ok(vz && vz.n === 1 && vz.lista[0] === "3º", "A1 o artigo só com o número é apontado: " + JSON.stringify(vz));
  const rp = de(r, "dispositivos", "repetido");
  ok(rp && rp.gravidade === "aviso" && rp.exemplos[0].art === "1º" && rp.exemplos[0].rot === "§", "A2 o § 1º duas vezes no mesmo artigo é aviso: " + JSON.stringify(rp));
  const sl = de(r, "dispositivos", "salto");
  ok(sl && sl.gravidade === "leve" && sl.exemplos.some((e) => e.rot === "inciso" && e.de === "II" && e.para === "IV") && sl.exemplos.some((e) => e.rot === "alínea" && e.de === "a" && e.para === "c"),
    "A2a o inciso II → IV e a alínea a → c são saltos (leves): " + JSON.stringify(sl && sl.exemplos));
  const dv = de(r, "divisao_ordem");
  ok(dv && dv.exemplos[0].rot === "CAPÍTULO III" && dv.exemplos[0].de === 1, "A3 o CAPÍTULO III depois do I, no mesmo título: " + JSON.stringify(dv));
  const ms = de(r, "moldura_site");
  ok(ms && ms.n === 2 && ms.gravidade === "aviso", "A4 as linhas com cara de site são apontadas: " + JSON.stringify(ms));
  ok([vz, rp, sl, dv, ms].every((p) => p && p.linha > 0), "A4a cada ponto traz a linha");

  /* A6: na revisão e no pedido à IA */
  const tx = RUIM.join(NL);
  api.leiRevisarColagemAbrir({ modo: "criar", texto: tx, pre: api.leiPreAnalisar(tx).pre, aoConfirmar: () => {}, semNumeracao: false });
  const c = api.leiPreCtxAtual();
  const res = api.leiAplicarPreprocesso(tx, c.pre.mudancas, c.decisoes);
  const como = api.leiComoConferencias(c, res, api.leiLerLei(res.texto, { recusados: {} }).artigos);
  const tipos = como.conferir.map((p) => p.tipo);
  ok(["artigo_vazio", "dispositivos", "divisao_ordem", "moldura_site"].every((x) => tipos.indexOf(x) >= 0), "A6 as conferências da árvore entram nos pontos da revisão: " + tipos.join(","));
  const txt = api.$("leiPreComo").textContent;
  ok(/só com o número/.test(txt) && /Art\. 1º: § 1º duas vezes/.test(txt) && /inciso II → IV/.test(txt) && /cara de site/.test(txt), "A6a o texto de cada ponto: " + txt.slice(0, 400));
  ok(api.$("leiPreComo").querySelectorAll("details").length >= 4, "A6b cada ponto com linha tem o 'ver no texto'");
  const ped = api.lpiPedido(c);
  ok(/só com o número/.test(ped) && /\[limpo\] \d+ ▸ Art\. 3º/.test(ped), "A6c o pedido à IA leva o ponto com o trecho numerado");
  api.leiPreCancelar();

  ["lei_como_art_vazio", "lei_como_disp_repetido", "lei_como_disp_salto", "lei_como_disp_ex_repetido", "lei_como_disp_ex_salto", "lei_como_div_ordem", "lei_como_div_rep2", "lei_como_moldura"].forEach((k) =>
    ["pt", "en"].forEach((l) => { api.setLanguage(l); ok(api.t(k) && api.t(k) !== k, "T falta " + k + " em " + l); }));
  api.setLanguage("pt");
  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };
