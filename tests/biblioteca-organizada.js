/* =====================================================================
 * A BIBLIOTECA DE LEIS ORGANIZADA (19.230.0)
 *
 * O RELATO: na pasta do edital, "lista" mostrava 2 leis e "por disciplina" 11, com a fileira dizendo "Todas · 24"; a
 * faixa do que falta abria no meio da tela (e ficava aberta), com as leis que faltam repetidas em dois blocos e mais
 * três blocos soltos ("Já dentro…", "Citadas em tópicos sem ligação", "Pedir à IA") entre o aviso e as disciplinas.
 *
 * O QUE PRECISA SER VERDADE:
 *  1. Um só conjunto por edital: o chip da pasta, a fileira da leitura, a lista e a vista por disciplina contam e
 *     mostram as mesmas leis (as que o edital cita, as ligadas a tópicos dele e as da pasta).
 *  2. Duas abas: "Estudar" (as leis, com os filtros) e "Pendências" (o que falta incluir, ligar ou conferir); a faixa
 *     do que falta leva à aba, em vez de abrir no meio da lista; nas Pendências, a barra de filtros sai.
 *  3. A lei que falta aparece uma vez só (em "Faltam na biblioteca"); a lista das citadas aponta para lá.
 *  4. Uma barra de filtros: leitura, cobrança (citadas no edital · prováveis pelo assunto · fora do edital), ordem
 *     (peso no edital · menos lidas · nome) e agrupar — cada opção com a contagem —, "limpar filtros", e a escolha
 *     lembrada POR PASTA.
 *  5. Navegar pelas disciplinas: recolher/abrir todas e um atalho por disciplina.
 *  6. O nome da lei sem a sobra de separador no fim ("Lei Complementar 214/2025 -").
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const NL = String.fromCharCode(10);

  const { api } = rodar();
  api.matIniciar(); api.edIniciar(); api.leiIniciar && api.leiIniciar();
  api.ledIniciar();
  const e = api.edCriar("ISS", ["# ISS Caruaru | prova: 2027-06-01 | horas: 20", "@ Direito Constitucional :: 3", "+ Repartição de receitas :: 3 :: Art. 3º da CF",
    "@ Sistema Tributário :: 5", "+ Suspensão do crédito :: 5 :: Arts. 3 a 5 do CTN", "++ Moratória :: 4 :: art. 7º do CTN", "+ Imunidades :: 4 :: CF e LC 116/03",
    "+ Dívida ativa :: 3 :: Lei 6.830/80"].join(NL));
  const arts = (k) => Array.from({ length: k }, (_, i) => "Art. " + (i + 1) + "º Texto do artigo " + (i + 1) + ".").join(NL);
  const chS = api.matChave("Sistema Tributário", "Suspensão do crédito");
  const chI = api.matChave("Sistema Tributário", "Imunidades");
  const ctn = api.leiGuardar({ nome: "Lei 5.172/1966 - Código Tributário Nacional", apelido: "CTN", texto: arts(12), topicos: [chS] });
  const cf = api.leiGuardar({ nome: "Constituição Federal", apelido: "CF", texto: arts(10), topicos: [] });
  const lef = api.leiGuardar({ nome: "Lei 6.830/1980 - LEF", texto: arts(8), topicos: [] });
  /* ligada a um tópico, mas o edital não a cita: "fora do edital" */
  const sol = api.leiGuardar({ nome: "Lei 9.999/2020 - Lei solta - ", texto: arts(5), topicos: [chI] });
  /* fora do edital, sem tópico: fica só em "Todas as pastas" */
  api.leiGuardar({ nome: "Lei 1.111/2001 - Outra", texto: arts(3), topicos: [] });
  api.leiParar(ctn.id, "3", 2);

  const dentro = (cx, id) => (api.$(cx) ? api.$(cx).querySelectorAll("button").filter((b) => b.id === id)[0] : null);
  const chipEd = () => api.$("leiBibPastas").querySelectorAll("button").filter((b) => /📋 ISS/.test(b.textContent))[0];
  const nomes = () => api.$("leiBibLista").querySelectorAll(".lei-bib-tit").map((x) => x.textContent.replace(/\s*\d+% lida.*$/, "")).join(" | ");
  const est = () => ["todas", "nao", "lendo", "ok"].map((k) => (dentro("leiBibEstados", "btnLeiBibE_" + k) || {}).textContent).join(" | ");

  /* 1. UM SÓ CONJUNTO */
  api.leiBibVistaTrocar("lista");
  api.leiBibAbrir();
  ok(chipEd() && /· 4$/.test(chipEd().textContent), "O1 o chip da pasta do edital conta as leis do edital (4), não só as ligadas a tópicos (2): " + (chipEd() && chipEd().textContent));
  chipEd().onclick();
  ok(nomes().split(" | ").length === 4 && !/1\.111/.test(nomes()), "O1a a LISTA da pasta mostra as mesmas 4 (a que o edital não tem fica de fora): " + nomes());
  ok(/^Todas · 5 \|/.test(est()) && /Faltam incluir · 1/.test(api.$("leiBibEstados").textContent), "O1b a fileira da leitura conta as da pasta, não a biblioteca inteira (4 guardadas + a LC 116 que falta): " + est());
  api.leiBibVistaTrocar("disc");
  const naDisc = new Set(api.$("ledCorpo").querySelectorAll("div").filter((x) => /^ledLei_/.test(x.id || "")).map((x) => x.id.replace(/^ledLei_\d+_/, "")));
  ok(naDisc.size === 4 && [ctn.id, cf.id, lef.id, sol.id].every((id) => naDisc.has(id)), "O1c por disciplina, as mesmas 4: " + Array.from(naDisc).join());
  ok(/^Todas · 5 \|/.test(est()) && /4 lei\(s\)/.test(api.$("ledResumo").textContent) && /2 ligada\(s\) a tópicos · 2 sem vínculo/.test(api.$("ledResumo").textContent),
    "O1d o resumo diz quantas estão ligadas a tópicos: " + api.$("ledResumo").textContent);
  const C = api.ledConjunto(api.ledModelo(e.id));
  ok(C.length === 4 && C.find((c) => c.id === sol.id).cob === "fora" && C.find((c) => c.id === cf.id).cob === "expresso", "O1e o conjunto diz como o edital cobra cada lei");

  /* 2. AS ABAS */
  const aba = (k) => dentro("leiBibAbas", "btnLeiBibAba_" + k);
  ok(!api.$("leiBibAbas").hidden && aba("estudar").getAttribute("aria-selected") === "true" && /Estudar · 4/.test(aba("estudar").textContent) && /Pendências · \d+/.test(aba("pend").textContent),
    "O2 a pasta do edital tem as abas Estudar e Pendências (com a contagem): " + api.$("leiBibAbas").textContent);
  ok(api.$("ledPendCorpo").hidden === true && api.$("ledTopo").hidden === false && api.$("leiBibFiltros").hidden === false, "O2a em Estudar: o topo e os filtros à vista, as pendências não");
  ok(api.$("btnLedPend") && !api.$("btnLedPend").getAttribute("aria-expanded"), "O2b a faixa do que falta não abre nada no lugar: ela leva à aba");
  aba("pend").onclick();
  ok(api.$("ledPendCorpo").hidden === false && api.$("ledEstudo").hidden === true && api.$("ledTopo").hidden === true && api.$("leiBibFiltros").hidden === true && api.$("leiBibFiltrosBox").hidden === true,
    "O2c em Pendências: só as pendências, sem a barra de filtros nem o topo");
  ok(/Faltam na biblioteca · 1/.test(api.$("ledLac").textContent) && api.$("ledLac").open === true, "O2d o primeiro bloco é o que falta incluir, aberto");
  /* 3. a que falta aparece uma vez */
  const cit = api.$("ledCit");
  ok(cit && !cit.querySelectorAll("div").some((x) => x.id === "ledCit_lc_116") && /1 que falta\(m\) na biblioteca estão em “Faltam na biblioteca”/.test(cit.textContent)
    && api.$("ledLac").querySelectorAll("div").some((x) => x.id === "ledLac_lc_116"), "O3 a LC 116 que falta fica só em 'Faltam na biblioteca'; as citadas apontam para lá");
  const ordemBlocos = api.$("ledPendCorpo").children.map((x) => x.id).filter(Boolean);
  ok(ordemBlocos.indexOf("ledLac") >= 0 && ordemBlocos.indexOf("ledLac") < ordemBlocos.indexOf("ledCit") && ordemBlocos.indexOf("ledCit") < ordemBlocos.indexOf("ledIa"),
    "O3a os blocos na ordem do que pede ação (falta → citadas → … → IA): " + ordemBlocos.join(" > "));
  aba("estudar").onclick();
  ok(api.$("ledPendCorpo").hidden === true && api.$("ledEstudo").hidden === false, "O3b volta para Estudar");

  /* 4. OS FILTROS: cobrança, ordem, limpar e a memória por pasta */
  api.leiBibVistaTrocar("lista");
  const cob = (k) => dentro("leiBibCob", "btnLeiBibCob_" + k);
  ok(!api.$("leiBibCobLin").hidden && /citadas no edital · 4/.test(cob("expresso").textContent) && /fora do edital · 1/.test(cob("fora").textContent) && !cob("assunto"),
    "O4 a cobrança conta cada tipo (e esconde o tipo sem nenhuma): " + api.$("leiBibCob").textContent);
  cob("fora").onclick();
  ok(nomes() === "Lei 9.999/2020 - Lei solta" && /^Todas · 1 \|/.test(est()), "O4a 'fora do edital' na lista: só a lei solta, e a leitura conta com o filtro: " + nomes() + " / " + est());
  ok(!api.$("btnLeiBibLimpar").hidden, "O4b com filtro ligado, aparece 'limpar filtros'");
  cob("todas").onclick();
  const ordem = (k) => dentro("leiBibOrdem", "btnLeiBibOrdem_" + k);
  ok(ordem("padrao") && /peso no edital/.test(ordem("padrao").textContent) && /^Lei 5\.172/.test(nomes()), "O4c a ordem de sempre, no edital, é o peso: " + nomes());
  ordem("progresso").onclick();
  ok(/Lei 5\.172[^|]*$/.test(nomes()), "O4d 'menos lidas primeiro' põe a começada no fim: " + nomes());
  ordem("nome").onclick();
  ok(/^Constituição Federal \| Lei 5\.172/.test(nomes()), "O4e 'nome': em ordem alfabética: " + nomes());
  const guardado = JSON.parse(api.loja.getItem("eac_lb_filtros") || "{}");
  ok(Object.keys(guardado).some((k) => /^ed:/.test(k) && guardado[k].ordem === "nome"), "O4f a escolha fica lembrada nesta pasta: " + JSON.stringify(guardado));
  api.$("leiBibPastas").querySelectorAll("button")[0].onclick();
  ok(api.leiBibFiltrosAtuais().ordem === "padrao" && !dentro("leiBibOrdem", "btnLeiBibOrdem_nome") && api.$("leiBibCobLin").hidden === true && api.$("leiBibAbas").hidden === true,
    "O4g em 'Todas as pastas' vale a ordem dela (sem cobrança, sem abas e sem o 'nome' repetido)");
  ok(/^Todas · 5 \|/.test(est()), "O4h fora do edital, a leitura conta todas as leis: " + est());
  chipEd().onclick();
  ok(api.leiBibFiltrosAtuais().ordem === "nome", "O4i de volta à pasta do edital, a ordem dela volta");
  api.$("btnLeiBibLimpar").onclick();
  ok(api.leiBibFiltrosAtuais().ordem === "padrao" && api.$("btnLeiBibLimpar").hidden === true, "O4j 'limpar filtros' volta tudo ao padrão e some");

  /* 5. NAVEGAR PELAS DISCIPLINAS */
  api.leiBibVistaTrocar("disc");
  const nav = api.$("ledNav");
  ok(nav && dentro("ledNav", "btnLedIr_0") && /Sistema Tributário · 4/.test(dentro("ledNav", "btnLedIr_0").textContent) && /recolher todas/.test(dentro("ledNav", "btnLedNavTodas").textContent),
    "O5 a navegação: recolher todas e um atalho por disciplina, com quantas leis: " + (nav && nav.textContent));
  dentro("ledNav", "btnLedNavTodas").onclick();
  const discs = () => api.$("ledEstudo").querySelectorAll("details").filter((x) => /^ledDisc_\d/.test(x.id || ""));
  ok(discs().length === 2 && discs().every((d) => d.open === false) && /abrir todas/.test(dentro("ledNav", "btnLedNavTodas").textContent), "O5a 'recolher todas' fecha os grupos");
  dentro("ledNav", "btnLedIr_1").onclick();
  ok(discs().filter((d) => d.id === "ledDisc_1")[0].open === true, "O5b o atalho abre o grupo da disciplina");
  dentro("ledNav", "btnLedNavTodas").onclick();

  /* 6. O NOME */
  ok(api.leiNomeVisivel("Lei Complementar 214/2025 - ") === "Lei Complementar 214/2025" && api.leiNomeVisivel("Lei 8.137/1990") === "Lei 8.137/1990" && api.leiNomeVisivel("CF —") === "CF",
    "O6 o nome sem a sobra do separador");
  ok(api.$("ledCorpo").querySelectorAll(".led-lei-nome").some((x) => /^Lei 9\.999\/2020 - Lei solta(?! -)/.test(x.textContent)), "O6a e o cartão mostra assim");

  /* os textos, nas duas línguas */
  ["lei_bib_aba_estudar", "lei_bib_aba_pend", "lei_bib_aba_pend_ok", "lei_bib_aba_aj", "lei_bib_rot_leitura", "lei_bib_rot_cob", "lei_bib_rot_ordem", "lei_bib_rot_agrupar",
    "lei_bib_cob_todas", "lei_bib_cob_expresso", "lei_bib_cob_assunto", "lei_bib_cob_fora", "lei_bib_cob_aj", "lei_bib_ordem_padrao_ed", "lei_bib_ordem_progresso",
    "lei_bib_ordem_nome", "lei_bib_limpar", "led_pend_ver", "led_pend_intro", "led_resumo_lig", "led_cit_faltam_acima", "led_nav_recolher", "led_nav_abrir", "led_nav_ir_aj",
    "lei_bib_e_falta", "led_falta_tag", "led_falta_tag_tip", "led_falta_em", "led_disc_falta"].forEach((k) =>
    ["pt", "en"].forEach((l) => { api.setLanguage(l); ok(api.t(k) && api.t(k) !== k, "O7 falta " + k + " em " + l); }));
  api.setLanguage("pt");

  /* 8. (19.231.0) A ORDEM DAS PASTAS DE EDITAL: a prova mais próxima primeiro; as sem data depois; as passadas no fim */
  {
    const r2 = rodar();
    const a2 = r2.api;
    a2.matIniciar(); a2.edIniciar(); a2.leiIniciar && a2.leiIniciar();
    const dia = (k) => { const d = new Date(); d.setDate(d.getDate() + k); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
    const ed = (nome, cab) => a2.edCriar(nome, ["# " + nome + cab + " | horas: 10", "@ Direito Tributário :: 3", "+ Tópico de " + nome + " :: 3"].join(NL));
    ed("Alfa longe", " | prova: " + dia(200));
    ed("Beta sem data", "");
    ed("Gama perto", " | prova: " + dia(30));
    ed("Delta passada antiga", " | prova: " + dia(-300));
    ed("Aaa sem data", "");
    ed("Epsilon passada recente", " | prova: " + dia(-10));
    ed("Zeta mais perto", " | prova: " + dia(5));
    const ordem = a2.pasTodas().filter((p) => p.edital).map((p) => p.nome);
    ok(ordem.join(" | ") === "Zeta mais perto | Gama perto | Alfa longe | Aaa sem data | Beta sem data | Epsilon passada recente | Delta passada antiga",
      "O8 as pastas de edital: a prova mais próxima primeiro, as sem data depois (pelo nome), as passadas no fim (a mais recente antes): " + ordem.join(" | "));
    /* a fileira da biblioteca segue a mesma ordem (as passadas ficam atrás do "＋ de provas já passadas") */
    const arts = (k) => Array.from({ length: k }, (_, i) => "Art. " + (i + 1) + "º Texto.").join(NL);
    ["Alfa longe", "Beta sem data", "Gama perto", "Aaa sem data", "Zeta mais perto"].forEach((nm) =>
      a2.leiGuardar({ nome: "Lei de " + nm, texto: arts(3), topicos: [a2.matChave("Direito Tributário", "Tópico de " + nm)] }));
    a2.leiBibAbrir();
    const chips = a2.$("leiBibPastas").querySelectorAll("button").map((b) => b.textContent).filter((x) => /^📋/.test(x)).map((x) => x.replace(/^📋 /, "").replace(/ · \d+$/, ""));
    ok(chips.join(" | ") === "Zeta mais perto | Gama perto | Alfa longe | Aaa sem data | Beta sem data", "O8a a fileira da biblioteca na mesma ordem: " + chips.join(" | "));
  }

  /* 9. (19.231.0) A LEI QUE FALTA, JUNTO DAS OUTRAS: na disciplina dela, com o selo; a disciplina só com leis faltando
   *    aparece; "⚠ Faltam incluir" mostra só elas; a lista também as traz */
  {
    const r3 = rodar();
    const a3 = r3.api;
    a3.matIniciar(); a3.edIniciar(); a3.leiIniciar && a3.leiIniciar(); a3.ledIniciar();
    const d40 = (() => { const d = new Date(); d.setDate(d.getDate() + 40); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); })();
    const e3 = a3.edCriar("PEND", ["# PEND | prova: " + d40 + " | horas: 10", "@ Direito Tributário :: 5", "+ CTN geral :: 5 :: Arts. 1 a 3 do CTN", "+ ISS :: 3 :: LC 116/03",
      "@ Legislação Tributária Estadual :: 4", "+ ICMS estadual :: 4 :: Lei 5.900/1996", "+ ITCD :: 3 :: Lei 5.077/1989"].join(NL));
    const arts3 = (k) => Array.from({ length: k }, (_, i) => "Art. " + (i + 1) + "º Texto.").join(NL);
    const ctn3 = a3.leiGuardar({ nome: "Lei 5.172/1966 - Código Tributário Nacional", apelido: "CTN", texto: arts3(5), topicos: [a3.matChave("Direito Tributário", "CTN geral")] });
    a3.leiBibVistaTrocar("disc");
    a3.ledAbrir(e3.id);
    const corpo = () => a3.$("ledEstudo");
    const grupos = () => corpo().querySelectorAll("details").filter((x) => /^ledDisc_/.test(x.id || ""));
    const faltasEm = (g) => g.querySelectorAll("div").filter((x) => /^ledFalta_/.test(x.id || ""));
    const leisEm = (g) => g.querySelectorAll("div").filter((x) => /^ledLei_/.test(x.id || ""));
    const gs = grupos();
    const gTrib = gs.filter((g) => /Direito Tributário/.test(g.textContent))[0];
    const gEst = gs.filter((g) => /Legislação Tributária Estadual/.test(g.textContent))[0];
    ok(gs.length === 2 && gTrib && gEst && gs.indexOf(gTrib) < gs.indexOf(gEst), "P1 a disciplina só com leis faltando aparece, no lugar do peso dela: " + gs.map((g) => g.id).join());
    ok(gEst && leisEm(gEst).length === 0 && faltasEm(gEst).length === 2 && /⚠ 2 a incluir/.test(gEst.textContent), "P1a nela, as 2 leis que faltam, e o cabeçalho diz quantas");
    const cardLc = gTrib && faltasEm(gTrib)[0];
    ok(gTrib && leisEm(gTrib).some((x) => x.id.slice(-ctn3.id.length) === ctn3.id) && faltasEm(gTrib).length === 1 && /LC 116|Complementar 116/.test(cardLc.textContent),
      "P1b na disciplina com lei guardada, a que falta vem junto, depois das guardadas");
    ok(cardLc && cardLc.querySelectorAll("span").some((s) => /led-tag-pendente/.test(s.className || "") && /pendente de inclusão/.test(s.textContent))
      && cardLc.querySelectorAll("button").some((b) => /^btnLedFaltaInc_/.test(b.id)) && cardLc.querySelectorAll("button").some((b) => /^btnLedFaltaDisp_/.test(b.id)) && /citada em 1 tópico\(s\): ISS/.test(cardLc.textContent),
      "P2 o cartão da que falta: o selo 'pendente de inclusão', onde o edital a cita, '＋ incluir' e 'dispensar' ali mesmo: " + (cardLc && cardLc.textContent));
    const ir = a3.$("ledNav").querySelectorAll("button").filter((b) => /Legislação Tributária Estadual/.test(b.textContent))[0];
    ok(ir && /Legislação Tributária Estadual · ⚠2/.test(ir.textContent) && /led-nav-falta/.test(ir.className), "P2a o atalho da disciplina diz quantas faltam: " + (ir && ir.textContent));
    const estE = (k) => a3.$("leiBibEstados").querySelectorAll("button").filter((b) => b.id === "btnLeiBibE_" + k)[0];
    ok(estE("falta") && /Faltam incluir · 3/.test(estE("falta").textContent) && /Todas · 4/.test(estE("todas").textContent), "P3 a leitura conta as que faltam: " + a3.$("leiBibEstados").textContent);
    estE("falta").onclick();
    ok(grupos().length === 2 && grupos().every((g) => !leisEm(g).length) && grupos().reduce((s, g) => s + faltasEm(g).length, 0) === 3, "P3a '⚠ Faltam incluir' mostra só as que faltam, em cada disciplina");
    estE("nao").onclick();
    ok(grupos().length === 1 && !faltasEm(grupos()[0]).length && leisEm(grupos()[0]).length === 1, "P3b 'não começadas' não mistura as que faltam");
    estE("todas").onclick();
    /* a lista também as traz */
    a3.leiBibVistaTrocar("lista");
    const naLista = a3.$("leiBibLista").querySelectorAll("div").filter((x) => /^ledFalta_l_/.test(x.id || ""));
    ok(naLista.length === 3 && a3.$("leiBibLista").querySelectorAll(".lei-bib-tit").length === 1, "P4 na vista lista, as 3 que faltam junto da guardada");
    a3.leiBibVistaTrocar("disc");
    /* dispensar ali mesmo */
    const g2 = grupos().filter((g) => /Legislação Tributária Estadual/.test(g.textContent))[0];
    const bd = faltasEm(g2)[0].querySelectorAll("button").filter((b) => /^btnLedFaltaDisp_/.test(b.id))[0];
    bd.onclick();
    const g3 = grupos().filter((g) => /Legislação Tributária Estadual/.test(g.textContent))[0];
    ok(g3 && faltasEm(g3).length === 1 && Object.keys(a3.ledDispensadas(e3.id)).length === 1, "P5 'dispensar' no cartão tira a lei da disciplina (e fica nas dispensadas)");
    ok(a3.$("ledLac") && /Faltam na biblioteca · 2/.test(a3.$("ledLac").textContent), "P5a e a aba Pendências conta o mesmo");
  }

  /* 10. (19.231.0) AS INFRALEGAIS citadas no edital: resolução, instrução normativa, portaria (com o órgão) */
  {
    const r4 = rodar();
    const a4 = r4.api;
    a4.matIniciar(); a4.edIniciar(); a4.leiIniciar && a4.leiIniciar(); a4.ledIniciar();
    const txt = "Resolução CGIBS nº 6/2026, alterada pela Resolução CGIBS nº 13/2026 (Regulamento do IBS); Instrução Normativa RFB nº 2.121/2022; Portaria Conjunta RFB/PGFN nº 1/2023";
    const men = a4.ledMencoes(txt);
    ok(["Resolução CGIBS nº 6/2026", "Resolução CGIBS nº 13/2026", "Instrução Normativa RFB nº 2.121/2022", "Portaria Conjunta RFB/PGFN nº 1/2023"].every((x) => men.indexOf(x) >= 0),
      "Q1 a menção reconhece resolução, instrução normativa e portaria, com o órgão: " + JSON.stringify(men));
    ok(a4.ledChaveLacuna("Resolução CGIBS nº 6/2026") === "resolucao-cgibs:6" && a4.ledChaveLacuna("Resolução CMN nº 6/2026") === "resolucao-cmn:6"
      && a4.ledChaveLacuna("Instrução Normativa RFB nº 2.121/2022") === "in-rfb:2121" && a4.ledChaveLacuna("Lei nº 5.900/1996") === "lei:5900",
      "Q1a a chave da infralegal leva o órgão (a de lei continua a mesma)");
    const e4 = a4.edCriar("R", ["# R | horas: 10", "@ Reforma Tributária :: 4", "+ Regulamento do IBS :: 5 :: Resolução CGIBS nº 6/2026, alterada pela Resolução CGIBS nº 13/2026"].join(NL));
    let M4 = a4.ledModelo(e4.id);
    ok(M4.lacunas.some((G) => G.chave === "resolucao-cgibs:6") && M4.lacunas.some((G) => G.chave === "resolucao-cgibs:13"), "Q2 fora da biblioteca, as resoluções ficam pendentes de inclusão");
    const res = a4.leiGuardar({ nome: "Resolução CGIBS 6/2026", texto: "Art. 1º Texto.\nArt. 2º Texto.", topicos: [] });
    M4 = a4.ledModelo(e4.id);
    ok(!M4.lacunas.some((G) => G.chave === "resolucao-cgibs:6") && M4.disciplinas.some((D) => D.lista.some((x) => x.id === res.id)), "Q2a guardada, a Resolução CGIBS 6/2026 entra na disciplina do tópico que a cita");
  }

  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };
