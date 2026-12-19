/* =====================================================================
 * DE QUEM É ESTA AGENDA (19.301.0)
 *
 * O RELATO: "o edital da Receita está contextualizado em cima, mas a agenda ainda prioriza a SEFAZ AL".
 *
 * O QUE PRECISA SER VERDADE:
 *  A1. o edital aberto fora da agenda: o aviso diz os dois nomes; o aberto dentro dela, ou nenhum aberto, não tem aviso;
 *  A2. incluir, ver só e manter fazem o que dizem; "Desfazer" devolve tudo; "manter" não volta a perguntar até algo mudar;
 *  A3. a 15 dias ou menos da prova o conselho é manter (o primeiro botão); longe dela, incluir;
 *  A4. o botão dos editais diz o nome quando há um só; dois cargos do mesmo concurso usam o nome inteiro;
 *  B1. o filtro de disciplina é por edital: esconder na SEFAZ não esconde na Receita; o guardado antigo migra uma vez;
 *  B2. "mostrar todas" e "desmarcar todas" só mexem nos editais da agenda; o assunto ligado não some com o filtro do outro;
 *  C1. a objetiva passou e a discursiva vem: pergunta quem entra junto, uma vez; no dia da prova ainda não;
 *  C2. a prova passou e a agenda ficaria vazia: o aberto no topo vence a data, e dá para trocar no próprio aviso;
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

  /* A1 + A2, perto da prova (a situação do relato) */
  {
    const { api, sefaz, rf, tj, esconder } = montar(2);
    esconder(rf, tj);
    api.hubAbrirEdital(sefaz.id);
    ok(!api.agdForaEl(), "A1 com o edital da agenda aberto, sem aviso");
    api.hubAbrirEdital(rf.id);
    let av = api.agdForaEl();
    ok(av && /Esta agenda é de SEFAZ Alagoas\. Receita Federal, o edital aberto no topo, está fora dela/.test(av.textContent), "A1a o aviso diz os dois nomes: " + (av && av.textContent));
    ok(/Esta agenda é de SEFAZ Alagoas/.test(tela(api)), "A1b e está na tela, no alto da agenda");
    ok(/A prova de SEFAZ Alagoas é em 2 dias: vale manter/.test(av.textContent), "A3 perto da prova, o conselho é manter: " + av.textContent);
    ok(botoes(av)[0].id === "btnAgdManter" && /btn-min-ok/.test(botoes(av)[0].className) && botoes(av).filter((b) => /btn-min-ok/.test(b.className)).length === 1, "A3a e o primeiro botão (o único em destaque) é manter");
    api.hubPortasPintar();
    ok(/^SEFAZ Alagoas · /.test(api.$("portaTrilhaRes").textContent), "A1c a porta 'Trilha da semana' diz de quem são os tópicos: " + api.$("portaTrilhaRes").textContent);
    /* manter */
    botoes(av)[0].onclick();
    ok(vista(api) === "SEFAZ Alagoas" && !api.agdForaEl() && !/Esta agenda é de/.test(tela(api)), "A2 manter fecha o aviso e não muda a lista");
    api.hubRender();
    ok(!api.agdForaEl(), "A2a e redesenhar não pergunta de novo");
    api.hubAbrirEdital(tj.id);
    ok(/TJ PB, o edital aberto/.test((api.agdForaEl() || {}).textContent || ""), "A2b aberto outro edital fora dela, o aviso volta");
    /* a lista da agenda mudou: o "manter" valia para a de antes */
    api.hubAbrirEdital(rf.id);
    ok(!api.agdForaEl(), "A2b2 a Receita, já respondida, segue sem aviso");
    api.hubEdAlternar(tj.id); api.hubRender();
    ok(/Esta agenda é de SEFAZ Alagoas e TJ PB\./.test((api.agdForaEl() || {}).textContent || ""), "A2b3 entrou outro na agenda: o aviso volta, com os dois nomes");
    api.hubEdAlternar(tj.id); api.hubRender();
    /* incluir */
    api.hubAbrirEdital(tj.id);
    botoes(api.agdForaEl()).find((b) => b.id === "btnAgdIncluir").onclick();
    ok(vista(api) === "SEFAZ Alagoas + TJ PB 2026" && !api.agdForaEl(), "A2c incluir soma, sem tirar ninguém: " + vista(api));
    ok(/TJ PB entrou na agenda/.test(api.$("toast").textContent), "A2d e o app diz o que fez: " + api.$("toast").textContent);
    ok(desfazer(api) && vista(api) === "SEFAZ Alagoas", "A2e Desfazer devolve a lista: " + vista(api));
    /* ver só */
    api.hubAbrirEdital(rf.id);
    api.loja.removeItem("eac_ag_passagens");   /* o "manter" da Receita, de antes */
    botoes(api.agdForaEl()).find((b) => b.id === "btnAgdSo").onclick();
    ok(vista(api) === "Receita Federal", "A2f ver só a Receita: " + vista(api));
    ok(/RFB/.test(tela(api)) && !/Tributos SEFAZ/.test(tela(api)), "A2g e os tópicos na tela são os dela");
    ok(desfazer(api) && vista(api) === "SEFAZ Alagoas", "A2h Desfazer volta à SEFAZ");
  }
  /* A3 longe da prova, e A4 */
  {
    const { api, sefaz, rf, tj, esconder } = montar(60);
    esconder(rf, tj);
    api.hubAbrirEdital(rf.id);
    const av = api.agdForaEl();
    ok(av && botoes(av)[0].id === "btnAgdIncluir" && !/vale manter/.test(av.textContent), "A3b longe da prova, o destaque é incluir");
    ok(/⚙ SEFAZ Alagoas · 1 de 3 editais · 10 h\/semana/.test(tela(api)), "A4 o botão diz de quem é a agenda");
    api.agdIncluir(rf);
    ok(/⚙ 2 de 3 editais · 20 h\/semana/.test(tela(api)), "A4a com dois, volta ao número");
    api.edCriar("SEFAZ Alagoas - Auditor de Controle", txt("SEFAZ2", dia(70)));
    ok(api.agdNome(sefaz) === "SEFAZ Alagoas - Auditor Fiscal 2026" && api.agdNome(rf) === "Receita Federal", "A4b dois cargos do mesmo concurso: o nome inteiro: " + api.agdNome(sefaz));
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
  /* C1: a objetiva passou, a discursiva vem */
  {
    const { api, sefaz, rf, tj, esconder } = montar(-1, dia(20));
    const s = api.edSituacao(api.hubEditaisNaVista().find((e) => e.id === sefaz.id) || sefaz);
    if (s.fase !== 2) ok(false, "C1 (montagem) o edital não está na fase 2: " + JSON.stringify({ f: s.fase, g: s.grupo }));
    esconder(rf, tj);
    api.hubAbrirEdital(rf.id);
    ok(!/Esta agenda é de/.test(tela(api)) && /Qual edital entra junto\?/.test(tela(api)), "C1 a pergunta aparece, e só ela (um aviso por vez)");
    const el = api.agdFaseEl();
    ok(el && /A prova objetiva de SEFAZ Alagoas foi em/.test(el.textContent), "C1a diz a data da objetiva e da discursiva: " + (el && el.textContent));
    const bs = botoes(el);
    ok(/incluir Receita Federal \(prova em 93 dias\)/.test(bs[0].textContent) && /incluir TJ PB/.test(bs[1].textContent), "C1b o aberto no topo vem primeiro, depois o de prova mais próxima: " + bs.map((x) => x.textContent).join(" | "));
    bs[0].onclick();
    ok(vista(api) === "Receita Federal + SEFAZ Alagoas" && !api.agdFaseEl(), "C1c a escolhida entra junto e a pergunta não volta: " + vista(api));
    ok(desfazer(api) && vista(api) === "SEFAZ Alagoas" && !!api.agdFaseEl(), "C1d Desfazer devolve a lista e a pergunta");
    botoes(api.agdFaseEl()).slice(-1)[0].onclick();
    ok(!api.agdAvisoEl() && vista(api) === "SEFAZ Alagoas", "C1e 'manter só' responde os dois avisos de uma vez");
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
    bs.find((b) => b.id === "btnPassagemPara_" + tj.id).onclick();
    ok(vista(api) === "TJ PB 2026" && !api.hubPassagemAvisoEl(), "C2c trocar põe o TJ no lugar dela: " + vista(api));
    ok(desfazer(api) && vista(api) === "Receita Federal" && !!api.hubPassagemAvisoEl(), "C2d Desfazer devolve a lista e o aviso");
    void sefaz;
  }
  /* D1: o dia da prova */
  {
    const { api, sefaz } = montar(2, dia(23));
    const e = sefaz, p = dia(2), p2 = dia(23);
    const s1 = api.edSituacao(e, new Date(p + "T09:30:00"));
    ok(s1.fase === 1 && s1.dias === 0, "D1 na manhã da objetiva: fase 1, hoje: " + JSON.stringify({ f: s1.fase, d: s1.dias }));
    ok(!api.agdFase(new Date(p + "T09:30:00")), "D1a e a pergunta 'quem entra junto' não aparece no dia");
    const s2 = api.edSituacao(e, new Date(p2 + "T09:30:00"));
    ok(s2.fase === 2 && s2.dias === 0 && s2.grupo === "proximo", "D1b na manhã da discursiva: ainda não encerrou: " + JSON.stringify({ f: s2.fase, d: s2.dias, g: s2.grupo }));
    ok(api.edSituacao(e, new Date(dia(24) + "T09:30:00")).grupo === "encerrado", "D1c no dia seguinte, encerra");
  }
  falhas.quantas = n;
  return falhas;
}

module.exports = { testes };
