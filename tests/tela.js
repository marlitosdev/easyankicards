/* =====================================================================
 * TESTES DE TELA
 * Usam o DOM mínimo do fumaca.js para exercitar comportamento de
 * interface — o que os testes de texto (rodar.js) não alcançam.
 * Hoje cobrem o fluxo de revisão de conteúdo: marcar, ocultar os já
 * revisados e limpar o histórico.
 * ===================================================================== */
const { rodar, diasAtras, emDias } = require("./fumaca.js");

const TEXTO = [
  "@ Cartão um",
  "Qual é a primeira pergunta do baralho? :: A primeira resposta :: tag_a, tag_b",
  "",
  "@ Cartão dois",
  "Qual é a segunda pergunta do baralho? :: A segunda resposta :: tag_a",
  "",
  "@ Cartão três",
  "Qual é a terceira pergunta do baralho? :: A terceira resposta :: tag_c",
].join("\n");

async function testes() {
  const { falhas: erroCarga, api, janela, doc } = rodar();
  const falhas = [...erroCarga];
  if (!api) return falhas;

  const ok = (cond, msg) => { if (!cond) falhas.push(msg); };
  const naTela = () => api.$("cartoes").children.length;

  /* Desde a v8.70 a agenda vive no topo e só desenha editais CADASTRADOS na
   * lista — escrever no campo e chamar edRender() já não é o caminho que o
   * usuário percorre. Este ajudante cadastra, abre e pinta, que é o que
   * acontece de verdade. */
  const abrirEditalTeste = (nome, texto, prova) => {
    (api.editaisLista() || []).slice().forEach((x) => api.edApagar(x.id));
    const e = api.edCriar(nome, texto);
    api.hubAbrirEdital(e.id);
    if (prova) api.$("edProva").value = prova;
    api.edRender();
    api.hubRender();
    return e;
  };

  api.$("editor").value = TEXTO;
  api.preview();
  ok(naTela() === 3, `T1 esperava 3 cartões na tela, veio ${naTela()}`);

  /* O MODO DE REVISÃO ANTIGO NÃO EXISTE MAIS (virou o "Melhorar cartões"): a prévia é sempre a mesma, sem caixas de
   * marcação, sem selos de "já revisado" e sem filtros. */
  {
    const fs2 = require("fs"), path2 = require("path");
    const html = fs2.readFileSync(path2.join(__dirname, "..", "docs", "index.html"), "utf8");
    ["barraRevisao", "btnRevisar", "btnRevFinalizar", "btnRevCancelar", "dlgRevCopiar", "dlgColarRev", "chkFiltro", "chkOcultarRev", "btnCopiarMarcados", "btnSubstituirMarcados"]
      .forEach((id) => ok(html.indexOf('id="' + id + '"') < 0, "T2 o elemento do modo de revisao antigo ('" + id + "') foi removido da tela"));
    ok(!/\.barra-revisao|\.card-badge-rev|\.chk-rev|\.em-revisao/.test(html), "T2b o CSS do modo antigo foi removido");
    api.preview();
    ok(naTela() === 3, `T3 a prévia mostra os 3 cartões, veio ${naTela()}`);
    const temCaixa = (n) => (n.children || []).some((f) => /chk-rev|card-badge-rev/.test(f.className || "") || temCaixa(f));
    ok(!Array.from(api.$("cartoes").children).some(temCaixa), "T4 os cartões não têm mais caixa de marcação nem selo de revisado");
    /* editar o texto não muda o que aparece */
    api.$("editor").value = "# comentário novo no topo\n\n" + TEXTO;
    api.preview();
    ok(naTela() === 3, `T8 depois de editar o texto continuam 3 cartões, veio ${naTela()}`);
  }

  // cartão gigante (artigo inteiro importado) não pode ocupar a prévia toda
  {
    const artigo = "Artigo 145: " + "texto muito longo. ".repeat(120);
    api.$("editor").value = "Pergunta curta? :: " + artigo + " :: tag_l";
    api.preview();
    const cartao = api.$("cartoes").children[0];
    const achaBotao = (n) => (n.children || []).some((f) =>
      f.className === "ver-tudo" || achaBotao(f));
    ok(achaBotao(cartao), "T11d bloco longo não ganhou o botão 'mostrar tudo'");
  }

  // destaque: pinta a ESTRUTURA (marcadores), não o conteúdo da lacuna
  {
    api.$("editor").value = "P? :: {{c1::resposta longa da lacuna}} :: tag";
    api.preview();
    const hl = api.$("editorHl").innerHTML;
    const conta = (c) => (hl.match(new RegExp("hl-" + c, "g")) || []).length;
    ok(conta("cz-marca") === 2, "T11e devia pintar os 2 marcadores da lacuna");
    ok(conta("cz-txt") === 1, "T11f o conteúdo da lacuna devia levar sublinhado");
    ok(conta("cloze") === 0, "T11g voltou a pintar a lacuna inteira de fundo");
    ok(conta("delim") === 2, "T11h os separadores :: não foram destacados");
  }

  // uma operação de correção = UM evento no registro. A janela de revisão
  // chamava a correção só para montar a prévia, e isso deixava rastro —
  // parecia que o botão rodava duas vezes (v8.35).
  {
    api.$("editor").value = "@ Tema\nPergunta bem formada e clara? :: Resposta :: tag_a\nlinha solta que vira explicacao";
    api.preview();
    const conta = () => (api.registroTexto().match(/CORRIGIR/g) || []).length;
    const antes = conta();
    api.$("btnNormalizar").onclick();
    ok(conta() === antes, "T11i abrir a janela de revisão não pode registrar correção");
    api.$("btnNormAplicar").onclick();
    ok(conta() === antes + 1, "T11j aplicar devia registrar exatamente um evento");
  }

  // recortar e excluir cartão direto na prévia (v8.36)
  {
    api.$("editor").value = [
      "@ Tributário — Taxas",
      "Qual é o fato gerador das taxas? :: O exercício do poder de polícia :: tributario",
      "+ Base — art. 77 do CTN.",
      "",
      "@ Penal — Documento",
      "O que se equipara a documento público? :: O testamento particular :: penal",
      "+ Base — art. 297 do CP.",
      "",
      "@ Tributário — Impostos",
      "Imposto tem destinação específica? :: Não, é tributo não vinculado :: tributario",
    ].join("\n");
    api.preview();
    const cards = () => api.parseAtual().cards;
    ok(cards().length === 3, `R1 esperava 3 cartões, veio ${cards().length}`);

    const penal = cards().find((c) => /documento público/.test(c.front));
    api.recortarCartao(penal);
    ok(cards().length === 2, `R2 o cartão devia sair do texto, sobraram ${cards().length}`);
    ok(api.recortes.length === 1, "R3 o cartão não foi para a gaveta");
    // o bloco tem de ir INTEIRO: sem título e explicação ele chega mutilado
    ok(/@ Penal/.test(api.recortes[0]), "R4 o título não foi junto");
    ok(/art\. 297/.test(api.recortes[0]), "R5 a explicação não foi junto");
    ok(!/documento público/.test(api.$("editor").value),
       "R6 o cartão continuou no texto depois de recortado");
    ok(/Taxas/.test(api.$("editor").value) && /Impostos/.test(api.$("editor").value),
       "R7 recortar mexeu nos cartões vizinhos");
    ok(!api.$("btnDesfazerColagem").disabled, "R8 recortar devia habilitar o desfazer");

    // outro baralho: a gaveta atravessa
    api.$("editor").value = "@ Penal — Outro\nUma pergunta de penal? :: Uma resposta :: penal";
    api.preview();
    api.colarRecortes();
    ok(cards().length === 2, `R9 devia colar 1 cartão, ficaram ${cards().length}`);
    ok(api.recortes.length === 0, "R10 a gaveta devia esvaziar após colar");
    ok(/art\. 297/.test(api.$("editor").value), "R11 o cartão chegou sem a explicação");

    // bandeja: seleção, colagem parcial e exclusão individual (v8.38)
    {
      api.$("editor").value = ["@ Física", "Velocidade da luz? :: 300.000 km/s :: fisica",
        "+ Nota — no vácuo.", "", "@ Penal", "Documento público? :: Testamento :: penal",
        "", "@ Civil", "Prazo prescricional? :: Dez anos :: civil"].join("\n");
      api.preview();
      [0, 1, 2].forEach(() => api.recortarCartao(api.parseAtual().cards[0]));
      ok(api.recortes.length === 3, `B1 esperava 3 na bandeja, veio ${api.recortes.length}`);
      api.renderRecortes();
      const chks = api.$("recortesLista").querySelectorAll("input[type=checkbox]");
      ok(chks.length === 3, `B2 a bandeja devia listar 3 cartões, listou ${chks.length}`);
      chks[0].checked = true;
      api.$("btnRecColarSel").onclick();
      ok(api.recortes.length === 2, "B3 colar selecionado devia tirar só 1 da bandeja");
      ok(/300\.000/.test(api.$("editor").value), "B4 colou o cartão errado");
      ok(api.recortes.every((b) => !/300\.000/.test(b)),
         "B5 o cartão colado continuou na bandeja");
      api.recortes.length = 0;
      api.$("editor").value = "";
      api.preview();
    }

    // painel de foco: grifa o trecho errado e permite consertar ali (v8.39)
    {
      api.$("editor").value = [
        "@ NBASP — Opinião",
        "Emite {{c1::opinião modificada}}? :: Quando constatar {{c1::distorções}} , com **destaque** :: nbasp",
      ].join("\n");
      api.preview();
      const lista = api.problemasNavegaveis();
      ok(lista.length >= 1, "F1 nenhum problema navegável foi encontrado");
      api.abrirFoco(2, "teste");
      ok(api.$("focoCartao").style.display !== "none", "F2 o painel de foco não abriu");
      const html = api.$("focoMarcado").innerHTML;
      const marcas = (html.match(/<mark>/g) || []).length;
      ok(marcas >= 3, `F3 esperava 3+ trechos grifados, veio ${marcas}`);
      ok(/<mark>\{\{c1::<\/mark>/.test(html), "F4 a lacuna repetida não foi grifada");
      ok(/<mark>\*\*destaque\*\*<\/mark>/.test(html), "F5 o markdown não foi grifado");
      // editar e aplicar dali mesmo
      api.$("btnFocoEditar").onclick();
      api.$("focoEditor").value = "@ NBASP — Opinião\nEmite {{c1::opinião modificada}}? :: Quando constatar {{c2::distorções}} :: nbasp";
      api.$("btnFocoAplicar").onclick();
      ok(/\{\{c2::/.test(api.$("editor").value), "F6 a edição do foco não chegou ao texto");
      ok(!/\*\*destaque\*\*/.test(api.$("editor").value), "F7 o markdown continuou no texto");
      api.fecharFoco();
    }

    // foco em GRUPO: as repetidas lado a lado, com ações por cartão
    {
      api.$("editor").value = [
        "@ Repetido A", "Qual a regra geral? :: Separar itens distintos :: tag_c",
        "", "@ Repetido B", "Qual a regra geral? :: Separar por natureza :: tag_d",
        "", "@ Repetido C", "Qual a regra geral? :: Separar por função :: tag_e",
      ].join("\n");
      api.preview();
      const lst = api.problemasNavegaveis();
      ok(lst.length === 1 && lst[0].tipo === "grupo",
         `F8 o grupo devia ser UM item, veio ${lst.length}`);
      api.abrirFoco(lst[0].linha, lst[0].msg);
      const reps = api.$("focoGrupo").children;
      ok(reps.length === 3, `F9 esperava 3 repetidas no foco, veio ${reps.length}`);
      const acoes = (i) => reps[i].children.find((x) => x.className === "acoes-rep");
      ok(acoes(0).children.length === 3, "F10 faltam as ações por cartão (Recortar, Excluir, Ficar com esta)");
      const pEx = acoes(2).children[1].onclick();
      api._uiFechar(true);
      return Promise.resolve(pEx).then(() => {
        ok(cards().length === 2, `F11 excluir no foco devia deixar 2, veio ${cards().length}`);
        ok(api.$("focoGrupo").children.length === 2, "F12 o foco não se atualizou após excluir");
        acoes(1).children[0].onclick();
        ok(api.recortes.length === 1, "F13 recortar no foco não encheu a bandeja");
        ok(api.$("focoCartao").style.display === "none",
           "F14 resolvido o grupo, o foco devia fechar");
        api.recortes.length = 0;
        return quartaParte();
      });
    }

    function quartaParte() {
    // frentes repetidas: grupos inteiros, e o recorte mantém a mais completa (19.141.0)
    {
      const fs2 = require("fs");
      const path2 = require("path");
      api.$("editor").value = fs2.readFileSync(
        path2.join(__dirname, "casos", "16-frentes-repetidas.txt"), "utf8");
      api.preview();
      const antesG = api.gruposDuplicados(api.parseAtual());
      ok(antesG.length === 4, `D1 esperava 4 grupos repetidos, veio ${antesG.length}`);
      ok(antesG.some((g) => g.length === 3), "D2 grupo de 3 não foi reconhecido como grupo");
      const antesN = cards().length, antesGav = api.recortes.length;
      const pd = api.recortarDuplicados(antesG);
      api._uiFechar(true);
      return Promise.resolve(pd).then(() => {
        ok(cards().length === antesN - 6, `D3 devia sobrar ${antesN - 6}, veio ${cards().length}`);
        ok(api.recortes.length === antesGav + 6, "D4 as repetidas não foram para a gaveta");
        ok(api.gruposDuplicados(api.parseAtual()).length === 0,
           "D5 sobrou frente repetida depois do recorte");
        ok(/^@ /.test(api.recortes[antesGav]), "D6 a repetida foi guardada sem o título");
        api.recortes.length = 0;
        return terceiraParte();
      });
    }
    }

    function terceiraParte() {
    // excluir: confirma e some
    const antesEx = cards().length;
    const p = api.excluirCartao(cards()[0]);
    api._uiFechar(true);
    return Promise.resolve(p).then(() => {
      ok(cards().length === antesEx - 1,
         `R12 excluir devia tirar 1 cartão, ficaram ${cards().length}`);
      ok(api.recortes.length === 0, "R13 excluir não pode encher a gaveta");
      return segundaParte();
    });
    }
  }

  function segundaParte() {
  // --- prompt de correção: a conferência acontece DENTRO da janela ---
  // (antes havia uma confirmação por cima, invisível atrás do diálogo)
  api.$("editor").value = [
    "@ Cartão com markdown",
    "Qual conceito **importante** aparece? :: A **resposta** destacada :: tag_m",
  ].join("\n");
  api.preview();
  api.abrirPromptCorrecao();
  ok(api.$("dlgFixPrompt").open, "T12 a janela do prompt não abriu");
  ok(api.fixModo === "parcial", "T13 devia abrir no modo parcial");
  ok(api.fixBlocos.length === 1, `T14 esperava 1 âncora, veio ${api.fixBlocos.length}`);

  const antesDoColar = api.$("editor").value;
  janela.__area = "@@ " + api.fixBlocos[0].id + "\n@ Cartão corrigido\n"
    + "Qual conceito <b>importante</b> aparece? :: A <b>resposta</b> destacada :: tag_m";
  return Promise.resolve(api.$("btnFixPromptColar").onclick()).then(async () => {
    ok(api.$("fixPromptConf").children.length > 0,
       "T15 a conferência não apareceu dentro da janela");
    ok(!!api.fixPendente, "T16 não ficou nada pendente para aplicar");
    ok(api.$("btnFixPromptAplicar").style.display === "",
       "T17 o botão Aplicar continuou escondido");
    ok(api.$("editor").value === antesDoColar,
       "T18 o texto mudou ANTES de o usuário clicar em Aplicar");

    api.$("btnFixPromptAplicar").onclick();
    ok(api.$("editor").value.includes("<b>importante</b>"),
       "T19 a correção não foi aplicada ao clicar em Aplicar");
    ok(!api.$("editor").value.includes("@@"), "T20 sobrou âncora no texto");
    ok(!api.$("dlgFixPrompt").open, "T21 a janela devia fechar após aplicar");
    ok(!api.fixPendente, "T22 sobrou pendência depois de aplicar");

    // --- registro ---
    const log = api.registroTexto();
    ok(/\[INICIO\]/.test(log), "T23 o registro não anotou a abertura do app");
    ok(/\[PROMPT\]/.test(log), "T24 o registro não anotou o prompt de correção");
    ok(/\[COLAR\]/.test(log), "T25 o registro não anotou a colagem");
    ok(/\[APLICAR\]/.test(log), "T26 o registro não anotou a aplicação");
    ok(log.startsWith(log.match(/^\S+ \S+  \[INICIO\]/m) ? log.split("\n")[0] : ""),
       "T27 a abertura devia ser o primeiro evento do registro");
    ok(/\[RECORTAR\]/.test(log), "T28 o registro não anotou o recorte");
    ok(/\[EXCLUIR\]/.test(log), "T29 o registro não anotou a exclusão");

    /* o innerHTML do DOM de mentira sempre volta vazio: percorre os nos */
    const temAzul = (el) =>
      (el.children || []).some(
        (f) => /btn-azul/.test(f.className || "") || temAzul(f));
    /* ── C: todo detector aceso oferece o seu proprio botao de correcao ──────
     * Na v8.37 uma reescrita do bloco de duplicadas apagou, sem ninguem notar,
     * TODOS os itens de correcao da lista de sugestoes. O botao geral
     * "Corrigir" continuou funcionando, entao nenhum teste caiu — e o usuario
     * ficou sem ver O QUE estava errado. Esta verificacao fecha esse buraco. */
    const CASOS_DET = [
      ["mais_junto", "P :: R\n+ um conceito bem comprido aqui / outro conceito bem comprido ali"],
      ["markdown", "P :: R\n+ isto tem **negrito** de markdown que o Anki nao entende"],
      ["espacos", "Pergunta  ::  Resposta com   espaco duplo no meio"],
      ["cloze_rep", "O {{c1::prazo}} do {{c1::prazo}} vence hoje sem falta"],
      ["tags_in_more", "P :: R\n+ direito, constitucional, administrativo"],
      ["bullets", "- Pergunta com marcador :: Resposta dela"],
      ["prompt_leak", "P :: R\nAqui esta o seu material de estudo conforme solicitado:"],
      ["prompt_colado", "+ b) TITULO: a linha fica SOZINHA, ACIMA do cartao.\n+ CARTOES:"],
    ];
    for (const [nome, txt] of CASOS_DET) {
      if (!api.detectoresAtivos(txt).includes(nome)) continue;  // nao acende
      api.$("editor").value = txt;
      api.renderSugestoes(api.parseAtual(), txt);
      ok(temAzul(api.$("sugestoes")),
         `C-${nome} detector aceso mas a lista nao oferece correcao`);
    }

    /* E — a bancada: nome proprio e o botao de ampliar que volta atras.
     * O DOM de mentira nao guarda atributos nem localStorage, entao a
     * verificacao se apoia no que e' observavel: o rotulo do botao, que
     * tem de ALTERNAR, e a existencia do nome nos dois idiomas. */
    /* L — o diagnostico. Ele roda exatamente quando as coisas estao
     * quebradas, e ate' a v8.47 nao tinha UM teste sequer. Um relatorio de
     * defeito que falha junto com o defeito e' pior do que nenhum. */
    ["", "   ", "{{c1::sem fechar", " :: ", "[MC] P? :: :: tag",
     "a".repeat(5000)].forEach((txt, i) => {
      api.$("editor").value = txt;
      let saiu = null;
      try { saiu = api.montarDiagnostico(); } catch (e) { saiu = null; }
      ok(typeof saiu === "string" && saiu.length > 40,
         `L1.${i} o diagnostico nao sobreviveu a uma entrada degenerada`);
    });
    api.$("editor").value = TEXTO;
    const diag = api.montarDiagnostico();
    ["EasyAnkiCards", "Armazenamento:", "--- REGISTRO", "--- TEXTO", "sessão"]
      .forEach((peca) => ok(diag.includes(peca), `L2 falta "${peca}" no diagnostico`));

    /* sem o texto: o bloco tem de sumir, e o resto tem de continuar */
    api.$("chkDiagTexto").checked = false;
    api.montarPainelDiag();
    ok(!api.diagTexto.includes(TEXTO.split("\n")[1]),
       "L3 desmarcar 'incluir o texto' nao tirou o texto");
    ok(api.diagTexto.includes("--- REGISTRO"), "L4 tirou o registro junto");
    api.$("chkDiagTexto").checked = true;
    api.montarPainelDiag();
    ok(api.diagTexto.includes("--- TEXTO"), "L5 remarcar nao trouxe o texto de volta");

    /* eventos raros nao podem ser descartados pela rotina */
    api.reg("ERRO", "erro de mentira para o teste");
    for (let i = 0; i < 260; i++) api.reg("INICIO", "ruido " + i);
    ok(api.registroTexto().includes("erro de mentira"),
       "L6 o descarte comeu um [ERRO] para caber mais rotina");

    /* M — a tela do edital. Espelha a bancada de cartões, então as mesmas
     * garantias valem: a lista de sugestões oferece correção, a linha
     * ignorada é localizável, e marcar progresso não mexe no texto. */
    const ED = ["# TCE-PE | prova: " + emDias(131) + " | horas: 12",
      "@ Auditoria Governamental :: 5",
      "+ 2.1 Achado de auditoria :: 5 :: cai muito",
      "- Papéis de trabalho :: 3",
      "@ Direito Constitucional :: 3",
      "+ Princípios fundamentais :: 4",
      "Anexo I do edital de abertura"].join("\n");
    api.$("editalTexto").value = ED;
    api.edRender();
    const m1n = api.horDoAberto().plano.itens.length;
    ok(m1n === 3, `M1 esperava 3 tópicos no plano, veio ${m1n}`);
    ok(/semanas/.test(api.$("edRestam").textContent || ""),
       "M2 não mostrou o tempo até a prova");
    ok(!api.$("btnEditalCorrigir").disabled,
       "M3 havia numeração e marcador tortos e o botão ficou apagado");
    const temM = (el, cls) => (el.children || []).some(
      (fx) => new RegExp(cls).test(fx.className || "") || temM(fx, cls));
    ok(temM(api.$("editalSug"), "btn-azul"),
       "M4 a lista do edital não oferece nenhuma correção");
    ok(temM(api.$("editalSug"), "btn-cinza"),
       "M5 a linha ignorada ficou sem \"Ver no texto\"");

    /* M7 — o aviso de "não cabe" tem de aparecer na tela, não só existir
     * no cálculo. O modelo antigo espalhava minutos até fechar a conta e a
     * impossibilidade só se revelava depois de semanas seguindo o plano. */
    const MUITOS = ["# X | prova: " + emDias(56) + " | horas: 2", "@ Única :: 3"]
      .concat(Array.from({ length: 120 }, (_, k) => "+ Tópico " + (k + 1) + " :: 5"))
      .join("\n");
    api.$("editalTexto").value = MUITOS;
    api.$("edHoras").value = 2;
    api.$("edProva").value = emDias(56);
    api.edRender();
    /* o veredito "N ficam de fora" virou o painel de RITMO: a informação
     * continua lá, mas ao lado do que se pode fazer a respeito */
    ok(!api.$("edRitmo").hidden, "M7 120 tópicos em 2h/semana e nenhum painel de ritmo");
    const textoRitmo = (el) => {
      let s = "";
      const anda = (e) => Array.from(e.children || []).forEach((f) => {
        s += " " + (f.textContent || ""); anda(f);
      });
      anda(el); return s;
    };
    const rt = textoRitmo(api.$("edRitmo"));
    ok(/não cabem|do not fit/.test(rt),
       "M7b o painel não diz quantos tópicos não cabem no prazo");
    /* M7c mudou de sinal na v8.71. Antes cobrava que o painel mostrasse
     * "para cobrir tudo: N h/semana". Esse número e so
     * "minutos pendentes ÷ semanas": o MESMO edital pede 164h/semana com a
     * prova em 13 dias e 5h/semana com a prova em 6 meses. Ele descrevia a
     * distancia ate a prova, nao o estudo — e ocupava a barra maior da
     * tela, repetido tres vezes. Agora o teste cobra o contrario: que ele
     * NAO volte a ser apresentado como meta. */
    ok(!/h por semana|h per week/.test(rt),
       "M7c 'cobrir tudo pediria N h/semana' voltou a ser exibido como meta");
    /* e cobra o que faltava: a projecao, a unica linha que responde
     * "vale a pena manter este ritmo?" */
    ok(/chega a|reach|projetar|project/.test(rt),
       "M7d o painel não diz onde o ritmo atual leva no dia da prova");
    api.$("editalTexto").value = ED;
    api.edRender();

    /* M6 — a rede: correção que perderia tópico é recusada, igual à dos
     * cartões. Aqui perder um tópico é perder meses de estudo dirigido. */
    const antesTop = api.priorizar(api.lerEdital(ED)).length;
    const dep = api.edCorrecaoDeTudo(ED);
    ok(api.priorizar(api.lerEdital(dep(ED))).length === antesTop,
       "M6 a correção automática do edital perdeu tópico");

    /* N — o diagnóstico tem de seguir o MODO. Ele olhava sempre a bancada
     * de cartões: quem relatasse um problema do edital receberia de volta
     * o texto dos cartões, sem nenhum sinal da troca. O usuário perguntou
     * "o edital veio completo?" e a resposta não estava no relatório. */
    api.trocarModo("edital");
    api.$("editalTexto").value = ED;
    api.edRender();
    const dEd = api.montarDiagnostico();
    ok(/Onde: bancada do edital/.test(dEd), "N1 o diagnóstico não seguiu o modo");
    ok(/Modo: edital/.test(dEd), "N2 falta a linha do modo atual");
    ok(/Edital: 2 disciplinas, 3 tópicos/.test(dEd),
       "N3 falta a contagem que responde 'veio completo?'");
    ok(/ignorada L7/.test(dEd), "N4 a linha não entendida não aparece no relatório");
    ok(dEd.includes("Auditoria Governamental :: 5"),
       "N5 o bloco de TEXTO não trouxe o edital");
    ok(!/Agora: \d+ cartões/.test(dEd),
       "N6 o relatório do edital ainda conta cartões");
    /* N8 — o painel tem de DIZER de qual bancada é o relatório. Com dois
     * modos, copiar o do lado errado e mandar para quem vai ajudar é erro
     * fácil e caro: o relatório parece certo e descreve outra coisa. */
    /* (o diálogo abre no assunto do lugar de onde se veio: no modo edital,
     * "Edital" — abrirDiagnostico usa diagAssuntoPadrao) */
    ok(api.diagAssuntoPadrao() === "edital",
       `N8-pre no modo edital o diálogo não abre em Edital: ${api.diagAssuntoPadrao()}`);
    api.rtIniciarTela({ assunto: api.diagAssuntoPadrao() });
    api.montarPainelDiag();
    const rotulo = (api.$("diagAlvo").children || []).map((c) => c.textContent).join(" ");
    ok(/edital/i.test(rotulo), `N8 o painel não diz que o relatório é do edital: "${rotulo}"`);

    /* e volta a olhar os cartões quando o modo volta */
    api.trocarModo("cartoes");
    ok(/Onde: bancada de cartões/.test(api.montarDiagnostico()),
       "N7 voltar para cartões não devolveu o foco");
    api.rtIniciarTela({ assunto: api.diagAssuntoPadrao() });
    api.montarPainelDiag();
    const rot2 = (api.$("diagAlvo").children || []).map((c) => c.textContent).join(" ");
    ok(!/edital/i.test(rot2) && /Tudo/.test(rot2),
       `N9 o rótulo não acompanhou a volta aos cartões: "${rot2}"`);

    /* O — o painel. A tabela de 231 linhas responde "qual a ordem?", que se
     * pergunta uma vez; o painel responde "e agora?", que se pergunta todo
     * dia. Aqui verifico que ele existe, agrupa por disciplina e mostra o
     * progresso — que era exatamente o que faltava. */
    const ED2 = ["# TCE-PE | prova: " + emDias(131) + " | horas: 12",
      "@ Auditoria :: 5", "+ Achado :: 5", "+ Papéis :: 3", "+ Amostragem :: 2",
      "@ Constitucional :: 3", "+ Princípios :: 4", "+ Ordem social :: 1"].join("\n");
    abrirEditalTeste("Painel O2", ED2, emDias(131));
    api.$("edHoras").value = 12;
    api.edRender(); api.hubRender();
    const conta = (el, cls) => {
      let n = 0;
      const anda = (e) => Array.from(e.children || []).forEach((fx) => {
        if ((fx.className || "").split(/\s+/).includes(cls)) n++;
        anda(fx);
      });
      anda(el); return n;
    };
    /* acha o primeiro elemento com a classe, descendo a árvore — par de
     * "conta" para navegar o "mapa das disciplinas" (v16.15) sem depender
     * de coordenadas de tela. Recebe a raiz de fora porque ".lac-nome" e
     * companhia existem TAMBÉM em "onde estão os buracos", uma caixa
     * acima — sem escopar em ".edm-caixa" os dois se confundiriam. */
    const achar = (el, cls) => {
      let r = null;
      const anda = (e) => Array.from(e.children || []).forEach((fx) => {
        if (!r && (fx.className || "").split(/\s+/).includes(cls)) r = fx;
        anda(fx);
      });
      anda(el); return r;
    };
    /* (19.69.0) a tabela única (buracos + mapa) mostra as disciplinas sem precisar abrir nada */
    const mapaO = achar(api.$("edPainel"), "edm-caixa");
    ok(!!mapaO, "O0 falta a tabela das disciplinas");
    ok(conta(mapaO, "edm-linha") === 2,
       `O1 esperava 2 linhas de disciplina, veio ${conta(mapaO, "edm-linha")}`);
    /* a barra do topo saiu do painel na v8.71 (era o mesmo numero do bloco
     * de acompanhamento, em outro formato); as das disciplinas ficam,
     * agora na linha densa do mapa */
    ok(conta(mapaO, "lac-ok") === 2,
       "O2 faltam as barras de progresso das disciplinas");
    /* o peso deixou de ser editável na própria linha (v16.15, "mapa das
     * disciplinas" — a linha densa não cabe um <select>). Abrir o
     * panorama é o caminho agora, e é lá que se prova que continua
     * editável — a ação não sumiu, só mudou de porta. */
    achar(mapaO, "edm-linha").onclick();
    ok(conta(api.$("dscAcoes"), "ed-peso") === 1,
       "O3 o peso da disciplina não é editável no panorama");
    api.$("dlgDisciplina").close();
    /* a agenda subiu para o topo na v8.70 — as linhas nascem lá */
    api.hubRender();
    ok(conta(api.$("edAgendaTopo"), "ed-item") + conta(api.$("edPainel"), "ed-item") > 0,
       "O4 a lista de \"Esta semana\" está vazia");

    /* O5 — as DUAS réguas. Marcar o tópico de maior peso tem de mover muito
     * mais o "% do peso" do que o "% dos tópicos": é a diferença entre as
     * duas que diz se o esforço foi para o lugar certo. */
    api.edProgresso["auditoria›achado"] = "feito";
    api.edRender();
    const res = api.$("edResumo").textContent || "";
    ok(/1 estudado|1 studied/.test(res), `O5 o resumo não contou o estudado: "${res}"`);
    const pctPeso = Number((res.match(/(\d+)% do peso|(\d+)% of weight/) || [])
      .slice(1).find(Boolean));
    ok(pctPeso > 20,
       `O5b o tópico de maior peso mexeu só ${pctPeso}% da régua do peso`);

    /* O5c — estudado e revisado são estados distintos, e revisado é o
     * subconjunto. O usuário marca os dois; o painel conta os dois. */
    api.edProgresso["auditoria›achado"] = "revisado";
    api.edRender();
    const pl = api.montarPlano(api.lerEdital(api.$("editalTexto").value),
      { horas: 12, prova: emDias(131), feitos: api.edProgresso });
    ok(pl.revisados === 1 && pl.feitos === 1,
       `O5c revisado devia contar como estudado também (${pl.feitos}/${pl.revisados})`);
    ok(pl.peso.pctRevisado === pl.peso.pctFeito,
       "O5d com um único tópico e ele revisado, as duas réguas do peso deviam bater");

    /* O6 — mudar o peso no cartão reescreve o TEXTO. Enquanto tela e texto
     * puderem divergir, uma das duas está mentindo e o usuário não sabe qual. */
    const disc = api.lerEdital(api.$("editalTexto").value).disciplinas[1];
    api.edMudarPeso(disc, 5);
    const depois = api.lerEdital(api.$("editalTexto").value).disciplinas[1];
    ok(depois.peso === 5, `O6 o peso não foi para o texto (veio ${depois.peso})`);
    ok(depois.nome === disc.nome, "O6b mudar o peso corrompeu o nome da disciplina");

    /* O7 — o registro do edital dá para achar sozinho */
    const soEd = api.registroTexto("edital");
    ok(/EDITAL/.test(soEd), "O7 o filtro do registro por modo não trouxe nada");
    ok(!/\[CORRIGIR\]/.test(soEd), "O7b o filtro do edital deixou passar evento de cartões");

    /* P — as linhas vêm ordenadas pelo PESO TOTAL NA PROVA, não pelo 1-5
     * da disciplina nem pela ordem do edital. Duas disciplinas de peso 3
     * podem representar fatias muito diferentes do que a prova cobra: o que
     * conta é a soma de (peso disc × peso tópico) de todos os tópicos. */
    api.trocarModo("edital");
    const FATIAS = ["# X | prova: " + emDias(131) + " | horas: 12",
      "@ Penal :: 3", "+ P1 :: 5", "+ P2 :: 5", "@ Constitucional :: 3"]
      .concat(Array.from({ length: 6 }, (_, k) => "+ C" + (k + 1) + " :: 4")).join("\n");
    api.$("editalTexto").value = FATIAS;
    api.$("edHoras").value = 12;
    api.$("edProva").value = emDias(131);
    api.edRender();
    if (!achar(api.$("edPainel"), "edm-linha")) {
      const cabP = achar(achar(api.$("edPainel"), "edm-caixa"), "edm-cab");
      if (cabP) cabP.onclick();
    }
    const colher = (raiz, cls) => {
      const out = [];
      const anda = (e) => Array.from(e.children || []).forEach((fx) => {
        if ((fx.className || "").split(/\s+/).includes(cls)) out.push(fx.textContent);
        anda(fx);
      });
      anda(raiz); return out;
    };
    const mapaP = achar(api.$("edPainel"), "edm-caixa");
    const ordem = colher(mapaP, "edm-nome");
    ok(ordem[0] === "Constitucional",
       `P1 a primeira linha devia ser a de maior fatia da prova, veio "${ordem[0]}"`);
    /* A FATIA MORA NA PRÓPRIA LINHA AGORA.
     * No cartão antigo ela só aparecia depois de expandido — "medir na
     * capa seria medir a tela antiga". Na linha densa do mapa ela é uma
     * das quatro colunas, visível sem abrir nada: é o ganho de trocar o
     * cartão por uma tabela. P2/P3 conferem que os dois números batem
     * com o cálculo, na mesma ordem das linhas. */
    const vales = colher(mapaP, "edm-vale");
    ok(vales.length === 2, "P2 as linhas não mostram a fatia da prova");
    ok(/71/.test(vales[0]) && /29/.test(vales[1]),
       `P3 as fatias não batem com o cálculo: ${vales.join(" / ")}`);

    /* P4 — o rodapé de exportar é da bancada de cartões e some no edital.
     * A DIV INTEIRA some agora ("rodape"), não só o conteúdo de dentro
     * ("rodapeExportar") — desde que o rodapé técnico (chave da IA,
     * base, diagnóstico) se mudou para dlgConfig, rodapeExportar é tudo
     * o que resta dentro de rodape, e escondê-lo sozinho deixaria a
     * barra de pé, vazia, em todo modo que não é cartões. */
    ok(api.$("rodape").hidden === true,
       "P4 os botões de exportar .txt/.apkg aparecem no modo edital");
    api.trocarModo("cartoes");
    ok(api.$("rodape").hidden === false,
       "P5 os botões de exportar sumiram do modo a que pertencem");
    api.trocarModo("edital");

    /* Q — o outro lado da ponte. O app gerava o prompt e não dizia para onde
     * a resposta volta; agora volta com CONFERÊNCIA, porque resumir um edital
     * de 231 linhas é exatamente o que a IA faz quando o pedido é longo. */
    api.trocarModo("edital");
    const PLANO3 = ["# X | prova: " + emDias(131) + " | horas: 12", "@ A :: 5",
      "+ a1 :: 5 :: pq", "+ a2 :: 4 :: pq", "@ B :: 2", "+ b1 :: 3 :: pq"].join("\n");
    api.$("editalTexto").value = PLANO3;
    api.$("edProva").value = emDias(131);
    api.$("edHoras").value = 12;
    api.edRender();

    /* colagem que PERDE tópicos tem de ser acusada antes de aplicar */
    api.$("edColarTexto").value = ["# X | prova: " + emDias(131) + " | horas: 12",
      "@ A :: 5", "+ a1 :: 5 :: pq"].join("\n");
    const conf = api.edConferirColagem();
    ok(conf && conf.topicosAntes === 3 && conf.topicosDepois === 1,
       `Q1 a conferência não contou certo (${conf && conf.topicosAntes}→${conf && conf.topicosDepois})`);
    ok(!api.$("edColarAviso").hidden, "Q2 perdeu 2 tópicos e não avisou");
    /* dos 3 tópicos, só "a1" sobrevive: somem 2 e não entra nenhum novo */
    ok(conf.somem.length === 2 && conf.surgem.length === 0,
       `Q3 a conferência não lista o que sai e o que entra (${conf.somem.length}/${conf.surgem.length})`);

    /* Q4/Q5 — mudar o PESO de uma disciplina passou a exigir confirmação:
     * peso é o que decide a ordem de estudo do plano inteiro, e trocar isso
     * calado é mudar a prioridade de tudo sem a pessoa saber. */
    api.$("edColarTexto").value = PLANO3.replace("@ B :: 2", "@ B :: 4");
    const conf2 = api.edConferirColagem();
    ok(conf2.topicosAntes === conf2.topicosDepois && conf2.orfaos.length === 0,
       "Q4 acusou perda de tópico ou de progresso numa colagem íntegra");
    ok(conf2.pesosMudam.length === 1,
       "Q4b a mudança de peso não foi detectada na conferência");
    /* (19.57.0) a troca de peso e a confirmação final viraram UM painel das mudanças (âmbar: peso de B 3 → 4) */
    const aplicando = api.edAplicarColagem();
    for (let i = 0; i < 6; i++) { await Promise.resolve(); api.uiModalResponder(true); }
    await aplicando;
    ok(api.lerEdital(api.$("editalTexto").value).disciplinas[1].peso === 4,
       "Q5 a colagem confirmada não foi aplicada");

    /* Q6 — o simulador responde enquanto se arrasta */
    api.$("editalTexto").value = ["# X | prova: " + emDias(15) + " | horas: 2", "@ A :: 5"]
      .concat(Array.from({ length: 40 }, (_, k) => "+ t" + k + " :: 5 :: pq")).join("\n");
    api.$("edProva").value = emDias(15);
    api.$("edHorasSlider").value = 2;
    api.edSimular();
    /* o DOM de mentira nao compoe textContent a partir dos filhos */
    const textoDe = (el) => ((el.children || []).map((c) => c.textContent).join(" ")
      || el.textContent || "");
    const pouco = textoDe(api.$("edSimTxt"));
    api.$("edHorasSlider").value = 40;
    api.edSimular();
    const muito = textoDe(api.$("edSimTxt"));
    ok(pouco !== muito, "Q6 mudar as horas no controle não mudou a resposta");
    ok(/fora|left out/.test(pouco), "Q7 com 2h/semana devia sobrar gente de fora");
    ok(/cabem|fit/.test(muito), "Q8 com 40h/semana devia caber tudo");

    /* R — os quatro defeitos que o usuário relatou de uma vez. */
    api.trocarModo("edital");
    const PL = ["# X | prova: " + emDias(131) + " | horas: 6", "@ Pesada :: 5",
      "+ A :: 5 :: pq", "+ B :: 5 :: pq", "@ Leve :: 1", "+ C :: 2 :: pq"].join("\n");
    api.$("editalTexto").value = PL;
    api.$("edProva").value = emDias(131);
    api.edRender();

    /* R1 — arrastar as horas TEM de mudar o valor de verdade. Antes o
     * controle mexia só no campo e o edRender seguinte lia a linha "#" do
     * texto e devolvia o número antigo. */
    api.edMudarHoras(25);
    ok(Number(api.$("edHoras").value) === 25, "R1 o campo não acompanhou");
    ok(api.lerEdital(api.$("editalTexto").value).cfg.horas === 25,
       "R1b as horas não foram para o texto, então voltariam no próximo render");

    /* R2 — marcar e DESMARCAR. A linha era um <label> com a caixa dentro:
     * clicar em qualquer lugar alternava, e desfazer parecia não funcionar. */
    const P2 = () => api.montarPlano(api.lerEdital(api.$("editalTexto").value),
      { horas: 25, prova: emDias(131), feitos: api.edProgresso });
    api.edMarcar(P2().itens[0], "feito");
    ok(P2().feitos === 1, "R2 marcar não contou");
    api.edMarcar(P2().itens[0], null);
    ok(P2().feitos === 0, "R2b desmarcar não desfez");

    /* R3 — o diário registra e permite apagar um clique errado */
    const antesD = api.edDiario.length;
    api.edMarcar(P2().itens[0], "feito");
    ok(api.edDiario.length === antesD + 1, "R3 o diário não registrou a marca");
    api.apagarDoDiario(api.edDiario.length - 1);
    ok(P2().feitos === 0, "R3b apagar o último registro não desfez a marca");

    /* R4 — todo item da semana explica POR QUE está sendo recomendado */
    const pq = api.edPorque(P2().itens[0]);
    ok(pq && pq.length > 15, "R4 o item não traz a justificativa");
    ok(/peso|weight/.test(pq) && /%/.test(pq),
       `R4b a justificativa devia citar peso e fatia da prova: "${pq}"`);

    /* S — os defeitos da rodada anterior, agora com teste. */
    api.trocarModo("edital");
    /* S1 — o rodapé de exportar tinha "display:flex" EMBUTIDO, que vence a
     * regra [hidden]{display:none} do navegador: o elemento ficava escondido
     * no papel e visível na tela. Sobreviveu a duas correções por isso. */
    const CSS2 = require("fs").readFileSync(
      require("path").join(__dirname, "..", "docs", "index.html"), "utf8");
    const tagRodape = (CSS2.match(/<div[^>]*id="rodapeExportar"[^>]*>/) || [""])[0];
    ok(!/style="[^"]*display/.test(tagRodape),
       "S1 o rodapé voltou a ter display embutido, que anula o hidden");
    /* S1b — MESMA REGRA NO ELEMENTO QUE HOJE É O DONO DO "hidden": desde
     * que o rodapé técnico saiu para dlgConfig, é "rodape" (a div de
     * fora) quem esconde/mostra, não mais "rodapeExportar" sozinho — o
     * mesmo bug do S1 poderia voltar aqui. */
    const tagRodapeTudo = (CSS2.match(/<div[^>]*id="rodape"[^>]*>/) || [""])[0];
    ok(!/style="[^"]*display/.test(tagRodapeTudo),
       "S1b o rodape (div de fora) ganhou display embutido, que anula o hidden");

    /* S2 — o diário não pode contradizer o contador. Quem já tinha progresso
     * marcado antes de o diário existir via 8 estudados e o diário vazio. */
    const PL2 = ["# X | prova: " + emDias(131) + " | horas: 12", "@ A :: 5",
      "+ a1 :: 5 :: pq", "+ a2 :: 4 :: pq"].join("\n");
    api.$("editalTexto").value = PL2;
    api.$("edProva").value = emDias(131);
    api.edProgresso["a›a1"] = "feito";        /* marca do formato antigo */
    api.edDiario.length = 0;
    api.edRender();
    ok(api.edDiario.length >= 1,
       "S2 marca antiga não virou registro: contador e diário se contradizem");

    /* S3 — a semana intercala disciplinas. Ordenar só por peso agrupava
     * sete horas seguidas de Direito Administrativo, que ninguém estuda. */
    const MIX = ["# X | prova: " + emDias(131) + " | horas: 9", "@ Adm :: 5"]
      .concat(Array.from({ length: 6 }, (_, k) => "+ ADM" + k + " :: 5 :: pq"))
      .concat(["@ Fin :: 5"])
      .concat(Array.from({ length: 6 }, (_, k) => "+ FIN" + k + " :: 5 :: pq")).join("\n");
    const pm = api.montarPlano(api.lerEdital(MIX),
      { horas: 9, prova: emDias(131), feitos: {} });
    const semana = api.semanaAtual(pm).map((i) => i.disciplina);
    let seguidas = 1, pior = 1;
    for (let k = 1; k < semana.length; k++) {
      seguidas = semana[k] === semana[k - 1] ? seguidas + 1 : 1;
      pior = Math.max(pior, seguidas);
    }
    ok(pior <= 2, `S3 ${pior} tópicos seguidos da mesma disciplina na semana`);

    /* T — clicar na disciplina, na agenda, abre a disciplina. Era texto
     * morto: o gesto óbvio de quem quer ver o resto da matéria não fazia
     * nada, e o único caminho era procurar o cartão certo entre dezessete. */
    api.trocarModo("edital");
    const DSC = ["# X | prova: " + emDias(131) + " | horas: 12", "@ Financeiro :: 5",
      "+ F1 :: 5 :: pq", "+ F2 :: 4 :: pq", "@ Civil :: 2", "+ C1 :: 3 :: pq"].join("\n");
    /* passa pelo hub: desde a v8.70 a agenda vive no topo e só existe para
     * editais cadastrados na lista — carregar o texto direto no campo já
     * não é o caminho que o usuário percorre */
    /* isolado: a agenda do topo junta TODOS os editais ativos, entao um
     * edital deixado por outro bloco poria linhas de outra disciplina na
     * frente e o clique abriria o panorama errado */
    abrirEditalTeste("Panorama T", DSC, emDias(131));
    const acha = (el, cls, out) => {
      out = out || [];
      Array.from(el.children || []).forEach((f) => {
        if ((f.className || "").split(/\s+/).includes(cls)) out.push(f);
        acha(f, cls, out);
      });
      return out;
    };
    /* A agenda saiu do painel e subiu para o topo na v8.70 (eram DUAS
     * agendas com o mesmo nome e números diferentes). O link da disciplina
     * continua tendo de existir e abrir o panorama — só que agora ele mora
     * nas linhas da agenda de cima. */
    /* (19.94.0) "ver a disciplina" mora no "⋯" de cada linha da agenda (era o nome sublinhado no meio do motivo) */
    api.hubRender();
    const bmDisc = acha(api.$("edAgendaTopo"), "ed-mais-bt")[0];
    if (bmDisc) bmDisc.onclick({ stopPropagation() {} });
    const links = acha(api.$("edAgendaTopo"), "ed-menu-disc");
    ok(links.length > 0, "T1 o '⋯' da linha da agenda não leva à disciplina");
    /* T2 mudou de pergunta: não existe mais um cartão para "já estar
     * aberto" — o que precisa continuar recolhido por padrão é o mapa
     * das disciplinas inteiro (v16.15). "edMapaAberto" é module-level e
     * pode ter ficado ligado de um bloco O/P anterior nesta mesma sessão
     * de teste; a asserção que interessa é sobre uma renderização FRESCA
     * (edital novo, como abrirEditalTeste acabou de fazer), então
     * recolhe antes de perguntar — sem isso T2 provaria a ordem dos
     * testes, não o comportamento do app. */
    /* (19.69.0) a tabela única mostra as disciplinas logo de cara; "ver todas" só existe com mais de 8 */
    ok(acha(api.$("edPainel"), "edm-linha").length > 0 && acha(api.$("edPainel"), "edm-cab").length === 0,
       "T2 a tabela das disciplinas devia aparecer aberta, sem botão de 'ver todas' com poucas disciplinas");
    links[0].onclick({ stopPropagation() {} });
    /* abre uma JANELA com o panorama, em vez de rolar a página até o cartão:
     * rolar fazia o usuário perder o lugar onde estava e ainda procurar o
     * que tinha aberto */
    ok((api.$("dscTitulo").textContent || "").length > 0,
       "T3 clicar na disciplina não abriu o panorama dela");
    ok((api.$("dscResumo").children || []).length === 4,
       "T3b o panorama não trouxe os quatro números");
    ok((api.$("dscLista").children || []).length > 0,
       "T3c o panorama veio sem a lista de tópicos");


    /* V — backup: um arquivo, tudo dentro, e ida e volta sem perda. */
    api.matIniciar();
    api.edIniciar();   /* (19.320.0) antes de abrir a tela do edital nada é gravado, como no app */
    api.bkIniciar();
    api.trocarModo("edital");
    /* bloco isolado: o resumo do backup passou a somar TODOS os editais da
     * lista, então um edital deixado por um teste anterior entraria na
     * conta e faria este número variar conforme a ordem dos blocos */
    (api.editaisLista() || []).slice().forEach((x) => api.edApagar(x.id));
    api.edAbrir(null);
    const BKED = ["# X | prova: " + emDias(131) + " | horas: 12", "@ Financeiro :: 5",
      "+ Receita Pública :: 5 :: pq", "+ Despesa :: 4 :: pq"].join("\n");
    api.$("editalTexto").value = BKED;
    api.$("edProva").value = emDias(131);
    api.edRender();
    api.matGravar(api.matChave("Financeiro", "Receita Pública"), "ingresso definitivo",
      { disciplina: "Financeiro", topico: "Receita Pública" });
    api.$("editor").value = "P1 :: R1 :: t\n\nP2 :: R2 :: t";
    api.autoSalvar();

    const bk = api.montarBackup();
    ok(bk.formato === "backup/1", "V1 backup sem formato versionado");
    ok(bk.resumo.topicos === 2 && bk.resumo.resumos === 1,
       `V2 o resumo do backup não bate: ${JSON.stringify(bk.resumo)}`);
    ok(Object.keys(bk.dados).length === 4,
       "V3 o backup não cobre os quatro grupos (cartões, edital, material, prefs)");

    /* V4 — a conferência tem de acusar o que vai ENCOLHER, antes de mexer */
    const menor = JSON.parse(JSON.stringify(bk));
    menor.dados.edital.eac_edital_texto = "@ Financeiro :: 5\n+ Receita Pública :: 5 :: pq";
    menor.resumo = null;
    const cmp = api.compararBackup(menor);
    ok(cmp.perdeAlgo, "V4 restaurar um backup menor não foi acusado como perda");
    ok(cmp.linhas.some((l) => l.chave === "topicos" && l.perde),
       "V4b a linha de tópicos devia estar marcada como perda");

    /* V5 — ida e volta: restaurar o próprio backup não muda nada */
    const estAntes = JSON.stringify(api.resumoAtual());
    api.restaurarBackup(bk);
    ok(JSON.stringify(api.resumoAtual()) === estAntes,
       "V5 restaurar o próprio backup alterou o estado");

    /* V6 — lixo não passa, e o app diz por quê */
    ok(!!api.validarBackup({ app: "outro" }), "V6 aceitou arquivo de outro app");
    ok(!!api.validarBackup(null), "V6b aceitou nulo");
    let quebrou = false;
    try { api.restaurarBackup({ app: "EasyAnkiCards", dados: {} }); }
    catch (e) { quebrou = true; }
    ok(quebrou, "V6c restaurou um backup vazio em vez de recusar");

    /* W — material de estudo ligado ao edital pela MESMA chave */
    const ch = api.matChave("Financeiro", "Receita Pública");
    ok(api.matTem(ch), "W1 o resumo não foi guardado");
    ok(ch === "financeiro›receita pública",
       `W1b a chave divergiu da do progresso: "${ch}"`);
    abrirEditalTeste("Material W", api.$("editalTexto").value, api.$("edProva").value);
    const achaW = (el, cls, out) => {
      out = out || [];
      Array.from(el.children || []).forEach((f) => {
        if ((f.className || "").split(/\s+/).includes(cls)) out.push(f);
        achaW(f, cls, out);
      });
      return out;
    };
    api.hubRender();
    /* (19.94.0) o material da linha é uma frase ("tem: resumo · 2 cartões" ou "ainda sem material"), uma por linha */
    const docs = achaW(api.$("edAgendaTopo"), "ed-item-tem")
      .concat(achaW(api.$("edPainel"), "ed-item-tem"));
    /* O INDICADOR VIROU ETIQUETA DE STATUS, EM PALAVRAS.
     * Antes era um ícone sempre presente, aceso ou apagado. Agora a
     * etiqueta só existe quando há material — a AUSÊNCIA é a informação,
     * e ícone apagado em toda linha era parte do ruído. Por isso a
     * segunda verificação mudou de "existe um apagado" para "a linha sem
     * material não tem etiqueta nenhuma". */
    ok(docs.some((d) => /resumo/.test(d.textContent || "")), "W2 nenhum tópico mostra que tem resumo");
    /* T1: o RESUMO aparece em TODA linha — "resumo" quando existe, "+ resumo" (tracejado) quando falta: criar não pode
     * morar escondido no fim da linha */
    ok(docs.every((d) => /(^| )vazio( |$)/.test(d.className || "") ? /sem material/.test(d.textContent) : /^tem: /.test(d.textContent)),
       "W3 a frase do material diz o que tem, ou que ainda nao ha material");
    const linhasW = achaW(api.$("edAgendaTopo"), "ed-item")
      .concat(achaW(api.$("edPainel"), "ed-item"));
    ok(linhasW.length === docs.length && docs.some((d) => /(^| )vazio( |$)/.test(d.className)),
       "W3b toda linha diz o material, inclusive quem ainda não tem ('ainda sem material')");
    /* W5 — PARA QUAL CONCURSO. Sem esta marca, o dia em que existirem dois
     * planos os históricos se misturam, e informação que não foi gravada na
     * hora não se recupera depois. */
    api.$("editalTexto").value =
      "# TCE-PE Auditor | prova: " + emDias(131) + " | horas: 12\n@ Financeiro :: 5\n+ Receita :: 5 :: pq";
    api.edRender();
    const pW = api.montarPlano(api.lerEdital(api.$("editalTexto").value),
      { horas: 12, prova: emDias(131), feitos: {} });
    api.edMarcar(pW.itens[0], "feito", { minutos: 60, formas: ["leitura"], humor: "boa" });
    const ult = api.edDiario[api.edDiario.length - 1];
    ok(ult.cc === "TCE-PE Auditor",
       `W5 o registro não gravou o concurso (${JSON.stringify(ult.cc)})`);
    ok(Array.isArray(ult.f) && ult.hu,
       "W5b o registro perdeu a forma de estudo ou a produtividade");
    const chW = api.matChave("Financeiro", "Receita");
    api.matGravar(chW, "texto", { disciplina: "Financeiro", topico: "Receita" });
    ok(api.matObter(chW).concurso === "TCE-PE Auditor",
       "W6 o resumo não gravou de qual concurso nasceu");

    api.matGravar(ch, "   ");
    ok(!api.matTem(ch), "W4 esvaziar o texto devia apagar o resumo");

    /* X — o material: formatação, leitura e registro de leitura. */
    api.matIniciar();
    /* X1 — o que se guarda é TEXTO. Guardar HTML amarraria o material ao
     * navegador de hoje e abriria porta para o que for colado de fora. */
    const html = api.matParaHtml(
      "# Titulo\n\nA receita **publica** e _definitiva_.\n\n- um\n- dois\n\n"
      + "==destaque== e <script>alugar()</script>");
    ok(/<h3>Titulo<\/h3>/.test(html), "X1 título não virou cabeçalho");
    ok(/<b>publica<\/b>/.test(html) && /<i>definitiva<\/i>/.test(html),
       "X1b negrito ou itálico não converteram");
    ok((html.match(/<li>/g) || []).length === 2, "X1c a lista não virou lista");
    ok(/<mark[^>]*>destaque<\/mark>/.test(html), "X1d o destaque não converteu");
    ok(!/<script>/.test(html) && /&lt;script&gt;/.test(html),
       "X2 HTML de fora passou sem ser escapado");

    /* X3 — agrupamento concurso → disciplina → tópico */
    [["TCE-PE", "Financeiro", "Receita"], ["TCE-PE", "Financeiro", "Despesa"],
     ["TCU", "Auditoria", "NBASP"]].forEach(([cc, d, tp]) =>
      api.matGravar(api.matChave(d, tp), "conteudo de " + tp,
        { disciplina: d, topico: tp, concurso: cc }));
    const arv = api.matAgrupado("");
    ok(arv.size === 2, `X3 esperava 2 concursos, veio ${arv.size}`);
    ok(arv.get("TCE-PE").get("Financeiro").length === 2,
       "X3b a disciplina não agrupou os dois tópicos");

    /* X4 — o filtro procura em tudo, inclusive no conteúdo */
    ok(api.matAgrupado("nbasp").size === 1, "X4 o filtro por tópico falhou");
    ok(api.matAgrupado("conteudo de Receita").size === 1,
       "X4b o filtro não olha o conteúdo do resumo");
    ok(api.matAgrupado("xyz").size === 0, "X4c o filtro devolveu o que não existe");

    /* X5 — ler é estudar: registrar a leitura entra no diário */
    api.trocarModo("edital");
    api.$("editalTexto").value =
      "# TCE-PE | prova: " + emDias(131) + " | horas: 12\n@ Financeiro :: 5\n+ Receita :: 5 :: pq";
    api.edRender();
    const nAntes = api.edDiario.length;
    api.matAbrirEditor({ disciplina: "Financeiro", nome: "Receita" }, "ler");
    api.matRegistrarLeitura();
    /* X5 — LER É ESTUDAR, MAS QUEM DIZ QUANTO TEMPO É QUEM LEU.
     * Antes isto gravava direto no diário com um tempo ESTIMADO pelo
     * tamanho do texto, e dava o tópico por concluído: 13 mil caracteres
     * viravam "9 minutos" e fechavam um assunto planejado para uma hora.
     * Agora abre o registro de sempre, preenchido, e espera confirmação. */
    ok(api.edDiario.length === nAntes,
       "X5 registrar a leitura escreveu no diário sem confirmação");
    ok(api.$("dlgRegistro").open === true,
       "X5b registrar a leitura não abriu o registro de estudo");
    ok(api.$("regTitulo").textContent === "Receita",
       "X5c o registro abriu no tópico errado");
    ok(api.regFormasAtual().length === 1 && api.regFormasAtual()[0] === "resumo",
       "X5d a forma não veio marcada como leitura de resumo");
    ok(api.$("regMinutos").value === "" && api.regTempoPlanejadoAtual() >= 5,
       "X5e o tempo ESTIMADO pela leitura é sugestão (a um toque), com piso de 5 minutos — não entra sozinho no campo (v18.58.0)");
    /* e confirmando, aí sim entra no diário */
    api.confirmarRegistroTeste({ preventDefault() {} });
    ok(api.edDiario.length === nAntes + 1,
       "X5f confirmando, o registro devia entrar no diário");
    const regUlt = api.edDiario[api.edDiario.length - 1];
    ok(regUlt.f && regUlt.f.includes("resumo"),
       "X5g o registro não guardou que a forma foi leitura de resumo");

    /* Y — colagem de fora. O NotebookLM devolve markdown com hábitos
     * próprios e referências numeradas que só fazem sentido dentro dele.
     * Converter na COLAGEM, e não na exibição, deixa o material guardado no
     * formato do app em vez de carregar para sempre a sintaxe de origem. */
    const NB = ["### Achado de auditoria", "", "O achado é a constatação [1].", "",
      "* Elemento **crítico**", "* Outro item [2, 3]", "",
      "| Campo | Valor |", "|---|---|", "| Critério | a norma |", "",
      "Texto com *ênfase* e __negrito__ [4]."].join("\n");
    const limpo2 = api.matLimparColagem(NB);
    ok(/^## Achado/m.test(limpo2), "Y1 título de nível 3 não virou o nível do app");
    ok(!/\[1\]|\[2, 3\]|\[4\]/.test(limpo2),
       "Y2 as referências numeradas do NotebookLM sobreviveram");
    ok(/^- Elemento \*\*crítico\*\*/m.test(limpo2),
       "Y3 a lista com asterisco não virou lista do app");
    ok(/_ênfase_/.test(limpo2) && /\*\*negrito\*\*/.test(limpo2),
       "Y4 itálico ou negrito não foram convertidos");
    ok(/Critério — a norma/.test(limpo2) && !/\|---\|/.test(limpo2),
       "Y5 a tabela não virou linha legível");
    /* e o negrito legítimo não pode ser comido pela regra do itálico */
    ok(api.matLimparColagem("um **negrito** aqui").includes("**negrito**"),
       "Y6 a conversão de itálico destruiu o negrito");

    /* Z — gerar por um tópico devolve os cartões PELA BANCADA DE VERDADE,
     * não por uma caixa solta.
     *
     * O RELATO REAL: os cartões gerados a partir de um tópico saíam
     * "muito simples", sem a pré-visualização/legenda/avisos que a
     * Bancada dá a tudo o mais — porque eles nunca passavam por ela. E
     * fechar aquela tela e colar de novo podia apagar um trabalho que já
     * estivesse em andamento na Bancada, se colasse por cima em vez de
     * somar. As duas coisas são o que este bloco prova que NÃO acontece
     * mais: a resposta da IA entra pela MESMA colarMaisTexto() que
     * "Colar mais texto" já usa (soma, nunca substitui), e salvar no
     * material continua sendo o "Salvar no material de estudo" que a
     * Bancada já tinha (cmAbrir/dlgCartaoMat, testado à parte em
     * cartoes-material.js) — não um caminho novo e mais fraco. */
    api.$("editor").value = "@ Já estava aqui\nUma pergunta antiga :: uma resposta antiga";
    api.abrirGerar("texto base", { disciplina: "Financeiro", topico: "Receita" });
    ok(api.$("dlgGerar").open === true, "Z1 a janela do prompt não abriu");
    ok(!api.$("btnGenMaterial"),
       "Z1b o botão de guardar no material direto desta tela ainda existe — "
       + "ele pulava a pré-visualização da Bancada, e foi isso que criou "
       + "cartões simples demais");
    const origemZ = api.genOrigemAtual();
    ok(origemZ && origemZ.disciplina === "Financeiro" && origemZ.topico === "Receita",
       "Z1c a origem do tópico não ficou guardada");
    ok(api.genPendenteAtual() === true,
       "Z1d abrir o gerador não marcou que há uma resposta pendente");

    api.$("btnGenFechar").onclick();
    ok(api.$("dlgGerar").open === false, "Z2 fechar não fechou a janela");
    ok(api.modoAtual === "cartoes", "Z2b fechar não levou de volta para a Bancada");
    ok(api.$("genAviso").hidden === false,
       "Z2c o aviso de \"cole a resposta aqui\" não apareceu na Bancada");
    ok(/Receita/.test(api.$("genAviso").textContent || ""),
       "Z2d o aviso não cita o tópico de origem: " + api.$("genAviso").textContent);
    ok(/pulsa/.test(api.$("btnColarMais").className || ""),
       "Z2e \"colar mais texto\" não pulsa enquanto há resposta pendente");

    janela.__area = "O que é receita? :: Ingresso :: fin\nE despesa? :: Saída :: fin";
    await api.colarMaisTexto();
    ok(/Já estava aqui/.test(api.$("editor").value),
       "Z3 colar a resposta da IA apagou o que já estava na Bancada — "
       + "o cuidado pedido explicitamente era não deixar isso acontecer");
    ok(/O que é receita\?/.test(api.$("editor").value),
       "Z3b a resposta da IA não entrou na Bancada");
    ok(api.genPendenteAtual() === false,
       "Z4 colar a resposta não desligou o aviso de pendente");
    ok(api.$("genAviso").hidden === true,
       "Z4b o aviso continuou visível depois de colada a resposta");
    ok(!/pulsa/.test(api.$("btnColarMais").className || ""),
       "Z4c \"colar mais texto\" continuou pulsando depois de atendido");

    /* apagar tudo começa do zero de verdade: a origem de uma geração
     * anterior não pode rotular um lote seguinte sem relação nenhuma */
    api.abrirGerar("outro texto", { disciplina: "Português", topico: "Crase" });
    api.$("editor").value = "algo";
    const pZ5 = api.$("btnApagarTudo").onclick();
    api.uiModalResponder(true);
    await pZ5;
    ok(!api.genOrigemAtual(),
       "Z5 apagar tudo não limpou a origem de uma geração anterior");
    ok(api.genPendenteAtual() === false,
       "Z5b apagar tudo não desligou o aviso de pendente de uma geração anterior");

    /* AA — o indicador da agenda. Ele nascia apagado mesmo havendo material:
     * matCarregar() só rodava dentro de matIniciar(), que executa DEPOIS do
     * edIniciar() — a agenda era desenhada com a lista de resumos vazia. */
    api.trocarModo("edital");
    api.$("editalTexto").value = ["# TCE-PE | prova: " + emDias(131) + " | horas: 12",
      /* nomes próprios deste bloco: os blocos anteriores já criaram material
       * para Receita e Despesa, e reaproveitá-los mediria o teste, não o app */
      "@ Orcamentario :: 5", "+ Ciclo AA :: 5 :: pq", "+ Vedacao AA :: 4 :: pq"].join("\n");
    api.matGravar(api.matChave("Orcamentario", "Ciclo AA"), "conteudo",
      { disciplina: "Orcamentario", topico: "Ciclo AA" });
    abrirEditalTeste("Indicador AA", api.$("editalTexto").value, emDias(131));
    const achaAA = (el, cls, out) => {
      out = out || [];
      Array.from(el.children || []).forEach((f) => {
        if ((f.className || "").split(/\s+/).includes(cls)) out.push(f);
        achaAA(f, cls, out);
      });
      return out;
    };
    /* os indicadores viajam com a agenda, e a agenda subiu para o topo na
     * v8.70. Procurar só no painel é procurar onde ela não está mais. */
    api.hubRender();
    const achaAg = (cls) => achaAA(api.$("edAgendaTopo"), cls)
      .concat(achaAA(api.$("edPainel"), cls));
    /* (19.94.0) o material da linha é uma frase: "tem: resumo" ou "ainda sem material" */
    const docsAA = achaAg("ed-item-tem");
    ok(docsAA.some((d) => /resumo/.test(d.textContent || "")), "AA1 o indicador de material não apareceu na agenda");
    ok(docsAA.every((d) => /^tem: /.test(d.textContent || "") || (/(^| )vazio( |$)/.test(d.className) && /sem material/.test(d.textContent))),
       "AA1b quem não tem material diz isso (e não finge que tem)");

    /* AA2 — e distingue "tem resumo" de "tem cartões guardados" */
    api.matGravarCartoes(api.matChave("Orcamentario", "Vedacao AA"),
      "O que é vedação? :: Limite :: fin\nE empenho? :: Fase :: fin",
      { disciplina: "Orcamentario", topico: "Vedacao AA" });
    api.edRender(); api.hubRender();
    api.hubRender();
    const comCards = achaAg("ed-item-tem").filter((d) => /cart/.test(d.textContent || ""));
    ok(comCards.length === 1,
       `AA2 esperava 1 indicador de cartões, veio ${comCards.length}`);
    /* a contagem vive DENTRO do rotulo agora ("3 cartões"), em vez de
     * um crachá posicionado por cima do ícone — que era o que espremia
     * as palavras numa caixinha quadrada. */
    ok(comCards.some((d) => /\d/.test(d.textContent || "")),
       "AA3 o indicador de cartões não diz quantos são: "
       + JSON.stringify(comCards.map((d) => d.textContent)));

    /* K — a barra de modos. O que precisa ser verdade desde o esqueleto:
     * trocar de modo esconde uma secao e mostra a outra, e — o que mais
     * importa — NAO encosta no texto do editor. Um modo novo que apague o
     * trabalho do outro seria a repeticao do acidente dos 137 cartoes. */
    api.montarBarraModos();
    const GUARDADO = "Uma pergunta qualquer :: Uma resposta :: tag_z";
    api.$("editor").value = GUARDADO;
    ok(api.MODOS.length >= 4, "K1 esperava pelo menos quatro modos no registro");
    ok(!api.MODOS.some((m) => m.id === "ferramentas") && !api.$("secFerramentas"),
       "K1b (19.136.0) a aba Ferramentas foi extinta e voltou");
    /* a importacao de arquivo mudou de casa: tem de estar DENTRO do modo
     * ferramentas, senao volta a poluir a bancada */
    ok(!!api.$("btnImportar"), "K1c o botao de importar sumiu");
    /* (19.73.0) a ordem pedida: Edital, Cartões, Discursivas, Questões e o resto */
    ok(api.MODOS.slice(0, 4).map((m) => m.id).join() === "edital,cartoes,discursivas,questoes", "K2 a ordem do menu devia ser edital, cartões, discursivas, questões: " + api.MODOS.map((m) => m.id).join());
    api.trocarModo("edital");
    ok(api.modoAtual === "edital", "K3 nao trocou para o modo edital");
    /* sem a guarda abaixo, um modo apontando para secao inexistente estoura
     * aqui com "cannot read hidden of null" — que nao diz a ninguem qual
     * modo esta errado. Reportar vale mais que quebrar. */
    const semSecao = api.MODOS.filter((m) => !api.$(m.secao)).map((m) => m.secao);
    ok(semSecao.length === 0, "K3b modo apontando para secao inexistente: " + semSecao.join(", "));
    const vis = api.MODOS.filter((m) => api.$(m.secao) && !api.$(m.secao).hidden).map((m) => m.id);
    ok(vis.length === 1 && vis[0] === "edital",
       `K4 devia estar visivel so o edital, esta: ${vis.join(",") || "nenhum"}`);
    api.trocarModo("cartoes");
    ok(api.$("editor").value === GUARDADO,
       "K5 trocar de modo mexeu no texto do editor");
    api.trocarModo("inexistente");
    ok(api.modoAtual === "cartoes", "K6 modo desconhecido devia cair em cartoes");

    /* J — o cartao preso a prova de origem. Formato impecavel, conteudo
     * nulo: pergunta ONDE estava a resposta. O detector existe porque a
     * regra nos prompts e' um PEDIDO — e a IA obedeceu ao pedido errado,
     * preservando com fidelidade o andaime da prova. */
    const PRESO = [
      "Qual a ordem correta das definicoes da Questao 17? A ordem e a Letra A. :: pol",
      /* segundo caso real: nao cita numero de questao nem "Letra X", e o
       * "Gabarito" esta no TITULO — escapou da primeira versao do detector */
      "@ Metodos Preditivos — Gabarito da Questao\nQual alternativa indica a caracteristica dos metodos preditivos? A alternativa correta e a D) planejamento completo. :: gp",
      "O que se decide na formulacao da agenda? :: Quais problemas entram na pauta :: pol",
      /* dois falsos positivos que NAO podem ser marcados */
      "O que e a Letra Financeira do Tesouro? :: Titulo publico pos-fixado a Selic :: fin",
      "Qual costuma ser a alternativa mais barata de financiamento? :: O capital proprio retido :: fin",
      /* caso real (denuncia espontanea): "Qual a alternativa ..." em portugues comum, nao de multipla escolha */
      "Qual a alternativa ao pagamento direto do tributo na denuncia espontanea quando o valor depender de apuracao? Deve ser efetuado o {{c1::deposito do valor arbitravel}}. :: ctm",
      "Qual a alternativa financeira na denuncia espontanea quando o valor do tributo depender de apuracao previa? E indispensavel o {{c1::deposito da quantia arbitravel}}. :: ctm",
      "Qual alternativa processual resta ao contribuinte apos o prazo? :: A acao anulatoria :: ctm",
    ].join("\n\n");
    api.$("editor").value = PRESO;
    const rP = api.parseAtual();
    const presos = api.cartoesDependentes(rP);
    ok(presos.length === 2, `J1 esperava 2 cartoes presos, veio ${presos.length}: ${presos.map((c) => c.front).join(" | ")}`);
    const depFn = (txt) => api.cartoesDependentes({ cards: [{ front: txt, back: "x", titulo: "" }] }).length;
    ok(depFn("Qual alternativa apresenta a regra do prazo?") === 1 && depFn("Qual a alternativa correta?") === 1 && depFn("Qual alternativa indica o conceito de mora?") === 1 && depFn("Qual a alternativa é a que define o tributo?") === 1, "J1b 'Qual alternativa <verbo de prova>' continua sendo marcada (multipla escolha)");
    ok(depFn("Qual a alternativa ao pagamento direto?") === 0 && depFn("Qual a alternativa financeira na denuncia espontanea?") === 0 && depFn("Qual alternativa processual resta?") === 0, "J1c 'Qual a alternativa' em portugues comum NAO e' marcada (caso real: denuncia espontanea)");
    ok(/Questao 17/.test(presos[0].front || ""), "J2 apontou o cartao errado");
    /* K — o limite de "cartao longo": lacuna conta a pergunta e a resposta juntas, entao tem folga */
    {
      const pad = (n) => "palavra ".repeat(Math.ceil(n / 8)).slice(0, n);
      const basico = (n) => ({ kind: "basic", front: "Pergunta?", back: pad(n - 9) });
      const cloze = (n) => ({ kind: "cloze", front: "Qual? {{c1::Nao}}, " + pad(n - 19), back: "" });
      ok(api.cartaoLongo(basico(221)) === true && api.cartaoLongo(basico(220)) === false, "K1 basico: passa de 220 caracteres = longo");
      ok(api.cartaoLongo(cloze(250)) === false && api.cartaoLongo(cloze(320)) === false && api.cartaoLongo(cloze(321)) === true, "K2 lacuna: o limite sobe para 320 (a frente ja traz pergunta e resposta)");
      ok(api.limiteLongo(basico(10)) === 220 && api.limiteLongo(cloze(30)) === 320 && api.limiteLongo({ front: "O {{c2::x}} vale", back: "" }) === 320 && api.limiteLongo(null) === 220 && api.cartaoLongo(null) === false, "K3 o limite de cada tipo (e nulo nao quebra)");
      /* o caso real: cloze de ~230 caracteres de uma ideia so' */
      const real = "A entrega de declaracao fiscal obrigatoria sem o concomitante pagamento configura denuncia espontanea em Caruaru? {{c1::Nao}}, a mera apresentacao de declaracao formal sem o recolhimento nao configura denuncia espontanea. :: ctm, denuncia";
      api.$("editor").value = real;
      const rr = api.parseAtual();
      ok(rr.cards.length === 1 && (rr.cards[0].front + rr.cards[0].back).length > 220 && api.cartaoLongo(rr.cards[0]) === false, "K4 o cloze real (mais de 220, uma ideia so') nao e' mais tido como longo: " + (rr.cards[0].front + rr.cards[0].back).length);
      api.renderSugestoes(rr, real);
      const textoSug = (el) => [el.textContent || "", ...(el.children || []).map(textoSug)].join(" ");
      const painel = textoSug(api.$("sugestoes"));
      ok(!/muito longo/.test(painel), "K5 o painel de sugestoes nao pede para dividir o cloze de uma ideia so'");
      ok(depFn("Qual alternativa completamente viavel resta?") === 0, "K4c o verbo de prova precisa ser a palavra inteira ('completa' nao vale em 'completamente')");
      const pClozeCurto = api.problemasDoTexto(real, rr);
      ok(!pClozeCurto.achados.some((x) => /longo demais/.test(x.msg)), "K4d o pedido de correcao NAO manda dividir o cloze de uma ideia so'");
      const longoB = "Pergunta comprida? :: " + "palavra ".repeat(40) + ":: x";
      api.$("editor").value = longoB;
      const rb = api.parseAtual();
      api.renderSugestoes(rb, longoB);
      ok(/muito longo \(>220 caracteres\)/.test(textoSug(api.$("sugestoes"))), "K6 cartao basico longo continua avisado, dizendo o limite (220)");
      const longoC = "Qual? {{c1::Nao}}, " + "palavra ".repeat(45) + ":: x";
      api.$("editor").value = longoC;
      api.renderSugestoes(api.parseAtual(), longoC);
      ok(/muito longo \(>320 caracteres\)/.test(textoSug(api.$("sugestoes"))), "K7 lacuna acima de 320 e' avisada, dizendo o limite certo (320)");
    }

    api.renderSugestoes(rP, PRESO);
    const temJ = (el, cls) => (el.children || []).some(
      (f) => new RegExp(cls).test(f.className || "") || temJ(f, cls));
    const item = (api.$("sugestoes").children || []).find(
      (s) => temJ(s, "quem-ia") && temJ(s, "btn-cinza"));
    ok(!!item, "J3 o aviso do cartao preso ficou sem \"Ver no texto\"");

    /* a regra tem de estar em TODOS os prompts, e ANTES do material */
    ["prompt_full", "prompt_mini", "rev_prompt_full", "rev_prompt_short",
     "fix_prompt", "fix_prompt_partial"].forEach((k) => {
      const v = api.t(k) || "";
      ok(/REGRA DE OURO|GOLDEN RULE/.test(v), `J4 ${k} sem a regra de ouro`);
    });

    /* H — um clique tem de bastar. O usuario apertava "Corrigir erros"
     * quatro vezes seguidas porque a cadeia devolvia UMA correcao por vez
     * (da para ver no registro: corrigirTagsQueSaoTexto, depois
     * corrigirEspacos, depois...). */
    const SUJO = [
      "- Uma pergunta com marcador :: A resposta :: tag_a",
      "+ tem **negrito** de markdown aqui",
      "Outra  pergunta  ::  Resposta com   espaco duplo :: tag_b",
    ].join("\n");
    api.$("editor").value = SUJO;
    api.renderSugestoes(api.parseAtual(), SUJO);
    const corrige = api.correcaoPendente;
    ok(typeof corrige === "function", "H1 nao detectou correcao nenhuma");
    const limpo = corrige(SUJO);
    const LIMPEZA = ["prompt_colado", "prompt_leak", "mais_rep"];
    const sobra = api.detectoresAtivos(limpo).filter((x) => !LIMPEZA.includes(x));
    ok(sobra.length === 0, `H2 sobrou apos um clique: ${sobra.join(", ")}`);
    ok((corrige.name || "").includes("+"),
       "H3 o registro nao vai dizer QUAIS correcoes rodaram");

    /* I — o historico: a rede que faltava quando 137 cartoes viraram 1 */
    const GRANDE = ("Pergunta numero X :: Resposta X :: tag\n".repeat(80));
    api.$("editor").value = GRANDE;
    api.autoSalvar();
    const antes = api.historico.length;
    api.$("editor").value = "so isto sobrou";
    api.autoSalvar();
    ok(api.historico.length > antes,
       "I1 encolher o texto nao guardou a versao anterior");
    ok(api.historico[api.historico.length - 1].txt === GRANDE,
       "I2 a versao guardada nao e' a de antes do encolhimento");
    api.restaurarVersao(api.historico.length - 1, false);   /* sem perguntar */
    ok(api.$("editor").value === GRANDE, "I3 restaurar nao devolveu o texto");

    /* I3b — por padrao TEM de perguntar antes de substituir. O que da'
     * para verificar sem simular clique: a troca NAO pode acontecer de
     * imediato, porque o app fica esperando a resposta do usuario. */
    const INTOCADO = "algo que nao quero perder sem ser avisado";
    api.$("editor").value = INTOCADO;
    api.restaurarVersao(api.historico.length - 1);      /* sem o "false" */
    ok(api.$("editor").value === INTOCADO,
       "I3b restaurou por cima do editor sem esperar confirmacao");

    /* I4/I5 — a barra so' acusa o que o app NAO mandou fazer. Sem isso ela
     * gritava "acidente" logo depois de o usuario clicar em Corrigir, e o
     * aviso vira ruido que se aprende a ignorar. */
    api.$("editor").value = GRANDE; api.autoSalvar();
    api.$("barraRecuperar").hidden = true;
    api.$("editor").value = "colado por cima de tudo"; api.autoSalvar();
    ok(!api.$("barraRecuperar").hidden, "I4 acidente nao levantou a barra");

    api.$("editor").value = GRANDE; api.autoSalvar();
    api.$("barraRecuperar").hidden = true;
    api.guardarVersao("antes de corrigir");
    api.$("editor").value = "resultado curto"; api.autoSalvar();
    ok(api.$("barraRecuperar").hidden,
       "I5 a barra acusou acidente numa reducao que o proprio app fez");

    /* G — todo item "precisa da IA" tem de dizer ONDE, e o caminho de
     * saida tem de ficar visivel. Sem isto o usuario ve um aviso que nao
     * consegue localizar e um botao apagado, e conclui que travou. */
    const LONGO = "@ Tema\n" + ("Uma pergunta bem comprida ".repeat(6))
      + "? :: " + ("uma resposta igualmente comprida ".repeat(6)) + ":: tag_a"
      /* segunda linha: cai em "a verificar", que e' outro item de IA e o
       * que faltava para o teste cobrir os avisos AGREGADOS, sem linha
       * propria — os que ficavam sem "Ver no texto" */
      + "\n\nA capital e {{c1::Paris::uma alternativa bem comprida com mais de quarenta letras / Paris}}. :: obs :: tag_b";
    api.$("editor").value = LONGO;
    api.renderSugestoes(api.parseAtual(), LONGO);
    const sugs = Array.from(api.$("sugestoes").children || []);
    let iaSemLinha = 0, iaTotal = 0;
    const tem = (el, cls) => (el.children || []).some(
      (f) => new RegExp(cls).test(f.className || "") || tem(f, cls));
    sugs.forEach((s) => {
      if (!tem(s, "quem-ia")) return;
      iaTotal++;
      if (!tem(s, "btn-cinza")) iaSemLinha++;
    });
    ok(iaTotal > 0, "G1 o caso longo devia gerar item de IA");
    ok(iaSemLinha === 0, `G2 ${iaSemLinha} item(ns) de IA sem "Ver no texto"`);
    ok(tem(sugs[0] || { children: [] }, "sug-info") || iaTotal === 0,
       "G3 o cracha da IA esta sem o icone de ajuda");
    ok(api.$("btnPromptCorrigir").classList.contains("pulsa"),
       "G4 o botao do prompt devia pulsar quando ha trabalho para a IA");

    const LIMPO = "Qual e a pergunta? :: A resposta :: tag_a";
    api.$("editor").value = LIMPO;
    api.renderSugestoes(api.parseAtual(), LIMPO);
    ok(!api.$("btnPromptCorrigir").classList.contains("pulsa"),
       "G5 o botao continua pulsando sem nada para a IA");

    /* F — a calha. A camada colorida e o campo tem de ter a MESMA largura
     * util; quando divergem, as marcas escorregam pelo texto (foi o bug
     * das "cores em lugar errado"). O CSS nao pode voltar a cancelar a
     * reserva da barra de rolagem sem alguem perceber. */
    const CSS = require("fs").readFileSync(
      require("path").join(__dirname, "..", "docs", "index.html"), "utf8");

    /* AB — IDENTIDADE NO HTML.
     * Na 8.68 encontrei tres secoes duplicadas: secFerramentas, secEdital e
     * secResumos apareciam duas vezes cada. getElementById devolve a
     * PRIMEIRA, entao o JS escrevia numa copia enquanto o navegador
     * desenhava as duas — foi isto que apareceu como "corte no texto abaixo
     * do painel". HTML com id repetido nao acusa erro em lugar nenhum. */
    {
      const todos = (CSS.match(/\sid="([A-Za-z0-9_-]+)"/g) || [])
        .map((s) => s.replace(/[\s\S]*id="/, "").replace(/"/, ""));
      const vistos = {}, repetidos = [];
      todos.forEach((i) => {
        if (vistos[i] && repetidos.indexOf(i) < 0) repetidos.push(i);
        vistos[i] = 1;
      });
      ok(repetidos.length === 0, "AB1 id repetido no index.html: " + repetidos.join(", "));
      ok((CSS.match(/<section/g) || []).length === (CSS.match(/<\/section>/g) || []).length,
         "AB2 tem <section> sem fechar");

      const modosSrc = require("fs").readFileSync(
        require("path").join(__dirname, "..", "docs", "modos.js"), "utf8");
      const decl = (modosSrc.match(/secao:\s*"(\w+)"/g) || [])
        .map((s) => s.replace(/[\s\S]*"(\w+)"/, "$1"));
      const erradas = decl.filter((s) =>
        (CSS.match(new RegExp('id="' + s + '"', "g")) || []).length !== 1);
      ok(decl.length > 0 && erradas.length === 0,
         "AB3 modo sem secao unica no HTML: " + erradas.join(", "));
    }

    /* AC — HUB E BANCADA: um de cada vez, e a agenda sempre.
     * O modo edital passou a ter duas telas. O erro que isso permite é
     * mostrar as duas juntas (ou nenhuma), e foi exatamente o que aconteceu
     * com os botões de exportar, que sobreviveram a duas correções. */
    {
      api.hubIniciar();
      /* bloco independente: um teste anterior pode ter deixado um edital
       * aberto, e a lista do hub só é pintada quando NÃO há nenhum. Foi
       * assim que o AA1b passou a falhar por estado de outro bloco. */
      api.edAbrir(null);
      (api.editaisLista() || []).slice().forEach((x) => api.edApagar(x.id));
      api.hubRender();
      /* conta quantos blocos se chamam "agenda da semana" na tela inteira do
       * modo edital — topo + painel + lista */
      /* O DOM de mentira nao monta arvore a partir do id, entao a contagem
       * percorre os DOIS lugares onde uma agenda pode nascer: o bloco do
       * topo e o painel do edital. Se as duas pintarem, o usuario ve duas
       * "Agenda da semana" com numeros diferentes — foi o defeito da 8.68. */
      const t0Agenda = () => {
        const nomes = [api.t("hub_agenda_tit").toLowerCase().trim(),
                       api.t("ed_esta_semana").toLowerCase().trim()];
        let n = 0;
        const anda = (el) => {
          if (!el) return;
          /* (19.305.0) a agenda do topo não tem mais o título escrito (a aba já diz): conta-se a caixa dela */
          if (/(^| )ed-agenda-cx( |$)/.test(el.className || "") || nomes.includes((el._texto || "").toLowerCase().trim())) n++;
          Array.from(el.children || []).forEach(anda);
        };
        [api.$("edAgendaTopo"), api.$("edPainel")].forEach(anda);
        return n;
      };
      const hub = () => !api.$("edHub").hidden;
      const banc = () => !api.$("edBancada").hidden;
      ok(hub() && !banc(), "AC1 sem edital aberto devia aparecer o hub, nao a bancada");

      const e1 = api.edCriar("Prova A",
        "# Prova A | prova: " + emDias(20) + " | horas: 12\n@ Financeiro :: 5\n+ Receita AC :: 5 :: cai sempre");
      const e2 = api.edCriar("Prova B",
        "# Prova B | prova: " + emDias(60) + " | horas: 8\n@ Auditoria :: 4\n+ NBASP AC :: 5 :: cai sempre");
      api.hubRender();
      ok(api.$("hubLista").children.length > 0, "AC2 a lista de editais veio vazia com dois cadastrados");

      api.hubAbrirEdital(e1.id);
      ok(!hub() && banc(), "AC3 abrir um edital devia trocar o hub pela bancada");
      /* (19.94.0) quem diz qual edital está aberto é o seletor do topo da aba (o nome na bancada saiu) */
      const selAC = api.$("edSel");
      const optAC = selAC && Array.from(selAC.children || []).find((o) => o.value === selAC.value);
      ok(selAC && selAC.value === e1.id && optAC && optAC.textContent === "Prova A" && api.$("edTopoFerr").hidden === false,
         "AC4 o seletor do topo nao diz qual edital esta aberto (ou as ferramentas dele nao apareceram)");
      ok(/Prova A/.test(api.$("editalTexto").value),
         "AC5 o texto do edital aberto nao chegou na bancada");

      /* editar na bancada e trocar de edital NAO pode vazar de um para o
       * outro — foi a troca de contexto sem salvar que custou 137 cartoes */
      api.$("editalTexto").value += "\n+ Extra AC :: 4 :: teste";
      api.edRender();
      api.hubAbrirEdital(e2.id);
      ok(!/Extra AC/.test(api.$("editalTexto").value),
         "AC6 o texto do edital A vazou para o edital B");
      api.hubAbrirEdital(e1.id);
      ok(/Extra AC/.test(api.$("editalTexto").value),
         "AC7 a edicao feita no edital A se perdeu ao ir e voltar");

      /* AC7b — o progresso e POR EDITAL. Marcar um topico no A nao pode
       * aparecer marcado no B: as estatisticas de peso cumprido passariam a
       * mentir nos dois, e a pessoa so descobre na prova. */
      api.hubAbrirEdital(e1.id);
      api.edMarcar(0, "feito");
      const marcadosA = Object.keys(api.edProgressoAtual()).length;
      api.hubAbrirEdital(e2.id);
      const marcadosB = Object.keys(api.edProgressoAtual()).length;
      ok(marcadosA > 0, "AC7b marcar um topico nao registrou nada");
      ok(marcadosB === 0,
         `AC7b2 o progresso do edital A vazou para o B (B tem ${marcadosB} marcados)`);
      api.hubAbrirEdital(e1.id);
      ok(Object.keys(api.edProgressoAtual()).length === marcadosA,
         "AC7b3 o progresso do edital A se perdeu ao ir e voltar");

      /* AC8b — a bancada recolhe. Depois de colado, o edital é uma caixa de
       * texto que não muda mais e empurra para baixo o painel que se usa
       * todo dia. Recolher não pode esconder o essencial: o resumo fica. */
      api.hubAbrirEdital(e1.id);
      ok(api.$("edBancCorpo").hidden,
         "AC8b edital que já tem conteúdo devia abrir com a bancada recolhida");
      ok(!api.$("edBancResumo").hidden && (api.$("edBancResumo").textContent || "").length > 0,
         "AC8c recolhida e sem resumo: a informação sumiu de vez");
      api.bancAlternar();
      /* (19.94.0) o resumo fica à vista nos dois estados (junto da fileira de ações) */
      ok(!api.$("edBancCorpo").hidden && !api.$("edBancResumo").hidden,
         "AC8d expandir não trouxe o corpo da bancada de volta");
      api.bancAlternar();

      /* (19.94.0) "← todos os editais" virou a opção "Todos os editais" do seletor do topo */
      api.$("edSel").value = "";
      api.$("edSel").onchange();
      ok(hub() && !banc() && api.$("edTopoFerr").hidden === true, "AC8 'Todos os editais' no seletor devia mostrar o hub de novo (e esconder as ferramentas do edital)");
      api.$("edSel").value = e2.id;
      api.$("edSel").onchange();
      ok(!hub() && banc() && /Prova B/.test(api.$("editalTexto").value), "AC8a escolher um edital no seletor abre o plano dele");
      api.hubVoltar();

      /* a agenda vive fora das duas telas: e a pergunta das 7h da manha, e
       * some justamente na hora errada se depender da bancada estar aberta */
      ok(api.$("edAgendaTopo").children.length > 0,
         "AC9 a agenda de topo sumiu com editais ativos cadastrados");
      /* esvazia ANTES de abrir: sem isto o teste passa lendo o desenho
       * antigo que ficou na tela, e nao verifica repintura nenhuma */
      api.$("edAgendaTopo").innerHTML = "";
      api.hubAbrirEdital(e1.id);
      ok(api.$("edAgendaTopo").children.length > 0,
         "AC10 a agenda nao foi repintada ao abrir um edital");
      api.hubVoltar();

      /* AC10b — UMA agenda, nao duas.
       * Na 8.68 eu criei a agenda do topo e esqueci de remover a que ficava
       * dentro do painel do edital. O resultado eram duas listas com o
       * mesmo titulo e numeros diferentes — a de cima somava os topicos de
       * todos os concursos, a de baixo so os do edital aberto. Quem olha
       * nao tem como saber qual esta certa, e passa a nao confiar em
       * nenhuma. Nenhum teste pegou: os dois blocos eram validos sozinhos. */
      api.hubAbrirEdital(e1.id);
      const tituloAgenda = t0Agenda();
      ok(tituloAgenda === 1,
         `AC10b a "agenda da semana" aparece ${tituloAgenda} vezes na tela do edital`);

      /* AC11 — a agenda do topo tem de sair AGENDADA. Ao subir de dentro do
       * painel para o topo, a chamada de agendar() ficou para tras e cada
       * linha vinha sem dia nem hora — uma agenda sem horario e uma lista. */
      api.hubRender();
      const cxAg = api.$("edAgendaTopo");
      const txtAg = (cxAg.textContent || "");
      /* AC11 — NENHUM HORARIO NA AGENDA.
       * O app sugeria "seg 05:40" porque uma divisao deu nisso. Ninguem
       * estuda naquele horario por causa da conta, e o numero dava ao plano
       * uma precisao que ele nao tem. Fica o dia e o quanto. */
      ok(!/\d\d:\d\d/.test(txtAg),
         "AC11 a agenda ainda mostra horario de inicio, que foi removido");
      ok(/seg|ter|qua|qui|sex|s[áa]b|dom/i.test(txtAg),
         "AC11b a agenda deixou de mostrar o dia da semana");

      /* AC12 — HORAS POR SEMANA, SO PARA VER.
       * Quem manda nas horas e o planejamento de cada edital. A agenda
       * mostra o total para dar contexto, mas nao edita: dois lugares
       * editando o mesmo numero e como nascem os numeros que discordam. */
      api.hubPintarAgenda();
      const cfgAg = api.$("edAgendaTopo").querySelector(".ed-agenda-horas");
      ok(!!cfgAg, "AC12 a agenda nao mostra as horas por semana");
      ok(/h\/semana/.test(cfgAg.textContent || ""),
         "AC12b o rotulo das horas por semana esta errado: " + cfgAg.textContent);
      ok(cfgAg.querySelectorAll("input").length === 0,
         "AC13 as horas por semana viraram campo editavel na agenda");
      ok(/\d/.test(cfgAg.textContent || ""),
         "AC14 as horas por semana aparecem sem numero");

      /* AC15 — H-A: NENHUM NÚMERO APARECE EM DOIS BLOCOS.
       * Este é o teste que faltava. Duas "Agenda da semana" conviveram por
       * duas versões sem ninguém notar, e o painel repetia "cobrir tudo"
       * três vezes. Cada bloco válido sozinho; o defeito só existe na soma.
       * Aqui a checagem é sobre percentuais e contagens visíveis: se o
       * mesmo par (rótulo, número) nasce em dois blocos, alguém vai ver os
       * dois divergirem um dia. */
      api.hubAbrirEdital(e1.id);
      api.edRender(); api.hubRender();
      const textoDe = (el) => {
        let s = "";
        const anda = (e) => Array.from(e.children || []).forEach((f) => {
          s += " " + (f._texto || ""); anda(f);
        });
        anda(el); return s;
      };
      const blocos = {
        acompanhamento: textoDe(api.$("edRitmo")),
        painel: textoDe(api.$("edPainel")),
        agenda: textoDe(api.$("edAgendaTopo")),
      };
      /* "esta semana: N tópicos" nascia no topo do painel E no cabeçalho da
       * agenda, com escopos diferentes (um edital contra todos) */
      const semanaEm = Object.keys(blocos)
        .filter((k) => /esta semana|this week/i.test(blocos[k]));
      ok(semanaEm.length <= 1,
         "AC15 \"esta semana\" aparece em mais de um bloco: " + semanaEm.join(", "));
      /* AC15b — a cobertura DA PROVA nasce uma vez só.
       * Por texto isto dava falso positivo: cada cartão de disciplina também
       * diz "% do peso", e isso é outro dado (a fatia daquela matéria), não
       * repetição. A contagem por classe distingue os dois: ".ed-medidas" é
       * o par de medidores de nível-prova, que existia no topo do painel E
       * no bloco de acompanhamento. */
      const contaCls = (el, cls) => {
        let n = 0;
        const anda = (e) => Array.from(e.children || []).forEach((f) => {
          if ((f.className || "").split(/\s+/).includes(cls)) n++;
          anda(f);
        });
        anda(el); return n;
      };
      const medidores = contaCls(api.$("edRitmo"), "ed-medidas")
        + contaCls(api.$("edPainel"), "ed-medidas")
        + contaCls(api.$("edRitmo"), "ac-barra") + contaCls(api.$("edPainel"), "ac-barra");
      ok(medidores <= 1,
         `AC15b a cobertura da prova aparece ${medidores} vezes na tela do edital`);

      /* AC16 — Assuntos: busca, filtro e marcação em lote fundidos na
       * sanfona de "Horas por assunto" (era a tabela de "Buscar tópico").
       * Só o tópico da disciplina ABERTA aparece; busca/filtro decidem
       * também se a própria disciplina aparece na lista. */
      api.hubAbrirEdital(e1.id);
      api.horAbrir();
      api.horAbrirDisc("Financeiro");
      const achar2 = (el, cls) => {
        const out = [];
        const anda = (e) => Array.from(e.children || []).forEach((f) => {
          if ((f.className || "").split(/\s+/).includes(cls)) out.push(f);
          anda(f);
        });
        if (el) anda(el);
        return out;
      };
      const topicos = () => achar2(api.$("horLista"), "hor-top").length;
      const discs = () => achar2(api.$("horLista"), "hor-drow").length;
      const avisoVazio = () => achar2(api.$("horLista"), "nota").length;
      api.horBuscaTeste("");
      const todas = topicos();
      ok(todas >= 1, "AC16 a sanfona veio vazia com edital carregado");

      api.horBuscaTeste("Receita");
      ok(topicos() < todas && topicos() >= 1,
         `AC16b a busca não filtrou (${topicos()} de ${todas})`);
      api.horBuscaTeste("zzzznaoexiste");
      ok(topicos() === 0 && discs() === 0 && avisoVazio() === 1,
         "AC16c busca sem resultado devia esconder a disciplina e mostrar um aviso");
      api.horBuscaTeste("");

      /* AC16d — a invariante real: estudados + pendentes = tudo.
       * Duas armadilhas que este teste me pregou antes de morder:
       *  1. comparar só "um é diferente do outro" passa com o filtro
       *     desligado, porque basta as contagens diferirem por acaso;
       *  2. com NADA marcado, "só estudados" e "só pendentes" dão 0 e N
       *     tanto com o filtro ligado quanto desligado. Precisa haver ao
       *     menos um tópico de cada lado. */
      api.selecionarTeste(1);
      const marcando = api.edLoteAplicar(true);
      api.uiModalResponder(true);
      await marcando;
      const nomesTop = () => achar2(api.$("horLista"), "hor-top-nome").map((e) => e.textContent || "");
      api.horFiltroTeste("estudados");
      const soFeitos = topicos();
      const nomesFeitos = nomesTop();
      api.horFiltroTeste("pendentes");
      const soPend = topicos();
      const nomesPend = nomesTop();
      api.horFiltroTeste("tudo");
      const tudo = topicos();
      ok(soFeitos > 0 && soPend > 0,
         `AC16d-pre o cenário precisa de tópicos dos dois lados (${soFeitos}/${soPend})`);
      ok(soFeitos + soPend === tudo,
         `AC16d os filtros não particionam a lista: ${soFeitos} + ${soPend} ≠ ${tudo}`);
      /* AC16d2 — a partição sozinha não pega os filtros trocados entre si
       * (a soma continua batendo mesmo com "estudados" e "pendentes"
       * invertidos). Aqui confere o NOME: "Receita AC" é o único marcado
       * como feito neste ponto (AC7b + este bloco marcaram o mesmo). */
      ok(nomesFeitos.every((n) => /Receita AC/.test(n)) && !nomesPend.some((n) => /Receita AC/.test(n)),
         `AC16d2 "estudados"/"pendentes" vieram trocados: feitos=${nomesFeitos.join("|")} pendentes=${nomesPend.join("|")}`);

      /* marcação em lote: muda progresso, então pergunta antes */
      api.limparProgressoTeste();
      const antesFeitos = Object.keys(api.edProgressoAtual()).length;
      api.selecionarTeste(2);
      const aplicando = api.edLoteAplicar(true);
      api.uiModalResponder(true);
      await aplicando;
      const depois = Object.keys(api.edProgressoAtual()).length;
      ok(depois > antesFeitos,
         `AC16e a marcação em lote não marcou nada (${antesFeitos} → ${depois})`);

      /* AC16f — o "não" tem de não marcar, senão a pergunta é decorativa.
       * Zera o progresso antes: selecionar os mesmos tópicos já marcados
       * fazia a contagem não mudar de qualquer jeito, e o teste passava
       * mesmo com a confirmação removida. */
      api.limparProgressoTeste();
      api.selecionarTeste(2);
      const negando = api.edLoteAplicar(true);
      api.uiModalResponder(false);
      await negando;
      ok(Object.keys(api.edProgressoAtual()).length === 0,
         `AC16f responder 'não' marcou assim mesmo `
         + `(${Object.keys(api.edProgressoAtual()).length} marcados)`);

      /* AD — "O que eu já estudei disto?"
       * O erro que este recurso pode causar é o pior do app: dizer que você
       * já estudou algo que não estudou faz PULAR um assunto, e o erro só
       * aparece na prova. Por isso NADA é aplicado sozinho — nem nome
       * idêntico, que engana quando muda a disciplina ou o ente. */
      {
        (api.editaisLista() || []).slice().forEach((x) => api.edApagar(x.id));
        const L = ["# ISS | prova: " + emDias(131) + " | horas: 20", "@ Financas Publicas :: 5",
          "+ Restos a pagar :: 5 :: pq", "+ Crase :: 2 :: pq",
          "@ Direito Administrativo :: 4", "+ Responsabilidade Civil :: 4 :: pq"].join("\n");
        /* DOIS EDITAIS: a comparação é entre concursos, e um edital
         * contra ele mesmo não produz nada — o app recusa e diz isso. */
        const LTCE = ["# TCE-PE | prova: " + emDias(400) + " | horas: 20",
          "@ Direito Financeiro :: 5", "+ Restos a pagar :: 5 :: pq",
          "@ Direito Civil :: 3", "+ Responsabilidade Civil :: 4 :: pq"].join("\n");
        api.edCriar("TCE-PE", LTCE);
        const eISS = api.edCriar("ISS", L);
        api.hubAbrirEdital(eISS.id);
        api.edRender();

        /* A TRIAGEM POR NOME SAIU DO CAMINHO.
         *
         * Ela achava um par em sete assuntos contra quinhentos tópicos,
         * e o par que achava era o mais enganoso possível: nome igual em
         * disciplina diferente. Três telas de decisão para produzir uma
         * dúvida. Agora é um atalho opcional, e o caminho principal é a
         * comparação entre dois editais escolhidos.
         *
         * O que continua valendo, e é o que estas asserções guardam:
         * VINCULAR NÃO É MARCAR COMO ESTUDADO. */
        api.diarioPor([
          { d: diasAtras(11), disc: "Direito Financeiro", n: "Restos a pagar",
            a: "feito", cc: "TCE-PE" },
          { d: diasAtras(9), disc: "Direito Civil", n: "Responsabilidade Civil",
            a: "revisado", cc: "TCE-PE" },
        ]);
        api.vkAbrir();
        ok(api.$("dlgJaEstudei").open !== false, "AD1 a ferramenta nao abriu");

        const marca = (d, n) => api.vkHistorico(
          d, n, null, api.diarioAtual(), diasAtras(5)).marca;
        ok(marca("Financas Publicas", "Restos a pagar") === "sem_historico",
           "AD2 abrir a ferramenta ja criou vinculo");

        /* o atalho existe e diz quantos são */
        const at = api.$("vkAtalho");
        ok(at && at.hidden === false,
           "AD3 o atalho dos nomes identicos nao apareceu");
        ok(/2/.test((api.$("vkAtalhoTxt") || {}).textContent || ""),
           "AD4 o atalho nao diz quantos pares achou: "
           + ((api.$("vkAtalhoTxt") || {}).textContent || ""));

        /* e o RESUMO acompanha a escolha dos editais — antes era escrito
         * uma vez e contradizia a lista logo abaixo */
        const res1 = (api.$("vkResumo").textContent || "");
        ok(/2 assunto|2 assuntos/.test(res1) || /assunto/.test(res1),
           "AD5 o resumo nao descreve a comparacao: " + res1.slice(0, 70));

        /* ACEITAR O ATALHO cria vínculo — e só vínculo. */
        /* DOIS MODAIS: a confirmação e o aviso do resultado. Responder
         * só o primeiro deixa a promessa pendurada e o teste morre em
         * silêncio — sem falha, sem saída, sem pista. */
        const ap = api.vkAceitarIdenticos();
        let feito = false;
        ap.then(() => { feito = true; }, () => { feito = true; });
        for (let z = 0; z < 12 && !feito; z++) {
          await Promise.resolve();
          try { api._uiFechar(true); } catch (e) {}
        }
        await ap;
        ok(marca("Financas Publicas", "Restos a pagar") === "ja_visto",
           "AD6 aceitar os identicos nao gerou a marca de historico");
        /* O TESTE QUE DÁ NOME AO RECURSO: o tópico continua PENDENTE. */
        const prog = api.edProgresso || {};
        ok(!prog[api.matChave("Financas Publicas", "Restos a pagar")],
           "AD7 vincular marcou o topico como estudado — a decisao de "
           + "pular ou revisar e' de quem estudou, nao do app");

        /* e a marca aparece na linha da agenda */
        api.edRender(); api.hubRender();
        const txtAg = api.$("edAgendaTopo").textContent || "";
        ok(/já visto|seen in|já estudei/.test(txtAg),
           "AD8 a marca de histórico não chegou na linha da agenda");

        (api.editaisLista() || []).slice().forEach((x) => api.edApagar(x.id));
        api.diarioPor([]);
      }

      /* AE — "Salvar no material de estudo".
       * O botão precisa estar LIGADO: já embarquei um botão morto (o de
       * incluir disciplina, na v8.70), e a tela não denuncia isso. */
      {
        (api.editaisLista() || []).slice().forEach((x) => api.edApagar(x.id));
        api.limparMaterialTeste();
        const eC = api.edCriar("TCE-PE", ["# TCE-PE | prova: " + emDias(131) + " | horas: 40",
          "@ Direito Financeiro :: 5", "+ Restos a pagar :: 5 :: pq",
          "@ Controle Externo :: 5", "+ Lei Organica :: 5 :: pq"].join("\n"));
        /* o edital NÃO é aberto de propósito: quem exporta cartões costuma
         * estar no modo cartões, com o edital fechado — e era exatamente
         * aí que o select ficava vazio e tudo vinha "sem pista" */
        api.cmIniciarTela();
        ok(typeof api.$("btnSalvarMaterial").onclick === "function",
           "AE1 cmIniciarTela não ligou o botão de salvar no material");
        ok(/cmIniciarTela\s*\(/.test(
             require("fs").readFileSync(require("path").join(__dirname, "..", "docs", "index.html"), "utf8")),
           "AE1b o index.html não chama cmIniciarTela: o botão nasce morto no app real");

        api.$("editor").value = [
          "O que sao restos a pagar? :: Despesas empenhadas :: Direito_Financeiro Restos_a_pagar",
          "Quantos conselheiros? :: Sete",
        ].join("\n");
        const abrindo = api.cmAbrir();
        api.uiModalResponder(true);
        await abrindo;
        ok(api.$("dlgCartaoMat").open, "AE2 a conferência não abriu");

        const itens = api.cmItensAtuais();
        ok(itens.length === 2, `AE3 esperava 2 cartões, veio ${itens.length}`);
        /* AE4 mudou de sinal na v8.78. Antes cobrava que a etiqueta
         * PREENCHESSE o destino. Com 843 cartões reais isso pôs perguntas
         * de Orçamento Base Zero em Língua Portuguesa: a etiqueta acerta
         * quando o tópico tem nome longo e erra em silêncio quando é curto.
         * Agora ela sugere, e o teste cobra que NÃO aplique. */
        ok(itens.every((x) => !x.destino),
           "AE4 a classificação por etiqueta voltou a aplicar destino sozinha");
        ok(itens[0].sugestao && itens[0].sugestao.topico === "Restos a pagar",
           `AE4b a etiqueta não virou sugestão: ${JSON.stringify(itens[0].sugestao)}`);
        ok(!itens[1].sugestao, "AE5 cartão sem pista ganhou sugestão do nada");

        /* aceitar a sugestão é um gesto seu, e ele pergunta antes — o "não"
         * tem de não aplicar, senão a pergunta é decorativa */
        const recusando = api.cmUsarSugestoes();
        api.uiModalResponder(false);
        await recusando;
        ok(!itens[0].destino,
           "AE5b responder 'não' às sugestões aplicou-as assim mesmo");

        const aceitando = api.cmUsarSugestoes();
        api.uiModalResponder(true);
        await aceitando;
        ok(itens[0].destino && itens[0].destino.topico === "Restos a pagar",
           "AE5c aceitar as sugestões não preencheu o destino");

        /* AE5d — "jogar nos gerais" precisa da disciplina ESCOLHIDA.
         * Sem seleção, não pode mover nada: era daqui que saíam as
         * perguntas de Orçamento Base Zero em Língua Portuguesa. */
        api.cmLimpar();
        api.$("cmDiscGeral").value = "";
        api.cmTudoGeral();
        ok(api.cmItensAtuais().every((x) => !x.destino),
           "AE5d mandou cartões para os gerais sem disciplina escolhida");
        api.$("cmDiscGeral").value = "Controle Externo";
        api.cmTudoGeral();
        ok(api.cmItensAtuais().every((x) => x.destino
             && x.destino.disciplina === "Controle Externo"),
           "AE5e escolhi a disciplina e os cartões não foram para ela");
        api.cmLimpar();
        const aceitando2 = api.cmUsarSugestoes();
        api.uiModalResponder(true);
        await aceitando2;

        /* gravar pergunta antes, e o "não" não pode gravar */
        const negando = api.cmGravarTudo();
        api.uiModalResponder(false);
        await negando;
        const mat = api.matResumosAtual();
        ok(!Object.keys(mat).some((k) => mat[k] && mat[k].cartoes),
           "AE6 responder 'não' gravou os cartões assim mesmo");

        /* gravar pergunta E DEPOIS avisa. Responder os dois no mesmo
         * instante não funciona: o aviso só nasce depois que a pergunta
         * resolve, e o segundo "sim" caía no vazio — a promessa ficava
         * pendurada e o arquivo de teste terminava sem imprimir nada. */
        const gravando = api.cmGravarTudo();
        api.uiModalResponder(true);
        await new Promise((r) => setImmediate(r));
        api.uiModalResponder(true);
        await gravando;
        const mat2 = api.matResumosAtual();
        const comCartoes = Object.keys(mat2).filter((k) => mat2[k] && mat2[k].cartoes);
        ok(comCartoes.length === 1,
           `AE7 esperava 1 tópico com cartões, veio ${comCartoes.length}`);
        ok(/concurso_TCE-PE/.test(mat2[comCartoes[0]].cartoes),
           "AE8 o cartão salvo não ficou marcado com o concurso");

        /* AE9 — DESFAZER. Sem isto o primeiro erro é permanente, e foi
         * exatamente o que aconteceu com 843 cartões no uso real. */
        ok(api.$("btnCmDesfazer").hidden === false,
           "AE9 o botão de desfazer não apareceu depois de gravar");
        ok(typeof api.$("btnCmDesfazer").onclick === "function",
           "AE9a o botão de desfazer não está ligado a nada");
        const desfazendo = api.cmDesfazerUltimo();
        api.uiModalResponder(true);
        await new Promise((r) => setImmediate(r));
        api.uiModalResponder(true);
        await desfazendo;
        const mat3 = api.matResumosAtual();
        ok(!Object.keys(mat3).some((k) => mat3[k] && (mat3[k].cartoes || "").trim()),
           "AE9b desfazer não retirou os cartões do material");

        api.edApagar(eC.id);
      }

      /* AF — O DIÁRIO PRECISA TER PORTA, E A PORTA PRECISA LEVAR DE VOLTA.
       * Ele tinha duas entradas e as duas eram condicionais: a linha
       * "últimos 7 dias" (só aparece se houve estudo no período) e os
       * medidores ESTUDADO/REVISADO — que eu mesmo removi do painel na
       * v8.71. Quem passou uma semana sem registrar não tinha COMO abrir o
       * próprio diário. */
      {
        (api.editaisLista() || []).slice().forEach((x) => api.edApagar(x.id));
        const eD = api.edCriar("TCE-PE", ["# TCE-PE | prova: " + emDias(131) + " | horas: 40",
          "@ Direito Financeiro :: 5", "+ Restos a pagar :: 5 :: pq"].join("\n"));
        api.hubAbrirEdital(eD.id);
        api.diarioPor([]);
        api.edRender();

        api.edIniciar();
        ok(typeof api.$("btnDiarioTopo").onclick === "function",
           "AF1 edIniciar não ligou o botão fixo do diário");
        ok(/edIniciar\s*\(/.test(require("fs").readFileSync(
             require("path").join(__dirname, "..", "docs", "index.html"), "utf8")),
           "AF1b o index.html não chama edIniciar: o botão nasce morto no app real");
        /* e ele nao pode depender de ter havido estudo recente */
        api.abrirDiario();
        ok(api.$("dlgDiario").open,
           "AF2 o diário não abre quando não há estudo registrado");
        api.$("dlgDiario").close();

        /* "faz pouco tempo", não uma data fixa: com diasAtras(7) este teste
         * caiu fora da janela de 7 dias assim que o calendário virou. */
        api.diarioPor([{ d: diasAtras(2), c: "direito financeiro›restos a pagar",
          disc: "Direito Financeiro", n: "Restos a pagar", a: "feito",
          cc: "TCE-PE", m: 60, p: 25 }]);
        api.abrirDiario();
        const txtD = (el) => {
          let s = "";
          const anda = (x) => Array.from(x.children || []).forEach((f) => { s += " " + (f._texto || ""); anda(f); });
          anda(el); return s;
        };
        const linha = txtD(api.$("diarioLista"));
        /* a linha registrava o que voce fez e so oferecia APAGAR: quem marca
         * "estudei Restos a pagar" e tres dias depois quer reler o resumo
         * tinha de sair do diario e cacar o topico na mao */
        ok(/material|escrever/i.test(linha),
           "AF3 a linha do diário não leva de volta ao material: " + linha.slice(0, 90));
        ok(/disciplina|subject/i.test(linha),
           "AF4 a linha do diário não leva ao panorama da disciplina");
        /* V6: o peso era o numero cru (2.027027027027027) */
        api.diarioPor([{ d: diasAtras(2), c: "direito financeiro›restos a pagar", disc: "Direito Financeiro", n: "Restos a pagar", a: "feito", cc: "TCE-PE", m: 60, p: 2.027027027027027 }]);
        api.abrirDiario();
        const linhaP = txtD(api.$("diarioLista"));
        ok(/peso 2\b/.test(linhaP) && !/2[.,]0\d/.test(linhaP), "AF4b o peso aparece com uma casa no maximo: " + linhaP.slice(0, 160));

        /* AF5 — o registro é EMPILHADO e os botões ficam numa faixa
         * horizontal ABAIXO dele. Com tudo numa linha só (display:flex), os
         * três botões dividiam a largura com o texto e viravam uma letra
         * por linha, com o resto atrás de uma barra de rolagem lateral.
         * A v8.79 tentou consertar isto na classe errada (.di-item, que não
         * existe): quem manda é .diario-item. */
        const li0 = (api.$("diarioLista").children || []).find((c) => /diario-item/.test(c.className || ""));
        const faixas = (li0.children || []).map((c) => c.className);
        ok(faixas.join(",") === "di-cima,di-meio,di-acoes",
           "AF5 o registro do diário não está em três faixas: " + faixas.join(","));
        const acoes = (li0.children || []).find((c) => c.className === "di-acoes");
        /* "Restos a pagar" não tem material: entre 'escrever material' e a disciplina entra 'resumo pela IA' (4 botões) */
        ok(acoes && (acoes.children || []).length === 5 && acoes.children[0].textContent === api.t("ed_diario_escrever") && acoes.children[1].textContent === api.t("ed_diario_ia") && acoes.children[3].textContent === api.t("ed_diario_corrigir_tempo"),
           `AF5b a faixa de botões devia ter 5 botões (escrever, resumo pela IA, disciplina, ✎ tempo — v18.59.0 —, apagar), tem ${acoes && (acoes.children || []).length}`);
        /* com material, a IA não é oferecida: 3 botões */
        api.matResumosAtual()["direito financeiro›restos a pagar"] = { disciplina: "Direito Financeiro", topico: "Restos a pagar", texto: "Resumo." };
        api.abrirDiario();
        const li1 = (api.$("diarioLista").children || []).find((c) => /diario-item/.test(c.className || ""));
        const acoes1 = (li1.children || []).find((c) => c.className === "di-acoes");
        ok(acoes1 && (acoes1.children || []).length === 4 && acoes1.children[0].textContent === api.t("ed_diario_rever"), `AF5b2 com material, 4 botões (rever, disciplina, ✎ tempo, apagar): ${acoes1 && (acoes1.children || []).map((x) => x.textContent)}`);
        delete api.matResumosAtual()["direito financeiro›restos a pagar"]; api.abrirDiario();
        /* e a regra de estilo tem de existir para a classe CERTA */
        const css = require("fs").readFileSync(
          require("path").join(__dirname, "..", "docs", "index.html"), "utf8");
        ok(/\.diario-item\{[^}]*display:block/.test(css),
           "AF5c .diario-item continua em display:flex — os botões voltam a espremer");
        ok(/\.di-acoes\{[^}]*flex-direction:row/.test(css),
           "AF5d os botões do diário não estão dispostos na horizontal");

        api.edApagar(eD.id);
        api.diarioPor([]);
      }

      /* AF6 — O BOTÃO "HOJE" NO DIÁRIO.
       * Os períodos existentes eram 7/30/90 dias e "tudo" — nenhum deles
       * responde "o que estudei HOJE", que é a pergunta de quem quer
       * avaliar a sessão que acabou de fazer sem misturá-la com a semana
       * inteira. */
      {
        (api.editaisLista() || []).slice().forEach((x) => api.edApagar(x.id));
        const eF = api.edCriar("TCE-PE", ["# TCE-PE | prova: " + emDias(131) + " | horas: 40",
          "@ Direito Financeiro :: 5", "+ Restos a pagar :: 5 :: pq"].join("\n"));
        api.hubAbrirEdital(eF.id);
        api.diarioPor([
          { d: diasAtras(0), c: "direito financeiro›restos a pagar",
            disc: "Direito Financeiro", n: "Restos a pagar", a: "feito",
            cc: "TCE-PE", m: 30, p: 25 },
          { d: diasAtras(2), c: "direito financeiro›restos a pagar",
            disc: "Direito Financeiro", n: "Restos a pagar", a: "feito",
            cc: "TCE-PE", m: 60, p: 25 },
        ]);
        api.abrirDiario();
        const btns = Array.from((api.$("diarioPeriodos") || {}).children || []);
        const btnHoje = btns.find((b) => b.textContent === api.t("ed_diario_per_1"));
        ok(!!btnHoje, "AF6 falta o botão \"hoje\" no diário");
        if (btnHoje) btnHoje.onclick();
        const itensHoje = (api.$("diarioLista").children || []).filter((c) => /diario-item/.test(c.className || ""));
        ok(itensHoje.length === 1,
           `AF6b o filtro "hoje" não isolou só o registro de hoje `
           + `(${itensHoje.length} registro(s))`);
        /* a função de estatísticas usada no resumo do topo tem de bater
         * com o que a lista mostra, não só o desenho da tela */
        const stHoje = api.estatisticasDiario(1);
        ok(stHoje.eventos === 1,
           `AF6c estatisticasDiario(1) não isolou só hoje (${stHoje.eventos})`);

        api.edApagar(eF.id);
        api.diarioPor([]);
      }

      /* AG — o item sai da agenda MOSTRANDO para onde foi.
       * Ele sumia no mesmo instante em que o diálogo fechava, e sumia
       * calado: parecia que tinha se perdido, não que tinha sido guardado. */
      {
        (api.editaisLista() || []).slice().forEach((x) => api.edApagar(x.id));
        api.diarioPor([]);
        const eG = api.edCriar("TCE-PE", ["# TCE-PE | prova: " + emDias(131) + " | horas: 40",
          "@ Direito Financeiro :: 5", "+ Restos a pagar :: 5 :: pq",
          "+ Receita Publica :: 4 :: pq"].join("\n"));
        api.hubAbrirEdital(eG.id);
        api.edRender(); api.hubRender();

        const item = api.semanaAtualTeste()[0];
        ok(!!item, "AG1-pre a agenda precisa ter ao menos um item");
        api.abrirRegistro(item);
        api.confirmarRegistroTeste("feito");

        /* o registro tem de chegar ao diário — a animação é enfeite, o dado
         * é o que importa e não pode depender dela */
        ok(api.diarioAtual().length === 1,
           `AG1 o registro não chegou ao diário (${api.diarioAtual().length})`);
        ok(api.diarioAtual()[0].n === item.nome,
           "AG2 o registro que chegou ao diário é de outro tópico");

        /* e a tela precisa ter dito para onde foi */
        const reg = api.registroTexto();
        ok(/saiu da agenda para o diário/.test(reg),
           "AG3 a saída do item não deixou rastro no registro");

        /* AG4 — quando NÃO há linha para animar (painel fechado, item fora
         * da tela), o redesenho tem de acontecer na hora. Deixar tudo por
         * conta do temporizador da animação faz a agenda ficar mostrando um
         * item já registrado até alguém mexer na tela. */
        const txtAg = (el) => {
          let s = "";
          const anda = (x) => Array.from(x.children || []).forEach((f) => { s += " " + (f._texto || ""); anda(f); });
          anda(el); return s;
        };
        ok(txtAg(api.$("edAgendaTopo")).indexOf(item.nome) < 0,
           "AG4 o item registrado continua desenhado na agenda");

        /* AG5 — a animação PRECISA ter acontecido.
         * Contar elementos com a classe depois do fato não serve: a agenda
         * é redesenhada e os elementos animados deixam de existir. Por isso
         * a despedida registra quantas linhas marcou — instrumentação de
         * verdade, em vez de supor pelo efeito colateral. */
        const item2 = api.semanaAtualTeste()[0];
        api.abrirRegistro(item2);
        api.confirmarRegistroTeste("feito");
        ok(api.ultimaDespedida() >= 1,
           "AG5 nenhuma linha foi animada: edMarcar redesenhou a agenda antes "
           + "e a linha que ia sair já não existia");

        api.edApagar(eG.id);
        api.diarioPor([]);
      }

      /* AH — O RITUAL DA VIRADA (P4/P5).
       * É o momento em que se ganha ou se perde meses de estudo. A regra
       * que manda: nada é apagado. */
      {
        (api.editaisLista() || []).slice().forEach((x) => api.edApagar(x.id));
        api.limparMaterialTeste();
        api.diarioPor([]);
        api.matIniciar(); api.vkCarregar();

        const PRE2 = ["# TCE-CE | previsto: 2027-03..2027-06 | horas: 10",
          "@ Analise de Dados :: 3 :: boato",
          "+ Mineracao de dados :: 3 :: pq", "+ Dados abertos :: 3 :: pq",
          "@ Direito Constitucional :: 4 :: confirmada",
          "+ Controle de constitucionalidade :: 5 :: pq"].join("\n");
        const eV = api.edCriar("TCE-CE", PRE2);
        api.hubAbrirEdital(eV.id);
        api.edRender();
        api.vrIniciar();

        ok(api.$("btnVirada").hidden === false,
           "AH1 o botão da virada não aparece num edital previsto");
        ok(typeof api.$("btnVirada").onclick === "function",
           "AH1b o botão da virada não está ligado a nada");

        /* estudo e material no tópico que vai morrer */
        api.edProgresso["analise de dados›mineracao de dados"] = { e: "feito", d: emDias(11) };
        api.diarioPor([{ d: emDias(11), c: "analise de dados›mineracao de dados",
          disc: "Analise de Dados", n: "Mineracao de dados", a: "feito",
          m: 180, cc: "TCE-CE" }]);
        const chV = api.matChave("Analise de Dados", "Mineracao de dados");
        api.matGravar(chV, "Resumo escrito antes do edital sair.",
          { disciplina: "Analise de Dados", topico: "Mineracao de dados" });

        api.vrAbrir();
        api.$("vrTexto").value = ["# TCE-CE | prova: " + emDias(268) + " | horas: 40",
          "@ Direito Constitucional :: 5",
          "+ Controle de constitucionalidade :: 5 :: pq",
          "+ Tratamento de dados :: 4 :: pq"].join("\n");
        api.vrConferir();

        const txtV = (el) => {
          let s = "";
          const anda = (x) => Array.from(x.children || []).forEach((f) => { s += " " + (f._texto || ""); anda(f); });
          anda(el); return s;
        };
        const aviso = txtV(api.$("vrAviso"));
        /* a linha que evita a leitura "perdi 3 horas" */
        ok(/já estudou|already studied/i.test(aviso),
           "AH2 a virada não avisa que há estudo nos tópicos que saem: " + aviso.slice(0, 100));
        ok(/3 h|3\.0 h/.test(aviso),
           "AH2b a virada não diz QUANTAS horas estão nos tópicos que saem");

        /* (19.101.0) o tópico que sai aparece UMA vez, com o estudo e o material juntos */
        const orf = api.vrOrfaosAtuais();
        ok(orf.length === 1, `AH3 esperava 1 tópico órfão, veio ${orf.length}`);
        ok(orf[0].tem.estudo && orf[0].tem.material,
           "AH3b o tópico órfão não diz que tem estudo e material");

        /* escolhe o destino do tópico e aplica */
        orf[0].destino = { disciplina: "Direito Constitucional", topico: "Tratamento de dados" };
        orf[0].tocado = true;
        /* AH3c — o "não" tem de não aplicar. Sem isto a confirmação é
         * decorativa, e aqui ela guarda o texto do edital inteiro. */
        const negando = api.vrAplicar();
        api.uiModalResponder(false);
        await negando;
        ok(/previsto: 2027-03/.test(api.$("editalTexto").value),
           "AH3c responder 'não' aplicou o edital assim mesmo");
        ok(!api.diarioAtual()[0].fase,
           "AH3d responder 'não' carimbou o diário assim mesmo");

        const aplicando = api.vrAplicar();
        api.uiModalResponder(true);
        await new Promise((r) => setImmediate(r));
        api.uiModalResponder(true);
        await aplicando;

        /* NADA foi apagado */
        ok(api.diarioAtual().length === 1,
           "AH4 a virada apagou registro do diário");
        ok(api.diarioAtual()[0].fase === "pre",
           "AH4b o registro não foi carimbado como pré-edital");
        ok(api.edProgresso["analise de dados›mineracao de dados"],
           "AH4c a virada apagou o progresso do tópico que saiu do plano");

        /* o material foi para o destino escolhido */
        const mat = api.matResumosAtual();
        const destCh = api.matChave("Direito Constitucional", "Tratamento de dados");
        ok(mat[destCh] && /antes do edital sair/.test(mat[destCh].texto || ""),
           "AH5 o material órfão não chegou ao destino escolhido");
        ok(!mat[chV], "AH5b a gaveta antiga do material continuou existindo");

        /* e o edital agora tem data */
        /* a data vem de emDias, então a verificação também tem de vir:
         * escrita à mão, ela deixava de casar assim que o dia virava. */
        ok(api.$("editalTexto").value.indexOf("prova: " + emDias(268)) >= 0,
           "AH6 o texto do edital não foi substituído pelo publicado");
        ok(api.vrEhPrevisto() === false,
           "AH6b o edital continua marcado como previsto depois da virada");

        api.edApagar(eV.id);
        api.limparMaterialTeste();
        api.diarioPor([]);
      }

      /* AI — CARTÕES direto da agenda, como já era com o resumo.
       * Antes, para fazer um cartão era preciso abrir o material, entrar no
       * painel e voltar. E o indicador precisa dizer, sem clique, se já há
       * cartão salvo naquele tópico. */
      {
        (api.editaisLista() || []).slice().forEach((x) => api.edApagar(x.id));
        api.limparMaterialTeste();
        const eI = api.edCriar("TCE-PE", ["# TCE-PE | prova: " + emDias(131) + " | horas: 40",
          "@ Direito Financeiro :: 5", "+ Restos a pagar :: 5 :: pq",
          "+ Receita Publica :: 4 :: pq"].join("\n"));
        api.hubAbrirEdital(eI.id);
        /* um dos dois tem cartões salvos */
        const chI = api.matChave("Direito Financeiro", "Restos a pagar");
        api.matGravarCartoes(chI, "P :: R :: tag",
          { disciplina: "Direito Financeiro", topico: "Restos a pagar" });
        api.edRender(); api.hubRender();

        const conta = (el, cls) => {
          let n = 0;
          const anda = (x) => Array.from(x.children || []).forEach((f) => {
            if ((f.className || "").split(/\s+/).includes(cls)) n++;
            anda(f);
          });
          anda(el); return n;
        };
        /* (19.94.0) o material da linha é uma frase ("tem: 1 cartão") */
        let acesos = 0;
        const anda2 = (x) => Array.from(x.children || []).forEach((f) => {
          const c = (f.className || "").split(/\s+/);
          if (c.includes("ed-item-tem") && /cart/.test(f.textContent || "")) acesos++;
          anda2(f);
        });
        anda2(api.$("edAgendaTopo"));
        ok(acesos >= 1,
           "AI1 nenhuma linha mostra que tem cartões");
        ok(conta(api.$("edAgendaTopo"), "ed-item") > acesos,
           "AI1-pre o cenário precisa de linhas com e sem cartões");
        ok(acesos === 1,
           `AI2 o indicador de cartões devia acender em 1 linha, acendeu em ${acesos}`);

        /* OS CARTÕES SAÍRAM DA LINHA E FORAM PARA O "⋮".
         * A linha tinha seis alvos e quatro deles eram ícones; com dez
         * linhas na semana, sessenta alvos na mesma tela. Agora a linha
         * tem "estudar" e um menu, e é dentro do menu que cabe a palavra
         * escrita por extenso. O teste segue o caminho novo. */
        const acharNa = (raiz, cls) => {
          let achado = null;
          const anda = (x) => Array.from(x.children || []).forEach((f) => {
            if ((f.className || "").split(/\s+/).includes(cls) && !achado) achado = f;
            anda(f);
          });
          anda(raiz);
          return achado;
        };
        const acharTodasCls = (raiz, cls) => {
          const out = [];
          const anda = (x) => Array.from(x.children || []).forEach((f) => {
            if ((f.className || "").split(/\s+/).includes(cls)) out.push(f);
            anda(f);
          });
          anda(raiz);
          return out;
        };
        /* (19.94.0) o caminho até os cartões: "▶ Estudar" da linha que os tem → a ficha do tópico → "estudar" dos cartões */
        let alvoBtn = null;
        const linhaCart = Array.from(acharTodasCls(api.$("edAgendaTopo"), "ed-item")).find((li) => /cart/.test(li.textContent || ""));
        const estCart = linhaCart && acharNa(linhaCart, "ed-estudar");
        if (estCart) estCart.onclick({ stopPropagation() {} });
        if (api.$("dlgMatFicha").open) alvoBtn = acharTodasCls(api.$("matFichaLista"), "slot-cartoes").find((f) => typeof f.onclick === "function") || null;
        ok(alvoBtn && typeof alvoBtn.onclick === "function",
           "AI3b o '▶ Estudar' da linha não leva aos cartões (pela ficha)");
        if (!alvoBtn) return falhas;
        /* AI5 mede a MUDANÇA, não o valor absoluto: blocos anteriores
         * deixam o app noutro modo, e comparar com "edital" fazia o teste
         * falhar por herança em vez de por defeito. */
        const modoAntes = api.modoAtual;
        /* O QUE SE MEDE É O GESTO, NÃO O ESTADO HERDADO.
         * Este bloco roda depois de outros que deixam o resumo aberto —
         * e desde que "registrar leitura" parou de fechá-lo, ele chega
         * aqui aberto por herança. Sem zerar antes, AI4b acusaria o
         * clique de algo que já estava feito. */
        api.$("dlgMaterial").close();
        alvoBtn.onclick({ stopPropagation() {} });
        /* O atalho da agenda leva a VER os cartões, não a editá-los: o
         * gesto ali é "quero revisar", e o caminho antigo abria o resumo
         * em modo edição antes de mostrar cartão nenhum. */
        ok(api.$("dlgGerEstudo").open && api.$("dlgGerCartoes").open,
           "AI4 o atalho da agenda não abriu a biblioteca no player de estudo");
        ok(api.$("dlgMaterial").open !== true,
           "AI4b o atalho passou pelo resumo no caminho");
        ok(api.modoAtual === modoAntes,
           `AI5 abrir os cartões trocou o modo do app: ${modoAntes} → ${api.modoAtual}`);
        api.$("dlgGerEstudo").close();
        api.$("dlgGerCartoes").close();
        api.$("dlgMatCartoes").close();
        api.$("dlgMaterial").close();

        api.edApagar(eI.id);
        api.limparMaterialTeste();
      }

      /* AJ — ORDEM DE INICIALIZAÇÃO: o dado antes de quem lê o dado.
       * A agenda e o painel desenham os ícones de resumo e de cartões
       * consultando matResumos. Enquanto matIniciar() vinha por último, a
       * agenda era pintada com matResumos VAZIO: todo tópico aparecia sem
       * material, mesmo tendo, e nada repintava depois. */
      {
        const html = require("fs").readFileSync(
          require("path").join(__dirname, "..", "docs", "index.html"), "utf8");
        const iMat = html.indexOf("try { matIniciar(); }");
        const iEd = html.indexOf("try { edIniciar(); }");
        const iHub = html.indexOf("try { hubIniciar(); }");
        ok(iMat > 0 && iEd > 0 && iHub > 0,
           "AJ1-pre não achei as três chamadas de inicialização no HTML");
        ok(iMat < iEd,
           "AJ1 matIniciar vem depois de edIniciar: a agenda nasce sem os ícones");
        ok(iMat < iHub,
           "AJ1b matIniciar vem depois de hubIniciar: o hub nasce sem os ícones");
      }

      /* AK — a resposta da IA que trouxe o prompt junto continua sendo
       * PEGA — só que agora pelo mesmo aviso vermelho que a Bancada já
       * mostra para qualquer colagem nessa situação (temPromptColado),
       * em vez de uma regra ad-hoc só de dentro de guardarCartoesNoMaterial
       * (que cortava tudo antes da primeira linha com "::" e gravava DIRETO
       * no material, sem ninguém ver o aviso primeiro). É o mesmo cuidado
       * de sempre, só que agora passando pelo mesmo filtro de tudo o mais. */
      {
        api.$("editor").value = "";
        janela.__area = ["Gere flashcards para Anki a partir do texto abaixo.",
          "REGRAS DE FORMATO (siga exatamente):",
          "O que e exercicio financeiro? :: Periodo de 12 meses :: fin",
          "Quando comeca? :: 1 de janeiro :: fin",
          "Responda SOMENTE com os cartões: sem numeração, marcadores ou comentários."]
          .join("\n");
        await api.colarMaisTexto();
        ok(/exercicio financeiro/.test(api.$("editor").value),
           "AK1 o conteúdo colado não chegou na Bancada");
        ok(/parecem o PROMPT|look like the PROMPT/.test(api.$("sugestoes").textContent || ""),
           "AK2 colar uma resposta com o prompt junto não acendeu o aviso "
           + "de prompt colado — sem ele, o prompt pode virar cartão calado");
        api.$("editor").value = "";
      }

      /* AL — GRAVAR E DESENHAR SÃO COISAS DIFERENTES.
       * edSalvar() morava dentro de edRender(). Quando a v8.81 passou a
       * pular o redesenho para animar a saída do item, pulou a GRAVAÇÃO
       * junto: o progresso ficava só na memória do edital aberto, e a
       * agenda do topo — que lê "progresso" do registro de cada edital na
       * lista — continuava mostrando o tópico já estudado. */
      {
        (api.editaisLista() || []).slice().forEach((x) => api.edApagar(x.id));
        api.diarioPor([]);
        const eL = api.edCriar("TCE-PE", ["# TCE-PE | prova: " + emDias(131) + " | horas: 60",
          "@ Direito Financeiro :: 5", "+ Principios orcamentarios :: 5 :: pq",
          "+ Leis Orcamentarias :: 5 :: pq", "+ Receita Publica :: 5 :: pq"].join("\n"));
        api.hubAbrirEdital(eL.id);
        api.edRender(); api.hubRender();

        const txtL = (el) => {
          let s = "";
          const anda = (x) => Array.from(x.children || []).forEach((f) => { s += " " + (f._texto || ""); anda(f); });
          anda(el); return s;
        };
        ok(txtL(api.$("edAgendaTopo")).indexOf("Principios") >= 0,
           "AL1-pre o tópico precisa estar na agenda antes de ser marcado");

        const itL = api.semanaAtualTeste().find((x) => /Principios/.test(x.nome));
        api.abrirRegistro(itL);
        api.confirmarRegistroTeste("feito");

        /* o registro do edital NA LISTA tem de refletir a marca IMEDIATAMENTE:
         * é dele que a agenda do topo lê, e é ele que sobrevive ao recarregar */
        const guardado = (api.editaisLista().find((x) => x.id === eL.id) || {}).progresso || {};
        ok(Object.keys(guardado).length === 1,
           `AL1 a marca não foi gravada no registro do edital (${Object.keys(guardado).length}) — `
           + "ela some ao recarregar e a agenda do topo continua mostrando o tópico");

        api.hubPintarAgenda();
        ok(txtL(api.$("edAgendaTopo")).indexOf("Principios") < 0,
           "AL2 o tópico registrado continua na agenda da semana");

        /* AL3 — a invariante, direto: marcar SEM redesenhar tem de gravar
         * do mesmo jeito. É o caminho que a animação usa, e foi por ele que
         * o defeito entrou. O teste chama edMarcar com semRender=true
         * porque no ambiente de teste a animação não chega a ser acionada. */
        const it2 = api.semanaAtualTeste().find((x) => /Leis/.test(x.nome));
        api.edMarcarTeste(it2, "feito", { minutos: 60, formas: ["leitura"], humor: "media" }, true);
        const g2 = (api.editaisLista().find((x) => x.id === eL.id) || {}).progresso || {};
        /* Em memória isto sempre passa: edSalvar faz "alvo.progresso =
         * edProgresso", então os dois viram o MESMO objeto e qualquer
         * mutação aparece nos dois lados. O que se perde de verdade é a
         * gravação em disco — e é ela que decide se a marca sobrevive ao
         * recarregar. Por isso a verificação é no armazenamento. */
        ok(Object.keys(g2).length === 2,
           `AL3 marcar sem redesenhar não registrou: ${Object.keys(g2).length} de 2`);
        const noDisco = JSON.parse(api.lojaLer("eac_edital_progresso") || "{}");
        ok(Object.keys(noDisco).length === 2,
           `AL4 a marca não foi GRAVADA (${Object.keys(noDisco).length} de 2 no `
           + "armazenamento) — ela some ao recarregar, e a agenda volta a "
           + "mostrar o tópico já estudado");

        api.edApagar(eL.id);
        api.diarioPor([]);
      }

      /* AM — medidor de horas da semana: feito contra planejado.
       * "63h45 desta semana" é uma cobrança sem resposta; a barra diz se
       * você está em dia. E conta TEMPO do diário, não tópicos marcados —
       * marcar um tópico não diz quanto tempo levou. */
      {
        (api.editaisLista() || []).slice().forEach((x) => api.edApagar(x.id));
        const eM = api.edCriar("X", ["# X | prova: " + emDias(131) + " | horas: 20",
          "@ D :: 5", "+ t1 :: 5 :: pq", "+ t2 :: 5 :: pq", "+ t3 :: 4 :: pq"].join("\n"));
        api.hubAbrirEdital(eM.id);
        /* data LOCAL, como a do app: em UTC, um domingo à noite no Brasil já é segunda (outra semana) */
        const hojeM = (() => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); })();
        api.diarioPor([{ d: hojeM, disc: "D", n: "t1", a: "feito", m: 90, cc: "X" },
                       { d: hojeM, disc: "D", n: "t2", a: "feito", m: 45, cc: "X" }]);
        api.edRender(); api.hubRender();

        const txtM = (el) => {
          let s = "";
          const anda = (x) => Array.from(x.children || []).forEach((f) => { s += " " + (f._texto || ""); anda(f); });
          anda(el); return s;
        };
        const naTela = txtM(api.$("edAgendaTopo"));
        ok(/2h15/.test(naTela),
           "AM1 o medidor não soma as horas registradas na semana: " + naTela.slice(0, 90));
        ok(/registradas|logged/.test(naTela),
           "AM2 o medidor não aparece na agenda");

        /* registro de OUTRA semana não pode entrar na conta */
        api.diarioPor([{ d: "2020-01-01", disc: "D", n: "t1", a: "feito", m: 600, cc: "X" }]);
        api.hubRender();
        /* olha o MEDIDOR, não a agenda inteira: a barra de cada tópico conta
         * todo o tempo daquele tópico (o que é certo), e o texto dela também
         * tem horas. Procurar "10h" no bloco todo confundia as duas coisas. */
        const medidor = (api.$("edAgendaTopo").children || [])
          .filter((c) => (c.className || "").indexOf("ag-medidor") >= 0)
          .map((c) => txtM(c)).join(" ");
        ok(!/10h/.test(medidor),
           `AM3 registro de semana antiga entrou na conta desta semana: ${medidor}`);

        api.edApagar(eM.id);
        api.diarioPor([]);
      }

      /* AN — barra por TÓPICO na agenda, e horas claras no diário.
       * A agenda dizia quanto o tópico pede e nunca quanto você já pôs
       * nele; o diário escondia as horas no meio de "7 tópicos · 0
       * revisões · 1h30 · 3 registros" — um número sem nome. */
      {
        (api.editaisLista() || []).slice().forEach((x) => api.edApagar(x.id));
        const eN = api.edCriar("X", ["# X | prova: " + emDias(131) + " | horas: 20",
          "@ D :: 5", "+ t1 :: 5 :: pq", "+ t2 :: 5 :: pq"].join("\n"));
        api.hubAbrirEdital(eN.id);
        const hojeN = new Date().toISOString().slice(0, 10);
        api.diarioPor([{ d: hojeN, c: "d›t1", disc: "D", n: "t1", a: "feito", m: 45, cc: "X" }]);
        api.edRender(); api.hubRender();

        const fills = [];
        const anda = (x) => Array.from(x.children || []).forEach((f) => {
          if ((f.className || "").indexOf("it-fill") >= 0)
            fills.push({ cls: f.className, w: (f.style || {}).width });
          anda(f);
        });
        anda(api.$("edAgendaTopo"));
        ok(fills.length === 2, `AN1 esperava 1 barra por tópico (2), veio ${fills.length}`);
        const comProgresso = fills.filter((f) => f.w && f.w !== "0%");
        ok(comProgresso.length === 1,
           `AN2 só o tópico estudado devia ter barra preenchida, veio ${comProgresso.length}`);
        ok(comProgresso[0].w === "75%",
           `AN3 45min de 1h deviam dar 75%, deu ${comProgresso[0].w}`);

        /* o diário lidera com as HORAS, e o número tem nome */
        api.abrirDiario();
        const cab = api.$("diarioResumo").textContent || "";
        ok(/^45min|^0h45/.test(cab.trim()),
           `AN4 o diário não começa pelas horas estudadas: ${cab.slice(0, 60)}`);
        ok(/estudadas|studied/.test(cab),
           "AN5 as horas do diário continuam sem rótulo");
        api.$("dlgDiario").close();

        /* AN6 — diário com MUITOS registros não pode montar tudo de uma vez:
         * milhares de linhas travam a abertura da janela. */
        const muitos = [];
        for (let k = 0; k < 200; k++)
          muitos.push({ d: hojeN, c: "d›t" + k, disc: "D" + (k % 3),
                        n: "Topico " + k, a: "feito", m: 30, cc: "X" });
        api.diarioPor(muitos);
        api.abrirDiario();
        const linhas = (api.$("diarioLista").children || []).length;
        ok(linhas < 100,
           `AN6 o diário desenhou ${linhas} linhas de uma vez — com meses de `
           + "registro isso trava a abertura");
        ok(/60 de 200|60 of 200/.test(api.$("diarioConta").textContent || ""),
           `AN7 o diário não diz quantos está mostrando: ${api.$("diarioConta").textContent}`);
        ok((api.$("diarioLista").children || []).some((c) => /mostrar mais|show .* more/i.test(c._texto || "")),
           "AN8 não há como ver os registros restantes");
        api.$("dlgDiario").close();

        /* DF — D1/D2: filtros do diário, dia a dia, totais do filtrado e tela ampliada */
        {
          const E = [
            { d: "2026-09-01", c: "a›alfa", disc: "A", n: "Alfa", a: "feito", cc: "X", m: 30, obs: "crase" },
            { d: "2026-09-02", c: "b›beta", disc: "B", n: "Beta", a: "revisado", cc: "", m: 20, q: { feitas: 10, certas: 7 } },
            { d: "2026-09-02", c: "a›alfa", disc: "A", n: "Alfa", a: "pendente", cc: "X", m: 99 },
          ];
          const F = (f) => api.diarioFiltrar(E, Object.assign({ dias: 0 }, f));
          const nomes = (r) => r.map((i) => i.x.n + ":" + i.x.a).join(",");
          ok(F({}).length === 3 && F({})[0].idx === 2, "DF1 sem filtro: tudo, do mais recente para o mais antigo");
          ok(F({ disc: "A" }).length === 2 && F({ disc: "B" }).length === 1, "DF2 por disciplina");
          ok(F({ cc: "X" }).length === 2 && F({ cc: "__sem__" }).length === 1 && F({ cc: "__sem__" })[0].x.n === "Beta", "DF3 por edital, e '(sem edital)' pega só os registros sem concurso");
          ok(F({ tipo: "revisado" }).length === 1 && F({ tipo: "pendente" }).length === 1, "DF4 por ação");
          ok(F({ q: "crase" }).length === 1 && F({ q: "BETA" }).length === 1 && F({ q: "nada" }).length === 0, "DF5 a busca olha tópico, disciplina, edital E a anotação, sem diferenciar caixa");
          ok(F({ de: "2026-09-02" }).length === 2 && F({ ate: "2026-09-01" }).length === 1 && F({ de: "2026-09-01", ate: "2026-09-01" }).length === 1, "DF6 intervalo de datas (inclusivo nas duas pontas)");
          ok(F({ dias: 7 }).length === 0 && F({ dias: 7, de: "2026-09-01" }).length === 3, "DF7 o intervalo escolhido à mão vale NO LUGAR dos 'últimos N dias'");
          ok(F({ disc: "A", tipo: "feito", q: "alfa" }).length === 1 && nomes(F({ disc: "A", tipo: "feito" })) === "Alfa:feito", "DF8 os filtros se combinam (E)");
          const T = api.diarioTotais(F({}));
          ok(T.minutos === 50 && T.eventos === 2 && T.topicos === 2 && T.revisoes === 1 && T.dias === 2 && T.qn === 10 && T.qc === 7, "DF9 totais do filtrado: 'desmarcou' não conta como estudo; questões somam: " + JSON.stringify(T));
          ok(api.diarioTotais(F({ disc: "B" })).minutos === 20 && api.diarioTotais([]).eventos === 0, "DF10 totais acompanham o filtro e aguentam lista vazia");

          /* na tela */
          const sel = (id) => api.$(id);
          api.diarioPor([
            { d: diasAtras(2), c: "a›gama", disc: "Direito A", n: "Gama", a: "revisado", cc: "X", m: 15 },
            { d: hojeN, c: "a›alfa", disc: "Direito A", n: "Alfa", a: "feito", cc: "X", m: 30 },
            { d: hojeN, c: "b›beta", disc: "Direito B", n: "Beta", a: "feito", cc: "X", m: 45, q: { feitas: 10, certas: 8 } },
          ]);
          if (typeof sel("btnDiarioAmpliar").onclick !== "function") api.edIniciar();
          api.$("btnDiarioTopo").onclick();
          /* o período vem de testes anteriores (AF6 deixou "hoje"): escolho "tudo" */
          const bTudo = () => Array.from(api.$("diarioPeriodos").children).find((b) => b.textContent === api.t("ed_diario_per_0"));
          bTudo().onclick();
          const itens = () => (api.$("diarioLista").children || []).filter((c) => /diario-item/.test(c.className || ""));
          const dias = () => (api.$("diarioLista").children || []).filter((c) => /di-dia/.test(c.className || ""));
          ok(itens().length === 3 && dias().length === 2, "DF11 o diário agrupa por dia: 3 registros, 2 cabeçalhos de dia (" + dias().length + ")");
          ok(/1h15/.test(String(dias()[0].children.map((c) => c.textContent).join(" "))) && /2/.test(dias()[0].children[1].textContent), "DF12 o cabeçalho do dia soma o tempo e conta os registros: " + dias()[0].children.map((c) => c.textContent).join(" | "));
          ok(/di-b-feito/.test(itens()[0].className) && /di-b-revisado/.test(itens()[2].className) && !/di-acao/.test(itens()[0].children[0].className), "DF13 a ação vira barra lateral (classe por ação) e sai da primeira linha, que é só o assunto e o tempo");
          ok(/questões: 8 de 10 \(80%\)|questions: 8 of 10 \(80%\)/.test(api.$("diarioResumo").textContent), "DF14 o resumo traz as questões do período: " + api.$("diarioResumo").textContent);
          sel("diarioDisc").value = "Direito A"; sel("diarioDisc").onchange();
          ok(itens().length === 2 && /1h15|45min|0h45/.test(api.$("diarioResumo").textContent) && !/questões|questions/.test(api.$("diarioResumo").textContent) && /2 de 2|2 of 2/.test(api.$("diarioConta").textContent), "DF15 filtrar por disciplina muda a lista, o resumo e a contagem: " + api.$("diarioResumo").textContent);
          ok(sel("btnDiarioLimpar").hidden === false, "DF16 com filtro ativo aparece 'limpar filtros'");
          sel("diarioTipo").value = "revisado"; sel("diarioTipo").onchange();
          ok(itens().length === 1 && itens()[0].children[0].children[0].textContent === "Gama", "DF17 disciplina + ação combinam");
          sel("btnDiarioLimpar").onclick();
          ok(itens().length === 3 && sel("btnDiarioLimpar").hidden === true && sel("diarioDisc").value === "", "DF18 limpar filtros volta ao todo e esconde o botão");
          sel("diarioDe").value = diasAtras(3); sel("diarioDe").onchange();
          sel("diarioAte").value = diasAtras(1); sel("diarioAte").onchange();
          ok(itens().length === 1 && itens()[0].children[0].children[0].textContent === "Gama" && /de .* a /.test(api.$("diarioResumo").textContent), "DF19 intervalo escolhido na tela: só o registro de 2 dias atrás, e o resumo cita o intervalo: " + api.$("diarioResumo").textContent);
          ok(Array.from(api.$("diarioPeriodos").children).every((b) => !/ativa/.test(b.className)), "DF19b com intervalo à mão, nenhum botão de período fica marcado como ativo");
          sel("btnDiarioLimpar").onclick();
          /* ao reabrir pelo botão do topo, os filtros da vez anterior não ficam escondidos agindo */
          sel("diarioDisc").value = "Direito B"; sel("diarioDisc").onchange();
          api.$("btnDiarioTopo").onclick();
          ok(itens().length === 3 && sel("btnDiarioLimpar").hidden === true, "DF20 reabrir o diário zera os filtros");
          /* tela ampliada */
          const dlgD = api.$("dlgDiario");
          ok(!/di-cheia/.test(dlgD.className || "") && /di-modal/.test(dlgD.className || ""), "DF21 abre no tamanho normal");
          sel("btnDiarioAmpliar").onclick();
          ok(/di-cheia/.test(dlgD.className || "") && sel("btnDiarioAmpliar").textContent === api.t("ed_diario_reduzir") && api.loja.getItem("eac_diario_amplo") === "1", "DF22 'Ampliar' põe o diálogo em tela cheia, troca o rótulo e lembra a escolha");
          sel("btnDiarioAmpliar").onclick();
          ok(!/di-cheia/.test(dlgD.className || "") && sel("btnDiarioAmpliar").textContent === api.t("ed_diario_ampliar"), "DF23 'Reduzir' volta ao normal");
          const cssD = require("fs").readFileSync(require("path").join(__dirname, "..", "docs", "index.html"), "utf8");
          ok(/dialog\.di-modal\{[^}]*max-width/.test(cssD) && /dialog\.di-cheia\[open\]\{[^}]*100vw/.test(cssD) && /\.di-b-feito\{[^}]*border-left-color/.test(cssD), "DF24 o CSS existe com o prefixo 'dialog.' (vence 'dialog.ui-modal') e a barra lateral por ação");
          /* D3: saídas do diário filtrado */
          const pd = api.diarioResumoPorDisc(F({}));
          ok(pd.length === 2 && pd[0].disc === "A" && pd[0].minutos === 30 && pd[0].registros === 1 && pd[1].disc === "B" && pd[1].qn === 10 && pd[1].qc === 7, "DD1 resumo por disciplina: da que mais consumiu tempo para a que menos; 'desmarcou' fora: " + JSON.stringify(pd));
          const tpd = api.diarioTextoPorDisc(F({}));
          ok(/^A — 30min · 1 registro\(s\) · 1 tópico\(s\)\nB — 20min · 1 registro\(s\) · 1 tópico\(s\) · questões: 7 de 10 \(70%\)$/.test(tpd), "DD2 o texto do resumo por disciplina: " + JSON.stringify(tpd));
          const tc = api.diarioTextoCopia(F({}), "TÍTULO");
          ok(/^TÍTULO\n\n2026-09-02 \(.*\) — 20min\n/.test(tc) && /• 20min · revisou Beta \(B\) · 7\/10 questões \(70%\)\n/.test(tc) && /• desmarcou Alfa \(A · X\)\n/.test(tc) && /• 30min · estudou Alfa \(A · X\) · crase$/.test(tc) && !/\|/.test(tc) && tc.indexOf("2026-09-02") < tc.indexOf("2026-09-01"), "DD3 texto para colar: título, dias do mais novo ao mais antigo, uma linha por registro (tempo · ação e tópico (contexto) · detalhes), um separador só: " + JSON.stringify(tc));
          const E2 = [{ d: "2026-09-01", c: "k", disc: "A", n: "Tópico; \"x\"", a: "feito", cc: "X", m: 30, obs: "=SOMA(A1)", f: ["leitura"], q: { feitas: 4, certas: 3 } },
            { d: "2026-09-02", c: "k2", disc: "B", n: "Beta", a: "feito", m: 10, obs: "linha1\nlinha2" }];
          const csv = api.diarioCsv(api.diarioFiltrar(E2, { dias: 0 }));
          ok(csv.charCodeAt(0) === 0xFEFF && csv.indexOf(api.t("ed_diario_csv_cab") + "\r\n") === 1, "DD4 CSV: BOM (acentos no Excel) e cabeçalho na primeira linha");
          ok(csv.indexOf('"Tópico; ""x"""') >= 0 && csv.indexOf("'=SOMA(A1)") >= 0 && csv.indexOf('"linha1\nlinha2"') >= 0 && /;30;Leitura;4;3;/.test(csv), "DD5 CSV: aspas e ; escapados, quebra de linha entre aspas, e anotação que parece fórmula ganha a aspa simples: " + JSON.stringify(csv));
          ok(csv.split("\r\n").length === 4 && csv.indexOf("2026-09-02") < csv.indexOf("2026-09-01"), "DD6 CSV: uma linha por registro, mais recente primeiro");
          /* na tela */
          api.diarioPor([
            { d: diasAtras(1), c: "a›alfa", disc: "Direito A", n: "Alfa", a: "feito", cc: "X", m: 30 },
            { d: diasAtras(1), c: "b›beta", disc: "Direito B", n: "Beta", a: "feito", cc: "X", m: 45, q: { feitas: 10, certas: 8 } },
          ]);
          api.$("btnDiarioTopo").onclick();
          bTudo().onclick();
          janela.__area = "";
          sel("btnDiarioCopiar").onclick();
          await Promise.resolve(); await Promise.resolve();
          ok(/Alfa/.test(janela.__area) && /Beta/.test(janela.__area) && /^Diário de estudos — /.test(janela.__area), "DD7 'Copiar' leva o diário para a área de transferência, com o título e o resumo: " + janela.__area.slice(0, 80));
          sel("diarioDisc").value = "Direito B"; sel("diarioDisc").onchange();
          janela.__area = "";
          sel("btnDiarioCopiar").onclick();
          await Promise.resolve(); await Promise.resolve();
          ok(/Beta/.test(janela.__area) && !/Alfa/.test(janela.__area), "DD8 'Copiar' leva só o que está filtrado");
          sel("btnDiarioLimpar").onclick();
          ok(sel("diarioPorDisc").hidden === true, "DD9 o painel 'por disciplina' começa fechado");
          sel("btnDiarioPorDisc").onclick();
          const linPd = () => (sel("diarioPorDisc").children || []).filter((c) => /di-pd-lin/.test(c.className || ""));
          ok(sel("diarioPorDisc").hidden === false && linPd().length === 2 && /Direito B/.test(linPd()[0].textContent), "DD10 o painel mostra uma linha por disciplina, a que mais tomou tempo primeiro: " + linPd().map((c) => c.textContent).join(" || "));
          linPd()[0].onclick();
          ok(itens().length === 1 && sel("diarioDisc").value === "Direito B", "DD11 clicar numa disciplina do resumo filtra o diário por ela");
          sel("btnDiarioLimpar").onclick();
          janela.__area = "";
          const bPdC = (sel("diarioPorDisc").children || []).find((c) => c.id === "btnDiarioPdCopiar");
          bPdC.onclick();
          await Promise.resolve(); await Promise.resolve();
          ok(/^Direito B — 45min/.test(janela.__area) && /\nDireito A — 30min/.test(janela.__area), "DD12 'Copiar este resumo' leva o texto do resumo por disciplina: " + JSON.stringify(janela.__area));
          let semErro = true;
          try { sel("btnDiarioCsv").onclick(); } catch (e) { semErro = false; }
          ok(semErro, "DD13 'Planilha (CSV)' roda sem quebrar");
          api.diarioPor([]);
          api.abrirDiario();
          ok(["btnDiarioCopiar", "btnDiarioCsv", "btnDiarioPorDisc"].every((id) => sel(id).disabled === true), "DD14 sem registros nada para copiar: os três botões ficam desligados");
          ok(sel("diarioPorDisc").hidden === true, "DD15 sem registros o painel por disciplina não aparece vazio, mesmo ligado");
          /* D4.1: a semana do medidor é a da agenda (segunda a domingo) e o diário lê os dias/meta da agenda */
          {
            const isoL = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
            const hojeL = isoL(new Date());
            const semL = api.edSemanaCalendario(hojeL);
            const deslocar = (s, n) => { const d = new Date(s + "T00:00:00"); d.setDate(d.getDate() + n); return isoL(d); };
            api.diarioPor([
              { d: deslocar(semL.ini, -1), c: "x", m: 100, a: "feito" },
              { d: semL.ini, c: "x", m: 40, a: "feito" },
              { d: hojeL, c: "x", m: 20, a: "feito" },
              { d: hojeL, c: "x", m: 500, a: "pendente" },
              { d: deslocar(semL.fim, 1), c: "x", m: 7, a: "feito" },
            ]);
            ok(api.minutosDaSemana() === 60, "DS1 o medidor da agenda conta de segunda a domingo: o domingo anterior, a segunda seguinte e o 'desmarcou' ficam de fora (veio " + api.minutosDaSemana() + ")");
            const SS = api.hubSemanaDeEstudo(hojeL);
            ok(SS.dias.length === 7 && SS.feitoMin === 60 && SS.dias[0].cod === "seg" && SS.diasDeEstudo.join() === api.edDiasDeEstudo(5).join(), "DS2 a semana do diário usa o diário e os dias de estudo da agenda: " + SS.feitoMin + " " + SS.diasDeEstudo.join());
            /* (19.119.0) o "previsto" de cada dia é a COTA: a parte do dia na meta (dias passados) e o que falta repartido
             * pelos dias que restam (hoje em diante) — não mais o que um sorteio de dias punha em cada um */
            {
              const estudoL = SS.dias.filter((d) => d.estudo);
              const antes = SS.dias.filter((d) => d.iso < hojeL).reduce((a, d) => a + d.feitoMin, 0);
              const restamL = estudoL.filter((d) => d.iso >= hojeL);
              const cotaL = restamL.length ? Math.ceil(Math.max(0, SS.metaMin - antes) / restamL.length) : 0;
              ok(SS.metaMin > 0 && SS.dias.every((d) => d.estudo || d.previstoMin === 0)
                && restamL.every((d) => d.previstoMin === cotaL)
                && estudoL.filter((d) => d.iso < hojeL).every((d) => d.previstoMin === Math.round(SS.metaMin / estudoL.length)),
                "DS3 cada dia de estudo tem a sua cota (o que falta repartido pelos dias que restam), e só os dias de estudo têm cota: " + JSON.stringify(SS.dias.map((d) => [d.cod, d.previstoMin])) + " meta " + SS.metaMin);
            }
            api.loja.setItem("eac_estudo_dias", "6");
            ok(api.hubSemanaDeEstudo(hojeL).diasDeEstudo.join() === api.edDiasDeEstudo(6).join(), "DS4 mudar 'dias/semana' na agenda muda os dias de estudo da semana do diário (6 = com sábado)");
            api.loja.removeItem("eac_estudo_dias");
            /* D4.2: a faixa da semana no diário e as células na agenda */
            const procurar = (el, pred, acc) => { Array.from((el && el.children) || []).forEach((c) => { if (pred(c)) acc.push(c); procurar(c, pred, acc); }); return acc; };
            const cels = (raiz) => procurar(raiz, (e) => /(^|\s)di-sem-dia(\s|$)/.test(e.className || ""), []);
            api.diarioPor([
              { d: hojeL, c: "x", disc: "Direito A", n: "Alfa", a: "feito", cc: "X", m: 30 },
              { d: deslocar(semL.ini, -3), c: "y", disc: "Direito B", n: "Beta", a: "feito", cc: "X", m: 25 },
              { d: deslocar(hojeL, 1), c: "z", disc: "Direito B", n: "Delta", a: "feito", cc: "X", m: 10 },
            ]);
            api.$("btnDiarioTopo").onclick();
            const fx = api.$("diarioSemana");
            ok(fx.hidden === false && cels(fx).length === 7 && cels(fx).map((c) => c.children[0].textContent).join() === "seg,ter,qua,qui,sex,sáb,dom", "DW1 a faixa da semana mostra os 7 dias, de segunda a domingo, como a agenda");
            ok(/Meta da semana|Week goal/.test(procurar(fx, (e) => /di-sem-tit/.test(e.className || ""), [])[0].textContent) && cels(fx).filter((c) => /di-sem-hoje/.test(c.className)).length === 1, "DW2 título da faixa e UM dia marcado como hoje");
            ok(cels(fx).filter((c) => /di-sem-folga/.test(c.className)).length === 2 && /di-sem-folga/.test(cels(fx)[5].className) && /di-sem-folga/.test(cels(fx)[6].className), "DW3 sábado e domingo são folga com os 5 dias da agenda");
            const bHoje = cels(fx).find((c) => /di-sem-hoje/.test(c.className));
            ok(bHoje.title.length > 15 && /30min/.test(bHoje.children[1].textContent), "DW4 a célula de hoje diz o que foi feito (30min) e tem dica");
            /* um filtro que estava ligado não pode esconder o dia clicado */
            api.$("diarioDisc").value = "Direito B"; api.$("diarioDisc").onchange();
            bHoje.onclick();
            const itensW = () => (api.$("diarioLista").children || []).filter((c) => /diario-item/.test(c.className || ""));
            ok(itensW().length === 1 && itensW()[0].children[0].children[0].textContent === "Alfa" && Array.from(api.$("diarioPeriodos").children).every((b) => !/ativa/.test(b.className)), "DW5 clicar num dia abre o diário só com os registros dele");
            /* meta passada de 100%: a barra enche e para */
            api.diarioPor([{ d: hojeL, c: "x", disc: "Direito A", n: "Alfa", a: "feito", cc: "X", m: 99999 }]);
            api.$("btnDiarioTopo").onclick();
            const enche = procurar(api.$("diarioSemana"), (e) => /ag-fill/.test(e.className || ""), [])[0];
            ok(!enche || enche.style.width === "100%", "DW5b com mais do que a meta, a barra para em 100%: " + (enche && enche.style.width));
            /* os textos do que falta */
            const SD = api.edSemanaDeEstudo("2026-10-01", 5, [{ d: "2026-09-28", m: 60, a: "feito" }, { d: "2026-09-30", m: 30, a: "feito" }, { d: "2026-10-03", m: 45, a: "feito" }], { seg: 60, ter: 60, qua: 60, qui: 60, sex: 60 });
            ok(/83min|1h23/.test(api.edSemanaDicaTexto(SD)) && /qui, sex/.test(api.edSemanaDicaTexto(SD)) && /2/.test(api.edSemanaDicaTexto(SD)), "DW6 a frase do que falta: quanto por dia, quantos dias e quais: " + api.edSemanaDicaTexto(SD));
            const SB = api.edSemanaDeEstudo("2026-10-01", 5, [{ d: "2026-09-28", m: 400, a: "feito" }], { seg: 60, ter: 60, qua: 60, qui: 60, sex: 60 });
            const SN = api.edSemanaDeEstudo("2026-10-03", 5, [{ d: "2026-09-28", m: 100, a: "feito" }], { seg: 60, ter: 60, qua: 60, qui: 60, sex: 60 });
            ok(api.edSemanaDicaTexto(SB) === api.t("ed_sem_batida") && /^Não restam dias de estudo até domingo/.test(api.edSemanaDicaTexto(SN)) && api.edSemanaDicaTexto(api.edSemanaDeEstudo("2026-10-01", 5, [], {})) === "", "DW7 meta batida, sem dia restante e sem meta têm frase própria (a última, vazia)");
            ok(![SD, SB, SN].some((s) => /esta semana|this week/i.test(api.edSemanaDicaTexto(s))), "DW7b a frase não repete 'esta semana' (a agenda já diz; nenhum bloco repete o mesmo dado)");
            const CS = cels({ children: [api.edSemanaCelulas(SD, null)] });
            const clsDe = (i) => CS[i].className;
            ok(/di-sem-ok/.test(clsDe(0)) && !/di-sem-ok/.test(clsDe(2)) && /di-sem-falta/.test(clsDe(1)) && /di-sem-falta/.test(clsDe(2)) && !/di-sem-falta|di-sem-ok/.test(clsDe(3)) && /di-sem-hoje/.test(clsDe(3)) && /di-sem-extra/.test(clsDe(5)) && /di-sem-folga/.test(clsDe(6)) && !/di-sem-extra/.test(clsDe(6)), "DW8 as células: dias passados que não fecharam o previsto, hoje, extra na folga (sábado com estudo), folga vazia");
            ok(/✓/.test(CS[0].children[1].textContent) && CS[0].children[2].textContent.indexOf("1h") >= 0 && CS[5].children.length === 2, "DW9 dia que bateu o previsto leva ✓ e o 'de 1h'; folga não mostra previsto");
            /* agenda */
            api.hubPintarAgenda();
            const ca = cels(api.$("edAgendaTopo"));
            ok(ca.length === 7 && ca.map((c) => c.children[0].textContent).join() === "seg,ter,qua,qui,sex,sáb,dom", "DW10 a agenda também mostra os 7 dias sob o medidor");
            api.$("dlgDiario").close();
            ca.find((c) => /di-sem-hoje/.test(c.className)).onclick();
            ok(api.$("dlgDiario").open === true && itensW().length === 1, "DW11 clicar num dia da agenda abre o diário naquele dia");
            /* D4.3: o mapa de calor */
            api.diarioPor([
              { d: deslocar(hojeL, -8), c: "w", disc: "Direito B", n: "Omega", a: "feito", cc: "X", m: 50 },
              { d: hojeL, c: "x", disc: "Direito A", n: "Alfa", a: "feito", cc: "X", m: 30 },
            ]);
            api.$("btnDiarioTopo").onclick();
            const mp = api.$("diarioMapa");
            ok(mp.hidden === true && api.$("btnDiarioMapa").disabled === false, "DM1 o mapa começa fechado e o botão está ligado");
            api.$("btnDiarioMapa").onclick();
            const celM = procurar(mp, (e) => /(^|\s)di-mp-cel(\s|$)/.test(e.className || ""), []);
            const semM = procurar(mp, (e) => /(^|\s)di-mp-sem(\s|$)/.test(e.className || ""), []);
            const cabM = procurar(mp, (e) => /(^|\s)di-mp-cab(\s|$)/.test(e.className || ""), []);
            ok(mp.hidden === false && semM.length === 8 && celM.length === 56 && cabM.map((c) => c.textContent).slice(1, 8).join() === "seg,ter,qua,qui,sex,sáb,dom", "DM2 o mapa abre com 8 semanas × 7 dias, cabeçalho na ordem da agenda");
            ok(semM[0].textContent === semL.ini.slice(8) + "/" + semL.ini.slice(5, 7) && celM.filter((c) => /di-mp-hoje/.test(c.className)).length === 1, "DM3 a primeira linha é a semana atual e há um só dia 'hoje'");
            const cHoje = celM.find((c) => /di-mp-hoje/.test(c.className));
            ok(cHoje.textContent === "30m" && /di-mp-n[1-4]/.test(cHoje.className) && cHoje.title.length > 15, "DM4 a célula escreve o tempo (a cor não vai sozinha) e tem dica");
            ok(procurar(mp, (e) => /di-mp-leg/.test(e.className || ""), [])[0].children.length >= 6 && /meta do dia|day goal/.test(procurar(mp, (e) => /di-mp-leg/.test(e.className || ""), [])[0].children[5].textContent), "DM5 a legenda diz que a cor mede a meta do dia");
            const celOmega = celM.find((c) => c.title && /50min/.test(c.title));
            ok(!!celOmega, "DM6 uma célula de outra semana mostra os 50min de 8 dias atrás");
            cHoje.onclick();
            const pnD = api.$("diarioMapaDia");
            ok(!!pnD && /Direito A/.test(pnD.textContent) && /Alfa/.test(pnD.textContent), "DM7a tocar num dia abre o painel do dia: o que foi estudado");
            api.$("btnMapaDiaVer").onclick();
            ok(itensW().length === 1 && itensW()[0].children[0].children[0].textContent === "Alfa", "DM7 'ver os registros' abre o diário naquele dia");
            ok(api.$("diarioMapa").hidden === false, "DM7b o mapa continua aberto");
            /* só um assunto: escala relativa, sem % */
            api.$("btnDiarioTopo").onclick();
            api.$("diarioDisc").value = "Direito B"; api.$("diarioDisc").onchange();
            const legF = procurar(api.$("diarioMapa"), (e) => /di-mp-leg/.test(e.className || ""), [])[0];
            const totF = procurar(api.$("diarioMapa"), (e) => /di-mp-tot/.test(e.className || ""), []);
            const notaF = procurar(api.$("diarioMapa"), (e) => /di-mp-nota/.test(e.className || ""), [])[0];
            ok(/Filtrado|Filtered/.test(notaF.textContent) && !!legF && totF.every((e) => !/%/.test(e.textContent)), "DM8 com um assunto filtrado o mapa diz que é filtrado e os totais não mostram % da meta");
            const celF = procurar(api.$("diarioMapa"), (e) => /(^|\s)di-mp-cel(\s|$)/.test(e.className || ""), []);
            ok(!celF.some((c) => c.textContent === "30m") && celF.some((c) => c.textContent === "50m"), "DM8b o mapa só conta o assunto filtrado (Direito B: 50min, sem os 30min de Direito A)");
            /* qualquer filtro de assunto (ação, busca) também muda a régua */
            api.$("btnDiarioLimpar").onclick();
            api.$("diarioTipo").value = "feito"; api.$("diarioTipo").onchange();
            ok(/Filtrado|Filtered/.test(procurar(api.$("diarioMapa"), (e) => /di-mp-nota/.test(e.className || ""), [])[0].textContent), "DM8c filtrar por ação também tira a meta do mapa");
            api.$("btnDiarioLimpar").onclick();
            ok(/meta do dia|day goal/.test(procurar(api.$("diarioMapa"), (e) => /di-mp-leg/.test(e.className || ""), [])[0].children[5].textContent) && celM.filter((c) => /di-mp-folga/.test(c.className)).length === 16, "DM8d sem filtro a régua volta a ser a meta, e os sábados e domingos (16 células) ficam marcados como folga");
            /* semanas */
            const bsem = Array.from(procurar(api.$("diarioMapa"), (e) => /di-mp-barra/.test(e.className || ""), [])[0].children);
            ok(bsem.length === 4 && bsem.map((b) => b.textContent).join() === ["4", "8", "12", "26"].map((n) => api.t("ed_mp_semanas_n", { n })).join() && /ativa/.test(bsem[1].className), "DM9 escolha de 4, 8, 12 ou 26 semanas, 8 marcada");
            bsem[0].onclick();
            ok(procurar(api.$("diarioMapa"), (e) => /(^|\s)di-mp-sem(\s|$)/.test(e.className || ""), []).length === 4 && api.loja.getItem("eac_diario_mapa_n") === "4", "DM10 4 semanas: a grade encolhe e a escolha fica guardada");
            api.loja.removeItem("eac_diario_mapa_n");
            procurar(api.$("diarioMapa"), (e) => /di-mp-barra/.test(e.className || ""), [])[0].children[1].onclick();
            api.$("btnDiarioMapa").onclick();
            ok(api.$("diarioMapa").hidden === true, "DM11 o botão fecha o mapa");
            api.diarioPor([]);
            api.abrirDiario();
            api.$("btnDiarioMapa").onclick();
            ok(api.$("btnDiarioMapa").disabled === true && api.$("diarioMapa").hidden === true, "DM12 sem registros o botão fica desligado e o mapa não abre (mesmo com o estado 'aberto')");
            api.$("btnDiarioMapa").onclick();
            api.$("dlgDiario").close();
            api.diarioPor([]);
          }
          /* o texto de ajuda longo saiu do topo            api.$("dlgDiario").close();
            api.diarioPor([]);
          }
          /* o texto de ajuda longo saiu do topo (espaço): vive no (?) */
          sel("btnDiarioAjuda").onclick({ stopPropagation() {} });
          ok(api.dicaAberta() === true && api.dicaTexto().indexOf(api.t("ed_diario_ajuda")) >= 0, "DF25 o (?) do diário abre o balão com a explicação");
          api.dicaFechar();
          api.$("dlgDiario").close();
          api.diarioPor([]);
        }

        /* OPT: as reescritas de rotina do cabeçalho e do peso não apagam a escolha das optativas (X1) */
        {
          const OPT = ["# ISS | prova: " + emDias(131) + " | horas: 10 | previsto: 2027-03..2027-06 | escolhas: Língua=Espanhol",
            "@ Penal :: 5", "+ a :: 3", "@ Espanhol :: 2 | escolha: Língua", "+ b :: 3", "@ Inglês :: 2 | escolha: Língua", "+ c :: 3"].join("\n");
          api.$("editalTexto").value = OPT;
          api.$("edProva").value = emDias(131);
          api.edRender();
          api.edMudarHoras(25);
          const t1 = api.$("editalTexto").value;
          ok(/horas: 25/.test(t1) && /escolhas: Língua=Espanhol/.test(t1) && /previsto: 2027-03..2027-06/.test(t1), "OPT1 mudar as horas mantém a escolha das optativas e a data prevista no cabeçalho: " + t1.split("\n")[0]);
          const dEsp = api.lerEdital(t1).disciplinas[1];
          api.edMudarPeso(dEsp, 4);
          const t2 = api.$("editalTexto").value.split("\n");
          ok(/^@ Espanhol :: 4 \| escolha: Língua$/.test(t2[t2.findIndex((l) => /^@ Espanhol/.test(l))]) && api.lerEdital(api.$("editalTexto").value).disciplinas[1].escolha === "Língua", "OPT2 mudar o peso de uma optativa mantém o '| escolha:' na linha: " + t2.join(" / "));
          ok(api.lerEdital(api.$("editalTexto").value).disciplinas[2].inativa === true, "OPT3 depois das duas reescritas o Inglês continua inativo");
        }
        /* OPT-UI (X2, 17.87.0): o seletor das disciplinas de escolha na bancada */
        {
          const SEM = ["# ISS | prova: " + emDias(131) + " | horas: 10", "@ Penal :: 5", "+ a :: 3", "@ Espanhol :: 2 | escolha: Língua", "+ b :: 3", "@ Inglês :: 2 | escolha: Língua", "+ c :: 3"].join("\n");
          api.$("editalTexto").value = SEM;
          api.$("edProva").value = emDias(131);
          api.edRender();
          const cxO = api.$("edOptativas");
          const achaO = (el, pred, acc) => { acc = acc || []; Array.from((el && el.children) || []).forEach((c) => { if (pred(c)) acc.push(c); achaO(c, pred, acc); }); return acc; };
          const selO = () => achaO(cxO, (e) => /ed-opt-sel/.test(e.className || ""), [])[0];
          const stO = () => achaO(cxO, (e) => /ed-opt-st/.test(e.className || ""), [])[0];
          ok(cxO.hidden === false && !!selO() && selO().children.length === 3 && selO().value === "" && /juntas/.test(stO().textContent) && /pend/.test(stO().className), "OPT4 na bancada aparece o seletor da disciplina de escolha (3 opções: 'ainda não escolhi' + as 2), sem escolha, dizendo que as duas estão contando juntas");
          const av0 = api.edAvisoLeitura(api.lerEdital(SEM));
          ok(!!av0 && /escolher a disciplina de escolha/.test(av0.textContent) && /Língua/.test(av0.textContent), "OPT5 sem escolha, o aviso de plano provisório fala disso (e não de 'problemas de leitura')");
          const DUP = SEM + "\n@ Penal :: 5\n+ z :: 3";
          const avDup = api.edAvisoLeitura(api.lerEdital(DUP));
          ok(!!avDup && /problemas de leitura/.test(avDup.textContent) && /escolha/.test(avDup.textContent), "OPT5b com um problema de LEITURA (disciplina repetida) o título continua falando de leitura, e a escolha pendente entra junto");
          selO().value = "Inglês"; selO().onchange();
          const t3 = api.$("editalTexto").value;
          ok(/escolhas: Língua=Inglês/.test(t3.split("\n")[0]) && api.lerEdital(t3).disciplinas[1].inativa === true && api.lerEdital(t3).disciplinas[2].inativa === false, "OPT6 escolher no seletor grava a escolha no cabeçalho do texto e inverte quem está ativo");
          ok(stO().textContent === "fora do plano: Espanhol" && /ok/.test(stO().className) && selO().value === "Inglês", "OPT6b o seletor passa a dizer quem ficou de fora");
          ok(/^2 disciplina|^2 subject/.test(api.$("edResumo").textContent) && /^3 disciplina|^3 subject/.test(api.t("ed_resumo", { d: 3, t: 3, f: 0, p: 0 })), "OPT6d o resumo da bancada conta só as disciplinas que valem (a não escolhida sai da conta): " + api.$("edResumo").textContent);
          ok(api.edAvisoLeitura(api.lerEdital(t3)) === null, "OPT6c com a escolha feita o aviso de provisório some");
          selO().value = ""; selO().onchange();
          ok(!/escolhas/.test(api.$("editalTexto").value) && /juntas/.test(stO().textContent), "OPT7 voltar a 'ainda não escolhi' tira a escolha do texto");
          api.$("editalTexto").value = "# X | prova: " + emDias(131) + "\n@ A :: 3\n+ t :: 3";
          api.edRender();
          ok(api.$("edOptativas").hidden === true && api.$("edOptativas").children.length === 0, "OPT8 edital sem disciplina de escolha: o seletor nem aparece");
        }
        api.edApagar(eN.id);
        api.diarioPor([]);
      }

      /* AO — o modal de registro completo.
       * Campos de questão só quando "questões" está marcado; atalhos de
       * tempo que somam; onde parou; anotação. E várias formas na mesma
       * sessão, que é como sessão real acontece. */
      {
        (api.editaisLista() || []).slice().forEach((x) => api.edApagar(x.id));
        const eO = api.edCriar("X", ["# X | prova: " + emDias(131) + " | horas: 20",
          "@ D :: 5", "+ t1 :: 5 :: pq"].join("\n"));
        api.hubAbrirEdital(eO.id);
        api.diarioPor([]);
        api.edRender();
        const itO = api.semanaAtualTeste()[0];
        api.abrirRegistro(itO);

        const formas = (api.$("regFormas").children || []).map((b) => (b._texto || "").toLowerCase());
        ok(formas.some((f) => /lei seca|raw law/.test(f)),
           "AO1 falta a forma “lei seca”");
        ok(formas.some((f) => /flashcard/.test(f)),
           "AO2 falta a forma “flashcards”");

        /* questões só aparecem quando escolhidas */
        ok(api.$("regQuestoesBloco").hidden,
           "AO3 os campos de questão aparecem antes de a forma ser escolhida");
        const bq = (api.$("regFormas").children || []).find((b) => /quest/i.test(b._texto || ""));
        bq.onclick();
        ok(!api.$("regQuestoesBloco").hidden,
           "AO4 marcar “questões” não revelou os campos");

        /* atalhos SOMAM ao valor atual */
        const antes = Number(api.$("regMinutos").value);
        (api.$("regAtalhos").children || [])[1].onclick();
        ok(Number(api.$("regMinutos").value) === antes + 30,
           `AO5 o atalho +30m devia somar: ${antes} → ${api.$("regMinutos").value}`);

        api.$("regQFeitas").value = 20;
        api.$("regQCertas").value = 17;
        api.$("regOnde").value = "PDF pag. 15-40";
        api.$("regObs").value = "Pegadinha do prazo.";
        api.confirmarRegistroTeste("feito");

        const r = api.diarioAtual()[0] || {};
        ok(r.q && r.q.feitas === 20 && r.q.certas === 17,
           `AO6 as questões não foram gravadas: ${JSON.stringify(r.q)}`);
        ok(r.onde === "PDF pag. 15-40", "AO7 “onde parou” não foi gravado");
        ok(/Pegadinha/.test(r.obs || ""), "AO8 a anotação não foi gravada");
        /* várias formas na mesma sessão */
        ok((r.f || []).length === 2 && r.f.indexOf("questoes") >= 0,
           `AO9 a sessão devia guardar as duas formas: ${JSON.stringify(r.f)}`);

        /* campo de questão vazio NÃO vira zero: "0 de 0" e "não fiz
         * questões" são coisas diferentes na conta de acerto */
        api.abrirRegistro(itO);
        api.confirmarRegistroTeste("feito");
        ok(api.diarioAtual()[1] && api.diarioAtual()[1].q === null,
           "AO10 sessão sem questões gravou um zero que vira 0% de acerto depois");

        api.edApagar(eO.id);
        api.diarioPor([]);
      }

      /* AP — apagar registro esvazia a barra E grava; e o número aparece
       * ao lado da barra. apagarDoDiario chamava edRender() mas não
       * edSalvar() nem hubPintarAgenda(): a mudança não sobrevivia ao
       * recarregar e a barra do tópico continuava cheia, porque a agenda do
       * topo é montada por outra função. */
      {
        (api.editaisLista() || []).slice().forEach((x) => api.edApagar(x.id));
        const eP = api.edCriar("X", ["# X | prova: " + emDias(131) + " | horas: 20",
          "@ D :: 5", "+ Principios :: 5 :: pq", "+ Leis :: 5 :: pq"].join("\n"));
        api.hubAbrirEdital(eP.id);
        const hojeP = new Date().toISOString().slice(0, 10);
        api.diarioPor([{ d: hojeP, c: "d›principios", disc: "D", n: "Principios",
                         a: "feito", m: 25, cc: "X" }]);
        /* NÃO marca como feito: item feito sai da agenda e deixa de ter
         * linha — e é a linha que carrega a barra e o número. A primeira
         * versão deste teste marcava, e depois cobrava um número numa
         * linha que ela mesma tinha feito desaparecer. */
        api.edRender(); api.hubRender();

        const txtP = (el) => {
          let s = "";
          const anda = (x) => Array.from(x.children || []).forEach((f) => { s += " " + (f._texto || ""); anda(f); });
          anda(el); return s;
        };
        /* o NÚMERO ao lado da barra: barra sozinha se lê "mais ou menos pela
         * metade", e 25min de 1h é decisão diferente de 50min de 1h */
        ok(/25min de 1h · 42%|25min of 1h · 42%/.test(txtP(api.$("edAgendaTopo"))),
           "AP1 falta o número de horas/percentual ao lado da barra");

        api.abrirDiario();
        api.apagarDoDiario(0);
        const larguras = [];
        const anda2 = (x) => Array.from(x.children || []).forEach((f) => {
          if ((f.className || "").indexOf("it-fill") >= 0)
            larguras.push((f.style || {}).width);
          anda2(f);
        });
        anda2(api.$("edAgendaTopo"));
        ok(larguras.every((w) => !w || w === "0%"),
           `AP2 a barra continuou cheia depois de apagar o registro: ${JSON.stringify(larguras)}`);
        /* olha o ARMAZENAMENTO: em memória "progresso" e edProgresso são o
         * mesmo objeto, então a mudança aparece nos dois lados sem gravar.
         * O que se perde é a escrita — e é ela que sobrevive ao recarregar.
         * Mesma lição da v8.88. */
        const discoP = JSON.parse(api.lojaLer("eac_edital_progresso") || "{}");
        ok(Object.keys(discoP).length === 0,
           `AP3 apagar o registro não GRAVOU a volta do progresso `
           + `(${Object.keys(discoP).length} no armazenamento) — some ao recarregar`);
        api.$("dlgDiario").close();

        api.edApagar(eP.id);
        api.diarioPor([]);
      }

      /* AQ — revisão se distingue de estudo novo na agenda.
       * A regra existia mas era verde a 7% — invisível, e verde é a cor de
       * "feito", que é outra coisa. Cor sozinha também não basta: quem
       * imprime em preto e branco não vê nada. */
      {
        (api.editaisLista() || []).slice().forEach((x) => api.edApagar(x.id));
        const eQ = api.edCriar("X", ["# X | prova: " + emDias(131) + " | horas: 40",
          "@ D :: 5", "+ t1 :: 5 :: pq", "+ t2 :: 5 :: pq"].join("\n"));
        api.hubAbrirEdital(eQ.id);
        api.edProgresso["d›t1"] = { e: "feito", d: diasAtras(51) };
        api.diarioPor([]);
        api.edRender(); api.hubRender();

        const classes = [];
        const anda = (x) => Array.from(x.children || []).forEach((f) => {
          if ((f.className || "").split(/\s+/).includes("ed-item")) classes.push(f.className);
          anda(f);
        });
        anda(api.$("edAgendaTopo"));
        ok(classes.some((c) => c.indexOf("ehrev") >= 0),
           `AQ1 nenhuma linha marcada como revisão: ${JSON.stringify(classes)}`);
        ok(classes.some((c) => c.indexOf("ehrev") < 0),
           "AQ1-pre o cenário precisa de uma linha de estudo novo também");

        const txtQ = (el) => {
          let s = "";
          const a2 = (x) => Array.from(x.children || []).forEach((f) => { s += " " + (f._texto || ""); a2(f); });
          a2(el); return s;
        };
        ok(/revis/i.test(txtQ(api.$("edAgendaTopo"))),
           "AQ2 falta o selo de revisão — cor sozinha não serve a quem não a distingue");

        /* a regra de estilo tem de existir e NÃO ser da família do verde */
        const css = require("fs").readFileSync(
          require("path").join(__dirname, "..", "docs", "index.html"), "utf8");
        const mm = css.match(/\.ed-item\.ehrev\{[^}]*\}/);
        ok(mm && /59,130,246|#3b82f6/.test(mm[0]),
           `AQ3 a revisão não tem cor própria distinta de "feito": ${mm && mm[0]}`);

        api.edApagar(eQ.id);
      }

      api.edApagar(e1.id); api.edApagar(e2.id);
      api.hubRender();
    }

    const bloco = (CSS.match(/#editorHl\{[^}]*\}/) || [""])[0];
    ok(/padding-right:calc\(10px \+ var\(--calha/.test(bloco),
       "F1 a camada colorida nao reserva a largura da barra de rolagem");
    ok(!/scrollbar-width:\s*none/.test(bloco),
       "F2 scrollbar-width:none volta a cancelar a reserva da calha");

    /* F5 — a regua da bancada do edital tem de ficar NA FRENTE do campo.
     * O bloco usa "editor-wrap ed-wrap" ao mesmo tempo: ".editor-wrap
     * textarea" da z-index:1 ao campo e ".ed-wrap textarea", que vem
     * depois, devolve fundo opaco. Sem z-index na regua, ela e desenhada,
     * fica atras e some — foi o "a bancada do edital nao tem linhas
     * numeradas". Nem o HTML nem o console acusam nada. */
    {
      /* Ha mais de uma regra citando #editalNums (uma compartilhada com o
       * textarea, outra so da regua) e ainda comentarios pelo meio. Regex
       * sobre CSS erra facil — este teste ja me deu dois falsos negativos.
       * Aqui a leitura e boba e correta: corta o CSS nos "}", e de cada
       * pedaco separa o seletor do corpo. */
      const cssBruto = (CSS.match(/<style[^>]*>[\s\S]*?<\/style>/g) || []).join("\n");
      const regras = cssBruto.replace(/\/\*[\s\S]*?\*\//g, "").split("}")
        .map((p) => {
          const k = p.indexOf("{");
          return k < 0 ? null : { sel: p.slice(0, k), corpo: p.slice(k + 1) };
        }).filter(Boolean);
      const zDe = (frag) => regras
        .filter((r) => r.sel.includes(frag))
        .reduce((m, r) => Math.max(m, Number((r.corpo.match(/z-index:\s*(\d+)/) || [, 0])[1])), 0);
      const zTa = zDe(".editor-wrap textarea");
      const zNum = zDe("#editalNums");
      ok(zNum > zTa,
         `F5 a regua do edital (z-index ${zNum}) fica atras do campo (${zTa}) e some`);
      /* a regua dos CARTOES corre o mesmo risco e nao tinha guarda nenhuma:
       * descobri isso sabotando a regra errada e vendo o teste passar */
      const zCart = zDe("#editorNums");
      ok(zCart > zTa,
         `F5b a regua dos cartoes (z-index ${zCart}) fica atras do campo (${zTa})`);
      ok(/#editalNums \.lnum|,#editalNums \.lnum/.test(CSS),
         "F6 as linhas do edital nao tem metrica propria e desalinham do texto");
    }

    /* F4 — classe usada no HTML sem regra de CSS não dá erro em lugar
     * nenhum: o elemento simplesmente aparece cru. Foi assim que o painel
     * de diagnóstico perdeu TODO o estilo na v8.59, quando a reescrita do
     * CSS dos modos cortou um intervalo que continha esse bloco. */
    const estilos = (CSS.match(/<style[^>]*>[\s\S]*?<\/style>/g) || []).join("\n");
    const usadas = new Set();
    (CSS.match(/class="[^"]+"/g) || []).forEach((m) => {
      m.slice(7, -1).split(/\s+/).forEach((c) => { if (c) usadas.add(c); });
    });
    /* estas três são posicionadas por id ou por seletor composto */
    const TOLERADAS = ["rotulo", "sugestoes", "ui-box"];
    const orfas = [...usadas].filter((c) =>
      !TOLERADAS.includes(c) && !estilos.includes("." + c));
    ok(orfas.length === 0,
       `F4 classe(s) sem regra de CSS: ${orfas.slice(0, 6).join(", ")}`);
    /* e as do diagnóstico por nome, porque foram as que já se perderam */
    ["diag-pre", "diag-legenda", "diag-alvo", "diag-modal"].forEach((c) =>
      ok(estilos.includes("." + c), `F4b o CSS de .${c} sumiu de novo`));

    /* F3 — todo botao tem de declarar fundo E cor. Quando ".btn-min" so'
     * dizia tamanho, o botao caia no estilo padrao do navegador (fundo
     * claro) e o texto herdava o claro do tema escuro: claro sobre claro,
     * ilegivel. Nao da' para testar contraste sem renderizar, mas da' para
     * exigir que a cor seja DECLARADA em vez de sorteada. */
    const CSSTXT = CSS.replace(/\/\*[\s\S]*?\*\//g, "");
    /* a lista cresce a cada botão novo que nasce sem cor: .edm-cab (o
     * cabeçalho do "mapa das disciplinas", v16.15 — sucessor de
     * .ed-card-nome) repetiria o defeito de .btn-min se não declarasse */
    ["\\.btn-min", "\\.modo-btn", "\\.bancada-nome", "\\.barra-recuperar",
     "\\.edm-cab", "\\.ed-reg", "\\.reg-forma"].forEach((sel) => {
      const re = new RegExp(sel + "\\{[^}]*\\}");
      const m = CSSTXT.match(re);
      ok(!!m, `F3 nao achei a regra ${sel}`);
      if (!m) return;
      const temFundo = /background/.test(m[0]);
      const temCor = /(^|[;{])\s*color:/.test(m[0]);
      ok(temCor, `F3 ${sel} nao declara a cor do texto`);
      const semFundo = ["\\.bancada-nome", "\\.edm-cab"];
      if (!semFundo.includes(sel)) ok(temFundo, `F3 ${sel} nao declara o fundo`);
    });

    ok(!!api.$("bancadaNome"), "E1 a bancada nao tem elemento de nome");
    ok((api.t("bancada_cartoes") || "").trim().length > 2,
       "E2 a bancada esta sem nome traduzido");
    const b = api.$("btnAmpliar");
    const r0 = b.textContent;
    b.onclick();
    const r1 = b.textContent;
    b.onclick();
    ok(r0 !== r1, "E3 o rotulo nao mudou ao ampliar");
    ok(b.textContent === r0, "E4 o botao nao voltou ao rotulo original");

    api.$("editor").value = TEXTO;   // devolve o editor como estava

    return falhas;
  });
  }
}

module.exports = { testes };

if (require.main === module) {
  const { comVigia } = require("./vigia.js");
  comVigia(Promise.resolve(testes()), "tela", 60000).then((falhas) => {
    falhas.forEach((f) => console.log("  FALHA  " + f));
    console.log(falhas.length
      ? `\ntela: ${falhas.length} FALHA(S)\n`
      : "\ntela: revisão, prompt de correção e foco, recortes, bandeja e repetidas ok (213 verificações)\n");
    process.exit(falhas.length ? 1 : 0);
  }).catch((e) => { console.log("  FALHA  " + e.message); process.exit(1); });
}
