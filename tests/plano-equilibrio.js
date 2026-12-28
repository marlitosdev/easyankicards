/* =====================================================================
 * O RODÍZIO COM MEMÓRIA E O RITMO DE VERDADE (19.47.0)
 *
 * O RELATO (30/10): "ao terminar um assunto de tributário, o sistema me joga outro, atrapalhando as outras
 * disciplinas". O raio-X: Tributário com 2.507 min, todas as outras com zero; plano com 25h/semana, diário com ~10h30.
 *
 * O QUE PRECISA SER VERDADE:
 *  E1 sem estudo recente (ou menos de 1h), o rodízio abre pela maior fatia da prova, como sempre;
 *  E2 com estudo recente, a rodada abre pela disciplina mais atrasada (fatia da prova − fatia do tempo);
 *  E3 a disciplina estudada HOJE não abre a rodada seguinte, mesmo sendo a mais atrasada;
 *  E4 edTempoRecente lê o diário dos últimos 14 dias, só das disciplinas do edital, sem "pendente";
 *  E5 a revisão vencida (com data) vem primeiro DENTRO da disciplina; na agenda ela não fura o rodízio;
 *  E6 o ritmo real: média das últimas semanas fechadas; abaixo de 75% do plano a agenda avisa e oferece planejar com ele;
 *  E7 o raio-X mostra o equilíbrio e diz se ele ordena o rodízio.
 * ===================================================================== */
const { rodar, diasAtras } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const HOJE = "2026-10-30";
  const EDITAL = "# Teste | prova: 2026-11-29 | horas: 25\n@ Tributário :: 5\n+ Fato gerador :: 5\n+ Lançamento :: 5\n+ Crédito :: 4\n@ Português :: 4\n+ Leitura :: 5\n+ Conectivos :: 4\n@ Administrativo :: 4\n+ Atos :: 5\n+ Licitações :: 4";
  const { api } = rodar();
  const r = api.lerEdital(EDITAL);
  const base = { horas: 25, prova: "2026-11-29", hoje: HOJE, feitos: {}, andamento: {}, acertosTopico: null, acertos: null };
  const disc0 = (p) => p.fila[0] && p.fila[0].disciplina;

  /* ---- E1 ---- */
  const p0 = api.montarPlano(r, Object.assign({}, base, { tempoRecente: null }));
  ok(disc0(p0) === "Tributário", "E1 sem estudo recente, abre pela maior fatia: " + disc0(p0));
  const p0b = api.montarPlano(r, Object.assign({}, base, { tempoRecente: { min: { "Tributário": 30 }, total: 30, hoje: "", dias: 14 } }));
  ok(disc0(p0b) === "Tributário", "E1b menos de 1h registrada nao e amostra: o rodizio fica como era");

  /* ---- E2 ---- */
  const so = { min: { "Tributário": 2507, "Português": 0, "Administrativo": 0 }, total: 2507, hoje: "", dias: 14 };
  const p1 = api.montarPlano(r, Object.assign({}, base, { tempoRecente: so }));
  const ordemR1 = p1.fila.filter((i) => i.rodada === 1).map((i) => i.disciplina);
  ok(ordemR1[0] === "Português" && ordemR1[ordemR1.length - 1] === "Tributário", "E2 so Tributario estudado: a rodada abre por Portugues e Tributario vai para o fim: " + ordemR1.join(" > "));
  ok(p1.equilibrio[0].disciplina === "Português" && p1.equilibrio.find((x) => x.disciplina === "Tributário").tempo === 100, "E2b o equilibrio vem do mais atrasado para o mais adiantado: " + JSON.stringify(p1.equilibrio.map((x) => [x.disciplina, x.prova, x.tempo])));
  ok(p1.fila[0].equilibrio && p1.fila[0].equilibrio.desvio < 0, "E2c o item leva o equilibrio da disciplina (para a tela dizer por que veio agora)");

  /* ---- E3 ---- */
  const p2 = api.montarPlano(r, Object.assign({}, base, { tempoRecente: Object.assign({}, so, { hoje: "Português" }) }));
  ok(disc0(p2) === "Administrativo" && p2.fila[1].disciplina === "Português", "E3 a disciplina de hoje nao abre a rodada seguinte: " + p2.fila.slice(0, 3).map((i) => i.disciplina).join(" > "));

  /* ---- E4 ---- */
  const diario = [
    { d: "2026-10-30", disc: "Tributário", m: 120 },
    { d: "2026-10-20", disc: "tributário", m: 60 },
    { d: "2026-10-10", disc: "Tributário", m: 500 },          /* fora dos 14 dias */
    { d: "2026-10-29", disc: "Português", m: 45, a: "pendente" },
    { d: "2026-10-29", disc: "Química", m: 90 },              /* outro edital */
  ];
  const tr = api.edTempoRecente(diario, ["Tributário", "Português", "Administrativo"], HOJE);
  ok(tr.total === 180 && tr.min["Tributário"] === 180 && tr.min["Português"] === 0 && tr.hoje === "Tributário", "E4 o diario dos ultimos 14 dias, so deste edital: " + JSON.stringify(tr));

  /* ---- E5 ---- */
  const feitos = { "tributário›fato gerador": { e: "feito", d: "2026-10-01" } };
  const p3 = api.montarPlano(r, Object.assign({}, base, { feitos, tempoRecente: null }));
  const trib = p3.fila.filter((i) => i.disciplina === "Tributário");
  ok(trib[0] && trib[0].ehRevisao && trib[0].nome === "Fato gerador", "E5 a revisao vencida vem primeiro dentro da disciplina: " + trib.map((i) => i.nome + (i.ehRevisao ? "(rev)" : "")).join(", "));
  const L = [{ nome: "nova", ordemFila: 1, ordem: 9 }, { nome: "rev", ehRevisao: true, ordemFila: 4, ordem: 5 }];
  ok(L.sort(api.hubOrdemAgenda).map((x) => x.nome).join(",") === "nova,rev", "E5b na agenda a revisao nao fura o rodizio");

  /* ---- E6 ---- */
  {
    /* (19.348.0) as quatro semanas passadas, contadas de hoje: com datas fixas de outubro, o teste reprovou sozinho em 28/12 */
    const semanas = [28, 21, 14, 7].map((n) => diasAtras(n)).map((d) => ({ d, disc: "Tributário", m: 600, a: "estudou" }));
    const { api: a2 } = rodar({ lojaInicial: { eac_edital_diario: JSON.stringify(semanas.concat([{ d: diasAtras(0), disc: "Tributário", m: 30, a: "estudou" }])) } });
    a2.carregarDiario();
    const rt = a2.hubRitmoReal();
    ok(rt.semanas >= 2 && rt.min > 0, "E6 o ritmo real sai das semanas fechadas do diario: " + JSON.stringify(rt));
    ok(a2.hubRitmoRealLigado() === false, "E6a por padrao o plano usa as horas do edital");
    a2.hubRitmoRealDefinir(true);
    ok(a2.hubRitmoRealLigado() === true && a2.loja.getItem("eac_ag_ritmo_real") === "1", "E6b a escolha de planejar com o ritmo real fica guardada");
  }

  /* ---- E7 ---- */
  const rel = api.plRelatorio(p1, r, [], [], { concurso: "Teste" });
  ok(/EQUILIBRIO PROVA x TEMPO/.test(rel) && /ORDENA O RODIZIO/.test(rel) && /Português \| \d+% \| 0%/.test(rel), "E7 o raio-X mostra o equilibrio e diz que ele ordena o rodizio");

  /* ---- M: o modo de estudo (19.48.0) ---- */
  {
    ok(api.edModoAuto(120) === "avancar" && api.edModoAuto(45) === "equilibrado" && api.edModoAuto(20) === "consolidar" && api.edModoAuto(null) === "equilibrado",
      "M1 automatico segue a data: >90 avancar, 30-90 equilibrado, <30 consolidar");
    /* Tributário: Fato gerador feito há 10 dias (revisão vencida, sem estar MUITO atrasada), Lançamento e Crédito novos */
    /* (19.73.0) a data é RELATIVA a hoje: fixa ("2026-10-20") deixava de ser "há 10 dias" com o passar do calendário */
    const ha10 = (() => { const d = new Date(); d.setDate(d.getDate() - 10); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); })();
    const fe = { "tributário›fato gerador": { e: "feito", d: ha10 } };
    const trib = (p) => p.fila.filter((i) => i.disciplina === "Tributário").map((i) => i.nome + (i.ehRevisao ? "(rev)" : ""));
    const pA = api.montarPlano(r, Object.assign({}, base, { feitos: fe, tempoRecente: null, modos: { geral: "avancar", disc: {} } }));
    ok(trib(pA)[0] === "Fato gerador(rev)" || trib(pA).indexOf("Fato gerador(rev)") >= 0, "M2 avancar: a revisao continua na fila, pelo peso: " + trib(pA).join(", "));
    const pE = api.montarPlano(r, Object.assign({}, base, { feitos: fe, tempoRecente: null, modos: { geral: "equilibrado", disc: {} } }));
    ok(trib(pE).join(",") === "Lançamento,Crédito,Fato gerador(rev)", "M3 equilibrado: dois novos, depois a revisao: " + trib(pE).join(", "));
    const pC = api.montarPlano(r, Object.assign({}, base, { feitos: fe, tempoRecente: null, modos: { geral: "consolidar", disc: {} } }));
    ok(trib(pC)[0] === "Fato gerador(rev)", "M4 consolidar: a revisao primeiro: " + trib(pC).join(", "));
    const lanc = pC.fila.find((i) => i.nome === "Lançamento");
    ok(lanc && lanc.minutosAntesModo && lanc.minutos < lanc.minutosAntesModo, "M5 consolidar: o novo de peso alto entra com sessao mais curta");
    const pD = api.montarPlano(r, Object.assign({}, base, { feitos: fe, tempoRecente: null, modos: { geral: "consolidar", disc: { "Tributário": "avancar" } } }));
    ok(pD.modos["Tributário"].modo === "avancar" && !pD.modos["Tributário"].auto && pD.modos["Português"].modo === "consolidar", "M6 o modo por disciplina vence o geral");
    const pAuto = api.montarPlano(r, Object.assign({}, base, { feitos: fe, tempoRecente: null, modos: { geral: "auto", disc: {} } }));
    ok(pAuto.modoSugerido === "consolidar" && pAuto.modos["Tributário"].modo === "consolidar" && pAuto.modos["Tributário"].auto, "M7 a 30 dias da prova o automatico consolida: " + pAuto.modoSugerido);
    /* a trava: revisão MUITO atrasada vem antes mesmo no avançar */
    const velho = { "tributário›crédito": { e: "feito", d: "2026-08-01" } };
    const pT = api.montarPlano(r, Object.assign({}, base, { feitos: velho, tempoRecente: null, modos: { geral: "avancar", disc: {} } }));
    ok(trib(pT)[0] === "Crédito(rev)", "M8 revisao muito atrasada fura a vez em qualquer modo: " + trib(pT).join(", "));
    const pSem = api.montarPlano(r, Object.assign({}, base, { feitos: fe, tempoRecente: null }));
    ok(pSem.modos === null && !pSem.fila.some((i) => i.modoRitmo), "M9 sem o.modos, a ordem e a de sempre");
    /* a escolha fica guardada */
    api.hubModoDefinir("", "consolidar"); api.hubModoDefinir("Português", "avancar");
    const g = api.hubModosLer();
    ok(g.geral === "consolidar" && g.disc["Português"] === "avancar", "M10 o modo escolhido fica guardado (geral e por disciplina)");
    api.hubModoDefinir("Português", "geral");
    ok(!api.hubModosLer().disc["Português"], "M11 'como o geral' tira o modo proprio da disciplina");
  }

  /* ---- R (19.51.0): o aviso de ritmo — cenários, manter, outra meta e o pedido à IA ---- */
  {
    ok(api.hubLerHoras("10") === 600 && api.hubLerHoras("10h30") === 630 && api.hubLerHoras("7,5") === 450 && api.hubLerHoras("7:30") === 450 && api.hubLerHoras("abc") === 0,
      "R1 as horas digitadas sao lidas em varios formatos");
    const e = { id: "e1", nome: "Teste", progresso: {} };
    /* (19.223.0) o cenário conta as semanas a partir de HOJE DE VERDADE: a prova fixa (29/11/2026) chegou e passou — com
     * ela perto, as duas cargas cabiam tudo; passada, nenhuma cabia nada, e o R2 falhava sem nada ter mudado no app. A
     * prova a 30 dias de hoje, como o "dias: 30" já dizia. */
    const prova30 = (() => { const x = new Date(Date.now() + 30 * 86400000); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); })();
    const ctx = { e, r, s: { prova: prova30, dias: 30 }, cfg: r.cfg || {}, plano: api.montarPlano(r, Object.assign({}, base, { tempoRecente: so, modos: { geral: "auto", disc: {} } })) };
    const c1 = api.hubCenario(60, ctx), c25 = api.hubCenario(25 * 60, ctx);
    ok(c1 && c25 && c1.pend === c25.pend && c1.cabem < c25.cabem && c25.pesoPct >= c1.pesoPct, "R2 com menos horas cabem menos topicos: " + JSON.stringify([c1, c25]));
    api.hubRitmoRecusar(460);
    ok(api.hubRitmoRecusado(460) === true && api.hubRitmoRecusado(300) === false, "R3 'manter' cala o aviso, mas ele volta se o ritmo cair mais de 10%");
    api.hubMetaDefinir(600);
    ok(api.hubMetaMin() === 600, "R4 a meta propria fica guardada");
    api.hubMetaDefinir(0);
    ok(api.hubMetaMin() === 0, "R4b e sai com 'voltar as horas do edital'");
    const pr = api.hubRitmoPromptIA(ctx);
    ok(/Horas recomendadas: X h\/semana/.test(pr) && /Português/.test(pr) && /Tributário/.test(pr) && /cabem \d+ de \d+ tópicos/.test(pr) && /faltam 30 dias/.test(pr) && /deixar de fora/.test(pr) && /"Caber" = a primeira sessão/.test(pr) && /nada estudado ainda/.test(pr) && /SOMAR exatamente/.test(pr) && /não cadastradas no app/.test(pr),
      "R5 o pedido a IA traz contexto, disciplinas, cenarios, a pergunta e o formato da resposta");
    ok(api.hubDiscCurta("Noções de Direito Administrativo") === "Direito Administrativo" && api.hubDiscCurta("Português") === "Português", "R6 nomes curtos na faixa do equilibrio");
    ok(/DIRETRIZES/.test(pr) && /custo × benefício/.test(pr) && /não invente/.test(pr), "R7 o pedido a IA traz as diretrizes (realista, custo x beneficio, sem inventar)");
    api.hubMetaDefinir(600);
    ok(/meta escolhida por você: 10h/.test(api.hubRitmoDecisaoTexto()), "R8 o raio-X sabe explicar a meta propria: " + api.hubRitmoDecisaoTexto());
    api.hubMetaDefinir(0);
    api.hubRitmoRecusar(460);
    ok(/horas do edital mantidas por você até/.test(api.hubRitmoDecisaoTexto()), "R9 e o 'manter': " + api.hubRitmoDecisaoTexto());
    /* ---- IA: ler a resposta colada (19.52.0) ---- */
    const RESP = [
      "**Horas recomendadas: 12 h/semana**",
      "",
      "Divisão semanal:",
      "- Tributário: 5 h/semana — foco: questões",
      "- Português: 4h/semana — foco: estudo novo",
      "- Dir. Administrativo: 3 h/semana — foco: misto",
      "- Química: 1 h/semana — foco: revisão",
      "",
      "Deixar de fora:",
      "- Administrativo › Licitações",
      "",
      "Por quê:",
      "1. Tributário vale 42%.",
      "2. Português está zerado.",
    ].join("\n");
    const lido = api.hubIaLerResposta(RESP, ctx.plano);
    ok(lido.min === 720, "IA1 le as horas recomendadas (com negrito): " + lido.min);
    const dv = (d) => lido.divisao.find((x) => x.disc === d);
    ok(dv("Tributário") && dv("Tributário").modo === "consolidar" && dv("Português").modo === "avancar" && dv("Administrativo").modo === "equilibrado" && dv("Português").min === 240,
      "IA2 a divisao vira modo por disciplina pelo foco (questoes -> consolidar, estudo novo -> avancar, misto -> equilibrado): " + JSON.stringify(lido.divisao.map((x) => [x.disc, x.modo, x.min])));
    ok(lido.avisos.some((a) => /Química/.test(a)), "IA3 disciplina desconhecida vira aviso, nao invencao");
    ok(lido.fora.length === 1 && lido.fora[0].disc === "Administrativo" && lido.fora[0].itens.length === 1 && lido.fora[0].itens[0].nome === "Licitações", "IA4 'deixar de fora' por topico acha o topico certo");
    ok(lido.porque.length === 2, "IA5 o 'por que' vem como lista");
    const lz = api.hubIaLerResposta(["Horas recomendadas: 5 h/semana", "Divisão semanal:", "- Tributário: 5 h/semana — foco: questões", "- Português: 0 h/semana — foco: questões", "- Administrativo: 0 h/semana — foco: questões", "Deixar de fora:", "- Administrativo"].join("\n"), ctx.plano);
    const zp = lz.divisao.find((x) => x.disc === "Português"), za = lz.divisao.find((x) => x.disc === "Administrativo");
    ok(zp && zp.pausa && !zp.modo && za && za.pausa, "IA5b (19.53.0) 0h e pausa, nao modo: " + JSON.stringify(lz.divisao.map((x) => [x.disc, x.modo, x.pausa])));
    ok(lz.avisos.some((a) => /0h para Português/.test(a)) && !lz.avisos.some((a) => /0h para Noções|0h para Administrativo/.test(a)), "IA5c avisa so a disciplina com 0h que NAO esta em 'deixar de fora': " + lz.avisos.join(" | "));
    const ctx2 = { e, r: api.lerEdital(["# T | prova: 2026-11-29 | horas: 13", "@ A :: 5", "+ Tópico 1 :: 5", "+ Tópico 13 :: 4"].join("\n")), s: { prova: "2026-11-29", dias: 30 }, cfg: {} };
    ctx2.plano = api.montarPlano(ctx2.r, Object.assign({}, base, { tempoRecente: null }));
    const l2 = api.hubIaLerResposta(["Horas recomendadas: 5 h/semana", "Deixar de fora:", "- A › Tópico 13"].join("\n"), ctx2.plano);
    ok(l2.fora.length === 1 && l2.fora[0].itens.length === 1 && l2.fora[0].itens[0].nome === "Tópico 13", "IA4b 'Tópico 13' nao leva junto o 'Tópico 1'");
    ok(lido.avisos.some((a) => /soma 12h/.test(a)) === false && api.hubIaLerResposta(RESP.replace("12 h/semana", "20 h/semana"), ctx.plano).avisos.some((a) => /A divisão soma/.test(a)), "IA6 avisa quando a divisao nao soma as horas recomendadas");
    const sim = api.hubIaSimular(lido, ctx);
    ok(sim && sim.saem.some((x) => x.nome === "Licitações" && x.fora), "IA7 o painel mostra em vermelho o topico deixado de fora: " + JSON.stringify(sim && sim.saem.map((x) => x.nome)));
    const lic = sim.saem.find((x) => x.nome === "Licitações");
    ok(lic && lic.pctProva > 0 && sim.saiPct >= lic.pctProva && sim.saiForaPct === lic.pctProva, "IA7b cada topico que sai diz quanto vale da prova, e a soma do que fica de lado: " + JSON.stringify([lic && lic.pctProva, sim.saiPct, sim.saiForaPct]));
    ok(api.hubPct(12.34) === "12,3%", "IA7c percentual com virgula: " + api.hubPct(12.34));
    const pouco = api.hubIaSimular(api.hubIaLerResposta("Horas recomendadas: 1 h/semana", ctx.plano), ctx);
    const muito = api.hubIaSimular(api.hubIaLerResposta("Horas recomendadas: 40 h/semana", ctx.plano), ctx);
    ok(pouco && muito && pouco.depoisN <= muito.depoisN, "IA8 menos horas: cabem menos (o painel compara antes e depois)");
    /* ---- conferência do edital (19.54.0) ---- */
    ok(api.edConfPendencias(r, ctx.plano, "e1").join() === "corte,pesos,discursiva", "C1 sem blocos com minimo e com pesos 1-5: faltam corte e pesos");
    const rOk = api.lerEdital(["# T | prova: 2026-11-29 | horas: 10", "& Especificos | minimo: 50%", "@ A :: 10q", "+ x :: 5", "& Lógico | minimo: 40%", "@ B :: 5q", "+ y :: 5"].join("\n"));
    const pOk = api.montarPlano(rOk, Object.assign({}, base, { tempoRecente: null }));
    ok(pOk.fatiaExata && api.edConfPendencias(rOk, pOk, "e2").join() === "discursiva", "C2 com blocos com minimo e pesos do edital: nada pendente");
    api.edConfDispensar("e1", "pesos");
    ok(api.edConfPendencias(r, ctx.plano, "e1").join() === "corte,discursiva", "C3 'o edital nao informa' tira so aquele item, so naquele edital");
    const cx = api.edConferenciaEdital(r, ctx.plano, "e1");
    ok(cx && /Pontos de corte/.test(cx.textContent) && /& Conhecimentos Específicos | minimo: 50%/.test(cx.textContent) && /Tributário/.test(cx.textContent), "C4 a lista explica e traz o exemplo com as disciplinas do edital");
    ok(/ESTIMADOS/.test(api.hubRitmoPromptIA(ctx)), "C5 o pedido a IA diz que os pesos sao estimados");
    const rel2 = api.plRelatorio(p1, r, [], [], { concurso: "Teste" });
    ok(/ritmo: horas do edital mantidas/.test(rel2), "R10 o raio-X traz a decisao de ritmo");
  }

  /* textos */
  ["hub_ritmo_tit", "hub_ritmo_cenarios", "hub_ritmo_manter", "hub_ritmo_outra", "hub_ritmo_ia", "hub_meta_pergunta", "hub_meta_conf", "hub_equil_rot2", "hub_equil_item2", "hub_equil_explica", "hub_ia_cab", "hub_ia_pergunta", "hub_ia_formato", "hub_ia_copiado", "hub_modo_rot", "hub_modo_auto", "hub_modo_avancar", "hub_modo_equilibrado", "hub_modo_consolidar", "hub_modo_tip_avancar", "hub_modo_tip_equilibrado", "hub_modo_tip_consolidar", "hub_modo_por_disc", "hub_modo_como_geral", "hub_modo_auto_d", "hub_modo_faixa_avancar", "hub_modo_faixa_equilibrado", "hub_modo_faixa_consolidar", "hub_modo_selo_rev", "hub_modo_selo_curta", "hub_ritmo_aviso", "hub_ritmo_usar", "hub_ritmo_usando", "hub_ritmo_voltar", "hub_ritmo_tip", "hub_equil_rot", "hub_equil_item", "hub_equil_tip", "hub_atraso_sinal", "hub_atraso_tip"].forEach((k) => {
    ["pt", "en"].forEach((lg) => { api.setLanguage(lg); ok(api.t(k) && api.t(k) !== k, "I1 falta " + k + " em " + lg); });
  });
  api.setLanguage("pt");

  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };
