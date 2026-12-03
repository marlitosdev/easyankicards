/* =====================================================================
 * (19.240.0) A SUA AVALIAÇÃO DO CARTÃO — além da regra automática
 *
 * O QUE PRECISA SER VERDADE:
 *  A1. no estudo, ANTES de virar, nada; DEPOIS de virar, "👎 cartão com problema" à vista;
 *  A2. um toque marca (sem motivo); o estado aparece em destaque, com "↶ desfazer"; o selo aparece na frente;
 *  A3. os motivos ligam e desligam; o desfazer volta EXATAMENTE ao estado antes do último toque;
 *  A4. sem nada para desfazer, "tirar a marca"; a tecla M marca; digitar na observação não dá nota;
 *  A5. a Biblioteca: o filtro "marcados por você" e o selo;
 *  A6. o "Melhorar cartões": o cartão marcado entra (mesmo "bom" pela regra), vem primeiro, e o motivo vai no pedido;
 *      melhorado, a marca sai;
 *  A7. a marca vai no backup.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const { api: a } = rodar();
  a.matIniciar(); a.edIniciar();
  const D = "Direito Tributário", T = "Base de cálculo";
  const ch = a.matChave(D, T);
  a.matGravar(ch, "resumo", { disciplina: D, topico: T, concurso: "SEFAZ" });
  const RICO = "A base de cálculo é o valor da operação, conforme o art. 12 da LC 214/2025, incluídos juros, multas e encargos cobrados do adquirente.";
  a.matGravarCartoes(ch, ["Qual é a base de cálculo do IBS? :: " + RICO + " :: tag_a", "+ Saiba mais — o valor integral cobrado.", "",
    "O que integra a base? :: " + RICO + " :: tag_b", "+ Saiba mais — inclusive juros."].join("\n"), { disciplina: D, topico: T });
  a.estcModoForcar("sequencia");
  a.estcEstudarTopico(D, T);
  const cav = () => a.$("estCav");
  const txt = (id) => (a.$(id) ? a.$(id).textContent : "");
  const achar = (el, pred, acc) => { acc = acc || []; Array.from((el && el.children) || []).forEach((c) => { if (pred(c)) acc.push(c); achar(c, pred, acc); }); return acc; };
  /* o botão DENTRO da faixa (o $ do simulador ainda acha os que já saíram da tela) */
  const bt = (id) => achar(a.$("estCav"), (x) => x.id === id)[0] || null;
  const nota = () => { const e = a.estcAtual(); return e.un[e.i].nota; };

  /* A1 */
  ok(cav() && cav().hidden === true, "A1 antes de virar, a avaliação do cartão não aparece");
  a.estcVirar();
  ok(cav().hidden === false && bt("btnEstCav") && /cartão com problema/.test(txt("btnEstCav")), "A1a depois de virar, '👎 cartão com problema' à vista");

  /* A2 */
  bt("btnEstCav").onclick();
  ok(a.cavDe(nota()) && /marcado para melhorar: sem motivo/.test(txt("estCav")) && /est-cav-on/.test(cav().className) && bt("btnEstCavDesfazer"),
    "A2 um toque marca; o estado em destaque e o desfazer: " + txt("estCav").slice(0, 120));
  ok(/você marcou este cartão/.test(txt("estCartao")), "A2a o selo aparece no cartão");

  /* A3 */
  bt("btnEstCavM_confuso").onclick();
  ok(JSON.stringify(a.cavDe(nota()).m) === '["confuso"]' && /marcado para melhorar: confuso/.test(txt("estCav")) && bt("btnEstCavM_confuso").getAttribute("aria-pressed") === "true",
    "A3 o motivo 'confuso' liga e aparece no estado");
  bt("btnEstCavDesfazer").onclick();
  ok(a.cavDe(nota()) && a.cavDe(nota()).m.length === 0, "A3a o desfazer volta ao estado anterior (marcado, sem motivo)");

  /* A4 */
  ok(bt("btnEstCavTirar") && !bt("btnEstCavDesfazer"), "A4 sem nada a desfazer, aparece 'tirar a marca'");
  bt("btnEstCavTirar").onclick();
  ok(!a.cavDe(nota()) && bt("btnEstCav") && bt("btnEstCavDesfazer"), "A4a tirar a marca: volta o botão, com o desfazer");
  bt("btnEstCavDesfazer").onclick();
  ok(a.cavDe(nota()), "A4b desfazer o 'tirar' traz a marca de volta");
  a.cavTirar(nota()); a.estcPintar();
  const dlg = a.$("dlgGerEstudo");
  dlg.onkeydown({ key: "m", target: { tagName: "DIV" }, preventDefault: () => {} });
  ok(a.cavDe(nota()), "A4c a tecla M marca o cartão");
  a.estcModoForcar("agendado");
  const regsAntes = JSON.stringify(a.estcRegsAtual());
  dlg.onkeydown({ key: "1", target: { tagName: "INPUT" }, preventDefault: () => {} });
  ok(JSON.stringify(a.estcRegsAtual()) === regsAntes, "A4d digitar '1' na observação não dá nota ao cartão");
  a.estcModoForcar("sequencia");

  /* A5 */
  const todas = a.cqLerBiblioteca().filter((x) => x.chave === ch);
  const marcadas = a.gerFiltrar(todas, { filtro: "avaliados" });
  ok(todas.length === 2 && marcadas.length === 1, "A5 o filtro 'marcados por você' acha só o cartão marcado: " + marcadas.length + " de " + todas.length);

  /* A6 */
  const bom = todas.find((x) => a.cavDe(x));
  ok(a.ceNivel(bom.card) === "bom", "A6-pre o cartão marcado é 'bom' pela regra automática: " + a.ceNivel(bom.card));
  a.cavMarcar(bom, ["errado"], "o art. 12 foi alterado pela LC 227");
  a.ceAbrir();
  const fila = a.ceNotasAtual();
  ok(fila.length >= 1 && a.cavDe(fila[0]), "A6 o cartão marcado entra no 'Melhorar cartões' e vem primeiro, mesmo bom pela regra: " + fila.length);
  const pr = a.ceMontarPrompt([fila[0]]).texto;
  ok(/O QUE O ESTUDANTE APONTOU/.test(pr) && /errado/.test(pr) && /LC 227/.test(pr), "A6a o motivo e a observação vão no pedido à IA");
  a.ceAplicarLote([{ nota: fila[0], depois: "Qual é a base de cálculo do IBS? :: " + RICO + " (corrigido) :: tag_a\n+ Saiba mais — conferido." }]);
  ok(!a.cavDe(fila[0]) && a.cavTotal() === 0, "A6b melhorado, a marca sai");

  /* A7 */
  a.cavMarcar(todas[1], ["inutil"], "");
  const bk = a.montarBackup();
  ok(bk.dados.cartoes && /inutil/.test(String(bk.dados.cartoes.eac_cartao_avaliacao || "")), "A7 a marca vai no backup");

  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };
