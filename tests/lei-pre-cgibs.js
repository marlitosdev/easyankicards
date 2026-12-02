/* =====================================================================
 * A RESOLUÇÃO CGIBS 6 EM PDF, NO ACERVO (19.236.0)
 *
 * O terceiro caso real do acervo (252 páginas, 617 artigos, 5 anexos de tabela) mostrou três falhas da limpeza:
 *  - o sumário pontilhado inteiro (563 linhas) ficava, porque títulos do índice como "CAPÍTULO II - DA REDUÇÃO EM
 *    TRINTA POR CENTO…" e "ANEXO V - … 100% DE CRÉDITO…" acionavam a rede de proteção da fase 0;
 *  - "Seção III - Do Transporte Coletivo de Passageiros … Interestadual," (título partido pelo PDF, termina em vírgula)
 *    era tomado por remissão e colado no fim do inciso de cima — a seção sumia da estrutura;
 *  - os números de página dos anexos (206 a 252, sem rodapé ao lado) e o "1" da capa ficavam no texto.
 *
 * O QUE PRECISA SER VERDADE:
 *  C1. sumário cujos títulos de divisão (CAPÍTULO, ANEXO…) têm "%" ou "por cento": sai, sem risco_lei;
 *      a linha do sumário que não é título e tem sinal de lei continua segurando (a proteção não some);
 *  C2. divisão terminada em vírgula logo depois de um dispositivo que FECHOU em ponto: é título, não remissão;
 *      depois de ":" ou ";" (a lista de LIVROs de um Art. 2º) continua sendo item;
 *  C3. número de página: a sequência passa pelo sumário (o "1" da capa sai) e continua nos anexos (+1, espaçado
 *      como página); a numeração de uma tabela no anexo fica;
 *  C4. o cabeçalho da tabela que se repete em cada página do anexo não vira cabeçalho de página.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const NL = String.fromCharCode(10);
  const { api } = rodar();
  const G = (pre, g) => pre.mudancas.filter((m) => m.grupo === g);
  const padrao = (tx) => {
    const pre = api.leiPreprocessar(tx);
    const dec = {};
    pre.mudancas.forEach((m) => { dec[m.id] = m.grupo === "anexo" ? "separar" : !m.mantido; });
    return { pre, res: api.leiAplicarPreprocesso(tx, pre.mudancas, dec) };
  };
  const PT = " ...................................................... ";

  /* a lei de teste: capa "1", sumário com páginas 2 e 3, corpo com páginas 4..15, anexo de tabela com páginas 16..18 */
  const L = ["1", "RESOLUÇÃO Nº 6, DE 2026", "SUMÁRIO",
    "LIVRO I - DAS NORMAS" + PT + "4", "TÍTULO I - DAS NORMAS GERAIS" + PT + "4", "CAPÍTULO I - PRELIMINARES" + PT + "4",
    "CAPÍTULO II - DA REDUÇÃO EM TRINTA POR CENTO DAS ALÍQUOTAS" + PT + "5", "2",
    "CAPÍTULO III - DA REDUÇÃO EM SESSENTA POR CENTO" + PT + "6", "Seção I - Das Hipóteses" + PT + "7",
    "Seção II - Da Hotelaria" + PT + "8", "Seção III - Do Transporte" + PT + "9", "3",
    "ANEXO I - BENS COM 100% DE CRÉDITO PRESUMIDO" + PT + "16",
    "RESOLVE:", "LIVRO I - DAS NORMAS", "TÍTULO I - DAS NORMAS GERAIS", "CAPÍTULO I - PRELIMINARES"];
  let art = 1;
  const corpo = (k) => { for (let q = 0; q < k; q++) L.push("Art. " + art + (art < 10 ? "º" : ".") + " Texto do artigo " + art + " com a redação completa."), art++; };
  for (let p = 4; p <= 15; p++) {
    corpo(9);
    if (p === 6) L.push("CAPÍTULO II - DA REDUÇÃO EM TRINTA POR CENTO DAS ALÍQUOTAS", "Art. " + art++ + ". Fica reduzida a alíquota:", "I - em 30% (trinta por cento);", "VI - serviços de guarda-volumes.",
      "Seção III - Do Transporte Coletivo de Passageiros Rodoviário Intermunicipal e Interestadual,", "Ferroviário, Hidroviário e Aéreo Regional");
    L.push(String(p));
  }
  L.push("ANEXO I - BENS COM 100% DE CRÉDITO PRESUMIDO", "ITEM DESCRIÇÃO NCM/SH");
  let item = 1;
  for (let p = 16; p <= 18; p++) {
    for (let q = 0; q < 3; q++) L.push(String(item), "Bem número " + item + " da lista de bens", "8901.10.00", "Observação do item " + item++);
    L.push(String(p), "ITEM DESCRIÇÃO NCM/SH");
  }
  const tx = L.join(NL);
  const { pre, res } = padrao(tx);
  const linhasDe = (txt) => txt.split(NL);

  /* C1 */
  const sum = G(pre, "sumario")[0];
  ok(sum && !sum.riscoLei && !sum.mantido, "C1 o sumário com '%'/'por cento' nas entradas sai, sem risco_lei: " + JSON.stringify(sum && { r: sum.riscoLei, m: sum.mantido }));
  ok(!/SUMÁRIO/.test(res.texto) && !/\.{10}/.test(res.texto), "C1a nenhum resto do sumário no texto");
  ok((res.texto.match(/DA REDUÇÃO EM TRINTA POR CENTO/g) || []).length === 1, "C1b o título fica uma vez, no corpo");
  {
    const T = ["SUMÁRIO"];
    for (let k = 1; k <= 9; k++) T.push("CAPÍTULO " + k + " - TÍTULO " + k + PT + k);
    T.splice(4, 0, "multa de 20% do valor do imposto devido");
    T.push("Art. 1º Texto.", "Art. 2º Texto.");
    const s2 = G(api.leiPreprocessar(T.join(NL)), "sumario")[0];
    ok(s2 && s2.riscoLei && s2.riscoLei.length === 1 && s2.mantido, "C1c a linha do sumário que NÃO é entrada e tem sinal de lei continua segurando: " + JSON.stringify(s2 && s2.riscoLei));
  }

  /* C2 */
  const remSecao = G(pre, "remissao").filter((m) => /^Seção III/.test(m.antes));
  ok(remSecao.length === 0, "C2 a seção partida depois de um inciso em ponto não é remissão: " + JSON.stringify(remSecao.map((m) => m.motivo)));
  ok(linhasDe(res.texto).some((x) => /^Seção III - Do Transporte/.test(x)), "C2a a seção continua numa linha própria");
  {
    const T = ["Art. 1º Este Código regula os direitos.", "Art. 2º O Código é constituído de 3 Livros:",
      "LIVRO I Estabelece Normas Gerais;", "LIVRO II Regula o Sistema Tributário,", "LIVRO III Regula os Preços Públicos.", "Art. 3º O Código é subordinado à Constituição."];
    const rem = G(api.leiPreprocessar(T.join(NL)), "remissao");
    ok(rem.some((m) => /^LIVRO II/.test(m.antes)), "C2b depois de ';' a divisão em vírgula continua sendo item: " + rem.map((m) => m.antes.slice(0, 12)).join(" | "));
  }

  /* C3 */
  const pag = G(pre, "pagina")[0];
  const nums = (pag ? pag.linhas : []).map((ln) => L[ln - 1]);
  ok(nums.indexOf("1") >= 0, "C3 o '1' da capa sai: " + nums.slice(0, 5).join(","));
  ok(["16", "17", "18"].every((v) => nums.indexOf(v) >= 0), "C3a os números de página do anexo (16 a 18) saem: " + nums.slice(-5).join(","));
  const anx = (res.anexos || [])[0];
  ok(anx && ["1", "2", "9"].every((v) => linhasDe(anx.texto).indexOf(v) >= 0) && ["16", "17", "18"].every((v) => linhasDe(anx.texto).indexOf(v) < 0),
    "C3b a numeração da tabela fica no anexo, só a de página sai");
  {
    /* sem a sequência do corpo, nada sai dos anexos pela sequência */
    const T = ["Art. 1º Texto.", "Art. 2º Texto.", "ANEXO I - TABELA"];
    for (let k = 1; k <= 30; k++) T.push(String(k), "Linha da tabela " + k);
    const p2 = G(api.leiPreprocessar(T.join(NL)), "pagina");
    ok(p2.length === 0, "C3c a tabela numerada sem páginas no corpo fica intacta: " + JSON.stringify(p2.map((m) => m.linhas.length)));
  }

  /* C4 */
  ok(G(pre, "cabecalho").length === 0, "C4 o cabeçalho da tabela do anexo não vira cabeçalho de página: " + G(pre, "cabecalho").map((m) => m.antes).join(" | "));
  ok(anx && (anx.texto.match(/ITEM DESCRIÇÃO NCM\/SH/g) || []).length >= 1, "C4a o cabeçalho da tabela fica no anexo");

  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };
