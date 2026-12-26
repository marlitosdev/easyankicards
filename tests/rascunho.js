/* RASCUNHO — o papel de lado da questão.
 *
 * O que precisa valer aqui não é "a função foi chamada", é o que a
 * pessoa vê: o quadro começa fechado, a caneta que ela escolheu é a cor
 * que sai, a borracha tira o risco e o desfazer traz de volta, o
 * desenho fica na SUA questão e não vaza para a seguinte, e nada é
 * guardado sem ela mandar. */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };

  const traco = (api, pontos) => {
    api.rsComecar({ clientX: pontos[0][0], clientY: pontos[0][1] });
    pontos.slice(1).forEach((p) => api.rsMover({ clientX: p[0], clientY: p[1] }));
    api.rsSoltar();
  };
  const riscos = (api) => {
    const av = api.$("rsAviso").textContent || "";
    const m = av.match(/^(\d+)/);
    return m ? Number(m[1]) : 0;
  };
  /* aperta um botão da pergunta que está na tela, pelo que está ESCRITO nele */
  const apertar = (api, escrito) => {
    const b = ["uiModalOk", "uiModalCancel", "uiModalTerceiro"].map((id) => api.$(id))
      .filter((x) => x && !x.hidden && escrito.test(x.textContent || ""))[0];
    if (!b) { falhas.push("a pergunta não tem o botão " + escrito); api.uiModalResponder(false); return; }
    b.onclick();
  };
  const respirar = () => new Promise((r) => setTimeout(r, 0));

  /* ---- R1: nasce fechado e vinculado à questão ---- */
  {
    const { api } = rodar();
    api.rsIniciar();
    ok(api.$("rsCaixa").hidden === true,
       "R1 sem questao aberta o rascunho nao devia estar na tela");
    api.rsPrepararPara("q1");
    /* FECHADO É FECHADO. Antes a caixa continuava na tela, vazia, com a
     * barra de título e um botão de "folha inteira" oferecendo expandir
     * um painel que não estava aberto. O rascunho fechado não ocupa
     * nada; quem o abre são os gatilhos, no fim da questão. */
    ok(api.$("rsCaixa").hidden === true,
       "R1b o rascunho fechado continua ocupando lugar na tela");
    ok(api.$("rsCorpo").hidden === true,
       "R1c o quadro abriu sozinho — o pedido era ficar fechado por padrao");
    /* (19.114.0) a entrada é UMA: o ✏️ da questão abre a barra do lápis, e o 📄 dela abre este quadro. O "rascunho"
     * do cabeçalho duplicava o caminho; fica escondido (e ainda abre o quadro, se algo o chamar). */
    ok(api.$("btnRsAbrir").hidden === true,
       "R1d (19.114.0) o 'rascunho' do cabecalho devia ficar escondido: a entrada e o ✏️ do lapis");
    /* "FOLHA INTEIRA" NÃO É MAIS UM GATILHO À PARTE — era um segundo
     * botão duplicando btnRsCheia, que já mora dentro do rascunho
     * aberto (ver tests/rascunho-painel.js, o bloco que abre normal e
     * alcança a tela cheia por dentro). */
    ok(api.$("btnRsAbrirCheia") === null,
       "R1d2 o gatilho duplicado 'folha inteira' continua no HTML");

    /* recolhido nao aceita risco: caso contrario um toque na tela por
     * baixo do quadro fechado desenharia sem ninguem ver */
    traco(api, [[10, 10], [40, 40]]);
    ok(riscos(api) === 0, "R1e desenhou com o quadro fechado");

    api.$("btnRsAbrir").onclick();
    ok(api.$("rsCorpo").hidden === false, "R1f o gatilho nao abriu o quadro");
    ok(api.$("rsCaixa").hidden === false, "R1f2 o painel nao apareceu");
    /* ABERTO, OS GATILHOS SOMEM: um botão "abrir rascunho" ao lado de um
     * rascunho aberto é um botão que não faz nada. */
    ok(api.$("btnRsAbrir").hidden === true,
       "R1g o gatilho continua na tela com o rascunho aberto");
    ok(/recolher/i.test(api.$("btnRsMin").textContent),
       "R1g2 aberto, o botao de dentro devia oferecer recolher: "
       + api.$("btnRsMin").textContent);
    traco(api, [[10, 10], [40, 40]]);
    ok(riscos(api) === 1, "R1h com o quadro aberto o traco nao entrou");
    api.$("btnRsMin").onclick();
    ok(api.$("rsCorpo").hidden === true, "R1i nao recolheu");
    ok(api.$("rsCaixa").hidden === true, "R1i2 o painel continuou na tela");
    ok(riscos(api) === 1, "R1j recolher APAGOU o desenho — recolher nao e limpar");
  }

  /* ---- R2: as quatro canetas pintam nas quatro cores ---- */
  {
    const { api } = rodar();
    api.rsIniciar(); api.rsPrepararPara("q1"); api.rsRecolher(false);
    const cv = api.$("rsTela");
    const cores = { preta: "#151515", azul: "#1a4fd6",
                    vermelha: "#d62828", verde: "#128a3a" };
    Object.keys(cores).forEach((nome) => {
      const b = api.rsFerramenta(nome);
      ok(!!b, "R2 falta a caneta " + nome);
      if (!b) return;
      b.onclick();
      ok(/rs-sel/.test(b.className || ""),
         "R2b a caneta " + nome + " nao se marca como escolhida");
      const antes = cv.getContext("2d").ops.length;
      traco(api, [[20, 20], [50, 50]]);
      const pintou = cv.getContext("2d").ops.slice(antes)
        .filter((o) => o[0] === "stroke");
      ok(pintou.length > 0, "R2c a caneta " + nome + " nao pintou nada na tela");
      /* cada repintura redesenha a folha inteira: o traco NOVO e o
       * ultimo de cada passada, e e ele que tem de sair na cor pedida */
      const ultima = pintou[pintou.length - 1];
      ok(ultima && ultima[1] === cores[nome],
         "R2d a caneta " + nome + " pintou de outra cor: "
         + JSON.stringify(ultima && ultima[1]));
    });
    ok(riscos(api) === 4, "R2e deviam ser 4 riscos, um por caneta");

    /* trocar de caneta nao repinta o que ja estava escrito */
    api.rsFerramenta("preta").onclick();
    const todas = cv.getContext("2d").ops.filter((o) => o[0] === "stroke")
      .slice(-4).map((o) => o[1]);
    ok(new Set(todas).size === 4,
       "R2f trocar de caneta reescreveu os tracos antigos na cor nova: "
       + JSON.stringify(todas));
  }

  /* ---- R3: borracha e desfazer ---- */
  {
    const { api } = rodar();
    api.rsIniciar(); api.rsPrepararPara("q1"); api.rsRecolher(false);
    traco(api, [[10, 10], [30, 30]]);
    traco(api, [[200, 200], [230, 230]]);
    ok(riscos(api) === 2, "R3 deviam existir 2 riscos");

    const bb = api.rsFerramenta("borracha");
    ok(!!bb, "R3b falta a borracha");
    bb.onclick();
    ok(/rs-sel/.test(bb.className || ""), "R3c a borracha nao mostra que esta ligada");
    /* encostar LONGE nao pode apagar nada */
    api.rsComecar({ clientX: 500, clientY: 400 }); api.rsSoltar();
    ok(riscos(api) === 2, "R3d a borracha apagou um risco em que nem encostou");
    /* encostar em cima do primeiro apaga so ele */
    api.rsComecar({ clientX: 12, clientY: 12 }); api.rsSoltar();
    ok(riscos(api) === 1, "R3e a borracha nao apagou o risco em que encostou");

    api.$("btnRsDesfazer").onclick();
    ok(riscos(api) === 2, "R3f desfazer nao trouxe de volta o que a borracha levou");

    /* ---- O TAMANHO DA BORRACHA ----
     * Um raio fixo servia mal aos dois usos reais: tirar um traco fino no
     * meio de uma conta pede precisao, e limpar meia folha pede area. Com
     * um so, o primeiro apaga o vizinho e o segundo vira vinte passadas. */
    const bFina = api.rsFerramenta("b_fina");
    const bGrossa = api.rsFerramenta("b_grossa");
    ok(!!bFina && !!bGrossa, "R3f2 faltam os tamanhos de borracha");
    if (bFina && bGrossa) {
      const raioFino = api.RS_BORRACHAS[0].raio;
      const raioGrosso = api.RS_BORRACHAS[api.RS_BORRACHAS.length - 1].raio;
      const meio = Math.round((raioFino + raioGrosso) / 2);

      api.rsFerramenta("preta").onclick();
      traco(api, [[300, 300], [302, 300]]);
      const antes = riscos(api);
      /* com a FINA escolhida, encostar a "meio" de distancia nao pega */
      bFina.onclick();
      api.rsApagarEm(302 + meio, 300);
      ok(riscos(api) === antes,
         "R3f3 a borracha fina apagou a " + meio + "px de distancia");
      /* com a GROSSA, a mesma distancia pega */
      bGrossa.onclick();
      api.rsApagarEm(302 + meio, 300);
      ok(riscos(api) === antes - 1,
         "R3f4 a borracha grossa nao alcancou a " + meio
         + "px — o tamanho escolhido nao esta valendo");
      /* escolher o tamanho LIGA a borracha: ninguem escolhe o tamanho de
       * uma ferramenta que nao vai usar em seguida */
      ok(/rs-sel/.test(bb.className || ""),
         "R3f5 escolher o tamanho nao ligou a borracha");
      /* a borracha grossa ja tirou o traco extra: a folha volta ao que
       * era antes deste bloco, e os testes seguintes continuam valendo */
      api.rsFerramenta("preta").onclick();
    }

    /* limpar tudo pergunta antes, e o "nao" tem de valer */
    api.rsFerramenta("preta").onclick();
    const l1 = api.rsLimpar();
    ok(api.uiPerguntando() === true,
       "R3g limpar tudo nao perguntou nada antes de apagar");
    api.uiModalResponder(false);
    await l1;
    ok(riscos(api) === 2, "R3g2 respondi NAO e limpou assim mesmo");
    const l2 = api.rsLimpar();
    api.uiModalResponder(true);
    await l2;
    ok(riscos(api) === 0, "R3h respondi SIM e nao limpou");
    api.$("btnRsDesfazer").onclick();
    ok(riscos(api) === 2,
       "R3i limpar tudo virou perda definitiva — o desfazer tem de alcancar");
  }

  /* ---- R4: o rascunho e DA questao, e so entra nela se eu mandar ---- */
  {
    const { api } = rodar();
    api.rsIniciar(); api.rsPrepararPara("q1"); api.rsRecolher(false);
    traco(api, [[10, 10], [40, 40]]);
    ok(/ainda n/i.test(api.$("rsAviso").textContent || ""),
       "R4 o aviso devia deixar claro que nada foi guardado ainda");
    ok(api.rsQuantosSalvos() === 0,
       "R4b guardou sozinho — o pedido era guardar so a pedido do usuario");

    api.$("btnRsSalvar").onclick();
    api.uiModalResponder(true);   /* dispensa o aviso de "guardado" */
    ok(api.rsQuantosSalvos() === 1, "R4c mandei salvar e nao salvou");
    ok(!!api.rsDaQuestao("q1"), "R4d o salvo nao ficou na questao q1");
    ok(/guardado/i.test(api.$("rsAviso").textContent || ""),
       "R4e depois de salvar o aviso continua dizendo que nao salvou");

    /* DESENHAR DEPOIS DE SALVO volta a valer como pendente.
     * Sem isto o segundo desenho parecia guardado, ninguem perguntava
     * nada na saida, e ele sumia — a perda mais silenciosa possivel:
     * a tela dizia "guardado". */
    traco(api, [[100, 100], [140, 140]]);
    ok(/ainda n/i.test(api.$("rsAviso").textContent || ""),
       "R4e2 desenhei depois de salvar e a tela continuou dizendo 'guardado'");
    ok(api.rsPrecisaPerguntar() === true,
       "R4e3 o desenho novo sairia sem ninguem perguntar nada");
    const sv = api.rsGuardarSeSair();
    const pv = api.uiPerguntando();
    if (pv) apertar(api, /^Guardar/);
    await sv;
    api.uiModalResponder(true);
    ok(pv === true, "R4e4 sair depois de desenhar de novo nao perguntou");
    ok((api.rsDaQuestao("q1") || { tracos: [] }).tracos.length === 2,
       "R4e5 o segundo desenho nao entrou no guardado");
    api.rsApagarEm(110, 110);
    api.$("btnRsSalvar").onclick();
    api.uiModalResponder(true);

    /* trocar de questao troca o papel */
    api.rsPrepararPara("q2");
    ok(riscos(api) === 0,
       "R4f o desenho da q1 apareceu por cima da q2");
    ok(api.rsDaQuestao("q2") === null, "R4g a q2 ganhou um rascunho que nao e dela");

    /* voltar a q1 traz o dela de volta, mas ainda fechado */
    api.rsPrepararPara("q1");
    ok(riscos(api) === 1, "R4h voltei a q1 e o rascunho guardado nao voltou");
    ok(api.$("rsCorpo").hidden === true,
       "R4i o quadro abriu sozinho ao voltar — pode entregar o esquema da resposta");

    /* apagar o guardado, com confirmacao */
    api.rsRecolher(false);
    ok(api.$("btnRsApagarSalvo").hidden === false,
       "R4j falta a saida para apagar o rascunho guardado");
    const a1 = api.rsApagarSalvo();
    ok(api.uiPerguntando() === true, "R4k apagar o guardado nao pediu confirmacao");
    api.uiModalResponder(false);
    await a1;
    ok(api.rsQuantosSalvos() === 1, "R4k2 respondi NAO e apagou o guardado");
    const a2 = api.rsApagarSalvo();
    api.uiModalResponder(true);
    await a2;
    ok(api.rsQuantosSalvos() === 0, "R4l respondi SIM e o guardado ficou");
  }

  /* ---- R5: sair com rabisco na tela pergunta antes ---- */
  {
    const { api, janela } = rodar();
    api.rsIniciar(); api.rsPrepararPara("q1"); api.rsRecolher(false);
    traco(api, [[10, 10], [40, 40]]);
    const s1 = api.rsGuardarSeSair();
    ok(api.uiPerguntando() === true,
       "R5 sair com desenho na tela nao perguntou nada — perder calado tambem e decidir por mim");
    /* Esc, toque fora e o voltar do celular respondem false: FECHAR A PERGUNTA NÃO É ESCOLHER */
    api.uiModalResponder(false);
    ok((await s1) === false, "R5a fechei a pergunta sem responder e a questao trocou mesmo assim");
    ok(api.rsQuantosSalvos() === 0 && riscos(api) === 1, "R5a2 fechar a pergunta mexeu no desenho");
    const s1b = api.rsGuardarSeSair();
    apertar(api, /^Ficar/);
    ok((await s1b) === false && riscos(api) === 1, "R5a3 escolhi ficar nesta questao e ela trocou");
    const s1c = api.rsGuardarSeSair();
    apertar(api, /^Seguir sem/);
    ok((await s1c) === true, "R5b0 escolhi seguir sem guardar e fiquei preso na questao");
    ok(api.rsQuantosSalvos() === 0, "R5b disse para nao guardar e guardou");

    /* sem espaço no aparelho: fica, com o desenho na tela */
    const L = janela.localStorage, por = L.setItem;
    L.setItem = function (k) { if (/rascunho/.test(k)) { const e = new Error("cota"); e.name = "QuotaExceededError"; throw e; } return por.apply(L, arguments); };
    const sf = api.rsGuardarSeSair();
    apertar(api, /^Guardar/);
    ok((await sf) === false, "R5c0 nao coube no aparelho e a questao trocou assim mesmo, com o desenho por guardar");
    L.setItem = por;
    api.uiModalResponder(true);   /* aviso de falta de espaço */
    ok(riscos(api) === 1, "R5c1 a gravacao recusada levou o desenho da tela");

    const s2 = api.rsGuardarSeSair();
    apertar(api, /^Guardar/);
    ok((await s2) === true, "R5c2 guardei e mesmo assim nao sai da questao");
    api.uiModalResponder(true);   /* aviso de guardado */
    ok(api.rsQuantosSalvos() === 1, "R5c disse para guardar e nao guardou");

    /* ja guardado: nao perguntar de novo a cada questao */
    /* NUNCA esperar por uma promessa que talvez nunca resolva: se ela
     * perguntar e ninguem responder, o teste TRAVA — e travado ele sai
     * calado, com codigo de sucesso. Descobri isto sabotando. */
    const s3 = api.rsGuardarSeSair();
    const p3 = api.uiPerguntando();
    if (p3) api.uiModalResponder(false);
    ok((await s3) === true && p3 === false, "R5d perguntou de novo (ou prendeu na questao) mesmo estando tudo guardado");

    /* quadro em branco tambem nao pergunta nada */
    api.rsPrepararPara("q9");
    const s4 = api.rsGuardarSeSair();
    const p4 = api.uiPerguntando();
    if (p4) api.uiModalResponder(false);
    ok((await s4) === true && p4 === false, "R5e perguntou sobre um quadro vazio (ou prendeu na questao)");
  }

  /* ---- R6: dentro da sessao de questoes ---- */
  {
    const { api } = rodar();
    api.matIniciar(); api.qsUiIniciar();
    const c6 = api.matChave("D", "T");
    api.matGravar(c6, "x", { disciplina: "D", topico: "T" });
    api.matAbrirEditor({ disciplina: "D", nome: "T" }, "ler");
    api.qsAplicar(api.qsLerResposta(
      "? CE :: FGV :: Primeira afirmacao da rodada.\n= C :: comentario um.\n"
      + "? CE :: FGV :: Segunda afirmacao da rodada.\n= E :: comentario dois.",
      { disciplina: "D", topico: "T", chave: c6 }).achados);
    ok(api.qsFiltrar({}).length === 2, "R6 as duas questoes nao entraram");
    api.qsUiResponderDoTopico();
    /* O RASCUNHO À MÃO, e não na cara. O painel fica fechado — quem
     * abre é o gatilho — mas o gatilho tem de estar visível assim que a
     * rodada começa, senão o rascunho não existe para quem não sabe
     * dele. */
    ok(api.$("btnRsAbrir").hidden === true && !!api.$("btnQsTinta"),
       "R6b (19.114.0) a sessao abre com o ✏️ do lapis (a entrada unica) e sem o 'rascunho' duplicado no cabecalho");
    ok(api.$("rsCaixa").hidden === true,
       "R6b2 o painel do rascunho abriu sozinho na sessao");
    ok(api.$("rsCorpo").hidden === true, "R6c o rascunho abriu expandido na sessao");

    api.rsRecolher(false);
    traco(api, [[10, 10], [40, 40]]);
    ok(riscos(api) === 1, "R6d nao consegui desenhar dentro da sessao");

    /* responder repinta a tela: o rascunho da questao NAO pode sumir */
    api.$("qsSessCorpo").querySelectorAll(".qs-op")[0].onclick();  /* seleciona */
    api.$("btnQsProxima").onclick();                                /* confirma (responde) */
    ok(riscos(api) === 1,
       "R6e responder apagou o rascunho que serviu para resolver a questao");

    /* fechar a pergunta sem responder: continua na mesma questão, com o desenho */
    const aqui = api.qsAtual().id;
    const p0 = api.$("btnQsProxima").onclick();
    api.uiModalResponder(false);
    await p0;
    await respirar();
    ok(api.qsAtual().id === aqui && riscos(api) === 1,
       "R6e2 fechei a pergunta (Esc, toque fora) e perdi o desenho: a questao trocou");

    /* passar para a proxima pergunta sobre guardar, e depois zera */
    const pr = api.$("btnQsProxima").onclick();
    ok(api.uiPerguntando() === true,
       "R6f virei a questao com rabisco na tela e ninguem me perguntou nada");
    apertar(api, /^Guardar/);
    await pr;
    await respirar();
    api.uiModalResponder(true);
    ok(api.rsQuantosSalvos() === 1,
       "R6f2 mandei guardar ao virar a questao e nao guardou");
    ok(riscos(api) === 0, "R6g o desenho da questao 1 seguiu para a questao 2");
  }

  /* ---- R7: O QUE NÃO FOI GUARDADO ESPERA A PESSOA VOLTAR ----
   * Quem segue sem guardar (ou fecha por um caminho que o navegador não deixa segurar) não perde o desenho: ele volta com a
   * questão, ainda por guardar, enquanto o app estiver aberto. */
  {
    const { api } = rodar();
    api.matIniciar(); api.qsUiIniciar();
    const banco = [1, 2, 3].map((k) => ({ id: "w" + k, enunciado: "Afirmação de teste " + k, tipo: "ce", gabarito: "C",
      opcoes: null, disciplina: "D", topico: "T", chave: api.matChave("D", "T") }));
    api.qsUiResponderAbrir(banco, "aba", "r7");
    await respirar();
    const seguinte = () => { api.qsAndar(1); api.qsUiPintarSessao(); };
    const marcada = () => /(^| )tn-tem( |$)/.test(api.$("btnQsTinta").className || "");
    seguinte();
    const meio = api.qsAtual().id;
    ok(!marcada(), "R7 a questao sem desenho apareceu marcada no lapis");
    api.rsRecolher(false);
    api.rsNotaNova(30, 30, "conta: 2 + 2", false);
    traco(api, [[10, 10], [40, 40]]);
    ok(riscos(api) === 2, "R7a o traco e a caixa de texto nao entraram no quadro: " + riscos(api));

    const volta = api.$("btnQsVoltar").onclick();
    apertar(api, /^Seguir sem/);
    await volta;
    ok(api.qsAtual().id !== meio && riscos(api) === 0, "R7c o desenho foi parar na questao anterior");
    seguinte();
    ok(api.qsAtual().id === meio && riscos(api) === 2,
       "R7d voltei a questao e o desenho que eu nao tinha guardado sumiu: " + riscos(api));
    ok(/ainda n/i.test(api.$("rsAviso").textContent || "") && api.rsQuantosSalvos() === 0,
       "R7e o desenho voltou como se estivesse guardado");
    ok(api.rsPrecisaPerguntar() === true, "R7f o desenho que voltou sairia sem pergunta na proxima");
    ok(marcada(), "R7g nada na tela diz que a questao tem desenho");
    ok(api.rsTextoAtual() === "conta: 2 + 2", "R7h a caixa de texto nao voltou inteira: " + api.rsTextoAtual());

    /* seguir sem guardar também não apaga: é não guardar */
    const pl = api.$("btnQsPular").onclick();
    apertar(api, /^Seguir sem/);
    await pl;
    await respirar();
    ok(api.qsAtual().id !== meio && riscos(api) === 0, "R7i pular sem guardar nao saiu da questao");

    /* fechar esta rodada (sem o navegador deixar perguntar) e fazer outra no meio */
    api.qsAndar(-1); api.qsUiPintarSessao();
    ok(api.qsAtual().id === meio && riscos(api) === 2, "R7i2 o desenho nao voltou depois de pular: " + riscos(api));
    api.$("dlgQsResponder")._ouv.cancel.forEach((f) => f({ cancelable: false, defaultPrevented: false, preventDefault() {} }));
    ok(api.uiPerguntando() === false, "R7b o navegador ja vai fechar a janela, e a pergunta abriu por cima de nada");
    api.$("dlgQsResponder").close();
    api.qsUiResponderAbrir(banco.map((q) => Object.assign({}, q, { id: "z" + q.id })), "aba", "outra");
    await respirar();
    ok(riscos(api) === 0, "R7j o desenho de uma rodada apareceu na outra");
    api.rsPrepararPara(meio);
    ok(riscos(api) === 2, "R7k outra rodada no meio apagou o desenho por guardar");

    /* guardado, deixa de esperar: volta como guardado, e o desenho feito por cima dele volta inteiro */
    api.rsSalvarNaQuestao(); api.uiModalResponder(true);
    api.rsPrepararPara("zw1"); api.rsPrepararPara(meio);
    ok(riscos(api) === 2 && api.rsPrecisaPerguntar() === false, "R7l o guardado voltou como se faltasse guardar");
    api.rsRecolher(false);
    traco(api, [[100, 100], [140, 140]]);
    api.rsPrepararPara("zw1"); api.rsPrepararPara(meio);
    ok(riscos(api) === 3 && api.rsPrecisaPerguntar() === true,
       "R7m o risco feito por cima do guardado nao voltou: " + riscos(api));
    ok((api.rsDaQuestao(meio) || { tracos: [] }).tracos.length === 1, "R7n o guardado mudou sem ninguem mandar guardar");
  }

  /* ---- R8: SAIR COM RABISCO PERGUNTA, POR QUALQUER CAMINHO (19.338.0) ----
   * A pergunta existe desde a 9.12, e o README a promete, mas só "próxima", "pular" e "Fechar" passavam por ela: por
   * "◀ anterior" ou pelo Esc o desenho saía da tela calado. Caminho novo que tire a questão da tela entra nesta lista. */
  {
    const { api } = rodar();
    api.matIniciar(); api.edIniciar(); api.qsUiIniciar();
    const dlg = api.$("dlgQsResponder");
    const achar = (el, escrito) => {
      for (const f of Array.from((el && el.children) || [])) {
        if (/^button$/i.test(f.tagName || "") && escrito.test(f.textContent || "")) return f;
        const dentro = achar(f, escrito);
        if (dentro) return dentro;
      }
      return null;
    };
    const evento = (mais) => Object.assign({ cancelable: true, defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; }, stopPropagation() {} }, mais);
    let ultimo = null;
    /* sem "return" nos cliques: o botão devolve a promessa da pergunta, e esperar por ela aqui seria esperar a própria resposta */
    const andou = (daqui) => !dlg.open || api.qsAtual().id !== daqui;
    const caminhos = {
      "próxima": { antes: () => { api.qsResponder("C"); api.qsUiPintarSessao(); }, sair: () => { api.$("btnQsProxima").onclick(); } },
      "pular": { sair: () => { api.$("btnQsPular").onclick(); } },
      "anterior": { sair: () => { api.$("btnQsVoltar").onclick(); } },
      "ir para": { sair: () => { api.$("btnQsIr").onclick(); api.$("txtLivreCampo").value = "1"; api.$("btnTxtLivreOk").onclick(); } },
      "só as que errei": { sair: () => { api.$("btnQsSoFalhas").onclick(); } },
      /* o sorteio pode devolver a mesma questão: o que prova que embaralhou é o registro */
      "embaralhar": { sair: () => { achar(api.$("qsSessCorpo"), /^embaralhar/i).onclick(); },
        saiu: () => /restantes embaralhadas/.test(api.registroTexto()) },
      "criar mais questões": { sair: () => { api.$("btnQsCriarDaSessao").onclick(); } },
      "encerrar agora": { sair: async () => {
        api.$("btnQsEncerrar").onclick(); await respirar();
        api.uiModalResponder(true); await respirar();
        api.uiModalResponder(true); } },
      "fechar": { sair: () => { api.$("btnQsX").onclick(); } },
      "Esc": { sair: () => { ultimo = evento({ key: "Escape", target: { tagName: "BODY" } }); api.docDisparar("keydown", ultimo);
        if (!ultimo.defaultPrevented) dlg.close(); } },
      "voltar do celular": { sair: () => { ultimo = evento(); dlg._ouv.cancel.forEach((f) => f(ultimo)); if (!ultimo.defaultPrevented) dlg.close(); } },
    };
    let k = 0;
    const abrir = async (c) => {
      const r = "r8x" + (k++);
      api.qsUiResponderAbrir([1, 2, 3, 4, 5].map((i) => ({ id: r + i, enunciado: "Afirmação " + r + i, tipo: "ce", gabarito: "C",
        opcoes: null, disciplina: "D", topico: "T", chave: api.matChave("D", "T") })), "aba", r);
      await respirar();
      api.qsResponder("E"); api.qsAndar(2); api.qsUiPintarSessao();   /* a 1ª errada; na tela, a 3ª */
      if (c.antes) c.antes();
      return api.qsAtual().id;
    };
    const sobreODesenho = () => api.uiPerguntando() && /rascunho/i.test(api.$("uiModalMsg").textContent || "");
    for (const nome of Object.keys(caminhos)) {
      const c = caminhos[nome];
      const saiu = c.saiu || andou;
      let daqui = await abrir(c);
      await c.sair(); await respirar();
      ok(!sobreODesenho() && saiu(daqui), "R8 (" + nome + ") sem desenho nenhum, perguntou do rascunho ou nao saiu da questao");
      if (api.uiPerguntando()) api.uiModalResponder(false);
      if (dlg.open) dlg.close();

      api.limparRegistro && api.limparRegistro();
      daqui = await abrir(c);
      api.rsRecolher(false); traco(api, [[10, 10], [40, 40]]); api.rsRecolher(true);
      await c.sair(); await respirar();
      ok(sobreODesenho(), "R8a (" + nome + ") o desenho por guardar saiu da tela sem pergunta");
      if (!sobreODesenho()) { if (api.uiPerguntando()) api.uiModalResponder(false); if (dlg.open) dlg.close(); continue; }
      apertar(api, /^Ficar nesta/); await respirar();
      ok(dlg.open && api.qsAtual().id === daqui && riscos(api) === 1, "R8b (" + nome + ") escolhi ficar, e a questao (ou o desenho) saiu da tela");

      await c.sair(); await respirar();
      apertar(api, /^Guardar e/); await respirar();
      ok(saiu(daqui) && !!api.rsDaQuestao(daqui), "R8c (" + nome + ") mandei guardar e seguir: nao guardou ou nao saiu");
      ok(!sobreODesenho() && /Rascunho guardado/.test(api.$("toast").textContent || ""),
         "R8d (" + nome + ") o aviso de guardado ficou como janela, atras do que abriu depois");
      if (api.uiPerguntando()) api.uiModalResponder(false);
      if (dlg.open) dlg.close();
    }

    /* desligar o filtro não tira a questão da tela: não pergunta */
    await abrir({});
    api.$("btnQsSoFalhas").onclick();
    const errada = api.qsAtual().id;
    api.rsRecolher(false); traco(api, [[10, 10], [40, 40]]); api.rsRecolher(true);
    api.$("btnQsSoFalhas").onclick();
    ok(!sobreODesenho() && api.qsAtual().id === errada && !api.qsFiltroFalhasLigado(), "R8e desligar o filtro perguntou do rascunho sem sair da questao");

    /* o quadro aberto (ou na folha inteira) é a camada de cima: o primeiro Esc fecha só ele */
    const cancelar = () => { ultimo = evento(); dlg._ouv.cancel.forEach((f) => f(ultimo)); return ultimo.defaultPrevented; };
    api.rsRecolher(false);
    ok(cancelar() && !sobreODesenho() && dlg.open && !api.rsAberto(), "R8f com o quadro aberto, o Esc perguntou em vez de so fechar o quadro");
    api.rsRecolher(false); api.rsCheiaTrocar(true);
    ok(cancelar() && !sobreODesenho() && dlg.open && !dlg.classList.contains("rs-cheia"), "R8g na folha inteira, o Esc perguntou em vez de voltar a questao");
  }

  falhas.quantas = n;
  return falhas;
}

module.exports = { testes };

if (require.main === module) {
  const { comVigia } = require("./vigia.js");
  comVigia(Promise.resolve(testes()), "rascunho", 60000).then((r) => {
    const f = r;
    f.forEach((m) => console.log("  FALHA  " + m));
    console.log(f.length ? `\nrascunho: ${f.length} FALHA(S)\n`
      : `\nrascunho: o papel de lado ok (${f.quantas} verificacoes)\n`);
    process.exit(f.length ? 1 : 0);
  });
}
