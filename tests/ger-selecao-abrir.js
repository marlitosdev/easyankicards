/* =====================================================================
 * (19.356.0) A BIBLIOTECA: A DISCIPLINA ESCOLHIDA ACENDE OS TÓPICOS, O ABRIR E FECHAR FICA LEMBRADO E O "⚙ EXIBIR"
 * ABRE OU FECHA TODAS
 *
 * O que originou: ao tocar numa disciplina (ex.: "Ciência de Dados"), a lista mostrava os cartões de todos os tópicos dela,
 * mas na árvore só a linha da disciplina acendia; os tópicos pareciam não escolhidos. E as pastas abertas voltavam ao padrão
 * toda vez que a biblioteca abria.
 *
 * O QUE PRECISA SER VERDADE:
 *  S1. disciplina escolhida: todos os tópicos dela ficam marcados juntos (ger-incluido) e a linha dela diz "✓ os N tópicos";
 *      os de outra disciplina, não;
 *  S2. tópico escolhido sozinho: só ele fica marcado (ger-atual); nenhum irmão fica marcado;
 *  S3. vale também na visão por disciplina e no edital inteiro;
 *  A1. o que a pessoa abriu e fechou volta igual na próxima vez que a biblioteca abre, e numa sessão nova (outra carga do app);
 *  A2. edital novo, que a pessoa nunca viu, nasce aberto, como antes;
 *  T1. "abrir todos" abre as disciplinas de todos os editais; "fechar todos" fecha as disciplinas e deixa os editais à vista;
 *  T2. na visão por disciplina, os dois também valem, e ficam lembrados;
 *  T3. os dois botões moram no painel "⚙ exibir" e têm explicação.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const em = (k) => { const d = new Date(); d.setDate(d.getDate() + k); return d.toISOString().slice(0, 10); };
  const achar = (el, pred, acc) => { acc = acc || []; Array.from((el && el.children) || []).forEach((c) => { if (pred(c)) acc.push(c); achar(c, pred, acc); }); return acc; };
  const cls = (c, k) => new RegExp("(^|\\s)" + k + "(\\s|$)").test(c.className || "");
  const texto = (el) => String(el.textContent || "");

  const PLANO = ["# SEFAZ | prova: " + em(20) + " | horas: 20",
    "@ Ciência de Dados :: 30q", "+ Dados abertos :: 3", "+ Metadados :: 3", "+ Modelagem relacional :: 3",
    "@ Português :: 20q", "+ Crase :: 5"].join("\n");

  const montar = (lojaInicial) => {
    const r = rodar(lojaInicial ? { lojaInicial } : undefined); const a = r.api;
    a.matIniciar(); a.edIniciar();
    if (lojaInicial) { a.edCarregarLista(); return r; }
    a.edCriar("SEFAZ", PLANO);
    /* um cartão em cada tópico: a visão por disciplina só mostra pastas com cartão */
    [["Ciência de Dados", "Dados abertos"], ["Ciência de Dados", "Metadados"], ["Ciência de Dados", "Modelagem relacional"], ["Português", "Crase"]].forEach(([d, t], i) =>
      a.matGravarCartoes(a.matChave(d, t), "Pergunta " + i + " sobre " + t + "? :: Resposta " + i + " :: x", { disciplina: d, topico: t }));
    return r;
  };
  const linhas = (a, k) => achar(a.$("gerArvore"), (e) => cls(e, k));
  const linhaQue = (a, k, re) => linhas(a, k).find((e) => re.test(texto(e)));
  const marcados = (a) => linhas(a, "ger-incluido").map(texto);

  const { api: a, janela } = montar();
  a.gerAbrir();
  ok(a.$("gerAgrupar").value === "edital", "pré: a biblioteca abre na visão por edital (" + a.$("gerAgrupar").value + ")");

  /* S1 */
  let disc = linhaQue(a, "ger-disc", /Ciência de Dados/);
  ok(!!disc, "pré: a linha da disciplina Ciência de Dados aparece");
  if (disc) disc.onclick();
  disc = linhaQue(a, "ger-disc", /Ciência de Dados/);
  ok(disc && cls(disc, "ger-atual"), "S1 a disciplina escolhida fica cheia (ger-atual)");
  ok(disc && /✓ os 3 tópicos/.test(texto(disc)), "S1a a linha da disciplina diz que os 3 tópicos estão escolhidos: " + (disc && texto(disc)));
  const m1 = marcados(a);
  ok(m1.length === 3 && ["Dados abertos", "Metadados", "Modelagem relacional"].every((x) => m1.some((t) => t.indexOf(x) >= 0)),
    "S1b os 3 tópicos da disciplina ficam marcados juntos: " + m1.join(" | "));
  ok(!m1.some((t) => /Crase/.test(t)), "S1c o tópico de outra disciplina não fica marcado");

  /* S2 */
  const top = linhaQue(a, "ger-top", /Metadados/);
  if (top) top.onclick();
  const atuais = linhas(a, "ger-atual").map(texto);
  ok(atuais.length === 1 && /Metadados/.test(atuais[0]), "S2 tópico escolhido sozinho: só ele fica cheio: " + atuais.join(" | "));
  ok(marcados(a).length === 0, "S2a nenhum irmão fica marcado: " + marcados(a).join(" | "));
  ok(!linhas(a, "ger-sel-todos").length, "S2b sem o selo '✓ os N tópicos' com um tópico só");

  /* S3: o edital inteiro */
  const ed = linhaQue(a, "ger-ed", /SEFAZ/);
  if (ed) ed.onclick();
  ok(marcados(a).filter((t) => /Dados abertos|Metadados|Modelagem relacional/.test(t)).length === 3 && marcados(a).some((t) => /Ciência de Dados/.test(t)),
    "S3 com o edital escolhido, as disciplinas abertas e os tópicos debaixo dele ficam marcados: " + marcados(a).join(" | "));

  /* A1: fechar a disciplina, abrir Português, reabrir a biblioteca */
  const seta = (linha) => achar(linha, (e) => cls(e, "ger-seta"))[0];
  const cd = linhaQue(a, "ger-disc", /Ciência de Dados/);
  if (cd && seta(cd)) seta(cd).onclick({ stopPropagation() {} });
  const pt = linhaQue(a, "ger-disc", /Português/);
  if (pt && seta(pt)) seta(pt).onclick({ stopPropagation() {} });
  const tops = () => linhas(a, "ger-top").map(texto);
  ok(!tops().some((t) => /Metadados/.test(t)) && tops().some((t) => /Crase/.test(t)), "pré A1: Ciência de Dados fechada, Português aberto: " + tops().join(" | "));
  a.$("dlgGerCartoes").close && a.$("dlgGerCartoes").close();
  a.gerAbrir();
  ok(!tops().some((t) => /Metadados/.test(t)) && tops().some((t) => /Crase/.test(t)), "A1 ao reabrir a biblioteca, as pastas voltam como estavam: " + tops().join(" | "));
  const salvo = janela.localStorage.getItem("eac_ger_abertos");
  ok(!!salvo && JSON.parse(salvo).abertos.length > 0, "A1a o abrir e fechar fica gravado: " + salvo);

  /* A1 numa sessão nova: outra carga do app, com a mesma loja */
  const loja = {};
  for (let i = 0; i < janela.localStorage.length; i++) { const k = janela.localStorage.key(i); loja[k] = janela.localStorage.getItem(k); }
  const { api: b } = montar(loja);
  b.gerAbrir();
  const topsB = linhas(b, "ger-top").map(texto);
  ok(!topsB.some((t) => /Metadados/.test(t)) && topsB.some((t) => /Crase/.test(t)), "A1b numa sessão nova, a árvore volta como a pessoa deixou: " + topsB.join(" | "));

  /* A2: edital novo nasce aberto */
  b.edCriar("TCE", ["# TCE | prova: " + em(40) + " | horas: 10", "@ Controle Externo :: 10q", "+ Tribunais de contas :: 5"].join("\n"));
  b.gerAbrir();
  ok(!!linhaQue(b, "ger-disc", /Controle Externo/), "A2 edital novo, nunca visto, nasce aberto (a disciplina dele aparece)");
  ok(!linhas(b, "ger-top").some((e) => /Metadados/.test(texto(e))), "A2a e o que a pessoa fechou continua fechado");

  /* T1 */
  b.$("btnGerAbrirTodos").onclick();
  const tb = linhas(b, "ger-top").map(texto);
  ok(["Dados abertos", "Metadados", "Crase", "Tribunais de contas"].every((x) => tb.some((t) => t.indexOf(x) >= 0)), "T1 'abrir todos' mostra os tópicos de todas as disciplinas: " + tb.join(" | "));
  b.$("btnGerFecharTodos").onclick();
  const topsEd = (x) => linhas(x, "ger-top").map(texto).filter((t) => !/Texto do editor/.test(t));
  ok(topsEd(b).length === 0, "T1a 'fechar todos' fecha todas as disciplinas: " + topsEd(b).join(" | "));
  ok(["Ciência de Dados", "Português", "Controle Externo"].every((x) => !!linhaQue(b, "ger-disc", new RegExp(x))), "T1b e os editais ficam abertos, com as disciplinas à vista");
  b.gerAbrir();
  ok(topsEd(b).length === 0, "T1c o 'fechar todos' fica lembrado");

  /* T2: visão por disciplina */
  b.gerTrocarAgrupar("disciplina");
  b.$("btnGerAbrirTodos").onclick();
  ok(linhas(b, "ger-top").length >= 5, "T2 na visão por disciplina, 'abrir todos' abre todas: " + linhas(b, "ger-top").length);
  const dd = linhaQue(b, "ger-disc", /Ciência de Dados/);
  if (dd) dd.onclick();
  const md = marcados(b);
  ok(md.length === 3 && !md.some((t) => /Crase/.test(t)), "S3a na visão por disciplina, a escolhida também marca os tópicos dela: " + md.join(" | "));
  b.$("btnGerFecharTodos").onclick();
  ok(linhas(b, "ger-top").length === 0, "T2a 'fechar todos' fecha todas");
  b.gerAbrir();
  ok(b.$("gerAgrupar").value === "disciplina" && linhas(b, "ger-top").length === 0, "T2b e fica lembrado ao reabrir");

  /* T3 */
  const html = require("fs").readFileSync(require("path").join(__dirname, "..", "docs", "index.html"), "utf8");
  const painel = (html.match(/<div class="ger-arv-opc" id="gerArvOpc"[\s\S]*?<\/select>[\s\S]*?<button type="button" class="btn-min" id="btnGerDesfazerExport"/) || [""])[0];
  ok(/id="btnGerAbrirTodos"/.test(painel) && /id="btnGerFecharTodos"/.test(painel), "T3 os dois botões moram no painel '⚙ exibir'");
  ok(b.GER_DICAS.btnGerAbrirTodos && b.GER_DICAS.btnGerFecharTodos && b.t(b.GER_DICAS.btnGerAbrirTodos) !== b.GER_DICAS.btnGerAbrirTodos,
    "T3a cada botão tem a sua explicação");

  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };
