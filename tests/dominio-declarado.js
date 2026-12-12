/* =====================================================================
 * DOMÍNIO DECLARADO (19.265.0) — "já domino este tópico", com o motivo
 *
 * O QUE PRECISA SER VERDADE:
 *  1. a evidência: as últimas tentativas do tópico, o acerto (chute vale 1/4) e se há BASE para o motivo "acertos"
 *     (amostra mínima e acerto no corte seguro);
 *  2. a marca { e: "feito", dom } conta como estudado e nasce com o espaçamento de quem já revisou: revisão em 60 dias
 *     (não em 3) — no tópico sem ramos e no tópico com ramos (que a herdam);
 *  3. a janela: o botão no registro, a evidência, o motivo "acertos" desligado sem base, o aviso quando o acerto contradiz;
 *     confirmar grava no edital, no diário (zero minutos) e na autoavaliação, fecha o registro e tem desfazer;
 *  4. a queda: depois da declaração, amostra mínima com acerto abaixo do corte de risco → aviso acima da agenda;
 *     "manter" cala até virem questões novas; "reabrir" tira a marca e o tópico volta à fila.
 * ===================================================================== */
const { rodar, diasAtras } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const NL = String.fromCharCode(10);
  const J = (x) => JSON.stringify(x);
  const tent = (dia, n, certas, hora0) => Array.from({ length: n }, (x, k) => ({ q: dia + "T" + String((hora0 || 10) + Math.floor(k / 60)).padStart(2, "0") + ":" + String(k % 60).padStart(2, "0") + ":00Z", resp: 0, acertou: k < certas }));

  /* ---- 1: a evidência e a marca (puras) ---- */
  {
    const { api: a } = rodar();
    const v0 = a.edDomEvidencia([], null);
    ok(v0.n === 0 && v0.pct === null && !v0.valido && !v0.base, "D1 sem questões: sem acerto e sem base");
    const v1 = a.edDomEvidencia(tent("2026-12-01", 4, 4), null);
    ok(v1.n === 4 && v1.pct === 100 && !v1.valido && !v1.base, "D1a 4 de 4: pouco para medir (mínimo 5), sem base");
    const v2 = a.edDomEvidencia(tent("2026-12-01", 10, 8), null);
    ok(v2.n === 10 && v2.pct === 80 && v2.valido && v2.base, "D1b 8 de 10 (80%): há base para 'meus acertos'");
    const v3 = a.edDomEvidencia(tent("2026-12-01", 10, 7), null);
    ok(v3.pct === 70 && v3.valido && !v3.base, "D1c 70%: medido, mas abaixo do corte seguro (75)");
    const velhas = tent("2026-11-01", 20, 0), novas = tent("2026-12-01", 10, 10);
    ok(a.edDomEvidencia(velhas.concat(novas), null).pct === 100 && a.edDomEvidencia(novas.concat(velhas), null).pct === 100, "D1d vale a janela das 10 mais RECENTES (pela data, não pela ordem)");
    const chutes = tent("2026-12-01", 10, 10).map((x) => Object.assign({}, x, { chute: true }));
    ok(a.edDomEvidencia(chutes, null).pct === 25 && !a.edDomEvidencia(chutes, null).base, "D1e acerto no chute vale 1/4: 10 chutes certos = 25%");
    ok(a.edDomEvidencia(tent("2026-12-01", 10, 8), { acertoSeguro: 85 }).base === false, "D1f o corte seguro do Domínio (ajustável) vale aqui");
    ok(J(a.edDomMarca("previo", "2026-12-12", null)) === J({ e: "feito", d: "2026-12-12", dom: "previo" }), "D1g a marca: feito, a data e o motivo");
    ok(a.edDomMarca("acertos", "2026-12-12", v3).dom === "previo" && a.edDomMarca("acertos", "2026-12-12", v2).dom === "acertos" && a.edDomMarca("x", "2026-12-12", v2).dom === "previo",
      "D1h 'acertos' sem base vira 'previo'; motivo desconhecido também");
    const mk = a.edDomMarca("acertos", "2026-12-12", v2);
    ok(mk.dq === 10 && mk.dp === 80, "D1i a marca guarda a evidência da hora (questões e %)");
  }

  /* ---- 2: o espaçamento e o plano ---- */
  {
    const { api: a } = rodar();
    ok(a.edNRevDaMarca({ e: "feito", d: "2026-12-01", dom: "previo" }) === a.ED_DOM_NREV && a.edNRevDaMarca({ e: "feito", d: "2026-12-01" }) === 0, "D2 domínio vale ED_DOM_NREV revisões; feito comum, 0");
    ok(a.edIntervaloRevisao(a.ED_DOM_NREV, "media") === 60 && a.edIntervaloRevisao(a.ED_DOM_NREV, "alta") === 30, "D2a revisão do domínio: 60 dias (30 se difícil)");
    ok(!a.edRevisaoVenceu("feito", 59, 3, "media") && a.edRevisaoVenceu("feito", 60, 3, "media") && a.edRevisaoVenceu("feito", 7, 0, "media") && !a.edRevisaoVenceu("feito", 6, 0, "media"),
      "D2b o domínio vence em 60 dias; o feito comum continua vencendo em 7");
    const ED = ["# X | prova: 2027-06-01 | horas: 20", "@ Direito :: 5", "+ Atos administrativos :: 5", "+ Licitações :: 5", "++ Modalidades :: 3", "++ Fases :: 3", "+ Controle :: 3"].join(NL);
    const feitos = { "direito›atos administrativos": { e: "feito", d: diasAtras(10), dom: "previo" }, "direito›licitações": { e: "feito", d: diasAtras(61), dom: "acertos" } };
    const p = a.montarPlano(a.lerEdital(ED), { horas: 20, prova: "2027-06-01", feitos });
    const atos = p.itens.find((i) => i.nome === "Atos administrativos"), lic = p.itens.find((i) => i.nome === "Licitações");
    ok(atos.feito && !atos.venceu && atos.dominio === "previo", "D2c o tópico dominado há 10 dias: estudado, revisão não venceu: " + J({ f: atos.feito, v: atos.venceu, d: atos.dominio }));
    ok(lic.feito && lic.dominio === "acertos" && lic.ramos.every((r) => r.feito && r.marcaHerdada && r.dominio === "acertos") && lic.venceu === true && lic.ramosVencidos === 0,
      "D2d o tópico com ramos: os ramos herdam o domínio; há 61 dias, a revisão do TÓPICO venceu (não a de cada ramo): " + J(lic.ramos.map((r) => ({ f: r.feito, v: r.venceu }))));
    ok(!p.fila.some((i) => i.nome === "Atos administrativos" && !i.ehRevisao), "D2e o tópico dominado não está na fila de ESTUDO");
  }

  /* ---- 3 e 4: a janela, a gravação, o desfazer, a queda ---- */
  const TX = ["# T | prova: 2027-06-01 | horas: 12", "@ Direito Financeiro :: 5", "+ Restos a pagar :: 5", "+ Despesa :: 4", "++ Empenho :: 3", "++ Liquidação :: 3"].join(NL);
  const RA = "direito financeiro›restos a pagar";
  const montar = (banco) => {
    const { api } = rodar();
    api.matIniciar(); api.edIniciar();
    const ed = api.edCriar("T", TX);
    api.hubAbrirEdital(ed.id);
    api.$("edProva").value = "2027-06-01";
    if (banco) api.qsBancoPor(banco);
    api.edRender();
    const item = () => api.montarPlano(api.lerEdital(TX), { horas: 12, prova: "2027-06-01", feitos: api.edProgressoAtual() }).itens.find((i) => i.nome === "Restos a pagar");
    return { api, ed, item };
  };
  {
    const { api: a, item } = montar(null);
    a.abrirRegistro(item());
    ok(a.$("btnRegDominio").hidden === false && a.$("btnRegDominio").textContent === a.t("ed_reg_dominio"), "D3 o registro oferece 'Já domino este tópico'");
    a.$("btnRegDominio").onclick();
    ok(a.$("dlgDomDeclarar").open === true && a.$("domDecTit").textContent === a.t("ed_dom_tit", { t: "Restos a pagar" }), "D3a a janela abre com o nome do tópico");
    const evs = a.$("domDecEvid").children.map((x) => x.textContent);
    ok(evs.indexOf(a.t("ed_dom_ev_nunca")) >= 0 && evs.indexOf(a.t("ed_dom_ev_sem_q")) >= 0, "D3b a evidência diz o que o app sabe (nada, aqui): " + J(evs));
    ok(a.$("domDecAcertos").disabled === true && a.$("domDecPrevio").checked === true && /desligado/.test(a.$("domDecAcertosLin").className)
      && a.$("domDecAcertosDica").textContent === a.t("ed_dom_m_acertos_sem", { m: 5, s: 75 }), "D3c sem base: 'meus acertos' desligado, e diz o que falta");
    ok(a.$("domDecContra").hidden === true && a.$("domDecEfeito").textContent === a.t("ed_dom_efeito", { d: 60, r: 60 }), "D3d o efeito dito antes: revisão em 60 dias e o aviso abaixo de 60%");
    const diarioAntes = a.edDiarioAtual().length;
    a.$("btnDomDecOk").onclick();
    const m = a.edProgressoAtual()[RA];
    ok(m && m.e === "feito" && m.dom === "previo" && m.d === a.hojeISO(), "D3e confirmar grava a marca de domínio no edital: " + J(m));
    const dz = a.edDiarioAtual()[a.edDiarioAtual().length - 1];
    ok(a.edDiarioAtual().length === diarioAntes + 1 && dz.c === RA && dz.a === "feito" && dz.m === 0 && J(dz.f) === J(["dominio"]) && dz.dom === "previo",
      "D3f o diário guarda o registro: zero minutos, forma 'domínio declarado': " + J(dz));
    ok(a.difDe("Direito Financeiro", "Restos a pagar").nivel === "baixa", "D3g a autoavaliação vira 'domino'");
    ok(a.$("dlgDomDeclarar").open === false && a.$("dlgRegistro").open === false, "D3h fecha a janela e o registro");
    ok(a.$("toast").textContent.indexOf(a.t("ed_dom_ok", { t: "Restos a pagar", d: 60 })) >= 0, "D3i o aviso diz o que houve e quando volta: " + a.$("toast").textContent);
    ok(a.t("ed_forma_dominio") === "Domínio declarado", "D3j a forma tem nome no diário");
    ok(a.edHistoricoTexto({ estudoD: a.hojeISO(), ultD: a.hojeISO(), formas: ["dominio"], dias: 0 }, 0, 0) === a.t("ed_hist_dominio", { d: a.hojeISO().slice(8, 10) + "/" + a.hojeISO().slice(5, 7) }) + " (" + a.t("ed_ult_hoje") + ")",
      "D3j2 a linha do histórico diz 'domínio declarado', não 'estudado com domínio declarado'");
    a.abrirRegistro(item());
    ok(a.$("btnRegDominio").hidden === true, "D3k tópico já dominado: o botão some");
    a.$("dlgRegistro").close();
    /* desfazer */
    a.edDomDesfazer(item(), null, null);
    ok(!a.edProgressoAtual()[RA] && a.edDiarioAtual().length === diarioAntes && !a.difDe("Direito Financeiro", "Restos a pagar").nivel, "D3l desfazer: a marca, o registro e a autoavaliação voltam ao que eram");
  }
  {
    /* com base: 9 de 10 */
    const { api: a, item } = montar([{ chave: RA, disciplina: "Direito Financeiro", tentativas: tent(diasAtras(3), 10, 9) }]);
    a.edDomAbrir(item());
    ok(a.$("domDecAcertos").disabled === false && a.$("domDecAcertos").checked === true && a.$("domDecAcertosDica").textContent === a.t("ed_dom_m_acertos_ok", { n: 10, pct: 90 }),
      "D3m com base (9 de 10): 'meus acertos' ligado e já escolhido");
    ok(a.$("domDecEvid").children.some((x) => x.textContent === a.t("ed_dom_ev_q", { n: 10, pct: 90 }) && x.className === "dom-dec-ok"), "D3n a evidência mostra o acerto, em verde");
    a.edDomConfirmar();
    const m = a.edProgressoAtual()[RA];
    ok(m.dom === "acertos" && m.dq === 10 && m.dp === 90, "D3o grava o motivo 'acertos' com a evidência: " + J(m));
  }
  {
    /* o acerto contradiz: 3 de 10 */
    const { api: a, item } = montar([{ chave: RA, disciplina: "Direito Financeiro", tentativas: tent(diasAtras(3), 10, 3) }]);
    a.edDomAbrir(item());
    ok(a.$("domDecContra").hidden === false && a.$("domDecContra").textContent === a.t("ed_dom_contra", { pct: 30, r: 60 }), "D3p acerto de 30%: a janela avisa (sem impedir)");
    ok(a.$("domDecAcertos").disabled === true, "D3q e 'meus acertos' fica desligado");
  }
  {
    /* a queda */
    const { api: a, item } = montar(null);
    a.edDomDeclarar(item(), "previo", null);
    const hoje = a.hojeISO();
    ok(a.edDomAlertas().length === 0 && a.$("edDomAlerta").hidden === true, "D4 sem questões depois: sem aviso");
    const antes = tent(diasAtras(5), 10, 0);
    a.qsBancoPor([{ chave: RA, disciplina: "Direito Financeiro", tentativas: antes.concat(tent(hoje, 4, 0, 12)) }]);
    ok(a.edDomAlertas().length === 0, "D4a erros de ANTES da declaração não contam; 4 depois é pouco (mínimo 5)");
    a.qsBancoPor([{ chave: RA, disciplina: "Direito Financeiro", tentativas: antes.concat(tent(hoje, 6, 2, 12)) }]);
    const al = a.edDomAlertas();
    ok(al.length === 1 && al[0].nome === "Restos a pagar" && al[0].q.n === 6 && al[0].q.erradas === 4 && al[0].q.pct === 33, "D4b 2 de 6 depois: aviso, com o nome do edital: " + J(al.map((x) => x.q)));
    a.edDomAlertaPintar();
    ok(a.$("edDomAlerta").hidden === false && a.$("edDomAlerta").textContent.indexOf(a.t("ed_dom_queda", { t: "Restos a pagar", d: hoje.slice(8, 10) + "/" + hoje.slice(5, 7), e: 4, n: 6, pct: 33 })) >= 0,
      "D4c o aviso aparece acima da agenda com o número: " + a.$("edDomAlerta").textContent);
    a.qsBancoPor([{ chave: RA, disciplina: "Direito Financeiro", tentativas: antes.concat(tent(hoje, 6, 4, 12)) }]);
    ok(a.edDomAlertas().length === 0, "D4d 4 de 6 (67%): acima do corte de risco, sem aviso");
    a.qsBancoPor([{ chave: RA, disciplina: "Direito Financeiro", tentativas: antes.concat(tent(hoje, 6, 2, 12)) }]);
    a.edDomManter(a.edDomAlertas()[0]);
    ok(a.edProgressoAtual()[RA].ok && a.edDomAlertas().length === 0 && a.edProgressoAtual()[RA].dom === "previo", "D4e manter: o aviso cala, o domínio fica");
    a.qsBancoPor([{ chave: RA, disciplina: "Direito Financeiro", tentativas: antes.concat(tent(hoje, 6, 2, 12), tent(hoje, 5, 1, 20)) }]);
    ok(a.edDomAlertas().length === 1 && a.edDomAlertas()[0].q.n === 5, "D4f questões novas, de novo abaixo do corte: o aviso volta (contando só as novas)");
    const d0 = a.edDiarioAtual().length;
    a.edDomReabrir(a.edDomAlertas()[0]);
    const dz = a.edDiarioAtual()[a.edDiarioAtual().length - 1];
    ok(!a.edProgressoAtual()[RA] && a.edDomAlertas().length === 0 && a.$("edDomAlerta").hidden === true, "D4g reabrir: a marca sai e o aviso some");
    ok(a.edDiarioAtual().length === d0 + 1 && dz.a === "pendente" && dz.dom === "reaberto" && dz.m === 0, "D4h o diário registra a reabertura: " + J(dz));
    ok(!item().feito && a.difDe("Direito Financeiro", "Restos a pagar").nivel === "", "D4i o tópico volta a pendente, sem o 'domino'");
  }
  {
    /* tópico com ramos: os ramos com marca própria ficam ao reabrir */
    const { api: a } = montar(null);
    const DS = "direito financeiro›despesa";
    a.edProgressoAtual()[DS + "›#empenho"] = { e: "feito", d: diasAtras(20) };
    const it = a.montarPlano(a.lerEdital(TX), { horas: 12, prova: "2027-06-01", feitos: a.edProgressoAtual() }).itens.find((i) => i.nome === "Despesa");
    a.edDomAbrir(it);
    ok(a.$("domDecEvid").children.some((x) => x.textContent === a.t("ed_dom_ev_ramos", { f: 1, n: 2 })), "D5 a evidência conta os ramos estudados");
    a.edDomConfirmar();
    const it2 = a.montarPlano(a.lerEdital(TX), { horas: 12, prova: "2027-06-01", feitos: a.edProgressoAtual() }).itens.find((i) => i.nome === "Despesa");
    ok(it2.feito && it2.dominio === "previo" && it2.ramos.find((r) => r.id === "liquidacao").marcaHerdada, "D5a o tópico com ramos fica coberto (o ramo pendente herda)");
    a.edDomReabrir({ edId: a.edAberto().id, chave: DS, disciplina: "Direito Financeiro", nome: "Despesa", marca: a.edProgressoAtual()[DS], q: { n: 5, certas: 1, erradas: 4 } });
    ok(!a.edProgressoAtual()[DS] && a.edProgressoAtual()[DS + "›#empenho"].e === "feito", "D5b reabrir tira só a marca do tópico: o ramo estudado à parte continua");
  }
  {
    const html = require("fs").readFileSync(require("path").join(__dirname, "..", "docs", "index.html"), "utf8");
    ok(["reg-dom-btn", "dom-dec-evid", "dom-dec-contra", "dom-dec-motivos", "dom-dec-op", "dom-dec-ok", "dom-dec-erro", "dom-dec-atencao", "dom-dec-neutro", "dom-dec-efeito", "ed-dom-alerta", "ed-dom-al-lin"].every((c) => html.indexOf("." + c + "{") >= 0 || html.indexOf("." + c + " ") >= 0)
      && /dialog\.ui-modal\.dom-dec-dlg\{/.test(html), "D6 cada classe nova tem regra de CSS (e a largura da janela vence a do ui-modal)");
    const { api: a } = rodar();
    a.setLanguage("en");
    ok(a.t("ed_reg_dominio") !== "ed_reg_dominio" && /mastered/.test(a.t("ed_dom_ok", { t: "X", d: 60 })), "D6a os textos existem em inglês");
    a.setLanguage("pt");
  }
  return falhas;
}

module.exports = { testes };
