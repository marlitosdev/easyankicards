/* =====================================================================
 * O RISCADO DO PLANALTO COM O LINK NO MEIO (19.161.0) — Estatuto da Cidade, art. 53
 *
 * O Planalto risca o artigo revogado com <strike>, mas o link para a lei citada fica FORA do risco, e as linhas só de
 * pontos do artigo citado vêm riscadas sem letra nenhuma. Antes: "Art. 53. (Revogado) Lei nº 7.347, de 24 de julho
 * de 1985 (Revogado pela…)" e um "......." solto, partindo o bloco em dois cards.
 *
 * O QUE PRECISA SER VERDADE:
 *  K1. o link SEM risco entre dois trechos riscados da mesma linha é parte do riscado;
 *  K2. o link vivo (sem riscado dos dois lados) continua vivo;
 *  K3. a linha inteira riscada só de pontos é marcada; a linha de pontos sem risco, não;
 *  K4. o artigo revogado fica "Art. 53. (Revogado pela …)", num card só com o artigo citado;
 *  K5. a redação antiga longa de um artigo que continua é "substituído", não "tabela".
 *
 * (19.219.0) AS SOBRAS DA LC 123/2006 (salva do Planalto): tirado o riscado, sobravam "IV - )", "I -", "§ 8º" sozinhos e
 * "no § 2 deste artigo" (o "º" riscado):
 *  K6. o ordinal riscado colado no número volta a ser texto ("§ 2º"); seguido de outro ordinal (a troca), sai;
 *  K7. o ")" que fecha um parêntese aberto dentro do riscado entra no riscado (não sobra "IV - )");
 *  K8. a linha que ficaria só com o rótulo, seguida do mesmo rótulo vivo, sai inteira (a redação antiga); sem a
 *      repetição, fica como estava;
 *  K9. nenhuma sobra curta de rótulo depois de tirar o riscado.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const { api } = rodar();
  api.matIniciar(); api.leiIniciar();
  const PAG = (corpo) => '<html><head><meta charset="utf-8"></head><body>' + corpo + "</body></html>";
  const ART52 = '<p>Art. 52. Texto vivo do artigo, com a <a href="L1.htm">Lei nº 1.234, de 1990</a> citada.</p>';
  const ART53 = '<p><a name="art53"></a><strike><small>Art. 53. O art. 1<sup>o</sup> da </small></strike>'
    + '<small><a href="https://www.planalto.gov.br/ccivil_03/leis/L7347orig.htm">Lei nº\n7.347, de 24 de julho de 1985</a>'
    + '<strike>, passa a vigorar acrescido de novo inciso III:</strike>&nbsp;&nbsp; </small>'
    + '<a href="MPV.htm"><font size="2">(Revogado pela Medida Provisória nº 2.180-35, de 24.8.2001)</font></a></p>'
    + '<blockquote><p><strike>"Art. 1<sup>o</sup> ..........................</strike></p>'
    + '<p><strike>...................................</strike></p>'
    + '<p><strike><a href="L7347.htm#art1iii">III –</a> à ordem urbanística;</strike></p>'
    + '<p><strike>.............................." (NR)</strike></p></blockquote>'
    + '<p>Art. 54. Outro artigo vivo.</p><p>...................................</p>';
  const r = api.leiTextoDeArquivoHtml(PAG(ART52 + ART53));
  const L = r.texto.split("\n").filter((x) => x.trim());
  const l53 = L.filter((x) => /Art\. 53/.test(x))[0] || "";
  ok(/^~~Art\. 53\. O art\. 1o da Lei nº 7\.347, de 24 de julho de 1985, passa a vigorar acrescido de novo inciso III:~~ \(Revogado pela/.test(l53),
    "K1 o link entre dois riscados entra no riscado: " + l53);
  const l52 = L.filter((x) => /Art\. 52/.test(x))[0] || "";
  ok(l52.indexOf("~~") < 0, "K2 o link vivo continua vivo: " + l52);
  ok(L.some((x) => /^~~\.{10,}~~$/.test(x)), "K3a a linha riscada só de pontos é marcada: " + JSON.stringify(L));
  ok(/^\.{10,}$/.test(L[L.length - 1]), "K3b a linha de pontos sem risco não é marcada");
  /* o riscado só antes (não depois) do link: o link fica */
  const r2 = api.leiTextoDeArquivoHtml(PAG('<p><strike>Texto antigo,</strike> <a href="x.htm">Lei nº 9.999, de 2020</a>, texto vivo.</p>'));
  ok(/~~Texto antigo,~~ Lei nº 9\.999, de 2020, texto vivo\./.test(r2.texto), "K2b com riscado só de um lado, o link fica: " + r2.texto);
  /* K4: a limpeza */
  const P = api.leiPreprocessar(r.texto);
  const it = (P.mudancas || []).filter((m) => m.grupo === "tachado");
  ok(it.length === 1 && it[0].linhas.length === 5 && it[0].depois === "Art. 53. (Revogado pela Medida Provisória nº 2.180-35, de 24.8.2001)",
    "K4 um card só, e o artigo fica com a nota: " + JSON.stringify(it.map((x) => [x.linhas, x.depois])));
  /* K5 */
  const velho = Array.from({ length: 9 }, (_, k) => "<p><strike>" + (k ? "§ " + k + "º Parágrafo antigo " + k + "." : "Art. 42-A. Redação antiga do artigo:") + "</strike></p>").join("");
  const r3 = api.leiTextoDeArquivoHtml(PAG("<p>Art. 42. Vivo.</p>" + velho + "<p>Art. 42-A. Redação nova do artigo.</p><p>Art. 43. Vivo.</p>"));
  const it3 = api.leiAcharTachados(r3.texto.split("\n"));
  ok(it3.length === 1 && it3[0].tipo === "substituido", "K5 a redação antiga longa é 'substituído': " + JSON.stringify(it3.map((x) => x.tipo)));

  /* K6–K9: as sobras da LC 123/2006 */
  const LC = PAG(
    "<p>Art. 1º Esta Lei Complementar estabelece normas gerais, especialmente no que se refere:</p>"
    + "<p>III - ao acesso a crédito;</p>"
    + "<p>IV - <strike>ao cadastro nacional único a que se refere o art. 146, in fine, da Constituição Federal. (Incluído pela Lei Complementar nº 147, de 2014</strike>)</p>"
    + "<p>IV - ao cadastro nacional único a que se refere o § 1º do art. 146. (Redação dada pela Lei Complementar nº 147, de 2014)</p>"
    + "<p>Art. 2º O tratamento será gerido pelas instâncias:</p>"
    + "<p>I - <strike>Comitê Gestor, vinculado ao Ministério da Fazenda; e</strike></p>"
    + "<p><strike>I - Comitê Gestor, vinculado ao Ministério da Economia;</strike></p>"
    + "<p>I - Comitê Gestor, vinculado ao Ministério da Fazenda, para os aspectos tributários;</p>"
    + "<p>§ 3º As entidades referidas no § 2<s>º</s> deste artigo e no § 1<s>o</s>º do art. 1º.</p>"
    + "<p>§ 8º <strike>Os membros serão designados pelos Ministros de Estado.</strike></p>"
    + "<p>§ 8º Os membros do CGSN serão designados pelo Ministro de Estado da Fazenda.</p>"
    + "<p>§ 9º <strike>Texto antigo do parágrafo nono, sem redação nova.</strike></p>"
    + "<p>Art. 3º Outro artigo vivo.</p>");
  const r4 = api.leiTextoDeArquivoHtml(LC);
  const L4 = r4.texto.split("\n");
  const linhaCom = (re) => L4.find((x) => re.test(x)) || "";
  const p3 = linhaCom(/^§ 3º/);
  ok(/no § 2º deste artigo/.test(p3) && !/2~~º~~/.test(p3), "K6 o ordinal riscado colado no número volta a ser texto: " + p3);
  ok(/§ 1~~o~~º do art/.test(p3), "K6a seguido de outro ordinal (a troca do 'o' pelo 'º'), o riscado continua: " + p3);
  const iv = L4.filter((x) => /IV - /.test(x));
  ok(iv.length === 2 && /^~~IV - ao cadastro .*de 2014\)~~$/.test(iv[0]), "K7 o ')' do riscado entra nele e a linha antiga sai inteira: " + iv[0]);
  const viva = (x) => api.leiTirarTachado(x, true).trim();
  const vivas = L4.map(viva).filter(Boolean);
  ok(vivas.filter((x) => /^I - /.test(x)).length === 1 && vivas.filter((x) => /^§ 8º/.test(x)).length === 1 && vivas.some((x) => /^§ 8º Os membros do CGSN/.test(x)),
    "K8 o rótulo da redação antiga ('I -', '§ 8º') sai com ela: " + vivas.filter((x) => /^(I -|§ 8º)/.test(x)).join(" | "));
  ok(vivas.indexOf("§ 9º") >= 0, "K8a sem a repetição logo abaixo, o rótulo fica como estava (§ 9º)");
  ok(!vivas.some((x) => x !== "§ 9º" && x.length <= 8), "K9 nenhuma sobra curta de rótulo: " + vivas.filter((x) => x.length <= 8).join(" | "));
  ok(r4.n === (r4.texto.match(/~~[^~\n]+?~~/g) || []).length, "K9a a contagem de trechos riscados acompanha o ajuste");

  /* K10 (19.220.0): "§ 1º A. A alíquota efetiva…" (LC 123, art. 18) é o § 1º-A, não um segundo § 1º */
  ok(api.leiGrafiaDaLinha("§ 1º A. A alíquota efetiva é o resultado de:") === "§ 1º-A. A alíquota efetiva é o resultado de:"
    && api.leiGrafiaDaLinha("§ 2o B - texto do parágrafo") === "§ 2o-B. texto do parágrafo",
    "K10 o § com letra escrito com espaço vira '§ 1º-A.': " + api.leiGrafiaDaLinha("§ 1º A. A alíquota efetiva é o resultado de:"));
  ok(api.leiGrafiaDaLinha("§ 1º A empresa optante recolherá") === null && api.leiGrafiaDaLinha("§ 1º-A. Já escrito certo.") === null,
    "K10a o § que começa pelo artigo 'A' (e o já escrito certo) não muda");
  const pre = api.leiPreprocessar("Art. 18. O valor devido mensalmente.\n\n§ 1º Para efeito de determinação da alíquota nominal.\n\n§ 1º A. A alíquota efetiva é o resultado de:\n\nArt. 19. Outro.");
  const gra = (pre.mudancas || []).filter((m) => m.grupo === "grafia");
  ok(gra.length === 1 && /^§ 1º-A\. A alíquota/.test(gra[0].depois), "K10b a revisão da colagem sugere a correção: " + JSON.stringify(gra.map((m) => m.depois)));
  falhas.quantas = n;
  return falhas;
}

module.exports = { testes };
