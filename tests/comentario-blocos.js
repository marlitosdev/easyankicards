/* =====================================================================
 * (19.251.0) O COMENTÁRIO EM BLOCOS
 *
 * O QUE PRECISA SER VERDADE:
 *  CB1 comentário de múltipla escolha no molde do TEC: "Gabarito:" em destaque, uma alternativa por bloco (a do gabarito
 *      verde, as outras vermelhas), veredito em selo, "sua resposta" na alternativa marcada errada, negrito, citação
 *      recuada, lista e a caixa da dica fora do bloco da última alternativa;
 *  CB2 o texto NUNCA muda: o textContent da caixa é exatamente o comentário guardado, e nada passa por innerHTML;
 *  CB3 certo/errado: gabarito, a assertiva entre aspas em destaque, parágrafos — e nada de "alternativa";
 *  CB4 comentário de uma frase continua texto puro (o caminho antigo);
 *  CB5 citação de lei dentro do comentário em blocos continua virando link;
 *  CB6 a linha do resultado diz o gabarito por extenso ("Errado") e o que foi marcado.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const cls = (e) => String((e && e.className) || "");

  /* CB1 / CB2 */
  {
    const { api } = rodar();
    const COM = [
      "Gabarito: LETRA D.",
      "",
      "a) Em um banco relacional, cada relação é um arquivo físico. - ERRADA - Um **arquivo físico** é como o sistema enxerga os dados.",
      "",
      "O modelo relacional preza pela independência física dos dados.",
      "",
      "b) A abordagem relacional usa estruturas hierárquicas. - ERRADA - O modelo hierárquico foi um antecessor.",
      "",
      "c) As tuplas são ordenadas. - ERRADA - Uma tupla é uma linha.",
      "",
      "> Uma relação é definida como um conjunto de tuplas.",
      "> Fonte: Navathe, página 41",
      "",
      "d) Os dados ficam em tabelas, e cada linha é uma tupla. - CORRETA - A relação representa um conjunto.",
      "",
      "- Entidades - objetos com atributos.",
      "- Registros - as linhas da tabela.",
      "",
      "e) A linguagem é procedural. - ERRADA - SQL é declarativa.",
      "",
      "Dica: SQL diz O QUE, não COMO.",
    ].join("\n");
    const q = { tipo: "me", gabarito: "D", disciplina: "TI", topico: "Banco de Dados", comentario: COM,
      opcoes: ["A", "B", "C", "D", "E"].map((l) => ({ letra: l, txt: "op " + l })) };
    const el = api.document.createElement("div");
    api.qsUiComentario(el, q, { resp: "B" });

    ok(el.textContent === COM, "CB2 o comentário desenhado em blocos não é mais o texto guardado: " + JSON.stringify(el.textContent.slice(0, 120)));
    ok(!el.innerHTML, "CB2b o comentário passou por innerHTML");
    ok(/qs-cm/.test(cls(el)), "CB1 o comentário estruturado não ganhou a classe qs-cm: " + cls(el));
    const gab = el.querySelectorAll(".qs-cm-gab")[0];
    ok(!!gab && /LETRA D/.test((gab.querySelectorAll(".qs-cm-gab-v")[0] || {}).textContent || ""), "CB1a o gabarito não ficou em destaque");
    const alts = el.querySelectorAll(".qs-cm-alt");
    ok(alts.length === 5, "CB1b eram 5 alternativas em blocos · vieram " + alts.length);
    const d = alts.filter((a) => a.getAttribute("data-letra") === "D")[0];
    ok(!!d && /qs-cm-alt-ok/.test(cls(d)) && alts.filter((a) => /qs-cm-alt-nao/.test(cls(a))).length === 4,
       "CB1c só a alternativa do gabarito é a verde: " + alts.map(cls).join(" | "));
    const vers = el.querySelectorAll(".qs-cm-ver");
    ok(vers.length === 5 && vers.filter((v) => /qs-cm-ver-ok/.test(cls(v))).length === 1,
       "CB1d os vereditos (ERRADA/CORRETA) não viraram selos: " + vers.length);
    ok(vers.every((v) => /^(ERRADA|CORRETA)$/.test(v.textContent)), "CB1d2 o selo leva os traços junto: " + vers.map((v) => JSON.stringify(v.textContent)).join(" "));
    const ls = el.querySelectorAll(".qs-cm-alt-l");
    ok(ls.length === 5 && ls.every((l) => /^[a-e]$/.test(l.textContent)), "CB1d3 o círculo da alternativa não é só a letra: " + ls.map((l) => JSON.stringify(l.textContent)).join(" "));
    const b = alts.filter((a) => a.getAttribute("data-letra") === "B")[0];
    const bp = b && b.querySelectorAll(".qs-cm-alt-p1")[0];
    ok(!!b && /qs-cm-alt-sua/.test(cls(b)) && bp && bp.getAttribute("data-sua") === api.t("qs_cm_sua"),
       "CB1e a alternativa marcada (errada) não diz 'sua resposta'");
    ok(alts.filter((a) => /qs-cm-alt-sua/.test(cls(a))).length === 1, "CB1f 'sua resposta' em mais de uma alternativa");
    const neg = el.querySelectorAll("strong.qs-cm-b")[0];
    ok(!!neg && neg.textContent === "arquivo físico", "CB1g o **negrito** não virou negrito: " + (neg && neg.textContent));
    const cit = el.querySelectorAll(".qs-cm-cit")[0];
    ok(!!cit && /Navathe/.test(cit.textContent) && /qs-cm-alt/.test(cls(cit.parentNode)), "CB1h a citação recuada sumiu ou saiu do bloco da alternativa");
    const lis = (el.querySelectorAll(".qs-cm-lista")[0] || { querySelectorAll: () => [] }).querySelectorAll("li");
    ok(lis.length === 2, "CB1i a lista com marcador não virou lista: " + lis.length);
    const box = el.querySelectorAll(".qs-cm-box-ok")[0];
    ok(!!box && /Dica:/.test((box.querySelectorAll(".qs-cm-rot")[0] || {}).textContent || ""), "CB1j a dica não virou caixa");
    ok(!!box && box.parentNode === el, "CB1k a dica ficou presa dentro do bloco da última alternativa");
  }

  /* CB3 — certo/errado */
  {
    const { api } = rodar();
    const COM = "Gabarito: CERTO.\n\n\"No modelo relacional, a chave estrangeira referencia uma chave única.\"\n\nPerfeito. Questão básica de integridade referencial.\na) isto não é alternativa\nb) nem isto";
    const el = api.document.createElement("div");
    api.qsUiComentario(el, { tipo: "ce", gabarito: "C", disciplina: "TI", topico: "BD", comentario: COM });
    ok(el.textContent === COM, "CB3 o comentário de certo/errado mudou de texto");
    ok(el.querySelectorAll(".qs-cm-gab").length === 1, "CB3a o gabarito de certo/errado não ficou em destaque");
    ok(el.querySelectorAll(".qs-cm-enun").length === 1, "CB3b a assertiva entre aspas não ficou em destaque");
    ok(el.querySelectorAll(".qs-cm-alt").length === 0, "CB3c 'a)' numa questão de certo/errado virou alternativa");
    ok(el.querySelectorAll(".qs-cm-p").length === 2, "CB3d eram 2 parágrafos · vieram " + el.querySelectorAll(".qs-cm-p").length);
  }

  /* CB4 — uma frase continua texto puro */
  {
    const { api } = rodar();
    ok(api.cmTemEstrutura("Uma frase só.\nCom outra linha colada.") === false, "CB4 um parágrafo com quebra simples virou blocos");
    ok(api.cmTemEstrutura("Tem **negrito** aqui.") === true, "CB4a negrito não pede blocos");
    ok(api.cmTemEstrutura("Primeiro.\n\nSegundo.") === true, "CB4b dois parágrafos não pedem blocos");
    ok(api.cmTemEstrutura("a) um\nb) dois", { letras: ["A", "B"] }) === true, "CB4c duas alternativas não pedem blocos");
    const el = api.document.createElement("div");
    api.qsUiComentario(el, { tipo: "ce", comentario: "Só uma frase." });
    ok(el.textContent === "Só uma frase." && !/qs-cm/.test(cls(el)), "CB4d a frase simples deixou de ser texto puro");
  }

  /* CB5 — citação de lei dentro dos blocos */
  {
    const { api } = rodar();
    const COM = "Gabarito: C.\n\nNos termos do art. 35 da Lei 4.320, pertencem ao exercício as receitas arrecadadas.\n\nDica: releia o art. 35 da Lei 4.320.";
    const el = api.document.createElement("div");
    api.qsUiComentario(el, { tipo: "ce", gabarito: "C", disciplina: "Direito Financeiro", topico: "Receita", comentario: COM });
    ok(el.textContent === COM, "CB5 com citação, o comentário em blocos mudou de texto: " + JSON.stringify(el.textContent));
    ok(el.querySelectorAll(".qs-lei-link").length === 2, "CB5a as citações de lei não viraram links nos blocos: " + el.querySelectorAll(".qs-lei-link").length);
    ok(((el.querySelectorAll(".qs-cm-box")[0] || { querySelectorAll: () => [] }).querySelectorAll(".qs-lei-link")).length === 1, "CB5b a citação dentro da dica não virou link");
  }

  /* CB6 — a linha do resultado */
  {
    const { api } = rodar();
    api.matIniciar(); api.qsUiIniciar();
    api.qsBancoPor([{ id: "qcb1", tipo: "ce", enunciado: "A chave estrangeira exige índice único na origem.", gabarito: "E",
      comentario: "Gabarito: ERRADO.\n\nA chave referencia uma chave candidata.", disciplina: "TI", topico: "BD" }]);
    await api.qsUiResponderAbrir(api.qsTodas(), "aba", "cb");
    const ops = api.$("qsSessCorpo").querySelectorAll(".qs-op");
    ops[0].onclick();
    api.$("btnQsProxima").onclick();
    const gb = api.$("qsSessCorpo").querySelectorAll(".qs-gab")[0];
    const tx = (gb && gb.textContent) || "";
    ok(tx.indexOf(api.t("qs_gab_e", { g: api.t("qs_errado") })) >= 0, "CB6 o gabarito de certo/errado não saiu por extenso: " + tx);
    ok(tx.indexOf(api.t("qs_gab_marcou", { r: api.t("qs_certo") })) >= 0, "CB6a a linha não diz o que foi marcado: " + tx);
    ok(api.$("qsSessCorpo").querySelectorAll(".qs-cm-gab").length === 1, "CB6b o comentário da sessão não saiu em blocos");
    const de = api.$("qsSessCorpo").querySelectorAll(".qs-de")[0];
    ok(!!de && de.querySelectorAll(".qs-de-ass").length === 1 && /TI · BD/.test(de.textContent), "CB6c o cabeçalho não mostra matéria · assunto na linha própria");
  }

  /* CB7 — (19.252.0) as cores do padrão TEC: veredito em maiúsculas colorido, conclusão em azul */
  {
    const { api } = rodar();
    const COM = "Gabarito: ERRADO.\n\nO item está ERRADO: a afirmativa é INCORRETA porque a lei diz o contrário; o certo seria outra coisa.\n\nPortanto, a assertiva está INCORRETA e o gabarito é ERRADO.";
    const el = api.document.createElement("div");
    api.qsUiComentario(el, { tipo: "ce", gabarito: "E", disciplina: "D", topico: "T", comentario: COM });
    ok(el.textContent === COM, "CB7 com as cores, o texto mudou");
    const nao = el.querySelectorAll(".qs-cm-pal-nao").map((x) => x.textContent);
    ok(nao.join(",") === "ERRADO,INCORRETA,INCORRETA,ERRADO", "CB7a as palavras-veredito não ganharam o vermelho (ou 'INCORRETA' foi partida): " + nao.join(","));
    ok(el.querySelectorAll(".qs-cm-pal-ok").length === 0, "CB7b 'certo' minúsculo no meio da frase ganhou cor");
    const gv = el.querySelectorAll(".qs-cm-gab-v")[0];
    ok(!!gv && gv.querySelectorAll(".qs-cm-pal-nao").length === 0, "CB7c o valor do gabarito perdeu o azul dele");
    ok(el.querySelectorAll(".qs-cm-concl").length === 1, "CB7d o 'Portanto, …' não ficou em azul");
  }

  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };
