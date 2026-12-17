/* =====================================================================
 * A CITAÇÃO DO COMENTÁRIO LEVA À LEI CERTA
 *
 * O DEFEITO, relatado assim: "o botão ⚖ consultar a lei abre por padrão
 * a primeira lei vinculada ao tópico, sem saber qual lei o gabarito
 * comentado está citando". Num tópico servido por duas — despesa pública
 * é a 4.320 E a LRF — isso acerta metade das vezes, e erra calado. Quem
 * lê confere um artigo que existe, vê que bate com alguma coisa, e leva
 * para a prova uma regra que não é a que caiu.
 *
 * O QUE PRECISA SER VERDADE:
 * 1. A citação é achada com a LEI junto, venha ela depois ("art. 5º da
 *    CF/88") ou antes ("LC 101/2000, art. 1º").
 * 2. O endereço interno não interrompe a leitura: "§ 1º", ", IV", a
 *    alínea com e sem parêntese.
 * 3. Mas "art. 20, o prazo é de 30 dias" NÃO tem alínea — o link não
 *    pode engolir palavra de português.
 * 4. Casar com a biblioteca devolve null quando há dúvida. Abrir a lei
 *    errada em silêncio é pior do que não abrir nada.
 * 5. Desenhar os links não muda UMA LETRA do comentário.
 * 6. Nada de innerHTML: o comentário vem de IA ou de colagem.
 * 7. Com duas leis no tópico, o ⚖ PERGUNTA em vez de escolher.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };

  const DISC = "Direito Financeiro";
  const TOP = "Despesa pública";

  /* Uma biblioteca com as quatro leis que o usuário de fato tem: a
   * Constituição, a 4.320, a LRF e o CTN. Duas delas servem o MESMO
   * tópico — é essa a situação que o defeito exige. */
  const montarBiblioteca = (api, quantasNoTopico) => {
    const ch = api.matChave(DISC, TOP);
    api.leiGuardar({
      id: "lei_cf", nome: "Constituição Federal de 1988", apelido: "CF/88",
      especie: "Constituição", numero: "",
      texto: "Art. 156-A. Lei complementar instituirá o IBS.\nArt. 167. São vedados:",
    });
    api.leiGuardar({
      id: "lei_4320", nome: "Lei 4.320/1964", apelido: "",
      especie: "Lei", numero: "4.320",
      texto: "Art. 12. A despesa será classificada nas seguintes categorias.\nArt. 35. Pertencem ao exercício financeiro.",
    });
    api.leiGuardar({
      id: "lei_lc101", nome: "LC 101/2000", apelido: "LRF",
      especie: "Lei Complementar", numero: "101",
      texto: "Art. 1º. Esta Lei Complementar estabelece normas de finanças públicas.",
    });
    api.leiGuardar({
      id: "lei_ctn", nome: "Lei 5.172/1966", apelido: "CTN",
      especie: "Lei", numero: "5.172",
      texto: "Art. 113. A obrigação tributária é principal ou acessória.",
    });
    api.leiLigar("lei_4320", ch);
    if (quantasNoTopico > 1) api.leiLigar("lei_lc101", ch);
    return ch;
  };

  /* ==============================================================
   * L1-L4: A CITAÇÃO SABE DE QUAL LEI ESTÁ FALANDO
   * ============================================================== */
  {
    const { api } = rodar();
    const um = (txt) => api.leiCitacoesNoTexto(txt)[0] || { num: "", rotulo: "", texto: "" };

    ok(um("nos termos do art. 5º da CF/88").rotulo === "CF/88",
       "L1 a lei que vem DEPOIS do artigo é capturada");
    ok(um("LC 101/2000, art. 1º").rotulo === "LC 101/2000",
       "L2 a lei que vem ANTES do artigo é capturada");
    ok(um("art. 156-A, § 1º, IV, da CF/88").rotulo === "CF/88",
       "L3 § e inciso não interrompem a leitura do rótulo");
    ok(um("art. 150, VI, a, da CF").rotulo === "CF",
       "L4 alínea SEM parêntese não interrompe a leitura do rótulo");
    /* O CASO REAL relatado, com print: um comentário gerado por IA
     * escreveu "parágrafo 4" por extenso em vez de "§ 4º" — só o símbolo
     * tinha padrão próprio, então o laço parava no artigo, "da CF" nunca
     * era alcançado, e a citação virava "ambígua" apesar de a lei estar
     * escrita ali do lado. */
    ok(um("cláusulas pétreas (art. 60, parágrafo 4, IV, da CF)").rotulo === "CF",
       "L4a 'parágrafo 4' por extenso interrompe a leitura do rótulo: "
       + JSON.stringify(um("cláusulas pétreas (art. 60, parágrafo 4, IV, da CF)")));
    /* sem acento, exatamente como o comentário real veio */
    ok(um("art. 60, paragrafo 4, IV, da CF").rotulo === "CF",
       "L4b 'paragrafo' sem acento também precisa funcionar: "
       + JSON.stringify(um("art. 60, paragrafo 4, IV, da CF")));
    ok(um("art. 5º, parágrafo único, da CF").rotulo === "CF",
       "L4c 'parágrafo único' não pode ter regredido com o padrão novo");

    /* A SABOTAGEM QUE ESTA REGRA EXIGE. Aceitar "vírgula + letra" como
     * alínea faria o link cobrir o ", o" de um artigo definido. O que
     * separa os dois é o que vem depois: alínea é seguida de pontuação,
     * artigo definido é seguido de palavra. */
    ok(um("art. 20, o prazo é de 30 dias").texto === "art. 20",
       "L5 ', o' de artigo definido não é engolido como alínea · veio: "
       + JSON.stringify(um("art. 20, o prazo é de 30 dias").texto));
    ok(um("o art. 20 é claro").rotulo === "",
       "L6 citação sem lei nomeada não inventa lei");
    ok(um("art. 5º e o art. 6º").rotulo === "",
       "L7 'e o' não é lido como nome de lei");

    const duas = api.leiCitacoesNoTexto("art. 1º da LC 101/2000 e art. 35 da Lei 4.320");
    ok(duas.length === 2 && duas[0].rotulo === "LC 101/2000"
       && duas[1].rotulo === "Lei 4.320",
       "L8 duas citações de leis diferentes na mesma frase");
    ok(duas.length === 2 && duas[0].fim <= duas[1].ini,
       "L9 os trechos não se sobrepõem");
    const t9 = "veja o art. 5º da CF/88, que trata";
    const c9 = um(t9);
    ok(t9.slice(c9.ini, c9.fim) === c9.texto,
       "L10 ini/fim apontam exatamente para o trecho devolvido");
  }

  /* ==============================================================
   * L11-L16: CASAR COM A BIBLIOTECA, E DUVIDAR QUANDO É O CASO
   * ============================================================== */
  {
    const { api } = rodar();
    montarBiblioteca(api, 2);
    const ls = api.leisLista();
    const idDe = (r) => (api.leiCasarRotulo(r, ls) || {}).id || null;

    ok(idDe("CF/88") === "lei_cf", "L11 CF/88 casa pela espécie Constituição");
    ok(idDe("Constituição Federal") === "lei_cf", "L12 CF por extenso casa igual");
    ok(idDe("Lei nº 4.320/64") === "lei_4320", "L13 lei casa pelo número, com ponto");
    ok(idDe("Lei 4320") === "lei_4320", "L14 e sem ponto");
    ok(idDe("LC 101/2000") === "lei_lc101", "L15 LC casa pelo número");
    ok(idDe("CTN") === "lei_ctn", "L16 sigla casa pelo APELIDO, não pelo nome");
    ok(idDe("LRF") === "lei_lc101", "L17 apelido da LRF");

    /* A DÚVIDA É O CASO IMPORTANTE. */
    ok(api.leiCasarRotulo("Lei 9.999/99", ls) === null,
       "L18 lei que não está na biblioteca devolve null");
    ok(api.leiCasarRotulo("XPTO", ls) === null,
       "L19 sigla desconhecida devolve null");

    /* espécie desempata: LC 101 não é Lei 101 */
    api.leiGuardar({ id: "lei_x", nome: "Lei 101/1990", apelido: "",
                     especie: "Lei", numero: "101", texto: "Art. 1º. Teste." });
    const ls2 = api.leisLista();
    ok((api.leiCasarRotulo("LC 101", ls2) || {}).id === "lei_lc101",
       "L20 a espécie desempata a favor da LC");
    ok((api.leiCasarRotulo("Lei 101", ls2) || {}).id === "lei_x",
       "L21 e a favor da Lei ordinária");
  }

  /* ==============================================================
   * L22-L26: PARA ONDE O LINK APONTA
   * ============================================================== */
  {
    const { api } = rodar();
    const ch = montarBiblioteca(api, 2);
    const ls = api.leisLista();
    const dt = api.leisDoTopico(ch);
    const cit = (txt) => api.leiCitacoesNoTexto(txt)[0];

    const a1 = api.qsUiLeiAlvo(cit("art. 1º da LC 101/2000"), ls, dt);
    ok(a1.lei && a1.lei.id === "lei_lc101" && a1.ligada === true,
       "L22 lei nomeada e ligada ao tópico: abre nela");

    const a2 = api.qsUiLeiAlvo(cit("art. 113 do CTN"), ls, dt);
    ok(a2.lei && a2.lei.id === "lei_ctn" && a2.ligada === false,
       "L23 lei nomeada mas NÃO ligada: abre mesmo assim, e diz que não está ligada");

    const a3 = api.qsUiLeiAlvo(cit("art. 5º da Lei 9.999/99"), ls, dt);
    ok(a3.lei === null && a3.motivo === "desconhecida",
       "L24 lei nomeada que não existe: não abre nada, oferece vincular");

    const a4 = api.qsUiLeiAlvo(cit("o art. 12 é claro"), ls, dt);
    ok(a4.lei === null && a4.motivo === "ambigua",
       "L25 sem lei nomeada e com DUAS no tópico: pergunta, não chuta");
  }
  {
    /* a mesma citação, com UMA lei só no tópico, resolve sozinha —
     * perguntar aqui seria burocracia */
    const { api } = rodar();
    const ch = montarBiblioteca(api, 1);
    const cit = api.leiCitacoesNoTexto("o art. 12 é claro")[0];
    const a = api.qsUiLeiAlvo(cit, api.leisLista(), api.leisDoTopico(ch));
    ok(a.lei && a.lei.id === "lei_4320",
       "L26 sem lei nomeada e com UMA no tópico: abre nela sem perguntar");
  }

  /* ==============================================================
   * L27-L31: O COMENTÁRIO DESENHADO
   * ============================================================== */
  {
    const { api } = rodar();
    montarBiblioteca(api, 2);
    const COM = "O gabarito é C. Nos termos do art. 156-A, § 1º, IV, da CF/88, "
      + "o IBS é de competência compartilhada. Veja também o art. 35 da Lei 4.320 "
      + "e, por fim, o art. 99 desta lei.";
    const q = { disciplina: DISC, topico: TOP, comentario: COM };
    const el = api.document.createElement("div");
    api.qsUiComentario(el, q);

    /* A INVARIANTE QUE VALE POR TODAS: linkar não pode reescrever o
     * comentário. Se um caractere se perde entre os trechos, o texto que
     * a pessoa lê deixou de ser o que a IA escreveu. */
    ok(el.textContent === COM,
       "L27 o comentário desenhado é EXATAMENTE o comentário original");

    /* filtra pela CLASSE, e não por tagName: o nome da tag no simulador
     * é detalhe dele, e um teste que depende disso cobra o simulador em
     * vez de cobrar o aplicativo */
    const filhos = Array.from(el.children || []);
    const botoes = filhos.filter((c) =>
      c && String(c.className || "").indexOf("qs-lei-link") >= 0);
    ok(botoes.length === 3,
       "L28 três citações viram três botões · vieram " + botoes.length);
    ok(botoes.every((b) => (b.className || "").indexOf("qs-lei-link") >= 0),
       "L29 todo trecho clicável carrega a classe qs-lei-link");

    /* O ESTADO É VISÍVEL ANTES DO TOQUE: o art. 99 não nomeia lei e o
     * tópico tem duas — esse não pode parecer que já sabe o caminho. */
    const semAlvo = botoes.filter((b) => (b.className || "").indexOf("qs-lei-link-sem") >= 0);
    ok(semAlvo.length === 1,
       "L30 o link sem lei resolvida se anuncia diferente · vieram " + semAlvo.length);

    ok(!el.innerHTML,
       "L31 o comentário não passa por innerHTML");
  }
  {
    /* o caso comum em Português e Informática: comentário sem citação
     * nenhuma continua sendo texto puro, sem nada em volta */
    const { api } = rodar();
    const el = api.document.createElement("div");
    const txt = "A crase é obrigatória antes de palavra feminina definida.";
    api.qsUiComentario(el, { disciplina: "Português", topico: "Crase", comentario: txt });
    ok(el.textContent === txt, "L32 comentário sem citação fica intacto");
    ok(Array.from(el.children || []).length === 0,
       "L33 comentário sem citação não cria botão nenhum");
  }

  /* ==============================================================
   * L34-L37: O ⚖ PERGUNTA EM VEZ DE CHUTAR
   * ============================================================== */
  {
    const { api } = rodar();
    montarBiblioteca(api, 2);
    const q = { disciplina: DISC, topico: TOP, comentario: "" };
    const caixa = api.document.createElement("div");
    const bt = api.document.createElement("button");
    caixa.append(bt);

    const menu = api.qsUiLeiEscolher(bt, q, null);
    ok(!!menu && menu.hidden === false, "L34 o menu de escolher a lei abre");
    const itens = Array.from((menu && menu.children) || [])
      .filter((c) => c && String(c.className || "").indexOf("qs-fer-rot") < 0);
    /* duas leis do tópico + "usar uma lei já guardada" + "colar nova" */
    ok(itens.length === 4,
       "L35 uma opção por lei do tópico, mais vincular e colar · vieram " + itens.length);
    ok(itens.some((b) => String(b.textContent || "").indexOf("LC 101/2000") >= 0)
       && itens.some((b) => String(b.textContent || "").indexOf("Lei 4.320") >= 0),
       "L36 as duas leis do tópico aparecem pelo nome");
    ok(itens.some((b) => b.id === "btnQsLeiNova"),
       "L37 dá para incluir lei nova sem sair da questão");

    /* o mesmo toque fecha: senão o botão vira um interruptor que só liga */
    const segundo = api.qsUiLeiEscolher(bt, q, null);
    ok(segundo === null && menu.hidden === true,
       "L38 tocar de novo fecha o menu");
  }

  /* ==============================================================
   * L39-L41: ABRE A LEI ESCOLHIDA, E NÃO "A PRIMEIRA"
   *
   * O SALTO ATÉ O ARTIGO NÃO É TESTÁVEL AQUI, e dizer isso é melhor do
   * que fingir. leiIrArtigo procura "#leiArt_35", um id criado em tempo
   * de desenho; o simulador só resolve os ids que existem no
   * index.html, então ele devolve false para QUALQUER artigo. Uma
   * asserção de "achou" passaria ou falharia por causa do simulador, e
   * não do aplicativo — que é a definição de asserção vazia.
   *
   * O que ESTE arquivo tem de provar é outra coisa, e é a que o defeito
   * pede: que a lei aberta seja a ESCOLHIDA. Por isso as duas leis do
   * mesmo tópico são abertas uma após a outra — se o código voltasse a
   * pegar "a primeira da fila", uma das duas quebraria.
   * ============================================================== */
  {
    const { api } = rodar();
    montarBiblioteca(api, 2);

    api.leiAbrirNoArtigo(DISC, TOP, "lei_4320", "35");
    ok(String(api.$("leiTitulo").textContent || "") === "Lei 4.320/1964",
       "L39 abre a lei pedida · veio: " + api.$("leiTitulo").textContent);
    ok(api.leiModoAtual() === "ler",
       "L40 abre para LER: no meio da prova o que se quer é conferir a letra");

    api.leiAbrirNoArtigo(DISC, TOP, "lei_lc101", "1");
    ok(String(api.$("leiTitulo").textContent || "") === "LC 101/2000",
       "L41 e abre a OUTRA quando é a outra que a questão cita · veio: "
       + api.$("leiTitulo").textContent);
  }

  /* ==============================================================
   * L42-L44: A NOTA DO ARTIGO AJUDA A RECONHECER A CITAÇÃO
   *
   * "Art. 156-A" não diz nada de cabeça a quem não decorou a lei — a
   * nota é o gancho curto ("isenção na exportação") que aparece na
   * dica do link quando a lei já está resolvida, e como segunda linha
   * de cada opção quando o tópico tem mais de uma lei e é preciso
   * escolher.
   * ============================================================== */
  {
    const { api } = rodar();
    const ch = montarBiblioteca(api, 1);          /* só a 4.320 no tópico */
    api.leiNotaGuardar("lei_4320", "35", "prazo do exercício financeiro");

    const q = { disciplina: DISC, topico: TOP,
      comentario: "conforme o art. 35 da lei orçamentária" };
    const el = api.document.createElement("div");
    api.qsUiComentario(el, q);
    const link = (el.children || []).find((c) =>
      String(c.className || "").indexOf("qs-lei-link") >= 0);
    ok(!!link, "L42-pre o comentário não gerou o link da citação");
    ok(link && /prazo do exercício financeiro/.test(link.title || ""),
       "L42 a nota não apareceu na dica do link resolvido: "
       + (link && link.title));

    /* SEM NOTA, a dica continua exatamente como já era — nada de
     * "· undefined" nem separador solto. */
    const semNota = api.leiCitacoesNoTexto("art. 12 da lei orçamentária")[0];
    ok(semNota && !/·\s*$/.test(
         api.qsUiLeiLink(semNota, q, api.leisLista(), api.leisDoTopico(ch)).title || ""),
       "L43 sem nota, a dica ficou com separador sobrando no final");
  }
  {
    const { api } = rodar();
    montarBiblioteca(api, 2);                      /* 4.320 E LRF no tópico */
    api.leiNotaGuardar("lei_4320", "35", "prazo do exercício financeiro");

    const cit = api.leiCitacoesNoTexto("art. 35")[0];
    const q = { disciplina: DISC, topico: TOP, comentario: "" };
    const bt = api.document.createElement("button");
    api.document.createElement("div").append(bt);
    const menu = api.qsUiLeiEscolher(bt, q, cit);
    const itens = Array.from((menu && menu.children) || []);
    const da4320 = itens.find((b) =>
      String(b.textContent || "").indexOf("Lei 4.320") >= 0);
    ok(da4320 && /prazo do exercício financeiro/.test(da4320.textContent || ""),
       "L44 a nota do art. 35 não apareceu na opção da lei que o tem: "
       + (da4320 && da4320.textContent));
    const daLrf = itens.find((b) =>
      String(b.textContent || "").indexOf("LC 101") >= 0);
    ok(daLrf && !/prazo do exercício financeiro/.test(daLrf.textContent || ""),
       "L44a a nota vazou para a lei que NÃO tem art. 35 marcado assim: "
       + (daLrf && daLrf.textContent));
  }

  /* ==============================================================
   * L45: O ADCT NÃO É UMA LEI À PARTE — RESOLVE DIRETO PARA A
   * CONSTITUIÇÃO, IGUAL "CF"/"CRFB"
   *
   * O CASO REAL, relatado com print (duas vezes): um comentário citava
   * "art. 130, § 1º, do ADCT". Antes, "ADCT" não batia com nenhum
   * apelido guardado, e o app oferecia "colar uma lei nova" — o usuário
   * tentou, e ficou sem entender por que uma "Lei 4.320" continuava
   * aparecendo (era só o exemplo do texto de ajuda, mas parecia que o
   * app estava de fato ligando a coisa errada). O ADCT é publicado
   * DENTRO do texto da própria Constituição de 1988 — não é uma lei
   * numerada à parte — e por isso passa a ser reconhecido do mesmo jeito
   * que "CF"/"CRFB" já eram: abre direto, sem perguntar nada.
   * ============================================================== */
  {
    const { api } = rodar();
    montarBiblioteca(api, 2);         /* CF (id lei_cf) está entre elas */
    api.leiLigar("lei_cf", api.matChave(DISC, TOP));
    const cit = api.leiCitacoesNoTexto("art. 130, § 1º, do ADCT")[0];
    ok(cit && cit.rotulo === "ADCT",
       "L45-pre a citação não capturou 'ADCT' como rótulo: "
       + JSON.stringify(cit));

    const alvo = api.qsUiLeiAlvo(cit, api.leisLista(),
      api.leisDoTopico(api.matChave(DISC, TOP)));
    ok(alvo && alvo.lei && alvo.lei.id === "lei_cf",
       "L45 'ADCT' não resolveu direto para a Constituição já guardada: "
       + JSON.stringify(alvo));
  }

  /* ==============================================================
   * L46-L48: OUTRA LEI, DE VERDADE DESCONHECIDA — O TÓPICO JÁ TEM
   * OUTRAS, E O MENÚ AS OFERECE PRIMEIRO EM VEZ DE PULAR PARA "VINCULAR"
   *
   * Sigla que não é ADCT nem bate com nenhum apelido guardado — o caso
   * geral que a correção acima NÃO cobre: aqui não há resposta óbvia, e
   * o app tem de perguntar, não decidir sozinho.
   * ============================================================== */
  {
    const { api } = rodar();
    montarBiblioteca(api, 2);         /* 4.320 e LRF ligados; CTN, não */
    const cit = api.leiCitacoesNoTexto("art. 12 da XPTO")[0];
    ok(cit && cit.rotulo === "XPTO",
       "L46-pre a citação não capturou 'XPTO' como rótulo: "
       + JSON.stringify(cit));

    const q = { disciplina: DISC, topico: TOP, comentario: "" };
    const bt = api.document.createElement("button");
    api.document.createElement("div").append(bt);
    api.qsUiLeiIr(cit, q, bt);

    const menu = api.$("qsLeiMenu");
    ok(!!menu && menu.hidden === false,
       "L46 uma citação de lei desconhecida, com o tópico já tendo leis "
       + "ligadas, não abriu o menu de escolher — foi direto para vincular");
    ok(/XPTO/.test((menu && menu.textContent) || ""),
       "L47 o menu não diz qual nome não foi reconhecido: "
       + (menu && menu.textContent));
    const itens = Array.from((menu && menu.children) || []);
    ok(itens.some((b) => String(b.textContent || "").indexOf("Lei 4.320") >= 0)
       && itens.some((b) => String(b.textContent || "").indexOf("LC 101") >= 0),
       "L47a as leis já ligadas ao tópico não apareceram como opção");
    ok(itens.some((b) => b.id === "btnQsLeiVincular")
       && itens.some((b) => b.id === "btnQsLeiNova"),
       "L48 vincular uma já guardada / colar nova sumiram do menu único");
  }

  /* ==============================================================
   * L49: O MENU NÃO EXTRAPOLA A TELA
   *
   * O CASO REAL, relatado com print: o botão que abre o menu fica perto
   * do rodapé fixo da questão (comentário comprido, pouco espaço
   * embaixo) — "sempre abrir para baixo" empurrava "usar uma lei já
   * guardada" e "+ colar uma lei nova" para fora da janela, sem
   * nenhuma rolagem para alcançá-las.
   * ============================================================== */
  {
    const { api } = rodar();
    montarBiblioteca(api, 2);
    const q = { disciplina: DISC, topico: TOP, comentario: "" };
    const bt = api.document.createElement("button");
    api.document.createElement("div").append(bt);
    /* botão perto do fim da janela: pouco espaço embaixo, de propósito */
    bt.getBoundingClientRect = () => ({
      top: 600, bottom: 620, left: 20, right: 60, width: 40, height: 20,
    });

    const menu = api.qsUiLeiEscolher(bt, q, null);
    ok(!!menu, "L49-pre o menu não abriu");
    const top = parseFloat(menu.style.top) || 0;
    const bottom = parseFloat(menu.style.bottom) || 0;
    /* virou para cima (bottom, não top) OU ganhou um teto de altura que
     * cabe no espaço restante — o que não pode acontecer é abrir para
     * baixo SEM limite, como antes */
    const virouParaCima = menu.style.top === "auto" && bottom > 0;
    const ganhouTeto = !!menu.style.maxHeight;
    ok(virouParaCima || ganhouTeto,
       "L49 o menu perto do rodapé não virou para cima nem ganhou teto "
       + "de altura — extrapola a tela do mesmo jeito relatado: "
       + JSON.stringify({ top: menu.style.top, bottom: menu.style.bottom,
           maxHeight: menu.style.maxHeight }));
  }

  /* ==============================================================
   * L50: A LEI GUARDADA COMO "CF 88" — SEM "CONSTITUIÇÃO" ESCRITO E
   * SEM APELIDO PREENCHIDO — TAMBÉM CASA
   *
   * O CASO REAL, relatado com print: "art. 195, §7º da Constituição
   * Federal" e "art. 195, V da Constituição Federal" apareciam como
   * "não está na sua biblioteca", mesmo com a Constituição guardada.
   * A causa: a lei tinha sido colada com nome "CF 88" — sem a palavra
   * "constituição" em nome ou espécie, e sem o campo apelido
   * preenchido (ninguém enche um campo separado quando o nome já diz
   * tudo). O filtro de "constituicao" em leiCasarRotulo só reconhecia
   * "constitui" no nome/espécie OU cf/crfb no apelido — as duas portas
   * fechadas para essa lei.
   * ============================================================== */
  {
    const { api } = rodar();
    const ch = api.matChave(DISC, TOP);
    api.leiGuardar({
      id: "lei_cf88", nome: "CF 88", apelido: "", especie: "",
      texto: "Art. 195. A seguridade social será financiada...\n"
        + "§ 7º São isentas de contribuição para a seguridade social "
        + "as entidades beneficentes de assistência social.",
    });
    api.leiLigar("lei_cf88", ch);

    const achado = api.leiCasarRotulo("Constituição Federal", api.leisLista());
    ok(achado && achado.id === "lei_cf88",
       "L50 uma lei guardada como \"CF 88\" (sem \"constitui\" no nome/"
       + "espécie e sem apelido) não casou com a citação \"Constituição "
       + "Federal\": " + JSON.stringify(achado));

    /* o mesmo, pelo caminho real: citação dentro de um comentário */
    const cit = api.leiCitacoesNoTexto(
      "nos termos do art. 195, § 7º, da Constituição Federal")[0];
    const alvo = api.qsUiLeiAlvo(cit, api.leisLista(), api.leisDoTopico(ch));
    ok(alvo && alvo.lei && alvo.lei.id === "lei_cf88",
       "L50b o comentário citando \"Constituição Federal\" não achou a "
       + "lei \"CF 88\" pelo caminho da tela: " + JSON.stringify(alvo));
  }

  /* ==============================================================
   * L51-L56: "CTN" NÃO ESTÁ NA BIBLIOTECA — MAS ESTÁ
   *
   * O CASO REAL, com print: a lei estava guardada como "Lei 5.172/1966 -
   * Código Tributário Nacional" e a citação "art. 77 do CTN" caía em
   * "não está na sua biblioteca". A sigla só casava pelo campo
   * "apelido", que nada no aplicativo preenche. Dois consertos: a sigla
   * se reconhece pelas iniciais do título, e quando não dá, a pessoa
   * vincula à força — a escolha vira apelido da lei.
   * ============================================================== */
  {
    const { api } = rodar();
    api.leiGuardar({ id: "lei_ctn_x", nome: "Lei 5.172/1966 - Código Tributário Nacional",
      especie: "Lei", numero: "5.172", texto: "Art. 77. As taxas cobradas..." });
    api.leiGuardar({ id: "lei_lrf_x", nome: "LC 101/2000 - Lei de Responsabilidade Fiscal",
      especie: "Lei Complementar", numero: "101", texto: "Art. 1º. Esta Lei..." });
    const ls = api.leisLista();
    const idDe = (r) => (api.leiCasarRotulo(r, ls) || {}).id || null;

    ok(idDe("CTN") === "lei_ctn_x",
       "L51 'CTN' nao casou com 'Lei 5.172/1966 - Codigo Tributario Nacional' "
       + "guardada sem apelido — o caso do print");
    ok(idDe("Código Tributário Nacional") === "lei_ctn_x",
       "L51a o nome por extenso tambem devia casar: " + idDe("Código Tributário Nacional"));
    ok(idDe("LRF") === "lei_lrf_x",
       "L51b 'LRF' nao casou com 'Lei de Responsabilidade Fiscal': " + idDe("LRF"));
    ok(api.leiSiglasDoNome("Lei 5.172/1966 - Código Tributário Nacional").indexOf("CTN") >= 0
       && api.leiSiglasDoNome("Lei 5.172/1966 - Código Tributário Nacional").indexOf("LCTN") >= 0,
       "L51c as iniciais do nome saem com e sem a palavra 'Lei'");

    /* NÃO CHUTA: sigla que ninguém tem, e palavra solta que acharia tudo */
    ok(idDe("XPTO") === null, "L52 sigla sem dono casou com alguma lei");
    ok(idDe("Lei") === null, "L52a a palavra solta 'Lei' casou — acharia todas");

    /* DÚVIDA CONTINUA SENDO null: duas leis com as mesmas iniciais */
    api.leiGuardar({ id: "lei_ctn_y", nome: "Outra - Código Tributário Nacional (versão)",
      especie: "Lei", numero: "1", texto: "Art. 1º. x" });
    ok(api.leiCasarRotulo("CTN", api.leisLista()) === null,
       "L53 duas leis com as iniciais CTN: devia ser duvida (null), abriu uma "
       + "calado");
    /* E O APELIDO EXPLÍCITO DESEMPATA — é a escolha da pessoa */
    ok(api.leiApelidoAdicionar("lei_ctn_x", "ctn") === true,
       "L53a nao acrescentou o apelido");
    ok((api.leiCasarRotulo("CTN", api.leisLista()) || {}).id === "lei_ctn_x",
       "L53b o apelido explicito nao ganhou da sugestao do nome");
    ok(api.leiApelidoAdicionar("lei_ctn_x", "CTN") === false,
       "L53c acrescentar de novo devia ser no-op");
    ok(api.leiApelidoAdicionar("lei_ctn_x", "art. 5º da lei acima") === false
       && api.leiApelidoAdicionar("lei_ctn_x", "X") === false,
       "L53d um rotulo que nao parece sigla virou apelido");
  }
  {
    /* O MENU: "vincular à força" com o marcador */
    const { api } = rodar();
    const ch = api.matChave(DISC, TOP);
    api.leiGuardar({ id: "lei_a1", nome: "Lei 5.172/1966", especie: "Lei",
      numero: "5.172", texto: "Art. 77. As taxas." });
    api.leiGuardar({ id: "lei_a2", nome: "Lei 4.320/1964", especie: "Lei",
      numero: "4.320", texto: "Art. 12. A despesa." });
    api.leiLigar("lei_a1", ch); api.leiLigar("lei_a2", ch);
    const q = { disciplina: DISC, topico: TOP, comentario: "" };
    const cit = api.leiCitacoesNoTexto("art. 77 do CTN")[0];
    ok(api.qsUiLeiAlvo(cit, api.leisLista(), api.leisDoTopico(ch)).lei === null,
       "L54-pre o cenario devia ter 'CTN' desconhecida (nome sem o titulo)");

    const bt = api.document.createElement("button");
    api.document.createElement("div").append(bt);
    const menu = api.qsUiLeiEscolher(bt, q, cit);
    const caixa = menu.querySelectorAll("input")[0];
    ok(!!caixa && caixa.checked === true,
       "L54 falta o marcador de lembrar a sigla, ou ele nasceu desmarcado");

    /* marcado: escolher a lei vira apelido, e a citação seguinte abre direto */
    const opcao = Array.from(menu.children || []).find((b) =>
      String(b.textContent || "").indexOf("5.172") >= 0 && b.title);
    ok(!!opcao, "L54a nao achei a opcao da lei 5.172 no menu");
    opcao.onclick();
    ok(/CTN/.test(api.leiDe("lei_a1").apelido || ""),
       "L55 escolher a lei com o marcador ligado nao gravou 'CTN' como apelido: "
       + JSON.stringify(api.leiDe("lei_a1").apelido));
    ok((api.qsUiLeiAlvo(cit, api.leisLista(), api.leisDoTopico(ch)).lei || {}).id === "lei_a1",
       "L55a depois de vincular, a mesma citacao ainda nao resolve sozinha");

    /* desmarcado: consulta avulsa, nada é lembrado */
    api.leiGuardar({ id: "lei_a2", apelido: "" });
    const cit2 = api.leiCitacoesNoTexto("art. 12 do ZZZ")[0];
    api.qsFerFechar();
    const menu2 = api.qsUiLeiEscolher(bt, q, cit2);
    menu2.querySelectorAll("input")[0].checked = false;
    Array.from(menu2.children || []).find((b) =>
      String(b.textContent || "").indexOf("4.320") >= 0 && b.title).onclick();
    ok(!/ZZZ/.test(api.leiDe("lei_a2").apelido || ""),
       "L56 com o marcador DESLIGADO a sigla foi lembrada mesmo assim");

    /* citação SEM sigla nomeada: não há o que lembrar, não há marcador */
    api.qsFerFechar();
    const menu3 = api.qsUiLeiEscolher(bt, q, api.leiCitacoesNoTexto("o art. 12 e claro")[0]);
    /* (v18.50.0) a caixa "lembrar: este trecho é desta lei" (qsLeiLembrarVinc) é outra coisa e aparece aqui */
    ok(Array.from(menu3.querySelectorAll("input")).filter((i) => i.id !== "qsLeiLembrarVinc").length === 0,
       "L56a o marcador apareceu numa citacao que nao nomeou sigla nenhuma");
  }
  {
    /* A JANELA DE VINCULAR UMA LEI JÁ GUARDADA, aberta por uma sigla */
    const { api } = rodar();
    const ch = api.matChave(DISC, TOP);
    api.matIniciar(); api.leiIniciar();
    api.matGravar(ch, "Resumo.", { disciplina: DISC, topico: TOP });
    api.leiGuardar({ id: "lei_b1", nome: "Lei 8.666/1993", especie: "Lei",
      numero: "8.666", texto: "Art. 1º. Normas gerais." });
    api.leiGuardar({ id: "lei_b2", nome: "Lei 4.320/1964", especie: "Lei",
      numero: "4.320", texto: "Art. 12. A despesa." });
    api.leiLigar("lei_b2", ch);
    api.leiAbrir(DISC, TOP);
    api.leiVincularAbrir("LICIT");
    ok(api.$("leiVincLembrar").hidden === false
       && /LICIT/.test(api.$("leiVincLembrar").textContent || ""),
       "L57 a janela nao avisa que a sigla vai ser lembrada");
    const bts = api.$("leiVincCx").querySelectorAll("button");
    ok(bts.length === 1, "L57a devia ter 1 lei para vincular · " + bts.length);
    bts[0].onclick();
    ok(/LICIT/.test(api.leiDe("lei_b1").apelido || ""),
       "L57b vincular por esta janela nao gravou a sigla como apelido");

    /* aberta SEM sigla (o botão comum do leitor), nada é lembrado nem avisado */
    api.leiGuardar({ id: "lei_b1", apelido: "" });
    api.leiAbrir(DISC, TOP, "lei_b2");
    api.leiDesligar("lei_b1", ch);
    api.leiVincularAbrir();
    ok(api.$("leiVincLembrar").hidden === true,
       "L57c a janela aberta sem sigla ainda mostra o aviso de lembrar");
    api.$("leiVincCx").querySelectorAll("button")[0].onclick();
    ok(!(api.leiDe("lei_b1").apelido || ""),
       "L57d vincular sem sigla gravou um apelido do nada");

    /* (19.81.0) A BUSCA NA JANELA: nome, sigla, número sem ponto e tópico; filtro e Enter */
    api.leiGuardar({ id: "lei_b3", nome: "Código Tributário Nacional", especie: "Lei", numero: "5.172", apelido: "CTN", texto: "Art. 1º. x.\nArt. 2º. y." });
    api.leiDesligar("lei_b1", ch);
    api.leiVincularAbrir();
    const nomesVis = () => Array.from(api.$("leiVincCx").querySelectorAll(".lei-vinc-nome")).map((x) => x.textContent);
    ok(!!api.$("leiVincBusca") && api.$("leiVincCx").querySelectorAll("button").length === 2, "L58 a janela tem a busca e lista as 2 leis que dá para ligar");
    const busca = api.$("leiVincBusca");
    busca.value = "4320"; busca.oninput();
    ok(nomesVis().length === 0 || nomesVis().every((n) => /4\.320/.test(n)), "L58b '4320' acha a 4.320 sem o ponto (aqui ela já está ligada, então não aparece)");
    busca.value = "ctn"; busca.oninput();
    ok(nomesVis().length === 1 && /Código Tributário Nacional/.test(nomesVis()[0]), "L58c a sigla acha a lei: " + nomesVis().join("|"));
    busca.value = "licitacoes 8666"; busca.oninput();
    ok(nomesVis().length === 0, "L58d todas as palavras precisam casar");
    busca.value = "8666"; busca.oninput();
    ok(nomesVis().length === 1 && /8\.666/.test(nomesVis()[0]) && !!api.$("leiVincCx").querySelector("mark"), "L58e o número sem ponto acha a 8.666 e o trecho fica em destaque");
    busca.value = "xyzzy"; busca.oninput();
    ok(/Nenhuma lei com “xyzzy”|No law matching/.test(api.$("leiVincCx").textContent), "L58f sem resultado, a janela diz o que fazer: " + api.$("leiVincCx").textContent);
    busca.value = "8666"; busca.oninput();
    let evitou = false;
    busca.onkeydown({ key: "Enter", preventDefault: () => { evitou = true; } });
    ok(evitou && (api.leiDe("lei_b1").topicos || []).length > 0, "L58g Enter com um só resultado liga a lei");
    const L = [{ nome: "B lei", topicos: ["x›a", "x›b"], texto: "Art. 1. a" }, { nome: "A lei", topicos: [], texto: "Art. 1. a\nArt. 2. b\nArt. 3. c" }];
    ok(api.leiVincFiltrar(L, [], { q: "", grupo: "todas", ordem: "az" })[0].nome === "A lei" && api.leiVincFiltrar(L, [], { q: "", grupo: "todas", ordem: "uso" })[0].nome === "B lei"
      && api.leiVincNorm("Lei 4.320/1964 — Orçamento") === "lei 4320/1964 — orcamento", "L58h ordem por uso ou A–Z; a busca ignora acento e o ponto do número");
  }
  /* ==============================================================
   * L59-L63: DUAS LEIS "CONSTITUCIONAIS" NA BIBLIOTECA
   *
   * O CASO REAL, segundo print: com a "CF/88" marcada para lembrar, o
   * link continuava sem lei. Havia mais de uma lei casando com o
   * rótulo — o ramo da Constituição contava as duas, dava dúvida, e
   * IGNORAVA o apelido que o marcador acabara de gravar. Consertos: o
   * apelido explícito vale em qualquer ramo; sem apelido, "CF" fica com
   * a que se apresenta como federal; e cada tentativa que não abre
   * deixa no registro o MOTIVO (nenhuma casou, ou quais deram dúvida).
   * ============================================================== */
  {
    const { api } = rodar();
    api.leiGuardar({ id: "lei_cf", nome: "CONSTITUIÇÃO DA REPÚBLICA FEDERATIVA DO BRASIL DE 1988",
      especie: "Constituição", texto: "Art. 145. As taxas." });
    api.leiGuardar({ id: "lei_cepe", nome: "Constituição do Estado de Pernambuco",
      especie: "Constituição", texto: "Art. 1º. Estado." });
    const ls = api.leisLista();
    const idDe = (r) => (api.leiCasarRotulo(r, ls) || {}).id || null;

    ok(idDe("CF/88") === "lei_cf",
       "L59 com a estadual na biblioteca, 'CF/88' devia ficar com a federal: "
       + idDe("CF/88"));
    ok(idDe("Constituição Federal") === "lei_cf" && idDe("CRFB") === "lei_cf",
       "L59a as outras formas da federal tambem");
    /* (19.286.0) com UMA estadual na biblioteca, "Constituição Estadual" é ela (a citação diz "estadual"); nunca a federal */
    ok((api.leiCasarRotulo("Constituição Estadual", ls) || {}).id === "lei_cepe",
       "L59b 'Constituição Estadual' nao pode ser adivinhada como a federal "
       + "— com as duas presentes e sem apelido, e duvida");
    ok(api.leiCandidatosDoRotulo("CF/88", ls).length >= 1,
       "L59c leiCandidatosDoRotulo devia devolver a lista");
  }
  {
    /* duas leis que se apresentam como federais (a CF guardada duas
     * vezes): o nome não desempata — o apelido que a pessoa mandou
     * lembrar é quem desempata */
    const { api } = rodar();
    api.leiGuardar({ id: "cf_a", nome: "CF 88", especie: "Constituição", texto: "Art. 145. A." });
    api.leiGuardar({ id: "cf_b", nome: "CF/88 texto compilado", especie: "Constituição", texto: "Art. 145. B." });
    const ls = () => api.leisLista();
    ok(api.leiCasarRotulo("CF/88", ls()) === null,
       "L60-pre com duas copias da CF, 'CF/88' devia dar duvida");
    ok(api.leiCandidatosDoRotulo("CF/88", ls()).length === 2,
       "L60 os candidatos devem ser as duas copias");
    ok(api.leiApelidoAdicionar("cf_b", "CF/88") === true, "L61 nao gravou o apelido");
    ok((api.leiCasarRotulo("CF/88", ls()) || {}).id === "cf_b",
       "L61a o apelido gravado pelo marcador nao desempatou o ramo da "
       + "Constituicao — o defeito do print");
    /* e o apelido gravado por 'CF/88' é o mesmo que a citação 'CF 88' escreve? nao: outro rotulo */
    ok(api.leiApelidoChave("CF/88") === "cf88",
       "L61b a chave do apelido mudou: " + api.leiApelidoChave("CF/88"));
  }
  {
    /* O REGISTRO: tentativa que não abriu deixa rastro com o motivo */
    const { api } = rodar();
    const ch = api.matChave(DISC, TOP);
    api.leiGuardar({ id: "cf_a", nome: "CF 88", especie: "Constituição", texto: "Art. 145. A." });
    api.leiGuardar({ id: "cf_b", nome: "CF/88 texto compilado", especie: "Constituição", texto: "Art. 145. B." });
    api.leiLigar("cf_a", ch); api.leiLigar("cf_b", ch);
    const q = { disciplina: DISC, topico: TOP, comentario: "" };
    const cit = api.leiCitacoesNoTexto("art. 145, § 2º, da CF/88")[0];
    const bt = api.document.createElement("button");
    api.document.createElement("div").append(bt);
    api.qsUiLeiIr(cit, q, bt);
    const reg1 = api.registroTexto();
    ok(/citação não resolvida/.test(reg1) && /CF\/88/.test(reg1),
       "L62 a tentativa que nao abriu nao deixou rastro no registro");
    ok(/2 leis casam/.test(reg1) && /CF 88/.test(reg1),
       "L62a o registro nao diz POR QUE (2 leis casam) nem quais: "
       + reg1.slice(-300));

    /* sem nenhuma candidata: o motivo é outro */
    api.qsFerFechar();
    const cit2 = api.leiCitacoesNoTexto("art. 5º da LGT")[0];
    api.qsUiLeiIr(cit2, q, bt);
    ok(/nenhuma lei da biblioteca casa com "LGT"/.test(api.registroTexto()),
       "L62b o motivo 'nenhuma casou' nao foi registrado");

    /* marcou para lembrar mas continua sem resolver: FICA DITO */
    api.qsFerFechar();
    api.qsUiLeiIr(cit, q, bt);
    const menu = api.$("qsLeiMenu");
    Array.from(menu.children || []).find((b) => b.title
      && String(b.textContent || "").indexOf("CF 88") >= 0).onclick();
    ok((api.leiCasarRotulo("CF/88", api.leisLista()) || {}).id === "cf_a",
       "L63 escolher pelo menu com o marcador nao resolveu a CF/88");
  }
  {
    /* DESFAZER UM VÍNCULO ERRADO: o campo em "fonte e data" */
    const { api } = rodar();
    api.matIniciar(); api.leiIniciar();
    api.matGravar(api.matChave(DISC, TOP), "R.", { disciplina: DISC, topico: TOP });
    api.leiGuardar({ id: "lei_c1", nome: "Lei 5.172/1966", especie: "Lei",
      numero: "5.172", apelido: "CTN LRF", texto: "Art. 1º. x" });
    api.leiLigar("lei_c1", api.matChave(DISC, TOP));
    api.leiAbrir(DISC, TOP, "lei_c1");
    api.leiProcAbrir();
    /* (19.284.0) as siglas são etiquetas, cada uma com o ✕ */
    const chips = () => Array.from(api.$("leiProcChamLista").children).filter((x) => /lei-cham-chip/.test(x.className) && !/sugerida/.test(x.className)).map((x) => x.textContent.replace("✕", ""));
    ok(chips().join(",") === "CTN,LRF",
       "L58 o campo de siglas nao mostra o apelido guardado: " + chips().join(","));
    api.$("btnLeiProcChamTirar_1").onclick();
    api.leiProcSalvar();
    ok(api.leiDe("lei_c1").apelido === "CTN",
       "L58a apagar uma sigla do campo nao a desfez: " + api.leiDe("lei_c1").apelido);
  }
  /* ---- (19.81.0) IDENTIFICAR A LEI LOGO DEPOIS DE CRIAR ---- */
  {
    const { api } = rodar();
    api.matIniciar(); api.leiIniciar();
    api.matGravar(api.matChave(DISC, TOP), "R.", { disciplina: DISC, topico: TOP });
    const LRF = ["LEI COMPLEMENTAR Nº 101, DE 4 DE MAIO DE 2000", "Art. 1º Esta Lei Complementar estabelece normas.",
      "Art. 2º x. (Redação dada pela Lei Complementar nº 131, de 2009)", "Art. 3º y. (Incluído pela Lei Complementar nº 178, de 2021)",
      "Art. 4º z. (Vide Lei nº 9.000, de 1995)", "Art. 5º w. (Redação dada pela Lei Complementar nº 173, de 2020)"].join("\n");
    api.leiGuardar({ id: "lei_n1", nome: "LC 101/2000", especie: "Lei Complementar", numero: "101", texto: LRF });
    const sg = api.leiProcSugestoes(api.leiDe("lei_n1"));
    ok(/LC 178\/2021/.test(sg.versao) && sg.apelido === "LRF" && /^\d{4}-\d{2}-\d{2}$/.test(sg.data) && !sg.ente, "LN1 sugestões da LRF: a alteração mais recente (LC 178/2021) e a sigla LRF: " + JSON.stringify(sg));
    ok(api.leiAbreviarNorma("Lei nº 14.133, de 1º de abril de 2021") === "Lei 14.133/2021" && api.leiAbreviarNorma("Emenda Constitucional nº 132, de 2023") === "EC 132/2023", "LN2 a norma citada vira a forma curta");
    const mun = api.leiProcSugestoes({ nome: "LC 15/2009", texto: "MUNICÍPIO DE CARUARU\nLEI COMPLEMENTAR Nº 15\nArt. 1º x." });
    ok(mun.ente === "Caruaru" && !mun.apelido, "LN3 lei municipal: a cidade vem do cabeçalho: " + JSON.stringify(mun));
    api.leiLigar("lei_n1", api.matChave(DISC, TOP));
    api.leiAbrir(DISC, TOP, "lei_n1");
    ok(api.leiProcAbrirNova() === true && api.$("leiProcNovaAviso").hidden === false && /Lei criada: LC 101\/2000/.test(api.$("leiProcNovaAviso").textContent)
      && /LRF/.test(api.$("leiProcCham_0").textContent) && /lei-proc-sug/.test(api.$("leiProcCham_0").className) && /LC 178\/2021/.test(api.$("leiProcVersao").value) && /lei-proc-sug/.test(api.$("leiProcVersao").className), "LN4 a janela abre com o aviso e as sugestões marcadas");
    ok(!api.leiDe("lei_n1").apelido && !api.leiDe("lei_n1").versao, "LN5 nada é gravado antes de 'guardar'");
    api.leiProcSalvar();
    ok(api.leiDe("lei_n1").apelido === "LRF" && /LC 178\/2021/.test(api.leiDe("lei_n1").versao) && !!api.leiDe("lei_n1").consultadaEm, "LN6 'guardar' grava a sigla, a versão e a data");
    api.leiProcAbrir();
    ok(api.$("leiProcNovaAviso").hidden === true && !/lei-proc-sug/.test(api.$("leiProcVersao").className), "LN7 aberta pelo menu, sem o aviso nem as marcas");
  }

  /* =================================================================
   * CH (19.284.0): SIGLAS E NOMES POPULARES; A RESOLUÇÃO QUE ALTERA OUTRA
   *
   * O caso real (14/12/2026): o campo "apelido" era uma linha separada por espaço — "LEI DE LICITAÇÕES" virava três
   * siglas e a janela reabria "Resolução, CGIBS, 13, de, 2026" a cada vez. E a Resolução CGIBS 13/2026, lida do PDF,
   * não dizia que altera o art. 617 da Resolução CGIBS 6 (a introdução partida em duas linhas, e a espécie
   * "Resolução" que o app não sabia ler como lei alterada).
   * ================================================================= */
  {
    const { api } = rodar();
    const M = (ap, l) => api.leiChamadasDoApelido(ap, l).join(" | ");
    const casos = [
      ["RESOLUÇÃO CGIBS 13 DE 2026", { nome: "Resolução CGIBS 13/2026", numero: "13" }, ""],
      ["LEI DE LICITAÇÕES", { nome: "Lei 14.133/2021 Lei de Licitações", numero: "14133" }, "Lei de Licitações"],
      ["CTM CARUARU CTM DE CARUARU CÓDIGO TRIBUTÁRIO MUNICIPAL DE CARUARU", { nome: "LC 015/2009 - Código Tributário Municipal de Caruaru", ente: "Caruaru", numero: "015" }, "CTM | Código Tributário Municipal de Caruaru"],
      ["4320 LEI DE CONTABILIDADE PÚBLICA", { nome: "Lei 4.320/1964 - Lei de Contabilidade Pública", numero: "4320" }, "Lei de Contabilidade Pública"],
      ["Lei de Ação Popular, Lei 4717", { nome: "Lei 4.717/1965 Lei de Ação Popular", numero: "4.717" }, "Lei de Ação Popular"],
      ["LC 214 LEI COMPLEMENTAR 214 LC214 LC 214 2025", { nome: "Lei Complementar 214/2025 -", numero: "214" }, ""],
      ["CTN CÓDIGO TRIBUTÁRIO NACIONAL", { nome: "Lei 5.172/1966 - Código Tributário Nacional", numero: "5172" }, "CTN | Código Tributário Nacional"],
      ["LEI MUNICIPAL 7516 2026 DE CARUARU PE", { nome: "Lei 7.516/2026 - Lei Notificação adm Caruaru", ente: "Caruaru", numero: "7516" }, ""],
      ["CGIBS 6", { nome: "Resolução CGIBS 6/2026", numero: "6" }, ""],
      ["CF88", { nome: "Constituição Federal de 1988" }, "CF88"],
    ];
    casos.forEach(([ap, l, esp], i) => ok(M(ap, l) === esp, "CH1." + i + " o campo antigo «" + ap + "» virou «" + M(ap, l) + "», e não «" + esp + "»"));
    ok(api.leiChamadasDoTexto("CTN, Lei de Licitações; LRF").join("|") === "CTN|Lei de Licitações|LRF"
      && api.leiChamadasDoTexto("Lei de Licitações").join("|") === "Lei de Licitações", "CH1b o que se escreve: espaço não separa");
  }
  {
    /* CH2: o conserto das leis guardadas, uma vez */
    const { api } = rodar();
    api.matIniciar(); api.leiIniciar();
    const tudo = {
      lei_a: { id: "lei_a", nome: "Lei 14.133/2021 Lei de Licitações", apelido: "LEI DE LICITAÇÕES", especie: "Lei", numero: "14133", ano: "2021", texto: "Art. 1º x." },
      lei_r: { id: "lei_r", nome: "Resolução CGIBS 13/2026", apelido: "RESOLUÇÃO CGIBS 13 DE 2026", especie: "", numero: "13", ano: "2026", texto: "Art. 1º x." },
      lei_c: { id: "lei_c", nome: "Lei 5.172/1966 - Código Tributário Nacional", apelido: "CTN", especie: "Lei", numero: "5172", ano: "1966", texto: "Art. 1º x." },
    };
    api.leisGravarTudo(tudo);
    const n = api.leisMigrarChamadas();
    const a = api.leiDe("lei_a"), r = api.leiDe("lei_r"), c = api.leiDe("lei_c");
    ok(n === 2 && a.chamadas.join("|") === "Lei de Licitações" && a.apelido === "" && r.chamadas.length === 0 && r.apelido === "" && r.especie === "Resolução"
      && api.leiChamadasDe(c).join("|") === "CTN" && c.apelido === "CTN", "CH2 o conserto: " + n + " · " + JSON.stringify([a.chamadas, a.apelido, r.chamadas, r.apelido, r.especie, api.leiChamadasDe(c)]));
    ok(api.leisMigrarChamadas() === 0, "CH2a rodar de novo não muda nada");
    ok(/Siglas de 2 lei/.test(api.$("toast").textContent || ""), "CH2b sem o aviso do conserto: " + api.$("toast").textContent);
    ok(/siglas e nomes das leis organizados/.test(api.loja.getItem("eac_registro") || ""), "CH2c o conserto não ficou no registro");
  }
  {
    /* CH3–CH4: gravar e casar */
    const { api } = rodar();
    api.matIniciar(); api.leiIniciar();
    api.leiGuardar({ id: "lei_l", nome: "Lei 14.133/2021", especie: "Lei", numero: "14133", ano: "2021", apelido: "NLLC", texto: "Art. 1º x." });
    ok(api.leiDe("lei_l").chamadas.join("|") === "NLLC" && api.leiDe("lei_l").apelido === "NLLC", "CH3 gravar só o apelido (código antigo) não fez a lista");
    api.leiGuardar({ id: "lei_l", chamadas: ["NLLC", "Lei de Licitações", "de", "2021"] });
    ok(api.leiDe("lei_l").chamadas.join("|") === "NLLC|Lei de Licitações" && api.leiDe("lei_l").apelido === "NLLC", "CH3a a lista: o nome inteiro fica, o apelido só com a sigla: " + JSON.stringify(api.leiDe("lei_l")));
    api.leiApelidoAdicionar("lei_l", "LLC");
    ok(api.leiDe("lei_l").chamadas.join("|") === "NLLC|Lei de Licitações|LLC", "CH3b vincular à força apagou o nome popular: " + api.leiDe("lei_l").chamadas.join("|"));
    const cs = api.leiCandidatosDoRotulo("Lei de Licitações", api.leisLista());
    ok(cs.length === 1 && cs[0].id === "lei_l" && api.leiCandidatosDoRotulo("lei de licitacoes", api.leisLista()).length === 1, "CH4 a citação pelo nome popular não achou a lei");
    ok(api.leiCandidatosDoRotulo("LLC", api.leisLista()).length === 1, "CH4a a sigla continua casando");
  }
  {
    /* CH5–CH7: a janela "De onde veio esta lei" */
    const { api } = rodar();
    api.matIniciar(); api.leiIniciar();
    api.matGravar(api.matChave(DISC, TOP), "R.", { disciplina: DISC, topico: TOP });
    api.leiGuardar({ id: "lei_ctn", nome: "Lei 5.172/1966 - Código Tributário Nacional", especie: "Lei", numero: "5172", ano: "1966",
      chamadas: ["CTN", "Lei Tributária"], texto: "Denominado Código Tributário Nacional pelo art. 7º do Ato Complementar nº 36, de 13.3.1967\nArt. 1º x." });
    api.leiLigar("lei_ctn", api.matChave(DISC, TOP));
    api.leiAbrir(DISC, TOP, "lei_ctn");
    api.leiProcAbrir();
    const chips = () => Array.from(api.$("leiProcChamLista").children).filter((x) => /lei-cham-chip/.test(x.className) && !/sugerida/.test(x.className)).map((x) => x.textContent.replace("✕", ""));
    ok(chips().join("|") === "CTN|Lei Tributária", "CH5 as etiquetas: " + chips().join("|"));
    ok(api.$("leiProcChamAuto").hidden === false && /Já reconhecida.*Lei 5\.172\/1966/.test(api.$("leiProcChamAuto").textContent) && !/LCTN/.test(api.$("leiProcChamAuto").textContent), "CH5a o que o app já reconhece: " + api.$("leiProcChamAuto").textContent);
    const sug = api.$("btnLeiProcChamSug_0");
    ok(sug && sug.textContent === "+ Código Tributário Nacional", "CH5b o nome do título não foi sugerido: " + (sug && sug.textContent));
    sug.onclick();
    ok(chips().join("|") === "CTN|Lei Tributária|Código Tributário Nacional", "CH5c tocar na sugestão não a incluiu");
    api.$("btnLeiProcChamTirar_1").onclick();
    api.$("leiProcApelido").value = "LRF, Lei de Responsabilidade; 1966, de";
    ok(api.leiProcChamIncluir() === 2 && /Não incluído: 1966, de/.test(api.$("toast").textContent), "CH5d o que se escreve vira etiqueta (e o que não é nome é avisado): " + api.$("toast").textContent);
    api.leiProcSalvar();
    const l = api.leiDe("lei_ctn");
    ok(l.chamadas.join("|") === "CTN|Código Tributário Nacional|LRF|Lei de Responsabilidade" && l.apelido === "CTN LRF", "CH6 guardar: " + JSON.stringify([l.chamadas, l.apelido]));
    /* CH7: "não sugerir de novo" fica guardado */
    api.leiGuardar({ id: "lei_ctn", chamadas: ["CTN"] });
    api.leiProcAbrir();
    api.$("btnLeiProcChamNao_0").onclick();
    api.leiProcSalvar();
    api.leiProcAbrir();
    const sugs = Array.from(api.$("leiProcChamLista").children).filter((x) => /sugerida/.test(x.className)).map((x) => x.textContent);
    ok(!sugs.some((x) => /Código Tributário Nacional/.test(x)), "CH7 a sugestão recusada voltou: " + sugs.join("|"));
    ok((api.leiDe("lei_ctn").chamadasNao || []).indexOf("Código Tributário Nacional") >= 0, "CH7a a recusa não foi guardada");
  }
  {
    /* CH8–CH11 (e UP1–UP6): a Resolução CGIBS 13/2026 como vem do PDF (uma linha por linha da página, em branco entre elas) */
    const { api } = rodar();
    api.matIniciar(); api.leiIniciar();
    ok(api.leiCamposDoNome("Resolução CGIBS 13/2026").especie === "Resolução" && api.leiOrgaoDoNome("Resolução CGIBS 13/2026") === "CGIBS", "CH8 a espécie e o órgão da resolução");
    const R13 = ["COMITÊ GESTOR DO IMPOSTO SOBRE BENS E SERVIÇOS – CGIBS", "CONSELHO SUPERIOR", "RESOLUÇÃO CGIBS Nº 13, DE 22 DE JULHO DE 2026",
      "Altera o Regulamenta o Imposto sobre Bens e Serviços", "(IBS) e dá outras providências.",
      "O COMITÊ GESTOR DO IMPOSTO SOBRE BENS E SERVIÇOS, no uso das suas", "atribuições legais, considerando o disposto no inciso I do art. 156-B da Constituição Federal,",
      "bem como a competência conferida pelas Leis Complementares nº 214, de 16 de janeiro de", "2025, e nº 227, de 13 de janeiro de 2026;", "RESOLVE:",
      "Art. 1º O art. 617 do Regulamento do Imposto sobre Bens e Serviços (IBS), divulgado pela", "Resolução CGIBS nº 6, de 30 de abril de 2026, passa a vigorar com a seguinte redação:",
      "“Art. 617. Este Regulamento entra em vigor e produz efeitos na data da sua", "publicação, exceto:",
      "I - em relação ao Capítulo I do Título II do Livro I e à exigência de emissão de", "documento fiscal de que trata o art. 112, que produzirão efeitos a partir do 1º dia",
      "do quarto mês subsequente ao de sua publicação, ressalvado o disposto no inciso", "IV deste artigo;",
      "II - em relação aos arts. 245 a 250, 252 a 258, 515, 525 e 526, que produzirão", "efeitos a partir de 1º de janeiro de 2027;",
      "IV – em relação às pessoas físicas a que se refere o caput do art. 105, bem como", "às pessoas físicas referidas nas alíneas ‘b’, ‘c’ e ‘d’ do inciso VI do § 3º do mesmo",
      "art. 105, e em relação às alíneas ‘a’, ‘b’ e ‘c’ do inciso VI do art. 115, que produzirão", "efeitos a partir de 1º de janeiro de 2027.”",
      "Art. 2º Esta Resolução entra em vigor na data de sua publicação."].join("\n\n");
    const cit = api.leiLerCitacoes(R13.split("\n"), {});
    const b = cit.blocos[0] || {};
    ok(b.alvo && b.alvo.curto === "Resolução nº 6/2026" && b.alvo.orgao === "CGIBS", "CH9 a lei alterada (introdução partida em duas linhas): " + JSON.stringify(b.alvo));
    const nums = [].concat(...(b.trechos || []).map((t) => t.artigos.map((a) => a.num)));
    ok(nums.join(",") === "617", "CH9a o 'art. 105,' partido pelo PDF virou artigo citado: " + nums.join(","));
    ok(api.leiComecaDispositivo("art. 105, e em relação") === false && api.leiComecaDispositivo("Art. 2º Esta") === true, "CH9b só 'Art.' maiúsculo começa artigo");
    const R6 = "RESOLUÇÃO CGIBS Nº 6, DE 30 DE ABRIL DE 2026\nComitê Gestor do Imposto sobre Bens e Serviços – CGIBS\nArt. 1º O IBS é regulamentado.\nArt. 617. Este Regulamento entra em vigor na data da sua publicação.";
    api.leiGuardar({ id: "lei_r6", nome: "Resolução CGIBS 6/2026", especie: "Resolução", numero: "6", ano: "2026", texto: R6 });
    api.leiGuardar({ id: "lei_r13", nome: "Resolução CGIBS 13/2026", especie: "Resolução", numero: "13", ano: "2026", texto: R13 });
    const rec = api.leiAlteracoesRecebidas(api.leiDe("lei_r6"), api.leisLista());
    ok(rec["tudo|617"] && rec["tudo|617"][0].id === "lei_r13", "CH10 o art. 617 da Resolução 6 não sabe que a 13 o altera: " + JSON.stringify(rec));
    ok(api.leiAlvosCandidatos({ curto: "Resolução nº 6/2026", orgao: "CMN" }, api.leisLista()).length === 0, "CH10a a Resolução CMN 6 não é a CGIBS 6");
    /* CH11: as linhas partidas do PDF curto, também dentro da citação */
    const pre = api.leiPreprocessar(R13);
    const q = pre.mudancas.filter((m) => m.grupo === "quebra")[0];
    ok(q && q.ocorrencias >= 4, "CH11 o PDF curto não teve as linhas partidas juntadas: " + JSON.stringify(pre.mudancas.map((m) => m.grupo)));
    const dec = {};
    pre.mudancas.forEach((m) => { dec[m.id] = m.grupo === "anexo" ? "separar" : !m.mantido; });
    const tx = api.leiAplicarPreprocesso(R13, pre.mudancas, dec).texto;
    ok(/divulgado pela Resolução CGIBS nº 6/.test(tx) && /na data da sua publicação, exceto:/.test(tx) && /do mesmo art\. 105, e em relação/.test(tx),
       "CH11a a introdução, a citação e o 'art. 105' não foram juntados: " + tx.slice(0, 900));
    ok(/^“Art\. 617\./m.test(tx) && /^Art\. 2º Esta/m.test(tx) && /^I - em relação/m.test(tx), "CH11b juntou o que não devia (artigo ou inciso subiu para a linha de cima)");

    /* (19.287.0) UP1–UP6: ATUALIZAR A RESOLUÇÃO 13 COM O PDF DELA MESMA (o caso real: o app propôs o art. 617 da
     * Resolução 6 como "artigo novo" da 13) */
    const tique = () => new Promise((r) => setTimeout(r, 0));
    const r13 = api.leiDe("lei_r13");
    const g = api.leiUpdGuardas(r13, tx);
    ok(g.propria === true && g.alt === false && g.alvo && g.alvo.id === "lei_r6" && g.avisos.map((a) => a.k).join() === "propria",
      "UP1 o texto é a própria Resolução 13 (que altera a 6): " + JSON.stringify({ p: g.propria, alt: g.alt, alvo: g.alvo, av: g.avisos.map((a) => a.k) }));
    const atualizarCom = (id, texto) => {
      api.leiAbrir(DISC, TOP, id);
      api.leiAtualizarAbrir();
      api.$("leiUpdTexto").value = texto;
      api.$("leiUpdFonte").value = "PDF do CGIBS";
      return api.leiAtualizarComparar({ separado: true, limpo: true, conferido: true });
    };
    const escolher = (v) => { const c = api.leiCobCtxVer(); c.escolha = v; return api.leiCobConfirmar(); };
    atualizarCom("lei_r13", tx);
    const ops = Array.from(api.$("leiCobOpcoes").children).map((lb) => (lb.children[0] || {}).value);
    ok(api.$("dlgLeiCob").open === true && ops.join() === "levar,mesma" && /própria Resolução CGIBS 13\/2026.*ALTERA outra lei \(Resolução CGIBS 6\/2026\)/.test(api.$("leiCobAvisos").textContent),
      "UP2 a conferência oferece levar para a 6 ou comparar como a mesma (nunca 'tratar como lei que altera esta'): " + ops.join() + " · " + api.$("leiCobAvisos").textContent);
    /* UP3: "é uma cópia nova dela mesma" — por artigo nada muda, só as linhas: o app oferece trocar o texto */
    escolher("mesma");
    await tique();
    ok(/Por artigo, nada muda na Resolução CGIBS 13\/2026/.test(api.$("uiModalMsg") ? api.$("uiModalMsg").textContent : JSON.stringify(api.$("uiModal").textContent)), "UP3 a pergunta de trocar o texto: " + (api.$("uiModalMsg") ? api.$("uiModalMsg").textContent : ""));
    api.uiModalResponder(true);
    await tique(); await tique();
    ok(api.$("leiTexto").value === tx, "UP3c a lei aberta já mostra o texto novo (sem reabrir): " + api.$("leiTexto").value.split("\n").length + " linhas");
    ok(api.leiDe("lei_r13").texto === tx && /trocado pela cópia nova/.test(api.$("toast").textContent) && /só a formatação mudou: texto trocado/.test(api.loja.getItem("eac_registro") || ""),
      "UP3a o texto guardado virou a cópia sem as linhas partidas: " + api.$("toast").textContent);
    ok(!(api.leiUpdComparoAtual() || []).some((x) => String(x.num) === "617"), "UP3b nada do art. 617 entrou na Resolução 13");
    /* UP4: "levar para a Resolução 6" — abre a 6 e a atualização dela já começa, com o 617 ALTERADO (não novo) */
    api.leiGuardar({ id: "lei_r13", texto: R13 });
    atualizarCom("lei_r13", tx);
    escolher("levar");
    await tique();
    const it = (api.leiUpdComparoAtual() || []).filter((x) => String(x.num) === "617")[0];
    ok(api.leiIdAtualVer() === "lei_r6" && it && it.tipo !== "novo" && /Resolução/.test(api.$("leiUpdFonte").value) && /Aberta a Resolução CGIBS 6\/2026/.test(api.$("toast").textContent),
      "UP4 levar para a Resolução 6: " + JSON.stringify({ id: api.leiIdAtualVer(), it: it && it.tipo, fonte: api.$("leiUpdFonte").value, toast: api.$("toast").textContent }));
    ok(/as mudanças vão para a lei que ela altera/.test(api.loja.getItem("eac_registro") || ""), "UP4a o registro diz para onde foi");
    /* UP5: o modo "só alterações" marcado à mão na própria 13: recusa e oferece abrir a 6 */
    api.leiAbrir(DISC, TOP, "lei_r13");
    api.leiAtualizarAbrir();
    api.$("leiUpdTexto").value = tx;
    api.$("leiUpdFonte").value = "x";
    ok(api.leiAtualizarComparar({ modoAlt: true, limpo: true }) === false && /colada nela mesma: recusado/.test(api.loja.getItem("eac_registro") || ""), "UP5 a lei que altera não altera a si mesma");
    await tique();
    api.uiModalResponder(false);
    await tique();
    ok(api.leiIdAtualVer() === "lei_r13" && !(api.leiUpdComparoAtual() || []).some((x) => String(x.num) === "617" && x.tipo === "novo"), "UP5a recusar não abre nada nem propõe o 617 na 13");
    /* UP6: a troca só vale quando é só formatação */
    ok(api.leiUpdSoFormatacaoDifere({ texto: R13 }, tx) === true && api.leiUpdSoFormatacaoDifere({ texto: R13 }, R13) === false
      && api.leiUpdSoFormatacaoDifere({ texto: R13.replace("Art. 2º Esta", "Art. 2º ==Esta==") }, tx) === false
      && api.leiUpdSoFormatacaoDifere({ texto: R13.replace("Art. 2º Esta", "Art. 2º ==Esta==") }, tx.replace("Art. 2º Esta", "Art. 2º ==Esta==")) === false
      && api.leiUpdSoFormatacaoDifere({ texto: R13 }, tx.replace("na data de sua publicação", "em 2027")) === false
      && api.leiUpdEhPropria(api.leiDe("lei_r6"), tx) === false, "UP6 trocar o texto só quando muda só a formatação (sem marcas de estudo, mesmos artigos e palavras)");

    /* (19.288.0) LL1–LL3: o lado a lado tem relatório (contagens, cada linha diferente e a escolha) e a janela é larga */
    api.leiAbrir(DISC, TOP, "lei_r13");
    api.leiLadoAbrir(R13, tx, "comparar", "", { editavel: true, aoProsseguir: () => {} });
    const difs = api.leiLadoCtxVer().d.linhas.map((l, i) => ({ l, i })).filter((o) => o.l.tipo === "so_antigo");
    api.leiLadoEscolher(difs[0].i, "g");
    const rel = api.leiRelatorioFluxo("conferir lado a lado");
    ok(/Tela: conferir lado a lado/.test(rel) && /— Lado a lado \(comparar\): \d+ alterada\(s\) · \d+ só no gravado · \d+ só no colado · \d+ igual\(is\)/.test(rel)
      && /escolhas fora do padrão: 1/.test(rel) && /só no gravado · L\d+ «.+» → — · manter a gravada \(escolhida por você\)/.test(rel)
      && /só no colado · — → L\d+ «O COMITÊ GESTOR.+» · usar a colada/.test(rel),
      "LL1 o relatório do lado a lado: " + rel.split("\n").filter((x) => /Lado a lado|escolha|· (só|alterada)/.test(x)).slice(0, 6).join(" ¶ "));
    ok(api.$("btnLeiRelLado") && typeof api.$("btnLeiRelLado").onclick === "function", "LL2 o botão '🐞 copiar relatório desta tela' no lado a lado");
    const htmlI = require("fs").readFileSync(require("path").join(__dirname, "..", "docs", "index.html"), "utf8");
    ok(/<dialog id="dlgLeiLado"[\s\S]*?id="btnLeiRelLado"[\s\S]*?<\/dialog>/.test(htmlI) && /dialog#dlgLeiLado\[open\]\{width:min\(1500px,97vw\)/.test(htmlI),
      "LL3 o botão está no lado a lado e a janela é larga (1500px)");
    api.$("dlgLeiLado").close();
    ok(!/— Lado a lado/.test(api.leiRelatorioFluxo("atualizar a lei")), "LL3a fechado o lado a lado, o relatório de outra tela não o inclui");
  }
  {
    /* (19.289.0) RG1–RG7: O REGULAMENTO DO IBS — a citação "art. 617 do Regulamento do Imposto sobre Bens e Serviços
     * (IBS)" ficava sem lei (a pessoa ligava à mão); "art. 112 da Resolução CGIBS nº 6/2026" também */
    const { api } = rodar();
    api.matIniciar(); api.leiIniciar();
    api.leiGuardar({ id: "lei_r6", nome: "Resolução CGIBS 6/2026", especie: "Resolução", numero: "6", ano: "2026",
      texto: "RESOLUÇÃO CGIBS Nº 6, DE 30 DE ABRIL DE 2026\n\nRegulamenta o Imposto sobre Bens e Serviços (IBS) e\n\ndá outras providências.\n\nArt. 1º O IBS será regido por este Regulamento.\nArt. 112. Documento fiscal.\nArt. 617. Este Regulamento entra em vigor." });
    api.leiGuardar({ id: "lei_r13", nome: "Resolução CGIBS 13/2026", especie: "Resolução", numero: "13", ano: "2026",
      texto: "RESOLUÇÃO CGIBS Nº 13, DE 22 DE JULHO DE 2026\n\nAltera o Regulamenta o Imposto sobre Bens e Serviços\n\n(IBS) e dá outras providências.\n\nArt. 1º O art. 617 passa a vigorar.\nArt. 2º Vigência." });
    api.leiGuardar({ id: "lei_ctn", nome: "CTN", especie: "Lei", numero: "5172", ano: "1966", apelido: "CTN", texto: "Art. 1º x.\nArt. 3º Tributo." });
    const casa = (tx) => api.leiCitacoesNoTexto(tx).map((c) => { const l = c.rotulo ? api.leiCasarRotulo(c.rotulo) : null; return c.texto + " → " + (l ? l.id : "—"); }).join(" | ");
    const rg = api.leiRegulamentoDaLei(api.leiDe("lei_r6"));
    api.leiGuardar({ id: "lei_ec", nome: "Lei 10.257/2001 - Estatuto da Cidade", especie: "Lei", numero: "10257", ano: "2001",
      texto: "LEI Nº 10.257, DE 10 DE JULHO DE 2001\n\nRegulamenta os arts. 182 e 183 da Constituição Federal, estabelece diretrizes gerais da política urbana.\n\nArt. 1º x." });
    ok(api.leiRegulamentoDaLei(api.leiDe("lei_ec")).objeto === "" && !api.leiChamadasAutomaticas(api.leiDe("lei_ec")).some((x) => /Regulamento/.test(x)),
      "RG1b 'Regulamenta os arts. 182 e 183' não faz do Estatuto da Cidade um regulamento: " + JSON.stringify(api.leiRegulamentoDaLei(api.leiDe("lei_ec"))));
    ok(rg.objeto === "Imposto sobre Bens e Serviços (IBS)" && rg.sigla === "IBS" && api.leiRegulamentoDaLei(api.leiDe("lei_r13")).objeto === "",
      "RG1 a ementa diz o que a lei regulamenta (a que ALTERA não conta): " + JSON.stringify(rg));
    const c1 = casa("conforme o art. 617 do Regulamento do Imposto sobre Bens e Serviços (IBS), divulgado pela");
    ok(c1 === "art. 617 do Regulamento do Imposto sobre Bens e Serviços (IBS) → lei_r6", "RG2 o nome inteiro do regulamento vira a lei: " + c1);
    const c2 = casa("o art. 112 do Regulamento do IBS.") + " ; " + casa("art. 112 do Regulamento do Imposto sobre Bens e Serviços, e");
    ok(c2 === "art. 112 do Regulamento do IBS → lei_r6 ; art. 112 do Regulamento do Imposto sobre Bens e Serviços → lei_r6", "RG3 pela sigla e sem a sigla: " + c2);
    const c3 = casa("nos termos do art. 112 da Resolução CGIBS nº 6/2026, o") + " ; " + casa("art. 1º da Resolução CGIBS nº 6, de 30 de abril de 2026");
    ok(c3 === "art. 112 da Resolução CGIBS nº 6/2026 → lei_r6 ; art. 1º da Resolução CGIBS nº 6, de 30 de abril de 2026 → lei_r6", "RG4 a resolução pelo número: " + c3);
    const c4 = casa("o art. 5º deste Regulamento, e") + " ; " + casa("o art. 3º do CTN") + " ; " + casa("art. 9º do Regulamento do ICMS de Alagoas");
    ok(c4 === "art. 5º → — ; art. 3º do CTN → lei_ctn ; art. 9º do Regulamento do ICMS de Alagoas → —", "RG5 'deste Regulamento' não é rótulo; o CTN segue; regulamento que não está na biblioteca não vira outra lei: " + c4);
    const auto = api.leiChamadasAutomaticas(api.leiDe("lei_r6"));
    ok(auto.indexOf("Regulamento do IBS") >= 0 && auto.indexOf("Regulamento do Imposto sobre Bens e Serviços (IBS)") >= 0 && api.leiChamadasAutomaticas(api.leiDe("lei_r13")).every((x) => !/Regulamento/.test(x)),
      "RG6 a Resolução 6 já mostra 'Regulamento do IBS' entre o que o app reconhece sozinho: " + JSON.stringify(auto));
    /* RG7: a chamada escrita à mão sem a sigla casa com a citação com a sigla, e vice-versa */
    api.leiGuardar({ id: "lei_ricms", nome: "Decreto 35.245/1991", especie: "Decreto", numero: "35245", ano: "1991", chamadas: ["Regulamento do ICMS de Alagoas (RICMS)"], texto: "Art. 1º x.\nArt. 9º y." });
    const c5 = casa("art. 9º do Regulamento do ICMS de Alagoas, e");
    ok(c5 === "art. 9º do Regulamento do ICMS de Alagoas → lei_ricms" && api.leiFraseVariantes("Regulamento do Imposto sobre Bens e Serviços (IBS)").indexOf("regulamento do ibs") >= 0,
      "RG7 a chamada com '(RICMS)' casa com a citação sem a sigla: " + c5);
    /* RG8: no leitor, o "Art. 1º" com que o artigo começa não vira link (nem herdando a lei do "art. 617 do Regulamento…"
     * logo depois); a citação, sim. E "arts. 7º e 8º da CF" no meio da frase continua herdando. */
    const d = api.document.createElement("div");
    d.append(api.document.createTextNode("Art. 1º O art. 617 do Regulamento do Imposto sobre Bens e Serviços (IBS), divulgado pela Resolução CGIBS nº 6, de 30 de abril de 2026, passa a vigorar"));
    api.leiLigarCitacoesEm(d, "1");
    const bs = d.querySelectorAll("button").map((b) => b.textContent);
    ok(bs.join(" | ") === "art. 617 do Regulamento do Imposto sobre Bens e Serviços (IBS) | Resolução CGIBS nº 6, de 30 de abril de 2026" || bs.join(" | ") === "art. 617 do Regulamento do Imposto sobre Bens e Serviços (IBS)",
      "RG8 o Art. 1º do próprio artigo não é link; o art. 617 do Regulamento é: " + JSON.stringify(bs));
    api.leiGuardar({ id: "lei_cf", nome: "Constituição Federal", especie: "Constituição", texto: "Art. 7º x.\nArt. 8º y." });
    const d2 = api.document.createElement("div");
    d2.append(api.document.createTextNode("nos termos dos arts. 7º e 8º da CF, observado"));
    api.leiLigarCitacoesEm(d2, "1");
    const bs2 = d2.querySelectorAll("button").map((b) => b.textContent);
    ok(bs2.length === 2, "RG8a 'arts. 7º e 8º da CF' segue com os dois links: " + JSON.stringify(bs2));

    /* (19.290.0) NP1–NP5: o NOME POPULAR (chamada de mais de uma palavra) no texto corrido */
    api.leiGuardar({ id: "lei_lic", nome: "Lei 14.133/2021", especie: "Lei", numero: "14133", ano: "2021", chamadas: ["Lei de Licitações", "NLLC"], texto: "Art. 1º x.\nArt. 5º y." });
    const np1 = casa("conforme o art. 5º da Lei de Licitações, o") + " ; " + casa("conforme o art. 5º da lei de licitacoes.");
    ok(np1 === "art. 5º da Lei de Licitações → lei_lic ; art. 5º da lei de licitacoes → lei_lic", "NP1 o nome popular depois do artigo (sem diferença de acento e maiúscula): " + np1);
    const np2 = api.leiCitacoesNoTexto("segundo a Lei de Licitações, art. 5º, o").map((c) => c.texto + " · " + c.rotulo + " → " + ((api.leiCasarRotulo(c.rotulo) || {}).id || "—")).join(" | ");
    ok(np2 === "art. 5º · Lei de Licitações → lei_lic", "NP2 o nome popular ANTES do artigo: " + np2);
    const np3 = casa("art. 5º da Lei de Licitações Antigas, e") + " ; " + casa("art. 9º do Regulamento do ICMS de Alagoas.");
    ok(np3 === "art. 5º → — ; art. 9º do Regulamento do ICMS de Alagoas → lei_ricms", "NP3 'Lei de Licitações Antigas' é outro nome; o regulamento cadastrado com '(RICMS)' é achado sem a sigla: " + np3);
    api.leiGuardar({ id: "lei_cte", nome: "Lei 5.900/1996", especie: "Lei", numero: "5900", ano: "1996", chamadas: ["Código Tributário de Alagoas (CTE)"], texto: "Art. 1º x.\nArt. 5º y." });
    const np3b = casa("o art. 5º do Código Tributário de Alagoas, e");
    ok(np3b === "art. 5º do Código Tributário de Alagoas → lei_cte", "NP3b o nome cadastrado com a sigla entre parênteses é achado sem ela: " + np3b);
    const pop = api.leiRotulosPopulares();
    api.leiGuardar({ id: "lei_lic", chamadas: ["Lei de Licitações", "Nova Lei de Licitações"] });
    const np4 = casa("o art. 5º da Nova Lei de Licitações, e");
    ok(np4 === "art. 5º da Nova Lei de Licitações → lei_lic" && api.leiRotulosPopulares() !== pop, "NP4 o nome novo vale logo depois de guardado (a lista é refeita): " + np4);
    ok(api.leiRotulosPopulares() === api.leiRotulosPopulares(), "NP5 sem mudança nos nomes, a expressão não é refeita a cada citação");
    /* NP5a: a lista que chega do IndexedDB (outra referência, outros nomes) é relida sem gravação nenhuma */
    const antes = api.leisLerTudo();
    const novo = JSON.parse(JSON.stringify(antes));
    novo.lei_lic.chamadas = ["Estatuto das Licitações"];
    api.leisCacheForcarTeste(novo);
    const np5 = casa("o art. 5º do Estatuto das Licitações, e");
    api.leisCacheForcarTeste(null);
    ok(np5 === "art. 5º do Estatuto das Licitações → lei_lic", "NP5a a lista do IndexedDB que chega depois é lida: " + np5);
  }
  {
    const { api } = rodar();
    ["lei_proc_cham_auto", "lei_proc_cham_ph", "lei_proc_cham_incluir", "lei_proc_cham_tirar", "lei_proc_cham_sug_tip", "lei_proc_cham_nao",
     "lei_proc_cham_vazio", "lei_proc_cham_vazio_auto", "lei_proc_cham_fora", "lei_cham_migradas", "lei_proc_apelido"].forEach((k) =>
      ["pt", "en"].forEach((lg) => { api.setLanguage(lg); ok(api.t(k) && api.t(k) !== k, "CH12 falta " + k + " em " + lg); }));
    api.setLanguage("pt");
  }

  /* =====================================================================
   * (19.285.0) ONDE VALE ESTA LEI: esfera, estado, cidade e órgão
   * ===================================================================== */
  {
    /* LG1: o lugar achado pela fonte, pelo nome, pelo cabeçalho e pelo campo antigo */
    const { api } = rodar();
    const D = (l) => { const g = api.leiLugarDetectar(l); return [g.esfera, g.uf, g.municipio, g.orgao, g.por ? g.por.tipo : ""].join("|"); };
    const casos = [
      [{ nome: "Lei 14.133/2021", fonte: "https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2021/lei/l14133.htm" }, "federal||||fonte"],
      [{ nome: "Lei Estadual 5900/1996 - Lei do ICMS", texto: "LEI Nº 5.900, DE 27 DE DEZEMBRO DE 1996\nO GOVERNADOR DO ESTADO DE ALAGOAS\nArt. 1º x." }, "estadual|AL|||nome"],
      [{ nome: "Lei 5900/1996", texto: "LEI Nº 5.900\nO GOVERNADOR DO ESTADO DE ALAGOAS faço saber\nArt. 1º x." }, "estadual|AL|||cab"],
      [{ nome: "LC 112/2023", texto: "PREFEITURA MUNICIPAL DE CARUARU\nESTADO DE PERNAMBUCO\nLEI COMPLEMENTAR Nº 112\nArt. 1º x." }, "municipal|PE|Caruaru||cab"],
      [{ nome: "Lei 7.516/2026", fonte: "https://sapl.caruaru.pe.leg.br/norma/10385" }, "municipal|PE|Caruaru||fonte"],
      [{ nome: "Decreto 1/2020", fonte: "https://www.sefaz.al.gov.br/legislacao/x" }, "estadual|AL|||fonte"],
      [{ nome: "Constituição Federal de 1988", texto: "Art. 136. O Presidente pode decretar estado de defesa.\nArt. 137. Estado de Sítio." }, "federal||||nome"],
      [{ nome: "Norma X", texto: "Art. 1º Fica decretado o estado de sítio no Pará e em São Paulo." }, "||||"],
      [{ nome: "Resolução CGIBS 6/2026", fonte: "https://www.cgibs.gov.br/upload/x.pdf" }, "federal|||CGIBS|fonte"],
      [{ nome: "Lei 10/2000", ente: "Estado de Alagoas" }, "estadual|AL|||ente"],
      [{ nome: "LC 15/2009", ente: "CARUARU", texto: "Prefeitura de Caruaru Praça Sen. Teotônio Vilela, S/N°\nArt. 1º x." }, "municipal||Caruaru||cab"],
    ];
    casos.forEach(([l, esp], i) => ok(D(l) === esp, "LG1." + i + " " + l.nome + ": " + D(l) + " (esperado " + esp + ")"));
    ok(api.leiMunicipioDoTexto("Câmara Municipal de Santa Cruz do Capibaribe/PE") === "Santa Cruz do Capibaribe"
      && api.leiMunicipioDoTexto("PREFEITURA MUNICIPAL DE SÃO JOSÉ DO EGITO\nGabinete") === "São José do Egito"
      && api.leiMunicipioDoTexto("Art. 1º Esta lei vale para o município de todo o país.") === ""
      && api.leiMunicipioDoTexto("Prefeitura de Caruaru Praça Sen. Teotônio Vilela") === "Caruaru"
      && api.leiMunicipioDoTexto("MUNICÍPIO DE CARUARU PE") === "Caruaru", "LG1a a cidade do cabeçalho (sem o endereço nem a sigla do estado)");
    ok(api.leiLugarDetectar({ nome: "Lei 1/2020", ente: "Caruaru", texto: "MUNICÍPIO DE RECIFE\nArt. 1º x." }).municipio === "Caruaru", "LG1d a cidade que já estava escrita vence a do texto");
    ok(api.leiUfDe("ALAGOAS") === "AL" && api.leiUfDe("Estado de Mato Grosso do Sul") === "MS" && api.leiUfDe("pe") === "PE" && api.leiUfDe("Caruaru") === "", "LG1b o estado pelo nome");
    ok(api.leiLugarRotulo({ esfera: "municipal", municipio: "Caruaru", uf: "PE" }) === "Caruaru/PE" && api.leiLugarRotulo({ esfera: "estadual", uf: "AL" }, true) === "AL"
      && api.leiLugarRotulo({ esfera: "federal", orgao: "CGIBS" }) === "Federal · CGIBS", "LG1c os rótulos");
    /* LG2: o lugar na identidade — escrito de jeitos diferentes, é o mesmo; outro estado é outra lei */
    const K = (x) => api.leiChaveIdentidade(Object.assign({ especie: "Lei", numero: "5900", ano: "1996" }, x));
    ok(K({ esfera: "estadual", uf: "AL" }) === K({ ente: "Estado de Alagoas" }) && K({ ente: "Alagoas" }) === "lei|5900|1996|alagoas"
      && K({ esfera: "estadual", uf: "PE" }) !== K({ esfera: "estadual", uf: "AL" }) && K({ esfera: "municipal", municipio: "Caruaru" }) === K({ ente: "CARUARU" }),
      "LG2 a identidade pelo lugar: " + [K({ esfera: "estadual", uf: "AL" }), K({ ente: "Estado de Alagoas" })].join(" × "));
    ok(api.leiMesmaLei({ numero: "5900", ano: "1996", esfera: "estadual", uf: "AL" }, { numero: "5900", ano: "1996", ente: "Estado de Alagoas" })
      && !api.leiMesmaLei({ numero: "5900", ano: "1996", esfera: "estadual", uf: "AL" }, { numero: "5900", ano: "1996", esfera: "estadual", uf: "PE" }), "LG2a a mesma lei");
  }
  {
    /* LG3–LG4: o conserto das leis de antes (uma vez, com aviso e registro) e a lei nova que já nasce com o lugar */
    const { api } = rodar();
    api.matIniciar(); api.leiIniciar();
    api.leisGravarTudo({
      a: { id: "a", nome: "Lei 14.133/2021", fonte: "https://www.planalto.gov.br/x", texto: "Art. 1º x." },
      b: { id: "b", nome: "LC 15/2009 - Código Tributário Municipal de Caruaru", ente: "CARUARU", texto: "MUNICÍPIO DE CARUARU\nESTADO DE PERNAMBUCO\nArt. 1º x." },
      c: { id: "c", nome: "Lei sem pista", texto: "Art. 1º x." },
      d: { id: "d", nome: "Lei que a pessoa tirou o lugar", esfera: "", fonte: "https://www.planalto.gov.br/y", texto: "Art. 1º x." },
    });
    const n = api.leisMigrarLugar();
    const T = api.leisLerTudo();
    ok(n === 2 && T.a.esfera === "federal" && T.b.esfera === "municipal" && T.b.municipio === "Caruaru" && T.b.uf === "PE" && T.b.ente === "CARUARU"
      && T.c.esfera === undefined && T.d.esfera === "", "LG3 o conserto: " + n + " · " + JSON.stringify([T.a.esfera, T.b, T.c.esfera, T.d.esfera].map((x) => (x && x.texto ? [x.esfera, x.uf, x.municipio, x.ente] : x))));
    ok(/achou onde vale 2 lei/.test(api.$("toast").textContent) && /onde vale cada lei/.test(api.loja.getItem("eac_registro") || ""), "LG3a o aviso e o registro: " + api.$("toast").textContent);
    ok(api.leisMigrarLugar() === 0, "LG3b o conserto roda uma vez só");
    const nova = api.leiGuardar({ nome: "Lei 5900/1996", texto: "O GOVERNADOR DO ESTADO DE ALAGOAS\nArt. 1º x." });
    ok(nova.esfera === "estadual" && nova.uf === "AL" && nova.ente === "Alagoas", "LG4 a lei nova nasce com o lugar: " + JSON.stringify([nova.esfera, nova.uf, nova.ente]));
    const re = api.leiGuardar({ id: "c", fonte: "https://www.planalto.gov.br/z" });
    ok(re.esfera === undefined, "LG4a regravar uma lei que já existe não decide o lugar por ela: " + re.esfera);
  }
  {
    /* LG5: a janela "De onde veio esta lei" — chega com o que o app achou, diz de onde, e guarda o que a pessoa escolher */
    const { api } = rodar();
    api.matIniciar(); api.leiIniciar();
    api.matGravar(api.matChave(DISC, TOP), "R.", { disciplina: DISC, topico: TOP });
    api.leisGravarTudo({ lm: { id: "lm", nome: "LC 112/2023", especie: "Lei Complementar", numero: "112", ano: "2023",
      texto: "PREFEITURA MUNICIPAL DE CARUARU\nESTADO DE PERNAMBUCO\nArt. 1º x.\nArt. 2º y.", topicos: [api.matChave(DISC, TOP)] } });
    api.leiAbrir(DISC, TOP, "lm");
    api.leiProcAbrir();
    const ap = (k) => api.$("btnLeiProcEsfera_" + k).getAttribute("aria-pressed") === "true";
    ok(ap("municipal") && !ap("federal") && /lei-proc-sug/.test(api.$("leiProcEsferas").className) && api.$("leiProcMunicipio").hidden === false
      && api.$("leiProcMunicipio").value === "Caruaru" && api.$("leiProcUf").value === "PE" && api.$("leiProcUf").hidden === false,
      "LG5 a janela chega com o lugar achado: " + [ap("municipal"), api.$("leiProcMunicipio").value, api.$("leiProcUf").value].join("|"));
    ok(api.$("leiProcLugarDet").hidden === false && /O app achou: Caruaru\/PE — pelo cabeçalho do texto/.test(api.$("leiProcLugarDet").textContent), "LG5a diz de onde tirou: " + api.$("leiProcLugarDet").textContent);
    api.leiProcSalvar();
    let l = api.leiDe("lm");
    ok(l.esfera === "municipal" && l.municipio === "Caruaru" && l.uf === "PE" && l.ente === "Caruaru" && /vale em: Caruaru\/PE/.test(api.loja.getItem("eac_registro") || ""), "LG5b guardar o que veio pronto: " + JSON.stringify([l.esfera, l.municipio, l.uf, l.ente]));
    /* trocar para estadual: a cidade some, o estado fica */
    api.leiProcAbrir();
    ok(!/lei-proc-sug/.test(api.$("leiProcEsferas").className), "LG5c o lugar guardado não aparece mais como sugestão");
    api.$("btnLeiProcEsfera_estadual").onclick();
    ok(api.$("leiProcMunicipio").hidden === true && api.$("leiProcUf").hidden === false, "LG5d estadual: só o estado");
    api.$("leiProcUf").value = "AL";
    api.$("leiProcOrgao").value = "SEFAZ";
    api.leiProcSalvar();
    l = api.leiDe("lm");
    ok(l.esfera === "estadual" && l.uf === "AL" && l.municipio === "" && l.orgao === "SEFAZ" && l.ente === "Alagoas", "LG5e trocar para estadual: " + JSON.stringify([l.esfera, l.uf, l.municipio, l.orgao, l.ente]));
    /* tocar de novo no escolhido tira o lugar — e o conserto da abertura não o põe de volta */
    api.leiProcAbrir();
    api.$("btnLeiProcEsfera_estadual").onclick();
    ok(/não achou o lugar|O app achou/.test(api.$("leiProcLugarDet").textContent) && api.$("leiProcUf").hidden === true, "LG5f sem esfera: a linha de ajuda e nada de estado");
    api.leiProcSalvar();
    l = api.leiDe("lm");
    ok(l.esfera === "" && l.ente === "" && api.leiLugarDe(l).esfera === "" && api.leisMigrarLugar() === 0 && api.leiDe("lm").esfera === "", "LG5g tirar o lugar fica tirado: " + JSON.stringify([l.esfera, l.ente]));
  }
  {
    /* LG6: a biblioteca — o selo do lugar ao lado do nome e o filtro "Onde vale" */
    const { api } = rodar();
    api.matIniciar(); api.leiIniciar();
    api.leisGravarTudo({
      f: { id: "f", nome: "Lei 14.133/2021", esfera: "federal", uf: "", municipio: "", orgao: "", texto: "Art. 1º x." },
      g: { id: "g", nome: "Resolução CGIBS 6/2026", esfera: "federal", orgao: "CGIBS", texto: "Art. 1º x." },
      e: { id: "e", nome: "Lei Estadual 5900/1996", esfera: "estadual", uf: "AL", municipio: "", orgao: "", ente: "Alagoas", texto: "Art. 1º x." },
      m: { id: "m", nome: "LC 15/2009", esfera: "municipal", uf: "PE", municipio: "Caruaru", orgao: "", ente: "Caruaru", texto: "Art. 1º x." },
    });
    api.leiBibAbrir();
    const chips = () => Array.from(api.$("leiBibLugar").children).map((b) => b.textContent);
    ok(api.$("leiBibLugarLin").hidden === false && chips().join("|") === "Todos (4)|Federal (2)|Alagoas (1)|Caruaru/PE (1)", "LG6 o filtro onde vale: " + chips().join("|"));
    const achar = (el, fn) => { const out = []; const w = (e) => Array.from((e && e.children) || []).forEach((c) => { if (fn(c)) out.push(c); w(c); }); w(el); return out; };
    const selo = (id) => { const c = achar(api.$("leiBibLista"), (x) => x.id === "leiBib_" + id)[0]; const s = c ? achar(c, (x) => /lb-lugar/.test(x.className || "")) : []; return s.length ? s[0].textContent : ""; };
    ok(selo("e") === "AL" && selo("m") === "Caruaru/PE" && selo("g") === "Federal · CGIBS" && selo("f") === "", "LG6a os selos: " + ["e", "m", "g", "f"].map(selo).join("|"));
    Array.from(api.$("leiBibLugar").children).filter((b) => /Alagoas/.test(b.textContent))[0].onclick();
    ok(api.leiBibLista().map((x) => x.l.id).join() === "e" && api.$("btnLeiBibLimpar").hidden === false, "LG6b filtrar por Alagoas: " + api.leiBibLista().map((x) => x.l.id).join());
    api.leiBibLimparFiltros();
    ok(api.leiBibLista().length === 4, "LG6c limpar os filtros volta tudo");
    api.leiBibFiltrar("todas", "alagoas");
    ok(api.leiBibLista().map((x) => x.l.id).join() === "e", "LG6d buscar pelo nome do estado");
  }
  {
    /* LG7: só um lugar na biblioteca, nada de filtro (não há o que escolher) */
    const { api } = rodar();
    api.matIniciar(); api.leiIniciar();
    api.leisGravarTudo({ f: { id: "f", nome: "Lei 1/2000", esfera: "federal", texto: "Art. 1º x." }, h: { id: "h", nome: "Lei 2/2000", esfera: "federal", texto: "Art. 1º x." } });
    api.leiBibAbrir();
    ok(api.$("leiBibLugarLin").hidden === true, "LG7 um lugar só: o filtro não aparece");
  }
  {
    /* LG8: os textos novos existem nas duas línguas */
    const { api } = rodar();
    ["lei_proc_lugar_rot", "lei_proc_uf_vazio", "lei_proc_mun_ph", "lei_proc_orgao_ph", "lei_proc_esfera_tip_federal", "lei_proc_esfera_tip_estadual",
     "lei_proc_esfera_tip_municipal", "lei_proc_lugar_det", "lei_proc_lugar_nada", "lei_lugar_por_fonte", "lei_lugar_por_nome", "lei_lugar_por_cab",
     "lei_lugar_por_ente", "lei_lugar_federal", "lei_lugar_estadual", "lei_lugar_municipal", "lei_lugar_migrados", "lei_bib_rot_lugar",
     "lei_bib_lugar_todas", "lei_bib_lugar_n", "lei_bib_lugar_sem", "lei_bib_lugar_tip"].forEach((k) =>
      ["pt", "en"].forEach((lg) => { api.setLanguage(lg); ok(api.t(k) && api.t(k) !== k, "LG8 falta " + k + " em " + lg); }));
    api.setLanguage("pt");
  }

  /* =====================================================================
   * (19.286.0) A CITAÇÃO E O LUGAR: duas leis de mesmo número
   * ===================================================================== */
  {
    /* DS1: o lugar do edital pelo nome */
    const { api } = rodar();
    const ls = [{ id: "m", nome: "LC 15/2009", esfera: "municipal", municipio: "Caruaru", uf: "PE" }];
    const E = (n) => { const g = api.leiLugarDoEdital(n, ls); return [g.esfera, g.uf, g.municipio].join("|"); };
    [["TCE-PE Auditor de Controle Externo", "estadual|PE|"], ["ISS Caruaru Auditor Fiscal", "municipal|PE|Caruaru"],
     ["SEFAZ Alagoas - Auditor Fiscal 2026", "estadual|AL|"], ["TJ PB 2026 - Analista Judiciário", "estadual|PB|"],
     ["Receita Federal - Auditor Fiscal", "federal||"], ["OAB 49 2027 - PRÉ EDITAL - Tributário", "||"],
     ["Analista para todos os cargos", "||"], ["Auditor do Estado do Pará", "estadual|PA|"]]
      .forEach(([n, esp], i) => ok(E(n) === esp, "DS1." + i + " " + n + ": " + E(n) + " (esperado " + esp + ")"));
    ok(api.leiUfPeloNome("lei para todos") === "" && api.leiUfPeloNome("ESTADO DO PARÁ") === "PA", "DS1a 'para' não é o Pará");
    ok(api.leiLugarDetectar({ nome: "Lei Estadual 10/2000", texto: "Dispõe sobre normas para o comércio.\nArt. 1º x." }).uf === "",
      "DS1b na lei estadual sem o nome do estado, a preposição 'para' não vira o Pará");
  }
  {
    /* DS2–DS5: o desempate — o que a citação diz, o ano, o lugar do edital; e a dúvida que continua dúvida */
    const { api } = rodar();
    api.matIniciar(); api.leiIniciar();
    api.leisGravarTudo({
      al: { id: "al", nome: "Lei Estadual 5900/1996 - ICMS de Alagoas", especie: "Lei", numero: "5900", ano: "1996", esfera: "estadual", uf: "AL", texto: "Art. 1º ICMS de Alagoas." },
      pe: { id: "pe", nome: "Lei 5900/1996 de Pernambuco", especie: "Lei", numero: "5900", ano: "1996", esfera: "estadual", uf: "PE", texto: "Art. 1º Lei de Pernambuco." },
      fd: { id: "fd", nome: "Lei 5.900/1973", especie: "Lei", numero: "5900", ano: "1973", esfera: "federal", texto: "Art. 1º Lei federal." },
      cr: { id: "cr", nome: "LC 15/2009 - CTM de Caruaru", especie: "Lei Complementar", numero: "15", ano: "2009", esfera: "municipal", municipio: "Caruaru", uf: "PE", texto: "Art. 1º Caruaru." },
      rc: { id: "rc", nome: "LC 15/2009 de Recife", especie: "Lei Complementar", numero: "15", ano: "2009", esfera: "municipal", municipio: "Recife", uf: "PE", texto: "Art. 1º Recife." },
    });
    const ls = api.leisLista();
    const id = (r) => (api.leiCasarRotulo(r, ls) || {}).id || null;
    ok(id("Lei 5.900/1973") === "fd", "DS2 o ano desempata: " + id("Lei 5.900/1973"));
    ok(id("Lei nº 5.900, de 1996") === null && id("Lei Estadual nº 5.900/1996") === null, "DS2a sem edital, as duas de 1996 continuam dúvida");
    ok(id("Lei nº 5.900/1996 de Alagoas") === "al" && id("Lei 5.900/1996/PE") === "pe" && id("LC 15/2009 de Caruaru") === "cr", "DS2b o lugar escrito na citação: "
      + [id("Lei nº 5.900/1996 de Alagoas"), id("Lei 5.900/1996/PE"), id("LC 15/2009 de Caruaru")].join("|"));
    ok(id("Lei Municipal 5.900") === null, "DS2c 'municipal' sem nenhuma municipal: não inventa");
    /* o edital aberto */
    api.edCarregarLista();
    const abrir = (nome) => { const e = api.edCriar(nome, ""); api.loja.setItem("eac_edital_atual", e.id); return e; };
    abrir("SEFAZ Alagoas - Auditor Fiscal 2026");
    ok(id("Lei nº 5.900/1996") === "al", "DS3 no edital de Alagoas, a lei de Alagoas: " + id("Lei nº 5.900/1996"));
    const det = api.leiCasarRotuloDetalhe("Lei nº 5.900/1996", ls);
    ok(det.desempate && det.desempate.motivo === "edital" && det.desempate.n === 3 && /SEFAZ Alagoas/.test(det.desempate.x), "DS3a o porquê: " + JSON.stringify(det.desempate));
    ok(/citação com duas leis de mesmo número: desempatada/.test(api.loja.getItem("eac_registro") || "") && /«Lei nº 5\.900\/1996» → Lei Estadual 5900/.test(api.loja.getItem("eac_registro") || ""), "DS3b o registro");
    abrir("ISS Caruaru Auditor Fiscal");
    ok(id("LC 15/2009") === "cr" && id("Lei nº 5.900/1996") === "pe", "DS3c no edital de Caruaru: a de Caruaru, e a do estado dela (PE): " + [id("LC 15/2009"), id("Lei nº 5.900/1996")].join("|"));
    abrir("Receita Federal - Auditor Fiscal");
    ok(id("Lei nº 5.900") === "fd", "DS4 no edital federal, as outras são de outro lugar: a federal: " + id("Lei nº 5.900"));
    ok(id("LC 15/2009") === null, "DS4a no edital federal, duas municipais continuam dúvida");
    abrir("OAB 49 2027 - Tributário");
    ok(id("Lei nº 5.900/1996") === null, "DS4b edital sem lugar: dúvida");
    abrir("TJ PB 2026 - Analista");
    ok(id("Lei nº 5.900") === "fd", "DS4c edital da Paraíba, sem lei de lá: as estaduais são de outro lugar, fica a federal");
    {
      const al2 = { id: "al2", nome: "Lei 5900/2000 de Alagoas", numero: "5900", ano: "2000", esfera: "estadual", uf: "AL" };
      const ctxAL = { esfera: "estadual", uf: "AL", municipio: "", edital: "SEFAZ Alagoas" };
      ok(api.leiDesempatar([api.leiDe("al"), al2, api.leiDe("fd")], "Lei nº 5.900", ctxAL) === null,
        "DS4e duas do estado do edital e uma federal: dúvida (a federal só ganha quando as outras são de OUTRO lugar)");
    }
    ok(api.leiCandidatosDoRotulo("Lei nº 5.900/1996", ls).length === 3, "DS4d a lista de candidatas continua inteira (o menu 'qual destas?' mostra todas)");
    /* DS5: a prévia da citação diz por que abriu esta */
    abrir("SEFAZ Alagoas - Auditor Fiscal 2026");
    api.leiCitacaoPreviewAbrir({ rotulo: "Lei nº 5.900/1996", num: "1", numCru: "1" }, "");
    ok(/ICMS de Alagoas/.test(api.$("leiCitaPreviewTitulo").textContent) && api.$("leiCitaPreviewPorque").hidden === false
      && /Há 3 leis com este número.*Alagoas.*SEFAZ Alagoas/.test(api.$("leiCitaPreviewPorque").textContent), "DS5 a prévia diz o porquê: " + api.$("leiCitaPreviewPorque").textContent);
    api.leiCitacaoPreviewAbrir({ rotulo: "Lei 5.900/1973", num: "1", numCru: "1" }, "");
    ok(/do ano citado \(1973\)/.test(api.$("leiCitaPreviewPorque").textContent), "DS5a pelo ano: " + api.$("leiCitaPreviewPorque").textContent);
    api.leiCitacaoPreviewAbrir({ rotulo: "Lei nº 5.900/1996", num: "1", numCru: "1" }, "", { lei: api.leiDe("pe") });
    ok(api.$("leiCitaPreviewPorque").hidden === true, "DS5b a lei escolhida pela pessoa não precisa de porquê");
  }
  {
    /* DS6: os textos novos existem nas duas línguas */
    const { api } = rodar();
    ["lei_cita_porque_rotulo", "lei_cita_porque_ano", "lei_cita_porque_edital", "lei_cita_porque_edital_fed"].forEach((k) =>
      ["pt", "en"].forEach((lg) => { api.setLanguage(lg); ok(api.t(k) && api.t(k) !== k, "DS6 falta " + k + " em " + lg); }));
    api.setLanguage("pt");
  }

  if (!n) falhas.push("nenhuma asserção rodou — o arquivo abortou no meio");
  return falhas;
}

module.exports = { testes };
