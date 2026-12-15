/* =====================================================================
 * (19.272.0) O ASSUNTO DAS PASTAS ABERTO EM RAMOS
 *
 * O QUE PRECISA SER VERDADE:
 *  R1 o assunto (tópico) com ramos no edital oferece "▸ N ramos"; o sem ramos, não; abrir e fechar funcionam;
 *  R2 a questão entra no ramo LIGADO ou pelo ARTIGO citado (da lei do tópico); sem nenhum dos dois, em "Sem ramo"
 *     (sem palpite pelas palavras); a linha diz total, resolvidas, acerto e quantas são DE PROVA;
 *  R3 os cartões contam pela etiqueta do ramo ou pelo artigo citado;
 *  R4 "cai X%": a parte das citações de prova da lei que está na faixa do ramo;
 *  R5 as ações: resolver (só as que faltam), só erradas (se houver), ⚡ preparar (só este ramo), ⚖ ler os artigos.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const NL = String.fromCharCode(10);
  const ano = new Date().getFullYear() + 1;
  const arts = (de, ate) => { const o = []; for (let i = de; i <= ate; i++) o.push("Art. " + i + " Texto do artigo " + i + "."); return o; };
  const LEI = ["LEI COMPLEMENTAR Nº 214, DE 2025", "CAPÍTULO I", "DA INCIDÊNCIA"].concat(arts(1, 7), ["CAPÍTULO II", "DA SUJEIÇÃO PASSIVA"], arts(8, 14), ["CAPÍTULO III", "DOS REGIMES"], arts(15, 30)).join(NL);

  const { api: a } = rodar();
  a.matIniciar(); a.qsUiIniciar(); a.edIniciar();
  const ed = a.edCriar("SEFAZ", ["# SEFAZ | prova: " + ano + "-05-10 | horas: 20",
    "@ Reforma :: 5", "+ Lei Complementar 214 :: 5",
    "++ Da incidência :: 3 :: arts. 1 a 7", "++ Da sujeição passiva :: 4 :: arts. 8 a 14", "++ Dos regimes :: 3 :: arts. 15 a 30",
    "+ Princípios :: 3"].join(NL));
  const ch = a.matChave("Reforma", "Lei Complementar 214"), chP = a.matChave("Reforma", "Princípios");
  a.leiGuardar({ nome: "Lei Complementar nº 214/2025", apelido: "LC 214", texto: LEI, topicos: [ch] });
  const certo = [{ q: "2026-12-01T10:00:00Z", resp: "C", acertou: true }];
  const errado = [{ q: "2026-12-01T10:00:00Z", resp: "E", acertou: false }];
  const Q = (id, en, banca, ts, extra) => Object.assign({ id, tipo: "ce", enunciado: en, gabarito: "C", comentario: "", banca: banca || "",
    disciplina: "Reforma", topico: "Lei Complementar 214", chave: ch, tentativas: ts || [] }, extra || {});
  a.qsBancoPor([
    Q("s1", "Segundo o art. 9, o adquirente responde solidariamente.", "FGV/SEFAZ-AL/2026", errado),
    Q("s2", "Nos termos do art. 10, o responsável é o importador.", "FCC/SEFAZ-SP/2024", certo),
    Q("s3", "Pergunta feita pela IA sobre o art. 11.", "", []),
    Q("l1", "Questão ligada à mão.", "", certo, { ramo: "dos_regimes", ramoNome: "Dos regimes" }),
    Q("x1", "O contribuinte é quem realiza a operação.", "", []),
    Q("c1", "Conforme o art. 9 do CTN, é vedado instituir tributo sem lei.", "FGV/ISS/2019", []),
    { id: "p1", tipo: "ce", enunciado: "Princípio.", gabarito: "C", comentario: "", disciplina: "Reforma", topico: "Princípios", chave: chP, tentativas: [] },
  ]);
  a.matGravarCartoes(ch, ["Quem responde? (art. 12) :: O adquirente.", "Regime? :: Diferenciado. :: ram_dos_regimes", "Pergunta solta :: Resposta."].join(NL + NL));
  a.qsUiRender();

  const pegaCad = () => a.$("qsPastas").querySelectorAll(".qs-pas")[0].querySelectorAll(".qs-pas-cad")[0];
  pegaCad().querySelectorAll(".qs-pas-ass-abrir")[0].onclick();
  const ass = () => pegaCad().querySelectorAll(".qs-pas-ass")[0];
  const item = (nome) => ass().querySelectorAll(".qs-pas-ass-item").filter((l) => l.getAttribute("data-chave") && l.querySelectorAll(".qs-pas-ass-nome")[0].textContent.indexOf(nome) === 0)[0];

  /* R1 */
  const bR = item("Lei Complementar 214").querySelectorAll(".qs-pas-ram-abrir")[0];
  ok(!!bR && bR.textContent === a.t("qs_pas_ram_abrir", { n: 3 }) && bR.getAttribute("aria-expanded") === "false", "R1 o assunto com ramos não oferece '▸ 3 ramos': " + (bR && bR.textContent));
  ok(item("Princípios").querySelectorAll(".qs-pas-ram-abrir").length === 0, "R1a o assunto sem ramos ofereceu ramos");
  ok(ass().querySelectorAll(".qs-pas-ram").length === 0, "R1b os ramos já vieram abertos");
  bR.onclick({ preventDefault() {} });
  const ram = () => ass().querySelectorAll(".qs-pas-ram")[0];
  ok(!!ram() && item("Lei Complementar 214").querySelectorAll(".qs-pas-ram-abrir")[0].textContent === a.t("qs_pas_ram_fechar", { n: 3 }), "R1c tocar não abriu os ramos (ou o botão não oferece fechar)");
  ok(item("Lei Complementar 214").querySelectorAll("input")[0].checked === false, "R1d abrir os ramos marcou a caixa do assunto");

  /* R2 */
  const linha = (id) => ram().querySelectorAll(".qs-pas-ram-item").filter((l) => l.getAttribute("data-ramo") === id)[0];
  const ids = ram().querySelectorAll(".qs-pas-ram-item").map((l) => l.getAttribute("data-ramo")).join(",");
  ok(ids === "da_incidencia,da_sujeicao_passiva,dos_regimes,_sem", "R2 os ramos na ordem do edital, com 'Sem ramo' no fim: " + ids);
  const meta = (id) => linha(id).querySelectorAll(".qs-pas-cad-meta")[0].textContent;
  ok(/^3 questões · 2 resolvidas · 50% de acerto · 2 de prova$/.test(meta("da_sujeicao_passiva")), "R2a a sujeição passiva conta os arts. 9, 10 e 11 (2 de prova; a da IA não é de prova): " + meta("da_sujeicao_passiva"));
  ok(/^1 questões? · 1 resolvidas? · 100% de acerto$/.test(meta("dos_regimes")), "R2b a questão ligada à mão entra no ramo dela (e não é de prova): " + meta("dos_regimes"));
  ok(/^2 questões/.test(meta("_sem")), "R2c a sem artigo e a do CTN (art. 9 de OUTRA lei) ficam em 'Sem ramo': " + meta("_sem"));
  ok(linha("da_sujeicao_passiva").querySelectorAll(".qs-pas-ram-faixa")[0].textContent === "arts. 8 a 14", "R2d a linha do ramo mostra a faixa");
  ok(linha("da_sujeicao_passiva").querySelectorAll(".qs-pas-barra").length === 1, "R2e a linha do ramo tem a barra");

  /* R3 */
  const cart = (id) => linha(id).querySelectorAll(".qs-pas-ram-cartoes")[0].textContent;
  ok(cart("da_sujeicao_passiva") === "🃏 1" && cart("dos_regimes") === "🃏 1" && cart("da_incidencia") === "🃏 0" && cart("_sem") === "🃏 1",
    "R3 cartões: o do art. 12 na sujeição, o etiquetado nos regimes, o solto em 'Sem ramo': " + ["da_incidencia", "da_sujeicao_passiva", "dos_regimes", "_sem"].map(cart).join(" | "));

  /* R4 — 2 questões de prova citam a LC 214 (arts. 9 e 10), ambas na sujeição passiva */
  const inc = (id) => (linha(id).querySelectorAll(".qs-pas-ram-inc")[0] || {}).textContent;
  ok(inc("da_sujeicao_passiva") === a.t("qs_pas_ram_inc", { p: 100 }) && inc("da_incidencia") === a.t("qs_pas_ram_inc", { p: 0 }) && !inc("_sem"),
    "R4 'cai X%': 100% na sujeição, 0% na incidência, nada em 'Sem ramo': " + inc("da_sujeicao_passiva") + " / " + inc("da_incidencia"));
  ok(/2 citação\(ões\)/.test(ram().querySelectorAll(".qs-pas-ram-cab")[0].textContent) && /214\/2025/.test(ram().querySelectorAll(".qs-pas-ram-cab")[0].textContent), "R4a o cabeçalho diz de quantas citações e de que lei vem a conta");

  /* R5 */
  const bt = (id, cls) => linha(id).querySelectorAll("." + cls)[0];
  ok((bt("da_sujeicao_passiva", "qs-pas-ram-resolver") || {}).textContent === a.t("qs_pas_ram_resolver", { n: 1 }), "R5 'resolver' diz quantas faltam: " + (bt("da_sujeicao_passiva", "qs-pas-ram-resolver") || {}).textContent);
  ok(!!bt("da_sujeicao_passiva", "qs-pas-ram-erradas") && !bt("dos_regimes", "qs-pas-ram-erradas") && !bt("da_incidencia", "qs-pas-ram-resolver"), "R5a 'só erradas' só com erro; ramo sem questão não tem 'resolver'");
  ok(!!bt("da_incidencia", "qs-pas-ram-preparar") && !bt("_sem", "qs-pas-ram-preparar") && /arts\. 8 a 14/.test((bt("da_sujeicao_passiva", "qs-pas-ram-ler") || {}).textContent), "R5b todo ramo tem '⚡ preparar' e '⚖ ler arts.'; 'Sem ramo' não");
  (bt("da_sujeicao_passiva", "qs-pas-ram-resolver") || { onclick() {} }).onclick();
  const fila = ((a.qsSessaoAtual() || {}).fila || []).map((q) => q.id).join(",");
  ok(a.$("dlgQsResponder").open === true && fila === "s3", "R5c 'resolver' abriu a rodada só com a que falta do ramo: " + fila);
  a.$("dlgQsResponder").close();
  ram() || pegaCad();
  (bt("da_sujeicao_passiva", "qs-pas-ram-erradas") || { onclick() {} }).onclick();
  ok(((a.qsSessaoAtual() || {}).fila || []).map((q) => q.id).join(",") === "s1", "R5d 'só erradas' abriu só a errada do ramo");
  a.$("dlgQsResponder").close();
  (bt("da_sujeicao_passiva", "qs-pas-ram-preparar") || { onclick() {} }).onclick();
  const pc = a.prepCtxAtual() || {};
  ok(a.$("dlgPreparar").open === true && pc.chave === ch && (pc.ramos || []).length === 1 && pc.ramos[0].id === "da_sujeicao_passiva" && pc.editalId === ed.id, "R5e '⚡ preparar' abre o preparar só deste ramo: " + JSON.stringify(pc.ramos));
  a.$("dlgPreparar").close();
  /* (19.284.0) "LC 214" é o número da própria lei — o app a acha por ele, e não guarda como apelido */
  const lei = a.leisLista().find((l) => /214\/2025/.test(l.nome));
  a.qsPasRamLer({ disciplina: "Reforma", topico: "Lei Complementar 214", chave: ch }, { id: "da_sujeicao_passiva", nome: "Da sujeição passiva", nota: "arts. 8 a 14" });
  ok(a.leiIdAtualValor() === lei.id, "R5f '⚖ ler' abre a lei do tópico");

  /* fechar */
  item("Lei Complementar 214").querySelectorAll(".qs-pas-ram-abrir")[0].onclick({ preventDefault() {} });
  ok(!ram(), "R1e tocar de novo fecha os ramos");

  /* textos */
  ["qs_pas_ram_abrir", "qs_pas_ram_fechar", "qs_pas_ram_abrir_tip", "qs_pas_ram_cab", "qs_pas_ram_cab_inc", "qs_pas_ram_prova", "qs_pas_ram_cartoes", "qs_pas_ram_cartoes_tip",
    "qs_pas_ram_inc", "qs_pas_ram_inc_tip", "qs_pas_ram_resolver", "qs_pas_ram_resolver_tip", "qs_pas_ram_erradas", "qs_pas_ram_preparar", "qs_pas_ram_preparar_tip",
    "qs_pas_ram_ler", "qs_pas_ram_ler_tip", "qs_pas_ram_sem", "qs_pas_ram_sem_tip"].forEach((k) =>
    ["pt", "en"].forEach((lg) => { a.setLanguage(lg); ok(a.t(k) && a.t(k) !== k, "I1 falta " + k + " em " + lg); }));
  a.setLanguage("pt");
  return falhas;
}
module.exports = { testes };
