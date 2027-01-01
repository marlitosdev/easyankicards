/* =====================================================================
 * (19.357.0) OS NÚMEROS DO ANKI EM CADA PASTA DA BIBLIOTECA
 *
 * Para escolher o que estudar ANTES de abrir a lista, cada pasta mostra, como a tela de baralhos do Anki:
 * novos que entram hoje (azul) · em aprendizado que vencem hoje (vermelho) · revisões de hoje (verde).
 *
 * O QUE PRECISA SER VERDADE:
 *  N1 agdResumo conta por unidade de estudo (lacuna c1 e c2 = duas), separa nunca / aprender / revisar / em dia, a
 *     última resposta, os difíceis (De novo ou Difícil na última vez) e os esquecidos muitas vezes; registro sem `h`
 *     vai para "sem registro"
 *  N2 os novos de hoje respeitam o limite diário que resta, o mesmo para todas as pastas
 *  N3 o tópico, a disciplina e o edital mostram os números, e a pasta de cima soma as de baixo
 *  N4 a nota marcada como errado fica fora da conta (como no estudo) e o detalhe diz quantas
 *  N5 tocar nos números mostra o detalhe e NÃO abre a pasta; no modo exportar não há números
 *  N6 a conta só lê: a agenda guardada não muda
 *  N7 (19.359.0) a linha com números reserva a coluna da direita (ger-com-anki) e o CSS os prende ali, em vez de flutuarem para
 *     uma linha própria; a pasta aberta tem o contorno de luz que gira, parado com as animações desligadas; o que está dentro
 *     dela não ganha fundo azul nem ✓
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const NL = String.fromCharCode(10);
  const achar = (el, pred, acc) => { acc = acc || []; Array.from((el && el.children) || []).forEach((c) => { if (pred(c)) acc.push(c); achar(c, pred, acc); }); return acc; };
  const tem = (c, k) => new RegExp("(^|\\s)" + k + "(\\s|$)").test(c.className || "");

  /* ---- N1, N2: a conta pura ---- */
  {
    const { api: a } = rodar();
    const agora = Date.now(), DIA = 86400000;
    const un = ["n1", "n2", "a1", "a2", "r1", "r2", "d1", "v1"].map((id) => ({ id }));
    const regs = {
      a1: { s: "learn", due: agora - 1000, h: [1], l: 0 },
      a2: { s: "relearn", due: agora + 3 * DIA, h: [3, 1], l: 9 },
      r1: { s: "review", due: agora - DIA, h: [3, 2] },
      r2: { s: "review", due: agora, h: [4] },
      d1: { s: "review", due: agora + 5 * DIA, h: [3] },
      v1: { s: "review", due: agora + 9 * DIA },
    };
    const r = a.agdResumo(un, regs, agora);
    ok(r.total === 8 && r.nunca === 2 && r.estudados === 6, "N1 total, nunca e estudados: " + JSON.stringify(r));
    ok(r.aprender === 1 && r.revisar === 2 && r.emDia === 3, "N1 aprender (vence hoje), revisar e em dia: " + JSON.stringify(r));
    ok(r.ultima.join() === "2,1,1,1" && r.semHistorico === 1, "N1 última resposta e sem registro: " + JSON.stringify(r));
    ok(r.dificeis === 3 && r.travados === 1, "N1 difíceis e esquecidos muitas vezes: " + JSON.stringify(r));
    const s = a.agdSomarResumo(a.agdResumoVazio(), r); a.agdSomarResumo(s, r);
    ok(s.total === 16 && s.ultima[0] === 4 && r.total === 8, "N1 somar junta sem mexer no somado");
    ok(a.agdNovosHoje(30, 20) === 20 && a.agdNovosHoje(5, 20) === 5 && a.agdNovosHoje(5, 0) === 0, "N2 novos de hoje = o menor entre nunca e o que resta");
    /* lacuna: uma unidade por número */
    const card = { kind: "cloze", front: "A {{c1::x}} e a {{c2::y}}", back: "" };
    ok(a.estcUnidades([{ nota: { card }, pos: 0 }]).length === 2, "N1 a lacuna c1/c2 vale duas unidades");
  }

  /* ---- N3 a N6: na biblioteca ---- */
  {
    const { api: a } = rodar();
    a.matIniciar(); a.edIniciar();
    a.edCriar("SEFAZ", ["# SEFAZ | prova: 2027-06-01 | horas: 20", "@ Tributário :: 5", "+ Imunidades :: 5", "+ Competência :: 3"].join(NL));
    const chI = a.matChave("Tributário", "Imunidades"), chC = a.matChave("Tributário", "Competência");
    a.matGravarCartoes(chI, ["Q1? :: R1.", "Q2? :: R2.", "Q3? :: R3.", "A {{c1::x}} e a {{c2::y}} :: "].join(NL + NL), { disciplina: "Tributário", topico: "Imunidades", concurso: "SEFAZ" });
    a.matGravarCartoes(chC, ["C1? :: S1.", "C2? :: S2."].join(NL + NL), { disciplina: "Tributário", topico: "Competência", concurso: "SEFAZ" });
    a.$("editor").value = "";
    const cards = (ch) => a.parseText(a.matResumosAtual()[ch].cartoes).cards;
    const id = (ch, frente) => a.estcIdsDoCard(cards(ch).find((c) => c.front.indexOf(frente) === 0))[0];
    const agora = Date.now(), DIA = 86400000;
    const regs = {};
    regs[id(chI, "Q1")] = { s: "review", iv: 3, due: agora - DIA, h: [3, 1] };
    regs[id(chI, "Q2")] = { s: "learn", st: 0, due: agora - 1000, h: [1] };
    regs[id(chC, "C1")] = { s: "review", iv: 9, due: agora + 9 * DIA, h: [4] };
    a.lojaGravar("eac_cartao_estudo", JSON.stringify(regs));
    a.lojaGravar("eac_cartao_estudo_dia", JSON.stringify({ d: "", novos: 0 }));
    const antes = a.lojaLer("eac_cartao_estudo");

    a.gerAbrir();
    const root = a.gerModeloEditais(a.gerNotasAtual(), []).roots.find((x) => x.nome === "SEFAZ");
    a.gerAbertosAtual().add(root.id); a.gerAbertosAtual().add(root.id + "|tributario"); a.gerPintar();
    const arv = a.$("gerArvore");
    const nums = (el) => achar(el, (e) => tem(e, "ger-anki-n")).map((e) => e.getAttribute("data-n")).join(" ");
    const linha = (re, cls) => achar(arv, (e) => tem(e, cls)).find((e) => re.test(e.textContent));
    const top = linha(/^Imunidades/, "ger-top"), comp = linha(/^Competência/, "ger-top");
    ok(!!top && nums(top) === "3 1 1", "N3 Imunidades: 5 unidades, 3 nunca, 1 aprendendo, 1 para revisar → " + (top && nums(top)));
    ok(!!comp && nums(comp) === "1 0 0", "N3 Competência: 1 nunca, nada para hoje → " + (comp && nums(comp)));
    const disc = linha(/Tributário/, "ger-disc");
    ok(!!disc && nums(disc) === "4 1 1", "N3 a disciplina soma os tópicos → " + (disc && nums(disc)));
    const ed = linha(/SEFAZ/, "ger-ed");
    ok(!!ed && nums(ed) === "4 1 1", "N3 o edital também → " + (ed && nums(ed)));
    ok(achar(arv, (e) => tem(e, "ger-anki-cab")).length === 1, "N3 a linha de cima diz o que é cada coluna");
    ok(achar(comp, (e) => tem(e, "ger-anki-zero")).length === 2, "N3 zero fica apagado");
    ok(top.textContent === "Imunidades (4)", "N3 o texto da linha continua só o nome da pasta (o número vem do CSS): " + top.textContent);

    /* N2 o limite do dia: só 1 novo ainda entra hoje */
    a.lojaGravar("eac_est_novos_dia", "3");
    const hoje = new Date(), p2 = (n) => String(n).padStart(2, "0");
    a.lojaGravar("eac_cartao_estudo_dia", JSON.stringify({ d: hoje.getFullYear() + "-" + p2(hoje.getMonth() + 1) + "-" + p2(hoje.getDate()), novos: 2 }));
    a.gerPintar();
    const top2 = achar(a.$("gerArvore"), (e) => tem(e, "ger-top")).find((e) => /^Imunidades/.test(e.textContent));
    ok(nums(top2) === "1 1 1", "N2 com o limite quase gasto, entram só os que restam → " + nums(top2));
    a.lojaGravar("eac_est_novos_dia", "20"); a.lojaGravar("eac_cartao_estudo_dia", JSON.stringify({ d: "", novos: 0 }));

    /* N4 marcado como errado: fora */
    const notaQ3 = a.gerNotasAtual().find((n) => n.card.front.indexOf("Q3") === 0);
    a.cavMarcar(notaQ3, ["errado"], "");
    a.gerPintar();
    const top3 = achar(a.$("gerArvore"), (e) => tem(e, "ger-top")).find((e) => /^Imunidades/.test(e.textContent));
    ok(nums(top3) === "2 1 1", "N4 a nota marcada como errado sai da conta → " + nums(top3));
    const cx = achar(top3, (e) => tem(e, "ger-anki"))[0];
    ok(/1 marcados como errado/.test(cx.title) && /4 cartões de estudo · 2 já estudados \(50%\)/.test(cx.title), "N4 o detalhe conta o que ficou fora: " + cx.title);
    ok(/Última resposta: De novo 2 · Difícil 0 · Bom 0 · Fácil 0/.test(cx.title) && /2 difíceis/.test(cx.title), "N4 o detalhe traz a última resposta e os difíceis");

    /* N5 tocar nos números: o detalhe, sem abrir a pasta */
    const pastaAntes = JSON.stringify(a.gerPastaAtual());
    let parou = false;
    cx.onclick({ stopPropagation() { parou = true; } });
    try { a._uiFechar(true); } catch (e) {}
    ok(parou && JSON.stringify(a.gerPastaAtual()) === pastaAntes, "N5 o toque nos números mostra o detalhe e não abre a pasta");

    a.gerAlternarModo("exportar"); a.gerPintar();
    ok(a.gerModoAtual() === "exportar" && achar(a.$("gerArvore"), (e) => tem(e, "ger-anki")).length === 0, "N5 no modo exportar não há números");
    a.gerAlternarModo("gerenciar"); a.gerPintar();
    ok(achar(a.$("gerArvore"), (e) => tem(e, "ger-anki")).length > 0, "N5 voltando, os números voltam");

    /* N7 a coluna e o contorno */
    const linhas = achar(a.$("gerArvore"), (e) => tem(e, "ger-pasta") && achar(e, (x) => tem(x, "ger-anki")).length > 0);
    ok(linhas.length > 0 && linhas.every((e) => tem(e, "ger-com-anki")), "N7 toda linha com números reserva a coluna da direita");
    const fs = require("fs"), path = require("path");
    const css = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
    const regra = (sel) => { const i = css.indexOf(sel + "{"); return i < 0 ? "" : css.slice(i, css.indexOf("}", i)); };
    ok(/position:absolute/.test(regra("#gerArvore .ger-anki")) && !/float/.test(regra("#gerArvore .ger-anki")), "N7 os números ficam presos na coluna (absolute), sem float");
    ok(/padding-right:100px/.test(css.slice(css.indexOf("#gerArvore .ger-pasta.ger-com-anki,"), css.indexOf("#gerArvore .ger-pasta.ger-com-anki,") + 200)), "N7 a linha guarda o lugar dos números");
    ok(/animation:gerGiro/.test(regra("#gerArvore .ger-pasta.ger-atual::before")) && /@keyframes gerGiro/.test(css), "N7 a pasta aberta tem a luz que gira");
    ok(/prefers-reduced-motion:reduce\)\{#gerArvore \.ger-pasta\.ger-atual::before\{animation:none/.test(css), "N7 com as animações desligadas, a luz fica parada");
    const inc = regra("#gerArvore .ger-pasta.ger-incluido");
    ok(inc && !/background/.test(inc) && css.indexOf("#gerArvore .ger-pasta.ger-incluido::after") < 0, "N7 o que está dentro da pasta aberta não ganha fundo azul nem ✓");

    /* N6 só leitura */
    ok(a.lojaLer("eac_cartao_estudo") === antes, "N6 a agenda guardada não mudou");
  }
  return falhas;
}
module.exports = { testes };
