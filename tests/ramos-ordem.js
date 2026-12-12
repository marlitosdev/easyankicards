/* =====================================================================
 * A ORDEM DOS RAMOS (19.270.0) — "por onde seguir" com uma regra só
 *
 * O QUE PRECISA SER VERDADE:
 *  1. entre os ramos não vistos: primeiro onde você parou (o último escolhido na ficha), depois os de acerto fraco,
 *     depois a ORDEM DO EDITAL; na reta final (até 21 dias da prova), o PESO no lugar da ordem do edital;
 *  2. o ramo-guarda-chuva ("LIVRO I" numa lista que também divide por assunto) vai para o fim enquanto houver ramo por
 *     assunto a ver — e o editor de ramos avisa; lista só de divisões da lei não é guarda-chuva;
 *  3. a agenda ("▶ comece por / siga por", o ▶ nos chips, o "▶ Estudar"), a ficha ("Próximo ramo") e o registro seguem a
 *     MESMA ordem;
 *  4. o indicador diz o estado: o porquê do próximo; todos vistos sem "terminei" → "Registrar: terminei"; tópico sem
 *     material → "⚡ preparar o tópico"; estudado com ramos de acerto baixo → por onde começar a revisão.
 * ===================================================================== */
const { rodar, diasAtras } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const NL = String.fromCharCode(10);
  const J = (x) => JSON.stringify(x);
  /* a ordem do edital (Fases, Modalidades, Contratos) é diferente da do peso (Modalidades ★5 primeiro) */
  const TX = ["# T | prova: 2027-06-01 | horas: 12", "@ Direito :: 5", "+ Licitações :: 5", "++ Fases :: 3", "++ Modalidades :: 5", "++ Contratos :: 3", "+ Controle :: 3"].join(NL);
  const PROVA_LONGE = "2027-06-01";
  const plano = (a, feitos, extra) => a.montarPlano(a.lerEdital(TX), Object.assign({ horas: 12, prova: PROVA_LONGE, hoje: "2026-12-12", feitos: feitos || {}, acertosRamos: null, ramoParou: {} }, extra || {}))
    .itens.find((i) => i.nome === "Licitações");
  const CH = "direito›licitações";
  const K = (id) => CH + "›#" + id;

  /* ---- 1: a ordem ---- */
  {
    const { api: a } = rodar();
    const p0 = plano(a);
    ok(J(p0.ramosOrdem) === J(["fases", "modalidades", "contratos"]) && p0.ramosMotivo === "edital" && p0.sessao[0] === "fases",
      "O1 fora da reta final, a ordem do EDITAL (não a do peso): " + J(p0.ramosOrdem) + " · " + p0.ramosMotivo);
    const pr = plano(a, {}, { prova: "2026-12-20" });
    ok(J(pr.ramosOrdem) === J(["modalidades", "fases", "contratos"]) && pr.ramosMotivo === "reta" && pr.ramosReta === true,
      "O2 na reta final (8 dias), o peso manda: " + J(pr.ramosOrdem) + " · " + pr.ramosMotivo);
    const pp = plano(a, {}, { ramoParou: { [CH]: "contratos" } });
    ok(pp.ramosOrdem[0] === "contratos" && pp.ramosMotivo === "parou" && pp.sessao[0] === "contratos", "O3 onde você parou vem primeiro: " + J(pp.ramosOrdem));
    const ppv = plano(a, { [K("contratos")]: { e: "feito", d: diasAtras(1) } }, { ramoParou: { [CH]: "contratos" } });
    ok(ppv.ramosOrdem[0] === "fases" && ppv.ramosOrdem.indexOf("contratos") < 0 && ppv.ramosMotivo === "edital", "O3a o 'parou' já visto não conta (e o visto sai da ordem)");
    const fr = { [CH]: { contratos: { feitas: 10, certas: 3, pct: 30 }, fases: { feitas: 10, certas: 9, pct: 90 } } };
    const pf = plano(a, {}, { acertosRamos: fr });
    ok(pf.ramosOrdem[0] === "contratos" && pf.ramosMotivo === "fraco" && J(pf.ramosFracos) === J(["contratos"]), "O4 o de acerto fraco sobe: " + J(pf.ramosOrdem));
    const pfp = plano(a, {}, { acertosRamos: fr, ramoParou: { [CH]: "modalidades" } });
    ok(J(pfp.ramosOrdem) === J(["modalidades", "contratos", "fases"]) && pfp.ramosMotivo === "parou", "O4a onde parou > acerto fraco > edital: " + J(pfp.ramosOrdem));
    const pa = plano(a, {}, { acertosRamos: { [CH]: { contratos: { feitas: 2, certas: 0, pct: 0 } } } });
    ok(pa.ramosOrdem[0] === "fases", "O4b amostra pequena (2 tentativas) não é 'fraco'");
  }

  /* ---- 2: o guarda-chuva ---- */
  {
    const { api: a } = rodar();
    ok(a.edRamoEhDivisao("LIVRO I") && a.edRamoEhDivisao("Título II") && a.edRamoEhDivisao("CAPÍTULO 3") && a.edRamoEhDivisao("Seção única")
      && !a.edRamoEhDivisao("Incidência e Fato Gerador") && !a.edRamoEhDivisao("Parte geral do CTN") && !a.edRamoEhDivisao("Livros contábeis"),
      "G1 o que é divisão da lei (LIVRO I, Título II, CAPÍTULO 3, Seção única) e o que não é");
    const mix = [{ id: "l1", nome: "LIVRO I" }, { id: "inc", nome: "Incidência e Fato Gerador" }, { id: "base", nome: "Base de Cálculo" }];
    ok(J(a.edRamosGuardaChuva(mix)) === J(["l1"]) && a.edRamosGuardaChuva([{ id: "l1", nome: "LIVRO I" }, { id: "l2", nome: "LIVRO II" }]).length === 0,
      "G2 guarda-chuva só na lista mista (só divisões = irmãs)");
    const TXL = ["# T | prova: 2027-06-01 | horas: 12", "@ Reforma :: 5", "+ Lei Complementar 214 :: 5", "++ LIVRO I :: 5", "++ Incidência e Fato Gerador :: 3", "++ Base de Cálculo :: 3"].join(NL);
    const it = a.montarPlano(a.lerEdital(TXL), { horas: 12, prova: PROVA_LONGE, hoje: "2026-12-12", feitos: {}, acertosRamos: null, ramoParou: {} }).itens.find((i) => i.nome === "Lei Complementar 214");
    ok(it.ramosOrdem[it.ramosOrdem.length - 1] === "livro_i" && it.ramosOrdem[0] === "incidencia_e_fato_gerador", "G3 o LIVRO I vai para o fim (era o primeiro, pelo peso 5): " + J(it.ramosOrdem));
    const itR = a.montarPlano(a.lerEdital(TXL), { horas: 12, prova: "2026-12-20", hoje: "2026-12-12", feitos: {}, acertosRamos: null, ramoParou: {} }).itens.find((i) => i.nome === "Lei Complementar 214");
    ok(itR.ramosOrdem[0] !== "livro_i", "G3a nem na reta final o guarda-chuva vem primeiro: " + J(itR.ramosOrdem));
    const CHL = "reforma›lei complementar 214";
    const itV = a.montarPlano(a.lerEdital(TXL), { horas: 12, prova: PROVA_LONGE, hoje: "2026-12-12", acertosRamos: null, ramoParou: {},
      feitos: { [CHL + "›#incidencia_e_fato_gerador"]: { e: "feito", d: diasAtras(1) }, [CHL + "›#base_de_calculo"]: { e: "feito", d: diasAtras(1) } } }).itens.find((i) => i.nome === "Lei Complementar 214");
    ok(J(itV.ramosOrdem) === J(["livro_i"]), "G3b vistos os ramos por assunto, sobra o guarda-chuva: " + J(itV.ramosOrdem));
    const ps = a.ramProblemas(TXL, "Reforma", "Lei Complementar 214");
    const eng = ps.find((p) => p.tipo === "engloba");
    ok(eng && eng.ramo === "LIVRO I" && /divisão da lei/.test(a.ramProblemaTexto(eng)), "G4 o editor de ramos avisa o guarda-chuva: " + J(ps));
  }

  /* ---- 3 e 4: as telas ---- */
  {
    const { api } = rodar();
    const a = api;
    a.matIniciar(); a.qsUiIniciar(); a.edIniciar();
    const ed = a.edCriar("T", TX);
    a.hubAbrirEdital(ed.id);
    a.$("edProva").value = PROVA_LONGE;
    a.edRender();
    const it = plano(a);
    /* o indicador */
    const linha = a.edRamosNaLinha(it);
    const res = linha.querySelectorAll(".ed-ramos-resumo")[0];
    ok(res && /Ramos: 0 de 3 vistos · ▶ comece por: Fases/.test(res.textContent) && !/·.*·.*·/.test(res.textContent.replace(" ▾", "")),
      "T1 nada visto: 'comece por' com UM nome só: " + (res ? res.textContent : "?"));
    const chips = linha.querySelectorAll(".ed-ramo");
    ok(chips.length === 3 && /^▶ Fases/.test(chips[0].textContent) && !/▶/.test(chips[1].textContent) && !/▶/.test(chips[2].textContent),
      "T1a os chips na ordem recomendada, com ▶ só no próximo: " + chips.map((c) => c.textContent).join(" | "));
    const sem = linha.querySelectorAll(".ed-ramos-acao")[0];
    ok(sem && /preparar o tópico/.test(sem.textContent), "T1b tópico sem material: a ação '⚡ preparar o tópico'");
    const itP = plano(a, { [K("fases")]: { e: "feito", d: diasAtras(1) } }, { prova: "2026-12-20" });
    const resP = a.edRamosResumoTexto(itP, 1, 3);
    ok(/1 de 3 vistos · ▶ siga por: Modalidades · reta final: o que mais cai primeiro/.test(resP), "T2 em andamento, na reta final: 'siga por' e o porquê: " + resP);
    const itPa = plano(a, {}, { ramoParou: { [CH]: "contratos" } });
    ok(/comece por: Contratos · onde você parou/.test(a.edRamosResumoTexto(itPa, 0, 3)), "T2a o porquê 'onde você parou'");
    /* todos vistos e "ainda não terminei" */
    const todos = {}; ["fases", "modalidades", "contratos"].forEach((id) => { todos[K(id)] = { e: "feito", d: diasAtras(1) }; }); todos[CH] = { e: "andamento", d: diasAtras(1) };
    const itT = plano(a, todos);
    const ac = a.edRamosAcao(itT);
    ok(itT.feito === false && /falta só você dar o tópico por terminado/.test(a.edRamosResumoTexto(itT, 3, 3)) && ac && /Registrar: terminei/.test(ac.textContent),
      "T3 todos vistos sem 'terminei': o texto e o botão 'Registrar: terminei'");
    ac.onclick({ stopPropagation() {} });
    ok(a.$("dlgRegistro").open === true, "T3a o botão abre o registro do tópico");
    a.$("dlgRegistro").close();
    /* estudado: a revisão começa pelos fracos */
    const itF = plano(a, { [CH]: { e: "feito", d: diasAtras(3) } }, { acertosRamos: { [CH]: { modalidades: { feitas: 8, certas: 2, pct: 25 } } } });
    ok(itF.feito === true && /tópico estudado · na revisão, comece por: Modalidades \(acerto baixo\)/.test(a.edRamosResumoTexto(itF, 0, 3)) && !a.edRamosAcao(itF),
      "T4 estudado com ramo de acerto baixo: por onde começar a revisão: " + a.edRamosResumoTexto(itF, 0, 3));
    ok(/Ramos vistos: 0 de 3 · tópico estudado$/.test(a.edRamosResumoTexto(plano(a, { [CH]: { e: "feito", d: diasAtras(3) } }), 0, 3)), "T4a estudado sem fracos: só a contagem");
    /* com material: sem a ação de preparar */
    a.matGravar(a.matChave("Direito", "Licitações"), "Resumo.", { disciplina: "Direito", topico: "Licitações" });
    ok(!a.edRamosAcao(it), "T5 com material, sem a ação de preparar");
    /* o "▶ Estudar" e a ficha seguem a mesma ordem */
    const itE = plano(a, {}, { ramoParou: { [CH]: "contratos" } });
    const li = a.edLinhaTopico(itE);
    const est = li.querySelectorAll(".ed-estudar")[0];
    ok(est && /Contratos/.test(est.title), "T6 o '▶ Estudar' abre no primeiro da ordem: " + (est ? est.title : "?"));
    const rsF = itE.ramos;
    a.matAbrirFicha({ disciplina: "Direito", topico: "Licitações", chave: a.matChave("Direito", "Licitações") }, { ramos: rsF, item: itE, editalId: ed.id });
    const ordF = a.matFichaOrdemRamos({ disciplina: "Direito", topico: "Licitações", chave: a.matChave("Direito", "Licitações") }, rsF, ed.id).map((r) => r.id);
    ok(J(ordF) === J(itE.ramosOrdem), "T7 a ficha ('Próximo ramo') segue a mesma ordem: " + J(ordF) + " × " + J(itE.ramosOrdem));
    a.$("dlgMatFicha").close();
  }

  /* ---- os textos ---- */
  {
    const { api: a } = rodar();
    ["ed_ramos_comece", "ed_ramos_siga", "ed_ramos_mot_parou", "ed_ramos_mot_fraco", "ed_ramos_mot_reta", "ed_ramos_mot_tip_parou", "ed_ramos_mot_tip_fraco", "ed_ramos_mot_tip_reta",
      "ed_ramos_mot_tip_edital", "ed_ramos_rev_fracos", "ed_ramos_e_mais", "ed_ramos_terminei", "ed_ramos_terminei_tip", "ed_ramos_preparar", "ed_ramos_preparar_tip", "ram_prob_engloba"].forEach((k) =>
      ["pt", "en"].forEach((lg) => { a.setLanguage(lg); ok(a.t(k) && a.t(k) !== k, "I1 falta " + k + " em " + lg); }));
    a.setLanguage("pt");
  }
  return falhas;
}
module.exports = { testes };
