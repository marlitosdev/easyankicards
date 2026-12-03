/* =====================================================================
 * ⚡ A FUGA RÁPIDA: OS VÍNCULOS E A PROVA MAIS PRÓXIMA (19.237.0)
 *
 * O corte da fuga era só pelo NOME da disciplina. Quando a prova do ISS Caruaru passou, "Noções de Direito
 * Administrativo" e "Sistema Tributário Brasileiro" (nomes só dele) saíram — 260 de 300 itens —, embora os tópicos
 * estivessem ligados, por vínculo, a tópicos da SEFAZ-AL. E a prova daqui a 18 dias valia o mesmo que a sem data.
 *
 * O QUE PRECISA SER VERDADE:
 *  V1. o escopo: as disciplinas dos editais em andamento (o encerrado fora); o foco é o de prova mais próxima (com data);
 *  V2. o item de disciplina só do encerrado entra se o tópico está ligado a um tópico de edital em andamento — e diz por
 *      qual edital; sem vínculo (ou com o vínculo arquivado), fica fora;
 *  V3. a rodada alterna: o 1º, o 3º e o 5º item são do foco, o 2º e o 4º dos outros; sem item de um lado, o outro
 *      completa; sem foco (nenhum edital com data), nada muda;
 *  V4. o "por quê" do vazio conta o item do vínculo como dentro; "ampliar" continua trazendo tudo;
 *  V5. a pegadinha que entrou pelo vínculo mostra o edital por onde entrou (🔗).
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const NL = String.fromCharCode(10);
  const d = (k) => { const x = new Date(); x.setDate(x.getDate() + k); return x.toISOString().slice(0, 10); };

  const { api, janela } = rodar();
  api.matIniciar(); api.edIniciar();
  (api.editaisLista() || []).slice().forEach((x) => api.edApagar(x.id));
  api.edCriar("ISS Caruaru", ["# ISS Caruaru | prova: " + d(-3), "@ Noções de Direito Administrativo :: 10q", "+ Licitações :: 5",
    "@ Sistema Tributário Brasileiro :: 10q", "+ ICMS :: 5"].join(NL));
  const sefaz = api.edCriar("SEFAZ Alagoas", ["# SEFAZ Alagoas | prova: " + d(18), "@ Direito Administrativo :: 10q", "+ Licitações e contratos :: 5",
    "@ Legislação Tributária :: 10q", "+ ICMS de Alagoas :: 5"].join(NL));
  api.edCriar("TJ PB", ["# TJ PB | prova: " + d(53), "@ Direito Civil :: 10q", "+ Contratos :: 5"].join(NL));
  api.edCriar("Receita Federal", ["# Receita Federal", "@ Contabilidade :: 10q", "+ Balanço :: 5"].join(NL));
  const ls = janela.localStorage;
  const ligar = (arq) => {
    ls.setItem("eac_vinculos", JSON.stringify([{ a: api.vkChave("Noções de Direito Administrativo", "Licitações"),
      b: api.vkChave("Direito Administrativo", "Licitações e contratos"), editalB: sefaz.id, conf: "alta", arq: arq ? 1 : 0 }]));
    api.vkCarregar();
  };
  ligar(false);

  /* V1 */
  const esc = api.fugaEscopo();
  ok(esc.discs.has("direito administrativo") && esc.discs.has("direito civil") && esc.discs.has("contabilidade")
    && !esc.discs.has("nocoes de direito administrativo") && !esc.discs.has("sistema tributario brasileiro"),
    "V1 as disciplinas do escopo são só as dos editais em andamento: " + [...esc.discs].join(" | "));
  ok(esc.foco && esc.foco.nome === "SEFAZ Alagoas" && esc.foco.dias === api.edSituacao(sefaz).dias && esc.foco.dias > 0, "V1a o foco é a prova mais próxima: " + JSON.stringify(esc.foco && { n: esc.foco.nome, d: esc.foco.dias }));

  /* V2 */
  const viaV = { tipo: "pegadinha", disciplina: "Noções de Direito Administrativo", topico: "Licitações", texto: "dispensa de licitação até o limite" };
  const semV = { tipo: "pegadinha", disciplina: "Sistema Tributário Brasileiro", topico: "ICMS", texto: "o ICMS é seletivo em função da essencialidade" };
  const civil = { tipo: "pegadinha", disciplina: "Direito Civil", topico: "Contratos", texto: "o contrato preliminar e a forma" };
  const leg = { tipo: "pegadinha", disciplina: "Legislação Tributária", topico: "ICMS de Alagoas", texto: "a alíquota modal do ICMS em Alagoas" };
  const c1 = api.fugaClasse(viaV, esc);
  ok(c1.dentro && c1.via && c1.foco && c1.ed === "SEFAZ Alagoas", "V2 o tópico ligado a um tópico da SEFAZ entra pela SEFAZ (e é foco): " + JSON.stringify(c1));
  ok(!api.fugaClasse(semV, esc).dentro, "V2a o tópico só do encerrado, sem vínculo, fica fora");
  const c3 = api.fugaClasse(civil, esc), c4 = api.fugaClasse(leg, esc);
  ok(c3.dentro && !c3.foco && !c3.via && c3.ed === "TJ PB", "V2b a disciplina de outro edital em andamento entra, sem ser foco: " + JSON.stringify(c3));
  ok(c4.dentro && c4.foco && !c4.via, "V2c a disciplina da SEFAZ é foco: " + JSON.stringify(c4));
  ligar(true);
  ok(!api.fugaClasse(viaV, api.fugaEscopo()).dentro, "V2d com o vínculo arquivado, o item volta a ficar fora");
  ligar(false);

  /* V3 */
  const so = (o) => Object.assign({ cartoes: [], questoes: [], artigos: [], marcas: [], julgados: [], mapa: [], prazos: [], dicas: [] }, o);
  const todas = { cartoes: true, questoes: true, leis: true, julgados: true, marcas: true, mapa: true, dicas: true };
  const C = (disc, top, i, p) => ({ tipo: "cartao", disciplina: disc, topico: top, frente: "frente " + i, verso: "verso " + i, peso: p, uid: "" });
  /* os de fora do foco pesam mais: sem a alternância, viriam todos primeiro */
  const cartoes = [C("Direito Civil", "Contratos", 1, 9), C("Contabilidade", "Balanço", 2, 9), C("Direito Civil", "Contratos", 3, 9),
    C("Direito Administrativo", "Licitações e contratos", 4, 2), C("Legislação Tributária", "ICMS de Alagoas", 5, 2),
    C("Noções de Direito Administrativo", "Licitações", 6, 2), C("Sistema Tributário Brasileiro", "ICMS", 7, 9)];
  const e2 = api.fugaEscopo();
  const r = api.fugaSortear({ disc: "", rnd: () => 0, fontes: so({ cartoes, escopo: e2, discs: e2.discs }), ativas: todas, vistos: [], hist: {} });
  const lados = r.itens.map((x) => (api.fugaClasse(x, e2).foco ? "F" : "o")).join("");
  ok(r.itens.length === 5 && lados === "FoFoF", "V3 a rodada alterna foco e outros (1º, 3º e 5º do foco): " + lados + " " + r.itens.map((x) => x.frente).join(", "));
  ok(r.itens.some((x) => x.frente === "frente 6") && !r.itens.some((x) => x.frente === "frente 7"),
    "V3a o item do vínculo entra; o do encerrado sem vínculo não");
  const r2 = api.fugaSortear({ disc: "", rnd: () => 0, fontes: so({ cartoes: cartoes.slice(0, 3), escopo: e2, discs: e2.discs }), ativas: todas, vistos: [], hist: {} });
  ok(r2.itens.length === 3, "V3b sem item do foco, os outros completam a rodada: " + r2.itens.length);
  const semFoco = Object.assign({}, e2, { foco: null, cls: undefined });
  const diretos = cartoes.filter((x) => x.frente !== "frente 6");
  const r3 = api.fugaSortear({ disc: "", rnd: () => 0, fontes: so({ cartoes: diretos, escopo: semFoco, discs: e2.discs }), ativas: todas, vistos: [], hist: {} });
  const r3b = api.fugaSortear({ disc: "", rnd: () => 0, fontes: so({ cartoes: diretos }), discs: e2.discs, ativas: todas, vistos: [], hist: {} });
  ok(r3.itens.map((x) => x.frente).join() === r3b.itens.map((x) => x.frente).join(), "V3c sem foco, o sorteio de antes (só pelo nome): " + r3.itens.map((x) => x.frente).join(", ") + " × " + r3b.itens.map((x) => x.frente).join(", "));
  const r4 = api.fugaSortear({ disc: "", rnd: () => 0, amplo: true, fontes: so({ cartoes, escopo: e2, discs: e2.discs }), ativas: todas, vistos: [], hist: {}, n: 7 });
  ok(r4.itens.some((x) => x.frente === "frente 7"), "V3d 'ampliar' traz também o do encerrado sem vínculo");

  /* V4 */
  api.fugaAbrir({ fontes: so({ marcas: [semV], escopo: e2, discs: e2.discs }), disc: "", rnd: () => 0 });
  const pq = api.fugaPorQueVazio();
  ok(pq && pq.edital === 1 && pq.sobra === 0 && pq.discsFora[0] === "Sistema Tributário Brasileiro", "V4 o vazio diz que o item do encerrado sem vínculo está fora: " + JSON.stringify(pq));
  api.fugaFechar && api.fugaFechar();
  const e3 = api.fugaEscopo();
  api.fugaAbrir({ fontes: so({ marcas: [viaV], escopo: e3, discs: e3.discs }), disc: "", rnd: () => 0 });
  const st = api.fugaEstado();
  ok(st && st.itens.length === 1 && st.itens[0].texto === viaV.texto, "V4a a pegadinha do vínculo entra na fuga");

  /* V5 */
  const fe = api.fugaFonteEl(st.itens[0]);
  const ed = fe && fe.querySelector ? fe.querySelector(".fuga-fonte-ed") : null;
  ok(ed && /SEFAZ Alagoas/.test(ed.textContent) && /🔗/.test(ed.textContent), "V5 a pegadinha do vínculo mostra a SEFAZ com 🔗: " + (ed && ed.textContent));
  api.fugaFechar && api.fugaFechar();

  /* V6: as fontes de verdade levam o escopo */
  const F = api.fugaFontesTodas(() => 0);
  ok(F.escopo && F.escopo.foco && F.escopo.foco.nome === "SEFAZ Alagoas" && F.discs === F.escopo.discs, "V6 fugaFontesTodas leva o escopo com o foco");

  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };
