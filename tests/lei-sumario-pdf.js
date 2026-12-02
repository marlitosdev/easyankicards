/* =====================================================================
 * O SUMÁRIO DO PDF E A LINHA PARTIDA (19.228.0)
 *
 * O RELATO: a Resolução CGIBS nº 6/2026 em PDF (252 páginas) entrou com 26.849 linhas. O sumário do começo (560 linhas
 * de "LIVRO I - … ....... 6") virou lei: LIVRO I três vezes, cinco anexos falsos — e o último ("ANEXO V") engolia o
 * preâmbulo verdadeiro até o Art. 1º. Cada linha do PDF virava um parágrafo ("… entre Estados, Distrito" / "Federal e
 * Municípios…"), e as remissões partidas ("nos termos do" / "§ 2º do art. 27.") viravam parágrafos repetidos. A norma
 * nascia com o nome " — ". E depois: "tirar o sumário já existente no texto da lei, que não vai servir ao nosso
 * propósito".
 *
 * O QUE PRECISA SER VERDADE:
 *  S1. o sumário é achado: do título "SUMÁRIO" à última linha com pontilhado (com a entrada que quebrou e o número de
 *      página no meio); sem título, só antes do primeiro artigo (pontilhado de formulário num anexo não é sumário);
 *  S2. na revisão da colagem: o sumário é uma sugestão que TIRA as linhas dele, e nenhuma outra análise o lê (sem
 *      anexo falso, sem preâmbulo engolido); recusar mantém tudo;
 *  S3. a linha partida é juntada: a de cima longa e sem fim de parágrafo, a de baixo sem começo de dispositivo; o §
 *      depois de "do/no" é remissão; "(Art." no fim não fecha a frase; "e"/"ou" sozinho sobe; "NFS-" + "e" junta sem
 *      espaço; inciso, alínea, item e parágrafo novo não; tabela de anexo não; texto colado do Planalto não é tocado;
 *  S4. resolução, portaria e instrução normativa têm nome; sem nome, o título da norma (nunca " — ");
 *  S5. na lei já guardada: aviso "sumário do PDF no texto — tirar", que tira só as linhas dele, depois do OK.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const NL = String.fromCharCode(10);
  const pontos = (k) => " " + ".".repeat(k);
  const tique = () => new Promise((r) => setTimeout(r, 0));
  /* um texto de PDF como o da resolução: uma linha por linha da página, em branco entre elas */
  const PDF = ["1", "RESOLUÇÃO TESTE Nº 6, DE 30 DE ABRIL DE 2026", "SUMÁRIO",
    "RESOLUÇÃO TESTE Nº 6, DE 30 DE ABRIL DE 2026" + pontos(60) + "6",
    "LIVRO I - DAS NORMAS COMUNS" + pontos(70) + "6",
    "TÍTULO I - DAS NORMAS GERAIS" + pontos(68) + "6",
    "CAPÍTULO I - DISPOSIÇÕES PRELIMINARES" + pontos(60) + "6",
    "CAPÍTULO II - DO IMPOSTO SOBRE OPERAÇÕES COM BENS E SERVIÇOS QUE SEJAM REALIZADAS",
    "POR PESSOA FÍSICA NÃO CONTRIBUINTE" + pontos(50) + "7",
    "2",
    "Seção I - Das Hipóteses de Incidência" + pontos(60) + "7",
    "Seção II - Das Imunidades" + pontos(70) + "8",
    "LIVRO II - DAS DISPOSIÇÕES FINAIS" + pontos(60) + "9",
    "ANEXO I - TABELA DE TAXAS" + pontos(70) + "10",
    "ANEXO II - LISTA DE BENS" + pontos(70) + "11",
    "6",
    "Comitê Gestor do Imposto de Teste –",
    "RESOLUÇÃO TESTE Nº 6, DE 30 DE ABRIL DE 2026",
    "O COMITÊ GESTOR DO IMPOSTO DE TESTE, no uso das suas atribuições legais, considerando o disposto no inciso I do",
    "art. 156-B da Constituição Federal, bem como a competência conferida pela Lei Complementar nº 214, de 2025;",
    "RESOLVE:",
    "Art. 1º O Imposto de Teste, de competência compartilhada entre Estados, Distrito Federal e Municípios, de que",
    "trata o art. 156-A da Constituição Federal, será regido pelas disposições contidas neste Regulamento e pelas",
    "normas complementares. (Art. 1º da LC 214/2025)",
    "LIVRO I - DAS NORMAS COMUNS",
    "Art. 2º O imposto incide sobre as seguintes operações realizadas no território nacional por contribuintes: (Art.",
    "5º da LC 214/2025)",
    "I - fornecimento não oneroso ou a valor inferior ao de mercado de bens e serviços adquiridos pelo contribuinte;",
    "ou",
    "II - fornecimento de bens materiais a título de brinde ou bonificação, nos termos do inciso I do caput do art.",
    "26; e",
    "III - emissão de NFS-e, NFS-e Via e DeRE nos termos de ato conjunto da Receita Federal do Brasil e do Comitê NFS-",
    "e, pelas pessoas jurídicas de direito privado.",
    "§ 1º O disposto no caput deste artigo aplica-se também às operações com bens imóveis, observado o disposto no",
    "§ 2º do art. 27.",
    "§ 2º Considera-se operação com bem material o fornecimento de bens tangíveis, observadas as regras a seguir:",
    "a) o fornecimento é tributado na saída do estabelecimento do contribuinte em todas as hipóteses previstas neste",
    "Regulamento;",
    "b) a importação é tributada na entrada.",
    /* um parágrafo longo, partido em 24 linhas: o texto é mesmo partido (o mínimo é 20 junções) */
    "§ 3º O contribuinte deverá manter a escrituração fiscal e os documentos que a comprovem pelo prazo previsto em",
  ].concat(Array.from({ length: 23 }, (_, i) => "regulamento específico do comitê gestor, observadas as regras de guarda eletrônica do item número " + (i + 1) + " e")).concat([
    "seguintes deste parágrafo.",
    "Art. 3º Esta Resolução entra em vigor na data de sua publicação, produzindo efeitos a partir de 1º de janeiro de",
    "2027.",
    "ANEXO I - TABELA DE TAXAS",
    "Código Descrição do bem material sujeito à taxa anual de depreciação prevista neste anexo Taxa",
    "8401 Reatores nucleares e elementos combustíveis sem irradiação para reatores nucleares 10%",
    "ANEXO II - LISTA DE BENS",
    "Item Descrição dos bens com suspensão do pagamento do imposto de teste nos regimes diferenciados",
    "1 Trilhos e demais elementos de vias férreas, classificados na posição 73.02 da Nomenclatura Comum",
  ]).join(NL + NL);

  /* ---- S1 ---- */
  {
    const { api } = rodar();
    const L = PDF.split(NL);
    const s = api.leiAcharSumario(L);
    ok(s && L[s.ini - 1] === "SUMÁRIO" && /ANEXO II - LISTA DE BENS \.+ ?11$/.test(L[s.fim - 1]) && s.entradas === 10 && s.titulo === true,
      "S1 do título SUMÁRIO à última linha com pontilhado, com a entrada quebrada e o número de página: " + JSON.stringify(s && { ini: s.ini, fim: s.fim, n: s.entradas }));
    const semTit = ["Art. 1º Texto.", "ANEXO I - FORMULÁRIO"].concat(Array.from({ length: 10 }, (_, i) => "Campo " + (i + 1) + pontos(30) + (i + 1))).join(NL);
    ok(api.leiAcharSumario(semTit.split(NL)) === null, "S1a pontilhado depois do primeiro artigo, sem título: formulário, não sumário");
    ok(api.leiAcharSumario(["SUMÁRIO", "Capítulo I" + pontos(20) + "1", "Capítulo II" + pontos(20) + "2"]) === null, "S1b com menos de 8 entradas, não é sumário");
  }

  /* ---- S2 / S3 a revisão da colagem ---- */
  {
    const { api } = rodar();
    const pre = api.leiPreprocessar(PDF);
    const gr = (g) => pre.mudancas.filter((m) => m.grupo === g);
    const sum = gr("sumario")[0];
    ok(sum && sum.ini === 5 && /^SUMÁRIO · RESOLUÇÃO TESTE/.test(sum.antes), "S2 o sumário é uma sugestão (do título ao fim): " + JSON.stringify(sum && { ini: sum.ini, fim: sum.fim, antes: sum.antes }));
    const anx = gr("anexo");
    ok(anx.length === 2 && anx.every((m) => m.linhas[0] > sum.fim), "S2a só os dois anexos de verdade (nenhum do sumário): " + anx.map((m) => m.linhas.join("-") + " " + m.titulo).join(" | "));
    const res = api.leiAplicarPreprocesso(PDF, pre.mudancas, {});
    const tx = res.texto;
    ok(!/\.{5}/.test(tx) && !/SUMÁRIO/.test(tx) && /RESOLVE:/.test(tx) && res.anexos.length === 2 && !res.anexos.some((a) => /RESOLVE/.test(a.texto)),
      "S2b aceito: o sumário sai, o preâmbulo fica na lei e nenhum anexo o engole");
    ok(/Art\. 1º O Imposto de Teste, de competência compartilhada entre Estados, Distrito Federal e Municípios, de que trata o art\. 156-A da Constituição Federal, será regido pelas disposições contidas neste Regulamento e pelas normas complementares\. \(Art\. 1º da LC 214\/2025\)/.test(tx),
      "S3 as três linhas do Art. 1º viram um parágrafo");
    ok(/operações realizadas no território nacional por contribuintes: \(Art\. 5º da LC 214\/2025\)/.test(tx), "S3a o '(Art.' no fim da linha não fecha a frase");
    ok(/adquiridos pelo contribuinte; ou\n/.test(tx) && /do caput do art\. 26; e\n/.test(tx), "S3b o 'ou' sozinho sobe, e o 'art.' / '26; e' junta");
    ok(/do Comitê NFS-e, pelas pessoas jurídicas/.test(tx), "S3c 'NFS-' + 'e,' junta sem espaço");
    ok(/observado o disposto no § 2º do art\. 27\.\n/.test(tx) && (tx.match(/^§ 2º/mg) || []).length === 1, "S3d o '§ 2º do art. 27.' depois de 'disposto no' é remissão, e o § 2º de verdade continua parágrafo");
    ok(/\nI - fornecimento/.test(tx) && /\nII - fornecimento/.test(tx) && /\nIII - emissão/.test(tx) && /\na\) o fornecimento é tributado na saída do estabelecimento do contribuinte em todas as hipóteses previstas neste Regulamento;\n/.test(tx) && /\nb\) a importação/.test(tx),
      "S3e incisos e alíneas continuam cada um no seu parágrafo (e a alínea partida junta)");
    ok(/produzindo efeitos a partir de 1º de janeiro de 2027\./.test(tx), "S3f a data partida junta");
    const a1 = res.anexos[0].texto;
    ok(/Taxa\n\n8401 Reatores/.test(a1), "S3g a tabela do anexo não é tocada: " + JSON.stringify(a1.slice(0, 140)));
    ok(api.leiDuplicados(tx).length === 0 && api.leiArtigos(tx).length === 3, "S3h nenhum parágrafo repetido, três artigos");
    /* recusar */
    const dec = {}; dec[sum.id] = false; dec[gr("quebra")[0].id] = false;
    const res2 = api.leiAplicarPreprocesso(PDF, pre.mudancas, dec);
    ok(/SUMÁRIO/.test(res2.texto) && /entre Estados, Distrito Federal e Municípios, de que\n\ntrata o art/.test(res2.texto), "S2c recusar: o sumário e as linhas partidas ficam como vieram");
    /* colagem do Planalto: um parágrafo por linha, com pontuação — nada a juntar */
    const PLAN = Array.from({ length: 40 }, (_, i) => "Art. " + (i + 1) + ". O contribuinte deverá observar o disposto neste artigo e nas normas complementares aplicáveis ao caso.").join(NL);
    ok(!api.leiPreprocessar(PLAN).mudancas.some((m) => m.grupo === "quebra" || m.grupo === "sumario"), "S3i colagem do Planalto não ganha junção nem sumário");
  }

  /* ---- S4 o nome ---- */
  {
    const { api } = rodar();
    const id = (s) => (api.leiIdentificar(s + NL + "Art. 1º Texto.") || {}).nome;
    ok(id("RESOLUÇÃO CGIBS Nº 6, DE 30 DE ABRIL DE 2026") === "Resolução CGIBS 6/2026", "S4 resolução com órgão: " + id("RESOLUÇÃO CGIBS Nº 6, DE 30 DE ABRIL DE 2026"));
    ok(id("PORTARIA Nº 123, DE 5 DE MAIO DE 2025") === "Portaria 123/2025" && id("INSTRUÇÃO NORMATIVA RFB Nº 2.121, DE 15 DE DEZEMBRO DE 2022") === "Instrução Normativa RFB 2.121/2022"
      && id("RESOLUÇÃO CONJUNTA RFB/CGIBS Nº 1, DE 2 DE MAIO DE 2026") === "Resolução Conjunta RFB/CGIBS 1/2026",
      "S4a portaria, instrução normativa e resolução conjunta: " + [id("PORTARIA Nº 123, DE 5 DE MAIO DE 2025"), id("INSTRUÇÃO NORMATIVA RFB Nº 2.121, DE 15 DE DEZEMBRO DE 2022"), id("RESOLUÇÃO CONJUNTA RFB/CGIBS Nº 1, DE 2 DE MAIO DE 2026")].join(" | "));
    ok(id("LEI COMPLEMENTAR Nº 214, DE 16 DE JANEIRO DE 2025") === "LC 214/2025" && id("LEI Nº 8.666, DE 21 DE JUNHO DE 1993") === "Lei 8.666/1993", "S4b as leis continuam como eram");
    ok(api.leiNomeDoTitulo(["1", "", "SUMÁRIO", "REGULAMENTO DO IMPOSTO DE TESTE", "Art. 1º Texto."].join(NL)) === "REGULAMENTO DO IMPOSTO DE TESTE", "S4c sem nome reconhecido: o título da norma");
    ok(api.leiNomeDoTitulo("Art. 1º Texto.") === api.t("lei_nova_sem_nome"), "S4d sem título: 'sem nome', nunca ' — '");
  }

  /* ---- S5 a lei já guardada ---- */
  {
    const { api } = rodar();
    api.matIniciar(); api.leiIniciar();
    api.leiGuardar({ id: "lei_res_teste", nome: "Resolução Teste 6/2026", texto: PDF, notasArtigos: { "1": "a nota" } });
    api.leiAbrirAvulsa("lei_res_teste");
    const bt = api.$("btnLeiSumario");
    ok(bt && /sumário ou índice no texto \(10 entradas\)/.test(bt.textContent), "S5 o aviso na faixa da lei: " + (bt && bt.textContent));
    let p = api.leiTirarSumario();
    await tique();
    ok(/Tirar o sumário \(índice\) desta lei\?/.test(api.$("uiModalMsg").textContent) && /linhas 5–/.test(api.$("uiModalMsg").textContent), "S5a a confirmação diz o que sai");
    api._uiFechar(false);
    await p;
    ok(/SUMÁRIO/.test(api.leiDe("lei_res_teste").texto), "S5b cancelar não muda nada");
    p = api.leiTirarSumario();
    await tique();
    api._uiFechar(true);
    await p;
    const l = api.leiDe("lei_res_teste");
    const S0 = api.leiAcharSumario(PDF.split(NL));
    const esperado = PDF.split(NL).filter((_, i) => i + 1 < S0.ini || i + 1 > S0.fim).join(NL);
    ok(!/SUMÁRIO/.test(l.texto) && !/\.{5}/.test(l.texto) && /RESOLVE:/.test(l.texto) && l.notasArtigos["1"] === "a nota" && api.leiArtigos(l.texto).length === api.leiArtigos(PDF).length,
      "S5c OK: só o sumário sai; artigos e notas ficam");
    ok(l.texto.replace(/\n{3,}/g, "\n\n") === esperado.replace(/\n{3,}/g, "\n\n").replace(/^\s+/, ""), "S5d o resto do texto é exatamente o que era");
    ok(!api.$("btnLeiSumario") || !String(api.$("leiProc").textContent).includes("sumário ou índice"), "S5e o aviso some");
  }
  /* S6 (19.233.0): O ÍNDICE SEM PONTILHADO — confirmado pelos títulos que reaparecem no corpo (LegisWeb) */
  {
    const { api } = rodar();
    const caps = ["DA INCIDÊNCIA", "DO FATO GERADOR", "DA BASE DE CÁLCULO", "DAS ALÍQUOTAS", "DA SUJEIÇÃO PASSIVA", "DAS PENALIDADES", "DAS DISPOSIÇÕES FINAIS"];
    const rom = ["I", "II", "III", "IV", "V", "VI", "VII"];
    const corpo = [];
    caps.forEach((c, i) => { corpo.push("CAPÍTULO " + rom[i] + " - " + c, "Art. " + (2 * i + 1) + "º Texto " + (2 * i + 1) + ".", "Art. " + (2 * i + 2) + "º Texto " + (2 * i + 2) + "."); });
    corpo.push("Governador do Estado", "ANEXO I SUBSTITUIÇÃO TRIBUTÁRIA RELATIVA ÀS OPERAÇÕES ANTECEDENTES", "1 Operações de produtores.");
    const indice = ["ÍNDICE REMISSIVO"].concat(caps.map((c, i) => "CAPÍTULO " + rom[i] + " - " + c + " Art. " + (2 * i + 1) + "° ao " + (2 * i + 2)),
      ["ANEXO I SUBSTITUIÇÃO TRIBUTÁRIA RELATIVA ÀS OPERAÇÕES ANTECEDENTES"]);
    const topo = ["Lei Nº 1 DE 01/01/2020", "Dispõe sobre o imposto."];
    const preamb = ["O Governador do Estado,", "Faz saber que a Assembleia decreta e eu sanciono a seguinte Lei:"];
    const T = topo.concat(indice, [""], preamb, corpo);
    const s6 = api.leiAcharSumario(T);
    ok(s6 && s6.porTitulos && s6.ini === 3 && s6.fim === 3 + indice.length - 1 && s6.entradas === 8 && s6.confirmadas >= 7,
      "S6 o índice sem pontilhado é achado pelos títulos que reaparecem no corpo, do título à última entrada (com o ANEXO): " + JSON.stringify(s6 && { i: s6.ini, f: s6.fim, n: s6.entradas, c: s6.confirmadas }));
    const pre = api.leiPreprocessar(T.join(NL));
    const sm = pre.mudancas.filter((m) => m.grupo === "sumario")[0];
    const res = api.leiAplicarPreprocesso(T.join(NL), pre.mudancas, Object.fromEntries(pre.mudancas.map((m) => [m.id, m.grupo === "anexo" ? "separar" : !m.mantido])));
    ok(sm && !/ÍNDICE REMISSIVO|Art\. 1° ao 2/.test(res.texto) && /Faz saber que a Assembleia decreta/.test(res.texto) && /^Lei Nº 1/.test(res.texto.trim()) && res.anexos.length === 1,
      "S6a na revisão: o índice sai, o título, a ementa e o preâmbulo ficam, e só o anexo de verdade vira anexo");
    /* no corpo, o capítulo e o nome em linhas separadas */
    const corpo2 = [];
    caps.forEach((c, i) => { corpo2.push("CAPÍTULO " + rom[i], c, "Art. " + (i + 1) + "º Texto."); });
    ok(api.leiAcharSumario(indice.concat(preamb, corpo2)) !== null, "S6b confirma também com o nome do capítulo na linha de baixo");
    /* o começo verdadeiro de uma lei não é índice */
    const comeco = ["LIVRO I", "TÍTULO I", "CAPÍTULO I", "Seção I", "Subseção I", "CAPÍTULO II", "Art. 1º Texto.", "Art. 2º Texto.", "CAPÍTULO III", "Art. 3º Texto."];
    ok(api.leiAcharSumario(comeco) === null, "S6c o começo da lei com as divisões seguidas não é índice (não se repetem no corpo)");
    /* títulos que não reaparecem: não é índice */
    const outros = ["ÍNDICE"].concat(["A", "B", "C", "D", "E", "F", "G"].map((x) => "CAPÍTULO " + x + " - TEMA " + x + " Art. 1")).concat(["Art. 1º Texto.", "CAPÍTULO X - OUTRO", "Art. 2º Texto."]);
    ok(api.leiAcharSumario(outros) === null, "S6d sem os títulos no corpo, não é índice");
    /* a lista de divisões DENTRO de um artigo (depois do Art. 1º) não é índice */
    const lista = ["Art. 1º Este Código se divide assim:"].concat(caps.map((c, i) => "CAPÍTULO " + rom[i] + " - " + c + ";"), corpo);
    ok(api.leiAcharSumario(lista) === null, "S6e a lista de capítulos dentro de um artigo não é índice");
  }
  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };
