/* =====================================================================
 * (19.355.0) "SALVAR CARTÕES NO MATERIAL": A JANELA GRANDE, O BOTÃO DA VEZ, A SUGESTÃO À VISTA E O PEDIDO EM PARTES
 *
 * O pedido da pessoa, olhando a janela com 12 cartões e 12 sugestões à espera: a tela estreita, a lista com rolagem
 * curta, o azul sempre no "Gravar" (com nada para gravar), nenhuma indicação de que "aceitar todas as sugestões" era o
 * caminho curto, e nenhuma saída para uma lista longa (um pedido só, enorme, para a IA).
 *
 * O QUE PRECISA SER VERDADE:
 *  P1  a janela ocupa quase a tela toda e só a lista rola;
 *  P2  só o botão da vez é cheio (btn-verde, com o contorno da vez); os outros passos ficam cinza;
 *  P3  com sugestões à espera, a da vez é "aceitar todas" (na faixa e na barra), e a IA aparece como a outra saída;
 *  P4  sem sugestão, a faixa oferece a IA e o passo 1 é o da vez;
 *  P5  acima de CM_PARTE cartões sem destino, o pedido vai em partes, cada uma com o seu cabeçalho e os seus números;
 *  P6  o PEDIDO colado no lugar da resposta é recusado, dito com todas as letras, e não aplica nada;
 *  P7  a resposta de uma parte marca aquela parte (✓); a de outra parte vale (a numeração é única), com aviso;
 *  P8  a lógica pura: partes, cabeçalho, detector do pedido colado.
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const { rodar } = require("./fumaca.js");

const RAIZ = path.join(__dirname, "..");
const tique = () => new Promise((r) => setImmediate(r));

function puro() {
  const src = fs.readFileSync(path.join(RAIZ, "docs", "cartoes-material.js"), "utf8");
  return new Function("matResumos", "t", src + `
    return { CM_PARTE, cmPartes, cmPartesDaResposta, cmConferirPedido, cmPrompt };`)(
    {}, (k, p) => k + " " + JSON.stringify(p || {}));
}

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };

  /* ---------- P8: a lógica pura ---------- */
  {
    const a = puro();
    const itens = Array.from({ length: 95 }, (_, i) => ({ n: i, card: { front: "Pergunta " + (i + 1) } }));
    const partes = a.cmPartes(itens, 40);
    ok(partes.length === 3 && partes[0].length === 40 && partes[2].length === 15 && partes[1][0] === 40,
       "P8 95 cartões em partes de 40: 40 + 40 + 15, na ordem: " + JSON.stringify(partes.map((p) => p.length)));
    ok(a.CM_PARTE === 40, "P8a o tamanho da parte é 40");
    const conta = a.cmPartesDaResposta([{ n: 0 }, { n: 39 }, { n: 85 }, { n: 999 }], partes);
    ok(conta[0] === 2 && conta[2] === 1 && conta[1] === undefined && Object.keys(conta).length === 2,
       "P8b a resposta é contada por parte (e o número fora das partes não conta): " + JSON.stringify(conta));
    const unico = a.cmPrompt(itens.slice(0, 2), [], "TCE");
    const p2 = a.cmPrompt(itens.slice(40, 42), [], "TCE", { k: 2, de: 3 });
    ok(!/cm_prompt_parte/.test(unico) && /^cm_prompt_parte \{"k":2,"de":3,"n":2\}/.test(p2) && /\[41\] Pergunta 41/.test(p2),
       "P8c só o pedido dividido leva o cabeçalho da parte, e os números são os da lista ([41]): " + p2.slice(0, 60));
    const pedido = "Abaixo estão perguntas de cartões de estudo e a lista de tópicos.\n\nFORMATO\n~ <número do cartão> :: <disciplina> > <tópico>\n\nCARTÕES\n[1] O que é?\n[2] Quem é?\n[3] Onde é?";
    const marca = "Abaixo estão perguntas de cartões de estudo e a lista de tópicos de um edital.";
    ok(a.cmConferirPedido(pedido, marca).ehPedido === true, "P8d o pedido colado é reconhecido pela primeira linha");
    ok(a.cmConferirPedido(pedido.replace(/^Abaixo.*\n/, ""), "").ehPedido === true, "P8e sem a primeira linha, a lista [n] e a linha do formato também denunciam o pedido");
    const resp = "~ 1 :: Direito Financeiro > Restos a pagar\n~ 2 :: Direito Financeiro";
    ok(a.cmConferirPedido(resp, marca).ehPedido === false && a.cmConferirPedido(resp, marca).junto === false, "P8f a resposta não é tomada por pedido");
    const j = a.cmConferirPedido(pedido + "\n\n" + resp, marca);
    ok(j.ehPedido === false && j.junto === true, "P8g o pedido junto com a resposta (a conversa copiada): vale a resposta, com aviso: " + JSON.stringify(j));
    ok(a.cmConferirPedido("Claro! Aqui está:\n[1] é de Direito Financeiro", marca).ehPedido === false, "P8h uma linha [n] solta não basta para chamar de pedido");
  }

  /* ---------- P1: a janela grande ---------- */
  {
    const html = fs.readFileSync(path.join(RAIZ, "docs", "index.html"), "utf8");
    const ini = html.indexOf('<dialog id="dlgCartaoMat"');
    const dlg = html.slice(ini, html.indexOf("</dialog>", ini));
    ok(/^<dialog id="dlgCartaoMat" class="ui-modal diag-modal cm-dlg">/.test(dlg), "P1 a janela tem a classe cm-dlg");
    ok(/dialog\.diag-modal\.cm-dlg\[open\]\{display:flex;flex-direction:column;width:min\(1200px,calc\(100vw - 24px\)\);max-width:none;height:94vh/.test(html),
       "P1a a janela abre com até 1200 px de largura e 94% da altura");
    ok(/dialog\.cm-dlg\[open\]>#cmLista\{flex:1 1 auto;min-height:160px;max-height:none\}/.test(html),
       "P1b a lista ocupa o que sobra (sem o limite de 48vh de .vk-lista)");
    const pos = (id) => dlg.indexOf('id="' + id + '"');
    ok(pos("cmSugere") > pos("btnCmTodos") && pos("cmSugere") < pos("cmLista") && pos("cmPartes") > pos("cmLista") && pos("cmPartes") < pos("cmDica"),
       "P1c a faixa de sugestão fica logo acima da lista, e as partes entre a lista e a dica");
  }

  const abrir = async (linhas) => {
    const { api } = rodar();
    (api.editaisLista() || []).slice().forEach((x) => api.edApagar(x.id));
    api.edCriar("TCE-PE", ["# TCE-PE | prova: 2027-06-01 | horas: 40",
      "@ Direito Financeiro :: 5", "+ Restos a pagar :: 5 :: pq",
      "@ Controle Externo :: 5", "+ Lei Organica :: 5 :: pq"].join("\n"));
    api.cmIniciarTela();
    api.$("editor").value = linhas.join("\n");
    const abrindo = api.cmAbrir();
    api.uiModalResponder(true);
    await abrindo;
    return api;
  };
  const cheio = (api, id) => api.$(id).className.indexOf("btn-verde") >= 0;
  const cinza = (api, id) => api.$(id).className.indexOf("btn-cinza") >= 0 && api.$(id).className.indexOf("btn-verde") < 0;

  /* ---------- P3: com sugestões à espera ---------- */
  {
    const api = await abrir([
      "O que sao restos a pagar? :: Despesas empenhadas :: Direito_Financeiro Restos_a_pagar",
      "Restos processados? :: Liquidados :: Direito_Financeiro Restos_a_pagar",
      "Quantos conselheiros? :: Sete",
    ]);
    ok(api.$("dlgCartaoMat").open, "P3-pre a janela não abriu");
    ok(api.cmPassoDaVez() === "sugestoes", "P3 com sugestões à espera, o passo da vez é aceitar todas: " + api.cmPassoDaVez());
    ok(api.$("cmSugere").hidden === false && /2 cartão\(ões\) já têm sugestão/.test(api.$("cmSugereTxt").textContent)
       && api.$("btnCmSugAceitar").hidden === false && /aceitar as 2 sugestões/.test(api.$("btnCmSugAceitar").textContent)
       && /btn-verde/.test(api.$("btnCmSugAceitar").className) && api.$("btnCmSugIa").className === "btn-min"
       && /pedir à IA para preencher/.test(api.$("btnCmSugIa").textContent),
       "P3a a faixa sugere aceitar as 2 (cheio) e oferece a IA (secundário): " + api.$("cmSugereTxt").textContent + " | " + api.$("btnCmSugAceitar").textContent);
    ok(/cm-sugerido/.test(api.$("btnCmUsarSugestoes").className), "P3b o 'aceitar todas' da barra ganha a cor de ação");
    ok(cinza(api, "btnCmPrompt") && cinza(api, "btnCmColar") && cinza(api, "btnCmGravar")
       && !/cm-proximo/.test(api.$("btnCmGravar").className) && /aceite as sugestões/.test(api.$("cmDica").textContent),
       "P3c no rodapé nenhum passo é cheio (a vez é da faixa), e a dica diz o próximo passo: " + api.$("cmDica").textContent);
    ok(typeof api.$("btnCmSugAceitar").onclick === "function" && typeof api.$("btnCmSugIa").onclick === "function",
       "P3d os botões da faixa estão ligados");
    const aceitando = api.$("btnCmSugAceitar").onclick();
    api.uiModalResponder(true);
    await aceitando;
    const itens = api.cmItensAtuais();
    ok(itens[0].destino && itens[1].destino && !itens[2].destino && api.cmPassoDaVez() === 1,
       "P3e aceitas as sugestões, sobra o cartão sem pista e a vez passa ao pedido à IA: " + api.cmPassoDaVez());
    ok(cheio(api, "btnCmPrompt") && /cm-proximo/.test(api.$("btnCmPrompt").className) && cinza(api, "btnCmGravar")
       && !/cm-sugerido/.test(api.$("btnCmUsarSugestoes").className),
       "P4 sem sugestão à espera: o passo 1 é o cheio; gravar fica cinza");
    ok(api.$("cmSugere").hidden === false && api.$("btnCmSugAceitar").hidden === true
       && /1 cartão\(ões\) sem destino e sem sugestão/.test(api.$("cmSugereTxt").textContent) && /cm-sugerido/.test(api.$("btnCmSugIa").className),
       "P4a a faixa oferece só a IA: " + api.$("cmSugereTxt").textContent);
    api.$("cmDiscGeral").value = "Controle Externo";
    api.cmTudoGeral();
    ok(api.cmPassoDaVez() === 3 && cheio(api, "btnCmGravar") && cinza(api, "btnCmPrompt") && api.$("cmSugere").hidden === true,
       "P2 todos com destino: só o gravar é cheio, e a faixa some");
  }

  /* ---------- P5–P7: a lista longa, em partes ---------- */
  {
    const linhas = Array.from({ length: 95 }, (_, i) => "Pergunta numero " + (i + 1) + "? :: Resposta " + (i + 1));
    const api = await abrir(linhas);
    const itens = api.cmItensAtuais();
    ok(itens.length === 95, "P5-pre esperava 95 cartões, veio " + itens.length);
    ok(api.cmPassoDaVez() === 1 && /a IA recebe em 3 partes de até 40/.test(api.$("cmDica").textContent)
       && /parte 1 de 3/.test(api.$("cmPromptSub").textContent) && /\(3 partes\)/.test(api.$("btnCmSugIa").textContent),
       "P5 a dica, o passo 1 e a faixa avisam das 3 partes antes de copiar: " + api.$("cmDica").textContent);
    api.cmGerarPrompt();
    const L = api.cmLotesAtual();
    ok(L && L.partes.length === 3 && L.copiada === 0 && api.cmPassoDaVez() === 2 && cheio(api, "btnCmColar") && cinza(api, "btnCmPrompt"),
       "P5a copiada a parte 1: o passo da vez é colar, e ele é o cheio");
    ok(/Parte 1 de 3 copiada/.test(api.$("cmDica").textContent) && /parte 1 de 3/.test(api.$("cmColarSub").textContent),
       "P5b a dica e o passo 2 dizem de qual parte é a resposta esperada: " + api.$("cmDica").textContent);
    ok(api.$("cmPartes").hidden === false && api.$("cmPartes").querySelectorAll("button").length === 3,
       "P5c aparecem as fichas das 3 partes");

    /* P6: colar o próprio pedido */
    api.cmAbrirColar();
    ok(api.$("cmColarParte").hidden === false && /parte 1 de 3/.test(api.$("cmColarParte").textContent), "P6-pre a caixa de colar diz de qual parte é a resposta");
    const marca = String(api.t("cm_prompt")).split("\n")[0];
    api.$("cmColarTexto").value = "PARTE 1 DE 3 (40 cartões).\n\n" + marca + "\n\nFORMATO\n~ <número do cartão> :: <disciplina> > <tópico>\n\nCARTÕES\n[1] Pergunta numero 1?\n[2] Pergunta numero 2?";
    api.cmConferirColagem();
    ok(api.$("btnCmColarOk").disabled === true && /Isto é o pedido \(o prompt\), não a resposta da IA/.test(api.$("cmColarAviso").textContent),
       "P6 colar o pedido: a tela diz, e o botão de aplicar fica desligado: " + api.$("cmColarAviso").textContent);
    api.cmAplicarColagem();
    ok(itens.every((x) => !x.destino) && api.$("dlgCmColar").open === true, "P6a aplicar com o pedido colado não muda nada e não fecha a caixa");

    /* P7: a resposta da parte 1 */
    api.$("cmColarTexto").value = Array.from({ length: 40 }, (_, i) => "~ " + (i + 1) + " :: Direito Financeiro > Restos a pagar").join("\n");
    api.cmConferirColagem();
    ok(api.$("btnCmColarOk").disabled === false, "P7-pre a resposta de verdade religa o botão");
    api.cmAplicarColagem();
    const L2 = api.cmLotesAtual();
    ok(itens.slice(0, 40).every((x) => x.destino) && itens.slice(40).every((x) => !x.destino) && L2.feitas[0] === true && L2.feitas[1] === false
       && api.cmParteDaVez() === 1 && api.cmPassoDaVez() === 1,
       "P7 a resposta da parte 1 marca a parte 1, e a da vez passa à 2");
    ok(/Agora copie a parte 2 de 3/.test(api.$("cmDica").textContent) && /parte 2 de 3/.test(api.$("cmPromptSub").textContent) && cheio(api, "btnCmPrompt")
       && /✓ 1/.test(api.$("cmPartes").textContent),
       "P7a a dica e o passo 1 apontam a parte 2; a ficha 1 tem ✓: " + api.$("cmDica").textContent);
    api.cmGerarPrompt();
    ok(api.cmLotesAtual().copiada === 1, "P7b o passo 1 copia a parte 2");

    /* a resposta da parte 3 colada quando a copiada era a 2: vale, com aviso, e só a 3 ganha ✓ */
    api.cmAbrirColar();
    api.$("cmColarTexto").value = Array.from({ length: 15 }, (_, i) => "~ " + (81 + i) + " :: Controle Externo").join("\n");
    api.cmConferirColagem();
    ok(/Esta resposta é da parte 3, e a última copiada foi a 2/.test(api.$("cmColarAviso").textContent),
       "P7c a resposta de outra parte é dita: " + api.$("cmColarAviso").textContent);
    api.cmAplicarColagem();
    const L3 = api.cmLotesAtual();
    ok(L3.feitas[2] === true && L3.feitas[1] === false && itens.slice(80).every((x) => x.destino && x.destino.topico === api.CM_GERAL)
       && api.cmParteDaVez() === 1,
       "P7d só a parte 3 ganhou ✓; a 2 continua a da vez: " + JSON.stringify(L3.feitas));
    /* a ficha copia a parte de novo */
    api.$("cmPartes").querySelectorAll("button")[1].onclick();
    ok(api.cmLotesAtual().copiada === 1 && api.cmPassoDaVez() === 2, "P7e tocar na ficha 2 copia a parte 2");
    api.cmAbrirColar();
    api.$("cmColarTexto").value = Array.from({ length: 40 }, (_, i) => "~ " + (41 + i) + " :: Direito Financeiro > Restos a pagar").join("\n");
    api.cmAplicarColagem();
    ok(itens.every((x) => x.destino) && api.cmPassoDaVez() === 3 && cheio(api, "btnCmGravar") && /opcional/.test(api.$("cmPromptSub").textContent),
       "P7f todas respondidas: gravar é o da vez, e o passo 1 volta a dizer 'opcional'");
    api.cmLimpar();
    ok(api.cmLotesAtual() === null && api.$("cmPartes").hidden === true, "P7g limpar os destinos esquece as partes");
  }

  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };

if (require.main === module) {
  testes().then((f) => {
    f.forEach((x) => console.log("  FALHA  " + x));
    console.log(f.length ? "\ncm-tela-partes: " + f.length + " FALHA(S)\n" : "\ncm-tela-partes: ok (" + f.quantas + " verificações)\n");
    process.exit(f.length ? 1 : 0);
  }).catch((e) => { console.log("  FALHA  " + (e && e.stack || e)); process.exit(1); });
}
