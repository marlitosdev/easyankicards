/* (19.101.0) A VIRADA PARA O EDITAL DEFINITIVO, COM APOIO DE IA
 *
 *   VI1  o pedido da virada usa as regras de hoje (blocos, questões, ramos) e pede os nomes do previsto e o de-para;
 *        o previsto vai sem o cabeçalho
 *   VI2  "copiado" só quando copiou; falhou, avisa
 *   VI3  o de-para é lido ("= D :: T => D :: T", com ";" para dividido) e sai do texto aplicado
 *   VI4  o cabeçalho é o seu: nome e horas ficam, a data vem do publicado, "previsto:" sai; sem data, "previsto:" fica
 *   VI5  um tópico que saiu aparece UMA vez, com tudo o que tem; material de OUTRO concurso não entra
 *   VI6  o destino vem sugerido pela IA (ou pelo nome parecido), marcado; escolher à mão tira a marca e vale
 *   VI7  aplicar leva o tópico inteiro: resumo, estudo, leis, julgados, questões e vínculos de citação
 *   VI8  o carimbo de pré-edital só pega os registros deste concurso
 *   VI9  (19.102.0) a virada guarda um recibo, e o ⋯ do topo oferece desfazer
 *   VI10 desfazer devolve tudo: texto, resumo, lei, citação e o carimbo; avisa se o plano mudou depois
 *   VI12 (19.294.0) a resposta copiada da tela (sem "+" e sem "#", ou com "\\+") é consertada e comparada como a original
 *   VI13 nenhum tópico lido: não diz que "todos saíram", não abre o passo 3 e não aplica
 *   VI14 um passo por vez: edital → resposta → conferir; a resposta colada (ou aberta de um arquivo) no passo 1 segue direto
 *   VI15 a conferência lista o que sai (com o destino da IA) e o que entra, e diz onde a ficha discorda do edital
 *   VI16 a "escolhas:" de um grupo que o edital publicado não tem sai do cabeçalho
 *   VI17 (19.300.0) separa o que mudou de lugar, o que sai de vez e o que é novo de verdade; destino inexistente não vale
 *   VI18 o peso é comparado pela fatia da prova quando os dois lados têm números
 *   VI19 "copiar a conferência" leva tudo, com as listas abertas ou fechadas; a comparação fica no registro
 *   VI21 aplicar (e desfazer) a virada repinta o resumo da bancada e o quadro de confiança do pré-edital
 *   VI20 lista comprida vem fechada; a pergunta de aplicar usa os mesmos números
 *   VI11 (19.260.0) previsto com ramos: a regra dos "++" entra, com a ordem de mantê-los; o texto divulgado vai dentro do pedido
 */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = []; let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const ano = new Date().getFullYear() + 1;
  const { api, janela } = rodar();
  api.matIniciar(); api.edIniciar(); api.hubIniciar(); api.leiIniciar && api.leiIniciar();
  (api.editaisLista() || []).slice().forEach((x) => api.edApagar(x.id));
  api.diarioPor([]);
  const PRE = ["# ISS Recife | previsto: " + ano + "-03.." + ano + "-06 | horas: 15",
    "@ Direito Tributário :: 5 :: confirmada", "+ ISS :: 5", "+ Obrigação tributária :: 4",
    "@ Contabilidade :: 4 :: provável", "+ PCASP :: 4", "+ Mineração de dados :: 2"].join("\n");
  const e = api.edCriar("ISS Recife — Auditor", PRE);
  const outro = api.edCriar("TCE-PE", "# TCE-PE | prova: " + ano + "-09-10 | horas: 20\n@ Controle :: 5\n+ Auditoria :: 5");
  api.hubAbrirEdital(e.id);
  api.vrIniciar();

  /* ---- VI1 / VI2 ---- */
  const pr = api.vrPrompt(PRE);
  ok(/PESO DA DISCIPLINA EM QUESTÕES/.test(pr) && /BLOCOS COM NOTA MÍNIMA/.test(pr) && /OS NOMES DO PREVISTO VALEM/.test(pr) && /= Disciplina do previsto :: Tópico do previsto => Disciplina publicada :: Tópico publicado/.test(pr)
    && /\+ Mineração de dados :: 2/.test(pr) && !/previsto: \d{4}/.test(pr) && !/horas: 15/.test(pr),
    "VI1 o pedido tem as regras de hoje, os nomes, o de-para e o previsto sem cabeçalho");
  janela.__area = "";
  const r1 = await api.vrGerarPrompt();
  ok(r1 === true && /OS NOMES DO PREVISTO VALEM/.test(janela.__area || ""), "VI2 copiou o pedido novo");
  const wt = janela.navigator.clipboard.writeText;
  janela.navigator.clipboard.writeText = async () => { throw new Error("negado"); };
  const r2 = api.vrGerarPrompt();
  await new Promise((r) => setImmediate(r));
  api.uiModalResponder(true);
  ok(await r2 === false, "VI2b a cópia falhou: avisa e não diz 'copiado'");
  janela.navigator.clipboard.writeText = wt;

  /* ---- VI11 (19.260.0) previsto com ramos: a regra dos "++" entra, com a ordem de mantê-los; o texto divulgado vai DENTRO ---- */
  {
    const PRER = PRE + "\n@ Direito Administrativo :: 4\n+ Licitações :: 5\n++ Contratação direta :: 4\n++ Modalidades :: 5";
    const semR = api.vrPrompt(PRE), comR = api.vrPrompt(PRER);
    ok(!/RAMIFICAÇÕES/.test(semR) && !/JÁ TEM RAMOS/.test(semR), "VI11 previsto sem ramos: o pedido não fala de ramos");
    const nR = (comR.match(/\n(\d+)\. RAMIFICAÇÕES/) || [])[1], nM = (comR.match(/\n(\d+)\. O SEU PLANO JÁ TEM RAMOS/) || [])[1], nD = (comR.match(/\n(\d+)\. PROVA DISCURSIVA/) || [])[1], nN = (comR.match(/\n(\d+)\. OS NOMES DO PREVISTO VALEM/) || [])[1];
    ok(nR && nM && nD && nN && Number(nM) === Number(nR) + 1 && Number(nD) === Number(nM) + 1 && Number(nN) === Number(nD) + 1 && /NUNCA os transforme em tópicos "\+"/.test(comR) && /\n\+\+ Contratação direta :: 4/.test(comR),
      "VI11a com ramos: a regra dos ramos e a de mantê-los, e a da discursiva (19.301.0), entram numeradas antes dos nomes, e o previsto leva os '++': " + [nR, nM, nD, nN].join("/"));
    const pub = "ANEXO II — CONTEÚDO PROGRAMÁTICO\nDireito Tributário: 1. Obrigação tributária. 2. ISS.";
    const comPub = api.vrPrompt(PRE, pub);
    ok(comPub.indexOf(pub) > comPub.indexOf("EDITAL PUBLICADO:") && !/\[cole aqui o edital que saiu\]/.test(comPub), "VI11b o texto divulgado vai dentro do pedido, no lugar do lembrete");
    ok(/\[cole aqui o edital que saiu\]/.test(semR), "VI11c sem o texto, o lembrete fica");
    /* o botão: com o campo preenchido, copia com o texto e avisa em verde; vazio, avisa em âmbar onde colar */
    api.vrAbrir();
    ok(api.$("vrEdital") && api.$("vrEdital").value === "" && api.vrPassoVer() === 2 && /já copiou o pedido/.test(api.$("vrPromptMsg").textContent), "VI11d reabrir depois de copiar o pedido: campo limpo, direto no passo da resposta");
    api.$("vrEdital").value = pub;
    janela.__area = "";
    await api.vrGerarPrompt();
    ok((janela.__area || "").indexOf(pub) > 0 && /ok/.test(api.$("vrPromptMsg").className) && /com o edital dentro/.test(api.$("vrPromptMsg").textContent), "VI11e o botão leva o texto colado e confirma");
    ok((api.registroAtual() || []).some((x) => x.tipo === "VIRADA" && /com o texto divulgado/.test(String(x.extra))), "VI11f o registro diz que o texto foi junto");
    api.$("vrEdital").value = "";
    await api.vrGerarPrompt();
    ok(/atencao/.test(api.$("vrPromptMsg").className) && /SEM o texto divulgado/.test(api.$("vrPromptMsg").textContent), "VI11g vazio: copia, mas avisa onde colar o texto na IA");
    api.$("btnVrFechar") && api.$("btnVrFechar").onclick && api.$("btnVrFechar").onclick();
  }

  /* ---- coisas no tópico que vai sair ("Mineração de dados" → "Mineração de dados e big data") e no que muda de nome ("PCASP") ---- */
  const chMin = api.matChave("Contabilidade", "Mineração de dados");
  api.matGravar(chMin, "Resumo de mineração.", { disciplina: "Contabilidade", topico: "Mineração de dados" });
  const chPC = api.matChave("Contabilidade", "PCASP");
  api.matGravar(chPC, "Resumo do PCASP.", { disciplina: "Contabilidade", topico: "PCASP" });
  api.leiGuardar({ id: "l4320", nome: "Lei 4.320/1964", texto: "Art. 1º Um.", topicos: [chPC] });
  api.citVinculoSalvar({ trecho: "art. 1º", leiId: "l4320", artigos: [{ num: "1", numCru: "1" }], chave: chPC });
  /* material de OUTRO concurso, que não é órfão desta virada */
  api.matGravar(api.matChave("Controle", "Auditoria"), "Do TCE.", { disciplina: "Controle", topico: "Auditoria" });
  api.diarioPor([
    { d: "2026-10-01", c: chPC, disc: "Contabilidade", n: "PCASP", a: "feito", m: 60, cc: "ISS Recife" },
    { d: "2026-10-02", c: "x", disc: "Controle", n: "Auditoria", a: "feito", m: 90, cc: "TCE-PE" },
    { d: "2026-10-03", c: chMin, disc: "Contabilidade", n: "Mineração de dados", a: "feito", m: 30 },
    { d: "2026-10-04", c: "y", disc: "Português", n: "Crase", a: "feito", m: 20 },
  ]);
  api.edProgresso[chMin] = { e: "feito", d: "2026-10-03" };

  ok(api.$("edPreConf").hidden === false && /Contabilidade/.test(api.$("edPreConf").textContent), "VI21a no pré-edital o quadro está na tela");

  /* ---- a resposta da IA ---- */
  const POS = ["# ISS Recife — Auditor Fiscal | prova: " + ano + "-04-20 | horas: 12",
    "# discursiva | pontos: 30",
    "@ Direito Tributário :: 20q", "+ ISS :: 5", "+ Obrigação tributária :: 4",
    "@ Contabilidade Aplicada ao Setor Público :: 10q", "+ Plano de Contas Aplicado ao Setor Público :: 4", "+ Mineração de dados e big data :: 2",
    "= Contabilidade :: PCASP => Contabilidade Aplicada ao Setor Público :: Plano de Contas Aplicado ao Setor Público"].join("\n");

  /* VI3 */
  const dp = api.preDePara(POS + "\n= A :: B => C :: D ; C :: E");
  ok(dp.length === 3 && dp[0].para.topico === "Plano de Contas Aplicado ao Setor Público" && dp[2].para.topico === "E", "VI3 o de-para é lido, com ';' para dividido");
  /* VI4 */
  const fin = api.preCabecalhoVirada(PRE, POS);
  ok(/^# ISS Recife \| prova: \d{4}-04-20 \| horas: 15\n/.test(fin) && /# discursiva \| pontos: 30/.test(fin) && !/previsto:/.test(fin) && !/^= /m.test(fin) && !/Auditor Fiscal/.test(fin),
    "VI4 o cabeçalho é o seu (nome e horas), com a data do publicado; o de-para sai: " + fin.split("\n")[0]);
  const semData = api.preCabecalhoVirada(PRE, POS.replace(/ \| prova: [^|]+/, ""));
  ok(/^# ISS Recife \| previsto: /.test(semData), "VI4b sem data no publicado, o 'previsto:' fica: " + semData.split("\n")[0]);

  /* VI5 / VI6 */
  api.vrAbrir();
  api.$("vrTexto").value = POS;
  const c = api.vrConferir();
  const orf = api.vrOrfaosAtuais();
  const pc = orf.find((o) => o.topico === "PCASP"), mi = orf.find((o) => o.topico === "Mineração de dados");
  ok(orf.length === 2 && pc && mi && !orf.some((o) => o.topico === "Auditoria"), "VI5 um por tópico que saiu, e o material do TCE não entra: " + orf.map((o) => o.topico).join(", "));
  ok(pc.tem.material && pc.tem.leis === 1 && pc.tem.cit === 1 && mi.tem.estudo && mi.tem.material, "VI5b cada um diz o que tem: " + JSON.stringify(pc.tem));
  ok(pc.sugestao === "ia" && pc.destino && pc.destino.topico === "Plano de Contas Aplicado ao Setor Público" && /sugestão da IA/.test(api.$("vrOrfSug_" + orf.indexOf(pc)).textContent),
    "VI6 o destino do PCASP vem da IA, marcado");
  ok(mi.sugestao === "nome" && mi.destino && mi.destino.topico === "Mineração de dados e big data", "VI6b sem de-para, sugere pelo nome parecido: " + JSON.stringify(mi.destino));
  ok(/↪ Só mudaram de lugar ou de nome: 2/.test(api.$("vrAviso").textContent) && c.mudou.map((x) => x.por).join() === "ia,nome" && !c.sai.length && !c.novo.length,
    "VI6c o resumo diz que os dois mudaram de nome (um pela IA, um pelo nome), e que nada saiu nem é novo: " + api.$("vrAviso").textContent.slice(0, 300));
  ok(/⚠ 2 dos que mudam ou saem você já estudou|⚠ 1 dos que mudam ou saem você já estudou/.test(api.$("vrAviso").textContent) && !/Nada seu fica para trás/.test(api.$("vrAviso").textContent), "VI6f com estudo neles, avisa em vez de dizer que nada é seu");
  const kMi = orf.indexOf(mi);
  api.$("vrOrfSel_" + kMi).value = ""; api.$("vrOrfSel_" + kMi).onchange();
  ok(mi.tocado && !mi.destino && api.$("vrOrfSug_" + kMi).hidden === true, "VI6d escolher à mão ('deixar como está') tira a sugestão");
  api.vrConferir();
  ok(!api.vrOrfaosAtuais().find((o) => o.topico === "Mineração de dados").destino, "VI6e e a escolha sobrevive à nova conferência");

  /* VI7 / VI8: aplicar */
  const ap = api.vrAplicar();
  api.uiModalResponder(true);
  await new Promise((r) => setImmediate(r));
  api.uiModalResponder(true);
  await new Promise((r) => setImmediate(r));
  api.uiModalResponder && api.uiModalResponder(true);
  await ap;
  const chNovo = api.matChave("Contabilidade Aplicada ao Setor Público", "Plano de Contas Aplicado ao Setor Público");
  const mat = api.matResumosAtual();
  ok(mat[chNovo] && /Resumo do PCASP/.test(mat[chNovo].texto) && !mat[chPC], "VI7 o resumo foi para o tópico novo");
  ok(api.leisDoTopico(chNovo).some((l) => l.id === "l4320") && !api.leisDoTopico(chPC).length, "VI7b a lei foi junto");
  ok(api.citVinculosLer().some((v) => v.chave === chNovo && v.k.indexOf(chNovo + "|") === 0), "VI7c o vínculo de citação foi junto");
  ok(mat[chMin] && /mineração/.test(mat[chMin].texto), "VI7d o que ficou 'como está' não foi mexido");
  ok(api.$("edPreConf").hidden === true && /^2 disciplinas · 4 tópicos/.test(api.$("edBancResumo").textContent), "VI21 aplicada a virada, o quadro de pré-edital sai da tela e o resumo conta o plano novo: " + api.$("edPreConf").hidden + " / " + api.$("edBancResumo").textContent);
  const txt = api.$("editalTexto").value;
  ok(/^# ISS Recife \| prova: \d{4}-04-20 \| horas: 15/.test(txt) && !/^= /m.test(txt) && api.vrEhPrevisto() === false, "VI7e o texto aplicado tem o seu cabeçalho e não tem o de-para");
  const di = api.diarioAtual();
  ok(di[0].fase === "pre" && di[1].fase !== "pre" && di[2].fase === "pre" && di[3].fase !== "pre",
    "VI8 o carimbo pegou só o ISS (pelo nome e pelo tópico), não o TCE nem o tópico de fora: " + di.map((x) => x.fase || "-").join(","));
  /* VI9 / VI10: desfazer a virada por inteiro */
  const rec = api.vrReciboDe(e.id);
  ok(rec && rec.mat.length === 1 && rec.leis.length === 1 && rec.cit.length === 1 && rec.diario === 2 && rec.textoAntes === PRE,
    "VI9 a virada guardou o recibo (material, lei, citação, carimbo e o texto de antes)");
  ok(/Desfazer a virada/.test(api.t("vr_pronto_desfazer", { n: 30 })), "VI9b o aviso do fim da virada diz como desfazer");
  const itens = api.hubTopoMenuItens();
  const itD = itens.find((x) => x.id === "btnEdDesfazerVirada");
  ok(itD && /↶ Desfazer a virada de \d{2}\/\d{2}\/\d{4}/.test(itD.rot), "VI9c o ⋯ do topo oferece desfazer: " + (itD && itD.rot));
  api.$("editalTexto").value = api.$("editalTexto").value + "\n+ Um tópico novo :: 3";
  const perguntas = [];
  ok(await api.vrDesfazer(async (m) => { perguntas.push(m); return false; }) === false && /mudado depois da virada/.test(perguntas[0]) && api.vrReciboDe(e.id),
    "VI10 com o plano mudado depois, o desfazer avisa — e 'não' não desfaz");
  const dz = api.vrDesfazer(async () => true);
  await new Promise((r) => setImmediate(r));
  api.uiModalResponder(true);
  ok(await dz === true, "VI10b desfez");
  const mat2 = api.matResumosAtual();
  ok(mat2[chPC] && /Resumo do PCASP/.test(mat2[chPC].texto) && !mat2[chNovo], "VI10c o resumo voltou ao PCASP (e o tópico novo, que não existia, sumiu)");
  ok(api.leisDoTopico(chPC).some((l) => l.id === "l4320") && !api.leisDoTopico(chNovo).length, "VI10d a lei voltou");
  ok(api.citVinculosLer().some((v) => v.chave === chPC && v.k.indexOf(chPC + "|") === 0), "VI10e o vínculo de citação voltou");
  const di2 = api.diarioAtual();
  ok(di2.every((x) => !x.fase && !x.faseVirada), "VI10f o carimbo saiu do diário");
  ok(api.$("editalTexto").value === PRE && api.vrEhPrevisto() === true && !api.vrReciboDe(e.id) && !api.hubTopoMenuItens().some((x) => x.id === "btnEdDesfazerVirada"),
    "VI10g o plano voltou a ser o previsto e o recibo foi usado");
  ok(api.$("edPreConf").hidden === false && /Contabilidade/.test(api.$("edPreConf").textContent) && !/Aplicada ao Setor/.test(api.$("edPreConf").textContent), "VI21b desfeita, o quadro volta com as disciplinas do previsto");

  /* ---- (19.294.0) VI12 a VI16 ---- */
  {
    const PRE2 = ["# Receita X | horas: 30 | previsto: " + ano + "-02.." + ano + "-04 | escolhas: Língua Estrangeira=Inglês",
      "# ficha | banca: FGV | salario: R$ 24.000,00", "& Básicos | minimo: 50%",
      "@ Português :: 10q", "+ Crase :: 3", "+ Sintaxe :: 4", "++ Orações :: 3",
      "@ Inglês :: 2 | escolha: Língua Estrangeira", "+ Leitura :: 5", "@ Espanhol :: 2 | escolha: Língua Estrangeira", "+ Lectura :: 5",
      "@ Estatística :: 3", "+ Séries temporais :: 2"].join("\n");
    const POS2 = ["# Receita X 2026 | prova: " + ano + "-03-21 | horas: 20", "# ficha | banca: FGV | salario: R$ 22.000,00",
      "& Básicos | minimo: 50%", "@ Português :: 10p", "+ Crase :: 3 :: item do programa", "+ Sintaxe :: 4", "++ Orações :: 3",
      "@ Inglês :: 6p", "+ Leitura :: 5", "+ Vocabulário :: 4",
      "@ Lógica e Estatística :: 6p", "+ Séries :: 2 :: tendência",
      "= Estatística :: Séries temporais => Lógica e Estatística :: Séries"].join("\n");
    const e2 = api.edCriar("Receita X", PRE2);
    api.hubAbrirEdital(e2.id);
    const tela = POS2.replace(/^\+ /gm, "").replace(/^# /gm, "");
    const barras = POS2.replace(/^\+\+/gm, "\\+\\+").replace(/^([+#=@&])/gm, "\\$1");
    ok(api.lerEdital(tela).disciplinas.every((d) => !d.topicos.length), "VI12 como veio da tela, o leitor não acha tópico nenhum (o motivo do conserto)");
    const ct = api.edConsertarColagem(tela), cb = api.edConsertarColagem(barras);
    ok(ct.texto === POS2 && ct.semMais === 5 && /5 tópico\(s\) que chegaram sem o/.test(api.edConsertoTexto(ct)), "VI12a sem '+' e sem '#': volta igual ao original: " + ct.texto.slice(0, 200));
    ok(cb.texto === POS2 && cb.barras > 5, "VI12b com a barra na frente dos sinais: volta igual: " + cb.texto.slice(0, 120));
    ok(!api.edConsertarColagem(ct.texto).mudou && !api.edConsertarColagem(POS2).mudou, "VI12c o texto certo não é mexido");
    const soPesos = "@ Português :: 10q\n@ Inglês :: 6q";
    ok(!api.edConsertarColagem(soPesos).mudou, "VI12d a resposta só com disciplinas e pesos não ganha tópicos");

    /* VI14: abre no passo 1, um campo só */
    api.vrAbrir();
    ok(api.vrPassoVer() === 1 && api.$("vrS1").hidden === false && api.$("vrS2").hidden === true && api.$("btnVrAplicar").hidden === true && api.$("btnVrVoltar").hidden === true,
      "VI14 abre no passo 1: só o campo do edital, sem o 'Aplicar'");
    api.$("btnVrJaTenho").onclick();
    ok(api.vrPassoVer() === 2 && api.$("vrS1").hidden === true && api.$("vrS2").hidden === false && api.$("btnVrAplicar").hidden === true, "VI14a 'já tenho a resposta' vai ao passo 2");
    /* VI13: nada lido */
    const cru = "EDITAL Nº 1 — CONTEÚDO PROGRAMÁTICO. " + "Língua Portuguesa: crase, sintaxe, pontuação. ".repeat(8);
    api.$("vrTexto").value = cru;
    api.vrRespostaMudou();
    const av = () => api.$("vrAviso").textContent || "";
    ok(/Não achei nenhum tópico/.test(av()) && !/saíram do edital/.test(av()) && /linha\(s\) não foram lidas/.test(av()) && api.vrPassoVer() === 2, "VI13 nada lido: diz isso, e não que os tópicos saíram: " + av().slice(0, 120));
    ok((api.registroAtual() || []).some((x) => x.tipo === "VIRADA" && /nenhum tópico lido/.test(String(x.msg))), "VI13a fica no registro");
    api.$("uiModalMsg").textContent = "";
    const apl = api.vrAplicar();
    await new Promise((r) => setImmediate(r));
    const disse = api.$("uiModalMsg").textContent;
    for (let i = 0; i < 3; i++) { api.uiModalResponder(true); await new Promise((r) => setImmediate(r)); }
    await Promise.race([apl, new Promise((r) => setTimeout(r, 300))]);
    ok(/Não achei nenhum tópico/.test(disse) && api.$("editalTexto").value === PRE2, "VI13b aplicar sem tópico lido é recusado e o plano fica intacto: " + disse.slice(0, 80));
    const bEd = api.$("vrAviso").querySelectorAll("button").filter((b) => b.id === "btnVrEhEdital")[0];
    ok(bEd, "VI13c o edital cru no passo 2 oferece levar ao passo 1");
    if (bEd) bEd.onclick();
    ok(api.vrPassoVer() === 1 && api.$("vrEdital").value === cru && api.$("vrTexto").value === "", "VI13d e leva");
    /* digitar não compara a cada tecla; colar compara na hora */
    api.vrPasso(2);
    api.$("vrTexto").value = "@ Português :: 5"; api.vrRespostaMudou();
    ok(api.vrPassoVer() === 2 && !/Não achei/.test(av().replace(/[\s\S]*/, (m) => (api.$("vrAviso").hidden ? "" : m))), "VI14b digitando, espera");
    api.$("vrTexto").value = tela; api.vrRespostaMudou();
    ok(api.vrPassoVer() === 3 && api.$("vrTexto").value === POS2 && api.$("vrS2").hidden === true && api.$("btnVrAplicar").hidden === false && api.$("vrOrfaos").hidden === false,
      "VI14c colar a cópia da tela: conserta, compara e abre a conferência com o 'Aplicar'");
    ok(/Consertei o texto colado/.test(av()) && /✓ 3 tópicos continuam/.test(av()) && !/não tem “prova/.test(av()), "VI14d o quadro diz o conserto e os números certos: " + av().slice(0, 200));
    api.vrPasso(2); api.$("vrTexto").value = "@ Português :: 5"; api.vrRespostaMudou({ inputType: "insertFromPaste" });
    ok(/Não achei nenhum tópico/.test(av()) && !/Consertei/.test(av()), "VI14j colar um texto menor por cima também compara (e não repete o conserto do anterior): " + av().slice(0, 100));
    api.$("vrAviso").hidden = true;
    api.$("vrTexto").value = "@ Português :: 6"; api.vrRespostaMudou({ inputType: "insertFromPaste" });
    ok(api.$("vrAviso").hidden === false, "VI14k e colar um texto do mesmo tamanho também");
    api.$("vrTexto").value = tela; api.vrRespostaMudou({ inputType: "insertFromPaste" });
    /* VI15 */
    const lista = (id) => api.$("vrAviso").querySelectorAll("details").filter((d) => d.id === id)[0];
    const sa = lista("vrListaSaem"), en = lista("vrListaEntram"), mu = lista("vrListaMudou");
    ok(sa && /⚠ Saem de vez[^:]*: 1\..*Some a disciplina inteira: Espanhol/.test(sa.textContent) && /Espanhol \(a disciplina inteira\): Lectura/.test(sa.textContent) && !/Séries/.test(sa.textContent) && sa.open === true, "VI15 sai de vez: só o que não tem destino, aberto: " + (sa && sa.textContent));
    ok(mu && /↪ Só mudaram de lugar ou de nome: 1/.test(mu.textContent) && /Estatística › Séries temporais → Lógica e Estatística › Séries/.test(mu.textContent) && !mu.open, "VI15g mudou de lugar: com o destino da IA, fechado: " + (mu && mu.textContent));
    ok(en && /\+ Novos de verdade[^:]*: 1\./.test(en.textContent) && /Inglês: Vocabulário/.test(en.textContent) && !/Séries/.test(en.textContent), "VI15a novo de verdade: o destino de quem mudou não é novo: " + (en && en.textContent));
    ok(/Salário: R\$ 24\.000,00 \(no edital: R\$ 22\.000,00\)/.test(av()) && !/Banca:/.test(av()), "VI15b só o dado da ficha que discorda: " + av().slice(-300));
    ok(/Nada seu fica para trás: nos 2 tópicos/.test(av()), "VI15d sem nada seu nos que mudam ou saem, diz isso");
    api.$("btnVrVoltar").onclick();
    ok(api.vrPassoVer() === 2 && api.$("vrTexto").value === POS2 && api.$("vrAviso").hidden === true, "VI14e 'trocar a resposta' volta com o texto no lugar");
    api.$("vrTexto").value = POS2 + " ; Português :: Crase"; api.vrConferir();
    ok(/↪ Só mudaram de lugar ou de nome: 1\./.test(av()) && /→ Lógica e Estatística › Séries; Português › Crase/.test(av()), "VI15e um tópico dividido em dois conta como um, com os dois destinos");
    /* parte da disciplina foi, parte saiu */
    {
      const guarda = api.$("editalTexto").value;
      api.$("editalTexto").value = guarda + "\n+ Amostragem :: 2";
      api.$("vrTexto").value = POS2; api.vrConferir();
      ok(/↪ Só mudaram de lugar ou de nome: 1\./.test(av()) && /⚠ Saem de vez[^:]*: 2\./.test(av()) && /Estatística: Amostragem/.test(av()) && !/inteira: [^.]*Estatística/.test(av()), "VI15f parte foi e parte saiu: cada uma no seu grupo, e a disciplina não é dada como sumida: " + av().slice(0, 400));
      api.$("editalTexto").value = guarda;
    }
    /* o ramo perdido é avisado */
    api.$("vrTexto").value = POS2.replace(/^\+\+ /gm, "+ "); api.vrConferir();
    ok(/tem 1 ramos/.test(av()), "VI15c o plano tinha ramos e a resposta não tem: avisa");
    /* VI14f: a resposta no passo 1, colada e por arquivo */
    api.vrAbrir();
    api.$("vrEdital").value = tela; api.vrEditalMudou();
    ok(api.vrPassoVer() === 3 && api.$("vrEdital").value === "" && /já é a resposta da IA/.test(api.$("vrPromptMsg").textContent), "VI14f a resposta colada no passo 1 segue direto para a conferência");
    api.vrAbrir();
    const arq = (nome, txt) => ({ name: nome, arrayBuffer: async () => new TextEncoder().encode(txt).buffer });
    ok(await api.vrLerArquivo(arq("plano.txt", "\uFEFF" + POS2), 1) === true && api.vrPassoVer() === 3, "VI14g o .txt da resposta aberto no passo 1 também");
    api.vrAbrir();
    ok(await api.vrLerArquivo(arq("edital.txt", cru), 1) === true && api.vrPassoVer() === 1 && api.$("vrEdital").value === cru && /caracteres lidos/.test(api.$("vrPromptMsg").textContent), "VI14h o edital aberto no passo 1 fica no campo, com aviso");
    ok(await api.vrLerArquivo(arq("vazio.txt", "  "), 2) === false && /Não consegui ler/.test(api.$("vrPromptMsg").textContent), "VI14i arquivo sem texto: avisa");
    /* VI16 */
    ok(!/escolhas:/.test(api.preCabecalhoVirada(PRE2, POS2)), "VI16 o grupo de escolha que sumiu sai do cabeçalho: " + api.preCabecalhoVirada(PRE2, POS2).split("\n")[0]);
    const comGrupo = POS2 + "\n@ Espanhol :: 2 | escolha: Língua Estrangeira\n+ Lectura :: 5";
    ok(/escolhas: Língua Estrangeira=Inglês/.test(api.preCabecalhoVirada(PRE2, comGrupo)), "VI16a o grupo que continua fica");
    api.$("dlgVirada").close();
    api.edApagar(e2.id);
  }
  /* ---- (19.300.0) VI17 a VI20 ---- */
  {
    const topicos = (l) => l.map((x) => "+ " + x + " :: 3").join("\n");
    const PRE3 = ["# Fisco | horas: 10 | previsto: " + ano + "-02.." + ano + "-04",
      "@ Português :: 10q", topicos(["Crase", "Sintaxe"]), "@ Contabilidade :: 8q", topicos(["Balanço", "Plano de contas aplicado"]),
      "@ Aduaneira :: 10q", topicos(["Despacho", "Valoração"]), "@ Estatística :: 6q", topicos(["Testes", "Regressão", "Séries"]),
      "@ Espanhol :: 2q :: boato", topicos(["Compreensão de textos"]), "@ Inglês :: 2q", topicos(["Compreensão de textos"])].join("\n");
    const POS3 = ["# Fisco | prova: " + ano + "-03-21",
      "@ Português :: 10p", topicos(["Crase", "Sintaxe"]), "@ Contabilidade :: 24p", topicos(["Balanço"]), "@ Aduaneira :: 24p", topicos(["Despacho", "Remessas"]),
      "@ Lógica e Estatística :: 6p", topicos(["Testes", "Regressão", "Séries"]), "@ Inglês :: 4p", topicos(["Compreensão de textos"]),
      "@ Comércio :: 8p", topicos(["Valoração", "Barreiras"]),
      "= Estatística :: Testes => Lógica e Estatística :: Testes", "= Estatística :: Regressão => Lógica e Estatística :: Regressão", "= Estatística :: Séries => Lógica e Estatística :: Séries",
      "= Aduaneira :: Valoração => Comércio :: Valoração", "= Contabilidade :: Plano de contas aplicado => Contabilidade :: PCASP"].join("\n");
    const e3 = api.edCriar("Fisco", PRE3);
    api.hubAbrirEdital(e3.id);
    api.vrAbrir();
    api.$("vrTexto").value = POS3;
    const c3 = api.vrConferir();
    const av = () => api.$("vrAviso").textContent || "";
    const L = (id) => { const d = api.$("vrAviso").querySelectorAll("details").filter((x) => x.id === id)[0]; return d ? d.textContent : ""; };
    ok(c3.mudou.length === 4 && c3.sai.length === 2 && c3.novo.length === 2 && c3.mudou.length + c3.sai.length === c3.somem.length, "VI17 4 mudaram, 2 saem, 2 novos: " + [c3.mudou.length, c3.sai.length, c3.novo.length].join("/"));
    ok(/Estatística → Lógica e Estatística \(todos os 3\): Testes; Regressão; Séries/.test(L("vrListaMudou")) && /Aduaneira → Comércio \(1 de 2\): Valoração/.test(L("vrListaMudou")), "VI17a juntos por disciplina, dizendo se foi toda: " + L("vrListaMudou"));
    ok(/Aduaneira: Remessas/.test(L("vrListaEntram")) && /Comércio: Barreiras/.test(L("vrListaEntram")) && !/Valoração|Testes/.test(L("vrListaEntram")), "VI17b novos, por disciplina: " + L("vrListaEntram"));
    ok(/Espanhol \(a disciplina inteira, que era “boato”\): Compreensão de textos/.test(L("vrListaSaem")), "VI17c o tópico de Espanhol sai de vez: o de Inglês, com o mesmo nome, já existia: " + L("vrListaSaem"));
    ok(/Contabilidade: Plano de contas aplicado \(a IA apontou Contabilidade › PCASP, que não está na resposta\)/.test(L("vrListaSaem")), "VI17d destino que não existe não vale, e é dito: " + L("vrListaSaem"));
    /* VI18 pesos: fatia da prova, e não o 1 a 5 */
    const P = L("vrListaPesos");
    ok(/Aduaneira: 27,8% → 31,6% da prova \(10 questões → 24 pontos\)/.test(P) && /Contabilidade: 22,2% → 31,6% da prova/.test(P), "VI18 a Aduaneira cresce (no 1 a 5 ela ficava em 5 → 5): " + P);
    ok(!/Inglês/.test(P) && /Comércio: nova na lista, 10,5% da prova \(8 pontos\)/.test(P) && /outro peso na prova: 3\. Novas na lista: 2\./.test(P), "VI18a quem ficou na mesma fatia não entra; a nova diz quanto vale: " + P);
    /* VI19 copiar leva tudo, com as listas fechadas */
    const bt = api.$("vrAviso").querySelectorAll("button").filter((b) => b.id === "btnVrCopiar")[0];
    ok(bt, "VI19 há o botão de copiar");
    janela.__area = "";
    ok(await api.vrCopiarConferencia(bt) === true && /^Conferência da virada: Fisco \(app v\d/.test(janela.__area) && /• Estatística → Lógica e Estatística/.test(janela.__area) && /• Comércio: Barreiras/.test(janela.__area)
      && /• Espanhol/.test(janela.__area) && /27,8% → 31,6%/.test(janela.__area) && /Nada seu fica/.test(janela.__area), "VI19a a cópia leva as listas, mesmo fechadas: " + janela.__area.slice(0, 400));
    ok((api.registroAtual() || []).some((x) => x.tipo === "VIRADA" && /conferência copiada/.test(String(x.msg))), "VI19b fica no registro");
    ok((api.registroAtual() || []).filter((x) => x.tipo === "VIRADA" && x.msg === "comparada" && /4 mudaram de lugar.*2 novos.*2 saem de vez/.test(String(x.extra))).length === 1, "VI19c a comparação fica no registro");
    api.vrConferir();
    ok((api.registroAtual() || []).filter((x) => x.tipo === "VIRADA" && x.msg === "comparada" && /4 mudaram de lugar.*2 novos/.test(String(x.extra))).length === 1, "VI19d uma vez por texto");
    /* com coisa sua: a cópia diz para onde vai */
    const chT = api.matChave("Estatística", "Testes");
    api.matGravar(chT, "Resumo de testes.", { disciplina: "Estatística", topico: "Testes" });
    api.vrConferir();
    ok(!/Nada seu fica/.test(av()) && /• Estatística › Testes → Lógica e Estatística › Testes/.test(api.vrTextoConferencia()), "VI19e com um resumo seu, o 'nada seu' sai e a cópia traz o destino: " + api.vrTextoConferencia().slice(-200));
    api.matGravar(chT, "", { disciplina: "Estatística", topico: "Testes" });
    /* VI20 muitos novos: fechado; a pergunta final usa os números separados */
    api.$("vrTexto").value = POS3 + "\n@ Outra :: 5p\n" + topicos("abcdefghijklmn".split("").map((x) => "Assunto " + x + x + x));
    api.vrConferir();
    const dn = api.$("vrAviso").querySelectorAll("details").filter((x) => x.id === "vrListaEntram")[0];
    ok(dn && !dn.open && /\+ Novos de verdade[^:]*: 16/.test(dn.textContent), "VI20 lista comprida de novos vem fechada");
    api.$("vrTexto").value = POS3;
    const apl = api.vrAplicar();
    await new Promise((r) => setImmediate(r));
    const perg = api.$("uiModalMsg").textContent;
    api.uiModalResponder(false);
    await apl;
    ok(/4 mudam de lugar ou de nome · 2 novos · 2 saem de vez/.test(perg) && api.$("editalTexto").value === PRE3, "VI20a a pergunta diz o mesmo que a tela, e 'não' não aplica: " + perg.slice(0, 200));
    api.$("dlgVirada").close();
    api.edApagar(e3.id);
  }
  api.edApagar(e.id); api.edApagar(outro.id); api.diarioPor([]);
  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };
