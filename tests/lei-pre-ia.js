/* =====================================================================
 * NADA DE LEI SAI SEM PROVA, E A IA NA REVISÃO DA COLAGEM (19.232.0)
 *
 * O RELATO: a Lei 5.900/1996 de Alagoas salva do LegisWeb. "MULTA - equivalente a 50% (cinquenta por cento) do valor do
 * imposto." (arts. 80, 81, 82) era apagada como cabeçalho de página; o índice do começo terminava com "ANEXO I …" e
 * "ANEXO II …", que viravam anexos e engoliam o preâmbulo. E: "onde está o botão de pedir ajuda para a IA decidir o que
 * precisa ser feito? Criar uma interface de correção onde a IA ajude a corrigir os pontos apontados".
 *
 * O QUE PRECISA SER VERDADE:
 *  Z1. linha com percentual, valor, "por cento", "equivalente a N" ou que começa com Multa/Pena nunca é cabeçalho; o
 *      cabeçalho de verdade continua saindo;
 *  Z2. sugestão de apagar que alcança linha assim vem desmarcada, diz quais linhas, e a revisão avisa (grave se marcada);
 *  Z3. título de anexo antes do primeiro artigo não é anexo (o preâmbulo fica); o anexo depois dos artigos continua;
 *  I1. o pedido à IA leva os pontos e as sugestões com as linhas numeradas, as regras e o formato — não a lei inteira;
 *  I2. a resposta é lida: ação por sugestão (com "NÃO APLICAR" acentuado), ação por ponto, evidência conferida perto da
 *      linha dita; id que não existe e ação que não vale para o item são recusados;
 *  I3. "usar todas as conferidas" aplica só as com prova; "usar" uma a uma; a sem prova pede "mesmo assim";
 *  I4. a tela mostra o botão e o painel; lida a resposta, cada item com a decisão e a prova;
 *  I5. confirmada a revisão, a decisão que veio da IA vai para o histórico com o caminho "ia".
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const NL = String.fromCharCode(10);
  const MULTA = "MULTA - equivalente a 50% (cinquenta por cento) do valor do imposto.";
  const CAB = "Diário Oficial do Estado de Teste - Edição Extra";
  const montar = () => {
    const L = ["ANEXO I – TABELA DE ALÍQUOTAS", "ANEXO II – LISTA DE MERCADORIAS", "O GOVERNADOR DO ESTADO DE TESTE, faço saber que a Assembleia Legislativa decreta e eu sanciono a seguinte Lei:"];
    for (let i = 1; i <= 30; i++) {
      L.push("Art. " + i + (i < 10 ? "º" : ".") + " Falta de recolhimento do imposto no caso " + i + " previsto nesta Lei:");
      if (i % 4 === 1) L.push(MULTA);
      if (i % 6 === 0) L.push(CAB);
    }
    L.push("ANEXO I – TABELA DE ALÍQUOTAS", "1 Mercadorias em geral 17", "2 Cesta básica 7");
    return L.join(NL);
  };
  const texto = montar();
  const { api } = rodar();
  api.matIniciar && api.matIniciar(); api.leiIniciar && api.leiIniciar();

  /* Z1 / Z3 */
  const pre = api.leiPreprocessar(texto);
  const cabs = pre.mudancas.filter((m) => m.grupo === "cabecalho");
  const L = texto.split(NL);
  const linhaDe = (x) => L.indexOf(x) + 1;
  ok(!cabs.some((m) => m.linhas.some((ln) => L[ln - 1] === MULTA)), "Z1 a linha da multa (com percentual) não é cabeçalho");
  ok(cabs.some((m) => m.linhas.length >= 4 && m.linhas.every((ln) => L[ln - 1] === CAB)), "Z1a o cabeçalho de verdade continua saindo: " + JSON.stringify(cabs.map((m) => m.linhas)));
  ok(api.LEI_RE_SINAL_CONTEUDO.test("Pena - reclusão, de 2 a 5 anos") && api.LEI_RE_SINAL_CONTEUDO.test("multa de R$ 500,00") && !api.LEI_RE_SINAL_CONTEUDO.test(CAB),
    "Z1b o sinal de texto de lei: pena, valor, percentual — não o cabeçalho");
  const anx = pre.mudancas.filter((m) => m.grupo === "anexo");
  ok(anx.length === 1 && anx[0].linhas[0] > linhaDe("O GOVERNADOR DO ESTADO DE TESTE, faço saber que a Assembleia Legislativa decreta e eu sanciono a seguinte Lei:"),
    "Z3 o título de anexo antes do Art. 1º não vira anexo (o preâmbulo fica); o do fim continua: " + JSON.stringify(anx.map((m) => m.linhas)));

  /* Z2: o sumário com uma linha de percentual vem desmarcado e avisado */
  {
    const pt = (k) => " " + ".".repeat(k);
    const S = ["SUMÁRIO"];
    for (let i = 1; i <= 9; i++) S.push("CAPÍTULO " + i + " - DAS DISPOSIÇÕES DO TEMA " + i + pt(12) + " " + (i + 2));
    S.push("Alíquota de 17% nas operações internas" + pt(10) + " 14");
    for (let i = 1; i <= 12; i++) S.push("Art. " + i + "º Texto do artigo " + i + ".");
    const t2 = S.join(NL);
    const p2 = api.leiPreprocessar(t2);
    const sm = p2.mudancas.filter((m) => m.grupo === "sumario")[0];
    ok(sm && sm.mantido === true && (sm.riscoLei || []).length === 1 && S[sm.riscoLei[0] - 1].indexOf("17%") >= 0, "Z2 o sumário que alcança linha com percentual vem desmarcado, com a linha anotada");
    api.leiRevisarColagemAbrir({ modo: "criar", texto: t2, pre: api.leiPreAnalisar(t2).pre, aoConfirmar: () => {} });
    const c2 = api.leiPreCtxAtual();
    ok(c2.decisoes[sm.id] === false && /com cara de texto de lei/.test(api.$("leiPreComo").textContent), "Z2a a revisão avisa e a sugestão não está marcada: " + api.$("leiPreComo").textContent.slice(0, 200));
    c2.decisoes[sm.id] = true;
    const como = api.leiComoConferencias(c2, api.leiAplicarPreprocesso(t2, c2.pre.mudancas, c2.decisoes), []);
    const r = como.conferir.filter((p) => p.tipo === "risco_lei")[0];
    ok(r && r.gravidade === "grave" && r.marcadas === 1, "Z2b marcada pela pessoa, o aviso fica grave");
    api.leiPreCancelar();
  }

  /* I1: o pedido */
  api.leiRevisarColagemAbrir({ modo: "criar", texto, pre: api.leiPreAnalisar(texto).pre, aoConfirmar: () => {} });
  const c = api.leiPreCtxAtual();
  const cab = c.pre.mudancas.filter((m) => m.grupo === "cabecalho")[0];
  const an = c.pre.mudancas.filter((m) => m.grupo === "anexo")[0];
  const pedido = api.lpiPedido(c);
  ok(pedido.indexOf("[SUGESTAO " + cab.id + "]") >= 0 && pedido.indexOf("[SUGESTAO " + an.id + "]") >= 0 && /\[colado\] \d+ ▸ /.test(pedido) && /NÃO reescreva a lei/.test(pedido) && /\[FIM\]/.test(pedido),
    "I1 o pedido traz cada sugestão com o id, as linhas numeradas (▸ a alterada), a regra de não reescrever e o formato");
  ok(pedido.indexOf("Art. 17. Falta de recolhimento do imposto no caso 17") < 0, "I1a só os trechos das sugestões, não a lei inteira");

  /* I2: a leitura */
  const lc = cab.linhas[0];
  const resp = ["Segue:", "[SUGESTAO " + cab.id + "]", "ACAO: NÃO APLICAR", "MOTIVO: parece cabeçalho, mas quero manter", "EVIDENCIA: " + lc + " «Diário Oficial do Estado de Teste»",
    "[SUGESTAO " + an.id + "]", "AÇÃO: DESCARTAR", "MOTIVO: tabela repetida", "EVIDÊNCIA: " + an.linhas[0] + " «TABELA DE ALÍQUOTAS»",
    "[SUGESTAO " + cab.id + "]", "ACAO: SEPARAR", "EVIDENCIA: " + lc + " «Diário Oficial»",
    "[SUGESTAO inexistente:9]", "ACAO: APLICAR",
    "[PONTO 1]", "ACAO: Corrigir à mão", "DIAGNOSTICO: o artigo 3 está colado", "EVIDENCIA: " + (lc + 30) + " «Falta de recolhimento do imposto no caso 1 »", "FONTE: https://exemplo.gov.br/lei",
    "[FIM]"].join(NL);
  const r = api.lpiLer(resp, c);
  const s1 = r.sugs[0], s2 = r.sugs[1], s3 = r.sugs[2], s4 = r.sugs[3];
  ok(!r.erro && r.sugs.length === 4 && r.pontos.length === 1, "I2 quatro sugestões e um ponto lidos: " + JSON.stringify({ e: r.erro, s: r.sugs.length, p: r.pontos.length }));
  ok(s1.acao === "NAO_APLICAR" && s1.valor === false && s1.evidOk === true, "I2a 'NÃO APLICAR' acentuado, com a evidência conferida na linha dita: " + JSON.stringify({ a: s1.acao, v: s1.valor, e: s1.evid }));
  ok(s2.acao === "DESCARTAR" && s2.valor === "descartar" && s2.evidOk === true, "I2b o anexo: DESCARTAR (com 'AÇÃO' e 'EVIDÊNCIA' acentuados)");
  ok(s3.erro === "acao" && s4.erro === "id", "I2c SEPARAR num cabeçalho e um id que não existe são recusados");
  const p1 = r.pontos[0];
  ok(p1.n === 1 && p1.acao === "CORRIGIR_A_MAO" && p1.evidOk === false && /exemplo\.gov\.br/.test(p1.fonte), "I2d o ponto: 'Corrigir à mão', a fonte, e o trecho citado longe da linha dita não confere");

  /* I3: usar */
  const st = api.lpiEstado(c);
  st.resp = resp;
  api.lpiLerResposta();
  ok(api.lpiUsar("inexistente:9") === false && api.lpiUsar(cab.id + "x") === false, "I3 id inválido não se usa");
  const nUsadas = api.lpiUsarTodas();
  ok(nUsadas === 2 && c.decisoes[cab.id] === false && c.decisoes[an.id] === "descartar" && st.aplicadas[cab.id] === false, "I3a 'usar todas as conferidas': as duas com prova: " + nUsadas);
  st.res.sugs[0].evidOk = false;
  c.decisoes[cab.id] = true;
  ok(api.lpiUsar(cab.id) === false && c.decisoes[cab.id] === true && api.lpiUsar(cab.id, true) === true && c.decisoes[cab.id] === false, "I3b sem prova, só 'mesmo assim'");

  /* I4: a tela */
  api.lpiLerResposta();
  ok(api.$("leiPreIa").hidden === false && api.$("btnLeiPreIa").hidden === false && /Pedir à IA/.test(api.$("leiPreIa").textContent), "I4 o botão e o painel da IA aparecem na revisão");
  const res = api.$("leiPreIa").querySelectorAll("div").filter((x) => x.id === "lpiRes")[0];
  ok(res && /Ponto 1 — corrigir à mão/.test(res.textContent) && /linha \d+ NÃO confere/.test(res.textContent) && /escolha da IA em uso/.test(res.textContent),
    "I4a lida a resposta, cada item com a decisão e a prova: " + (res && res.textContent.slice(0, 300)));

  /* I5: o histórico */
  api.leiPreConfirmar();
  const dec = api.decLer().filter((d) => d.regra === "colagem.cabecalho").slice(-1)[0];
  ok(dec && dec.via === "ia" && dec.decisao === "recusou", "I5 a decisão que veio da IA vai para o histórico com o caminho 'ia': " + JSON.stringify(dec && { v: dec.via, d: dec.decisao }));

  /* I6 (19.245.0): A ESCOLHA DA IA QUE PIORA A LEI NÃO ENTRA SOZINHA (o relato da Resolução CGIBS 6: a IA recusou as 29
   * junções "art. 521 a cada débito…" e a lei foi de 617 artigos e 0 pontos a 645 artigos e 40 problemas de numeração) */
  {
    const T = [];
    for (let i = 1; i <= 30; i++) {
      if (i === 10) T.push("Art. 10. O valor será reduzido nos percentuais estabelecidos pelo § 1º do", "art. 5 a cada débito do imposto devido.");
      else if (i === 20) T.push("Art. 20. O prazo será o fixado no", "Art. 3 desta Lei, contado da data da ciência.");
      else T.push("Art. " + i + (i < 10 ? "º" : ".") + " Texto do artigo " + i + " sobre o imposto.");
    }
    const t6 = T.join(NL);
    api.leiRevisarColagemAbrir({ modo: "criar", texto: t6, pre: api.leiPreAnalisar(t6).pre, aoConfirmar: () => {} });
    const c6 = api.leiPreCtxAtual();
    const rems = c6.pre.mudancas.filter((m) => m.grupo === "remissao");
    const mi = rems.filter((m) => m.motivo === "minuscula")[0], sq = rems.filter((m) => m.motivo === "sequencia")[0];
    ok(mi && sq && c6.decisoes[mi.id] === true && c6.decisoes[sq.id] === true, "I6-pre as duas junções sugeridas e aceitas: " + JSON.stringify(rems.map((m) => m.motivo)));
    const p6 = api.lpiPedido(c6);
    ok(p6.indexOf("[SUGESTAO " + mi.id + "]") < 0 && p6.indexOf("[SUGESTAO " + sq.id + "]") >= 0, "I6 o 'art.' minúsculo (junção certa) não vai à IA; o outro vai");
    ok(/O QUE CADA AÇÃO FAZ: APLICAR = a linha marcada é JUNTADA/.test(p6) && /SE APLICAR, FICA: «Art\. 20\. O prazo será o fixado no Art\. 3 desta Lei/.test(p6),
      "I6a o pedido diz o que APLICAR e NAO_APLICAR fazem, e como a linha fica");
    const antes = api.lpiNota(c6, c6.decisoes);
    const resp6 = ["[SUGESTAO " + mi.id + "]", "ACAO: NAO_APLICAR", "EVIDENCIA: " + mi.linhas[0] + " «art. 5 a cada débito»",
      "[SUGESTAO " + sq.id + "]", "ACAO: NAO_APLICAR", "MOTIVO: parece artigo", "EVIDENCIA: " + sq.linhas[0] + " «Art. 3 desta Lei»", "[FIM]"].join(NL);
    const st6 = api.lpiEstado(c6);
    st6.resp = resp6;
    api.lpiLerResposta();
    ok(st6.res.sugs[0].erro === "certa" && st6.res.sugs[1].valor === false && st6.res.sugs[1].evidOk, "I6b a recusa da junção certa é ignorada; a outra é lida, com prova");
    const n6 = api.lpiUsarTodas();
    ok(n6 === 0 && c6.decisoes[sq.id] === true && c6.decisoes[mi.id] === true && st6.piora && st6.piora[sq.id], "I6c 'usar todas': a recusa que piora a lei NÃO entra (as junções ficam): " + n6);
    const depois = api.lpiNota(c6, Object.assign({}, c6.decisoes, { [sq.id]: false }));
    ok(antes && depois && depois.num > antes.num && /problemas de numeração: 0 → [1-9]/.test(st6.piora[sq.id]), "I6d o porquê em números: " + st6.piora[sq.id]);
    const box6 = api.$("leiPreIa").querySelectorAll("div").filter((x) => x.id === "lpiRes")[0];
    ok(box6 && /ficaram de fora porque deixariam a lei com mais problemas/.test(box6.textContent) && /Não usada: pioraria a lei/.test(box6.textContent) && /usar mesmo assim \(conferi na fonte\)/.test(box6.textContent),
      "I6e a tela diz que ficou de fora, por quê, e oferece 'usar mesmo assim'");
    ok(api.lpiUsar(sq.id) === false && c6.decisoes[sq.id] === true, "I6f 'usar' um a um também não piora sem querer");
    ok(api.lpiUsar(sq.id, true, true) === true && c6.decisoes[sq.id] === false, "I6g 'usar mesmo assim (conferi na fonte)' usa");
    /* o desfazer: a IA que melhora entra, e "desfazer" volta tudo */
    const resp7 = ["[SUGESTAO " + sq.id + "]", "ACAO: APLICAR", "EVIDENCIA: " + sq.linhas[0] + " «Art. 3 desta Lei»", "[FIM]"].join(NL);
    st6.resp = resp7; api.lpiLerResposta();
    ok(api.lpiUsarTodas() === 1 && c6.decisoes[sq.id] === true && api.$("btnLpiDesfazer"), "I6h a escolha que melhora entra, com '↶ desfazer as escolhas da IA'");
    ok(api.lpiDesfazer() === true && c6.decisoes[sq.id] === false, "I6i desfazer volta as escolhas ao que eram");
    api.leiPreCancelar();
  }

  /* I7 (19.246.0): MENOS TEXTO, MAIS ELEMENTOS — e só o incerto vai à IA */
  {
    const T = [];
    for (let i = 1; i <= 30; i++) {
      if (i === 10) T.push("Art. 10. O valor será reduzido nos percentuais estabelecidos pelo § 1º do", "art. 5 a cada débito do imposto devido.");
      else if (i === 20) T.push("Art. 20. O prazo será o fixado no", "Art. 3 desta Lei, contado da data da ciência.");
      else T.push("Art. " + i + (i < 10 ? "º" : ".") + " Texto do artigo " + i + " sobre o imposto.");
    }
    const t7 = T.join(NL);
    api.leiRevisarColagemAbrir({ modo: "criar", texto: t7, pre: api.leiPreAnalisar(t7).pre, aoConfirmar: () => {} });
    const c7 = api.leiPreCtxAtual();
    const rems = c7.pre.mudancas.filter((m) => m.grupo === "remissao");
    const mi = rems.filter((m) => m.motivo === "minuscula")[0], sq = rems.filter((m) => m.motivo === "sequencia")[0];
    /* a junção recusada vira artigo falso: o cartão desenha a junção e o topo junta todas */
    c7.decisoes[mi.id] = false;
    api.leiPrePintar();
    const pn = api.$("leiPreNumeracao");
    const junta = api.$("leiPreJunta_" + mi.id);
    ok(pn.hidden === false && api.$("leiPreJuntaTopo") && api.$("btnLeiPreJuntarTodas") && junta && api.$("btnLeiPreJuntar_" + mi.id),
      "I7 a junção recusada aparece no cartão da numeração, com '↩ juntar' e o 'juntar as N' no topo");
    ok(junta && /↩ 11/.test(junta.textContent) && /fica:/.test(junta.textContent) && /pelo § 1º do art\. 5 a cada débito/.test(junta.textContent),
      "I7a a junção desenhada: a linha que sobe (↩) e como fica: " + (junta && junta.textContent.slice(0, 200)));
    ok(api.leiPreRecusadas(c7).some((x) => x.m.id === mi.id), "I7b a recusada é achada");
    api.$("btnLeiPreJuntarTodas").onclick();
    ok(c7.decisoes[mi.id] === true && !api.$("leiPreNumeracao").querySelectorAll("div").some((x) => x.id === "leiPreJuntaTopo"), "I7c 'juntar as N' junta e o aviso some");
    /* só o incerto vai à IA: a troca segura (página) não; se a IA responder sobre ela, nada muda */
    const pag = { id: "pagX", grupo: "pagina", linhas: [3], ocorrencias: 1, antes: "3", depois: "" };
    c7.pre.mudancas.push(pag);
    c7.decisoes.pagX = true;
    const p7 = api.lpiPedido(c7);
    ok(api.lpiVaiIa(pag) === false && api.lpiVaiIa(sq) === true && p7.indexOf("[SUGESTAO pagX]") < 0, "I7d a troca segura não vai à IA");
    const st7 = api.lpiEstado(c7);
    st7.resp = ["[SUGESTAO pagX]", "ACAO: NAO_APLICAR", "EVIDENCIA: 3 «Art. 3º Texto»",
      "[SUGESTAO " + sq.id + "]", "ACAO: APLICAR", "EVIDENCIA: " + sq.linhas[0] + " «Art. 3 desta Lei»", "[FIM]"].join(NL);
    c7.decisoes[sq.id] = false;
    api.lpiLerResposta();
    ok(st7.res.sugs[0].erro === "nao_pedida" && st7.res.sugs[1].valor === true, "I7e a resposta sobre o que não foi perguntado é recusada");
    /* a tela: os 3 passos (o 3º em destaque), o placar agora → depois, os selos, a caixa da resposta recolhida */
    const passos = api.$("lpiPassos"), placar = api.$("lpiPlacar"), selos = api.$("lpiSelos");
    const atual = passos && passos.querySelectorAll("li").filter((li) => /atual/.test(li.className));
    ok(atual && atual.length === 1 && /Usar as escolhas/.test(atual[0].textContent), "I7f os 3 passos, o 3º em destaque");
    ok(placar && /Se usar as 1/.test(placar.textContent) && placar.querySelectorAll("span").some((x) => /melhor/.test(x.className) && /→/.test(x.textContent)),
      "I7g o placar mostra agora → depois, a melhora em verde: " + (placar && placar.textContent));
    ok(selos && /↔ 1 para mudar/.test(selos.textContent) && /✗ 1 recusadas/.test(selos.textContent), "I7h os selos contam: " + (selos && selos.textContent));
    const ia7 = () => api.$("leiPreIa");
    ok(!ia7().querySelectorAll("textarea").some((x) => x.id === "lpiResp") && ia7().querySelectorAll("button").some((x) => x.id === "btnLpiOutra"), "I7i lida a resposta, a caixa some e fica 'colar outra resposta'");
    api.$("btnLpiOutra").onclick();
    ok(ia7().querySelectorAll("textarea").some((x) => x.id === "lpiResp"), "I7j 'colar outra resposta' traz a caixa de volta");
    /* (19.247.0) a escolha que piora já nasce separada ao LER: o placar e o "usar todas" não a oferecem */
    c7.decisoes[sq.id] = true;
    st7.resp = ["[SUGESTAO " + sq.id + "]", "ACAO: NAO_APLICAR", "EVIDENCIA: " + sq.linhas[0] + " «Art. 3 desta Lei»", "[FIM]"].join(NL);
    api.lpiLerResposta();
    ok(st7.piora && st7.piora[sq.id] && !ia7().querySelectorAll("button").some((x) => x.id === "btnLpiUsarTodas")
      && ia7().querySelectorAll("button").some((x) => x.id === "btnLpiApesar_" + sq.id.replace(/[^A-Za-z0-9]/g, "_")),
      "I7k a recusa que pioraria já aparece separada ao ler a resposta, sem 'usar todas'");
    api.leiPreCancelar();
  }

  /* I8 (19.247.0): linhas iguais e a divisão repetida que nasceu de uma junção recusada */
  {
    const T = ["LIVRO I", "DO IMPOSTO", "TÍTULO I", "DAS NORMAS GERAIS"];
    for (let i = 1; i <= 12; i++) {
      if (i === 8) T.push("Art. 8º As multas são:", "I - deixar de fazer inscrição no cadastro de que trata o Capítulo I do Título II do", "Livro I: 10 (dez) UPF;", "II - deixar de emitir documento: 5 (cinco) UPF.");
      else T.push("Art. " + i + (i < 10 ? "º" : ".") + " Texto do artigo " + i + " sobre o imposto.");
      if (i === 10) T.push("LIVRO II", "DAS OBRIGAÇÕES", "TÍTULO I", "DOS DEVERES");
    }
    const t8 = T.join(NL);
    api.leiRevisarColagemAbrir({ modo: "criar", texto: t8, pre: api.leiPreAnalisar(t8).pre, aoConfirmar: () => {} });
    const c8 = api.leiPreCtxAtual();
    const rd = c8.pre.mudancas.filter((m) => m.grupo === "remissao" && m.motivo === "divisao")[0];
    ok(rd, "I8-pre a junção 'Livro I: 10 (dez) UPF;' é sugerida");
    if (rd) {
      c8.decisoes[rd.id] = false;
      api.leiPrePintar();
      const como = api.$("leiPreComo");
      const j = como.querySelectorAll("div").filter((x) => x.id === "leiPreJunta_" + rd.id)[0];
      ok(/Divisão repetida: LIVRO I/.test(como.textContent) && j && /Livro I: 10 \(dez\) UPF/.test(j.textContent),
        "I8 a divisão repetida mostra a junção recusada que a criou: " + como.textContent.slice(0, 160));
      ok(api.leiPreRecusadasDivisao(c8, { itens: [{ div: "LIVRO II" }] }).length === 0, "I8a 'LIVRO II' não casa com 'Livro I:'");
      j.querySelectorAll("button").filter((b) => b.id === "btnLeiPreJuntar_" + rd.id)[0].onclick();
      ok(c8.decisoes[rd.id] === true && !/Divisão repetida/.test(api.$("leiPreComo").textContent), "I8b '↩ juntar' junta e a divisão repetida some");
    }
    api.leiPreCancelar();
    /* linhas iguais: a k-ésima linha do texto limpo é a k-ésima recusada com o mesmo texto */
    const U = [];
    for (let i = 1; i <= 30; i++) {
      if (i === 10 || i === 20) U.push("Art. " + i + ". Aplica-se o disposto no", "art. 26; e");
      else U.push("Art. " + i + (i < 10 ? "º" : ".") + " Texto do artigo " + i + " sobre o imposto.");
    }
    const u8 = U.join(NL);
    api.leiRevisarColagemAbrir({ modo: "criar", texto: u8, pre: api.leiPreAnalisar(u8).pre, aoConfirmar: () => {} });
    const cu = api.leiPreCtxAtual();
    const rs = cu.pre.mudancas.filter((m) => m.grupo === "remissao").sort((a, b) => a.linhas[0] - b.linhas[0]);
    rs.forEach((m) => { cu.decisoes[m.id] = false; });
    const res = api.leiAplicarPreprocesso(cu.texto, cu.pre.mudancas, cu.decisoes);
    const artsU = api.leiLerLei(res.texto, { recusados: {} }).artigos;
    const linhasU = String(res.texto).split(NL);
    const falsos = artsU.filter((a) => String(a.numCru) === "26" && /^art\. 26; e/.test(String(linhasU[a.linha - 1] || "").trim()));
    const achados = falsos.map((a) => (api.leiPreRecusadasNum(cu, res, artsU, { linha: a.linha }, null)[0] || {}).linha);
    ok(rs.length === 2 && falsos.length === 2 && achados[0] === rs[0].linhas[0] && achados[1] === rs[1].linhas[0],
      "I8c 'art. 26; e' duas vezes: cada artigo falso aponta a SUA linha: " + JSON.stringify({ r: rs.map((m) => m.linhas[0]), a: achados }));
    api.leiPreCancelar();
  }

  /* os textos, nas duas línguas */
  ["lpi_bt", "lpi_sm", "lpi_aj", "lpi_copiar", "lpi_ler", "lpi_pedido", "lpi_usar_todas", "lpi_usar", "lpi_usar_mesmo", "lpi_ev_ok", "lpi_ev_nao", "lpi_r_formato",
    "lpi_acao_seguir", "lpi_acao_corrigir_a_mao", "lpi_acao_nao_aplicar", "lpi_piora", "lpi_piora_resumo", "lpi_usar_apesar", "lpi_desfazer", "lpi_desfeito", "lpi_r_certa", "lpi_efeito_remissao", "lpi_usadas_piora", "lpi_passo_1", "lpi_passo_3", "lpi_outra", "lpi_placar_se", "lpi_placar_num", "lpi_selo_muda", "lpi_selo_piora", "lpi_bloco_ok", "lpi_bloco_erro", "lpi_r_nao_pedida", "lpi_prova", "lpi_linhas", "lei_pre_juntar_bt", "lei_pre_juntar_todas", "lei_pre_juntar_topo", "lei_pre_juntar_fica", "lei_pre_juntou", "lei_pre_num_dica", "lei_pre_risco_lei", "lei_como_risco_lei", "lei_como_risco_lei_marcada"].forEach((k) =>
    ["pt", "en"].forEach((l) => { api.setLanguage(l); ok(api.t(k) && api.t(k) !== k, "T falta " + k + " em " + l); }));
  api.setLanguage("pt");

  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };
