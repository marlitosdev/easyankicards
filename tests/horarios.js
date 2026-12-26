/* =====================================================================
 * HORÁRIOS POR DIA DA SEMANA NA AGENDA (19.341.0; PLANO-agenda-e-cobertura, E3 e E4)
 *
 * O QUE PRECISA SER VERDADE:
 *  H1. sem horários montados, nada muda; e quem já usa a agenda não perde as horas, os dias, a meta nem o ritmo real;
 *  H2. cada dia recebe pelo tempo que tem, e nunca mais do que ainda cabe nele;
 *  H3. um tópico só entra numa faixa em que cabe; só se divide o que tem ramos, o já começado e o maior que toda faixa;
 *  H4. com mais de um edital, a semana é uma só, dividida na proporção das horas de cada um;
 *  H5. a janela já vem com o que a agenda usa; fechar não grava; usar e desligar se desfazem;
 *  H6. horário que não se entende é dito no dia dele, e não se grava;
 *  H7. os horários vão no backup, e juntar dois aparelhos fica com os mais novos inteiros.
 * As contas usam datas fixas; as da tela montam os sete dias, para não depender do dia (nem do fuso) da máquina.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const igual = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ": veio " + JSON.stringify(a) + ", esperado " + JSON.stringify(b));
  const NL = String.fromCharCode(10);
  const daqui = (d) => { const x = new Date(Date.now() + d * 86400000); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
  /* conteúdo de sobra: a semana enche até as horas dela */
  const texto = (nome, horas) => ["# " + nome + " | prova: " + daqui(60) + " | horas: " + horas].concat(...["Português", "Direito Constitucional", "Tributário", "Contabilidade"].map((d) =>
    ["@ " + d + " :: 3"].concat(Array.from({ length: 20 }, (_, k) => "+ " + d + " " + nome + " " + (k + 1) + " :: 3")))).join(NL);
  const SETE = {}; for (let d = 0; d < 7; d++) SETE[d] = d === 6 ? ["09:00-12:00"] : ["19:00-20:00"];
  const montar = (...eds) => {
    const { api } = rodar();
    api.matIniciar(); api.edIniciar(); api.hubIniciar();
    ["eac_ag_editais_ocultos", "eac_agenda_disc_ocultas", "eac_estudo_grade", "eac_ag_meta_min", "eac_ag_ritmo_real"].forEach((k) => api.loja.removeItem(k));
    const E = eds.map(([nome, h]) => api.edCriar(nome, texto(nome, h)));
    api.hubPintarAgenda();
    return { api, E };
  };
  const agenda = (api) => { api.hubPintarAgenda(); const a = api.hubUltimaAgendaAtual(); return { meta: a.metaMin, cota: a.cotaHoje, n: a.nHoje, itens: a.itens.map((i) => i.chave) }; };

  /* ---------------- as contas, com datas fixas (2026-06-03 é quarta-feira) ---------------- */
  const { api: A } = rodar();
  igual(A.hrFaixa("19:00-21:00").min, 120, "H6 uma faixa simples");
  igual(A.hrFaixa("22:30-00:30").min, 120, "H6 a faixa que vira a noite");
  igual(["19:00-", "21:00-19:00", "19:00-19:05", "05:00-22:00", "25:00-26:00"].map((x) => A.hrFaixa(x).erro), ["falta", "ordem", "curta", "longa", "falta"], "H6 cada engano tem o seu nome");
  igual(A.hrConferir({ 1: ["08:00-10:00", "09:00-11:00"] }).erros, { 1: "bate" }, "H6 duas faixas que se sobrepõem");
  igual(A.hrConferir({ 1: ["22:00-02:00"], 2: ["01:00-03:00"] }).erros, { 2: "noite" }, "H6 a noite de um dia entra na manhã do outro");
  ok(A.hrConferir({ 1: ["08:00-10:00", "10:00-11:00"] }).ok, "H6 uma faixa pode começar quando a outra acaba");

  const g = A.hrGradeDe({ 1: ["19:00-20:00"], 3: ["19:00-20:00"], 6: ["08:00-12:00"] });
  igual([g.total, A.edDiasDeEstudo(g)], [360, ["seg", "qua", "sáb"]], "H2 a grade: total e dias");
  igual(A.edCotasDaSemana("2026-06-01", g, [], 360), { seg: 60, qua: 60, "sáb": 240 }, "H2 cada dia recebe pelo tempo que tem");
  igual(A.edCotasDaSemana("2026-06-01", g, [], 180), { seg: 30, qua: 30, "sáb": 120 }, "H2 meta menor que os horários: reparte na mesma proporção");
  igual(A.edCotasDaSemana("2026-06-03", g, [], 360), { seg: 60, qua: 60, "sáb": 240 }, "H2 o que não se fez na segunda não estoura os dias que restam");
  igual(A.edCotasDaSemana("2026-06-03", g, [{ d: "2026-06-01", m: 60 }], 210), { seg: 35, qua: 30, "sáb": 120 }, "H2 o que falta se redistribui pelo tempo dos que restam");
  igual(A.edCotasDaSemana("2026-06-01", 5, [], 300), { seg: 60, ter: 60, qua: 60, qui: 60, sex: 60 }, "H1 sem horários, a conta de sempre");

  const semana = (hoje, gr, diario) => A.edSemanaDeEstudo(hoje, gr, diario || [], A.edCotasDaSemana(hoje, gr, diario || [], gr.total), gr.total).dias;
  const it = (nome, minutos, mais) => Object.assign({ nome, chave: nome, minutos }, mais || {});
  const nomes = (E, k) => E.linhas.slice(E.dias[k].ini, E.dias[k].fim).map((i) => i.nome);
  {
    const E = A.edEncaixarSemana([it("longo", 150), it("a", 60), it("b", 40)], semana("2026-06-01", g));
    igual([nomes(E, 0), nomes(E, 2), nomes(E, 5)], [["a"], ["b"], ["longo"]], "H3 o longo espera o sábado, e os que cabem passam na frente");
    ok(E.linhas.every((i) => !i.partes) && E.sobra === 0, "H3 ninguém foi dividido à toa");
  }
  {
    const L = [it("enorme", 300)], E = A.edEncaixarSemana(L, semana("2026-06-01", g));
    igual(L[0].partes.map((x) => x.min), [60, 60, 180], "H3 o maior que toda faixa se divide pelas que houver");
    igual(E.sobraMin, 0, "H3 e acaba na mesma semana");
    const L2 = [it("maior ainda", 400)];
    igual(A.edEncaixarSemana(L2, semana("2026-06-01", g)).sobraMin, 40, "H3 o que ficou para depois é contado");
  }
  {
    const L = [it("começado", 90, { andamento: true })];
    A.edEncaixarSemana(L, semana("2026-06-01", g));
    igual(L[0].partes, [{ iso: "2026-06-01", min: 60 }, { iso: "2026-06-03", min: 30 }], "H3 o já começado continua no próximo dia");
  }
  {
    const L = [it("ramos", 100, { ramos: [{ id: 1, minutos: 40 }, { id: 2, minutos: 40 }, { id: 3, minutos: 20 }] })];
    A.edEncaixarSemana(L, semana("2026-06-01", g));
    igual(L[0].partes, [{ iso: "2026-06-01", min: 40 }, { iso: "2026-06-03", min: 60 }], "H3 o que tem ramos para no fim de um ramo");
  }
  {
    /* quatro noites de 40 min e uma hora no sábado, com tópicos de 60: as noites não podem ficar vazias toda semana */
    const c = A.hrGradeDe({ 1: ["19:00-19:40"], 2: ["19:00-19:40"], 3: ["19:00-19:40"], 6: ["09:00-10:00"] });
    const L = [it("a", 60), it("b", 60), it("c", 60)], E = A.edEncaixarSemana(L, semana("2026-06-01", c));
    igual([L[0].partes, L[1].partes], [undefined, [{ iso: "2026-06-01", min: 40 }, { iso: "2026-06-02", min: 20 }]], "H3 o que ficaria de fora usa as faixas vazias");
    igual([E.sobra, L[2].partes], [1, undefined], "H3 e não se começa o que não acaba nelas");
    igual(E.dias.map((d) => d.min), [40, 20, 0, 0, 0, 60, 0], "H3 os minutos de cada dia");
  }
  {
    const E = A.edEncaixarSemana([it("a", 60), it("b", 60)], semana("2026-06-03", g, [{ d: "2026-06-03", m: 60 }]));
    igual(E.dias.map((d) => d.n), [0, 0, 0, 2, 0], "H3 o que já se estudou hoje não recebe de novo");
    igual(A.edEncaixarSemana([], semana("2026-06-01", g)).dias.length, 7, "H3 lista vazia não quebra");
  }

  /* ---------------- H1: quem já usa a agenda ---------------- */
  {
    const { api, E } = montar(["SEFAZ Alagoas", 10]);
    api.loja.setItem("eac_estudo_dias", "4");
    const antes = agenda(api), tx = E[0].texto;
    ok(api.hrGrade() === null && antes.meta > 0, "H1 sem horários não há grade");
    const lin = api.hubControlesAgenda().querySelectorAll("button").filter((b) => b.id === "btnHubHorarios");
    ok(lin.length === 1, "H1 a agenda oferece montar os horários");
    /* a janela vem com o que a agenda usa: 10 horas em 4 dias */
    api.hrAbrir();
    ok(api.$("dlgHorarios").open, "H5 a janela abre");
    igual([1, 2, 3, 4, 5].map((d) => (api.hrRascAtual().dias[d] || []).join()), ["19:00-21:30", "19:00-21:30", "19:00-21:30", "19:00-21:30", ""], "H5 o rascunho é o que a agenda usa hoje");
    await api.hrFechar();
    ok(!api.$("dlgHorarios").open && api.loja.getItem("eac_estudo_grade") === null, "H5 fechar não grava nada");
    igual(agenda(api), antes, "H1 abrir e fechar não muda a agenda");
    /* usar, desfazer */
    api.hrAbrir();
    api.hrRascAtual().dias = JSON.parse(JSON.stringify(SETE)); api.hrPintar();
    ok(/9h/.test(api.$("hrPe").textContent), "H5 o total aparece enquanto se monta: " + api.$("hrPe").textContent);
    api.$("btnHrUsar").onclick();
    const com = agenda(api);
    igual(com.meta, 540, "H2 a semana passa a ser a soma dos horários");
    igual(api.edSemanaDicaCurta(api.hubSemanaDeEstudo()).length > 0, true, "H2 a semana tem uma frase");
    ok(!!api.$("btnHubHorarios"), "H5 a linha dos horários abre a janela");
    igual([E[0].texto, api.loja.getItem("eac_estudo_dias")], [tx, "4"], "H1 as horas do edital e os dias por semana continuam guardados");
    Array.from(api.$("toast").querySelectorAll("button")).slice(-1)[0].onclick();
    igual(agenda(api), antes, "H5 desfazer devolve a agenda de antes");
    /* usar e, depois, desligar */
    ok(api.hrGravar(SETE, false) && agenda(api).meta === 540, "H1 grava de novo");
    api.hrDesligar();
    igual(agenda(api), antes, "H1 desligar devolve as horas por semana");
    ok(Object.keys(api.hrLer().dias).length === 7 && !api.hrLer().ligada, "H1 os horários desligados continuam guardados");
    api.hrAbrir();
    igual(api.hrRascAtual().dias[6], ["09:00-12:00"], "H1 a janela volta com os horários guardados");
    await api.hrFechar();
  }
  /* ---------------- a meta escolhida antes ---------------- */
  {
    const { api } = montar(["SEFAZ Alagoas", 10]);
    api.hubMetaDefinir(360);
    api.hrGravar(SETE, false);
    igual([agenda(api).meta, api.hubMetaMin()], [540, 0], "H1 usar a soma: a meta sai da frente");
    api.hrDesligar();
    igual(api.hubMetaMin(), 360, "H1 e volta quando os horários são desligados");
    api.hrGravar(SETE, true);
    igual([agenda(api).meta, api.hubMetaMin()], [360, 360], "H1 manter a meta: ela se reparte pelos horários");
    api.hrDesligar();
    igual(api.hubMetaMin(), 360, "H1 a meta mantida continua depois de desligar");
    api.hrGravar(SETE, false); api.hubMetaDefinir(120); api.hrDesligar();
    igual(api.hubMetaMin(), 120, "H1 a meta escolhida depois dos horários não é trocada pela antiga");
    api.hubMetaDefinir(360);
    api.hrAbrir();
    api.hrRascAtual().dias = JSON.parse(JSON.stringify(SETE)); api.hrPintar();
    ok(api.$("hrMeta") && !api.$("hrMeta").hidden, "H1 com meta em uso, a janela pergunta qual das duas vale");
    await api.hrFechar();
    api.hubMetaDefinir(0); api.hubRitmoRealDefinir(true);
    api.hrGravar(SETE, false);
    ok(!api.hubRitmoRealLigado(), "H1 o ritmo real sai da frente");
    api.hrDesligar();
    ok(api.hubRitmoRealLigado(), "H1 e volta ligado");
  }
  /* ---------------- H4: dois editais ---------------- */
  {
    const { api, E } = montar(["SEFAZ Alagoas", 20], ["Receita Federal", 10]);
    api.hrGravar(SETE, false);
    igual([api.hrParteMin(E[0], 540), api.hrParteMin(E[1], 540)], [360, 180], "H4 dois terços e um terço");
    igual(api.hrParteMin(E[0], 541) + api.hrParteMin(E[1], 541), 541, "H4 as partes somam o total");
    igual(agenda(api).meta, 540, "H4 a semana é uma só");
    api.hubEdAlternar(E[1].id);
    igual([api.hrParteMin(E[0], 540), api.hrParteMin(E[1], 540)], [540, null], "H4 quem sai da agenda não recebe horas");
    ok(Math.abs(api.hrHorasEdital(E[1], { horas: 10 }) - api.edHorasDaFase({ horas: 10 })) < 1e-9, "H4 fora da agenda valem as horas do próprio edital");
    /* a aba Plano */
    api.hrPintarPlano();
    ok(api.$("btnEdHorarios"), "H5 a aba Plano leva à janela");
  }
  /* ---------------- H6 na janela ---------------- */
  {
    const { api } = montar(["SEFAZ Alagoas", 10]);
    api.hrAbrir();
    api.hrRascAtual().dias = { 1: ["21:00-19:00"] }; api.hrPintar();
    ok(api.$("btnHrUsar").disabled && !api.$("hrErro_1").hidden && api.$("hrErro_1").textContent, "H6 o engano aparece no dia, e não dá para usar");
    ok(!api.hrUsar() && api.loja.getItem("eac_estudo_grade") === null, "H6 e nada se grava");
    api.hrRascAtual().dias = {}; api.hrPintar();
    ok(api.$("btnHrUsar").disabled, "H6 semana vazia não se usa");
    api.$("btnHrMais_1").onclick();
    igual(api.hrRascAtual().dias[1], ["19:00-21:00"], "H5 o primeiro horário do dia");
    api.$("btnHrMais_1").onclick();
    igual(api.hrRascAtual().dias[1].length, 2, "H5 o segundo");
    ok(api.hrConferir(api.hrRascAtual().dias).ok, "H5 o horário novo não bate no que já existe");
    api.$("btnHrRepetir").onclick();
    igual(api.hrRascAtual().dias[5], api.hrRascAtual().dias[1], "H5 repetir até sexta");
    api.$("btnHrTirar_5_0").onclick();
    igual([api.hrRascAtual().dias[5].length, api.hrRascAtual().dias[4].length], [1, 2], "H5 tirar num dia não mexe nos outros");
    ["depois", "antes", "integral"].forEach((k) => { api.$("btnHrPerfil_" + k).onclick(); ok(api.hrConferir(api.hrRascAtual().dias).ok, "H5 o modelo " + k + " é válido"); });
    api.loja.setItem("eac_estudo_grade", "{isto não é json");
    ok(api.hrGrade() === null, "H6 dado estragado vale como sem horários");
    api.loja.setItem("eac_estudo_grade", JSON.stringify({ ligada: true, dias: { 1: ["x", "19:00-20:00"] } }));
    igual(api.hrGrade().total, 60, "H6 a faixa que não se lê fica de fora");
  }
  /* ---------------- H7: backup ---------------- */
  {
    const fs = require("fs"), path = require("path"), ler = (f) => fs.readFileSync(path.join(__dirname, "..", "docs", f), "utf8");
    ["backup.js", "backup-juntar.js", "backup-comparar.js"].forEach((f) => ok(ler(f).indexOf('"eac_estudo_grade"') >= 0, "H7 " + f + " conhece os horários"));
    const { api } = montar(["SEFAZ Alagoas", 10]);
    api.hrGravar(SETE, false);
    ok(!isNaN(Date.parse(JSON.parse(api.loja.getItem("eac_estudo_grade")).em)), "H7 a data diz qual aparelho é mais novo");
  }
  falhas.quantas = n;
  return falhas;
}

module.exports = { testes };
