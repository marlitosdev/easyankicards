/* =====================================================================
 * OS RAMOS PELA ÁRVORE DA LEI (19.271.0)
 *
 * O QUE PRECISA SER VERDADE:
 *  1. a divisão GRANDE da lei (mais de 15% dos artigos) se abre nas de dentro até cada ramo ser um assunto — a LC 214
 *     não vira "LIVRO I / II / III"; os artigos soltos de uma divisão aberta viram "… — artigos gerais"; as partes
 *     miúdas vão para "Demais assuntos" (no fim, com as faixas); o nome é o do assunto, em letra de frase, com as siglas;
 *  2. o peso vem das SUAS questões de prova (a origem com o ano) que citam os artigos do ramo; sem dados, do tamanho;
 *  3. a nota do ramo é a faixa de artigos, e é por ela que a questão e o cartão que citam o artigo (DA LEI DO TÓPICO)
 *     caem no ramo — antes do palpite pelas palavras; empate não decide;
 *  4. no editor, com lei que bate, o caminho da lei vem primeiro; "redividir" troca a lista e mantém o ramo de mesmo nome;
 *     no guarda-chuva, o "redividir pela lei" aparece ao lado do problema;
 *  5. na ficha, o ramo com faixa diz a faixa e tem "⚖ ler arts. …", que abre a lei no 1º artigo dela.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const NL = String.fromCharCode(10);
  const J = (x) => JSON.stringify(x);
  const arts = (de, ate) => { const o = []; for (let i = de; i <= ate; i++) o.push("Art. " + i + " Texto do artigo " + i + "."); return o; };
  /* uma LC 214 em miniatura: o Livro I tem 30 dos 34 artigos */
  const LEI = ["LEI COMPLEMENTAR Nº 214, DE 2025", "LIVRO I", "DO IBS E DA CBS"].concat(arts(1, 1),
    ["TÍTULO I", "DAS NORMAS GERAIS", "CAPÍTULO I", "DAS HIPÓTESES DE INCIDÊNCIA"], arts(2, 7),
    ["CAPÍTULO II", "DA SUJEIÇÃO PASSIVA"], arts(8, 14),
    ["CAPÍTULO III", "DA BASE DE CÁLCULO"], arts(15, 20),
    ["TÍTULO II", "DOS REGIMES DIFERENCIADOS"], arts(21, 30),
    ["LIVRO II", "DO IMPOSTO SELETIVO"], arts(31, 33),
    ["LIVRO III", "DAS DISPOSIÇÕES FINAIS"], arts(34, 34)).join(NL);

  /* ---- 1 e 2: o corte e o peso ---- */
  {
    const { api: a } = rodar();
    const s = a.ramSugerirDaLei(LEI);
    const nomes = s.ramos.map((r) => r.nome);
    ok(J(nomes) === J(["Do IBS e da CBS — artigos gerais", "Das hipóteses de incidência", "Da sujeição passiva", "Da base de cálculo", "Dos regimes diferenciados", "Do imposto seletivo", "Das disposições finais"]),
      "A1 o Livro I (88% dos artigos) se abre até os assuntos; nada de 'LIVRO I': " + J(nomes));
    ok(J(s.ramos.map((r) => r.nota)) === J(["art. 1", "arts. 2 a 7", "arts. 8 a 14", "arts. 15 a 20", "arts. 21 a 30", "arts. 31 a 33", "art. 34"]),
      "A1a a nota de cada ramo é a faixa de artigos: " + J(s.ramos.map((r) => r.nota)));
    ok(s.base === "tamanho" && (s.ramos[4] || {}).peso === "5" && (s.ramos[0] || {}).peso === "1" && s.divisoes === 3, "A2 sem dados, o peso é o tamanho (o maior = 5): " + s.ramos.map((r) => r.peso).join());
    ok(a.ramNomeDivisao("DO IBS E DA CBS SOBRE OPERAÇÕES COM BENS E SERVIÇOS") === "Do IBS e da CBS sobre operações com bens e serviços" && a.ramNomeDivisao("Das Disposições Gerais") === "Das Disposições Gerais"
      && a.ramNomeDivisao("DO TÍTULO II DO CTN") === "Do título II do CTN", "A3 o nome em letra de frase, com as siglas e os romanos; nome já escrito em minúsculas fica como está");
    /* o peso pelos dados: o capítulo pequeno que mais cai vira 5 */
    const inc = { 8: 4, 9: 3, 21: 1 };
    const sd = a.ramSugerirDaLei(LEI, { incidencia: inc });
    const suj = sd.ramos.find((r) => r.nome === "Da sujeição passiva") || {};
    ok(sd.base === "dados" && suj.peso === "5" && suj.inc === 7 && (sd.ramos.find((r) => r.nome === "Dos regimes diferenciados") || {}).peso === "1",
      "A4 com dados (8 citações), o peso é o quanto as suas questões de prova citam: " + sd.ramos.map((r) => r.nome + "=" + r.peso).join(", "));
    ok(a.ramSugerirDaLei(LEI, { incidencia: { 8: 2, 9: 1 } }).base === "tamanho", "A4a poucos dados (3 < 5): continua o tamanho");
    /* as miúdas */
    const MIU = ["LEI X", "TÍTULO I", "GRANDE"].concat(arts(1, 50), ["TÍTULO II", "PEQUENO UM"], arts(51, 51), ["TÍTULO III", "PEQUENO DOIS"], arts(52, 52), ["TÍTULO IV", "MÉDIO"], arts(53, 60)).join(NL);
    const sm = a.ramSugerirDaLei(MIU);
    const ult = sm.ramos[sm.ramos.length - 1];
    ok(sm.ramos.length === 3 && sm.juntou === 2 && /^Demais assuntos \(2/.test(ult.nome) && ult.nota === "arts. 51 a 52" && sm.ramos[1].nome === "Médio",
      "A5 as partes miúdas (menos de 2%) vão para 'Demais assuntos', no fim, com as faixas: " + J(sm.ramos.map((r) => r.nome + " " + r.nota)));
  }

  /* ---- 3: a faixa e o encaixe ---- */
  {
    const { api: a } = rodar();
    const F = (nota) => J(a.ramFaixasDoRamo({ nota }));
    ok(F("arts. 4 a 7") === J([{ de: 400, ate: 700 }]) && F("art. 10") === J([{ de: 1000, ate: 1000 }]) && F("arts. 12 e 13") === J([{ de: 1200, ate: 1200 }, { de: 1300, ate: 1300 }])
      && F("arts. 1 a 3; 58 a 62") === J([{ de: 100, ate: 300 }, { de: 5800, ate: 6200 }]) && F("arts. 84 a 98-B") === J([{ de: 8400, ate: 9802 }]) && F("arts. 4º a 7º") === J([{ de: 400, ate: 700 }])
      && F("pregão e concorrência") === "[]" && F("") === "[]", "F1 a faixa lida da nota (a, e, ;, letra, º; nota sem artigo = nada)");
    const rs = [{ id: "inc", nome: "Incidência", nota: "arts. 2 a 7" }, { id: "suj", nome: "Sujeição", nota: "arts. 8 a 14" }, { id: "imp", nome: "Importação", nota: "arts. 84 a 98-B" }, { id: "sem", nome: "Sem faixa", nota: "" }];
    ok(a.ramRamoPorArtigos(["9", "10"], rs).id === "suj" && a.ramRamoPorArtigos(["3", "9", "10"], rs).id === "suj" && a.ramRamoPorArtigos(["3", "9"], rs) === null
      && a.ramRamoPorArtigos(["98-A"], rs).id === "imp" && a.ramRamoPorArtigos(["99"], rs) === null && a.ramRamoPorArtigos([], rs) === null,
      "F2 o ramo dos artigos citados: o que tem mais; empate ou fora de toda faixa = nenhum; 98-A cabe em 84 a 98-B");
    ok(a.qsEhDeProva({ banca: "FGV/SEFAZ-AM/2022" }) && a.qsEhDeProva({ banca: "CEBRASPE (CESPE) - Auditor (SEFAZ AL)/2020" }) && !a.qsEhDeProva({ banca: "FGV", concurso: "SEFAZ AL 2026" })
      && !a.qsEhDeProva({ banca: "" }) && a.qsEhDeProva({ banca: "", prova: true }) && !a.qsEhDeProva(null), "F3 questão de prova: a origem traz o ano (a da IA e o nome do edital não contam)");
    /* no app: o tópico com a lei ligada */
    a.matIniciar(); a.qsUiIniciar(); a.edIniciar();
    const TX = ["# T | prova: 2027-06-01 | horas: 12", "@ Reforma :: 5", "+ Lei Complementar 214 :: 5", "++ Das hipóteses de incidência :: 3 :: arts. 2 a 7", "++ Da sujeição passiva :: 3 :: arts. 8 a 14", "++ Dos regimes diferenciados :: 3 :: arts. 21 a 30"].join(NL);
    const ed = a.edCriar("T", TX);
    const ch = a.matChave("Reforma", "Lei Complementar 214");
    const lei = a.leiGuardar({ nome: "Lei Complementar nº 214/2025", texto: LEI, topicos: [ch] });
    a.leiGuardar({ nome: "Lei 5.172/1966 - Código Tributário Nacional", apelido: "CTN", texto: arts(1, 40).join(NL), topicos: [] });
    const ramos = a.lerEdital(TX).disciplinas[0].topicos[0].ramos;
    const q = (en, banca) => ({ tipo: "ce", enunciado: en, gabarito: "C", comentario: "", banca: banca || "", disciplina: "Reforma", topico: "Lei Complementar 214", chave: ch });
    a.qsAplicar([q("Segundo o art. 9, o adquirente é responsável solidário.", "FGV/SEFAZ-AL/2026"), q("Nos termos do art. 25, há redução de alíquotas.", "FGV"),
      q("Conforme o art. 9 do CTN, é vedado instituir tributo sem lei.", "FGV/ISS/2019"), q("O contribuinte é quem realiza a operação.", "")]);
    const banco = a.qsTodas();
    const qS = banco.find((x) => /art\. 9, o adquirente/.test(x.enunciado)), qR = banco.find((x) => /art\. 25/.test(x.enunciado)), qC = banco.find((x) => /do CTN/.test(x.enunciado));
    const pS = a.ramRamoDaQuestaoPorArtigo(qS, ramos);
    ok(pS && pS.id === "da_sujeicao_passiva" && pS.via === "artigo" && pS.art === "9", "Q1 a questão que cita o art. 9 (da lei do tópico) cai em 'Da sujeição passiva': " + J(pS));
    ok(a.ramRamoDaQuestaoPorArtigo(qC, ramos) === null, "Q1a o art. 9 do CTN NÃO é o art. 9 da LC 214: não encaixa");
    ok((a.ramSugerirRamoDaQuestao(qR, ramos) || {}).id === "dos_regimes_diferenciados", "Q2 a sugestão de ramo (conferência, 'ligar questões aos ramos') usa o artigo antes das palavras");
    qS.tentativas = [{ acertou: false }, { acertou: false }]; qR.tentativas = [{ acertou: true }];
    const ac = a.ramAcertosDoTopico(ch, ramos, banco);
    ok(ac.da_sujeicao_passiva.feitas === 2 && ac.da_sujeicao_passiva.certas === 0 && ac.dos_regimes_diferenciados.feitas === 1, "Q3 o acerto por ramo conta a questão pelo artigo: " + J(ac));
    const inc = a.ramIncidenciaDaLei(lei.id);
    ok(inc["9"] === 1 && !inc["25"], "Q4 a incidência conta só as questões de PROVA da lei (a da IA e a do CTN ficam de fora): " + J(inc));
    /* o cartão */
    const cS = { front: "Quem responde solidariamente (art. 10)?", back: "O adquirente.", tags: [] };
    const cG = { titulo: "LC 214 > Da sujeição passiva", front: "Pergunta", back: "Resposta", tags: [] };
    const rC = a.ramSugerirRamoDoCartao(cS, ramos, ch);
    ok(rC && rC.id === "da_sujeicao_passiva" && rC.via === "artigo" && a.ramSugerirRamoDoCartao(cG, ramos, ch).via === "titulo" && a.ramSugerirRamoDoCartao(cS, ramos) === null,
      "C1 o cartão que cita o art. 10 cai no ramo pelo artigo (o título ainda vem antes; sem o tópico, não há como saber a lei)");
  }

  /* ---- 4 e 5: o editor e a ficha ---- */
  {
    const { api: a } = rodar();
    a.matIniciar(); a.qsUiIniciar(); a.edIniciar();
    const TX = ["# T | prova: 2027-06-01 | horas: 12", "@ Reforma :: 5", "+ Lei Complementar 214 :: 5", "++ LIVRO I :: 5", "++ Da sujeição passiva :: 4", "++ Incidência :: 3"].join(NL);
    const ed = a.edCriar("T", TX);
    a.hubAbrirEdital(ed.id);
    const ch = a.matChave("Reforma", "Lei Complementar 214");
    a.leiGuardar({ nome: "Lei Complementar nº 214/2025", texto: LEI, topicos: [ch] });
    a.ramAbrirEditor({ editalId: ed.id, disciplina: "Reforma", topico: "Lei Complementar 214", chave: ch });
    /* (a ORDEM das caixas é conferida no navegador: o DOM dos testes não tem a árvore do index.html) */
    const cam = a.$("ramCaminhos");
    ok(/ram-cam-primeiro/.test(a.$("ramCamLei").className) && cam.open === true && a.ramLeiPrimeiroPintar() === true,
      "E1 com lei que bate, o caminho da lei vem primeiro, em destaque, e aberto (há guarda-chuva)");
    ok(a.$("btnRamRedividirEngloba").hidden === false && a.$("btnRamLeiRedividir").hidden === false, "E2 o guarda-chuva com lei à mão: 'redividir pela lei' ao lado do problema");
    a.$("btnRamLeiRedividir").onclick();
    const lin = a.ramLinhasAtual();
    const suj = lin.find((l) => l.nome === "Da sujeição passiva");
    ok(lin.length === 7 && !lin.some((l) => l.nome === "LIVRO I") && suj && suj.idOrig === "da_sujeicao_passiva" && suj.nota === "arts. 8 a 14",
      "E3 redividir: a lista vira a da árvore; o ramo de mesmo nome continua sendo ele, com a faixa: " + lin.map((l) => l.nome).join(" | "));
    ok(/Lista refeita pela árvore da lei: 7 ramos\. Continuam com o que já tinham: 1\. Saem: 2/.test(a.$("ramMsg").textContent) && /Peso pelo tamanho/.test(a.$("ramMsg").textContent)
      && a.$("ramAvisoApagar").hidden === false && /LIVRO I/.test(a.$("ramAvisoApagar").textContent), "E4 a mensagem diz o que mudou e de onde vem o peso; o aviso de antes de salvar mostra o que sai: " + a.$("ramMsg").textContent);
    const r = a.ramSalvar();
    const salvos = a.edRamosDoTopico(ed.texto, "Reforma", "Lei Complementar 214");
    ok(r.ok && salvos.length === 7 && salvos.find((x) => x.nome === "Da sujeição passiva").nota === "arts. 8 a 14", "E5 salvar grava os ramos com a faixa na nota");
    /* a ficha */
    const it = a.montarPlano(a.lerEdital(ed.texto), { horas: 12, prova: "2027-06-01", feitos: {} }).itens.find((i) => i.nome === "Lei Complementar 214");
    a.matAbrirFicha({ disciplina: "Reforma", topico: "Lei Complementar 214", chave: ch }, { ramos: it.ramos, item: it, editalId: ed.id });
    a.matFichaEscolher("da_sujeicao_passiva");
    const ir = a.$("matFichaLista").querySelectorAll(".mat-ficha-ir-arts")[0];
    ok(ir && /⚖ ler arts\. 8 a 14/.test(ir.textContent) && /este ramo: arts\. 8 a 14/.test(a.$("matFichaLista").textContent), "F1 na ficha, o ramo com faixa diz a faixa e tem '⚖ ler arts. 8 a 14'");
    /* (19.273.1) a nota com a descrição junto: o botão mostra só a faixa (antes, a frase inteira estourava o botão) */
    const longa = { nota: "Arts. 2º a 11. Conceito de operação com bens e serviços, momento da ocorrência do fato gerador e territorialidade" };
    ok(a.ramFaixaTexto(longa) === "arts. 2 a 11" && a.ramPrimeiroArtigo(longa) === "2" && J(a.ramFaixasDoRamo(longa)) === J([{ de: 200, ate: 1100 }])
      && a.ramFaixaTexto({ nota: "arts. 12 e 13" }) === "arts. 12 e 13" && a.ramFaixaTexto({ nota: "arts. 1 a 3; 58 a 62" }) === "arts. 1 a 3; 58 a 62" && a.ramFaixaTexto({ nota: "arts. 84 a 98-B" }) === "arts. 84 a 98-B",
      "F2a a faixa é MONTADA dos números (a descrição da nota não entra no botão): " + a.ramFaixaTexto(longa));
    ok(a.ramPrimeiroArtigo({ nota: "arts. 8 a 14" }) === "8" && a.ramFaixaTexto({ nota: "arts. 8 a 14" }) === "arts. 8 a 14" && a.ramFaixaTexto({ nota: "pregão" }) === "", "F2 a faixa para mostrar e o 1º artigo dela");
    a.matFichaEscolher("");
    ok(!a.$("matFichaLista").querySelectorAll(".mat-ficha-ir-arts").length, "F3 no tópico inteiro, sem o botão do ramo");
    a.$("dlgMatFicha").close();
  }

  /* ---- os textos ---- */
  {
    const { api: a } = rodar();
    ["ram_lei_gerais", "ram_lei_demais", "ram_lei_redividiu", "ram_lei_base_dados", "ram_lei_base_tamanho", "ram_lei_juntou", "ram_lei_redividir", "ram_lei_redividir_eng", "ram_lei_redividir_tip",
      "mat_ficha_ir_artigos", "mat_ficha_ir_artigos_tip", "mat_ficha_ramo_faixa", "qs_de_ramo_art"].forEach((k) =>
      ["pt", "en"].forEach((lg) => { a.setLanguage(lg); ok(a.t(k) && a.t(k) !== k, "I1 falta " + k + " em " + lg); }));
    a.setLanguage("pt");
  }
  return falhas;
}
module.exports = { testes };
