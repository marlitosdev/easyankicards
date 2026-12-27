/* =====================================================================
 * DE QUEM É ESTA AGENDA, E ABRIR UM EDITAL QUE ESTÁ FORA DELA (19.301.0, refeito na 19.302.0)
 *
 * O RELATO: "o edital da Receita está contextualizado em cima, mas a agenda ainda prioriza a SEFAZ AL"; e, sobre a faixa
 * de aviso: "ficou ainda mais poluído"; "esta decisão deve ocorrer ao tentar selecionar outro edital. O usuário deve ser
 * alertado o que ocorre se mudar de edital".
 *
 * O QUE PRECISA SER VERDADE:
 *  A1. nenhuma faixa na agenda; o título diz de quem ela é;
 *  A2. escolher no topo (ou na lista) um edital fora da agenda pergunta ANTES de abrir; cancelar deixa tudo como estava;
 *  A3. cada saída diz o que muda (as horas da semana) e faz só isso; trocar e incluir têm "Desfazer";
 *  A4. perto da prova, "só consultar" é o recomendado e trocar avisa da prova; longe dela, nada é recomendado;
 *  A5. "sem perguntar de novo" vale por edital, enquanto a agenda e as provas forem as mesmas;
 *  A6. dentro da agenda, encerrado ou sem escolha a fazer: abre direto;
 *  A7. nenhuma saída muda o plano, o texto ou o progresso de edital nenhum;
 *  B1. o filtro de disciplina é por edital: esconder na SEFAZ não esconde na Receita; o guardado antigo migra uma vez;
 *  B2. "mostrar todas" e "desmarcar todas" só mexem nos editais da agenda; o assunto ligado não some com o filtro do outro;
 *  C2. a prova passou e a agenda ficaria vazia: o aberto no topo vence a data, e dá para escolher outro;
 *  E.  (19.346.0) com dois ou mais editais na agenda, cada um tem a sua cor e o nome num selo; a cor não muda com a lista;
 *  D1. no dia da prova o app diz "hoje" (a hora do relógio não adianta a fase nem encerra o edital).
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const NL = String.fromCharCode(10);
  const dia = (d) => { const x = new Date(Date.now() + d * 86400000); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
  const CHEIO = { SEFAZ: "SEFAZ Alagoas - Auditor Fiscal 2026", RFB: "Receita Federal - Auditor Fiscal", TJ: "TJ PB 2026 - Analista", SEFAZ2: "SEFAZ Alagoas - Auditor de Controle" };
  /* abrir um edital o renomeia pelo cabeçalho: o cabeçalho leva o nome inteiro */
  const txt = (nome, prova, extra) => ["# " + CHEIO[nome] + (prova ? " | prova: " + prova : "") + " | horas: 10" + (extra || ""),
    "@ Português :: 3", "+ Crase " + nome + " :: 2", "@ Direito Constitucional :: 4", "+ Direitos " + nome + " :: 3", "@ Tributário " + nome + " :: 4", "+ Tributos " + nome + " :: 3"].join(NL);
  const montar = (dSefaz, fase2) => {
    const { api } = rodar();
    api.matIniciar(); api.edIniciar(); api.hubIniciar();
    ["eac_ag_passagens", "eac_ag_editais_ocultos", "eac_agenda_disc_ocultas"].forEach((k) => api.loja.removeItem(k));
    const sefaz = api.edCriar("SEFAZ Alagoas - Auditor Fiscal 2026", txt("SEFAZ", dia(dSefaz), fase2 ? NL + "# fase 2: discursiva | prova: " + fase2 : ""));
    const rf = api.edCriar("Receita Federal - Auditor Fiscal", txt("RFB", dia(93)));
    const tj = api.edCriar("TJ PB 2026 - Analista", txt("TJ", dia(37)));
    return { api, sefaz, rf, tj, esconder: (...l) => { l.forEach((e) => { if (api.hubEdVisivel(e.id)) api.hubEdAlternar(e.id); }); } };
  };
  const ocultos = (api) => JSON.parse(api.loja.getItem("eac_ag_editais_ocultos") || "[]");
  const discs = (api) => JSON.parse(api.loja.getItem("eac_agenda_disc_ocultas") || "[]");
  const vista = (api) => api.hubEditaisNaVista().map((e) => e.nome.split(" - ")[0]).sort().join(" + ");
  const botoes = (el) => Array.from(el.querySelectorAll("button"));
  const desfazer = (api) => { const b = botoes(api.$("toast")).slice(-1)[0]; if (b) b.onclick(); return !!b; };
  const tela = (api) => api.$("edAgendaTopo").textContent;

  const janela = (api) => api.$("agdTrocaCorpo").textContent;
  const abertaJ = (api) => !!api.$("dlgAgdTroca").open;
  const escolher = (api, e) => { const s = api.$("edSel"); s.value = e.id; s.onchange(); };
  const atual = (api) => api.loja.getItem("eac_edital_atual");
  const fotoPlanos = (api) => JSON.stringify(JSON.parse(api.loja.getItem("eac_editais")).map((e) => {
    const r = api.lerEdital(e.texto), p = api.montarPlano(r, { horas: r.cfg.horas, prova: api.edSituacao(e).prova, feitos: e.progresso || {} });
    return [e.nome, e.texto, e.progresso || {}, (p.fila || []).map((i) => [i.chave, i.semana])];
  }));

  /* A1 a A3, perto da prova (a situação do relato) */
  {
    const { api, sefaz, rf, tj, esconder } = montar(2);
    esconder(rf, tj);
    api.hubAbrirEdital(sefaz.id);
    const planos = fotoPlanos(api);
    api.agdAba("agenda");
    escolher(api, rf);
    ok(abertaJ(api) && atual(api) === String(sefaz.id) && api.$("edSel").value === sefaz.id, "A2 a pergunta vem antes de abrir (a SEFAZ continua aberta e escolhida no seletor)");
    ok(/A agenda da semana é de SEFAZ Alagoas, e Receita Federal não está nela\. A prova de SEFAZ Alagoas é em 2 dias/.test(janela(api)), "A2a diz a situação: " + janela(api).slice(0, 160));
    ok(/Estudar os dois.*passa a pedir 20h \(hoje pede 10h\)/.test(janela(api)) && /só Receita Federal, com 10h por semana/.test(janela(api)), "A3 cada saída diz as horas que muda: " + janela(api));
    ok(/nada se perde/.test(janela(api)), "A3a e o que não muda");
    ok(/agd-op-bom/.test(api.$("btnAgdOp_ver").className) && !/agd-op-bom/.test(api.$("btnAgdOp_so").className) && /⚠ A prova de SEFAZ Alagoas é em 2 dias/.test(api.$("btnAgdOp_so").textContent), "A4 perto da prova: consultar é o recomendado, trocar avisa");
    api.$("btnAgdCancelar").onclick();
    ok(!abertaJ(api) && atual(api) === String(sefaz.id) && vista(api) === "SEFAZ Alagoas" && api.agdAba() === "agenda", "A2b cancelar deixa tudo como estava");
    /* só consultar */
    escolher(api, rf);
    api.$("btnAgdOp_ver").onclick();
    ok(atual(api) === String(rf.id) && vista(api) === "SEFAZ Alagoas" && api.agdAba() === "plano" && !abertaJ(api), "A3b consultar abre o plano da Receita e não mexe na agenda");
    ok(/aberto para consulta\. A agenda continua com SEFAZ Alagoas/.test(api.$("toast").textContent), "A3c e o app confirma: " + api.$("toast").textContent);
    ok(!/Esta agenda é de|está fora dela/.test(tela(api)) && !api.$("edAgendaTopo").querySelector(".ed-passagem"), "A1 nenhuma faixa na agenda");
    ok(api.$("edAgendaTopo").querySelector(".ed-agenda-de").textContent === " · SEFAZ Alagoas", "A1a o título diz de quem ela é");
    api.hubPortasPintar();
    ok(/Receita Federal.*\+1/.test(api.$("btnEdTroca").textContent) && /Na agenda: SEFAZ Alagoas/.test(api.$("btnEdTroca").title), "A1b o botão do edital diz o aberto e, no balão, quem está na agenda: " + api.$("btnEdTroca").textContent + " / " + api.$("btnEdTroca").title);
    ok(/(^| )fora( |$)/.test(api.$("edAgendaTopo").querySelector(".ed-agenda-de").className), "A1e com o aberto fora dela, o nome de quem manda na agenda fica em destaque");
    api.hubAbrirEdital(sefaz.id); escolher(api, rf);
    ok(abertaJ(api), "A5c sem marcar a caixa, pergunta de novo na próxima vez");
    api.$("btnAgdOp_ver").onclick();
    /* (19.305.0) quem entra na agenda se escolhe no menu do edital; a janela leva até ele */
    api.$("edAgendaTopo").querySelector(".ed-agenda-de").onclick();
    ok(abertaJ(api) && /Receita Federal está fora da agenda/.test(api.$("agdTrocaTit").textContent) && !api.$("btnAgdOutros").hidden, "A2c tocar no nome de quem manda na agenda abre a mesma decisão, com 'escolher outros'");
    api.$("btnAgdOutros").onclick();
    ok(!abertaJ(api) && api.$("edTrocaPainel").hidden === false && api.$("fdAg_" + sefaz.id).checked === true && api.$("fdAg_" + rf.id).checked === false, "A2d que abre o menu do edital, com a chave 'na agenda' de cada um");
    /* estudar os dois */
    api.hubAbrirEdital(sefaz.id);
    escolher(api, rf);
    api.$("btnAgdOp_incluir").onclick();
    ok(vista(api) === "Receita Federal + SEFAZ Alagoas" && atual(api) === String(rf.id) && api.agdAba() === "agenda", "A3d estudar os dois: soma, abre a Receita e mostra a agenda: " + vista(api));
    ok(/2 de 3 editais · 20 h\/semana/.test(tela(api)), "A3e as horas são as que a janela disse");
    ok(api.$("edAgendaTopo").querySelector(".ed-agenda-de").textContent === "SEFAZ AlagoasReceita Federal", "A1c o título diz os dois (a legenda das cores): " + api.$("edAgendaTopo").querySelector(".ed-agenda-de").textContent);
    ok(desfazer(api) && vista(api) === "SEFAZ Alagoas", "A3f Desfazer devolve a lista");
    /* trocar */
    api.hubAbrirEdital(sefaz.id);
    escolher(api, rf);
    api.$("btnAgdOp_so").onclick();
    ok(vista(api) === "Receita Federal" && /Tributos RFB/.test(tela(api)) && !/Tributos SEFAZ/.test(tela(api)), "A3g trocar: só os assuntos da Receita: " + vista(api));
    ok(fotoPlanos(api) === planos, "A7 nenhuma das saídas mudou plano, texto ou progresso de edital nenhum");
    ok(desfazer(api) && vista(api) === "SEFAZ Alagoas", "A3h Desfazer volta à SEFAZ");
  }
  /* A4 longe da prova, A5, A6 e os nomes */
  {
    const { api, sefaz, rf, tj, esconder } = montar(60);
    const velho = api.edCriar("ISS Caruaru - X", ["# ISS Caruaru - X | prova: " + dia(-40) + " | horas: 10", "@ Português :: 3", "+ Crase :: 2"].join(NL));
    esconder(rf, tj);
    api.hubAbrirEdital(sefaz.id);
    escolher(api, rf);
    ok(!/agd-op-bom/.test(api.$("btnAgdOp_ver").className) && !/⚠/.test(api.$("btnAgdOp_so").textContent), "A4a longe da prova: sem recomendado e sem alerta");
    api.$("agdTrocaCorpo").querySelector("input").checked = true;
    api.$("btnAgdOp_ver").onclick();
    api.hubAbrirEdital(sefaz.id);
    escolher(api, rf);
    ok(!abertaJ(api) && atual(api) === String(rf.id) && vista(api) === "SEFAZ Alagoas", "A5 com 'sem perguntar de novo', abre direto para consulta");
    api.hubAbrirEdital(sefaz.id);
    escolher(api, tj);
    ok(abertaJ(api), "A5a vale só para a Receita: o TJ ainda pergunta");
    api.$("btnAgdCancelar").onclick();
    api.hubEdAlternar(tj.id); api.hubRender();
    escolher(api, rf);
    ok(abertaJ(api), "A5b a agenda mudou: volta a perguntar");
    api.$("btnAgdCancelar").onclick();
    escolher(api, tj);
    ok(!abertaJ(api) && atual(api) === String(tj.id), "A6 o que está na agenda abre direto");
    escolher(api, velho);
    ok(!abertaJ(api) && atual(api) === String(velho.id), "A6a o encerrado também");
    api.edCriar("SEFAZ Alagoas - Auditor de Controle", txt("SEFAZ2", dia(70)));
    ok(api.agdNome(sefaz) === "SEFAZ Alagoas - Auditor Fiscal 2026" && api.agdNome(rf) === "Receita Federal", "A1d dois cargos do mesmo concurso: o nome inteiro: " + api.agdNome(sefaz));
  }
  /* B: o filtro de disciplina por edital */
  {
    const { api, sefaz, rf, tj, esconder } = montar(20);
    esconder(rf, tj);
    /* o guardado antigo: só nomes */
    api.loja.setItem("eac_agenda_disc_ocultas", JSON.stringify(["Direito Constitucional"]));
    api.hubAbrirEdital(sefaz.id);
    ok(JSON.stringify(discs(api)) === JSON.stringify([sefaz.id + "|Direito Constitucional"]), "B1 o filtro antigo passa a ser do edital que está na agenda: " + JSON.stringify(discs(api)));
    ok(!/Direitos SEFAZ/.test(tela(api)) && /Crase SEFAZ/.test(tela(api)), "B1a e continua escondendo na SEFAZ");
    api.agdIncluir(rf);
    ok(/Direitos RFB/.test(tela(api)) && !/Direitos SEFAZ/.test(tela(api)), "B1b a Receita entra com Constitucional à vista; a da SEFAZ segue escondida");
    const donos = { "Direito Constitucional": [String(sefaz.id), String(rf.id)], "Português": [String(sefaz.id), String(rf.id)] };
    const nomes = Object.keys(donos);
    ok(api.hubDiscEscolhidas(nomes, donos).length === 2, "B1c escondida em um só: conta como à vista");
    /* abre a lista e toca nos botões (a lista lembra que está aberta) */
    let fx = api.hubFiltroDisciplina(nomes, donos);
    if (botoes(fx).length < 2) { botoes(fx)[0].onclick(); fx = api.hubFiltroDisciplina(nomes, donos); }
    const bt = (re) => botoes(api.hubFiltroDisciplina(nomes, donos)).find((b) => re.test(b.textContent));
    ok(/◐/.test(bt(/Direito Constitucional/).textContent) && /escondida só em: SEFAZ Alagoas/.test(bt(/Direito Constitucional/).title), "B1d o botão marca a metade e diz onde está escondida: " + bt(/Direito Constitucional/).title);
    bt(/Direito Constitucional/).onclick();
    ok(api.hubDiscEscolhidas(nomes, donos).join() === "Português" && discs(api).length === 2, "B1e tocar esconde nos dois, sem repetir: " + JSON.stringify(discs(api)));
    bt(/Direito Constitucional/).onclick();
    ok(discs(api).length === 0, "B1f tocar de novo mostra nos dois");
    /* as ações gerais não tocam em quem está fora da agenda */
    api.loja.setItem("eac_agenda_disc_ocultas", JSON.stringify([tj.id + "|Português"]));
    ok(!bt(/mostrar todas/), "B2 o filtro de quem está fora não acende o 'mostrar todas'");
    bt(/desmarcar todas/).onclick();
    ok(discs(api).length === 5 && api.hubDiscTudoOculto(nomes, donos), "B2a desmarcar todas: as duas, nos dois, e a do TJ fica: " + JSON.stringify(discs(api)));
    bt(/mostrar todas/).onclick();
    ok(JSON.stringify(discs(api)) === JSON.stringify([tj.id + "|Português"]), "B2b mostrar todas devolve só as da agenda: " + JSON.stringify(discs(api)));
  }
  /* B2c: o assunto igual nos dois editais se funde numa linha; escondido num, continua pelo outro */
  {
    const { api } = rodar();
    api.matIniciar(); api.edIniciar(); api.hubIniciar();
    const a = api.edCriar("SEFAZ Alagoas - X", ["# SEFAZ | prova: " + dia(20) + " | horas: 10", "@ Direito Constitucional :: 4", "+ Poder Judiciário :: 3", "@ Português :: 3", "+ Crase :: 2"].join(NL));
    const b = api.edCriar("Receita Federal - Y", ["# RFB | prova: " + dia(90) + " | horas: 10", "@ Direito Constitucional :: 4", "+ Poder Judiciário :: 3", "@ Auditoria :: 3", "+ Amostragem :: 2"].join(NL));
    api.loja.setItem("eac_agenda_disc_ocultas", JSON.stringify([a.id + "|Direito Constitucional"]));
    api.hubAbrirEdital(b.id);
    ok(/Poder Judiciário/.test(tela(api)), "B2c escondido na SEFAZ, o assunto repetido continua pela Receita");
  }
  /* C1: a objetiva passou, a discursiva vem: a dispensa de antes não vale mais */
  {
    const { api, sefaz, rf, tj, esconder } = montar(-1, dia(20));
    esconder(rf, tj);
    const f = api.agdFora(null, rf);
    const antes = f.vis.map((e) => e.id + "@" + dia(-1)).join(",");
    ok(f && f.sinal !== antes && f.sinal === sefaz.id + "@" + dia(20), "C1 o sinal segue a próxima prova (a discursiva): " + f.sinal);
    api.loja.setItem("eac_ag_passagens", JSON.stringify({ _fora: { [rf.id]: antes } }));
    ok(!api.agdFora(null, rf).visto, "C1a passada a objetiva, abrir a Receita volta a perguntar");
    api.loja.setItem("eac_ag_passagens", JSON.stringify({ _fora: "guardado pela 19.301.0" }));
    ok(api.agdFora(null, rf).visto === false, "C1b o formato antigo não atrapalha");
  }
  /* C2: a prova passou de vez */
  {
    const { api, sefaz, rf, tj, esconder } = montar(-1);
    esconder(rf, tj);
    api.loja.setItem("eac_edital_atual", "");
    api.hubAbrirEdital(rf.id);
    ok(vista(api) === "Receita Federal", "C2 com a Receita aberta, é ela que entra (não o TJ, de prova antes): " + vista(api));
    ok(/É esse mesmo que entra na agenda\?/.test(tela(api)) && !!api.hubPassagemAvisoEl(), "C2a e o aviso pergunta");
    const bs = botoes(api.hubPassagemAvisoEl());
    ok(bs.some((b) => b.id === "btnPassagemOk" && /manter só Receita Federal/.test(b.textContent)), "C2b o 'ok' diz o que mantém: " + bs.map((b) => b.textContent).join(" | "));
    ok(bs.length === 4, "C2c no máximo quatro botões (era um por edital): " + bs.length);
    bs.find((b) => b.id === "btnPassagemOutro").onclick();
    ok(!api.hubPassagemAvisoEl() && api.$("edTrocaPainel").hidden === false, "C2d 'escolher outro' abre o menu do edital");
    void sefaz;
  }
  /* E: A COR DE CADA EDITAL (19.346.0). "Assuntos de editais distintos têm visual muito similar" */
  {
    const { api, sefaz, rf, tj, esconder } = montar(14);
    [[sefaz, "2026-01-01"], [rf, "2026-02-01"], [tj, "2026-03-01"]].forEach(([e, d]) => { e.criado = d; });
    api.hubAbrirEdital(sefaz.id); api.agdAba("agenda"); api.hubPintarAgenda();
    const cls = (el, c) => (" " + String((el && el.className) || "") + " ").indexOf(" " + c + " ") >= 0;
    const todos = (raiz, c) => { const out = []; const ir = (x) => Array.from((x && x.children) || []).forEach((y) => { if (cls(y, c)) out.push(y); ir(y); }); ir(raiz); return out; };
    const topo = () => api.$("edAgendaTopo");
    const cor = (el) => (String(el.className).match(/(?:^| )edc-(\d)(?: |$)/) || [])[1];
    const m0 = api.edcMapa();
    ok(m0[sefaz.id] === 1 && m0[rf.id] === 2 && m0[tj.id] === 3, "E1 uma cor para cada, na ordem em que foram criados: " + JSON.stringify(m0));
    const tarefas = todos(topo(), "fd");
    const dono = { "SEFAZ Alagoas": m0[sefaz.id], "Receita Federal": m0[rf.id], "TJ PB": m0[tj.id] };
    const errada = tarefas.filter((x) => { const s = todos(x, "edc-selo")[0]; return !cls(x, "edc") || !s || String(dono[s.textContent]) !== cor(x) || cor(s) !== cor(x); });
    ok(tarefas.length >= 3 && !errada.length, "E1a toda tarefa tem a cor e o selo com o nome do edital dela: " + tarefas.length + " / " + errada.map((x) => x.textContent).join(" | "));
    ok(tarefas.every((x) => { const s = todos(x, "fd-sub")[0]; return cls(s.children[0], "edc-selo") && todos(s, "fd-tipo").length === 1 && !todos(s, "fd-resto").some((r) => /SEFAZ|Receita|TJ PB/.test(r.textContent)); }),
      "E1b o selo vem primeiro, o tipo continua escrito, e o nome não se repete no texto");
    ok(todos(topo(), "edc-leg").map((x) => x.textContent + cor(x)).sort().join() === "Receita Federal2,SEFAZ Alagoas1,TJ PB3", "E1c o cabeçalho é a legenda: " + todos(topo(), "edc-leg").map((x) => x.textContent + cor(x)).join());
    /* a visão Semana, dia por dia */
    api.loja.setItem("eac_agenda_vista", "semana"); api.loja.setItem("eac_estudo_dias", "7");
    api.hubPintarAgenda();
    ok(todos(topo(), "ed-sv-it").every((x) => cls(x, "edc") && todos(x, "edc-selo").length >= 1 && todos(x, "ed-sv-tipo").length === 1), "E1d na visão Semana também, com o tipo");
    api.loja.removeItem("eac_agenda_vista");
    /* tirar um da agenda, ou mudar a data da prova, não troca a cor dos outros */
    esconder(rf); api.hubPintarAgenda();
    ok(api.edcMapa()[tj.id] === 3 && api.edcMapa()[sefaz.id] === 1, "E2 tirar um da agenda não troca a cor dos outros");
    tj.texto = tj.texto.replace(dia(37), dia(3));
    ok(api.edcMapa()[tj.id] === 3, "E2a nem mudar a data da prova");
    /* com um só não há o que distinguir: a tela é a de antes */
    esconder(tj); api.hubPintarAgenda();
    ok(api.edcDaAgenda() === null && todos(topo(), "fd").length > 0 && !todos(topo(), "edc").length && !todos(topo(), "edc-selo").length, "E3 com um edital na agenda, nada muda");
    /* mais editais do que cores: ninguém repete cor; sobra o cinza, e quem está na agenda escolhe antes */
    const mais = [4, 5, 6].map((k) => { const e = api.edCriar("Novo " + k, txt("RFB", dia(100 + k))); e.criado = "2026-0" + k + "-01"; return e; });
    const m = api.edcMapa(), usadas = Object.keys(m).map((k) => m[k]).filter(Boolean);
    ok(usadas.length === 5 && new Set(usadas).size === 5 && Object.keys(m).length === 6, "E4 seis em andamento: cinco cores, sem repetir, e um cinza: " + JSON.stringify(m));
    ok(m[sefaz.id] === 1 && mais.every((e) => m[e.id] > 0), "E4a o cinza fica com quem está fora da agenda: " + JSON.stringify([m[rf.id], m[tj.id]]));
  }
  /* E5: o assunto que vale para dois editais leva os dois selos e as duas cores */
  {
    const { api } = rodar();
    api.matIniciar(); api.edIniciar(); api.hubIniciar();
    const a = api.edCriar("SEFAZ Alagoas - X", ["# SEFAZ Alagoas - X | prova: " + dia(20) + " | horas: 10", "@ Direito Constitucional :: 4", "+ Poder Judiciário :: 3"].join(NL));
    const b = api.edCriar("Receita Federal - Y", ["# Receita Federal - Y | prova: " + dia(90) + " | horas: 10", "@ Direito Constitucional :: 4", "+ Poder Judiciário :: 3"].join(NL));
    a.criado = "2026-01-01"; b.criado = "2026-02-01";
    const li = { className: "" };
    api.edcVestir(li, api.edcMapa(), a.id, [{ edital: b.id }]);
    ok(li.className === " edc edc-1 edc-e2", "E5 as duas cores: " + li.className);
    ok(api.edcSelos(api.edcMapa(), { edital: a.id, tambem: [{ edital: b.id }] }).map((x) => x.textContent).join() === "SEFAZ Alagoas,Receita Federal", "E5a e os dois nomes");
  }
  /* D1: o dia da prova */
  {
    const { api, sefaz } = montar(2, dia(23));
    const e = sefaz, p = dia(2), p2 = dia(23);
    const s1 = api.edSituacao(e, new Date(p + "T09:30:00"));
    ok(s1.fase === 1 && s1.dias === 0, "D1 na manhã da objetiva: fase 1, hoje: " + JSON.stringify({ f: s1.fase, d: s1.dias }));
    const s2 = api.edSituacao(e, new Date(p2 + "T09:30:00"));
    ok(s2.fase === 2 && s2.dias === 0 && s2.grupo === "proximo", "D1b na manhã da discursiva: ainda não encerrou: " + JSON.stringify({ f: s2.fase, d: s2.dias, g: s2.grupo }));
    ok(api.edSituacao(e, new Date(dia(24) + "T09:30:00")).grupo === "encerrado", "D1c no dia seguinte, encerra");
  }
  falhas.quantas = n;
  return falhas;
}

module.exports = { testes };
