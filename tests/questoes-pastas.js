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
  api.$("btnQsPasRecolher").onclick();

  /* (19.253.0) P7 o caderno abre nos assuntos, na ordem do edital */
  const pegaCad = (disc) => api.$("qsPastas").querySelectorAll(".qs-pas")[0].querySelectorAll(".qs-pas-cad").filter((c) => c.getAttribute("data-disc") === disc)[0];
  let cT = pegaCad("Direito Tributário");
  const bAbrir = cT && cT.querySelectorAll(".qs-pas-ass-abrir")[0];
  ok(!!bAbrir && bAbrir.textContent === api.t("qs_pas_ass_abrir", { n: 2 }), "P7 o caderno não oferece abrir os 2 assuntos: " + (bAbrir && bAbrir.textContent));
  ok(cT.querySelectorAll(".qs-pas-ass").length === 0, "P7a os assuntos já vieram abertos");
  bAbrir.onclick();
  cT = pegaCad("Direito Tributário");
  const ass = () => pegaCad("Direito Tributário").querySelectorAll(".qs-pas-ass")[0];
  ok(!!ass(), "P7b tocar em 'assuntos' não abriu o caderno");
  ok(cT.querySelectorAll(".qs-pas-ass-abrir")[0].textContent === api.t("qs_pas_ass_fechar", { n: 2 }), "P7c aberto, o botão não oferece fechar");
  const nomes = () => ass().querySelectorAll(".qs-pas-ass-item").map((l) => l.querySelectorAll(".qs-pas-ass-nome")[0].textContent).join(",");
  ok(nomes() === "Lançamento,Imunidade", "P7d os assuntos não vieram na ordem do edital: " + nomes());
  const metaA = ass().querySelectorAll(".qs-pas-ass-item")[0].querySelectorAll(".qs-pas-cad-meta")[0];
  ok(!!metaA && /2 questões · 2 resolvidas · 50% de acerto/.test(metaA.textContent), "P7e a linha do assunto não traz a conta: " + (metaA && metaA.textContent));
  ok(ass().querySelectorAll(".qs-pas-ass-item")[0].querySelectorAll(".qs-pas-barra").length === 1, "P7f a linha do assunto não tem barra");

  /* P8 pontos fortes / fracos: guardado; o que nunca foi resolvido vai para o fim */
  const bOrd = (v) => ass().querySelectorAll(".qs-pas-ass-ord").filter((b) => b.getAttribute("data-ordem") === v)[0];
  bOrd("fracos").onclick();
  ok(api.lojaLer("eac_qs_pastas_ass_ordem") === "\"fracos\"", "P8 a ordem dos assuntos não ficou guardada");
  ok(!!ass() && nomes() === "Lançamento,Imunidade", "P8a sem acerto, Imunidade não foi para o fim (ou o caderno fechou): " + (ass() ? nomes() : "fechado"));
  bOrd("indice").onclick();

  /* P9 marcar todos, o rodapé conta e "resolver selecionados" abre só os marcados */
  const rod = () => ass().querySelectorAll(".qs-pas-ass-rodape")[0];
  const bRes = () => rod().querySelectorAll(".qs-pas-ass-resolver")[0];
  const bErr = () => rod().querySelectorAll(".qs-pas-ass-erradas")[0];
  ok(bRes().disabled === true && rod().querySelectorAll(".qs-pas-ass-resumo")[0].textContent === api.t("qs_pas_ass_sel_nada"), "P9 sem marcação o resolver devia estar desligado");
  const cxImu = ass().querySelectorAll(".qs-pas-ass-item")[1].querySelectorAll("input")[0];
  cxImu.checked = true; cxImu.onchange();
  ok(bRes().textContent === api.t("qs_pas_ass_resolver", { n: 2 }) && bRes().disabled === false, "P9a o resolver não conta as 2 de Imunidade: " + bRes().textContent);
  ok(bErr().disabled === true, "P9b 'só erradas' ligado sem erro nos marcados");
  const todos = ass().querySelectorAll(".qs-pas-ass-todos")[0].querySelectorAll("input")[0];
  ok(todos.indeterminate === true, "P9c com 1 de 2 marcado, 'marcar todos' não ficou parcial");
  todos.checked = true; todos.onchange();
  ok(ass().querySelectorAll(".qs-pas-ass-item").every((l) => l.querySelectorAll("input")[0].checked), "P9d 'marcar todos' não marcou as linhas");
  ok(rod().querySelectorAll(".qs-pas-ass-resumo")[0].textContent === api.t("qs_pas_ass_sel", { a: 2, n: 4, r: 2, c: 1, e: 1 }), "P9e o resumo não soma: " + rod().querySelectorAll(".qs-pas-ass-resumo")[0].textContent);
  ok(bErr().textContent === api.t("qs_pas_ass_erradas", { n: 1 }), "P9f 'só erradas' não conta 1: " + bErr().textContent);
  todos.checked = false; todos.onchange();
  const cxImu2 = ass().querySelectorAll(".qs-pas-ass-item")[1].querySelectorAll("input")[0];
  cxImu2.checked = true; cxImu2.onchange();
  await bRes().onclick();
  const idsSel = (api.qsSessaoAtual() || {}).fila ? api.qsSessaoAtual().fila.map((q) => q.id).sort().join(",") : "";
  ok(api.$("dlgQsResponder").open === true && idsSel === "t3,t4", "P9g a rodada não ficou só com os assuntos marcados: " + idsSel);
  api.$("dlgQsResponder").close();

  /* P10 só erradas dos marcados */
  const cxLan = ass().querySelectorAll(".qs-pas-ass-item")[0].querySelectorAll("input")[0];
  cxLan.checked = true; cxLan.onchange();
  await bErr().onclick();
  const idsErr = (api.qsSessaoAtual() || {}).fila ? api.qsSessaoAtual().fila.map((q) => q.id).sort().join(",") : "";
  ok(idsErr === "t2", "P10 'só erradas dos selecionados' não trouxe só a errada: " + idsErr);
  api.$("dlgQsResponder").close();

  /* P11 a planilha: os marcados, ou o caderno inteiro sem marcação */
  const bCsv = () => rod().querySelectorAll(".qs-pas-ass-csv")[0];
  const cxLan2 = ass().querySelectorAll(".qs-pas-ass-item")[0].querySelectorAll("input")[0];
  cxLan2.checked = false; cxLan2.onchange();
  ok(bCsv().textContent === api.t("qs_pas_ass_csv_sel"), "P11 com marcação o botão não diz 'dos marcados'");
  const csv1 = bCsv().onclick().split("\n");
  ok(csv1[0] === "edital;disciplina;assunto;questoes;resolvidas;certas;erradas;sem_resolver;acerto_pct", "P11a o cabeçalho do CSV mudou: " + csv1[0]);
  ok(csv1.length === 2 && csv1[1] === "\"SEFAZ AL\";\"Direito Tributário\";\"Imunidade\";2;0;0;0;2;", "P11b a linha do marcado está errada: " + csv1[1]);
  const t2 = ass().querySelectorAll(".qs-pas-ass-todos")[0].querySelectorAll("input")[0];
  t2.checked = false; t2.onchange();
  const csv2 = bCsv().onclick().split("\n");
  ok(bCsv().textContent === api.t("qs_pas_ass_csv_todos") && csv2.length === 3 && csv2[1] === "\"SEFAZ AL\";\"Direito Tributário\";\"Lançamento\";2;2;1;1;0;50",
     "P11c sem marcação o CSV não leva o caderno inteiro: " + csv2.join(" | "));

  /* P12 a pasta "Sem edital" agrupa pelo tópico gravado; fechar some com os assuntos */
  const pSem = api.$("qsPastas").querySelectorAll(".qs-pas")[1];
  const bSem = pSem && pSem.querySelectorAll(".qs-pas-ass-abrir")[0];
  ok(!!bSem && bSem.textContent === api.t("qs_pas_ass_abrir", { n: 1 }), "P12 'Sem edital' não oferece o assunto gravado");
  pegaCad("Direito Tributário").querySelectorAll(".qs-pas-ass-abrir")[0].onclick();
  ok(pegaCad("Direito Tributário").querySelectorAll(".qs-pas-ass").length === 0, "P12a fechar não recolheu os assuntos");

  /* ---- (19.276.0) O: a ordem das pastas — provas que vêm (mais próxima em cima), esperados, passados; "Sem edital" no fim ---- */
  {
    const { api: a } = rodar();
    a.matIniciar(); a.qsUiIniciar();
    const { emDias, diasAtras } = require("./fumaca.js");
    const mk = (nome, cab, disc) => a.edCriar(nome, ["# " + nome + " | " + cab + " | horas: 10", "@ " + disc + " :: 5", "+ Tema :: 5"].join("\n"));
    /* criados fora da ordem de propósito: passado, esperado, prova longe, prova perto, sem data */
    mk("Passou Antigo", "prova: " + diasAtras(200), "Disc A");
    mk("Esperado", "previsto: " + (ano + 1) + "-03.." + (ano + 1) + "-06", "Disc B");
    mk("Prova Longe", "prova: " + emDias(120), "Disc C");
    mk("Prova Perto", "prova: " + emDias(15), "Disc D");
    mk("Passou Recente", "prova: " + diasAtras(10), "Disc E");
    mk("Sem Data", "prova: ", "Disc F");
    const Qd = (id, d) => ({ id, tipo: "ce", enunciado: "Q " + id, gabarito: "C", disciplina: d, topico: "Tema", chave: a.matChave(d, "Tema"), tentativas: [] });
    a.qsBancoPor([Qd("a", "Disc A"), Qd("b", "Disc B"), Qd("c", "Disc C"), Qd("d", "Disc D"), Qd("e", "Disc E"), Qd("f", "Disc F"),
      { id: "z", tipo: "ce", enunciado: "Solta", gabarito: "C", disciplina: "Outra", topico: "X", chave: "outra›x", tentativas: [] }]);
    a.qsUiRender();
    const pastas = a.$("qsPastas").querySelectorAll("details").filter((d) => /(^|\s)qs-pas(\s|$)/.test(cls(d)));
    const nomes = pastas.map((d) => (d.querySelectorAll(".qs-pas-nome")[0] || {}).textContent || "");
    const ordem = nomes.map((s) => s.replace(/^\S+\s/, "").split(/⏳|🔮|🏁|📅/u)[0].trim());
    ok(ordem.join(" | ") === "Prova Perto | Prova Longe | Esperado | Sem Data | Passou Recente | Passou Antigo | Sem edital",
      "O1 provas que vêm (a mais perto em cima), esperados, sem data, passados (o mais recente em cima), sem edital no fim: " + ordem.join(" | "));
    ok(/prova em 15 dia/.test(nomes[0]) && /prova em 120 dia/.test(nomes[1]), "O2 a pasta diz quanto falta: " + nomes[0] + " / " + nomes[1]);
    ok(/🔮 esperado: /.test(nomes[2]) && /📅 sem data de prova/.test(nomes[3]), "O3 o esperado com a janela; o sem data: " + nomes[2] + " / " + nomes[3]);
    ok(/🏁 prova passou há 10 dia/.test(nomes[4]) && /há 200 dia/.test(nomes[5]), "O4 o que passou diz há quanto: " + nomes[4]);
    ok(!/⏳|🔮|🏁|📅/.test(nomes[6]), "O5 'Sem edital' sem etiqueta");
    ok(pastas[0].open === true, "O6 sem nada guardado, abre a pasta da prova mais próxima");
    ["qs_pas_sit_prova", "qs_pas_sit_fase2", "qs_pas_sit_hoje", "qs_pas_sit_esperado", "qs_pas_sit_sem_data", "qs_pas_sit_passado"]
      .forEach((k) => ["pt", "en"].forEach((lg) => { a.setLanguage(lg); ok(a.t(k) !== k, "O7 falta " + k + " em " + lg); }));
    a.setLanguage("pt");
  }

  /* ---- (19.277.0) F: os filtros na ordem da prova — edital em grupos, disciplina pelo edital mais próximo, atalho ---- */
  {
    const { api: a } = rodar();
    a.matIniciar(); a.qsUiIniciar();
    const { emDias, diasAtras } = require("./fumaca.js");
    const mk = (nome, cab, discs) => a.edCriar(nome, ["# " + nome + " | " + cab + " | horas: 10"]
      .concat(...discs.map((d) => ["@ " + d + " :: 5", "+ Tema :: 5"])).join("\n"));
    mk("Passou", "prova: " + diasAtras(30), ["Disc A"]);
    mk("Esperado", "previsto: " + (ano + 1) + "-03.." + (ano + 1) + "-06", ["Disc B"]);
    const longe = mk("Prova Longe", "prova: " + emDias(120), ["Disc C", "Comum"]);
    const perto = mk("Prova Perto", "prova: " + emDias(15), ["Disc D", "Comum"]);
    const Qd = (id, d) => ({ id, tipo: "ce", enunciado: "Q " + id, gabarito: "C", disciplina: d, topico: "Tema", chave: a.matChave(d, "Tema"), tentativas: [] });
    a.qsBancoPor([Qd("a", "Disc A"), Qd("b", "Disc B"), Qd("c", "Disc C"), Qd("d", "Disc D"), Qd("m", "Comum"), Qd("m2", "Comum"),
      { id: "z", tipo: "ce", enunciado: "Solta", gabarito: "C", disciplina: "Outra", topico: "X", chave: "outra›x", tentativas: [] }]);
    a.qsUiRender();
    const filhos = (el) => Array.from((el && el.children) || []);
    const grupos = (id) => filhos(a.$(id)).filter((c) => String(c.tagName || "").toUpperCase() === "OPTGROUP");
    const opts = (g) => filhos(g).map((o) => o.textContent);

    const ge = grupos("qsFEdital");
    ok(ge.map((g) => g.label).join(" | ") === "⏳ Provas que vêm | 🔮 Esperados e sem data | 🏁 Já passaram",
      "F1 o edital em grupos, na ordem da prova: " + ge.map((g) => g.label).join(" | "));
    ok(ge[0] && opts(ge[0])[0] === "Prova Perto · 15 dia(s) (3)" && /^Prova Longe · 120 dia\(s\)/.test(opts(ge[0])[1] || ""),
      "F2 a mais próxima em cima, com quanto falta: " + (ge[0] ? opts(ge[0]).join(" / ") : "-"));
    ok(ge[2] && /^Passou · há 30 dia\(s\)/.test(opts(ge[2])[0] || ""), "F3 a que passou diz há quanto: " + (ge[2] ? opts(ge[2])[0] : "-"));

    const gd = grupos("qsFDisc");
    ok(gd.length === 5 && /^Prova Perto · ⏳ prova em 15 dia/.test(gd[0].label) && gd[4].label === "Outras (fora dos editais)",
      "F4 a disciplina agrupada pelo edital mais próximo, 'Outras' no fim: " + gd.map((g) => g.label).join(" | "));
    ok(gd[0] && opts(gd[0]).join(" / ") === "Comum (2) / Disc D (1)", "F5 a disciplina de dois editais fica no mais próximo: " + (gd[0] ? opts(gd[0]).join(" / ") : "-"));
    ok(gd[1] && opts(gd[1]).join(" / ") === "Disc C (1)", "F5b o edital seguinte só com o que é dele");

    const gt = grupos("qsFTopico");
    ok(gt.slice(0, 3).map((g) => g.label).join(" | ") === "Comum | Disc D | Disc C" && gt[gt.length - 1].label === "Outra",
      "F6 o tópico, sem edital, segue a mesma ordem: " + gt.map((g) => g.label).join(" | "));

    const bf = a.$("btnQsFocoProx");
    ok(bf.hidden === false && bf.textContent === "⏳ Focar no mais próximo: Prova Perto (15 dia(s))", "F7 o atalho aparece com o edital e quanto falta: " + bf.textContent);
    a.qsUiFiltroAtual().disciplina = "Disc A";
    a.qsUiRender();
    ok(a.$("btnQsFocoProx").hidden === false, "F7b com a disciplina de outro edital escolhida, o atalho continua lá");
    bf.onclick();
    const fl = a.qsUiFiltroAtual();
    ok(fl.edital === (perto.id || perto) && fl.disciplina === "", "F8 o atalho escolhe o edital e zera a disciplina de antes: " + JSON.stringify(fl));
    ok(a.$("btnQsFocoProx").hidden === true, "F9 com o edital já escolhido, o atalho some");
    ok(a.$("qsFEdital").value === (perto.id || perto), "F9b o filtro Edital mostra o escolhido");
    ok(grupos("qsFDisc").length === 0 && opts(a.$("qsFDisc")).join(" / ") === "todas as disciplinas / Comum (2) / Disc D (1)",
      "F10 um edital escolhido: a disciplina vira lista simples, só dele: " + opts(a.$("qsFDisc")).join(" / "));
    ok(a.$("qsLista").querySelectorAll(".qs-item").length === 3, "F11 a lista fica com as 3 do edital mais próximo");
    void longe;
    ["qs_f_grp_prova", "qs_f_grp_espera", "qs_f_grp_passou", "qs_f_grp_outras", "qs_f_curta_dias", "qs_f_curta_hoje", "qs_f_curta_fase2",
     "qs_f_curta_esperado", "qs_f_curta_sem", "qs_f_curta_passou", "qs_f_foco", "qs_f_foco_tip", "qs_f_foco_ok", "qs_f_foco_nenhum"]
      .forEach((k) => ["pt", "en"].forEach((lg) => { a.setLanguage(lg); ok(a.t(k) !== k, "F12 falta " + k + " em " + lg); }));
    a.setLanguage("pt");
  }

  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };
