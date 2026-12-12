/* =====================================================================
 * RAMOS COMO LISTA DE CHECAGEM (19.266.0)
 *
 * O QUE PRECISA SER VERDADE:
 *  1. o tópico tem UMA marca, UMA revisão e UM tempo; o ramo é só "visto" ou não (marca própria de estudo);
 *  2. quem diz se o tópico está estudado é a pessoa, no registro ("Terminou o tópico?"); "ainda não" fica guardado
 *     (marca "andamento") e vale mais que a lista completa;
 *  3. o que já existia não se perde: tópico antigo com todos os ramos marcados continua estudado; a primeira revisão
 *     grava a marca do tópico, e daí em diante é ela que conta;
 *  4. a agenda conta os ramos vistos e diz por onde seguir; a ficha do tópico mostra ✓ nos vistos, conta-os no rótulo da
 *     coluna e o "próximo ramo" vai primeiro aos não vistos;
 *  5. o espelho em outro edital leva a marca do TÓPICO quando ele ganhou marca (terminou ou revisão).
 * ===================================================================== */
const { rodar, diasAtras } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const NL = String.fromCharCode(10);
  const J = (x) => JSON.stringify(x);
  const TX = ["# T | prova: 2027-06-01 | horas: 12", "@ Direito :: 5", "+ Licitações :: 5", "++ Modalidades :: 5", "++ Fases :: 3", "++ Contratos :: 3", "+ Controle :: 3"].join(NL);
  const CH = "direito›licitações";
  const K = (id) => CH + "›#" + id;
  const montar = () => {
    const { api } = rodar();
    api.matIniciar(); api.edIniciar();
    const ed = api.edCriar("T", TX);
    api.hubAbrirEdital(ed.id);
    api.$("edProva").value = "2027-06-01";
    api.edRender();
    const item = () => api.montarPlano(api.lerEdital(TX), { horas: 12, prova: "2027-06-01", feitos: api.edProgressoAtual() }).itens.find((i) => i.nome === "Licitações");
    return { a: api, ed, item };
  };
  const plano = (a, feitos) => a.montarPlano(a.lerEdital(TX), { horas: 12, prova: "2027-06-01", feitos }).itens.find((i) => i.nome === "Licitações");

  /* ---- 1 e 3: o modelo ---- */
  {
    const { api: a } = rodar();
    const p0 = plano(a, {});
    ok(p0.feito === false && p0.ramosVistos === 0 && p0.ramosAtivos === 3 && p0.parcial === false && p0.sessao.length >= 1, "L1 nada visto: pendente, 0 de 3, com 'por onde seguir'");
    const p1 = plano(a, { [K("modalidades")]: { e: "feito", d: diasAtras(100) } });
    ok(p1.feito === false && p1.parcial === true && p1.ramosVistos === 1 && p1.venceu === false && p1.ramos.every((r) => r.venceu === false), "L1a um ramo visto há 100 dias: o tópico segue pendente e NADA vence (ramo não tem revisão própria)");
    ok(p1.minutos < p1.minutosTotal && p1.minutosTotal === p0.minutosTotal, "L1b o tempo do tópico é um só (minutosTotal), e o plano reserva o que falta ver");
    const p2 = plano(a, { [CH]: { e: "feito", d: diasAtras(2) } });
    ok(p2.feito === true && p2.ramosMarcaTopico === true && p2.ramosVistos === 0 && p2.ramos.every((r) => r.marcaHerdada && r.feito && !r.visto) && p2.sessao.length === 0, "L1c a marca do tópico manda: estudado, ramos cobertos (não vistos), sem 'por onde seguir'");
    const p3 = plano(a, { [CH]: { e: "feito", d: diasAtras(10) } });
    ok(p3.venceu === true && p3.ehRevisao === true && p3.ramosVencidos === 0, "L1d a revisão vence pelo TÓPICO (estudado há 10 dias, 1º degrau de 7)");
    const ant = {}; ["modalidades", "fases", "contratos"].forEach((id) => { ant[K(id)] = { e: "feito", d: diasAtras(30) }; });
    const p4 = plano(a, ant);
    ok(p4.feito === true && p4.ramosMarcaTopico === false && p4.venceu === true, "L1e tópico ANTIGO (todos os ramos marcados, sem marca do tópico): continua estudado, e a revisão venceu");
    const pr = JSON.parse(J(ant)); a.edRamosRegistrar(pr, p4, "revisado", diasAtras(0));
    const p5 = plano(a, pr);
    ok(pr[CH].e === "revisado" && p5.ramosMarcaTopico === true && p5.revisado === true && p5.venceu === false, "L1f a primeira revisão grava a marca do tópico; daí em diante é ela que conta");
    const pa = {}; ["modalidades", "fases", "contratos"].forEach((id) => { pa[K(id)] = { e: "feito", d: diasAtras(1) }; }); pa[CH] = { e: "andamento", d: diasAtras(1) };
    const p6 = plano(a, pa);
    ok(p6.feito === false && p6.ramosVistos === 3 && p6.minutos > 0 && p6.ramos.every((r) => !r.marcaHerdada), "L1g 'andamento' (você disse 'ainda não') vale mais que a lista completa: pendente, com tempo mínimo");
    const pd = { [CH]: { e: "feito", d: diasAtras(5), dom: "previo" } };
    ok(plano(a, pd).dominio === "previo" && plano(a, pd).venceu === false, "L1h o domínio declarado (19.265.0) segue valendo no tópico com ramos (revisão em 60 dias)");
  }

  /* ---- 2: o registro ---- */
  {
    const { a, item } = montar();
    a.abrirRegistro(item());
    ok(a.$("regTerminouLin").hidden === false && a.$("btnRegTermNao").getAttribute("aria-pressed") === "true", "L2 registro de tópico com ramos pendente: pergunta 'Terminou o tópico?' (sugestão: ainda não)");
    ok(a.$("btnRegTermSim").textContent === a.t("ed_reg_term_sim") && a.$("btnRegTermNao").textContent === a.t("ed_reg_term_nao"), "L2a os botões têm texto");
    a.$("btnRegTermSim").onclick();
    a.confirmarRegistroTeste("feito");
    ok(a.edProgressoAtual()[CH].e === "feito" && item().feito === true && item().ramosVistos === 1, "L2b 'Sim, terminei' com 1 de 3 ramos marcados: o tópico fica estudado");
    const dz = a.edDiario[a.edDiario.length - 1];
    ok(dz.a === "feito" && (dz.rm || []).some((x) => x.id === "_topo") && (dz.rm || []).some((x) => x.id === "modalidades"), "L2c o diário guarda o ramo visto e a marca de antes do tópico (desfazer)");
    a.apagarDoDiario(a.edDiario.length - 1);
    ok(!a.edProgressoAtual()[CH] && !a.edProgressoAtual()[K("modalidades")] && item().feito === false, "L2d desfazer devolve o tópico e o ramo como estavam");
    /* ainda não: o aviso e a linha da agenda */
    a.abrirRegistro(item());
    a.$("btnRegTermNao").onclick();
    a.$("regMinutos").value = 40;
    a.confirmarRegistroTeste("feito");
    ok(a.edProgressoAtual()[CH].e === "andamento" && /continua na fila: 1 de 3 ramos vistos/.test(a.$("toast").textContent), "L2e 'ainda não': grava o andamento e o aviso diz que o tópico segue na fila: " + a.$("toast").textContent);
    const res = (it) => { const acc = []; const v = (e) => { Array.from(e.children || []).forEach((f) => { if (/ed-ramos-resumo/.test(f.className || "")) acc.push(f); v(f); }); }; v(a.edRamosNaLinha(it)); return acc[0] ? acc[0].textContent.replace(/ [▾▴]$/, "") : ""; };
    /* (19.270.0) um nome só: o primeiro da ordem única */
    const prox = item().ramos.find((r) => r.id === item().ramosOrdem[0]).nome;
    ok(res(item()).indexOf(a.t("ed_ramos_siga", { f: 1, n: 3, p: prox })) === 0, "L2f a linha da agenda conta os vistos e diz por onde seguir: " + res(item()));
    const tudo = {}; ["modalidades", "fases", "contratos"].forEach((id) => { tudo[K(id)] = { e: "feito", d: diasAtras(1) }; }); tudo[CH] = { e: "andamento", d: diasAtras(1) };
    a.edProgressoPor(tudo);
    ok(res(item()) === a.t("ed_ramos_todos_vistos", { n: 3 }), "L2g todos vistos e 'ainda não': a linha diz que só falta dar o tópico por terminado: " + res(item()));
    a.abrirRegistro(item());
    ok(a.$("regTerminouLin").hidden === false && a.$("btnRegTermSim").getAttribute("aria-pressed") === "true", "L2h com todos os ramos vistos, a sugestão vira 'sim'");
    a.confirmarRegistroTeste("feito");
    ok(a.edProgressoAtual()[CH].e === "feito" && item().feito === true, "L2i e confirmar dá o tópico por estudado");
    /* revisão: do tópico, sem lista */
    a.edProgressoPor({ [CH]: { e: "feito", d: diasAtras(20) } });
    a.abrirRegistro(item());
    ok(a.regTipoAtual() === "revisado" && a.$("regRamosBloco").hidden === true && a.$("regTerminouLin").hidden === true && a.$("regTrilha").hidden === true, "L2j revisão vencida: registro de REVISÃO do tópico, sem lista de ramos nem pergunta");
    a.confirmarRegistroTeste("revisado");
    ok(a.edProgressoAtual()[CH].e === "revisado" && Object.keys(a.edProgressoAtual()).length === 1, "L2k a revisão marca só o tópico");
  }

  /* ---- 4: a ficha do tópico ---- */
  {
    const { a, ed, item } = montar();
    a.edProgressoPor({ [K("modalidades")]: { e: "feito", d: diasAtras(3) } });
    a.edAbrirFicha("Direito", "Licitações", { ramos: item().ramos, item: item(), editalId: ed.id });
    const esc = () => Array.from(a.$("matFichaEscopo").children || []);
    ok(a.$("matFichaEscopo").getAttribute("data-rot") === a.t("mat_ficha_col_ramos_vistos", { f: 1, n: 3 }), "L4 o rótulo da coluna conta os vistos: " + a.$("matFichaEscopo").getAttribute("data-rot"));
    const bM = esc().find((b) => /Modalidades/.test(b.textContent)), bF = esc().find((b) => /Fases/.test(b.textContent));
    ok(bM && /(^| )visto( |$)/.test(bM.className) && Array.from(bM.children).some((c) => c.className === "mat-ficha-visto" && c.textContent === "✓") && /visto/.test(bM.title), "L4a o ramo visto leva ✓ (e o balão diz)");
    ok(bF && !/(^| )visto( |$)/.test(bF.className) && !Array.from(bF.children).some((c) => c.className === "mat-ficha-visto"), "L4b o não visto, sem ✓");
    const prox = a.matFichaProximoRamo({ chave: CH, disciplina: "Direito", topico: "Licitações" }, item().ramos, "", ed.id, false);
    ok(prox && prox.id !== "modalidades", "L4c o próximo ramo vai primeiro aos NÃO vistos (Modalidades, peso 5, já foi visto): " + (prox && prox.nome));
    const vis = a.matFichaVistos({ chave: CH }, item().ramos, ed.id, null);
    ok(vis.has("modalidades") && vis.size === 1, "L4d os vistos vêm do progresso do edital (o item guardado pela ficha fica velho depois de um registro)");
    a.$("dlgMatFicha").close && a.$("dlgMatFicha").close();
    const html = require("fs").readFileSync(require("path").join(__dirname, "..", "docs", "index.html"), "utf8");
    ok([".mat-ficha-visto{", ".reg-terminou{", ".reg-terminou-bts{", ".reg-terminou-eco{"].every((c) => html.indexOf(c) >= 0) && /id="regTerminouLin"/.test(html) && /id="btnRegTermSim"/.test(html), "L4e as classes novas têm regra de CSS e a pergunta está na janela");
  }

  /* ---- 5: o espelho leva a marca do tópico ---- */
  {
    const { api: a } = rodar();
    const dest = { chave: "x›y", ramos: ["modalidades"] };
    const pT = {}; a.edEspelharMarcas(pT, dest, "feito", [], "2026-12-12", "orig");
    ok(pT["x›y"] && pT["x›y"].e === "feito", "L5 sem ids de ramo (o tópico ganhou marca), o espelho grava a marca do TÓPICO");
    const pR = {}; a.edEspelharMarcas(pR, dest, "feito", ["modalidades"], "2026-12-12", "orig");
    ok(pR["x›y›#modalidades"] && !pR["x›y"], "L5a com ramos vistos e o tópico sem marca, o espelho leva só os ramos");
  }

  /* ---- 6 (19.267.0): o Domínio lê o ramo como item da lista; a revisão é do tópico ---- */
  {
    const { api: a } = rodar();
    const ent = (feitos) => {
      const it = plano(a, feitos);
      return { it, e: a.domEntradas({}, { itens: [it] }, [], [], {}).estudo };
    };
    const ck = a.matChaveViva("Direito", "Licitações");
    const v1 = ent({ [CH]: { e: "feito", d: diasAtras(20) } });
    const rm = v1.e[ck + "›#modalidades"], rf = v1.e[ck + "›#fases"];
    ok(v1.it.venceu === true && rm && rm.venceu === true && rf.venceu === true && rm.estado === "estudado" && rm.herdado === true,
      "L7 tópico com a revisão vencida: no Domínio, os ramos vencem junto (antes ficavam 'em dia' para sempre): " + JSON.stringify(rm));
    const v2 = ent({ [K("modalidades")]: { e: "feito", d: diasAtras(100) } });
    const m2 = v2.e[ck + "›#modalidades"], f2 = v2.e[ck + "›#fases"];
    ok(m2.estado === "estudado" && m2.venceu === false && m2.herdado === false && f2.estado === "nunca",
      "L7a ramo visto e tópico por terminar: o ramo conta como estudado, sem revisão própria; o não visto é 'nunca'");
    const v3 = ent({ [K("modalidades")]: { e: "feito", d: diasAtras(100) }, [CH]: { e: "revisado", d: diasAtras(1), n: 1 } });
    const m3 = v3.e[ck + "›#modalidades"];
    ok(m3.estado === "revisado" && m3.dias === 1 && m3.venceu === false && m3.herdado === false,
      "L7b com o tópico revisado, o ramo visto há 100 dias vale a revisão do tópico (dias 1, em dia): " + JSON.stringify(m3));
    const pu = ent({ [K("contratos")]: { e: "pulado", d: diasAtras(1) }, [CH]: { e: "feito", d: diasAtras(1) } });
    ok(pu.e[ck + "›#contratos"].pulado === true, "L7c o ramo pulado continua de fora no Domínio");
  }

  /* ---- textos ---- */
  {
    const { api: a } = rodar();
    const chaves = ["ed_reg_term_perg", "ed_reg_term_tip", "ed_reg_term_sim", "ed_reg_term_nao", "ed_reg_term_sim_eco", "ed_reg_term_nao_eco", "ed_reg_term_sugerido", "ed_reg_parcial_ok", "ed_ramos_todos_vistos", "ed_ramo_herdado_curto", "ed_topico_estudado", "mat_ficha_col_ramos_vistos", "mat_ficha_ramo_visto", "mat_ficha_registrar_ramo_tip"];
    a.setLanguage("en");
    const semEn = chaves.filter((k) => a.t(k) === k);
    a.setLanguage("pt");
    const semPt = chaves.filter((k) => a.t(k) === k);
    ok(!semEn.length && !semPt.length, "L6 os textos novos existem em português e inglês: " + semPt.concat(semEn));
  }
  return falhas;
}

module.exports = { testes };
