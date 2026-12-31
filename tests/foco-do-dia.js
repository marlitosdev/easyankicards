/* =====================================================================
 * O FOCO DO DIA (19.305.0)
 *
 * Na 19.304.0, o primeiro "fazer agora" ficava a 694 px do topo e havia 67 controles antes do primeiro "Estudar".
 *
 * O QUE PRECISA SER VERDADE:
 *  F1. o topo é uma linha: o botão do edital, as abas, "Avisos e ajustes" e o ⋯; as ferramentas moram no ⋯;
 *  F2. o menu do edital: ver um, ligar e desligar da agenda com Desfazer, o último não sai, os encerrados sem chave;
 *  F3. o painel de avisos: fechado, com a conta no botão; abre, fecha com Esc e tocando fora; um de cada vez com o menu;
 *  F4. "Hoje" vem antes de tudo que não é a semana, com UM botão azul só, na primeira tarefa;
 *  F5. o tipo da tarefa vai escrito, e é o certo (revisão, em andamento, ponto fraco, estudo novo);
 *  F6. tocar abre os detalhes; os botões de dentro não abrem nem fecham;
 *  F7. a discursiva é uma tarefa: o próximo passo no título, um botão que leva à parte certa; sem mais a fazer, desce;
 *  F8. "Depois" em linhas, com o tipo; a hora em que não cabe nada hoje ainda dá um cartão;
 *  F9. no celular, a linha da base vai para ⚙ e volta; o ponto do ⚙ acende quando há o que resolver.
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const { rodar } = require("./fumaca.js");

/* (19.332.0) SEMPRE NUMA QUARTA-FEIRA. A semana de estudo padrão vai de segunda a sexta: de sexta a domingo não sobra tarefa para
 * "Depois", que some da tela com razão, e este teste ficava vermelho sozinho. O relógio volta ao normal no fim. */
async function testes() {
  const Real = Date, salto = ((3 - new Real().getDay() + 7) % 7) * 86400000;
  global.Date = class extends Real {
    constructor(...a) { super(...(a.length ? a : [Real.now() + salto])); }
    static now() { return Real.now() + salto; }
  };
  try { return await conferir(); } finally { global.Date = Real; }
}
async function conferir() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const achar = (raiz, f, acc) => { const out = acc || []; if (!raiz) return out; Array.from(raiz.children || []).forEach((c) => { if (f(c)) out.push(c); achar(c, f, out); }); return out; };
  const cls = (el, c) => (" " + String((el && el.className) || "") + " ").indexOf(" " + c + " ") >= 0;
  const html = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
  const css = html.slice(html.indexOf("<style"), html.lastIndexOf("</style>"));
  const dia = (k) => { const d = new Date(); d.setDate(d.getDate() + k); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const texto = (nome, prova, horas) => ["# " + nome + " | prova: " + prova + " | horas: " + horas, "@ Contabilidade " + nome + " :: 5", "+ PCASP " + nome + " :: 5", "+ Balanço " + nome + " :: 4",
    "@ Português " + nome + " :: 3", "+ Crase " + nome + " :: 3", "+ Regência " + nome + " :: 2"].join("\n");

  const { api, janela } = rodar();
  api.matIniciar(); api.edIniciar(); api.hubIniciar();
  ["eac_ag_editais_ocultos", "eac_agenda_disc_ocultas", "eac_ag_aviso_aberto", "eac_ag_avisos_sig"].forEach((k) => api.loja.removeItem(k));
  const a = api.edCriar("Alfa", texto("Alfa", dia(40), 20));
  const b = api.edCriar("Beta", texto("Beta", dia(90), 10));
  const velho = api.edCriar("Velho", texto("Velho", dia(-30), 10));
  api.hubAbrirEdital(a.id);
  api.edAbaDefinir("agenda");
  api.hubRender();
  const caixa = () => { const cs = achar(api.$("edAgendaTopo"), (x) => cls(x, "ed-agenda-cx")); return cs[cs.length - 1]; };
  const tarefas = () => achar(caixa(), (x) => cls(x, "fd"));

  /* ---- F1: uma linha no topo ---- */
  const topo = html.slice(html.indexOf('id="edTopo"'), html.indexOf('id="edPortas"'));
  const ord = ["btnEdTroca", "edTrocaPainel", "edAbas", "btnHubAvisos", "btnEdTopoMais"].map((id) => topo.indexOf('id="' + id + '"'));
  ok(ord.every((x, k) => x > 0 && (!k || x > ord[k - 1])), "F1 o topo, na ordem: edital, abas, avisos e ⋯: " + ord.join());
  ok(["btnEdPainel", "btnEdDominio", "btnEdHoras", "btnEdVert", "btnEdLeis", "btnDiarioTopo", "btnVirada"].every((id) => new RegExp('id="' + id + '"[^>]*hidden').test(topo)) && /<select id="edSel" hidden>/.test(topo),
    "F1a as ferramentas e o seletor antigo não ocupam lugar no topo");
  const itens = () => api.hubTopoMenuItens();
  ok(["menuEdVert", "menuEdLeis", "menuEdDiario"].every((id) => itens().some((i) => i.id === id && typeof i.faz === "function")), "F1b estão no ⋯: " + itens().map((i) => i.rot).join(" | "));
  let chamou = 0;
  const leisBt = api.$("btnEdLeis"), leisAntes = leisBt.onclick;
  leisBt.onclick = () => { chamou++; };
  itens().filter((i) => i.id === "menuEdLeis")[0].faz();
  leisBt.onclick = leisAntes;
  ok(chamou === 1, "F1c e o item do ⋯ chama o botão de sempre");
  ok(api.$("btnEdNovoTopo").hidden === true, "F1d com edital, '＋ Novo edital' mora no menu do edital");

  /* ---- F2: o menu do edital ---- */
  const men = api.$("edTrocaPainel"), bt = api.$("btnEdTroca");
  ok(/Alfa/.test(bt.textContent) && /\+1/.test(bt.textContent) && men.hidden === true && bt.getAttribute("aria-expanded") === "false", "F2 fechado, diz o aberto e quantos mais estão na agenda: " + bt.textContent);
  bt.onclick();
  ok(men.hidden === false && bt.getAttribute("aria-expanded") === "true" && api.$("btnFdVer_" + a.id).getAttribute("aria-current") === "true" && /prova em \d\d\/\d\d\/\d{4} · 20 ?h\/semana/.test(api.$("btnFdVer_" + a.id).textContent),
    "F2a aberto, cada edital com a prova e as horas, e o aberto marcado: " + api.$("btnFdVer_" + a.id).textContent);
  ok(api.$("fdAg_" + a.id).checked === true && api.$("fdAg_" + b.id).checked === true && !achar(men, (x) => x.id === "fdAg_" + velho.id).length && achar(men, (x) => x.id === "btnFdVer_" + velho.id).length === 1,
    "F2b a chave 'na agenda' de cada um; o de prova já feita só se vê");
  ok(achar(men, (x) => x.id === "btnFdNovo").length === 1 && achar(men, (x) => x.id === "btnFdTodos").length === 1, "F2c no pé: novo edital e ver todos");
  api.$("fdAg_" + b.id).onchange();
  ok(api.hubEdVisivel(b.id) === false && /Beta saiu da agenda/.test(api.$("toast").textContent) && men.hidden === false && api.$("fdAg_" + b.id).checked === false,
    "F2d desligar tira da agenda, avisa e o menu continua aberto: " + api.$("toast").textContent);
  const desf = achar(api.$("toast"), (x) => x.tagName === "BUTTON" || x.tag === "button").slice(-1)[0];
  if (desf) desf.onclick();
  ok(!!desf && api.hubEdVisivel(b.id) === true, "F2e com Desfazer");
  api.$("fdAg_" + b.id).onchange();
  api.$("fdAg_" + a.id).onchange();
  ok(api.hubEdVisivel(a.id) === true && api.$("fdAg_" + a.id).checked === true && /pelo menos um|último|ultimo/i.test(api.$("toast").textContent), "F2f o último não sai, e o app diz por quê: " + api.$("toast").textContent);
  api.$("fdAg_" + b.id).onchange();
  ok(api.hubEdVisivel(b.id) === true, "F2g ligar põe de volta");
  api.$("btnFdVer_" + b.id).onclick();
  ok(men.hidden === true && api.edAberto() && String(api.edAberto().id) === String(b.id) && /Beta/.test(bt.textContent), "F2h tocar no nome abre o edital e fecha o menu: " + bt.textContent);
  api.hubAbrirEdital(a.id); api.edAbaDefinir("agenda"); api.hubRender();
  const f2 = api.edCriar("Gama", texto("Gama", dia(-3), 10) + "\n# fase 2: discursiva | prova: " + dia(25) + " | horas: 30");
  ok(new RegExp("^2ª fase · prova em " + dia(25).split("-").reverse().join("/") + " · 30").test(api.fdEditalResumo(f2)), "F2i na 2ª fase, a data e as horas são as dela: " + api.fdEditalResumo(f2));
  const pv = api.edCriar("Delta", "# Delta | previsto: 2030-03..2030-06 | horas: 8\n@ X :: 5\n+ Y :: 5");
  ok(/^pré-edital · esperado para .*2030/.test(api.fdEditalResumo(pv)), "F2j o previsto diz que é pré-edital e para quando: " + api.fdEditalResumo(pv));
  /* (19.358.0) F2k: o pré-edital tem selo de cor própria e fica num grupo separado, depois dos editais já abertos */
  api.hubAbrirEdital(a.id); api.edAbaDefinir("agenda"); api.hubRender();
  if (men.hidden) bt.onclick();
  const pv2 = api.edCriar("Épsilon", "# Épsilon | previsto: 2031-01 | horas: 6\n@ X :: 5\n+ Y :: 5");
  api.hubAbrirEdital(a.id); api.edAbaDefinir("agenda"); api.hubRender();
  if (men.hidden) bt.onclick();
  const filhosMen = Array.from(men.children);
  const iLinha = (id) => filhosMen.findIndex((x) => achar(x, (y) => y.id === "btnFdVer_" + id).length || x.id === "btnFdVer_" + id);
  const iTit = filhosMen.findIndex((x) => x.id === "fdTitPre");
  const selo = (id) => achar(api.$("btnFdVer_" + id), (x) => cls(x, "selo-pre"));
  ok(iTit > 0 && iLinha(a.id) < iTit && iLinha(b.id) < iTit && iLinha(pv.id) > iTit && iLinha(pv2.id) > iTit && cls(filhosMen[iTit], "fd-painel-pre") && cls(filhosMen[iTit], "fd-painel-tit2") && /\(2\)/.test(filhosMen[iTit].textContent),
    "F2k os pré-editais vêm depois dos abertos, sob um título próprio com a conta: " + filhosMen.map((x) => x.id || (x.className + ":" + x.textContent.slice(0, 20))).join(" | "));
  ok(selo(pv.id).length === 1 && /pré-edital/i.test(selo(pv.id)[0].textContent) && selo(pv2.id).length === 1 && !selo(a.id).length && !selo(b.id).length && cls(filhosMen[iLinha(pv.id)], "fd-ed-pre") && !cls(filhosMen[iLinha(a.id)], "fd-ed-pre"),
    "F2l só o pré-edital tem o selo e o filete");
  ok(/^esperado para .*2030/.test(achar(api.$("btnFdVer_" + pv.id), (x) => cls(x, "fd-ed-sub"))[0].textContent), "F2m no menu, a linha de baixo não repete 'pré-edital': " + api.$("btnFdVer_" + pv.id).textContent);
  ok(/--pre:#[0-9a-f]{6}/.test(css.slice(css.indexOf(":root{"), css.indexOf("[data-theme=\"light\"]"))) && (css.match(/--pre:#[0-9a-f]{6}/g) || []).length === 4 && /\.selo-pre\{[^}]*color:var\(--pre\)[^}]*border:1px solid var\(--pre\)/.test(css),
    "F2n a cor --pre existe nos temas, e o selo a usa no contorno e no texto");
  /* em "Seus editais", o mesmo selo, num grupo próprio entre os abertos e os encerrados */
  api.hubVoltar(); api.hubRender();
  const hubL = api.$("hubLista");
  const grupoDe = (nome) => achar(hubL, (x) => cls(x, "hub-grupo") && achar(x, (y) => cls(y, "hub-card-nome") && y.textContent.indexOf(nome) === 0).length)[0];
  const gPre = grupoDe("Delta");
  ok(gPre && cls(gPre, "hub-pre") && grupoDe("Épsilon") === gPre && grupoDe("Alfa") !== gPre && achar(gPre, (x) => cls(x, "selo-pre")).length === 2 && !achar(grupoDe("Alfa"), (x) => cls(x, "selo-pre")).length,
    "F2o em Seus editais, os pré-editais num grupo próprio, com o selo");
  const gs = achar(hubL, (x) => cls(x, "hub-grupo")).map((x) => x.className);
  ok(gs.indexOf("hub-grupo hub-pre") > gs.indexOf("hub-grupo hub-proximo") && (gs.indexOf("hub-grupo hub-encerrado") < 0 || gs.indexOf("hub-grupo hub-pre") < gs.indexOf("hub-grupo hub-encerrado")), "F2p a ordem dos grupos: " + gs.join(" | "));
  api.edApagar(pv2.id);
  if (!men.hidden) bt.onclick();
  /* (19.358.0) F2q: no Plano e no Diagnóstico, uma faixa diz qual edital está na tela; o "+N" do botão é só da Agenda */
  const ctx = api.$("edContexto");
  ok(ctx && ctx.hidden === true, "F2q sem edital aberto, a faixa não aparece");
  api.hubAbrirEdital(a.id); api.edAbaDefinir("agenda"); api.hubRender();
  ok(ctx.hidden === true, "F2r na Agenda, a faixa não aparece (ela junta vários editais)");
  api.edAbaDefinir("plano");
  ok(ctx.hidden === false && /^Plano de/.test(ctx.textContent) && achar(ctx, (x) => cls(x, "fd-ctx-nome") && /^Alfa/.test(x.textContent)).length === 1 && /só este edital.*\d+ editais/.test(ctx.textContent) && !achar(ctx, (x) => cls(x, "selo-pre")).length,
    "F2s no Plano, a faixa diz o edital e que a Agenda junta os outros: " + ctx.textContent);
  api.edAbaDefinir("diag");
  ok(ctx.hidden === false && /^Diagnóstico de/.test(ctx.textContent) && /Alfa/.test(ctx.textContent), "F2t no Diagnóstico também: " + ctx.textContent);
  api.$("btnFdCtxTrocar").onclick();
  ok(men.hidden === false && api.fdForaDosMenus({ target: api.$("btnFdCtxTrocar") }) === false && men.hidden === false, "F2u 'trocar edital' abre o menu, e o mesmo toque não o fecha");
  bt.onclick();
  ok(/#secEdital:not\(\[data-aba="agenda"\]\) \.fd-ed-mais\{display:none\}/.test(css) && /#secEdital\[data-aba="agenda"\] \.fd-ctx\{display:none\}/.test(css), "F2v o '+N' some fora da Agenda, e a faixa some na Agenda (CSS)");
  api.hubAbrirEdital(pv.id); api.edAbaDefinir("plano"); api.hubRender();
  ok(ctx.hidden === false && /Delta/.test(ctx.textContent) && achar(ctx, (x) => cls(x, "selo-pre")).length === 1, "F2w num pré-edital, a faixa traz o selo: " + ctx.textContent);
  api.hubAbrirEdital(a.id); api.edAbaDefinir("agenda"); api.hubRender();
  api.edApagar(f2.id);
  api.hubAbrirEdital(a.id); api.edAbaDefinir("agenda"); api.hubRender();

  /* ---- F3: o painel ---- */
  const pn = () => achar(caixa(), (x) => x.id === "hubLinhaCtrl")[0], ba = api.$("btnHubAvisos");
  ok(pn().hidden === true && ba.hidden === false && /Avisos e ajustes \([1-9]\d*\)/.test(ba.textContent) && cls(ba, "tem"), "F3 fechado, e o botão diz quantos avisos há (o pré-edital é um): " + ba.textContent);
  const nAv = achar(pn(), (x) => cls(x, "hub-aviso-chip") || cls(x, "ed-prev-aviso")).length;
  ok(new RegExp("\\(" + nAv + "\\)").test(ba.textContent), "F3a a conta é a das linhas do painel: " + nAv + " / " + ba.textContent);
  ba.onclick();
  ok(pn().hidden === false && ba.getAttribute("aria-expanded") === "true", "F3b tocar abre");
  api.hubPintarAgenda();
  ok(pn().hidden === false, "F3c continua aberto quando a agenda se repinta");
  bt.onclick();
  ok(pn().hidden === true && men.hidden === false, "F3d abrir o menu do edital fecha o painel");
  ba.onclick();
  ok(pn().hidden === false && men.hidden === true, "F3e e vice-versa");
  ok(api.fdTecla({ key: "Escape", target: ba }) === true && pn().hidden === true, "F3f Esc fecha");
  ba.onclick();
  ok(api.fdForaDosMenus({ target: achar(pn(), (x) => cls(x, "fd-pl"))[0] }) === false && pn().hidden === false, "F3g tocar dentro não fecha");
  ok(api.fdForaDosMenus({ target: api.$("edPainel") }) === true && pn().hidden === true, "F3h tocar fora fecha");
  api.loja.setItem("eac_agenda_disc_ocultas", JSON.stringify([a.id + "|Português Alfa"]));
  const antesN = Number((ba.textContent.match(/\((\d+)\)/) || [])[1]);
  api.hubPintarAgenda();
  ok(Number((ba.textContent.match(/\((\d+)\)/) || [])[1]) === antesN + 1, "F3i tópico escondido pelo filtro conta como aviso: " + ba.textContent);
  api.loja.removeItem("eac_agenda_disc_ocultas");
  api.edApagar(pv.id);
  api.hubAbrirEdital(a.id); api.edAbaDefinir("agenda"); api.hubRender();
  ok(/#secEdital:not\(\[data-aba="agenda"\]\) \.fd-bt-avisos/.test(css), "F3j o botão é da Agenda: nas outras abas, some");

  /* ---- F4: Hoje primeiro ---- */
  const filhos = Array.from(caixa().children);
  const pos = (f) => filhos.findIndex(f);
  const iSem = pos((x) => cls(x, "ed-ag-semana")), iHoje = pos((x) => cls(x, "ed-ag-grupo")), iT = pos((x) => cls(x, "fd")), iPe = pos((x) => cls(x, "fd-pe"));
  ok(iSem >= 0 && iSem < iHoje && iHoje + 1 === iT && iPe === filhos.length - 1, "F4 a ordem: semana, Hoje, a tarefa; a conta da semana no fim: " + [iSem, iHoje, iT, iPe].join());
  ok(!filhos.slice(0, iHoje).some((x) => x.hidden !== true && achar(x, (y) => (y.tagName === "BUTTON" || y.tag === "button") && !cls(y, "di-sem-dia")).length), "F4a nenhum botão entre os dias e a primeira tarefa, fora do painel fechado");
  const azuis = () => tarefas().filter((x) => achar(x, (y) => cls(y, "btn-azul")).length);
  ok(azuis().length === 1 && azuis()[0] === tarefas()[0], "F4b um botão azul só, o da primeira tarefa: " + azuis().length);
  ok(/^Hoje/.test(filhos[iHoje].textContent) && /tarefa\(s\) · .*prova em 40 dia\(s\)/.test(filhos[iHoje].textContent) && achar(filhos[iHoje], (x) => x.id === "btnPlogAbrir").length === 1, "F4c o cabeçalho: quantas, quanto tempo e a prova; e o 'Por que isto?': " + filhos[iHoje].textContent);

  /* ---- F5: o tipo ---- */
  ok(api.fdTipo({ ehRevisao: true, porque: { tipo: "rev_vencida" } }) === "vencida" && api.fdTipo({ ehRevisao: true, porque: { tipo: "rev_hoje" } }) === "revisao"
    && api.fdTipo({ andamento: true, edital: a.id, disciplina: "x", nome: "y" }) === "andamento" && api.fdTipo({ edital: a.id, disciplina: "Contabilidade Alfa", nome: "PCASP Alfa" }) === "novo", "F5 revisão vencida, revisão, em andamento e estudo novo");
  api.difDefinir("Contabilidade Alfa", "PCASP Alfa", "alta", "declarada");
  api.hubPintarAgenda();
  ok(api.fdTipo({ edital: a.id, disciplina: "Contabilidade Alfa", nome: "PCASP Alfa" }) === "fraco", "F5a o que o Domínio põe em vermelho é ponto fraco");
  const pcasp = tarefas().filter((x) => /PCASP Alfa/.test(x.textContent))[0];
  ok(pcasp && cls(pcasp, "fd-fraco") && /^AlfaPonto fraco/.test(achar(pcasp, (x) => cls(x, "fd-sub"))[0].textContent), "F5b a linha leva o selo do edital (há dois na agenda) e o tipo escrito: " + (pcasp && pcasp.className));
  /* (19.316.0) a disciplina sai do cinza: span à parte, logo depois do tipo, na cor do texto */
  const subP = pcasp && achar(pcasp, (x) => cls(x, "fd-sub"))[0], dP = subP && achar(subP, (x) => cls(x, "fd-disciplina"))[0];
  ok(dP && dP.textContent === "Contabilidade Alfa" && /^AlfaPonto fraco · Contabilidade Alfa( · |$)/.test(subP.textContent) && achar(subP, (x) => cls(x, "fd-resto") && /Contabilidade Alfa/.test(x.textContent)).length === 0,
    "F5d a disciplina não está à parte: " + (subP && subP.textContent));
  ok(/\.fd-disciplina\{color:var\(--texto\);font-weight:var\(--peso-m\)\}/.test(css) && /\.fd-linha\.fd-novo:not\(\.fd-aberta\) \.fd-sep\{display:none\}/.test(css), "F5e a disciplina sem destaque no CSS (ou o separador sobrando na linha fechada)");
  ok(!/\.fd-disc\{color:var\(--texto\)/.test(css), "F5f o destaque da disciplina pegou o cartão da discursiva (.fd-disc)");
  ok(["novo", "andamento", "fraco", "revisao", "vencida", "disc"].every((k) => new RegExp("\\.fd-" + k + "[,{]").test(css) && api.t("fd_tipo_" + k).indexOf("fd_") < 0), "F5c cada tipo tem cor e nome");

  /* ---- F6: os detalhes ---- */
  const li = tarefas()[0], sub = achar(li, (x) => cls(x, "fd-sub"))[0];
  ok(!cls(li, "fd-aberta") && sub.getAttribute("aria-expanded") === "false" && (sub.tagName === "BUTTON" || sub.tag === "button"), "F6 fechada, e quem abre é um botão (dá para usar pelo teclado)");
  sub.onclick({ stopPropagation() {} });
  ok(li.classList.contains("fd-aberta") && sub.getAttribute("aria-expanded") === "true", "F6a tocar abre");
  api.hubPintarAgenda();
  ok(tarefas()[0].classList.contains("fd-aberta"), "F6b e continua aberta quando a agenda se repinta");
  const li2 = tarefas()[0], est = achar(li2, (x) => cls(x, "ed-estudar"))[0];
  li2.onclick({ target: { tagName: "BUTTON", parentNode: li2 } });
  ok(li2.classList.contains("fd-aberta") && !!est, "F6c tocar num botão de dentro não fecha");
  li2.onclick({ target: { tagName: "DIV", parentNode: li2 } });
  ok(!li2.classList.contains("fd-aberta"), "F6d tocar no corpo da tarefa fecha");
  ok(/\.fd:not\(\.fd-aberta\) \.ed-item-meio>:not\(\.ed-item-nome\):not\(\.fd-sub\)/.test(css), "F6e fechada, só o nome e a linha do tipo");

  /* ---- F7: a discursiva ---- */
  const et = (tipo, feito, min) => ({ k: tipo, tipo, feito, min: min || 30, n: 1, total: 1 });
  const S = (etapas, passo) => ({ id: "z1", nome: "Zeta", etapas, passo, est: { nome: "Reta final" }, escritas: 0, meta: 2, reservaMin: 230, urgente: false, pend: 0, discs: [], sit: { separada: false, dias: 20 } });
  const px = api.dagProxima(S([et("prep", true), et("esc", false, 60), et("cor", false)], { cod: "em_dia" }));
  ok(px && px.k === 2 && px.n === 3 && px.s.min === 60, "F7 o próximo passo é a primeira etapa por fazer: " + JSON.stringify(px && { k: px.k, n: px.n }));
  ok(api.dagProxima(S([et("prep", true), et("esc", true)], { cod: "em_dia" })) === null, "F7a com tudo feito, não há próximo passo");

  /* ---- F8: Depois ---- */
  const lista = achar(caixa(), (x) => cls(x, "fd-lista"))[0];
  ok(lista && Array.from(lista.children).every((x) => cls(x, "fd-linha")) && !achar(lista, (x) => cls(x, "btn-azul")).length, "F8 'Depois' é uma lista de linhas, sem botão azul");
  ok(!tarefas().filter((x) => !cls(x, "fd-linha")).some((x) => x.parentNode === lista), "F8a e os cartões de hoje ficam fora dela");
  const naLinha = achar(lista, (x) => cls(x, "fd-sub"))[0];
  ok(naLinha && / · /.test(naLinha.textContent) && !/% da prova/.test(naLinha.textContent), "F8b a linha diz a disciplina e o edital, sem o resto: " + (naLinha && naLinha.textContent));
  /* a cota de hoje já cumprida: "Hoje" não tem vaga, mas a primeira da lista ainda é um cartão com o botão azul */
  api.diarioPor([{ d: api.hojeISO(), c: "x", n: "x", disc: "Contabilidade Alfa", a: "feito", m: 900, cc: "Alfa" }]);
  api.hubPintarAgenda();
  const cartoes = tarefas().filter((x) => !cls(x, "fd-linha"));
  ok(api.hubUltimaAgendaAtual().nHoje === 0 && cartoes.length === 1 && azuis().length === 1 && azuis()[0] === cartoes[0], "F8c sem vaga hoje, ainda há um cartão com o botão azul: " + cartoes.length);
  api.diarioPor([]);

  /* ---- F9: o celular ---- */
  ok(/id="cfgDev" hidden/.test(html) && html.indexOf('id="dlgConfig"') < html.indexOf('id="cfgDev"'), "F9 a linha da base tem lugar em ⚙");
  const base = api.$("seloBase"), antes = base.className;
  base.className = "selo-base sb-alerta";
  ok(api.fdPonto() === true && api.$("btnHdrConfig").classList.contains("hdr-ponto"), "F9a com a base pedindo atenção, o ⚙ ganha o ponto");
  base.className = "selo-base sb-ok"; api.$("btnEsteira").className = "hdr-btn esr-btn esr-tem";
  ok(api.fdPonto() === false && !api.$("btnHdrConfig").classList.contains("hdr-ponto"), "F9b com a base em dia, não: o que há para conferir já aparece no alto");
  base.className = antes;
  {
    /* (19.343.0) o 📥 no alto: sempre no computador; no celular, só com o que conferir. A "fuga" cede o lugar na tela muito estreita */
    const jan = janela, era = jan.matchMedia, eraQ = jan.document.querySelector, est = api.$("btnEsteira"), fuga = api.$("btnHdrFuga"), hdr = jan.document.createElement("header"), dev = api.$("hdrDev");
    jan.document.querySelector = (q) => (q === "header" ? hdr : eraQ(q));
    const tela = (l) => { jan.matchMedia = (q) => ({ matches: l <= +/(\d+)px/.exec(q)[1], addEventListener() {} }); api.fdCabecalho(); };
    const onde = () => (est.parentNode === hdr ? "alto" : est.parentNode === dev ? "ajustes" : "?") + " " + (fuga.parentNode === hdr ? "alto" : fuga.parentNode === dev ? "ajustes" : "?");
    est.className = "hdr-btn esr-btn"; tela(1366); ok(onde() === "alto alto", "F9d computador: " + onde());
    tela(390); ok(onde() === "ajustes alto", "F9e celular sem propostas: " + onde());
    est.className = "hdr-btn esr-btn esr-tem"; api.fdEsteira(); ok(onde() === "alto alto", "F9f celular com propostas: " + onde());
    tela(360); ok(onde() === "alto ajustes", "F9g celular estreito: " + onde());
    est.className = "hdr-btn esr-btn"; tela(1366); ok(onde() === "alto alto", "F9h de volta ao computador: " + onde());
    jan.matchMedia = era; jan.document.querySelector = eraQ;
  }
  const cel = css.slice(css.indexOf("OS CINCO MODOS NO PÉ DA TELA"));
  ok(/\.modos-caixa\{position:fixed/.test(cel) && [".rodape", "#toast,#toast\\[popover\\]", ".voltar-chip,.lix-barra", "main"].every((s) => new RegExp("(^|\\n)\\s*" + s.replace(/^\./, "\\.") + "\\{[^}]*var\\(--altura-modos\\)").test(cel)),
    "F9c os modos no pé da tela, e o que flutua ali sobe a altura deles");

  /* sem edital nenhum: não há menu, e o "novo" volta ao topo */
  [a, b, velho].forEach((e) => api.edApagar(e.id));
  api.hubRender();
  ok(api.$("edTopoSel").hidden === true && api.$("btnEdNovoTopo").hidden === false && api.$("btnHubAvisos").hidden === true, "F10 sem edital: sem menu e sem avisos; '＋ Novo edital' à vista");
  falhas.quantas = n;
  return falhas;
}

module.exports = { testes };
