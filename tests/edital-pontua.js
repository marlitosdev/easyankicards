/* =====================================================================
 * PONTUAÇÃO E CORTES (19.55.0; telas da 19.306.0)
 *
 * O QUE PRECISA SER VERDADE:
 *  P1 a janela lê do texto os pesos e os blocos que já existem (inclusive o bloco de uma disciplina só = mínimo dela);
 *  P2 gravar escreve só os pesos ("10q"/"20p") e as linhas "&"; tópicos, ramos, motivos e cabeçalho ficam iguais;
 *  P3 disciplinas do mesmo grupo ficam juntas e as sem mínimo vêm antes dos blocos (senão cairiam num bloco);
 *  P4 gravar tira o item da conferência do edital;
 *  P5 a resposta da IA ("Disciplina | questões | pontos | mínimo | grupo") vai para a conferência, sem gravar;
 *  P6 com o edital criado, o texto colado fica recolhido e o resumo oferece "⚖ Pontuação e cortes".
 *  Q  (19.306.0) uma tela por vez; um campo de colar só; a mesma mudança contada UMA vez em todo lugar; uma conta só do
 *     "vale X%"; cada campo de colar reconhece a resposta do outro; gravar dá para desfazer (menos se o edital mudou depois).
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const TXT = [
    "# ISS Teste | prova: 2026-11-29 | horas: 33",
    "",
    "@ Sistema Tributário Brasileiro :: 5",
    "+ Tributos e suas espécies :: 5 :: base",
    "++ Taxas :: 5 :: art. 77",
    "+ Lançamento :: 5",
    "@ Noções de Direito Administrativo :: 4",
    "+ Atos administrativos :: 5",
    "@ Português :: 4",
    "+ Crase :: 5",
    "@ Raciocínio Lógico :: 2",
    "+ Tabela-verdade :: 5",
    "@ Informática :: 2",
    "+ Segurança da Informação :: 5",
  ].join("\n");
  const { api } = rodar();
  api.matIniciar(); api.edIniciar();
  const ed = api.edCriar("ISS Teste", TXT);
  api.hubAbrirEdital(ed.id || ed);
  api.$("editalTexto").value = TXT;

  /* ---- P1 ---- */
  ok(api.epAbrir() === true && api.$("dlgEdPontua").open, "P1 a janela abre");
  const c = api.epCtxAtual();
  ok(c.ds.length === 5 && c.tela === "ver" && !c.grupos.length && !api.epMudancas(c).length, "P1b sem numeros nem blocos: a tela 'ver', sem mudança nenhuma");

  /* ---- P2/P3: o caso Caruaru — Específicos em grupo, as outras com mínimo próprio ---- */
  c.grupos = [{ nome: "Conhecimentos Específicos", min: { tipo: "pct", valor: 50 } }];
  c.ds.forEach((d) => {
    if (/Tributário|Administrativo/.test(d.nome)) d.grupo = "Conhecimentos Específicos";
    if (d.nome === "Português") d.min = { tipo: "pct", valor: 50 };
    if (/Lógico|Informática/.test(d.nome)) d.min = { tipo: "pct", valor: 40 };
  });
  const novo = api.epNovoTexto(TXT, c);
  const r = api.lerEdital(novo);
  const bl = (nome) => r.blocos.find((b) => b.nome === nome);
  ok(bl("Conhecimentos Específicos") && bl("Conhecimentos Específicos").minimo.valor === 50 && bl("Conhecimentos Específicos").disciplinas.length === 2,
    "P2 o grupo vira um bloco com o minimo e as duas disciplinas: " + JSON.stringify(r.blocos.map((b) => [b.nome, b.disciplinas])));
  ok(bl("Português") && bl("Português").minimo.valor === 50 && bl("Raciocínio Lógico").minimo.valor === 40 && bl("Informática").disciplinas.join() === "Informática",
    "P2b cada disciplina com minimo proprio vira um bloco so dela");
  const conta = (rr) => rr.disciplinas.map((d) => d.nome + ":" + d.topicos.map((tp) => tp.nome + "/" + (tp.ramos || []).length + "/" + (tp.motivo || "")).join(",")).sort().join(";");
  ok(conta(r) === conta(api.lerEdital(TXT)) && r.cfg.prova === "2026-11-29" && r.cfg.horas === 33, "P2c topicos, ramos, motivos e cabecalho iguais");
  ok(r.disciplinas.find((d) => d.nome === "Sistema Tributário Brasileiro").peso === 5, "P2d sem numero do edital, o peso de 1 a 5 continua");

  /* gravar de verdade: vai para o edital, a conferência perde o item de corte */
  ok(api.epGravar() === true && !api.$("dlgEdPontua").open, "P2e gravar fecha a janela");
  const r2 = api.lerEdital(api.$("editalTexto").value);
  ok(r2.blocos.length === 4, "P2f o texto do edital passou a ter os 4 blocos");
  ok(api.edConfPendencias(r2, api.montarPlano(r2, { horas: 33, prova: "2026-11-29", feitos: {} }), ed.id || ed).indexOf("corte") < 0, "P4 com os cortes, sai o item 'pontos de corte' da conferencia");

  /* P1 de novo: lendo o texto gravado, a janela reconhece grupo e mínimos próprios */
  api.epAbrir();
  const c2 = api.epCtxAtual();
  ok(c2.grupos.length === 1 && c2.ds.find((d) => d.nome === "Português").min.valor === 50 && c2.ds.find((d) => /Tributário/.test(d.nome)).grupo === "Conhecimentos Específicos",
    "P1c a janela le de volta o grupo e os minimos proprios");

  /* ---- P3: disciplina sem mínimo não cai dentro de um bloco ---- */
  c2.ds.find((d) => d.nome === "Informática").min = null;
  const r3 = api.lerEdital(api.epNovoTexto(api.$("editalTexto").value, c2));
  ok(!r3.blocos.some((b) => b.disciplinas.indexOf("Informática") >= 0), "P3 a disciplina sem minimo fica fora de todos os blocos: " + JSON.stringify(r3.blocos.map((b) => [b.nome, b.disciplinas])));

  /* ---- P5: IA ---- */
  api.epAbrir();
  ok(/Sistema Tributário Brasileiro/.test(api.epPromptIA()) && /Disciplina \| questões \| pontos \| mínimo \| grupo/.test(api.epPromptIA()), "P5 o pedido leva a lista exata das disciplinas e o formato");
  const lido = api.epLerIA([
    "Disciplina | questões | pontos | mínimo | grupo",
    "Sistema Tributário Brasileiro | - | - | 50% | Conhecimentos Específicos",
    "Noções de Direito Administrativo | - | - | 50% | Conhecimentos Específicos",
    "Português | 10 | 20 | 50% | -",
    "Raciocínio Lógico | 5 | 5 | 40% | -",
    "Informática | 5 | 5 | 40% | -",
    "Química | 5 | 5 | 40% | -",
  ].join("\n"));
  const c3 = api.epCtxAtual();
  ok(lido.lidas === 5 && lido.problemas.length === 1 && /Química/.test(lido.problemas[0].msg) && /Química/.test(api.$("epConf").textContent), "P5b le as linhas e avisa a disciplina desconhecida");
  ok(c3.grupos[0] && c3.grupos[0].min.valor === 50 && c3.ds.find((d) => d.nome === "Português").min.valor === 50 && c3.ds.find((d) => d.nome === "Português").abs === 20,
    "P5c preenche grupo, minimos e pontos");
  ok(lido.avisos.some((a) => /3 das 5 disciplinas vieram com número/.test(a)) && /3 das 5/.test(api.$("epConf").textContent), "P5d so algumas com numero: os pesos ficam estimados, com aviso");
  ok(api.$("dlgEdPontua").open && c3.tela === "conf" && !/20p/.test(api.$("editalTexto").value), "P5e ler leva a conferencia, sem gravar nem fechar");

  /* ---- blocos (19.56.0) ---- */
  {
    api.epAbrir();
    const cb = api.epCtxAtual();
    await api.epCriarBloco("Bloco Teste");
    ok(cb.grupos.some((g) => g.nome === "Bloco Teste") && cb.aberto === "g:Bloco Teste" && /Bloco Teste/.test(api.$("epVer").textContent) && /Marque as disciplinas deste bloco/.test(api.$("epVer").textContent),
      "B1 criar bloco já o abre, para marcar as disciplinas");
    ok(!api.epMudancas(cb).length, "B1b bloco sem disciplina não conta como mudança (não é gravado)");
    const kb = cb.grupos.findIndex((g) => g.nome === "Bloco Teste");
    const ck = api.$("epBlocoD_" + kb + "_0");
    ck.checked = true; ck.onchange();
    ok(cb.ds[0].grupo === "Bloco Teste", "B1c marcar a disciplina a põe no bloco");
    api.epIr("conf");
    ok(api.epGravar() === false && /Bloco Teste está sem a nota mínima/.test(api.$("epConf").textContent) && api.$("btnEpGravar").disabled, "B2 bloco criado sem minimo nao grava, e a conferencia diz qual");
    api.$("btnEpFalta_0").onclick();
    ok(cb.tela === "ver" && cb.aberto === "g:Bloco Teste", "B3 'corrigir' leva ao campo do bloco");
    ok((await api.epCriarBloco("Bloco Teste")) === false && /Já existe um bloco/.test(api.$("epMsg").textContent), "B4 nome de bloco repetido é recusado, com aviso");
    api.$("dlgEdPontua").close();
  }

  /* ---- discursiva (19.56.0) ---- */
  {
    api.epAbrir();
    const cd = api.epCtxAtual();
    ok(cd.discursiva === "nao" && /Nada cadastrado/.test(api.$("epVer").textContent), "D0 sem a linha da discursiva, a tela diz que nada foi cadastrado");
    api.$("btnEpDisc").onclick();
    ok(cd.discursiva === "sim" && !!api.$("epDiscPontos") && !api.epMudancas(cd).length, "D0b '+ incluir' abre os campos; vazios, não são mudança");
    api.$("btnEpDisc").onclick();
    ok(cd.discursiva === "nao", "D0c fechar sem escrever nada volta a 'nada cadastrado'");
    api.$("btnEpDisc").onclick();
    api.$("epDiscPontos").value = "40"; api.$("epDiscPontos").oninput();
    ok(api.epGravar() === false && /Discursiva: falta quanto vale a prova objetiva/.test(api.$("epMsg").textContent), "D1 discursiva sem a objetiva nem disciplinas nao grava: " + api.$("epMsg").textContent);
    cd.disc.pontos = 40; cd.disc.objetiva = 90; cd.disc.minimo = { tipo: "pct", valor: 50 }; cd.disc.linhas = { min: 25, max: 30 }; cd.disc.corrigida = 50;
    cd.disc.disciplinas = ["Sistema Tributário Brasileiro"];
    api.epIr("conf");
    const cf = String(api.$("epConf").textContent);
    ok(/40 pontos/.test(cf) && /25 a 30 linhas/.test(cf) && /Só os 50 melhores da objetiva têm a discursiva corrigida/.test(cf) && /Sistema Tributário Brasileiro/.test(cf), "D2 a conferência mostra o valor, as linhas, a classificacao e onde cai: " + cf);
    ok(api.epMudancas(cd).length === 1, "D2b a discursiva inteira é UMA mudança");
    const tx = api.epNovoTexto(api.$("editalTexto").value, cd);
    const rd = api.lerEdital(tx);
    ok(rd.cfg.discursiva && rd.cfg.discursiva.pontos === 40 && rd.cfg.discursiva.disciplinas[0] === "Sistema Tributário Brasileiro" && rd.cfg.prova === "2026-11-29",
      "D3 a linha '# discursiva' vai para o cabecalho, sem estragar o resto: " + tx.split("\n").slice(0, 3).join(" / "));
    const p0 = api.montarPlano(api.lerEdital(api.$("editalTexto").value), { horas: 20, prova: "2026-11-29", hoje: "2026-11-01", feitos: {}, tempoRecente: null });
    const p1 = api.montarPlano(rd, { horas: 20, prova: "2026-11-29", hoje: "2026-11-01", feitos: {}, tempoRecente: null });
    ok(p1.discursiva && p1.discursiva.s === 31 && p1.fatia["Sistema Tributário Brasileiro"] > p0.fatia["Sistema Tributário Brasileiro"] && p1.fatia["Português"] < p0.fatia["Português"],
      "D4 a discursiva sobe a fatia de onde ela cai e encolhe as outras: " + JSON.stringify([p0.fatia, p1.fatia]));
    ok(api.epGravar() === true && api.lerEdital(api.$("editalTexto").value).cfg.discursiva.pontos === 40, "D5 gravar leva a discursiva para o edital");
    const comD = api.$("editalTexto").value;
    const semD = comD.split("\n").filter((l) => !/^\s*#\s*discursiva/i.test(l)).join("\n");
    const mD = api.edManterPontuacao(comD, semD);
    ok(mD.discursiva && api.lerEdital(mD.txt).cfg.discursiva && api.lerEdital(mD.txt).cfg.discursiva.pontos === 40, "D5b a revisao com IA que devolve o plano sem a discursiva nao a apaga");
    api.epAbrir();
    const ce = api.epCtxAtual();
    ok(ce.discursiva === "sim" && ce.disc.corrigida === 50, "D6 reabrir le a discursiva de volta");
    ce.discursiva = "nao"; ce.disc = { pontos: 0, objetiva: 0, minimo: null, linhas: null, corrigida: 0, disciplinas: [] };
    api.epLerIA("Discursiva | 40 | 90 | 50% | 25-30 | 50 | Sistema Tributário Brasileiro; Noções de Direito Administrativo");
    ok(ce.discursiva === "sim" && ce.disc.pontos === 40 && ce.disc.disciplinas.length === 2 && ce.disc.linhas.max === 30, "D7 a IA preenche a discursiva");
    api.$("dlgEdPontua").close();
    api.hubDiscTreinoMarcar(ed.id || ed, true);
    ok(api.hubDiscTreinoFeito(ed.id || ed) === true, "D8 o treino de escrita da semana fica marcado");
  }

  /* ---- compatibilidade com a revisão e a criação com IA (19.56.0) ---- */
  {
    const comCortes = api.$("editalTexto").value;
    const semCortes = comCortes.split("\n").filter((l) => !/^\s*&/.test(l)).join("\n");
    const m = api.edManterPontuacao(comCortes, semCortes);
    const rm = api.lerEdital(m.txt);
    ok(m.cortes && rm.blocos.length >= 3 && rm.blocos.some((b) => b.nome === "Conhecimentos Específicos"), "K1 plano novo sem cortes: os cortes do atual sao mantidos");
    const outro = comCortes.replace("& Português | minimo: 50%", "& Português | minimo: 60%");
    const m2 = api.edManterPontuacao(comCortes, outro);
    ok(!m2.cortes && m2.txt === outro, "K2 plano novo que ja traz cortes manda");
    const base = api.t("ed_prompt");
    ok(/Se o mínimo for de CADA disciplina/.test(base) && /Se o mínimo for de CADA disciplina/.test(api.edPromptRevisao(["# x", "@ A :: 3", "+ t :: 3"].join("\n"), [])), "K3 criar e revisar levam a mesma regra dos cortes");
    ok(/RAMIFICAÇÕES/.test(api.edPromptEdital(true)) && !/RAMIFICAÇÕES/.test(api.edPromptEdital(false)), "K4 o pedido de montar leva a regra dos ramos quando pedida");
    ok(api.t("ed_mud_ramos") !== "ed_mud_ramos", "K5 o aviso de ramos que somem existe");
    ok(api.hubConferir(ed.id || ed) === true, "K6 conferir no edital responde (abre, rola ate a conferencia ou abre a janela)");
  }

  /* ---- (19.57.0) M: o painel das mudanças da revisão e a discursiva no pedido ---- */
  {
    const A = ["# R | prova: 2030-01-01 | horas: 10", "& Básicos | minimo: 40%", "@ Português :: 3", "+ Crase :: 3", "+ Vírgula :: 2",
      "@ Direito :: 4", "+ Atos :: 4", "++ Vinculados :: 3", "++ Discricionários :: 3", "+ Licitação :: 3", "@ Geografia :: 2", "+ Mapas :: 2"].join("\n");
    const D = ["# R | prova: 2030-01-01 | horas: 10", "# discursiva | pontos: 30 | objetiva: 100 | disciplinas: Direito",
      "& Básicos | minimo: 50%", "@ Português :: 3", "+ Crase :: 4", "+ Vírgula :: 2",
      "@ Direito :: 5", "+ Atos :: 4", "++ Vinculados :: 3", "+ Licitação :: 3", "+ Contratos :: 3", "@ Contabilidade :: 3", "+ Balanço :: 3"].join("\n");
    const c = api.edCompararColagem(A, D, {});
    const m = api.edMudancasRevisao(A, D, c, { cortes: false, pesos: true, discursiva: false });
    const tem = (l, re) => l.some((x) => re.test(x));
    ok(tem(m.sai, /Geografia/) && tem(m.sai, /Mapas/) && tem(m.sai, /Discricion/), "M1 vermelho: disciplina, tópico e ramo que saem: " + JSON.stringify(m.sai));
    ok(tem(m.entra, /Contabilidade/) && tem(m.entra, /Contratos/) && tem(m.entra, /discursiva/i), "M2 verde: disciplina, tópico e discursiva que entram: " + JSON.stringify(m.entra));
    ok(tem(m.muda, /Direito: 4 → 5/) && tem(m.muda, /Crase: peso 3 → 4/) && tem(m.muda, /Básicos: 40% → 50%/), "M3 âmbar: pesos e corte que mudam: " + JSON.stringify(m.muda));
    ok(m.mantem.length === 1 && !tem(m.entra, /^Português/), "M4 azul só com o que o app manteve; o que não mudou não aparece");
    const m0 = api.edMudancasRevisao(A, A, api.edCompararColagem(A, A, {}), null);
    ok(!m0.sai.length && !m0.entra.length && !m0.muda.length, "M5 sem mudança, painel vazio");
    /* (19.263.0) o caso de 07/12: um tópico composto dividido em dois. Saía "vira “[object Object]”" e as partes entravam
     * TAMBÉM em "entra" (o herdeiro é { nome }, e era tratado como texto) */
    {
      const A2 = ["# R | horas: 10", "@ Português :: 3", "+ Ortografia oficial e acentuação gráfica :: 3", "+ Vírgula :: 2"].join("\n");
      const D2 = ["# R | horas: 10", "@ Português :: 3", "+ Ortografia oficial :: 3", "+ Acentuação gráfica :: 3", "+ Vírgula :: 2"].join("\n");
      const c2 = api.edCompararColagem(A2, D2, {});
      const m2 = api.edMudancasRevisao(A2, D2, c2, null);
      const linha = m2.muda.find((x) => /Ortografia oficial e acentuação/.test(x)) || "";
      ok((c2.herdados || []).length === 1 && /Ortografia oficial/.test(linha) && /Acentuação gráfica/.test(linha) && !/object Object/.test(m2.muda.join("|")),
        "M5b o tópico dividido diz em QUAIS partes virou (não '[object Object]'): " + linha);
      ok(!tem(m2.entra, /Ortografia oficial$/) && !tem(m2.entra, /Acentuação gráfica$/), "M5c e as partes não aparecem de novo em 'entra': " + JSON.stringify(m2.entra));
    }
    /* a regra da discursiva no pedido: só quando o plano ainda não tem a linha */
    ok(/PROVA DISCURSIVA/.test(api.edPromptEdital(false, undefined, { tem: false })) && !/PROVA DISCURSIVA/.test(api.edPromptEdital(false)) && !/PROVA DISCURSIVA/.test(api.edPromptEdital(false, undefined, { tem: true })), "M6 montar: a regra da discursiva só sem a linha");
    ok(!/\+\+/.test(api.t("ed_prompt_disc")), "M6b a regra nova não fala de ++");
    ok(/PROVA DISCURSIVA/.test(api.edPromptRevisao(A, [])) && /Mantenha a linha "# discursiva"/.test(api.edPromptRevisao(D, [])), "M7 revisar: pede a discursiva sem a linha; mantém com ela");
    const nv = api.hubNovoTexto({ nome: "N", prova: "2030-01-01", horas: 5, plano: "# Outro | horas: 99\n# discursiva | pontos: 20 | objetiva: 80 | disciplinas: A\n@ A :: 3\n+ t :: 3" });
    const rn = api.lerEdital(nv);
    ok(rn.cfg.discursiva && rn.cfg.discursiva.pontos === 20 && rn.cfg.horas === 5, "M8 criar guarda a linha da discursiva e descarta o outro cabeçalho: " + nv);
    ok(api.edConfPendencias(api.lerEdital(A), null, "mx").indexOf("discursiva") >= 0 && api.edConfPendencias(api.lerEdital(D), null, "mx").indexOf("discursiva") < 0, "M9 conferência: discursiva pendente só sem a linha");
    api.edConfDispensar("mx", "discursiva");
    ok(api.edConfPendencias(api.lerEdital(A), null, "mx").indexOf("discursiva") < 0, "M10 'não tem discursiva' tira o item");
  }

  /* ---- (19.58.0) X: o texto colado da TELA do chat e o mínimo na linha "@" são consertados ---- */
  {
    const tela = [
      "ISS X Auditor | prova: 2030-11-29 | horas: 27",
      "discursiva | pontos: 40 | objetiva: 90 | disciplinas: Tributário",
      "& Conhecimentos Específicos | minimo: 30 @ Tributário :: 8q", "",
      "* Princípios :: 5 :: tema basilar !d ++ Legalidade :: 5 :: exceções !d ++ Anterioridade :: 5 :: regras !d", "",
      "* Lançamento :: 5 :: núcleo !d @ Administrativo :: 4q", "",
      "* Atos :: 5 :: central !d & Conhecimentos Básicos @ Português :: 10q | minimo: 10", "",
      "* Crase :: 5 :: clássico @ Lógica :: 5q | minimo: 2", "",
      "* Tautologias :: 2 :: P & Q e contingências @ Redação :: 3q", "",
      "* Coesão :: 3 :: P&D na prática",
    ].join("\n");
    ok(api.lerEdital(tela).disciplinas.length === 0, "X0 como veio da tela, o leitor não acha nada (o motivo do conserto)");
    const c = api.edConsertarColagem(tela);
    const r = api.lerEdital(c.texto);
    const D = (n) => r.disciplinas.find((d) => d.nome === n);
    const B = (n) => (r.blocos || []).find((b) => b.nome === n);
    ok(c.mudou && r.cfg.prova === "2030-11-29" && r.cfg.horas === 27 && r.cfg.discursiva && r.cfg.discursiva.pontos === 40, "X1 o cabeçalho e a discursiva voltam com o '#'");
    ok(r.disciplinas.length === 5 && D("Tributário").topicos.length === 2 && D("Tributário").topicos[0].ramos.length === 2, "X2 disciplinas, tópicos e ramos separados: " + c.texto);
    ok(D("Português").abs === 10 && B("Português") && B("Português").minimo.valor === 10 && B("Lógica").minimo.valor === 2, "X3 o mínimo na linha '@' vira bloco próprio e o 10q não se perde");
    ok(B("Conhecimentos Específicos").minimo.valor === 30 && B("Conhecimentos Específicos").disciplinas.join() === "Tributário,Administrativo", "X4 o bloco das específicas fica com as dele");
    ok(B("Conhecimentos Básicos") && B("Conhecimentos Básicos").disciplinas.join() === "Redação", "X5 a disciplina sem mínimo continua no bloco de antes (os de mínimo próprio vão para o fim)");
    ok(/P & Q e contingências/.test(c.texto) && /P&D na prática/.test(c.texto), "X6 '&' dentro de um motivo não vira bloco");
    ok(!api.edConsertarColagem(c.texto).mudou, "X7 consertar de novo não muda nada");
    const certo = ["# A | prova: 2030-01-01 | horas: 5", "& B | minimo: 50%", "@ A :: 3", "+ t :: 3 :: x * y", "++ r :: 2"].join("\n");
    ok(!api.edConsertarColagem(certo).mudou, "X8 um plano já certo volta igual");
    /* (19.59.2) "*" no tópico com os "++" já em linha própria: o "++" não pode fazer o conserto achar que está tudo certo */
    const meio = ["# M | prova: 2030-01-01 | horas: 5", "@ A :: 5", "", "* t1 :: 5 :: x !d", "++ r1 :: 4 :: y", "", "* t2 :: 3 :: z", "", "@ B :: 10q", "", "* t3 :: 2"].join("\n");
    const cm = api.edConsertarColagem(meio);
    ok(cm.mudou && cm.topicos === 3 && !/^\s*\*/m.test(cm.texto) && api.lerEdital(cm.texto).disciplinas[0].topicos[0].ramos.length === 1, "X11 '*' vira '+' mesmo com '++' no texto: " + cm.texto);
    ok(/r1 :: 4 :: y\n\+ t2/.test(cm.texto), "X12 as linhas em branco entre tópicos saem: " + JSON.stringify(cm.texto));
    ok(!api.edConsertarColagem(cm.texto).mudou, "X13 de novo não muda");
    ok(/Português, Lógica/.test(api.edConsertoTexto(c)) && api.edConsertoTexto({ mudou: false }) === "", "X9 o aviso diz o que foi feito");
    /* na caixa: colar conserta e avisa */
    api.$("edColarTexto").value = tela;
    api.edConferirColagem();
    ok(/^# ISS X/.test(api.$("edColarTexto").value), "X10 a caixa da revisão é consertada ao colar");
  }

  /* ---- (19.58.0) W: o mínimo na linha "@" já gravado no edital — o aviso de "pesos estimados" não pode ficar preso ---- */
  {
    const T = ["# W | prova: 2030-11-29 | horas: 20", "& Específicos | minimo: 30", "@ Tributário :: 8q", "+ a :: 5",
      "& Básicos", "@ Português :: 10q | minimo: 10", "+ b :: 5", "@ Lógica :: 5q | minimo: 2", "+ c :: 5", "@ Redação :: 3q", "+ d :: 3"].join("\n");
    const r = api.lerEdital(T);
    const D = (n) => r.disciplinas.find((d) => d.nome === n);
    const B = (n) => (r.blocos || []).find((b) => b.nome === n);
    ok(D("Português").abs === 10 && D("Lógica").abs === 5, "W1 o 10q não se perde com '| minimo' na mesma linha");
    ok(B("Português") && B("Português").minimo.valor === 10 && B("Lógica").minimo.valor === 2, "W2 o mínimo da linha é o mínimo dela");
    ok(B("Básicos").disciplinas.join() === "Redação" && D("Redação").bloco === "Básicos", "W3 a seguinte sem mínimo continua no bloco de antes");
    const pl = api.montarPlano(r, { hoje: "2030-01-01" });
    ok(pl.fatiaExata && api.edConfPendencias(r, pl, "w1").indexOf("pesos") < 0, "W4 com todos os números, o aviso de pesos sai");
    const e = api.epEstado(T);
    ok(e.ds.find((d) => d.nome === "Português").min.valor === 10 && e.ds.find((d) => d.nome === "Português").abs === 10, "W5 a janela de pontuação lê o mínimo e o número");
    const nv = api.epNovoTexto(T, e);
    ok(!/\| *minimo/i.test(nv.split("\n").filter((l) => /^@/.test(l)).join("\n")) && /& Português \| minimo: 10/.test(nv), "W6 gravar pela janela tira o '| minimo' da linha '@' e escreve o bloco: " + nv);
    const r2 = api.lerEdital(T.replace("@ Redação :: 3q", "@ Redação :: 3"));
    const cx = api.edConferenciaEdital(r2, api.montarPlano(r2, { hoje: "2030-01-01" }), "w2");
    const txt = cx ? cx.textContent : "";
    ok(/Ainda sem o número do edital \(1\): Redação/.test(txt), "W7 o aviso diz qual disciplina falta: " + txt.slice(0, 200));
  }

  /* ---- (19.59.0, telas da 19.306.0) C: ver o cadastrado, mudar o peso no lugar, conferir, gravar, desfazer e sair ---- */
  {
    const T = ["# C | prova: 2030-11-29 | horas: 10", "@ Alfa :: 5", "+ a :: 5", "+ b :: 3", "@ Beta :: 2", "+ c :: 5"].join("\n");
    const vez = async (p, sim) => { for (let i = 0; i < 4; i++) { await Promise.resolve(); api.uiModalResponder(sim); } return p; };
    api.$("editalTexto").value = T;
    ok(api.epAbrir() === true, "C1 a janela abre");
    const at = api.$("epVer").textContent;
    ok(/Alfapeso 5≈80%/.test(at) && /Betapeso 2≈20%/.test(at) && /Nada cadastrado/.test(at), "C2 cada disciplina numa linha, com o peso e quanto vale: " + at);
    ok(!api.$("epTelaVer").hidden && api.$("epTelaColar").hidden && api.$("epTelaConf").hidden, "C2b uma tela por vez");
    ok(!api.$("epPeso15_1") && !api.$("btnEpCancelar").hidden && !api.$("btnEpIa").hidden && api.$("btnEpConferir").hidden && api.$("btnEpGravar").hidden, "C2c sem mudança: nenhum campo aberto, só 'Fechar' e 'Atualizar com a IA'");
    ok((require("fs").readFileSync(require("path").join(__dirname, "..", "docs", "index.html"), "utf8").match(/data-i18n="ep_regra_[1-8]"/g) || []).length === 8, "C3 as regras dos pesos estão na janela");
    api.$("btnEpD_1").onclick();
    const sel = api.$("epPeso15_1");
    ok(sel && sel.value === "2" && api.epCtxAtual().aberto === "d:Beta", "C4 tocar na linha abre o peso 1-5 dela");
    sel.value = "4"; sel.onchange();
    const mud = api.epMudancas(api.epCtxAtual());
    ok(mud.length === 1 && /Beta: peso 2 \(1 a 5\) → peso 4 \(1 a 5\)/.test(mud[0].txt), "C5 a mudança é listada de → para: " + JSON.stringify(mud));
    ok(/≈/.test(api.$("epFatia_1").textContent) && api.$("epFatia_1").textContent !== "≈20%" && /era peso 2/.test(api.$("epLinSub_1").textContent), "C6 a linha mostra a fatia nova ao vivo e o que era: " + api.$("epFatia_1").textContent + " " + api.$("epLinSub_1").textContent);
    ok(/^1 mudança sem gravar$/.test(api.$("epPe").textContent) && !api.$("btnEpConferir").hidden && api.$("btnEpCancelar").hidden && /btn-cinza/.test(api.$("btnEpIa").className), "C6b com mudança, o próximo passo é 'Conferir e gravar'");
    api.$("btnEpConferir").onclick();
    ok(/1 mudança · 1 disciplina igual/.test(api.$("epSub").textContent) && /Beta: peso 2/.test(api.$("epMuds").textContent) && !/Alfa: /.test(api.$("epMuds").textContent) && /O que muda no seu tempo de estudo/.test(api.$("epConf").textContent), "C7 a conferência mostra só o que muda e o efeito: " + api.$("epConf").textContent);
    api.$("btnEpVoltar").onclick();
    ok(api.epCtxAtual().tela === "ver" && api.$("editalTexto").value === T && api.epMudancas(api.epCtxAtual()).length === 1, "C7b voltar não grava nem perde a mudança");
    /* gravar direto da conferência, com desfazer */
    api.epIr("conf");
    ok(api.epGravar() === true && /@ Beta :: 4/.test(api.$("editalTexto").value) && /@ Alfa :: 5/.test(api.$("editalTexto").value) && !api.$("dlgEdPontua").open, "C8 grava só o peso mudado e fecha: " + api.$("editalTexto").value);
    const gravado = api.$("editalTexto").value, idC = api.epCtxAtual().id;
    ok(api.epDesfazer(idC, T, gravado) === true && api.$("editalTexto").value === T, "C8b desfazer devolve o edital como estava");
    api.$("editalTexto").value = gravado + "\n+ outro :: 3";
    ok(api.epDesfazer(idC, T, gravado) === false && /outro/.test(api.$("editalTexto").value), "C8c se o edital mudou depois, desfazer é recusado (não apaga o que veio depois)");
    /* sem mudança: avisa e não grava */
    api.$("editalTexto").value = T;
    api.epAbrir();
    ok(api.epGravar() === false, "C9 sem mudança não há o que gravar");
    /* sair com mudança pergunta; "Cancelar" mantém a janela aberta */
    api.epAbrirCampo("d:Alfa");
    api.$("epPeso15_0").value = "3"; api.$("epPeso15_0").onchange();
    ok((await vez(api.epFechar(), false)) === false && api.$("dlgEdPontua").open, "C10 sair com mudança pergunta; cancelar continua na janela");
    ok((await vez(api.epFechar(), true)) === true && !api.$("dlgEdPontua").open && /@ Alfa :: 5/.test(api.$("editalTexto").value), "C11 'sair sem gravar' fecha e o edital fica como estava");
    /* com os números do edital, o vale é exato */
    api.$("editalTexto").value = T.replace("@ Alfa :: 5", "@ Alfa :: 10q").replace("@ Beta :: 2", "@ Beta :: 5q");
    api.epAbrir();
    const at2 = api.$("epVer").textContent;
    ok(/Alfa10 questões67%/.test(at2) && !/≈/.test(at2) && /^15 questões na objetiva$/.test(api.$("epPe").textContent), "C12 com números, exato, e o total no rodapé: " + at2 + " / " + api.$("epPe").textContent);
    /* trocar a unidade vale para todas e é UMA mudança */
    api.epAbrirCampo("d:Alfa");
    api.$("epUni_0").value = "p"; api.$("epUni_0").onchange();
    const mu = api.epMudancas(api.epCtxAtual());
    ok(api.epCtxAtual().ds.every((d) => d.unidade === "p") && mu.length === 1 && /2 disciplinas passa a ser de pontos/.test(mu[0].txt), "C13 trocar questões por pontos é uma mudança só: " + JSON.stringify(mu));
    try { api.$("dlgEdPontua").close(); } catch (e) {}
  }

  /* ---- (19.59.1) V: o que impede gravar é dito por nome, com o caminho até o campo ---- */
  {
    const T = ["# V | prova: 2030-11-29 | horas: 10", "@ Alfa :: 5", "+ a :: 5", "@ Beta :: 2", "+ c :: 5"].join("\n");
    api.$("editalTexto").value = T;
    api.epAbrir();
    const c = api.epCtxAtual();
    c.discursiva = "sim"; c.disc.pontos = 40;
    api.epIr("conf");
    const msg = String(api.$("epConf").textContent);
    ok(api.epGravar() === false && api.$("editalTexto").value === T, "V1 com falta, nada é gravado");
    ok(/Falta resolver antes de gravar/.test(msg) && /quanto vale a prova objetiva/.test(msg) && /em quais disciplinas/.test(msg), "V2 a conferência diz o que falta, por nome: " + msg);
    ok(api.$("btnEpGravar").disabled === true, "V3 o botão de gravar fica travado enquanto falta");
    api.$("btnEpFalta_0").onclick();
    ok(c.tela === "ver" && c.aberto === "disc", "V4 'corrigir' abre a discursiva");
    try { api.$("dlgEdPontua").close(); } catch (e) {}
  }

  /* ---- (19.306.0) Q: a tela de 21/12 — um campo de colar, uma contagem, uma conta, e cada resposta no seu lugar ---- */
  {
    const B = ["Portugues", "Raciocinio Logico", "Direito Constitucional"], E = ["Direito Tributario", "Auditoria", "Legislacao Aduaneira"];
    const pts = { Portugues: 20, "Raciocinio Logico": 20, "Direito Constitucional": 20, "Direito Tributario": 60, Auditoria: 50, "Legislacao Aduaneira": 50 };
    const T = ["# Q | prova: 2030-11-29 | horas: 10", "& Basicos | minimo: 50%"].concat(B.map((d) => "@ " + d + " :: " + pts[d] + "p\n+ t " + d + " :: 3"), "& Especificos | minimo: 50%", E.map((d) => "@ " + d + " :: " + pts[d] + "p\n+ t " + d + " :: 3")).join("\n");
    const resp = B.map((d) => d + " | " + pts[d] / 2 + " | " + pts[d] + " | 50% | Basicos").concat(E.map((d) => d + " | " + pts[d] / 2 + " | " + pts[d] + " | 50% | Especificos"), "Discursiva | 60 | 220 | 50% | 20-30 | 120 | Direito Tributario; Legislacao Aduaneira").join("\n");
    api.$("editalTexto").value = T;
    api.epAbrir();
    ok(/^220 pontos na objetiva$/.test(api.$("epPe").textContent) && /60 pontos · mínimo 50%/.test(api.$("epVer").textContent) && /160 pontos · mínimo 50%/.test(api.$("epVer").textContent), "Q1 os totais e o mínimo de cada bloco à vista: " + api.$("epPe").textContent);
    api.$("btnEpIa").onclick();
    const html = require("fs").readFileSync(require("path").join(__dirname, "..", "docs", "index.html"), "utf8");
    const dlg = html.slice(html.indexOf('<dialog id="dlgEdPontua"'), html.indexOf("</dialog>", html.indexOf('<dialog id="dlgEdPontua"')));
    ok(api.epCtxAtual().tela === "colar" && api.$("epTelaVer").hidden && (dlg.match(/<textarea(?![^>]*readonly)/g) || []).length === 1, "Q2 na tela de colar há UM campo só");
    ok(!/btnEpIaLer/.test(dlg), "Q2b e nenhum botão de 'preencher': a leitura é ao colar");
    api.$("epIaResp").value = resp;
    api.epColou(true);
    const c = api.epCtxAtual(), mud = api.epMudancas(c);
    ok(c.tela === "conf" && mud.length === 1 && mud[0].tipo === "disc", "Q3 colou, leu e foi para a conferência; a discursiva é UMA mudança: " + JSON.stringify(mud.map((m) => m.txt)));
    ok(/^li 7 linhas · 1 mudança · 6 disciplinas iguais$/.test(api.$("epSub").textContent), "Q4 o subtítulo diz o mesmo número: " + api.$("epSub").textContent);
    const cf = String(api.$("epConf").textContent);
    ok(!api.$("epAvisos") || !/linha \d/.test(cf), "Q5 linha lida sem problema não vira lista: " + cf.slice(0, 200));
    /* uma conta só do "vale": a da conferência é a mesma da tela de ver */
    const f = api.epFatiasDe(api.epNovoTexto(T, c)).fatia;
    ok(cf.indexOf("→ " + f["Direito Tributario"] + "%") >= 0, "Q6 o depois da conferência é o do plano: " + f["Direito Tributario"] + " em " + cf);
    api.epIr("ver");
    ok(c.ds.every((d, k) => api.$("epFatia_" + k).textContent === f[d.nome] + "%"), "Q6b e o da tela de ver também");
    ok(/60 pontos na discursiva|60 na discursiva/.test(api.$("epVer").textContent + api.$("epPe").textContent) || /1 mudança/.test(api.$("epPe").textContent), "Q6c o rodapé acompanha");
    ok(api.epGravar() === true && /# discursiva \| pontos: 60 \| objetiva: 220/.test(api.$("editalTexto").value) && /& Basicos \| minimo: 50%/.test(api.$("editalTexto").value), "Q7 gravado, com os blocos no lugar");
    /* colar de novo a mesma resposta: nada muda, e diz isso */
    api.epAbrir(); api.epIr("colar"); api.$("epIaResp").value = resp; api.epColou(true);
    ok(/Nada muda: tudo o que veio na resposta já está gravado/.test(api.$("epConf").textContent) && api.$("btnEpGravar").hidden && !api.$("btnEpCancelar").hidden, "Q8 a mesma resposta de novo: nada muda, só 'Fechar'");
    api.epIr("colar"); api.$("epIaResp").value = resp.split("\n").pop(); api.epColou(true);
    ok(!/Sem linha na resposta/.test(api.$("epConf").textContent), "Q8b só a linha da discursiva: não lista todas as disciplinas como 'sem linha'");
    /* a objetiva da resposta não bate com a soma das disciplinas */
    api.epIr("colar"); api.$("epIaResp").value = resp.replace("| 60 | 220 |", "| 60 | 200 |"); api.epColou(true);
    ok(/somam 220 pontos, mas a objetiva está com 200/.test(api.$("epConf").textContent), "Q9 a soma que não bate é avisada");
    api.$("dlgEdPontua").close();
    /* a resposta de pontuação colada na REVISÃO DO PLANO vem para cá, lida */
    api.$("editalTexto").value = T;
    ok(api.epPareceResposta(resp, T) && !api.epPareceResposta(T, T) && !api.epPareceResposta("um texto qualquer\ncom duas linhas", T), "Q10 reconhece a resposta de pontuação, e só ela");
    api.$("edColarTexto").value = resp;
    ok(api.edConferirColagem() === null && api.$("edColarTexto").value === "" && api.$("dlgEdPontua").open && api.epCtxAtual().tela === "conf" && api.epMudancas(api.epCtxAtual()).length === 1,
      "Q11 colada na revisão do plano, abre a conferência certa em vez de recusar");
    ok(api.$("editalTexto").value === T, "Q11b sem gravar nada");
    api.$("dlgEdPontua").close();
    /* e o plano colado na tela de pontuação vai para a revisão do plano */
    api.epAbrir(); api.epIr("colar");
    api.$("epIaResp").value = T.replace("+ t Auditoria :: 3", "+ t Auditoria :: 5");
    api.epColou(true);
    ok(!api.$("dlgEdPontua").open && /@ Auditoria/.test(api.$("edColarTexto").value) && api.$("editalTexto").value === T, "Q12 o plano colado na pontuação é levado para a revisão do plano");
    api.$("edColarTexto").value = "";
    /* a discursiva no mesmo dia entra nos %; com data própria (fase 2), não entra — e o rodapé diz qual dos dois */
    const comD = T.replace("horas: 10", "horas: 10\n# discursiva | pontos: 60 | objetiva: 220 | disciplinas: Auditoria");
    api.$("editalTexto").value = comD; api.epAbrir();
    ok(api.$("epPe").textContent === "280 pontos no total (220 objetiva + 60 discursiva)", "Q12b no mesmo dia, o total da prova inteira: " + api.$("epPe").textContent);
    ok(/50 \+ 60 discursiva/.test(api.$("epVal_4").textContent) && /^\d+ pontos$/.test(api.$("epVal_3").textContent), "Q12b2 a disciplina em que ela cai mostra '50 + 60 discursiva'; as outras, só o número: " + api.$("epVal_4").textContent);
    ok(/ep-bl-disc/.test(api.$("epVer").children[0].children[2].className) && /60 pontos · sem mínimo/.test(api.$("epBlConta_disc").textContent) && /^\+ 60 pontos$/.test(api.$("epDiscP_0").textContent), "Q12b3 ela é um bloco ao lado dos outros, com os pontos e o mínimo");
    /* dividida entre duas: na proporção do que cada uma vale, como no plano */
    api.$("editalTexto").value = comD.replace("disciplinas: Auditoria", "disciplinas: Direito Tributario; Auditoria"); api.epAbrir();
    ok(/60 \+ 32,7 discursiva/.test(api.$("epVal_3").textContent) && /50 \+ 27,3 discursiva/.test(api.$("epVal_4").textContent) && api.$("epFatia_3").textContent === Math.round((60 + 32.7) / 280 * 100) + "%",
      "Q12b4 a soma mostrada explica a fatia: " + api.$("epVal_3").textContent + " = " + api.$("epFatia_3").textContent);
    api.$("editalTexto").value = comD.replace("# discursiva", "# fase 2: Escrita | prova: 2031-01-10 | horas: 10\n# discursiva"); api.epAbrir();
    ok(/280 pontos no total .*em outra data e não entra nos %/.test(api.$("epPe").textContent) && /também cai na discursiva/.test(api.$("epLinSub_4").textContent) && !/discursiva/.test(api.$("epVal_4").textContent) && api.$("epFatia_4").textContent === "23%", "Q12c em data própria, fora: " + api.$("epPe").textContent + " " + api.$("epFatia_4").textContent);
    /* (19.307.0) Z: tirar zero em uma disciplina elimina? — pergunta, resposta por um toque ou pela IA, e fica na ficha */
    const TZ = T.replace("horas: 10", "horas: 10\n# ficha | banca: FGV | cargo: Auditor");
    api.$("editalTexto").value = TZ; api.epAbrir();
    ok(/Tirar zero em uma disciplina elimina\?/.test(api.$("epRegrasVer").textContent) && !api.epMudancas(api.epCtxAtual()).length, "Z1 sem resposta, a tela pergunta; não é mudança");
    api.$("btnEpZerarSim").onclick();
    ok(/⚠ Tirar zero em uma disciplina elimina\./.test(api.$("epRegrasVer").textContent) && api.epMudancas(api.epCtxAtual()).map((m) => m.tipo + ":" + m.sinal).join() === "zerar:novo", "Z2 um toque responde, e é uma mudança");
    api.epIr("conf");
    const cz = String(api.$("epConf").textContent);
    ok((cz.match(/Tirar zero em uma disciplina elimina\./g) || []).length === 1 && !/Tirar zero/.test(api.$("epRegrasConf").textContent), "Z3 na conferência a regra aparece UMA vez, na lista do que muda: " + cz);
    ok(api.epGravar() === true && /# ficha \| banca: FGV \| cargo: Auditor \| zerar: elimina/.test(api.$("editalTexto").value), "Z4 fica na ficha do concurso, sem mexer no resto: " + api.$("editalTexto").value.split("\n").slice(0, 3).join(" / "));
    ok(api.lerEdital(api.$("editalTexto").value).disciplinas.length === 6, "Z4b e o plano continua inteiro");
    api.epAbrir();
    ok(!api.epMudancas(api.epCtxAtual()).length && /⚠ Tirar zero/.test(api.$("epRegrasVer").textContent), "Z5 reabrir lê a regra de volta");
    api.epCtxAtual().ds[0].abs = 22;
    ok(api.epGravar() === true && /zerar: elimina/.test(api.$("editalTexto").value), "Z6 gravar outra coisa não apaga a regra");
    api.$("editalTexto").value = T; api.epAbrir();
    const rz = api.epLerIA(resp + "\nZerar | SIM");
    ok(rz.lidas === 8 && !rz.problemas.length && api.epCtxAtual().zerar === "elimina", "Z7 a IA responde 'Zerar | SIM'");
    ok(api.epGravar() === true && api.lerEdital(api.$("editalTexto").value).cfg.ficha.zerar === "elimina", "Z7b edital sem ficha ganha a linha dela");
    api.$("editalTexto").value = T; api.epAbrir();
    const rd2 = api.epLerIA(resp + "\nZerar | NAO DIZ");
    ok(!rd2.problemas.length && !api.epCtxAtual().zerar && /elimina\?/.test(api.$("epRegrasConf").textContent), "Z8 'NAO DIZ' não vira regra: a pergunta continua");
    api.$("dlgEdPontua").close();
    api.$("editalTexto").value = T; api.epAbrir(); api.epLerIA(resp + "\nZerar | NAO");
    ok(api.epCtxAtual().zerar === "nao elimina" && /não elimina\./.test(api.$("epConf").textContent) && !/⚠ Tirar zero/.test(api.$("epConf").textContent), "Z9 'NAO' é dito sem alerta");
    ok(/Zerar \| SIM/.test(api.epPromptIA()), "Z10 o pedido à IA pergunta isso");
    /* a conferência não repete as disciplinas que já estão à vista */
    const ef = String(api.$("epEfeito").textContent);
    ok((ef.match(/Auditoria/g) || []).length === 1 && (ef.match(/Direito Tributario/g) || []).length === 1, "Q14 cada disciplina uma vez no efeito: " + ef);
    api.$("dlgEdPontua").close();
    /* bloco que o edital traz sem mínimo não some ao gravar outra coisa */
    const T3 = ["# Q3 | prova: 2030-11-29 | horas: 10", "& Basicos", "@ Alfa :: 5", "+ a :: 5", "@ Beta :: 2", "+ b :: 3"].join("\n");
    api.$("editalTexto").value = T3;
    api.epAbrir();
    api.epCtxAtual().ds[1].peso = 3;
    ok(api.epGravar() === true && /& Basicos/.test(api.$("editalTexto").value) && api.lerEdital(api.$("editalTexto").value).blocos[0].disciplinas.length === 2, "Q13 bloco sem mínimo continua no edital: " + api.$("editalTexto").value);
  }

  /* ---- (19.60.0) S: revisão SÓ DOS PESOS — pedido curto, resposta mesclada, tópicos intactos ---- */
  {
    const A = ["# S | prova: 2030-11-29 | horas: 10", "& Específicos | minimo: 50%", "@ Tributário :: 5", "+ a :: 5 :: x !d", "++ r1 :: 4", "+ b :: 3",
      "@ Administrativo :: 3", "+ c :: 4", "& Básicos", "@ Português :: 4", "+ d :: 5", "@ Inglês :: 2 | escolha: Língua", "+ e :: 3", "@ Espanhol :: 2 | escolha: Língua", "+ f :: 3"].join("\n");
    const conta = (tx) => { const r = api.lerEdital(tx); return r.disciplinas.length + "|" + r.disciplinas.reduce((x, d) => x + d.topicos.length + d.topicos.reduce((y, tp) => y + (tp.ramos || []).length, 0), 0); };
    api.$("editalTexto").value = A;
    /* o pedido */
    api.$("edColarSoPesos").checked = true;
    const pr = api.edColarPedidoTexto();
    ok(/SÓ OS PESOS DAS DISCIPLINAS/.test(pr) && /@ Tributário :: 5/.test(pr) && !/\+ a :: 5/.test(pr) && /Tributário: 2 tópicos/.test(pr), "S1 o pedido curto leva só disciplinas, blocos e o tamanho de cada uma");
    ok(pr.length < api.edPromptRevisao(A, []).length / 2 && /PROVA DISCURSIVA/.test(pr) && /escolha/.test(pr), "S2 bem menor, com a regra da discursiva e das escolhas");
    api.$("edColarSoPesos").checked = false;
    ok(!/SÓ OS PESOS/.test(api.edColarPedidoTexto()), "S3 sem o marcador, o pedido é o de sempre");
    /* a mescla */
    const R1 = ["# Outro | prova: 2020-01-01 | horas: 99", "# discursiva | pontos: 30 | objetiva: 70 | disciplinas: tributario", "& Específicos | minimo: 60%",
      "@ TRIBUTÁRIO :: 20q", "@ Administrativo :: 10q", "& Português | minimo: 50%", "@ Português :: 10q", "@ Inglês :: 5q | escolha: Língua", "@ Espanhol :: 5q | escolha: Língua", "@ Nova :: 5q"].join("\n");
    ok(api.edColarSoPesosResp(R1, A) && !api.edColarSoPesosResp(A, A), "S4 resposta sem tópicos é 'só pesos'; plano com tópicos não");
    const m = api.edMesclarPesos(A, R1);
    const rm = api.lerEdital(m.texto);
    const D = (n) => rm.disciplinas.find((d) => d.nome === n);
    ok(!m.erro && conta(m.texto) === conta(A), "S5 tópicos e ramos idênticos depois da mescla: " + m.erro);
    ok(D("Tributário").abs === 20 && D("Português").abs === 10 && D("Inglês").escolha === "Língua", "S6 pesos novos, escolha mantida");
    ok(rm.cfg.prova === "2030-11-29" && rm.cfg.horas === 10, "S7 o cabeçalho (data e horas) continua o do app");
    ok(rm.cfg.discursiva && rm.cfg.discursiva.pontos === 30 && rm.cfg.discursiva.disciplinas.join() === "Tributário", "S8 a discursiva da resposta entra, com o nome do plano");
    ok((rm.blocos || []).find((b) => b.nome === "Específicos").minimo.valor === 60 && (rm.blocos || []).find((b) => b.nome === "Português"), "S9 blocos e mínimos da resposta");
    ok(m.semPar.join() === "Nova" && !rm.disciplinas.some((d) => d.nome === "Nova") && m.casadas === 5, "S10 disciplina sem par é ignorada e avisada");
    ok(/\+ a :: 5 :: x !d/.test(m.texto) && /\+\+ r1 :: 4/.test(m.texto), "S11 as linhas dos tópicos ficam exatamente como estavam");
    /* resposta parcial e misturada */
    const m2 = api.edMesclarPesos(A, ["@ Tributário :: 20q", "@ Português :: 4"].join("\n"));
    ok(!m2.erro && m2.faltaram.join() === "Administrativo,Inglês,Espanhol" && m2.misto && /Português/.test(m2.semNumero.join()), "S12 o que faltou fica como estava; mistura avisada: " + JSON.stringify(m2.faltaram));
    /* (19.336.0) o que está na mesma linha do peso não sai junto com ele */
    const P = ["# Y | previsto: 2027-03", "@ Português :: 10q | minimo: 5", "+ a :: 3", "@ Auditoria :: 5 :: provavel", "+ b :: 3", "@ Contábil :: 3 :: boato · na agenda", "+ c :: 3"].join("\n");
    const m3 = api.edMesclarPesos(P, ["@ Português :: 12q", "@ Auditoria :: 4", "@ Contábil :: 2 :: confirmada"].join("\n"));
    const r3p = api.lerEdital(m3.texto), D3 = (n) => r3p.disciplinas.find((d) => d.nome === n);
    ok(!m3.erro && D3("Português").abs === 12 && (r3p.blocos || []).some((b) => b.nome === "Português" && b.minimo && b.minimo.valor === 5),
       "S12b colar só os pesos apagou a nota mínima escrita na linha:\n" + m3.texto);
    ok(/^@ Auditoria :: 4 :: provavel$/m.test(m3.texto), "S12c colar só os pesos apagou a confiança do pré-edital:\n" + m3.texto);
    ok(/^@ Contábil :: 2 :: confirmada$/m.test(m3.texto), "S12d a confiança que veio na resposta devia entrar no lugar da velha:\n" + m3.texto);
    const cP = api.epEstado(P);
    cP.ds.find((d) => d.nome === "Auditoria").peso = 2;
    ok(/^@ Auditoria :: 2 :: provavel$/m.test(api.epNovoTexto(P, cP)), "S12e trocar o peso na janela de Pontuação apagou a confiança:\n" + api.epNovoTexto(P, cP));
    /* na janela: conferir e aplicar pelo painel */
    api.$("edColarTexto").value = R1;
    const c = api.edConferirColagem();
    ok(c && c.soPesos && conta(c.novoTxt) === conta(A) && /Só pesos: 5 disciplina/.test(api.$("edColarAviso").textContent), "S13 a conferência compara o plano mesclado e diz 'só pesos'");
    ok(!api.$("btnEdColarAplicar").disabled && api.$("btnEdColarAplicar").textContent === "Conferir os pesos", "S14 o botão de conferir fica livre e diz o que confere");
    const pa = api.edAplicarColagem();
    for (let i = 0; i < 8; i++) { await Promise.resolve(); api.uiModalResponder(true); }
    await pa;
    ok(/@ Tributário :: 20q/.test(api.$("editalTexto").value) && conta(api.$("editalTexto").value) === conta(A), "S15 aplicado: pesos novos e os mesmos tópicos");
    /* resposta COMPLETA com o marcador ligado: decide pelo conteúdo, fluxo normal */
    api.$("editalTexto").value = A;
    api.$("edColarTexto").value = A.replace("@ Tributário :: 5", "@ Tributário :: 4");
    const c2 = api.edConferirColagem();
    ok(c2 && !c2.soPesos, "S16 resposta com tópicos segue o fluxo normal");
    api.$("edColarTexto").value = "";
  }

  /* ---- (19.60.1) N: mudar uma coisa não apaga números que já existem; "(50%)" no nome do bloco é o mínimo ---- */
  {
    const T = ["# N | prova: 2030-11-29 | horas: 10", "& Específicos | minimo: 50%", "@ Tributário :: 5", "+ a :: 5", "@ Administrativo :: 4", "+ b :: 4",
      "& Português | minimo: 50%", "@ Português :: 10q", "+ c :: 5", "@ Lógica :: 5q", "+ d :: 3"].join("\n");
    api.$("editalTexto").value = T;
    api.epAbrir();
    const c = api.epCtxAtual();
    ok(/Português(mínimo 50%)?10 questões/.test(api.$("epVer").textContent) && /Tributáriopeso 5/.test(api.$("epVer").textContent), "N1 edital misturado: quem tem número mostra o número: " + String(api.$("epVer").textContent).slice(0, 200));
    c.ds.find((d) => d.nome === "Tributário").peso = 4;
    ok(api.epGravar() === true && /@ Português :: 10q/.test(api.$("editalTexto").value) && /@ Lógica :: 5q/.test(api.$("editalTexto").value) && /@ Tributário :: 4/.test(api.$("editalTexto").value), "N2 mudar um peso mantém os números das outras: " + api.$("editalTexto").value.split("\n").filter((l) => /^@/.test(l)).join(" | "));
    /* "o edital não dá números" é o pedido explícito de tirar os números */
    const T2 = ["# N2 | prova: 2030-11-29 | horas: 10", "@ A :: 10q", "+ a :: 5", "@ B :: 5q", "+ b :: 3"].join("\n");
    api.$("editalTexto").value = T2;
    api.epAbrir();
    api.epTirarNumeros();
    ok(/voltaram ao peso de 1 a 5/.test(api.$("epMsg").textContent), "N3a e a tela avisa que ainda não gravou");
    ok(api.epGravar() === true && !/q/.test(api.$("editalTexto").value.split("\n").filter((l) => /^@/.test(l)).join("")), "N3 'o edital não dá números' tira os números");
    /* a resposta da IA com "(50%)" no nome do bloco */
    api.$("editalTexto").value = T;
    api.epAbrir();
    api.epLerIA(["Tributário | - | - | 50% | Específicos (50%)", "Administrativo | - | - | 50% | específicos (50%)", "Português | 10 | 20 | 50% | -", "Lógica | 5 | 5 | 40% | -"].join("\n"));
    const c3 = api.epCtxAtual();
    ok(c3.grupos.length === 1 && c3.grupos[0].nome === "Específicos" && c3.grupos[0].min.valor === 50, "N4 '(50%)' sai do nome do bloco e o nome existente é reaproveitado: " + JSON.stringify(c3.grupos));
    ok(/estimadas pelo peso de 1 a 5: Tributário, Administrativo/.test(api.$("epConf").textContent), "N5 o aviso diz quais ficaram sem número: " + api.$("epConf").textContent);
    ok(api.epGravar() === true && /@ Português :: 20p/.test(api.$("editalTexto").value) && /& Específicos \| minimo: 50%/.test(api.$("editalTexto").value), "N6 gravado: os números da IA ficam e o bloco mantém o nome");
    try { api.$("dlgEdPontua").close(); } catch (e) {}
  }

  /* ---- (19.61.0) H: fatia híbrida — numeradas exatas, as outras dividem o que sobra da objetiva ---- */
  {
    const base = ["# H | prova: 2030-11-29 | horas: 10", "# discursiva | pontos: 0 | objetiva: 100",
      "@ Alfa :: 5", "+ a :: 5", "+ b :: 5", "@ Beta :: 5", "+ c :: 5", "+ d :: 5", "@ Port :: 20p", "+ e :: 5", "@ Log :: 20p", "+ f :: 3"];
    const T = base.join("\n").replace("# discursiva | pontos: 0 | objetiva: 100", "# discursiva | pontos: 10 | objetiva: 100 | disciplinas: Alfa");
    const pl = api.montarPlano(api.lerEdital(T), { hoje: "2030-01-01" });
    const h = pl.fatiaHibrida;
    ok(h && h.total === 100 && h.numeradas === 40 && h.resto === 60 && h.estimadas.join() === "Alfa,Beta", "H1 numeradas em pontos + total da objetiva: híbrida: " + JSON.stringify(h));
    ok(h.pts.Alfa === 30 && h.pts.Beta === 30 && h.pts.Port === 20, "H2 o resto (60) dividido pela estimativa (iguais aqui): " + JSON.stringify(h.pts));
    ok(!pl.fatiaExata && pl.fatia.Port < pl.fatia.Alfa, "H3 a fatia mostrada é a dos pontos (com a discursiva): " + JSON.stringify(pl.fatia));
    /* sem o total da objetiva, ou numeradas em questões: não há híbrida (a de sempre) */
    const semTotal = ["# H | prova: 2030-11-29 | horas: 10", "@ Alfa :: 5", "+ a :: 5", "@ Port :: 20p", "+ e :: 5"].join("\n");
    ok(!api.montarPlano(api.lerEdital(semTotal), { hoje: "2030-01-01" }).fatiaHibrida, "H4 sem o total da objetiva, sem híbrida");
    ok(!api.montarPlano(api.lerEdital(T.replace(/20p/g, "20q")), { hoje: "2030-01-01" }).fatiaHibrida, "H5 numeradas em questões (total em pontos): sem híbrida");
    ok(!api.montarPlano(api.lerEdital(T.replace("@ Alfa :: 5", "@ Alfa :: 30p").replace("@ Beta :: 5", "@ Beta :: 30p")), { hoje: "2030-01-01" }).fatiaHibrida, "H6 todas numeradas: exata, sem híbrida");
    /* na janela: "≈" só nas estimadas; o cadastrado explica */
    api.$("editalTexto").value = T;
    api.epAbrir();
    const at = api.$("epVer").textContent;
    ok(/Port20 pontos\d+%/.test(at) && /Log20 pontos\d+%/.test(at) && /Alfa(também cai na discursiva)?peso 5≈\d+%/.test(at) && /Betapeso 5≈\d+%/.test(at) && /≈ estimado/.test(api.$("epPe").textContent), "H7 na tela, '≈' só nas estimadas, e o rodapé explica: " + at);
    const r2 = api.lerEdital(T);
    const cx = api.edConferenciaEdital(r2, pl, "h1");
    ok(cx && /divide os 60 que sobram da objetiva \(100\)/.test(cx.textContent), "H8 a conferência explica a divisão");
    try { api.$("dlgEdPontua").close(); } catch (e) {}
  }

  /* ---- (19.62.0) F: o que mudou em relação ao gravado, com o sinal certo ---- */
  {
    const T = ["# F | prova: 2030-11-29 | horas: 10", "& Específicos | minimo: 50%", "@ Alfa :: 5", "+ a :: 5", "@ Beta :: 4", "+ b :: 4",
      "& Port | minimo: 50%", "@ Port :: 3", "+ c :: 3"].join("\n");
    api.$("editalTexto").value = T;
    api.epAbrir();
    const c = api.epCtxAtual(), sinais = () => api.epMudancas(c).map((m) => m.tipo + ":" + m.sinal).join();
    ok(sinais() === "", "F1 sem mexer, nada mudou");
    c.ds.find((d) => d.nome === "Port").min = { tipo: "pct", valor: 60 };
    ok(sinais() === "min:muda" && /Port .*50% → 60%/.test(api.epMudancas(c)[0].txt), "F2 mínimo mudado, com o antes: " + JSON.stringify(api.epMudancas(c)));
    c.discursiva = "sim"; c.disc.pontos = 20; c.disc.objetiva = 80; c.disc.disciplinas = ["Alfa"];
    ok(sinais() === "disc:novo,min:muda", "F3 discursiva cadastrada: novo: " + sinais());
    c.ds.forEach((d) => { if (d.grupo === "Específicos") d.grupo = ""; });
    c.grupos = c.grupos.filter((g) => g.nome !== "Específicos");
    ok(sinais() === "disc:novo,bloco:sai,min:muda", "F4 bloco desfeito: UMA mudança, não uma por disciplina: " + sinais());
    api.epIr("conf");
    ok(/ep-mud-sai/.test((api.$("epMuds").children || []).map((x) => x.className).join(" ")) && /3 mudanças/.test(api.$("epSub").textContent), "F4b a conferência pinta o que sai e conta igual: " + api.$("epSub").textContent);
    ok(api.epGravar() === true, "F5 grava");
    api.epAbrir();
    ok(!api.epMudancas(api.epCtxAtual()).length, "F6 depois de gravar, neutro");
    /* quem tinha mínimo próprio e entra num bloco: só o bloco muda; quem sai e ganha um só dela: as duas coisas aparecem */
    api.$("editalTexto").value = T;
    api.epAbrir();
    const c6 = api.epCtxAtual(), pt = c6.ds.find((d) => d.nome === "Port");
    pt.grupo = "Específicos"; pt.min = null;
    ok(api.epMudancas(c6).map((m) => m.tipo).join() === "bloco", "F6b entrar no bloco é uma mudança só: " + JSON.stringify(api.epMudancas(c6)));
    pt.grupo = ""; pt.min = { tipo: "pct", valor: 50 };
    const al = c6.ds.find((d) => d.nome === "Alfa");
    al.grupo = ""; al.min = { tipo: "pct", valor: 30 };
    ok(api.epMudancas(c6).map((m) => m.tipo + ":" + m.sinal).join() === "bloco:muda,min:novo", "F6c sair do bloco com mínimo próprio mostra os dois: " + JSON.stringify(api.epMudancas(c6)));
    /* renomear o bloco é uma mudança dele, e as disciplinas continuam "iguais" */
    api.$("editalTexto").value = T;
    api.epAbrir();
    const c4 = api.epCtxAtual();
    api.epAbrirCampo("g:Específicos");
    api.$("epGrupoNome_0").value = "Conhecimentos Específicos"; api.$("epGrupoNome_0").onchange();
    const m4 = api.epMudancas(c4);
    ok(m4.length === 1 && /passa a se chamar Conhecimentos Específicos/.test(m4[0].txt) && api.epIguais(c4) === 3, "F7 renomear bloco: uma mudança: " + JSON.stringify(m4));
    try { api.$("dlgEdPontua").close(); } catch (e) {}
  }

  /* ---- (19.63.0) L: a leitura diz o que fez, linha por linha ---- */
  {
    const T = ["# L | prova: 2030-11-29 | horas: 10", "@ Alfa :: 5", "+ a :: 5", "@ Beta :: 4", "+ b :: 4", "@ Gama :: 3", "+ c :: 3"].join("\n");
    api.$("editalTexto").value = T;
    api.epAbrir();
    const r = api.epLerIA(["Disciplina | questões | pontos | mínimo | grupo", "Alfa | 10 | 20 | 50% | -", "Beta | dez | - | metade | -",
      "Inventada | 5 | - | - | -", "texto solto sem barras", "Alfa | 12 | - | - | -", "Discursiva | 40 | - | 50% | 25-30 | - | Alfa; Zeta"].join("\n"));
    const tipos = r.linhas.map((x) => x.n + ":" + x.tipo).join(" ");
    ok(tipos === "1:info 2:ok 3:aviso 4:erro 5:aviso 6:aviso 7:aviso", "L2 cada linha com o seu estado: " + tipos);
    const msg = (n) => (r.linhas.find((x) => x.n === n) || {}).msg || "";
    ok(/10 questões e 20 pontos \(uso os pontos/.test(msg(2)) && /“dez” na coluna questões não é um número/.test(msg(3)) && /Mínimo “metade” não foi entendido/.test(msg(3)), "L3 o que foi lido e o que está errado, em palavras: " + msg(2) + " / " + msg(3));
    ok(/“Inventada” não é uma disciplina do seu edital/.test(msg(4)) && /não tem as partes separadas/.test(msg(5)) && /apareceu de novo/.test(msg(6)), "L4 disciplina desconhecida, linha sem '|' e repetida");
    ok(/Falta: quanto vale a objetiva/.test(msg(7)) && /não achei no edital: Zeta/.test(msg(7)), "L5 discursiva incompleta diz o que falta: " + msg(7));
    ok(/Sem linha na resposta \(ficam como estão\): Gama/.test(r.avisos.join(" ")), "L6 disciplina sem linha é avisada");
    const av = String(api.$("epAvisos").textContent);
    ok(/linha 3/i.test(av) && /linha 4/i.test(av) && !/linha 2/i.test(av), "L7 a conferência lista só as linhas com problema: " + av.slice(0, 200));
    ok(r.mudados === api.epMudancas(api.epCtxAtual()).length && r.mudados >= 1, "L8 o número de mudanças da leitura é o da tela (" + r.mudados + ")");
    api.epIr("colar");
    const r0 = api.epLerIA("nada aqui\noutra linha");
    ok(r0.lidas === 0 && api.epCtxAtual().tela === "colar" && !api.$("epIaConf").hidden && /Não consegui ler nenhuma linha/.test(api.$("epIaConf").textContent) && /5 partes separadas por/.test(api.$("epIaConf").textContent), "L9 sem nada legível: diz e mostra o formato");
    try { api.$("dlgEdPontua").close(); } catch (e) {}
  }

  /* ---- (19.64.0) I: incluir disciplina pela janela ---- */
  {
    const T = ["# I | prova: 2030-11-29 | horas: 10", "& Específicos | minimo: 50%", "@ Alfa :: 5", "+ a :: 5", "++ r :: 3", "@ Beta :: 4", "+ b :: 4"].join("\n");
    api.$("editalTexto").value = T;
    api.epAbrir();
    ok(typeof api.$("btnEpIncluirDisc").onclick === "function" && typeof api.$("btnEpBlocoCriar").onclick === "function" && typeof api.$("btnEpTirarNumeros").onclick === "function", "I1 incluir disciplina, criar bloco e tirar números têm botão ligado");
    const pRep = api.epIncluirDisciplina("Alfa", "");
    for (let i = 0; i < 3; i++) { await Promise.resolve(); api.uiModalResponder(true); }
    ok((await pRep) === false && /já está no edital/.test(api.$("epMsg").textContent), "I2 nome repetido é recusado");
    ok((await api.epIncluirDisciplina("  Gama | @ ", "")) === true, "I3 inclui (limpa sinais do nome)");
    const c = api.epCtxAtual();
    const g = c.ds.find((d) => d.nome === "Gama");
    ok(g && g.novo && g.topico === "Conteúdo geral de Gama" && /Gamanova/.test(api.$("epVer").textContent) && c.aberto === "d:Gama", "I4 entra marcada, com o tópico padrão e o campo aberto");
    const mud = api.epMudancas(c);
    ok(mud.some((m) => /disciplina nova: Gama/.test(m.txt)), "I5 a confirmação lista a disciplina nova: " + JSON.stringify(mud));
    ok(mud.length === 1 && mud[0].sinal === "novo", "I6 e ela é uma mudança só, do tipo novo");
    g.peso = 2; g.grupo = "Específicos";
    ok(api.epGravar() === true, "I7 grava com a trava aceitando exatamente a disciplina nova: " + api.$("epMsg").textContent);
    const r = api.lerEdital(api.$("editalTexto").value);
    const dg = r.disciplinas.find((d) => d.nome === "Gama");
    ok(dg && dg.peso === 2 && dg.topicos.length === 1 && dg.topicos[0].nome === "Conteúdo geral de Gama" && dg.bloco === "Específicos", "I8 no edital: peso, 1 tópico e o bloco: " + api.$("editalTexto").value);
    ok(r.disciplinas.find((d) => d.nome === "Alfa").topicos[0].ramos.length === 1, "I9 o resto do edital fica igual");
    /* tirar antes de gravar */
    api.epAbrir();
    await api.epIncluirDisciplina("Delta", "Primeiro assunto");
    const c2 = api.epCtxAtual();
    ok(c2.ds.some((d) => d.nome === "Delta") && api.$("btnEpTirarNova_3"), "I10 a nova tem o botão de tirar");
    api.$("btnEpTirarNova_3").onclick();
    ok(!api.epCtxAtual().ds.some((d) => d.nome === "Delta") && !api.epMudancas(api.epCtxAtual()).length, "I11 tirar desfaz a inclusão");
    try { api.$("dlgEdPontua").close(); } catch (e) {}
  }

  /* ---- textos ---- */
  ["ep_tit_ver", "ep_tit_colar", "ep_tit_conf", "ep_sub_ver", "ep_btn", "ep_d_nada", "ep_falta_tit", "ep_soma_difere", "ep_conta_total", "ep_regra_corr", "ep_zerar_sim", "ep_zerar_nao", "ep_zerar_perg", "ep_zerar_naodiz", "gc_f_zerar", "gc_zerar_nada", "ec_zerar_ruim", "ep_trazida", "ep_levada", "ep_desfazer_nao", "ep_n_mud_1", "ep_n_mud_n", "ep_n_iguais_1", "ep_n_lidas_n", "ep_sinal_novo", "ep_sinal_muda", "ep_sinal_sai", "ep_ia_pedido", "ep_gravado", "ed_conf_resolver", "ed_banc_texto", "ed_prompt_disc", "ed_prompt_rev_disc", "ed_conf_discursiva_tit", "ed_conf_discursiva_curto", "ed_conserto_feito", "ed_conserto_min", "ed_conf_pesos_faltam", "ep_mais", "ep_regra_7", "ep_sair_conf", "ed_colar_so_pesos", "ed_colar_so_pesos_exp", "ed_pp_cab", "ed_pp_r2", "ed_colar_pesos_misto", "ed_colar_sem_pesos", "ep_regra_8", "ed_conf_pesos_hibrida", "ep_fatia_hibrida", "ep_nova_btn", "ep_nova_pergunta", "ep_mud_nova", "ep_nova_ok"].forEach((k) => {
    ["pt", "en"].forEach((lg) => { api.setLanguage(lg); ok(api.t(k) && api.t(k) !== k, "I1 falta " + k + " em " + lg); });
  });
  /* ---- (19.80.0) TJ PB: a discursiva sem disciplinas no edital, "30 linhas" e o mínimo do total da objetiva ---- */
  {
    const TJ = ["# TJ PB | prova: 2027-01-24 | horas: 20", "@ Lingua Portuguesa :: 3", "+ a :: 3", "@ Etica e Gestao no Servico Publico :: 3", "+ b :: 3",
      "@ Nocoes de Informatica e Protecao de Dados :: 3", "+ c :: 3", "@ Direito Constitucional :: 4", "+ d :: 4", "@ Direito Administrativo :: 5", "+ e :: 5",
      "@ Direito Penal :: 4", "+ f :: 4"].join("\n");
    const et = api.edCriar("TJ PB teste", TJ);
    api.hubAbrirEdital(et.id || et);
    api.$("editalTexto").value = TJ;
    api.epAbrir();
    const cj = api.epCtxAtual();
    const resp = ["Lingua Portuguesa | 10 | 10 | - | -", "Etica e Gestao no Servico Publico | 5 | 5 | - | -", "Nocoes de Informatica e Protecao de Dados | 5 | 5 | - | -",
      "Direito Constitucional | - | - | - | Conhecimentos Específicos: -", "Direito Administrativo | - | - | - | Conhecimentos Específicos: -", "Direito Penal | - | - | - | Conhecimentos Específicos: -",
      "Discursiva | 40 | 60 | - | 30 | 300 | -", "", "O trecho não estabelece nota mínima por disciplina nem por módulo/grupo (apenas exige o mínimo global de 60% no total da Prova Objetiva para aprovação)."].join("\n");
    const lj = api.epLerIA(resp);
    ok(cj.discursiva === "sim" && cj.disc.pontos === 40 && cj.disc.objetiva === 60 && cj.disc.corrigida === 300 && cj.disc.linhas && cj.disc.linhas.max === 30 && cj.disc.linhas.min === 0, "TJ1 '30' nas linhas vira 'até 30 linhas': " + JSON.stringify(cj.disc.linhas));
    ok(cj.ds.filter((d) => d.grupo === "Conhecimentos Específicos").length === 3, "TJ2 'Conhecimentos Específicos: -' é o grupo (o ': -' não entra no nome): " + cj.ds.map((d) => d.grupo).join("|"));
    const lnD = lj.linhas.find((x) => /^Discursiva/.test(x.txt));
    ok(cj.disc.disciplinas.length === 0 && /não diz em quais disciplinas|doesn't say which subjects/.test(lnD.msg), "TJ3 sem disciplinas no edital, a leitura diz que o edital não diz e aponta os atalhos: " + lnD.msg);
    ok(/falta marcar as disciplinas|subjects not marked yet/.test(api.$("epConf").textContent) && api.$("btnEpGravar").disabled, "TJ3b a conferência mostra o que falta e trava o gravar: " + api.$("btnEpGravar").disabled + api.$("epConf").textContent.slice(0, 500));
    api.$("btnEpConfDisc").onclick();
    ok(!!api.$("btnEpDiscTodas") && !!api.$("btnEpDiscGrupo_0") && /Conhecimentos Específicos \(3\)/.test(api.$("btnEpDiscGrupo_0").textContent), "TJ4 atalhos: todas e as do grupo Conhecimentos Específicos");
    api.$("btnEpDiscGrupo_0").onclick();
    ok(cj.disc.disciplinas.join() === "Direito Constitucional,Direito Administrativo,Direito Penal" && !api.epFaltas(cj).length, "TJ5 um toque marca as específicas e a gravação deixa de ser recusada");
    ok(api.epNovoTexto(TJ, cj).indexOf("# discursiva | pontos: 40 | objetiva: 60 | linhas: 30 | corrigida: 300 | disciplinas: Direito Constitucional; Direito Administrativo; Direito Penal") >= 0, "TJ6 a linha gravada: 'linhas: 30'");
    const dl = api.lerEdital("# X\n# discursiva | pontos: 40 | linhas: 30 | disciplinas: A\n@ A :: 3\n+ a :: 3").cfg.discursiva;
    ok(dl.linhas.min === 0 && dl.linhas.max === 30 && /^(até 30 linhas|up to 30 lines)$/.test(api.edLinhasTxt(dl.linhas)) && /^25 (a|to) 30/.test(api.edLinhasTxt({ min: 25, max: 30 })), "TJ7 'linhas: 30' lido de volta e mostrado como 'até 30 linhas'");
    /* o módulo escrito pela IA vira as disciplinas dele; sem grupo, "específicos" = as sem número próprio */
    cj.disc.disciplinas = [];
    api.epLerIA("Discursiva | 40 | 60 | - | 30 | 300 | Conhecimentos Específicos");
    ok(cj.disc.disciplinas.length === 3, "TJ8 'disciplinas: Conhecimentos Específicos' marca as do módulo");
    /* o mínimo do total da objetiva, como um grupo em todas */
    const resp2 = resp.split("\n").slice(0, 6).map((l) => l.replace(/\| - \| -$/, "| - | Prova Objetiva: 60%").replace(/Conhecimentos Específicos: -$/, "Prova Objetiva: 60%")).join("\n");
    api.epLerIA(resp2);
    ok(cj.grupos.length === 1 && cj.grupos[0].nome === "Prova Objetiva" && cj.grupos[0].min.valor === 60 && cj.ds.every((d) => d.grupo === "Prova Objetiva"), "TJ9 o mínimo do total da objetiva vira um bloco com todas: " + JSON.stringify(cj.grupos));
    ok(/Prova Objetiva/.test(api.epPromptIA ? api.epPromptIA() : "Prova Objetiva") && /NAO DIZ/.test(api.t("ep_ia_pedido")) && /Prova Objetiva/.test(api.t("ep_ia_pedido")), "TJ10 o pedido à IA explica o mínimo do total e o 'NAO DIZ'");
    /* (19.82.0) a resposta real do TJ PB: todas no grupo "Prova Objetiva" (60% do total) e a discursiva "NAO DIZ" */
    cj.disc.disciplinas = [];
    const resp3 = ["Lingua Portuguesa | 10 | 10 | - | Prova Objetiva: 60%", "Etica e Gestao no Servico Publico | 5 | 5 | - | Prova Objetiva: 60%",
      "Nocoes de Informatica e Protecao de Dados | 5 | 5 | - | Prova Objetiva: 60%", "Direito Constitucional | - | - | - | Prova Objetiva: 60%",
      "Direito Administrativo | - | - | - | Prova Objetiva: 60%", "Direito Penal | - | - | - | Prova Objetiva: 60%",
      "Discursiva | 40 | 60 | - | 30 | 300 | NAO DIZ"].join("\n");
    api.epLerIA(resp3);
    ok(cj.grupos.length === 1 && cj.grupos[0].nome === "Prova Objetiva" && cj.disc.disciplinas.length === 0, "TJ11 a resposta real é lida: um grupo 'Prova Objetiva' e a discursiva sem disciplinas");
    api.$("btnEpConfDisc").onclick();
    ok(!!api.$("btnEpDiscSemN") && /específicas \(3\)|specific ones \(3\)/.test(api.$("btnEpDiscSemN").textContent) && /btn-min-ok/.test(api.$("btnEpDiscSemN").className), "TJ12 com o grupo de todas, o atalho das específicas continua e vem em destaque: " + (api.$("btnEpDiscSemN") && api.$("btnEpDiscSemN").textContent));
    const atalhos = (() => { const r = []; const achar = (n) => { if (!n) return; if (/^btnEpDisc/.test(n.id || "") && n.parentNode && /ep-disc-atalhos/.test(n.parentNode.className || "")) r.push(n.id); Array.from(n.children || []).forEach(achar); }; achar(api.$("epDiscCx")); return r; })();
    ok(atalhos[0] === "btnEpDiscSemN" && atalhos.indexOf("btnEpDiscGrupo_0") < 0, "TJ13 o grupo com todas as disciplinas não vira atalho repetido; as específicas vêm primeiro: " + atalhos.join());
    api.$("btnEpDiscSemN").onclick();
    ok(cj.disc.disciplinas.join() === "Direito Constitucional,Direito Administrativo,Direito Penal" && !api.epFaltas(cj).length, "TJ14 um toque e a gravação passa");
    /* a conferência: o corte igual para todas é uma linha; a discursiva campo a campo; o efeito com antes e depois */
    api.setLanguage("pt");
    api.epIr("conf");
    const msgC = String(api.$("epConf").textContent || "");
    ok(/Bloco Prova Objetiva, mínimo 60%: todas as 6 disciplinas/.test(msgC) && (msgC.match(/Prova Objetiva/g) || []).length === 1, "TJ16 os 6 mínimos iguais viram uma linha: " + msgC.slice(0, 400));
    ok(/até 30 linhas/.test(msgC) && /Só os 300 melhores da objetiva/.test(msgC) && /Direito Penal/.test(msgC), "TJ17 a discursiva campo a campo, com linhas e 'corrigida'");
    ok(/\d+% → \d+%/.test(msgC) && /[+-]\d/.test(msgC), "TJ18 o efeito no tempo de estudo com antes, depois e a diferença: " + msgC.slice(-400));
    api.$("dlgEdPontua").close();
    api.edApagar(et.id || et);
  }
  api.setLanguage("pt");
  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };
