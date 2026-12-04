/* =====================================================================
 * (19.245.0) O NOME DA DIVISÃO PARTIDO PELO PDF EM QUALQUER PONTO
 *
 * O RELATO (Resolução CGIBS 6, PDF): "TÍTULO III - DOS REGIMES … DE BAGAGEM E DE REMESSAS / INTERNACIONAIS, DAS ZONAS …
 * DOS REGIMES DOS / BENS DE CAPITAL", "Seção I - Do Regime … Estrutura Portuária / (Reporto)", "Seção VIII - … por
 * Famílias / de Baixa Renda": 23 nomes cortados, o resto da linha fora da leitura.
 *
 * O QUE PRECISA SER VERDADE:
 *  N1. o nome partido sem preposição no fim junta (maiúsculas, minúsculas, parênteses, até 3 linhas);
 *  N2. a linha CURTA seguida de outra em maiúsculas é outro cabeçalho sem número ("DO PROCESSO CONTENCIOSO FISCAL" /
 *      "PROCEDIMENTO FISCAL"): não junta;
 *  N3. a linha que abre outro nome ("Das Subvenções Sociais", "I) Das …") e a de dispositivo não juntam;
 *  N4. a nota do Planalto depois do nome vai para a nota; "Produção de efeito" não vira nome;
 *  N5. "do Trabalho e dos Juízes do Trabalho" (minúscula, depois de nome curto) continua juntando;
 *  N6. nada disso muda o texto de nenhum artigo.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const NL = String.fromCharCode(10);
  const { api, janela } = rodar();
  const ler = (L) => (janela.leiLerLei || api.leiLerLei)(L.join(NL), { recusados: {} });
  const rot = (r, re) => (r.divisoes.filter((d) => re.test(d.rotulo))[0] || {}).rotulo || "";

  /* N1 */
  const L1 = ["Art. 1º Disposição inicial.",
    "TÍTULO III - DOS REGIMES ADUANEIROS ESPECIAIS, DOS REGIMES DE BAGAGEM E DE REMESSAS", "",
    "INTERNACIONAIS, DAS ZONAS DE PROCESSAMENTO DE EXPORTAÇÃO E DOS REGIMES DOS", "", "BENS DE CAPITAL", "",
    "CAPÍTULO I - DOS REGIMES ADUANEIROS ESPECIAIS", "", "Art. 2º Texto do artigo dois.",
    "Seção I - Do Regime Tributário para Incentivo à Modernização e à Ampliação da Estrutura Portuária", "", "(Reporto)", "",
    "Art. 3º Texto do artigo três.",
    "Seção II - Dos Produtos de Higiene Pessoal e Limpeza Majoritariamente Consumidos por Famílias", "de Baixa Renda",
    "Art. 4º Texto do artigo quatro."];
  const r1 = ler(L1);
  ok(/DE REMESSAS INTERNACIONAIS, DAS ZONAS DE PROCESSAMENTO DE EXPORTAÇÃO E DOS REGIMES DOS BENS DE CAPITAL$/.test(rot(r1, /^TÍTULO III/)), "N1 o título em 3 linhas junta: " + rot(r1, /^TÍTULO III/));
  ok(/Estrutura Portuária \(Reporto\)$/.test(rot(r1, /^Seção I —/)), "N1a '(Reporto)' entra no nome: " + rot(r1, /^Seção I —/));
  ok(/por Famílias de Baixa Renda$/.test(rot(r1, /^Seção II/)), "N1b 'de Baixa Renda' entra no nome");
  ok(!r1.ajustes.some((a) => a.tipo === "fora"), "N1c nada fica fora da leitura: " + JSON.stringify(r1.ajustes.filter((a) => a.tipo === "fora").map((a) => a.antes)));

  /* N2 / N3 / N4 / N5 */
  const L2 = ["Art. 1º Disposição inicial.",
    "CAPITULO IX", "", "DO PROCESSO CONTENCIOSO FISCAL", "", "PROCEDIMENTO FISCAL", "", "Art. 2º Texto do artigo dois.",
    "Subseção única - Das Transferências Correntes", "I) Das Subvenções Sociais", "Art. 3º Texto do artigo três.",
    "Seção III - Do Apoio à Certificação", "(Incluído pela Lei Complementar nº 155, de 2016) Produção de efeito", "Art. 4º Texto do artigo quatro.",
    "Seção V", "(Redação dada pela Emenda Constitucional nº 92, de 2016)", "Do Tribunal Superior do Trabalho, dos Tribunais Regionais", "do Trabalho e dos Juízes do Trabalho",
    "Art. 5º Texto do artigo cinco.",
    "CAPÍTULO X - DA TAXA DE LICENÇA PARA LOCALIZAÇÃO E FUNCIONAMENTO DE ESTABELECIMENTOS", "DA LICENÇA PARA FUNCIONAR", "Art. 6º Texto do artigo seis."];
  const r2 = ler(L2);
  ok(/DO PROCESSO CONTENCIOSO FISCAL$/.test(rot(r2, /^CAPITULO IX/)), "N2 o cabeçalho curto não engole o outro sem número: " + rot(r2, /^CAPITULO IX/));
  ok(/Das Transferências Correntes$/.test(rot(r2, /^Subseção/)), "N3 'I) Das Subvenções Sociais' não entra no nome: " + rot(r2, /^Subseção/));
  ok(/ESTABELECIMENTOS$/.test(rot(r2, /^CAPÍTULO X/)), "N3a 'DA LICENÇA…' abre outro nome: não junta: " + rot(r2, /^CAPÍTULO X/));
  const s3 = r2.divisoes.filter((d) => /^Seção III/.test(d.rotulo))[0];
  ok(s3 && /Do Apoio à Certificação$/.test(s3.rotulo) && /Incluído pela Lei Complementar nº 155/.test(s3.nota), "N4 a nota vai para a nota; 'Produção de efeito' não vira nome: " + (s3 && s3.rotulo));
  ok(/dos Tribunais Regionais do Trabalho e dos Juízes do Trabalho$/.test(rot(r2, /^Seção V/)), "N5 a continuação em minúscula junta: " + rot(r2, /^Seção V/));

  /* N6 */
  const corpos = (r) => r.artigos.map((a) => a.num + ":" + String(a.corpo).trim()).join("|");
  ok(/2:Texto do artigo dois\.\|3:Texto do artigo três\.\|4:Texto do artigo quatro\./.test(corpos(r1)) && /6:Texto do artigo seis\.$/.test(corpos(r2)), "N6 o texto dos artigos não muda");

  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };
