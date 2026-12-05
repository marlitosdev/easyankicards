/* =====================================================================
 * (19.252.0) AS PASTAS DO EDITAL NA ABA QUESTÕES
 *
 * O QUE PRECISA SER VERDADE:
 *  P1 uma pasta por edital com questões, e "Sem edital" para as que não caem em tópico de edital nenhum;
 *  P2 dentro da pasta, um caderno por disciplina com questões, na ordem do peso na prova; as sem questão viram nota;
 *  P3 o caderno diz quantas tem, quantas foram resolvidas e o acerto (pela última resposta), com a barra;
 *  P4 "começar" / "continuar · faltam N" abre a rodada só com as que faltam; "só erradas" só aparece se houver;
 *  P5 o nome do caderno filtra a lista de baixo (edital + disciplina);
 *  P6 a ordem escolhida e o "recolher" ficam guardados.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const cls = (e) => String((e && e.className) || "");
  const ano = new Date().getFullYear() + 1;

  const { api } = rodar();
  api.matIniciar(); api.qsUiIniciar();
  const ed = api.edCriar("SEFAZ AL", ["# SEFAZ AL | prova: " + ano + "-05-10 | horas: 20",
    "@ Português :: 2", "+ Crase :: 3",
    "@ Direito Tributário :: 5", "+ Lançamento :: 5", "+ Imunidade :: 4",
    "@ Economia :: 3", "+ Inflação :: 3"].join("\n"));
  const ch = (d, t) => api.matChave(d, t);
  const Q = (id, d, t, ts) => ({ id, tipo: "ce", enunciado: "Questão " + id, gabarito: "C", comentario: "",
    disciplina: d, topico: t, chave: ch(d, t), tentativas: ts || [] });
  const certo = [{ q: "2026-12-01T10:00:00Z", resp: "C", acertou: true }];
  const errado = [{ q: "2026-12-01T10:00:00Z", resp: "E", acertou: false }];
  api.qsBancoPor([
    Q("t1", "Direito Tributário", "Lançamento", certo),
    Q("t2", "Direito Tributário", "Lançamento", errado),
    Q("t3", "Direito Tributário", "Imunidade"),
    Q("t4", "Direito Tributário", "Imunidade"),
    Q("p1", "Português", "Crase", certo),
    Q("x1", "Informática", "Redes"),
  ]);
  api.qsUiRender();
  const box = api.$("qsPastas");

  /* P1 */
  ok(box && box.hidden === false, "P1 as pastas não apareceram");
  const pastas = box.querySelectorAll(".qs-pas");
  ok(pastas.length === 2, "P1a eram 2 pastas (o edital e 'Sem edital') · vieram " + pastas.length);
  ok(pastas[0] && pastas[0].getAttribute("data-pasta") === ed.id && pastas[1] && pastas[1].getAttribute("data-pasta") === "_sem",
     "P1b a pasta do edital vem primeiro e 'Sem edital' por último");
  ok(pastas[0] && pastas[0].open === true, "P1c a primeira pasta não abre sozinha na primeira vez");

  /* P2 */
  const cads = pastas[0].querySelectorAll(".qs-pas-cad");
  ok(cads.length === 2, "P2 eram 2 cadernos com questões (Tributário e Português) · vieram " + cads.length);
  ok(cads[0] && cads[0].getAttribute("data-disc") === "Direito Tributário", "P2a o caderno de maior peso não veio primeiro: " + (cads[0] && cads[0].getAttribute("data-disc")));
  const vaz = pastas[0].querySelectorAll(".qs-pas-vazias")[0];
  ok(!!vaz && /Economia/.test(vaz.textContent), "P2b a disciplina sem questão não virou a nota do fim");

  /* P3 */
  const meta = cads[0].querySelectorAll(".qs-pas-cad-meta")[0];
  ok(!!meta && /4 questões · 2 resolvidas · 50% de acerto/.test(meta.textContent), "P3 a linha do caderno não diz total, resolvidas e acerto: " + (meta && meta.textContent));
  const barra = cads[0].querySelectorAll(".qs-pas-barra")[0];
  ok(!!barra && barra.querySelectorAll(".qs-pas-barra-ok").length === 1 && barra.querySelectorAll(".qs-pas-barra-nao").length === 1,
     "P3a a barra não tem a parte certa e a errada");
  const metaP = pastas[0].querySelectorAll(".qs-pas-meta")[0];
  ok(!!metaP && /2 caderno\(s\) · 5 questões · 3 resolvidas/.test(metaP.textContent), "P3b a pasta não soma os cadernos: " + (metaP && metaP.textContent));

  /* P4 */
  const bc = cads[0].querySelectorAll(".qs-pas-continuar")[0];
  ok(!!bc && bc.textContent === api.t("qs_pas_continuar", { n: 2 }), "P4 o botão não diz quantas faltam: " + (bc && bc.textContent));
  const be = cads[0].querySelectorAll(".qs-pas-erradas")[0];
  ok(!!be && be.textContent === api.t("qs_pas_erradas", { n: 1 }), "P4a 'só erradas' não aparece com a contagem");
  ok(cads[1].querySelectorAll(".qs-pas-erradas").length === 0, "P4b 'só erradas' apareceu num caderno sem erro");
  const bx = pastas[1].querySelectorAll(".qs-pas-continuar")[0];
  ok(!!bx && bx.textContent === api.t("qs_pas_comecar", { n: 1 }), "P4c caderno sem nada resolvido não oferece 'começar'");
  await bc.onclick();
  ok(api.$("dlgQsResponder").open === true, "P4d 'continuar' não abriu a rodada");
  const ids = (api.qsSessaoAtual() || {}).fila ? api.qsSessaoAtual().fila.map((q) => q.id).sort().join(",") : "";
  ok(ids === "t3,t4", "P4e a rodada não ficou só com as que faltavam: " + ids);
  api.$("dlgQsResponder").close();

  /* P5 */
  const nome = cads[1].querySelectorAll(".qs-pas-cad-nome")[0];
  nome.onclick();
  const itens = api.$("qsLista").querySelectorAll(".qs-item");
  ok(itens.length === 1 && /Questão p1/.test(itens[0].textContent), "P5 o nome do caderno não filtrou a lista: " + itens.length);

  /* P6 */
  const ordNome = box.querySelectorAll(".qs-pas-ordem button").length ? box.querySelectorAll(".qs-pas-ordem button")
    : (box.querySelectorAll(".qs-pas-ordem")[0] || { querySelectorAll: () => [] }).querySelectorAll("button");
  const bNome = ordNome.filter((b) => b.textContent === api.t("qs_pas_ord_nome"))[0];
  ok(!!bNome, "P6-pre o botão de ordenar por nome sumiu");
  if (bNome) bNome.onclick();
  const cads2 = api.$("qsPastas").querySelectorAll(".qs-pas")[0].querySelectorAll(".qs-pas-cad");
  ok(cads2[0] && cads2[0].getAttribute("data-disc") === "Direito Tributário" && api.lojaLer("eac_qs_pastas_ordem") === "\"nome\"",
     "P6 a ordem por nome não foi aplicada ou não ficou guardada");
  api.$("btnQsPasRecolher").onclick();
  ok(api.$("qsPastas").querySelectorAll(".qs-pas").length === 0 && /qs-pas-recolher/.test(cls(api.$("btnQsPasRecolher"))),
     "P6a recolher não escondeu as pastas");
  ok(api.$("btnQsPasRecolher").textContent === api.t("qs_pas_mostrar"), "P6b recolhido, o botão não oferece mostrar");

  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };
