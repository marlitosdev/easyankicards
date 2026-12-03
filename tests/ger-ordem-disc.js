/* =====================================================================
 * (19.241.0) A BIBLIOTECA ORDENA AS DISCIPLINAS PELO PESO NA PROVA
 *
 * As disciplinas de cada edital apareciam na ordem do texto do edital (Matemática Financeira antes de Direito
 * Tributário), enquanto o resto do app (Cobertura, Domínio, horas) as ordena pelo peso na prova.
 *
 * O QUE PRECISA SER VERDADE:
 *  O1. o padrão é o PESO (a fatia do plano, montarPlano().fatiaFina): a que mais vale vem primeiro;
 *  O2. cada disciplina mostra quanto vale ("50% da prova");
 *  O3. dá para escolher a ordem do edital, o nome e o número de cartões; a escolha fica lembrada;
 *  O4. a lista "por disciplina" (sem edital) também ordena pelo peso.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const em = (k) => { const d = new Date(); d.setDate(d.getDate() + k); return d.toISOString().slice(0, 10); };
  const { api: a, janela } = rodar();
  a.matIniciar(); a.edIniciar();
  a.edCriar("SEFAZ", ["# SEFAZ | prova: " + em(20) + " | horas: 20",
    "@ Matemática Financeira :: 10q", "+ Juros :: 5",
    "@ Português :: 20q", "+ Crase :: 5",
    "@ Direito Tributário :: 50q", "+ ICMS :: 5"].join("\n"));
  const nomes = (r) => r.filhos.map((d) => d.nome).join(" | ");
  const raiz = () => a.gerModeloEditais([], []).roots.find((r) => r.tipo === "edital");

  /* O1 */
  const r1 = raiz();
  ok(nomes(r1) === "Direito Tributário | Português | Matemática Financeira", "O1 o padrão é o peso na prova: " + nomes(r1));
  ok(r1.filhos[0].peso > r1.filhos[1].peso && r1.filhos[1].peso > r1.filhos[2].peso, "O1a cada disciplina leva o peso (a fatia do plano): " + r1.filhos.map((d) => Math.round(d.peso)).join(" · "));

  /* O2 */
  a.gerAbrir();
  const arv = a.$("gerArvore");
  const achar = (el, pred, acc) => { acc = acc || []; Array.from((el && el.children) || []).forEach((c) => { if (pred(c)) acc.push(c); achar(c, pred, acc); }); return acc; };
  const selos = achar(arv, (x) => /ger-disc-peso/.test(x.className || ""));
  ok(selos.length === 3 && /% da prova/.test(selos[0].textContent), "O2 cada disciplina mostra quanto vale: " + selos.map((x) => x.textContent).join(" · "));
  ok(a.$("gerOrdenarDisc").value === "peso", "O2a o seletor das disciplinas começa em 'peso na prova'");

  /* O3 */
  a.$("gerOrdenarDisc").value = "edital"; a.$("gerOrdenarDisc").onchange();
  ok(nomes(raiz()) === "Matemática Financeira | Português | Direito Tributário", "O3 'ordem do edital' segue o texto do edital: " + nomes(raiz()));
  ok(janela.localStorage.getItem("eac_ger_ordem_disc") === "edital", "O3a a escolha fica lembrada");
  a.$("gerOrdenarDisc").value = "nome"; a.$("gerOrdenarDisc").onchange();
  ok(nomes(raiz()) === "Direito Tributário | Matemática Financeira | Português", "O3b 'nome' em ordem alfabética: " + nomes(raiz()));
  a.$("gerOrdenarDisc").value = "peso"; a.$("gerOrdenarDisc").onchange();

  /* O4 */
  const P = a.gerPesosPorDisciplina();
  const k = (s) => a.cqNormal(s);
  ok(P[k("Direito Tributário")] > P[k("Português")] && P[k("Português")] > P[k("Matemática Financeira")], "O4 o peso por nome de disciplina, para a lista sem edital: " + JSON.stringify(P));

  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };
