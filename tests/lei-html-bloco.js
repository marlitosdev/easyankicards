/* =====================================================================
 * O BLOCO DA LEI NA PÁGINA SALVA, PELA ESTRUTURA DO HTML (19.233.0)
 *
 * O RELATO: a Lei 5.900/1996 salva do LegisWeb entrava com o menu do site ("Esqueci minha senha", "0800 202 5544"), o
 * caminho de páginas, o "Compartilhar:", o rodapé (cookies, "Política de Privacidade", formulário de login) — colado
 * no último anexo — e um "!DOCTYPE html>" na primeira linha.
 *
 * O QUE PRECISA SER VERDADE:
 *  H1. no site: fica o bloco que tem os artigos, com o título e a ementa que estão logo em volta; saem o menu, o
 *      caminho de páginas, o que o site marca como navegação/compartilhar/"não imprimir" e o rodapé;
 *  H2. a página cuja lei é o <body> inteiro (o Planalto) não é cortada; nem a com menos de 5 artigos; nem o .docx;
 *  H3. o anexo num bloco ao lado dos artigos (sem cara de site) vem junto;
 *  H4. trecho marcado como navegação que tem ARTIGO nunca sai;
 *  H5. "<!DOCTYPE html>" não vira texto;
 *  H6. o resultado diz quanto ficou de fora e o começo disso (para o registro da inclusão);
 *  H7. (19.293.0) o título que o Planalto deixa num bloco AO LADO dos artigos (o Decreto 11.462/2023: título num
 *      <blockquote>, o resto num <font>) volta para o começo do texto — e o nome é o do decreto, não o da Lei 14.133
 *      citada na ementa; o título que já está dentro do bloco não se repete; sem título nenhum, a citação em caixa
 *      baixa do começo do texto não vira nome.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const { api: janela } = rodar();
  const arts = (k, pre) => Array.from({ length: k }, (_, i) => "<p>Art. " + (i + 1) + "º " + (pre || "Texto do artigo") + " " + (i + 1) + ".</p>").join("\n");
  const MENU = "<header><nav class=\"navbar\"><ul><li>Dúvidas Frequentes</li><li>Esqueci minha senha</li><li>0800 202 5544</li></ul></nav></header>";
  const RODAPE = "<footer><p>LIGUE GRÁTIS 0800 202 5544</p><p>Política de Privacidade e Termos de Uso</p><form><label>Login:</label><input><label>Senha:</label></form>"
    + "<div class=\"modal\"><p>Utilizamos cookies para melhorar sua experiência.</p></div></footer>";
  const SITE = "<!DOCTYPE html>\n<!-- saved from url -->\n<html><head><title>Lei 1/2020 - Site</title><script>var x = 'Art. 9º';</script></head><body>" + MENU
    + "<div class=\"container\"><div id=\"breads\"><ol class=\"breadcrumb\"><li>Página Inicial</li><li>Legislações</li></ol><p class=\"breadcrumb pull-right\">Voltar</p></div>"
    + "<div class=\"row\"><h1>Lei Nº 1 DE 01/01/2020</h1><div class=\"hidden-print\"><ul class=\"share_not\"><li><strong>Compartilhar:</strong></li></ul></div>"
    + "<p>Dispõe sobre o teste do bloco da lei.</p>"
    + "<div class=\"legislacao-completa\">" + arts(12) + "<p>ANEXO I – TABELA</p><p>1 Item um</p></div></div></div>" + RODAPE + "</body></html>";

  /* H1 / H5 / H6 */
  const r = janela.leiTextoDeArquivoHtml(SITE);
  const tx = r.texto;
  ok(/^Lei Nº 1 DE 01\/01\/2020/.test(tx) && /Dispõe sobre o teste/.test(tx) && /Art\. 12º/.test(tx) && /ANEXO I – TABELA/.test(tx), "H1 ficam o título, a ementa, os artigos e o anexo: " + tx.slice(0, 120));
  ["Esqueci minha senha", "0800", "Página Inicial", "Voltar", "Compartilhar", "Política de Privacidade", "cookies", "Login", "Dúvidas Frequentes"].forEach((x) =>
    ok(tx.indexOf(x) < 0, "H1a sai da página: «" + x + "»"));
  ok(tx.indexOf("DOCTYPE") < 0 && janela.leiHtmlParaTexto("<!DOCTYPE html><p>Art. 1º Teste.</p>").indexOf("DOCTYPE") < 0, "H5 o '<!DOCTYPE html>' não vira texto");
  ok(r.bloco && r.bloco.fora > 50 && /Dúvidas Frequentes|Esqueci minha senha/.test(r.bloco.amostra), "H6 o resultado diz quanto ficou de fora e o começo: " + JSON.stringify(r.bloco));
  ok(tx.indexOf("Art. 9º") < 0 || (tx.match(/Art\. 9º/g) || []).length === 1, "H1b o que está dentro de <script> não conta nem entra");

  /* H2: Planalto (tudo no body), poucos artigos, .docx */
  const PLANALTO = "<html><body><p>Presidência da República</p><p>LEI COMPLEMENTAR Nº 1, DE 2020</p><p>Ementa da lei.</p>" + arts(8) + "</body></html>";
  const rp = janela.leiTextoDeArquivoHtml(PLANALTO);
  ok(rp.bloco === null && /Presidência da República/.test(rp.texto) && /Art\. 8º/.test(rp.texto), "H2 a lei que é o <body> inteiro não é cortada");
  ok(janela.leiHtmlBlocoDaLei("<html><body><nav>Menu 0800</nav><div>" + arts(3) + "</div></body></html>") === null, "H2a com menos de 5 artigos, nada é cortado");
  ok(janela.leiHtmlBlocoDaLei(arts(10)) === null, "H2b o HTML do .docx (parágrafos soltos, sem <body>) não é cortado");

  /* H3: o anexo num bloco ao lado */
  const ANX = "<html><body>" + MENU + "<div class=\"principal\"><div class=\"artigos\">" + arts(10) + "</div><div class=\"anexos\"><p>ANEXO ÚNICO – LISTA DE SERVIÇOS</p><p>1.01 Análise de sistemas.</p>"
    + "<p>1.02 Programação.</p>" + Array.from({ length: 80 }, (_, i) => "<p>2." + (i + 10) + " Serviço de número " + i + " da lista, descrito com detalhe suficiente para passar do limite.</p>").join("") + "</div></div>" + RODAPE + "</body></html>";
  const ra = janela.leiTextoDeArquivoHtml(ANX);
  ok(/ANEXO ÚNICO – LISTA DE SERVIÇOS/.test(ra.texto) && /Serviço de número 79/.test(ra.texto) && ra.texto.indexOf("Esqueci minha senha") < 0 && ra.texto.indexOf("Política de Privacidade") < 0,
    "H3 o anexo num bloco ao lado vem junto, e o site continua de fora");

  /* H4: navegação com artigo dentro nunca sai */
  const ARTNAV = "<html><body>" + MENU + "<div class=\"lei\"><p>Lei Nº 2</p>" + arts(8) + "<div class=\"share\"><p>Art. 9º Este artigo está num bloco com cara de compartilhar.</p></div></div>" + RODAPE + "</body></html>";
  const rn = janela.leiTextoDeArquivoHtml(ARTNAV);
  ok(/Art\. 9º Este artigo está num bloco/.test(rn.texto), "H4 trecho marcado como navegação que tem artigo fica");

  /* H7: o título num bloco ao lado (o Decreto 11.462/2023 salvo do Planalto) */
  const CAB = "<blockquote><div align=\"center\"><table><tbody><tr><td><p>Presidência da República<br>Casa Civil<br>Secretaria Especial para Assuntos Jurídicos</p></td></tr></tbody></table></div>"
    + "<p align=\"center\"><font><small><strong><a href=\"http://x\"><font>DECRETO Nº 11.462, DE 31 DE MARÇO DE 2023</font></a></strong></small></font></p></blockquote>";
  const EMENTA = "<table><tbody><tr><td><p>Vigência</p></td><td><p>Regulamenta os art. 82 a art. 86 da Lei nº 14.133, de 1º de abril de 2021, para dispor sobre o sistema de registro de preços.</p></td></tr></tbody></table>"
    + "<p>O PRESIDENTE DA REPÚBLICA, tendo em vista o disposto no art. 78 da Lei nº 14.133, de 1º de abril de 2021,</p><p>DECRETA:</p>";
  const DEC = "<html><head><title>D11462</title></head><body>" + CAB + "<font face=\"Arial\" size=\"2\">" + EMENTA + arts(12, "Este Decreto regulamenta") + "</font></body></html>";
  const rd = janela.leiTextoDeArquivoHtml(DEC);
  const idd = janela.leiIdentificar(rd.texto);
  ok(rd.bloco && /^DECRETO Nº 11\.462, DE 31 DE MARÇO DE 2023\n/.test(rd.texto) && rd.bloco.titulo === "DECRETO Nº 11.462, DE 31 DE MARÇO DE 2023",
    "H7 o título do bloco ao lado volta para o começo do texto: " + JSON.stringify(rd.texto.slice(0, 80)) + " · " + JSON.stringify(rd.bloco));
  ok(idd && idd.nome === "Decreto 11.462/2023" && janela.leiFilaItem(rd.texto, "").nome === "Decreto 11.462/2023",
    "H7a o nome é o do decreto, não o da Lei 14.133 citada na ementa: " + JSON.stringify(idd));
  ok(rd.texto.indexOf("Presidência da República") < 0, "H7b só a linha do título volta (o cabeçalho do Planalto continua de fora)");
  /* o título que já está dentro do bloco não se repete */
  const DEC2 = "<html><body><blockquote><p>DECRETO Nº 11.462, DE 31 DE MARÇO DE 2023</p></blockquote><font><p>DECRETO Nº 9, DE 2 DE JANEIRO DE 2020</p>"
    + arts(12) + "</font></body></html>";
  const rd2 = janela.leiTextoDeArquivoHtml(DEC2);
  ok(rd2.bloco && !rd2.bloco.titulo && rd2.texto.indexOf("11.462") < 0 && janela.leiIdentificar(rd2.texto).nome === "Decreto 9/2020",
    "H7c bloco que já tem título não ganha outro: " + JSON.stringify(rd2.texto.slice(0, 60)));
  /* sem título nenhum: a citação do começo (caixa baixa) não vira nome; o título em MAIÚSCULAS depois de "NORMA EM VIGOR" continua valendo */
  const semTit = "Regulamenta os art. 82 a art. 86 da Lei nº 14.133, de 1º de abril de 2021, para dispor sobre o registro de preços.\n"
    + Array.from({ length: 6 }, (_, i) => "Art. " + (i + 1) + "º Texto " + (i + 1) + ".").join("\n");
  ok(janela.leiFilaItem(semTit, "").nome === "?", "H7d sem título, a lei citada na ementa não vira o nome: " + janela.leiFilaItem(semTit, "").nome);
  ok(janela.leiFilaItem("NORMA EM VIGOR LEI COMPLEMENTAR Nº 95, DE 28 DE SETEMBRO DE 2022. Art. 1º Texto.", "").nome === "LC 95/2022",
    "H7e o título em maiúsculas depois de 'NORMA EM VIGOR' continua sendo achado");

  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };
