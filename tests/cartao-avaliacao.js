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
 *  A7. a marca vai no backup;
 *  A9. (19.244.0) marcado como "errado", o cartão sai da agenda e da fuga até ser corrigido (na sequência continua),
 *      com o "⏸" à vista; desligar o motivo, desfazer ou melhorar o devolve.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const { api: a, janela: jan } = rodar();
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

  /* A8 (19.242.0): O CARTÃO DE LEI LONGO e o "Dividir" próprio para letra de lei */
  {
    const TL = "Lei Complementar nº 214/2025";
    const chL = a.matChave(D, TL);
    a.matGravar(chL, "resumo", { disciplina: D, topico: TL, concurso: "SEFAZ" });
    const longo = "Art. 12, § 1º O valor da operação compreende o valor integral cobrado pelo fornecedor a qualquer título, inclusive os valores correspondentes a: I - acréscimos decorrentes de ajuste do valor da operação; II - juros, multas, acréscimos e encargos; III - descontos concedidos {{c1::sob condição::sob condição ou sem condição?}}; IV - valor do transporte cobrado como parte do valor da operação, no transporte efetuado pelo próprio fornecedor ou no transporte por sua conta e ordem; V - tributos e preços públicos.";
    const curto = "Art. 13. O valor da operação {{c1::será arbitrado::será ou poderá ser?}} pela administração tributária.";
    a.matGravarCartoes(chL, [longo + " :: O que integra o valor da operação :: 214-art12", "+ Saiba mais — a regra geral.", "", curto + " :: Arbitramento :: 214-art13", "+ Saiba mais — quando não há documentos."].join("\n"), { disciplina: D, topico: TL });
    const doL = a.cqLerBiblioteca().filter((x) => x.chave === chL);
    const nL = doL.find((x) => /Art\. 12/.test(x.card.front)), nC = doL.find((x) => /Art\. 13/.test(x.card.front));
    const avL = a.ceAvaliar(nL.card);
    ok(avL.falhas.indexOf("frente_longa") >= 0 && avL.nivel === "medio" && a.ceAvaliar(nC.card).falhas.indexOf("frente_longa") < 0,
      "A8 o cartão de lei com a frente longa aponta 'frente longa' (desejável: fica Quase lá); o curto não: " + JSON.stringify({ f: avL.falhas, n: avL.nivel }));
    ok(a.ceServeAoObjetivo("dividir", nL.card) && !a.ceServeAoObjetivo("dividir", nC.card), "A8a o longo entra no 'Dividir cartões longos'; o curto não");
    a.ceAbrir({ objetivo: "dividir" });
    const filaD = a.ceNotasAtual();
    ok(filaD.some((x) => x.chave === chL && /Art\. 12/.test(x.card.front)) && !filaD.some((x) => /Art\. 13/.test(x.card.front)), "A8b o 'Dividir' acha o cartão de lei longo sozinho: " + filaD.length);
    const pr = a.ceMontarPrompt([filaD.find((x) => /Art\. 12/.test(x.card.front))]).texto;
    ok(/LETRA DE LEI/.test(pr) && /LITERAL/.test(pr) && /Não transforme em pergunta e resposta/.test(pr) && !/pergunta clara \(até 200 caracteres\)/.test(pr),
      "A8c o pedido para dividir letra de lei mantém o texto literal e a lacuna (não vira pergunta e resposta)");
    const misto = a.ceMontarPrompt([filaD.find((x) => /Art\. 12/.test(x.card.front)), { card: a.parseText("Pergunta longa de resumo? :: " + "x".repeat(900) + " :: tag_a").cards[0], chave: ch, disciplina: D, topico: T }]).texto;
    ok(/CARTÕES DE LETRA DE LEI \(@@ 1\)/.test(misto) && /pergunta clara/.test(misto), "A8d lote misturado: o pedido geral, com as regras de lei para a âncora que é de lei");
    /* o motivo "longo demais" leva o cartão curto ao Dividir */
    a.cavMarcar(nC, ["longo"], "");
    a.ceAbrir({ objetivo: "dividir" });
    ok(a.ceNotasAtual().some((x) => /Art\. 13/.test(x.card.front)) && /Art\. 13/.test(a.ceNotasAtual()[0].card.front), "A8e marcado 'longo demais' no estudo, o cartão entra no Dividir e vem primeiro");
    a.cavTirar(nC);
  }

  /* A9 (19.244.0): O CARTÃO MARCADO COMO ERRADO SAI DA AGENDA (e da fuga) até ser corrigido; na sequência continua */
  {
    const J = jan;
    const lista = () => a.cqLerBiblioteca().filter((x) => x.chave === ch);
    const errado = lista()[0], outro = lista()[1];
    const frenteDe = (n) => String(n.card.front);
    a.estcModoForcar("agendado");
    a.estcEstudarTopico(D, T);
    ok(a.estcAtual().fila.conta.novos === 2 && !a.estcAtual().fila.fora && !a.$("estCnFora"), "A9-pre sem marca, os 2 cartões estão na agenda");
    a.cavMarcar(errado, ["errado"], "");
    ok(a.cavForaDaAgenda(errado) && !a.cavForaDaAgenda(outro) && a.cavFiltroFora()(errado) && !a.cavFiltroFora()(outro), "A9 'errado' põe o cartão fora da agenda; o outro não");
    a.estcEstudarTopico(D, T);
    let e = a.estcAtual();
    ok(e.fila.fora === 1 && e.fila.conta.novos === 1 && frenteDe(e.un[e.i].nota) === frenteDe(outro), "A9a a agenda deixa o errado de fora e conta 1: " + JSON.stringify({ fora: e.fila.fora, c: e.fila.conta }));
    ok(/⏸ 1/.test(txt("estContagem")), "A9b o '⏸ 1' fica à vista nos contadores: " + txt("estContagem"));
    a.estcVirar(); a.estcNota(4);
    e = a.estcAtual();
    ok(e.i < 0 && /1 cartão marcado como errado/.test(txt("estCartao")) && /marcados por você/.test(txt("estCartao")), "A9c acabada a agenda, o fim diz que há 1 fora dela e como corrigir: " + txt("estCartao").slice(0, 160));
    /* na sequência continua, com o selo dizendo que está fora */
    a.estcModoForcar("sequencia");
    a.estcEstudarTopico(D, T);
    e = a.estcAtual();
    ok(e.un.length === 2, "A9d na sequência o errado continua na lista");
    const iE = e.un.findIndex((u) => frenteDe(u.nota) === frenteDe(errado));
    a.estcIr(iE - e.i); a.estcVirar();
    ok(/fora da agenda/.test(txt("estCartao")) && achar(a.$("estCav"), (x) => x.id === "estCavFora").length === 1, "A9e o selo e a faixa dizem 'fora da agenda até ser corrigido'");
    /* desligar o 'errado' devolve à agenda (e o desfazer volta a tirar) */
    bt("btnEstCavM_errado").onclick();
    ok(!a.cavForaDaAgenda(errado) && achar(a.$("estCav"), (x) => x.id === "estCavFora").length === 0, "A9f desligado o 'errado', o cartão volta à agenda");
    bt("btnEstCavDesfazer").onclick();
    ok(a.cavForaDaAgenda(errado), "A9g o desfazer volta a tirá-lo da agenda");
    /* a fuga rápida também deixa o errado de fora */
    const regs = {};
    [errado, outro].forEach((n) => a.estcIdsDoCard(n.card).forEach((id) => { regs[id] = { s: "review", l: 2, h: [1, 1], due: Date.now() + 864e5, ivl: 1 }; }));
    J.localStorage.setItem("eac_cartao_estudo", JSON.stringify(regs));
    const fg = a.fugaCartoes().filter((x) => x.nota && x.nota.chave === ch);
    ok(fg.length === 1 && frenteDe(fg[0].nota) === frenteDe(outro), "A9h a fuga rápida deixa o errado de fora: " + fg.length);
    /* melhorado, a marca sai e ele volta */
    a.cavTirar(errado);
    ok(a.fugaCartoes().filter((x) => x.nota && x.nota.chave === ch).length === 2, "A9i sem a marca, ele volta à fuga");
    J.localStorage.removeItem("eac_cartao_estudo");
  }

  /* A7 */
  a.cavMarcar(todas[1], ["inutil"], "");
  const bk = a.montarBackup();
  ok(bk.dados.cartoes && /inutil/.test(String(bk.dados.cartoes.eac_cartao_avaliacao || "")), "A7 a marca vai no backup");

  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };
