/* =====================================================================
 * AS TRÊS PORTAS DO EDITAL (19.216.0)
 *
 * O Domínio e o Painel moravam atrás de um botão no topo, de um atalho na aba Diagnóstico e do cabeçalho um do outro:
 * a agenda era o único caminho à vista. Agora, no alto da aba do edital, três portas do mesmo tamanho — a trilha (a
 * agenda da semana), os pontos fracos (o Domínio, na fila do que reforçar) e o panorama (o Painel) — cada uma com o
 * seu resumo. Estudar fora da trilha passa a ser dito na trilha e no Domínio.
 *
 * O QUE PRECISA SER VERDADE:
 *  P1. as portas existem, com CSS, e o botão do Painel, o atalho do Diagnóstico e o termômetro solto saíram de vista;
 *  P2. com um edital aberto, as portas aparecem com os resumos (tópicos de hoje, vermelho e vencido, termômetro);
 *  P3. a trilha leva à aba Agenda e fica marcada nela; pontos fracos abre o Domínio na fila; panorama abre o Painel;
 *  P4. o registro de um tópico fora da agenda leva a marca "ft"; o da agenda, não; a trilha diz o tempo fora dela;
 *  P5. o Domínio diz, na linha da fila, se o tópico está na trilha (hoje, nesta semana, numa semana adiante, fora).
 *
 * (19.217.0) A FASE 2:
 *  P6. pontos fracos abre o Domínio DENTRO da aba (sem janela): a aba some, a porta fica marcada, nenhuma aba marcada;
 *      dar lugar a outra janela mantém a vista e a volta traz o Domínio de novo para dentro; ✕ devolve tudo;
 *      aberto por outro caminho, o Domínio continua sendo janela;
 *  P7. o panorama também; trocar de porta troca a vista; uma aba, o Esc e sair do modo edital fecham a vista;
 *  P8. a trilha atrasada: o que a trilha pedia até ontem menos o que foi feito nela (fora o fora da trilha);
 *      a linha aparece na agenda quando passa de meia hora;
 *  P9. fechar sem registrar uma sessão de questões aberta pelas portas oferece o registro, uma vez por sessão;
 *  P10. o Diagnóstico não repete o nome do edital nem a linha dos últimos 7 dias.
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const achar = (raiz, f, acc) => { const out = acc || []; if (!raiz) return out; Array.from(raiz.children || []).forEach((c) => { if (f(c)) out.push(c); achar(c, f, out); }); return out; };
  const cls = (el, c) => (" " + String((el && el.className) || "") + " ").indexOf(" " + c + " ") >= 0;
  const html = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
  const ano = new Date().getFullYear() + 1;

  /* ---- P1: a marcação ---- */
  const portas = html.slice(html.indexOf('id="edPortas"'), html.indexOf('id="edAbas"'));
  ok(/id="btnPortaTrilha"/.test(portas) && /id="btnPortaFracos"/.test(portas) && /id="btnPortaPano"/.test(portas) && /id="edDomTermo"/.test(portas),
    "P1 as três portas ficam entre o topo e as abas, e o termômetro mora na do panorama");
  ok(["ed-portas", "ed-porta", "ed-porta-on", "ed-porta-tit", "ed-porta-res", "ed-porta-pe", "ed-ag-fora", "dom-linha-ag"].every((c) => html.indexOf("." + c + "{") >= 0 || html.indexOf("." + c + ":") >= 0 || html.indexOf("." + c + ".") >= 0),
    "P1a as classes novas têm CSS");
  ok(/id="btnEdPainel"[^>]*hidden/.test(html) && /id="btnEdDiagDominio"[^>]*hidden/.test(html) && !/id="edDomTermo"[^>]*role="button"/.test(html),
    "P1b o botão do Painel e o atalho do Diagnóstico saem de vista; o termômetro deixa de ser um botão solto");

  const { api } = rodar();
  api.matIniciar(); api.edIniciar(); api.hubIniciar();
  const ed = api.edCriar("ISS", "# ISS | prova: " + ano + "-05-10 | horas: 2\n@ Licitações :: 5\n+ Lei 14.133 :: 5\n+ Convênios :: 2\n@ Direito Financeiro :: 4\n+ Receita Pública :: 4\n+ Despesa Pública :: 3\n@ Português :: 2\n+ Crase :: 2");
  api.hubAbrirEdital(ed.id);
  api.edRender();
  api.difDefinir("Licitações", "Lei 14.133", "alta", "declarada");
  api.hubRender();

  /* ---- P2: os resumos ---- */
  ok(api.$("edPortas").hidden === false, "P2 com um edital aberto, as portas aparecem");
  const ag = api.hubUltimaAgendaAtual();
  const nh = ag.nHoje || 0, nItens = (ag.itens || []).length;
  const tr = api.$("portaTrilhaRes").textContent;
  const trBase = nh ? api.t("portas_trilha_hoje", { n: nh, h: api.horasTexto(ag.minHoje || 0) }) : api.t("portas_trilha_semana", { n: nItens });
  ok(nItens >= 1 && tr === trBase + (ag.atraso ? " · " + api.t("portas_trilha_atraso", { h: api.horasTexto(ag.atraso.min) }) : ""),
    "P2a a trilha diz quantos tópicos hoje e o tempo (ou os da semana): " + tr);
  ok(api.$("portaFracosRes").textContent === api.t("portas_fracos_v", { v: 1 }), "P2b pontos fracos conta o vermelho (e só diz o vencido quando há): " + api.$("portaFracosRes").textContent);
  const termo = api.$("edDomTermo");
  ok(termo.hidden === false && achar(termo, (x) => cls(x, "dom-termo-seg")).length >= 2 && !termo.onclick, "P2c o panorama traz o termômetro do peso por nível (sem clique próprio: a porta é que abre)");

  /* ---- P3: aonde cada porta leva ---- */
  api.edAbaDefinir("plano");
  ok(!api.$("btnPortaTrilha").classList.contains("ed-porta-on"), "P3 fora da agenda, a porta da trilha não fica marcada");
  api.$("btnPortaTrilha").onclick();
  ok(api.edAbaAtualTeste() === "agenda" && api.$("btnPortaTrilha").classList.contains("ed-porta-on") && api.$("btnPortaTrilha").getAttribute("aria-pressed") === "true",
    "P3a a trilha leva à aba Agenda e fica marcada");
  api.$("btnPortaFracos").onclick();
  ok(api.$("dlgDominio").open === true && api.domAbaAtual() === "prior" && api.loja.getItem("eac_dom_aba") === null,
    "P3b pontos fracos abre o Domínio na fila do que reforçar (sem trocar a visão lembrada)");
  api.$("dlgDominio").close();
  api.$("btnPortaPano").onclick();
  ok(api.$("dlgPainel").open === true, "P3c panorama abre o Painel do edital");
  api.$("dlgPainel").close();

  /* ---- P4: o estudo fora da trilha ---- */
  const naAgenda = ag.itens.filter((x) => x.edital === String(ed.id)).map((x) => x.chave);
  const its = api.horDoAberto().plano.itens;
  const dentro = its.find((i) => naAgenda.indexOf(i.chave) >= 0);
  const fora = its.find((i) => naAgenda.indexOf(i.chave) < 0);
  ok(dentro && api.edForaDaTrilha(dentro) === false, "P4 o tópico da agenda não é 'fora da trilha'");
  if (fora) {
    ok(api.edForaDaTrilha(fora) === true, "P4a o tópico fora da agenda é 'fora da trilha': " + fora.nome);
    const hoje = api.hojeISO();
    api.diarioPor([{ d: hoje, c: fora.chave, n: fora.nome, disc: fora.disciplina, a: "feito", m: 40, ft: 1, cc: "ISS" }]);
    api.hubPintarAgenda();
    const linha = api.$("hubForaTrilha");
    ok(linha && linha.textContent === api.t("hub_fora_trilha", { h: api.horasTexto(40), l: fora.nome }), "P4b a trilha diz o tempo fora dela hoje: " + (linha && linha.textContent));
  } else ok(false, "P4a preparo: com 2 h/semana, algum tópico tem de ficar fora desta semana");
  api.diarioPor([]);

  /* ---- P5: a relação com a trilha no Domínio ---- */
  api.domAbaDefinir("prior", true);
  api.domAbrir(ed.id);
  const linhas = achar(api.$("domCorpo"), (x) => cls(x, "dom-linha"));
  const selos = linhas.map((l) => achar(l, (x) => cls(x, "dom-linha-ag"))[0]).filter(Boolean);
  ok(linhas.length >= 1 && selos.length === linhas.length, "P5 cada linha da fila diz a relação com a trilha: " + selos.length + " de " + linhas.length);
  const validos = [api.t("dom_tl_ag_hoje"), api.t("dom_tl_ag_semana"), api.t("dom_tl_ag_fora")];
  ok(selos.every((s) => validos.indexOf(s.textContent) >= 0 || /semana \d+/.test(s.textContent)), "P5a o selo é hoje, nesta semana, semana N ou fora da trilha: " + selos.map((s) => s.textContent).join(" | "));
  ok(api.domAgendaTxt({ fora: true, semana: 3 }) === api.t("dom_det_ag_depois", { s: 3 }) && api.domAgendaTxt({ fora: true, semana: 1 }) === api.t("dom_det_ag_fora"),
    "P5b no detalhe: 'na trilha, semana 3' para o que vem depois; 'fora da trilha' para o resto");
  api.$("dlgDominio").close();

  /* ---- P6: pontos fracos dentro da aba ---- */
  api.trocarModo("edital");
  api.hubAbrirEdital(ed.id);
  api.hubRender();
  const dom = api.$("dlgDominio"), cxv = api.$("edPortaVista"), sec = api.$("secEdital");
  const casaDom = dom.parentNode;
  api.$("btnPortaFracos").onclick();
  ok(dom.open === true && dom.parentNode === cxv && dom.classList.contains("dlg-encaixado") && cxv.hidden === false && sec.getAttribute("data-porta") === "fracos",
    "P6 pontos fracos abre o Domínio dentro da aba, sem janela");
  ok(api.$("btnPortaFracos").classList.contains("ed-porta-on") && !api.$("btnPortaTrilha").classList.contains("ed-porta-on")
    && ["btnEdAbaAgenda", "btnEdAbaPlano", "btnEdAbaDiag"].every((id) => api.$(id).getAttribute("aria-selected") === "false"),
    "P6a a porta dos pontos fracos fica marcada, e nenhuma aba");
  api.domFechar();
  api.portaVistaFechou(dom);
  ok(dom.open === false && api.portaVistaAtual() === "fracos" && sec.getAttribute("data-porta") === "fracos",
    "P6b dar lugar a outra janela (a ficha, as questões) mantém a vista");
  api.voltarIr();
  ok(dom.open === true && dom.parentNode === cxv && dom.classList.contains("dlg-encaixado"), "P6c a volta traz o Domínio de novo para dentro da aba");
  api.$("btnDomX").onclick();
  ok(dom.open === false && dom.parentNode !== cxv && !dom.classList.contains("dlg-encaixado") && cxv.hidden === true && sec.getAttribute("data-porta") === null && api.portaVistaAtual() === "",
    "P6d o ✕ devolve o Domínio ao lugar dele e a aba reaparece");
  ok(api.$("btnPortaTrilha").classList.contains("ed-porta-on") || api.edAbaAtualTeste() !== "agenda", "P6e sem vista, a trilha volta a ser a porta marcada (na Agenda)");
  api.domAbrir(ed.id);
  ok(dom.open === true && dom.parentNode !== cxv && !dom.classList.contains("dlg-encaixado"), "P6f aberto por outro caminho, o Domínio continua sendo janela");
  dom.close();

  /* ---- P7: o panorama, a troca de porta e as saídas ---- */
  const pe = api.$("dlgPainel");
  const casaPe = pe.parentNode;
  api.$("btnPortaPano").onclick();
  ok(pe.open === true && pe.parentNode === cxv && sec.getAttribute("data-porta") === "pano" && api.$("btnPortaPano").classList.contains("ed-porta-on"),
    "P7 panorama abre o Painel dentro da aba");
  api.$("btnPortaFracos").onclick();
  ok(pe.open === false && pe.parentNode !== cxv && dom.open === true && dom.parentNode === cxv && sec.getAttribute("data-porta") === "fracos",
    "P7a trocar de porta troca a vista (o Painel volta ao lugar dele)");
  api.edAbaDefinir("plano");
  ok(dom.open === false && api.portaVistaAtual() === "" && api.edAbaAtualTeste() === "plano", "P7b tocar numa aba fecha a vista");
  api.$("btnPortaPano").onclick();
  api.portaVistaTecla({ key: "Escape", defaultPrevented: false });
  ok(pe.open === false && api.portaVistaAtual() === "", "P7c o Esc fecha a vista");
  api.$("btnPortaFracos").onclick();
  api.trocarModo("cartoes");
  ok(dom.open === false && api.portaVistaAtual() === "" && dom.parentNode !== cxv, "P7d sair do modo edital fecha a vista");
  api.trocarModo("edital");
  api.$("btnPortaPano").onclick();
  api.$("btnPeX").onclick();
  ok(pe.open === false && api.portaVistaAtual() === "" && pe.parentNode !== cxv, "P7e o ✕ do Painel devolve a aba");

  /* ---- P8: a trilha atrasada ---- */
  const dia = (iso, estudo, feitoMin) => ({ iso, estudo, feitoMin });
  const S = { metaMin: 600, semana: { ini: "2030-01-07" }, dias: [dia("2030-01-07", true, 60), dia("2030-01-08", true, 120), dia("2030-01-09", true, 0),
    dia("2030-01-10", true, 0), dia("2030-01-11", true, 0), dia("2030-01-12", false, 0), dia("2030-01-13", false, 0)] };
  const dr = [{ d: "2030-01-08", m: 60, ft: 1, a: "feito" }, { d: "2030-01-09", m: 90, ft: 1, a: "feito" }];
  const a1 = api.hubTrilhaAtraso(S, dr, "2030-01-09");
  ok(a1 && a1.esperado === 240 && a1.naTrilha === 120 && a1.min === 120 && a1.fora === 60,
    "P8 atraso = o que a trilha pedia até ontem (2 dias de 120) menos o feito nela (180 - 60 fora): " + JSON.stringify(a1));
  const a2 = api.hubTrilhaAtraso(S, [], "2030-01-09");
  ok(a2 && a2.min === 60 && a2.fora === 0, "P8a sem estudo fora da trilha, o atraso é só o que faltou (240 - 180): " + JSON.stringify(a2));
  ok(api.hubTrilhaAtraso(S, [], "2030-01-07") === null, "P8b no primeiro dia da semana não há atraso");
  const S2 = Object.assign({}, S, { dias: S.dias.map((d, k) => k < 2 ? dia(d.iso, true, 110) : d) });
  ok(api.hubTrilhaAtraso(S2, [], "2030-01-09") === null, "P8c 20 min atrás não vira aviso");
  ok(api.hubTrilhaAtraso(S, [], "2030-01-09", "2030-01-09") === null
    && api.hubAgendaDesde([{ criado: "2030-01-09T12:00:00" }, { criado: "2030-01-08T12:00:00" }]) === "2030-01-08" && api.hubAgendaDesde([{}]) === "",
    "P8e os dias de antes de a agenda existir (o edital mais antigo criado nesta semana) não cobram atraso");
  api.edAbaDefinir("agenda");
  api.hubRender();
  const hj = api.hojeISO();
  const esperadoAtr = api.hubTrilhaAtraso(api.hubSemanaDeEstudo(hj), [], hj, api.hubAgendaDesde([api.edAbrir(ed.id)]));
  const linhaAtr = api.$("hubTrilhaAtraso");
  ok(esperadoAtr ? (linhaAtr && linhaAtr.textContent.indexOf(api.horasTexto(esperadoAtr.min)) >= 0 && api.$("portaTrilhaRes").textContent.indexOf(api.t("portas_trilha_atraso", { h: api.horasTexto(esperadoAtr.min) })) >= 0) : !linhaAtr,
    "P8d a agenda (e a porta) dizem o atraso quando ele existe: " + (linhaAtr ? linhaAtr.textContent : "(sem linha)"));

  /* ---- P9: as questões das portas entram na meta ---- */
  api.$("btnPortaFracos").onclick();
  const q = { id: "qPorta1", disciplina: "Licitações", topico: "Lei 14.133", chave: "Licitações›Lei 14.133", enunciado: "x", gabarito: "C" };
  api.qsSessaoIniciar([q], { escopo: "topico:Licitações›Lei 14.133" });
  const s = api.qsSessaoAtual();
  s.comecou = new Date(Date.now() + 2000).toISOString();
  s.respondidas.push({ id: "qPorta1", acertou: true, em: new Date(Date.now() + 60000).toISOString() });
  const p1 = api.portaQsOferecer();
  ok(api.uiPerguntando() === true && String(api.$("uiModalMsg").textContent).indexOf(api.t("portas_qs_reg", { n: 1, h: "§" }).split("§")[0].slice(0, 20)) === 0,
    "P9 fechar a sessão das portas sem registrar oferece o registro: " + api.$("uiModalMsg").textContent.slice(0, 60));
  api.uiModalResponder("nao");
  ok((await p1) === false, "P9a 'agora não' não registra");
  ok((await api.portaQsOferecer()) === false && api.uiPerguntando() === false, "P9b a mesma sessão não é oferecida de novo");
  s.comecou = new Date(Date.now() + 4000).toISOString();
  s.registrada = true;
  ok((await api.portaQsOferecer()) === false && api.uiPerguntando() === false, "P9c sessão já registrada não é oferecida");
  s.registrada = false;
  api.$("btnDomX").onclick();
  ok((await api.portaQsOferecer()) === false && api.uiPerguntando() === false, "P9d sem porta aberta, não há oferta");
  api.$("btnPortaFracos").onclick();
  s.comecou = new Date(Date.now() + 6000).toISOString();
  const p2 = api.portaQsOferecer();
  api.uiModalResponder("reg");
  await p2;
  ok(api.$("dlgRegistro").open === true, "P9e 'registrar o tempo' abre o registro da sessão");
  try { api.$("dlgRegistro").close(); } catch (e) {}
  api.$("btnDomX").onclick();

  /* ---- P10: o Diagnóstico enxuto ---- */
  api.edAbaDefinir("diag");
  api.edRender();
  const painel = api.$("edPainel");
  ok(achar(painel, (x) => cls(x, "ed-topo-nome")).length === 0 && achar(painel, (x) => cls(x, "ed-diario")).length === 0,
    "P10 o Diagnóstico não repete o nome do edital nem os últimos 7 dias");
  ok(!/use o Domínio/.test(api.t("ed_diag_sub")), "P10a o subtítulo do Diagnóstico aponta para as portas, não para o botão que saiu");
  api.edAbaDefinir("agenda");
  return falhas;
}

module.exports = { testes };
