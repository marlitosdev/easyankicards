/* =====================================================================
 * (19.275.0) A LISTA DE QUESTÕES EM PÁGINAS E O BIZU NUMA JANELA
 *
 * O RELATO: a lista "está abrindo e mostrando uma lista enorme de questões, fazendo até mesmo a barra de rolagem ficar
 * gigante sem necessidade já que tem filtros"; e o bizu "ao abrir está tomando a maioria do espaço da página e
 * arrastando para baixo o restante de interface".
 *
 * O QUE PRECISA SER VERDADE:
 *  L1 a lista mostra 20 questões e, no fim, quantas aparecem de quantas e "mostrar mais 20 (faltam N)";
 *  L2 "mostrar mais" soma 20; na última página o botão some;
 *  L3 trocar um filtro volta para as 20 primeiras; responder/gravar sem trocar filtro mantém a página;
 *  L4 "Responder as N" continua contando todas as filtradas, não só as visíveis;
 *  B1 o bizu abre numa janela (dlgQsBizu), com título, contagem e de onde vêm as dicas;
 *  B2 o botão do caderno só diz "ver como bizu (N)" — fechar é na janela; fechar deixa o estado em dia;
 *  B3 pela véspera da Revisão 360, a janela abre com todo o caderno do edital, sem mexer nos filtros da aba;
 *  B4 sem dica nenhuma no escopo, não abre janela vazia: avisa.
 * (19.278.0)
 *  S  a situação é UMA escolha (todas · inéditas · errei na última · caderno), com quantas cada uma dá;
 *  R  "Responder 20 (de N)": o bloco que o app escolhe (erradas/chutes, inéditas, acertadas mais antigas), tamanho guardado;
 *  C  "como criar?" só com o banco vazio;
 *  M  no celular, os filtros recolhidos atrás de "Filtros (N ativos)".
 * (19.279.0)
 *  H  o bloco pela metade vira uma faixa "⏸ Você parou … ▶ continuar" acima da lista (✕ esconde); o histórico sai do
 *     meio da tela e abre numa janela pelo "📋 ver blocos (N)", por data (Hoje, Ontem, Nos últimos 7 dias, Antes),
 *     20 por vez, com a barrinha do acerto, "continuar" nos interrompidos e "refazer (mesmo filtro)".
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const NL = String.fromCharCode(10);
  const T = (d, acertou) => ({ q: "2026-11-" + String(d).padStart(2, "0") + "T10:00:00Z", resp: "C", acertou });

  /* ---------------- L: a lista em páginas ---------------- */
  {
    const { api } = rodar();
    api.matIniciar(); api.qsUiIniciar();
    const qs = [];
    for (let i = 1; i <= 45; i++) qs.push({ id: "q" + i, enunciado: "Questão número " + i + " sobre o tema.", gabarito: "C", tipo: "ce",
      disciplina: i <= 30 ? "Financeiro" : "Tributário", topico: "T", chave: (i <= 30 ? "financeiro" : "tributario") + "›t", tentativas: [T(1, false)] });
    api.qsBancoPor(qs);
    api.qsUiRender();
    const itens = () => api.$("qsLista").querySelectorAll(".qs-item").length;
    const mais = () => api.$("qsLista").querySelectorAll("button").find((b) => b.id === "btnQsListaMais");
    const pe = () => api.$("qsLista").querySelectorAll(".qs-lista-mais")[0];
    ok(itens() === 20, "L1 a lista começa com 20: " + itens());
    ok(mais() && /mostrar mais 20 \(faltam 25\)/.test(mais().textContent) && pe() && /Mostrando 20 de 45/.test(pe().textContent),
      "L1b o fim da página diz quantas e quantas faltam: " + (pe() && pe().textContent));
    ok(/Responder as 45|45/.test(api.$("btnQsResponderTudo").textContent), "L4 'Responder' conta todas as filtradas: " + api.$("btnQsResponderTudo").textContent);
    (mais() || { onclick() {} }).onclick();
    ok(itens() === 40 && mais() && /mostrar mais 5 \(faltam 5\)/.test(mais().textContent), "L2 mais 20, e o último lote diz o que sobra: " + itens() + " · " + (mais() && mais().textContent));
    api.qsUiRender();
    ok(itens() === 40, "L3b redesenhar sem trocar filtro mantém a página: " + itens());
    (mais() || { onclick() {} }).onclick();
    ok(itens() === 45 && !mais() && !pe(), "L2b a última página, sem botão: " + itens());
    api.qsUiCadernoAbrir();
    ok(itens() === 20, "L3 trocar um filtro volta para as 20 primeiras: " + itens());
  }

  /* ---------------- B: o bizu numa janela ---------------- */
  {
    const { api } = rodar();
    api.matIniciar(); api.edIniciar(); api.qsUiIniciar();
    const ed = api.edCriar("TCE", ["# TCE | prova: 2027-06-01 | horas: 20", "@ Financeiro :: 5", "+ Créditos :: 5"].join(NL));
    const chE = api.matChave("Financeiro", "Créditos");
    api.qsBancoPor([
      { id: "a1", enunciado: "Do edital", gabarito: "C", tipo: "ce", disciplina: "Financeiro", topico: "Créditos", chave: chE, tentativas: [T(1, false)], dica: "Crédito especial se reforça com novo crédito especial." },
      { id: "a2", enunciado: "De fora", gabarito: "C", tipo: "ce", disciplina: "Outra", topico: "Solto", chave: "outra›solto", tentativas: [T(1, false)], dica: "Imunidade não é isenção." },
      { id: "a3", enunciado: "Sem dica", gabarito: "C", tipo: "ce", disciplina: "Outra", topico: "Solto", chave: "outra›solto", tentativas: [T(1, false)] },
    ]);
    api.qsUiRender();
    const bb = api.$("btnQsBizu");
    ok(!bb.hidden && bb.textContent === "💡 ver como bizu (2)", "B2 o botão só diz quantas dicas: " + bb.textContent);
    const n = api.qsUiBizuAbrir(null);
    ok(n === 2 && api.qsUiBizuAbertoAgora() && api.$("dlgQsBizu").open, "B1 abre a janela com as 2 dicas: " + n);
    ok(/Bizu para a véspera · 2 dica/.test(api.$("qsBizuTit").textContent), "B1b o título com a contagem: " + api.$("qsBizuTit").textContent);
    ok(/caderno de erros e chutes · todas as disciplinas/.test(api.$("qsBizuEscopo").textContent), "B1c diz de onde vêm: " + api.$("qsBizuEscopo").textContent);
    ok(/Imunidade/.test(api.$("qsBizu").textContent) && /Crédito especial/.test(api.$("qsBizu").textContent), "B1d as linhas dentro da janela");
    ok(bb.textContent === "💡 ver como bizu (2)", "B2b com a janela aberta, o botão não vira 'fechar': " + bb.textContent);
    api.qsUiBizuFechar();
    ok(!api.qsUiBizuAbertoAgora() && !api.$("dlgQsBizu").open, "B2c fechar deixa o estado em dia");
    /* a disciplina escolhida aparece no "de onde" */
    api.qsUiFiltroAtual().disciplina = "Outra";
    ok(/caderno de erros e chutes · Outra · todos os tópicos/.test(api.qsUiBizuEscopoTexto(null)), "B1e o filtro da aba no 'de onde': " + api.qsUiBizuEscopoTexto(null));
    api.qsUiFiltroAtual().disciplina = "";
    /* a véspera: todo o caderno do edital, sem mexer nos filtros */
    const antes = JSON.stringify(api.qsUiFiltroAtual());
    const n2 = api.qsUiBizuAbrir({ edital: ed.id });
    ok(n2 === 1 && /Crédito especial/.test(api.$("qsBizu").textContent) && !/Imunidade/.test(api.$("qsBizu").textContent), "B3 pela véspera, só o caderno do edital: " + n2);
    ok(/TCE/.test(api.$("qsBizuEscopo").textContent), "B3b o nome do edital no 'de onde': " + api.$("qsBizuEscopo").textContent);
    ok(JSON.stringify(api.qsUiFiltroAtual()) === antes, "B3c os filtros da aba ficam como estavam");
    api.qsUiBizuFechar();
    /* sem dica no escopo: não abre janela vazia */
    const n3 = api.qsUiBizuAbrir({ edital: "nao-existe" });
    ok(n3 === 0 && !api.qsUiBizuAbertoAgora() && !api.$("dlgQsBizu").open, "B4 sem dica, não abre janela vazia");
    ["qs_bizu_dlg_tit", "qs_bizu_fechar_dlg", "qs_bizu_vazio", "qs_bizu_de_caderno", "qs_bizu_de_todas", "qs_bizu_de_topicos", "qs_lista_mostrando", "qs_lista_mais"]
      .forEach((k) => ["pt", "en"].forEach((lg) => { api.setLanguage(lg); ok(api.t(k) !== k, "falta " + k + " em " + lg); }));
    api.setLanguage("pt");
  }
  /* ---------------- (19.278.0) S, R, C, M ---------------- */
  {
    const { api } = rodar();
    api.matIniciar(); api.qsUiIniciar();
    const qs = [];
    for (let i = 1; i <= 45; i++) {
      /* 1–5 erradas da última vez; 6–15 acertadas (a 6 a mais antiga); 16–45 inéditas */
      const ts = i <= 5 ? [T(10 + i, false)] : i <= 15 ? [T(i, true)] : [];
      qs.push({ id: "s" + i, tipo: "ce", enunciado: "Situação " + i, gabarito: "C", disciplina: "Disc", topico: "Tema", chave: "disc›tema", tentativas: ts });
    }
    api.qsBancoPor(qs);
    api.qsUiRender();
    const seg = () => api.$("qsSitSeg").querySelectorAll("button");
    const txt = () => seg().map((b) => b.textContent).join(" | ");
    const aceso = () => seg().filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => b.getAttribute("data-sit")).join(",");
    ok(txt() === "todas (45) | inéditas (30) | errei na última (5) | caderno de erros (5)", "S1 quatro opções com quantas dá cada uma: " + txt());
    ok(aceso() === "todas", "S2 começa em 'todas', uma acesa só: " + aceso());
    seg()[1].onclick();
    ok(aceso() === "ineditas" && api.$("qsFIneditas").checked && api.qsUiFiltroAtual().soIneditas && api.qsUiListaFiltrada().length === 30, "S3 'inéditas' filtra e marca o estado escondido");
    seg()[2].onclick();
    const f = api.qsUiFiltroAtual();
    ok(aceso() === "erradas" && f.soErradas && !f.soIneditas && !f.caderno && api.qsUiListaFiltrada().length === 5, "S4 'errei' desliga 'inéditas' (as duas juntas davam zero): " + JSON.stringify(f));
    api.qsUiCadernoAbrir();
    ok(aceso() === "caderno" && !api.qsUiFiltroAtual().soErradas, "S5 o botão do caderno no alto acende a mesma opção");
    api.qsUiSituacaoEscolher("");
    ok(aceso() === "todas" && api.qsUiListaFiltrada().length === 45, "S6 'todas' tira o filtro");

    ok(api.qsUiBlocoTam() === 20 && api.$("btnQsResponderTudo").textContent === "Responder 20 (de 45)", "R1 o botão propõe um bloco de 20: " + api.$("btnQsResponderTudo").textContent);
    const bl = api.qsUiBlocoDe(api.qsUiListaFiltrada());
    ok(bl.length === 20 && bl.slice(0, 5).every((q) => Number(q.id.slice(1)) <= 5), "R2 primeiro as erradas da última vez: " + bl.slice(0, 6).map((q) => q.id).join(","));
    ok(bl.slice(5).every((q) => Number(q.id.slice(1)) >= 16), "R3 depois as inéditas (as acertadas ficam para depois)");
    const bl50 = api.qsUiBlocoDe(api.qsUiListaFiltrada(), 40);
    ok(bl50[35] && bl50[35].id === "s6", "R4 das acertadas, a mais antiga primeiro: " + (bl50[35] || {}).id);
    await api.$("btnQsResponderTudo").onclick();
    ok(api.$("dlgQsResponder").open && api.qsSessaoAtual().fila.length === 20, "R5 o botão abre uma rodada com 20: " + (api.qsSessaoAtual() || {fila: []}).fila.length);
    api.$("dlgQsResponder").close();
    api.$("qsBlocoTam").value = "10";
    api.$("qsBlocoTam").onchange();
    ok(api.qsUiBlocoTam() === 10 && api.$("btnQsResponderTudo").textContent === "Responder 10 (de 45)", "R6 o tamanho escolhido fica guardado e vale no botão");
    api.$("qsBlocoTam").value = "0";
    api.$("qsBlocoTam").onchange();
    ok(api.$("btnQsResponderTudo").textContent === "Responder as 45" && api.qsUiBlocoDe(api.qsUiListaFiltrada()).length === 45, "R7 'todas' volta ao jeito antigo");
    api.qsUiBlocoTamGravar(20);
    api.qsUiSituacaoEscolher("erradas");
    ok(api.$("btnQsResponderTudo").textContent === "Responder as 5", "R8 com menos que o bloco, responde todas: " + api.$("btnQsResponderTudo").textContent);
    api.qsUiSituacaoEscolher("");

    ok(api.$("btnQsCriarDaAba").hidden === true, "C1 com questões no banco, 'como criar?' sai da barra");
    api.qsBancoPor([]);
    api.qsUiRender();
    ok(api.$("btnQsCriarDaAba").hidden === false, "C2 com o banco vazio, 'como criar?' aparece");
    api.qsBancoPor(qs);
    api.qsUiRender();

    const bm = api.$("btnQsFiltrosMob");
    const cls = () => String(api.$("qsBibFiltros").className || "");
    ok(bm.textContent === "⚙ Filtros ▸" && !/qs-f-aberto/.test(cls()) && bm.getAttribute("aria-expanded") === "false", "M1 recolhido, sem filtro ativo: " + bm.textContent);
    api.qsUiSituacaoEscolher("ineditas");
    ok(api.$("btnQsFiltrosMob").textContent === "⚙ Filtros (1 ativo(s)) ▸", "M2 diz quantos filtros estão ligados: " + api.$("btnQsFiltrosMob").textContent);
    bm.onclick();
    ok(/qs-f-aberto/.test(cls()) && bm.textContent === "⚙ Esconder filtros ▾" && bm.getAttribute("aria-expanded") === "true", "M3 abre e diz como fechar");
    api.qsUiRender();
    ok(/qs-f-aberto/.test(cls()), "M4 continua aberto depois de redesenhar (trocar um filtro não fecha)");
    bm.onclick();
    ok(!/qs-f-aberto/.test(cls()), "M5 fecha");
    ["qs_sit_todas", "qs_sit_ineditas", "qs_sit_erradas", "qs_sit_caderno", "qs_sit_todas_tip", "qs_sit_ineditas_tip", "qs_sit_erradas_tip", "qs_sit_caderno_tip",
     "qs_responder_bloco", "qs_bloco_tip", "qs_bloco_tam_tip", "qs_bloco_todas", "qs_f_mob_abrir", "qs_f_mob_abrir_n", "qs_f_mob_fechar"]
      .forEach((k) => ["pt", "en"].forEach((lg) => { api.setLanguage(lg); ok(api.t(k) !== k, "falta " + k + " em " + lg); }));
    api.setLanguage("pt");
  }
  /* ---------------- (19.279.0) H: o bloco pela metade e o histórico numa janela ---------------- */
  {
    const { api } = rodar();
    api.matIniciar(); api.qsUiIniciar();
    const qs = [];
    for (let i = 1; i <= 5; i++) qs.push({ id: "h" + i, tipo: "ce", enunciado: "Bloco " + i, gabarito: "C", disciplina: "Disc", topico: "Tema", chave: "disc›tema", tentativas: [] });
    api.qsBancoPor(qs);
    api.qsUiRender();
    ok(api.$("btnQsHistAbrir").hidden === true && api.$("qsRetomar").hidden === true, "H1 sem bloco: sem link e sem faixa");

    api.qsSessaoIniciar(qs, { escopo: "aba:x" });
    api.qhIniciar(qs, { origem: "aba", escopo: "aba:x", filtro: {} });
    api.qsResponder("C");
    api.qhAtualizar(api.qsPlacar(), {});
    api.qsUiRender();
    const fx = api.$("qsRetomar");
    ok(fx.hidden === false && /Você parou/.test(fx.textContent) && /1 de 5/.test(fx.textContent) && /hoje/.test(fx.textContent),
      "H2 a faixa diz onde você parou: " + fx.textContent);
    ok(api.$("btnQsHistAbrir").hidden === false && api.$("btnQsHistAbrir").textContent === "📋 ver blocos (1)", "H3 o link ao lado do resumo: " + api.$("btnQsHistAbrir").textContent);
    fx.querySelectorAll("button")[0].onclick();
    const reg1 = api.registroTexto();
    ok(/bloco: continuar/.test(reg1) && /rodada retomavel encontrada/.test(reg1), "H4 'continuar' reabre as mesmas questões");
    ok(api.$("dlgQsResponder").open === true && api.qsPlacar().feitas === 1 && api.qsPlacar().total === 5 && /sem perguntar de novo/.test(reg1),
      "H4b de onde parou, sem perguntar de novo 'continuar ou recomeçar?' (quem tocou em continuar já escolheu)");
    api.$("dlgQsResponder").close();
    fx.querySelectorAll("button")[1].onclick();
    ok(api.$("qsRetomar").hidden === true, "H5 o ✕ esconde a faixa");
    api.qsUiRender();
    ok(api.$("qsRetomar").hidden === true && !!api.qhTodos()[0], "H5b continua escondida depois de redesenhar, e o bloco continua no histórico");

    /* 30 blocos antigos: 1 de ontem, 3 da semana, 26 de antes */
    const dias = [1, 3, 4, 5].concat(Array.from({ length: 26 }, (_, i) => 10 + i));
    dias.forEach((d) => {
      const it = api.qhIniciar([qs[0]], { origem: "aba", filtro: {} });
      it.q = new Date(Date.now() - d * 86400000).toISOString();
      it.fim = it.q;
      api.qhGravar();   /* qhIniciar relê o gravado: sem gravar aqui, a data mudada se perderia */
    });
    api.$("btnQsHistAbrir").onclick();
    ok(api.$("dlgQsHist").open === true, "H6 'ver blocos' abre a janela");
    const lst = api.$("qsHistLista");
    const grupos = lst.querySelectorAll(".qs-hist-grupo").map((g) => g.textContent);
    ok(grupos.join(" | ") === "Hoje | Ontem | Nos últimos 7 dias | Antes", "H7 por data, sem repetir título: " + grupos.join(" | "));
    ok(lst.querySelectorAll(".qs-hist-item").length === 20 && /mostrar mais 11 \(faltam 11\)/.test((api.$("btnQsHistMais") || {}).textContent || ""),
      "H8 20 por vez: " + lst.querySelectorAll(".qs-hist-item").length + " · " + ((api.$("btnQsHistMais") || {}).textContent || "-"));
    const primeiro = lst.querySelectorAll(".qs-hist-item")[0];
    const bts = primeiro.querySelectorAll("button").map((b) => b.textContent);
    ok(bts[0] === "▶ continuar" && bts.indexOf("↻ refazer (mesmo filtro)") >= 0, "H9 o interrompido tem 'continuar' e 'refazer': " + bts.join(" / "));
    const barra = primeiro.querySelectorAll(".qs-hist-barra")[0];
    ok(barra && barra.querySelectorAll("span")[0].style.width === "100%", "H10 a barrinha do acerto");
    api.$("btnQsHistMais").onclick();
    ok(api.$("qsHistLista").querySelectorAll(".qs-hist-item").length === 31 && api.$("qsHistLista").querySelectorAll(".qs-hist-mais").length === 0, "H11 'mostrar mais' traz o resto e some");
    api.$("btnQsHistFechar").onclick();
    ok(api.$("dlgQsHist").open === false, "H12 'Fechar' fecha a janela");
    { const html = require("fs").readFileSync(require("path").join(__dirname, "..", "docs", "index.html"), "utf8");
      ok(!/<details id="qsHist"/.test(html) && /<dialog id="dlgQsHist"/.test(html) && /id="qsRetomar"/.test(html), "H13 o <details> do histórico saiu do meio da tela; a janela e a faixa existem"); }
    ["qs_hist_dlg_tit", "qs_hist_link", "qs_hist_link_tip", "qs_hist_g_hoje", "qs_hist_g_ontem", "qs_hist_g_semana", "qs_hist_g_antes", "qs_hist_barra",
     "qs_hist_sem_questoes", "qs_retomar_parou", "qs_retomar_txt", "qs_retomar_btn", "qs_retomar_tip", "qs_retomar_ocultar", "qs_hist_refazer_ajuda"]
      .forEach((k) => ["pt", "en"].forEach((lg) => { api.setLanguage(lg); ok(api.t(k) !== k, "falta " + k + " em " + lg); }));
    api.setLanguage("pt");
  }
  return falhas;
}
module.exports = { testes };
