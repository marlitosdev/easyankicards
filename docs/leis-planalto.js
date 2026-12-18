/* =====================================================================
 * O ENDEREÇO OFICIAL DAS LEIS FEDERAIS QUE MAIS CAEM (19.299.0)
 *
 * PARA QUÊ: pedir à IA "onde está a Lei 12.016" custa cópia, colagem e o risco de endereço inventado. Para as leis
 * federais de sempre o app já sabe: "Leis que faltam" e o painel mostram "Abrir www.planalto.gov.br" sem IA nenhuma.
 *
 * COMO A TABELA NASCEU: cada página foi aberta em 18/12/2026 e só entrou se o título dela trazia o número E o ano da lei.
 * Quando o Planalto tem o texto compilado, é ele que está aqui. Não se monta endereço por regra: o Planalto não tem uma.
 *
 * CUIDADOS:
 *  1. Ano diferente não é a mesma lei: a Lei 6.771/2006 de Alagoas não pode abrir uma lei federal de mesmo número.
 *  2. Sem ano no edital, o endereço vale, mas a tela avisa que é a FEDERAL (semAno).
 *  3. Rótulo que diz ser do estado, do município ou de um tribunal não recebe endereço nenhum.
 *  4. O app não baixa a página: o Planalto não deixa outro site ler. A pessoa abre, salva e entrega o arquivo.
 *
 * PARA INCLUIR UMA LEI: "especie:numero": "ano caminho" (o que vem depois de /ccivil_03/), depois de abrir a página.
 * ===================================================================== */
const LPA_BASE = "https://www.planalto.gov.br/ccivil_03/";
const LPA_ONDE = {
  "lei:1060": "1950 leis/l1060compilada.htm",
  "lei:1079": "1950 leis/l1079.htm",
  "lei:1521": "1951 leis/l1521.htm",
  "lei:4320": "1964 leis/l4320compilado.htm",
  "lei:4504": "1964 leis/l4504compilada.htm",
  "lei:4595": "1964 leis/l4595compilado.htm",
  "lei:4717": "1965 leis/l4717.htm",
  "lei:4737": "1965 leis/l4737compilado.htm",
  "lei:4886": "1965 leis/l4886.htm",
  "lei:4898": "1965 leis/l4898.htm",
  "lei:5172": "1966 leis/l5172compilado.htm",
  "lei:5764": "1971 leis/l5764.htm",
  "lei:6015": "1973 leis/l6015compilada.htm",
  "lei:6385": "1976 leis/l6385compilada.htm",
  "lei:6404": "1976 leis/l6404compilada.htm",
  "lei:6766": "1979 leis/l6766compilado.htm",
  "lei:6830": "1980 leis/l6830.htm",
  "lei:6938": "1981 leis/l6938compilada.htm",
  "lei:7210": "1984 leis/l7210compilado.htm",
  "lei:7347": "1985 leis/l7347compilada.htm",
  "lei:7492": "1986 leis/l7492.htm",
  "lei:7713": "1988 leis/l7713compilada.htm",
  "lei:7716": "1989 leis/l7716compilado.htm",
  "lei:7960": "1989 leis/l7960.htm",
  "lei:8009": "1990 leis/l8009.htm",
  "lei:8027": "1990 leis/l8027.htm",
  "lei:8036": "1990 leis/l8036compilada.htm",
  "lei:8069": "1990 leis/l8069compilado.htm",
  "lei:8072": "1990 leis/l8072compilada.htm",
  "lei:8078": "1990 leis/l8078compilado.htm",
  "lei:8080": "1990 leis/l8080.htm",
  "lei:8112": "1990 leis/l8112compilado.htm",
  "lei:8137": "1990 leis/l8137.htm",
  "lei:8212": "1991 leis/l8212compilado.htm",
  "lei:8213": "1991 leis/l8213compilado.htm",
  "lei:8245": "1991 leis/l8245compilado.htm",
  "lei:8383": "1991 leis/l8383compilado.htm",
  "lei:8397": "1992 leis/l8397.htm",
  "lei:8429": "1992 leis/l8429compilada.htm",
  "lei:8443": "1992 leis/l8443.htm",
  "lei:8625": "1993 leis/l8625.htm",
  "lei:8666": "1993 leis/l8666cons.htm",
  "lei:8730": "1993 leis/l8730.htm",
  "lei:8742": "1993 leis/l8742compilado.htm",
  "lei:8745": "1993 leis/l8745compilada.htm",
  "lei:8884": "1994 leis/l8884.htm",
  "lei:8906": "1994 leis/l8906.htm",
  "lei:8935": "1994 leis/l8935.htm",
  "lei:8981": "1995 leis/l8981.htm",
  "lei:8987": "1995 leis/l8987compilada.htm",
  "lei:9065": "1995 leis/l9065.htm",
  "lei:9096": "1995 leis/l9096compilado.htm",
  "lei:9099": "1995 leis/l9099.htm",
  "lei:9249": "1995 leis/l9249.htm",
  "lei:9250": "1995 leis/l9250compilado.htm",
  "lei:9279": "1996 leis/l9279.htm",
  "lei:9296": "1996 leis/l9296.htm",
  "lei:9307": "1996 leis/l9307.htm",
  "lei:9394": "1996 leis/l9394compilado.htm",
  "lei:9430": "1996 leis/l9430compilada.htm",
  "lei:9433": "1997 leis/l9433.htm",
  "lei:9434": "1997 leis/l9434compilado.htm",
  "lei:9455": "1997 leis/l9455.htm",
  "lei:9503": "1997 leis/l9503compilado.htm",
  "lei:9504": "1997 leis/l9504compilado.htm",
  "lei:9507": "1997 leis/l9507.htm",
  "lei:9532": "1997 leis/l9532compilado.htm",
  "lei:9605": "1998 leis/l9605.htm",
  "lei:9609": "1998 leis/l9609.htm",
  "lei:9610": "1998 leis/l9610.htm",
  "lei:9613": "1998 leis/l9613compilado.htm",
  "lei:9637": "1998 leis/l9637.htm",
  "lei:9717": "1998 leis/l9717compilado.htm",
  "lei:9718": "1998 leis/l9718compilada.htm",
  "lei:9784": "1999 leis/l9784.htm",
  "lei:9790": "1999 leis/l9790.htm",
  "lei:9807": "1999 leis/l9807.htm",
  "lei:9868": "1999 leis/l9868.htm",
  "lei:9873": "1999 leis/l9873.htm",
  "lei:9882": "1999 leis/l9882.htm",
  "lei:9985": "2000 leis/l9985.htm",
  "lei:10028": "2000 leis/l10028.htm",
  "lei:10257": "2001 leis/leis_2001/l10257.htm",
  "lei:10259": "2001 leis/leis_2001/l10259.htm",
  "lei:10406": "2002 leis/2002/l10406compilada.htm",
  "lei:10520": "2002 leis/2002/l10520.htm",
  "lei:10522": "2002 leis/2002/l10522compilado.htm",
  "lei:10637": "2002 leis/2002/l10637compilado.htm",
  "lei:10741": "2003 leis/2003/l10.741compilado.htm",
  "lei:10826": "2003 leis/2003/l10.826compilado.htm",
  "lei:10833": "2003 leis/2003/l10.833compilado.htm",
  "lei:10865": "2004 _ato2004-2006/2004/lei/l10.865compilado.htm",
  "lei:10887": "2004 _ato2004-2006/2004/lei/l10.887compilado.htm",
  "lei:11079": "2004 _ato2004-2006/2004/lei/l11079compilado.htm",
  "lei:11101": "2005 _ato2004-2006/2005/lei/l11101compilado.htm",
  "lei:11107": "2005 _ato2004-2006/2005/lei/l11107.htm",
  "lei:11340": "2006 _ato2004-2006/2006/lei/l11340.htm",
  "lei:11343": "2006 _ato2004-2006/2006/lei/l11343.htm",
  "lei:11417": "2006 _ato2004-2006/2006/lei/l11417.htm",
  "lei:11419": "2006 _ato2004-2006/2006/lei/l11419.htm",
  "lei:11445": "2007 _ato2007-2010/2007/lei/l11445compilado.htm",
  "lei:11638": "2007 _ato2007-2010/2007/lei/l11638.htm",
  "lei:11941": "2009 _ato2007-2010/2009/lei/l11941.htm",
  "lei:12016": "2009 _ato2007-2010/2009/lei/l12016.htm",
  "lei:12037": "2009 _ato2007-2010/2009/lei/l12037.htm",
  "lei:12153": "2009 _ato2007-2010/2009/lei/l12153.htm",
  "lei:12288": "2010 _ato2007-2010/2010/lei/l12288.htm",
  "lei:12305": "2010 _ato2007-2010/2010/lei/l12305.htm",
  "lei:12414": "2011 _ato2011-2014/2011/lei/l12414.htm",
  "lei:12527": "2011 _ato2011-2014/2011/lei/l12527.htm",
  "lei:12529": "2011 _ato2011-2014/2011/lei/l12529.htm",
  "lei:12587": "2012 _ato2011-2014/2012/lei/l12587.htm",
  "lei:12651": "2012 _ato2011-2014/2012/lei/l12651compilado.htm",
  "lei:12830": "2013 _ato2011-2014/2013/lei/l12830.htm",
  "lei:12846": "2013 _ato2011-2014/2013/lei/l12846.htm",
  "lei:12850": "2013 _ato2011-2014/2013/lei/l12850.htm",
  "lei:12965": "2014 _ato2011-2014/2014/lei/l12965.htm",
  "lei:13019": "2014 _ato2011-2014/2014/lei/l13019compilado.htm",
  "lei:13105": "2015 _ato2015-2018/2015/lei/l13105compilada.htm",
  "lei:13140": "2015 _ato2015-2018/2015/lei/l13140.htm",
  "lei:13146": "2015 _ato2015-2018/2015/lei/l13146.htm",
  "lei:13260": "2016 _ato2015-2018/2016/lei/l13260.htm",
  "lei:13300": "2016 _ato2015-2018/2016/lei/l13300.htm",
  "lei:13303": "2016 _ato2015-2018/2016/lei/l13303.htm",
  "lei:13344": "2016 _ato2015-2018/2016/lei/l13344.htm",
  "lei:13431": "2017 _ato2015-2018/2017/lei/l13431.htm",
  "lei:13444": "2017 _ato2015-2018/2017/lei/l13444.htm",
  "lei:13460": "2017 _ato2015-2018/2017/lei/l13460.htm",
  "lei:13467": "2017 _ato2015-2018/2017/lei/l13467.htm",
  "lei:13709": "2018 _ato2015-2018/2018/lei/l13709compilado.htm",
  "lei:13726": "2018 _ato2015-2018/2018/lei/l13726.htm",
  "lei:13853": "2019 _ato2019-2022/2019/lei/l13853.htm",
  "lei:13869": "2019 _ato2019-2022/2019/lei/l13869compilado.htm",
  "lei:13874": "2019 _ato2019-2022/2019/lei/l13874.htm",
  "lei:13988": "2020 _ato2019-2022/2020/lei/l13988.htm",
  "lei:14129": "2021 _ato2019-2022/2021/lei/l14129.htm",
  "lei:14133": "2021 _ato2019-2022/2021/lei/l14133.htm",
  "lei:14230": "2021 _ato2019-2022/2021/lei/l14230.htm",
  "lc:7": "1970 leis/lcp/lcp07.htm",
  "lc:24": "1975 leis/lcp/lcp24.htm",
  "lc:35": "1979 leis/lcp/lcp35.htm",
  "lc:63": "1990 leis/lcp/lcp63.htm",
  "lc:64": "1990 leis/lcp/lcp64compilado.htm",
  "lc:70": "1991 leis/lcp/lcp70.htm",
  "lc:73": "1993 leis/lcp/lcp73.htm",
  "lc:75": "1993 leis/lcp/lcp75.htm",
  "lc:80": "1994 leis/lcp/lcp80.htm",
  "lc:87": "1996 leis/lcp/lcp87.htm",
  "lc:91": "1997 leis/lcp/lcp91.htm",
  "lc:95": "1998 leis/lcp/lcp95compilado.htm",
  "lc:101": "2000 leis/lcp/lcp101.htm",
  "lc:105": "2001 leis/lcp/lcp105.htm",
  "lc:108": "2001 leis/lcp/lcp108.htm",
  "lc:109": "2001 leis/lcp/lcp109.htm",
  "lc:110": "2001 leis/lcp/lcp110.htm",
  "lc:116": "2003 leis/lcp/lcp116.htm",
  "lc:123": "2006 leis/lcp/lcp123.htm",
  "lc:131": "2009 leis/lcp/lcp131.htm",
  "lc:135": "2010 leis/lcp/lcp135.htm",
  "lc:141": "2012 leis/lcp/lcp141.htm",
  "lc:157": "2016 leis/lcp/lcp157.htm",
  "lc:160": "2017 leis/lcp/lcp160.htm",
  "lc:173": "2020 leis/lcp/lcp173.htm",
  "lc:175": "2020 leis/lcp/lcp175.htm",
  "lc:178": "2021 leis/lcp/lcp178.htm",
  "lc:182": "2021 leis/lcp/lcp182.htm",
  "lc:192": "2022 leis/lcp/lcp192.htm",
  "lc:194": "2022 leis/lcp/lcp194.htm",
  "lc:200": "2023 leis/lcp/lcp200.htm",
  "lc:214": "2025 leis/lcp/lcp214compilado.htm",
  "lc:225": "2026 leis/lcp/lcp225.htm",
  "lc:227": "2026 leis/lcp/lcp227.htm",
  "decreto-lei:25": "1937 decreto-lei/del0025.htm",
  "decreto-lei:37": "1966 decreto-lei/del0037compilado.htm",
  "decreto-lei:200": "1967 decreto-lei/del0200.htm",
  "decreto-lei:201": "1967 decreto-lei/del0201.htm",
  "decreto-lei:406": "1968 decreto-lei/del0406compilado.htm",
  "decreto-lei:2848": "1940 decreto-lei/del2848compilado.htm",
  "decreto-lei:3365": "1941 decreto-lei/del3365compilado.htm",
  "decreto-lei:3689": "1941 decreto-lei/del3689compilado.htm",
  "decreto-lei:4657": "1942 decreto-lei/del4657compilado.htm",
  "decreto-lei:5452": "1943 decreto-lei/del5452compilado.htm",
  "decreto:1171": "1994 decreto/d1171.htm",
  "decreto:3048": "1999 decreto/d3048compilado.htm",
  "decreto:6759": "2009 _ato2007-2010/2009/decreto/d6759.htm",
  "decreto:7212": "2010 _ato2007-2010/2010/decreto/d7212.htm",
  "decreto:7574": "2011 _ato2011-2014/2011/decreto/d7574.htm",
  "decreto:7724": "2012 _ato2011-2014/2012/decreto/d7724.htm",
  "decreto:7892": "2013 _ato2011-2014/2013/decreto/d7892.htm",
  "decreto:9507": "2018 _ato2015-2018/2018/decreto/d9507.htm",
  "decreto:9580": "2018 _ato2015-2018/2018/decreto/d9580.htm",
  "decreto:11462": "2023 _ato2023-2026/2023/decreto/d11462.htm",
  "decreto:70235": "1972 decreto/d70235compilado.htm",
};
/* nomes que o edital usa sem número, além dos do catálogo (LED_CATALOGO): minúsculos e sem acento */
const LPA_NOMES = {
  "estatuto do idoso": "lei:10741", "estatuto da pessoa idosa": "lei:10741",
  "estatuto da pessoa com deficiencia": "lei:13146", "lei brasileira de inclusao": "lei:13146",
  "estatuto do desarmamento": "lei:10826", "estatuto da igualdade racial": "lei:12288",
  "lei de organizacoes criminosas": "lei:12850", "lei das organizacoes criminosas": "lei:12850", "organizacoes criminosas": "lei:12850",
  "lei de crimes hediondos": "lei:8072", "lei dos crimes hediondos": "lei:8072", "crimes hediondos": "lei:8072",
  "lei de interceptacao telefonica": "lei:9296", "lei de interceptacoes telefonicas": "lei:9296", "interceptacoes telefonicas": "lei:9296", "interceptacao telefonica": "lei:9296",
  "lei maria da penha": "lei:11340", "lei de drogas": "lei:11343", "lei de tortura": "lei:9455", "lei antiterrorismo": "lei:13260",
  "lei de identificacao criminal": "lei:12037", "lei de prisao temporaria": "lei:7960", "lei de crimes ambientais": "lei:9605", "lei dos crimes ambientais": "lei:9605",
  "lei de falencias": "lei:11101", "lei de recuperacao judicial e falencias": "lei:11101", "lei do inquilinato": "lei:8245", "lei de locacoes": "lei:8245",
  "lei dos juizados especiais": "lei:9099", "lei dos juizados especiais federais": "lei:10259", "lei de registros publicos": "lei:6015",
  "lei de arbitragem": "lei:9307", "lei de mediacao": "lei:13140", "lei do habeas data": "lei:9507", "lei do processo eletronico": "lei:11419",
  "lei das estatais": "lei:13303", "lei do pregao": "lei:10520", "lei de consorcios publicos": "lei:11107", "lei das ppps": "lei:11079", "lei das parcerias publico-privadas": "lei:11079",
  "lei de diretrizes e bases da educacao nacional": "lei:9394", "lei do sus": "lei:8080", "lei organica da saude": "lei:8080", "lei organica da assistencia social": "lei:8742",
  "codigo eleitoral": "lei:4737", "lei dos partidos politicos": "lei:9096", "codigo florestal": "lei:12651", "lei de propriedade industrial": "lei:9279", "lei de direitos autorais": "lei:9610",
  "codigo de defesa do contribuinte": "lc:225", "lei da ficha limpa": "lc:135", "lei organica da magistratura nacional": "lc:35", "loman": "lc:35",
  "regulamento aduaneiro": "decreto:6759", "regulamento do imposto de renda": "decreto:9580", "regulamento do ipi": "decreto:7212", "regulamento da previdencia social": "decreto:3048",
};
const LPA_ESPECIES = { lei: "Lei", lc: "Lei Complementar", "decreto-lei": "Decreto-Lei", decreto: "Decreto" };
/* o que diz que a norma não é federal */
const LPA_RE_LOCAL = /\b(?:estadua(?:l|is)|municipa(?:l|is)|distrita(?:l|is)|do estado|do municipio|tribunal|tj[a-z]{2}|tce|tcm|alerj|legislativa)\b/;

/* o ano escrito no rótulo: "Lei 12.016/2009", "LC 64/90", "Lei nº 9.784, de 29 de janeiro de 1999". "" se não houver */
function lpaAno(rotulo) {
  const s = String(rotulo || ""), m = s.match(/\d\s*\/\s*((?:19|20)\d{2}|\d{2})(?!\d)/) || s.match(/\bde\s+((?:19|20)\d{2})\b/i);
  if (!m) return "";
  return m[1].length === 4 ? m[1] : (+m[1] > 30 ? "19" : "20") + m[1];
}
/* "Estado de Alagoas", "Lei 5.077/1989 (AL)", "… - PE" */
let lpaUfsRe = null;
function lpaEhLocal(rotulo) {
  const s = ledSemAcento(rotulo);
  if (LPA_RE_LOCAL.test(s)) return true;
  if (!lpaUfsRe) {
    const ufs = Object.keys(LEI_UFS);
    lpaUfsRe = [new RegExp("(?:[(/–-]\\s*)(?:" + ufs.join("|") + ")(?![A-Za-zÀ-ú])"), new RegExp("\\b(?:de|do|da|[-–(])\\s*(?:" + ufs.map((uf) => ledSemAcento(LEI_UFS[uf])).join("|") + ")\\b")];
  }
  return lpaUfsRe[0].test(String(rotulo || "")) || lpaUfsRe[1].test(s);
}
const lpaMemo = new Map();      /* a lista de leis do edital pergunta o mesmo nome muitas vezes */
function lpaEndereco(rotulo) {
  const k = String(rotulo || "");
  if (!lpaMemo.has(k)) { if (lpaMemo.size > 3000) lpaMemo.clear(); lpaMemo.set(k, lpaProcurar(k)); }
  return lpaMemo.get(k);
}
/* a lei da biblioteca que o NOME aponta: "Estatuto do Idoso" é a Lei 10.741/2003, mesmo que o título dela diga "Estatuto
 * da Pessoa Idosa"; "Código Penal Parte Especial" é o Código Penal. Número e ano têm de bater */
function lpaLeiDoNome(rotulo, lista) {
  const e = ledChaveLacuna(rotulo) ? null : lpaEndereco(rotulo);
  if (!e) return null;
  return (lista || []).find((l) => ledChaveLacuna(l.nome) === e.chave && String(l.ano || lpaAno(l.nome)) === e.ano && !lpaEhLocal(l.nome)) || null;
}
/* "Lei 12.016/2009", "CPP", "Código Penal - Parte Especial", "Estatuto do Idoso" → { u, nome, ano, semAno } ou null */
function lpaProcurar(rotulo) {
  const s = String(rotulo || "").replace(/\s+/g, " ").trim();
  if (!s || lpaEhLocal(s)) return null;
  let chave = ledChaveLacuna(s), ano = lpaAno(s), semAno = false;
  if (chave) semAno = !ano;
  else {
    /* pelo nome: inteiro, ou com uma parte dele ("Parte Especial"). "Código Penal Militar" é outra lei e não passa */
    const n = s.replace(/\s*[-–—:,(]*\s*(?:parte\s+(?:geral|especial)|introdu[çc][ãa]o|disposi[çc][õo]es\s+(?:gerais|preliminares))\b.*$/i, "").replace(/\s+(?:LC|Lei|Lei Complementar)$/, "");
    const canon = ledCanon(n);
    ano = "";
    chave = canon ? ledChaveLacuna(canon) : LPA_NOMES[ledSemAcento(n).replace(/^(?:a|o|da|do|na|no)\s+/, "")] || "";
  }
  const v = Object.prototype.hasOwnProperty.call(LPA_ONDE, chave) ? LPA_ONDE[chave] : "";
  if (!v) return null;
  const i = v.indexOf(" "), doAno = v.slice(0, i), p = chave.split(":");
  if (ano && ano !== doAno) return null;
  return { u: LPA_BASE + v.slice(i + 1), nome: LPA_ESPECIES[p[0]] + " " + p[1].replace(/\B(?=(\d{3})+$)/g, ".") + "/" + doAno, ano: doAno, semAno, chave };
}
