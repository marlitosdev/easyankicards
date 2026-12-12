/* =====================================================================
 * (19.273.0) O RAMO NA BIBLIOTECA DE CARTÕES: cobertura, vencidos, retenção e "+N pelo artigo"
 *
 * O QUE PRECISA SER VERDADE (com os ramos do tópico abertos na árvore):
 *  B1 cada ramo mostra a faixa de COBERTURA da tela Cobertura (sem cartão / pouco / ok / excesso);
 *  B2 "🔁 N p/ revisar" conta os cartões vencidos na agenda e abre o estudo só com eles;
 *  B3 "retém X%" vem das últimas notas dos cartões do ramo (com poucas respostas, apagado e a dica avisa);
 *  B4 "+N pelo artigo": cartões SEM ramo que citam artigo da faixa; tocar os liga ao ramo (pede confirmação; desfaz);
 *  B5 o geral do tópico também mostra vencidos e retenção; nada disso aparece com os ramos fechados.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const NL = String.fromCharCode(10);
  const arts = (de, ate) => { const o = []; for (let i = de; i <= ate; i++) o.push("Art. " + i + " Texto do artigo " + i + "."); return o; };
  const LEI = ["LEI COMPLEMENTAR Nº 214, DE 2025", "CAPÍTULO I", "DA INCIDÊNCIA"].concat(arts(1, 7), ["CAPÍTULO II", "DA SUJEIÇÃO PASSIVA"], arts(8, 14), ["CAPÍTULO III", "DOS REGIMES"], arts(15, 30)).join(NL);
  const achar = (el, pred, acc) => { acc = acc || []; Array.from((el && el.children) || []).forEach((c) => { if (pred(c)) acc.push(c); achar(c, pred, acc); }); return acc; };
  const tem = (c, k) => new RegExp("(^|\\s)" + k + "(\\s|$)").test(c.className || "");
  const conduzir = async (api, promessa) => {
    let pronto = false;
    promessa.then(() => { pronto = true; }, () => { pronto = true; });
    for (let i = 0; i < 12 && !pronto; i++) { await Promise.resolve(); try { api._uiFechar(true); } catch (e) {} }
    return promessa;
  };

  const { api: a } = rodar();
  a.matIniciar(); a.edIniciar();
  const ed = a.edCriar("SEFAZ", ["# SEFAZ | prova: 2027-06-01 | horas: 20", "@ Reforma :: 5", "+ Lei Complementar 214 :: 5",
    "++ Da incidência :: 3 :: arts. 1 a 7", "++ Da sujeição passiva :: 4 :: arts. 8 a 14", "++ Dos regimes :: 3 :: arts. 15 a 30"].join(NL));
  const ch = a.matChave("Reforma", "Lei Complementar 214");
  a.leiGuardar({ nome: "Lei Complementar nº 214/2025", apelido: "LC 214", texto: LEI, topicos: [ch] });
  a.matGravarCartoes(ch, [
    "Quem é contribuinte? :: Quem realiza a operação. :: ram_da_incidencia",
    "Fato gerador? :: A operação onerosa. :: ram_da_incidencia",
    "Responsável solidário? :: O adquirente. :: ram_da_sujeicao_passiva",
    "Quem responde na importação (art. 10)? :: O importador.",
    "E o art. 12, o que diz? :: Responsabilidade do plataforma.",
    "Pergunta solta? :: Sem artigo."].join(NL + NL), { disciplina: "Reforma", topico: "Lei Complementar 214", concurso: "SEFAZ" });
  a.$("editor").value = "";
  /* a agenda: os 2 cartões da incidência estudados (um vencido); 12 respostas, 9 "lembrei" */
  const cards = a.parseText(a.matResumosAtual()[ch].cartoes).cards;
  const idDe = (frente) => a.estcIdsDoCard(cards.find((c) => c.front.indexOf(frente) === 0))[0];
  const agora = Date.now(), DIA = 86400000;
  const regs = {};
  regs[idDe("Quem é contribuinte")] = { s: "review", iv: 10, due: agora - DIA, h: [3, 3, 1, 3, 3, 1] };
  regs[idDe("Fato gerador")] = { s: "review", iv: 30, due: agora + 20 * DIA, h: [3, 3, 3, 4, 1, 3] };
  regs[idDe("Responsável solidário")] = { s: "review", iv: 3, due: agora - DIA, h: [1, 3] };
  regs[idDe("Pergunta solta")] = { s: "review", iv: 2, due: agora - 2 * DIA, h: [3] };
  a.lojaGravar("eac_cartao_estudo", JSON.stringify(regs));

  a.gerAbrir();
  const root = a.gerModeloEditais(a.gerNotasAtual(), []).roots.find((x) => x.nome === "SEFAZ");
  a.gerAbertosAtual().add(root.id + "|reforma"); a.gerPintar();
  const top = () => achar(a.$("gerArvore"), (e) => tem(e, "ger-top")).find((e) => /Lei Complementar 214/.test(e.textContent));
  ok(!!top() && achar(a.$("gerArvore"), (e) => tem(e, "ger-ram-dados")).length === 0, "B5 com os ramos fechados, nenhum sinal de ramo aparece");
  top().children[0].onclick({ stopPropagation() {} });
  const ramo = (nome) => achar(a.$("gerArvore"), (e) => tem(e, "ger-ramo")).find((e) => e.textContent.indexOf("↳ " + nome) === 0);
  const sinal = (nome, cls) => achar(ramo(nome), (e) => tem(e, cls))[0];

  /* B1 */
  const covInc = sinal("Da incidência", "ger-ram-cov"), covReg = sinal("Dos regimes", "ger-ram-cov");
  ok(!!covInc && !!covReg && tem(covReg, "ger-ram-cov-vazio") && covReg.textContent === a.t("cov_f_vazio") && /^Cobertura/.test(covInc.title),
    "B1 a faixa de cobertura de cada ramo (o ramo sem cartão diz 'sem cartão'): " + (covInc && covInc.textContent) + " / " + (covReg && covReg.textContent));
  const cov = a.covDoEdital(ed, a.gerNotasAtual()).disciplinas[0].topicos[0].ramos.find((f) => f.ramoId === "da_incidencia");
  ok(cov && tem(covInc, "ger-ram-cov-" + cov.faixa), "B1a a MESMA faixa da tela Cobertura: " + (cov && cov.faixa));

  /* B2 */
  const dev = sinal("Da incidência", "ger-ram-dev");
  ok(!!dev && dev.textContent === a.t("ger_ram_dev", { n: 1 }) && !sinal("Dos regimes", "ger-ram-dev"), "B2 'p/ revisar' conta o vencido do ramo (e some no ramo sem vencido): " + (dev && dev.textContent));
  let parou = false;
  if (dev) dev.onclick({ stopPropagation() { parou = true; }, preventDefault() {} });
  ok(parou && a.$("dlgGerEstudo").open === true && a.estcUnAtual().length === 1, "B2a tocar abre o estudo só com o vencido do ramo (e não seleciona a linha): " + a.estcUnAtual().length);
  a.$("dlgGerEstudo").close();

  /* B3 */
  const ret = sinal("Da incidência", "ger-ram-ret");
  ok(!!ret && ret.textContent === a.t("ger_ram_ret", { p: 75 }) && !tem(ret, "ger-ram-ret-fraca"), "B3 retém 75% (9 de 12 'lembrei'): " + (ret && ret.textContent));
  const retS = sinal("Da sujeição passiva", "ger-ram-ret");
  ok(!!retS && tem(retS, "ger-ram-ret-fraca") && /poucas respostas/.test(retS.title), "B3a com poucas respostas: apagado, e a dica avisa");

  /* B4 */
  const art = sinal("Da sujeição passiva", "ger-ram-art");
  ok(!!art && art.textContent === a.t("ger_ram_art", { n: 2 }) && /arts\. 8 a 14/.test(art.title) && !sinal("Da incidência", "ger-ram-art"), "B4 '+2 pelo artigo': os cartões sem ramo que citam os arts. 10 e 12: " + (art && art.textContent));
  if (art) await conduzir(a, art.onclick({ stopPropagation() {}, preventDefault() {} }));
  const depois = a.parseText(a.matResumosAtual()[ch].cartoes).cards;
  const doRamo = depois.filter((c) => a.ramIdDoCartao(c) === "da_sujeicao_passiva").map((c) => c.front.slice(0, 14));
  ok(doRamo.length === 3 && !a.ramIdDoCartao(depois.find((c) => /^Pergunta solta/.test(c.front))), "B4a tocar e confirmar liga os 2 ao ramo (o sem artigo fica no geral): " + doRamo.join(" | "));
  ok(!sinal("Da sujeição passiva", "ger-ram-art") && /Da sujeição passiva \(3\)/.test(ramo("Da sujeição passiva").textContent), "B4b depois de ligar, a linha conta 3 e o '+N' some");
  a.gerDesfazerUltima();
  ok(a.parseText(a.matResumosAtual()[ch].cartoes).cards.filter((c) => a.ramIdDoCartao(c) === "da_sujeicao_passiva").length === 1, "B4c desfazer devolve os 2 ao geral");

  /* B5 */
  a.gerCalcular(); a.gerPintar();
  const geral = achar(a.$("gerArvore"), (e) => tem(e, "ger-ramo-geral"))[0];
  const devG = geral && achar(geral, (e) => tem(e, "ger-ram-dev"))[0];
  ok(!!devG && devG.textContent === a.t("ger_ram_dev", { n: 1 }) && !achar(geral, (e) => tem(e, "ger-ram-cov")).length, "B5a o geral do tópico mostra o vencido dele (sem faixa de cobertura, que é do ramo)");

  /* textos */
  ["ger_ram_cov_tip", "ger_ram_dev", "ger_ram_dev_tip", "ger_ram_ret", "ger_ram_ret_tip", "ger_ram_ret_tip_pouco", "ger_ram_art", "ger_ram_art_tip"].forEach((k) =>
    ["pt", "en"].forEach((lg) => { a.setLanguage(lg); ok(a.t(k) && a.t(k) !== k, "I1 falta " + k + " em " + lg); }));
  a.setLanguage("pt");
  return falhas;
}
module.exports = { testes };
