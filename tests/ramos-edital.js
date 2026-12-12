/* =====================================================================
 * RAMOS FIÉIS AO EDITAL (19.264.0) — o caso real de 12/12
 *
 * Ramos criados pela IA fugiam do edital, e alguns eram OUTROS tópicos do próprio edital (o assunto estudado e contado
 * duas vezes). O QUE PRECISA SER VERDADE:
 *  1. o texto do tópico vira a lista: as partes que ele enumera (vírgula, ";", " e " entre dois assuntos), com as palavras
 *     do edital; sem dividir o que não se divide ("Direitos e garantias", "Lei nº 8.112, de 11 de dezembro de 1990");
 *  2. "é outro tópico" acusa as repetições de verdade e NÃO acusa à toa (os falsos alarmes achados no backup real);
 *  3. a conferência da lista da IA (e a proposta da lei) barra o ramo que é outro tópico, e diz qual e por quê;
 *  4. a revisão do plano aponta os ramos repetidos e o conserto tira só os SEM estudo marcado;
 *  5. o editor: o botão "Tirar do texto do edital", a etiqueta do ramo fora do texto, a nota de origem;
 *  6. os pedidos à IA ensinam: as palavras do edital, e nunca um ramo que já é tópico.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const NL = String.fromCharCode(10);
  const J = (x) => JSON.stringify(x);

  /* ---- 1: as partes do texto do tópico ---- */
  {
    const { api: a } = rodar();
    const p = a.ramPartesDoTopico("Modelo Relacional e Álgebra Relacional, Linguagem SQL - DDL e DML, Modelagem Entidade-Relacionamento (DER/MER)");
    ok(J(p) === J(["Modelo Relacional", "Álgebra Relacional", "Linguagem SQL - DDL e DML", "Modelagem Entidade-Relacionamento (DER/MER)"]),
      "E1 o tópico do print vira 4 partes, com as palavras do edital (o 'e' entre siglas não corta): " + J(p));
    ok(a.ramPartesDoTopico("Direitos e garantias fundamentais").length === 0, "E1a 'Direitos e garantias' não se divide (um lado só tem 1 assunto)");
    ok(a.ramPartesDoTopico("Lei nº 8.112, de 11 de dezembro de 1990").length === 0, "E1b a data da lei não vira parte");
    ok(a.ramPartesDoTopico("Arts. 5º, 6º e 7º da Constituição").length === 0, "E1c os artigos enumerados não viram partes");
    ok(a.ramPartesDoTopico("Noções de informática").length === 0 && a.ramPartesDoTopico("").length === 0, "E1d tópico de um assunto só (ou vazio): nada");
    ok(J(a.ramPartesDoTopico("Licitações: modalidades, fases e tipos")) === J(["Licitações: modalidades", "Licitações: fases e tipos"]),
      "E1e com dois-pontos, cada parte leva o começo: " + J(a.ramPartesDoTopico("Licitações: modalidades, fases e tipos")));
    ok(J(a.ramPartesDoTopico("Sistemas operacionais Windows e Linux, redes de computadores e segurança da informação"))
      === J(["Sistemas operacionais Windows e Linux", "Redes de computadores", "Segurança da informação"]), "E1f vírgula e 'e' entre dois assuntos");
    ok(J(a.ramPartesDoTopico("Fato gerador, sujeito ativo e sujeito passivo")) === J(["Fato gerador", "Sujeito ativo", "Sujeito passivo"]), "E1g o tópico real de Tributário");
    const muitas = a.ramPartesDoTopico(Array.from({ length: 20 }, (_, k) => "Assunto numero" + k + " grande").join(", "));
    ok(muitas.length === 12, "E1h no máximo 12 partes: " + muitas.length);
    ok(J(a.ramPartesDoTopico("Contratos; contratos; convênios administrativos")) === J(["Contratos", "Convênios administrativos"]), "E1i parte repetida entra uma vez");
  }

  /* ---- 2: é outro tópico? (as repetições reais do backup de 11/12 e os falsos alarmes) ---- */
  {
    const { api: a } = rodar();
    const ED = ["# X | prova: 2027-06-01 | horas: 20",
      "@ Direito Tributário :: 5",
      "+ Crédito tributário :: 5", "++ Constituição do crédito tributário :: 5", "++ Extinção do crédito tributário :: 4", "++ Garantias e privilégios do crédito tributário :: 3",
      "+ Suspensão, extinção e exclusão do crédito tributário :: 5",
      "+ Garantias e privilégios :: 3",
      "+ Emenda Constitucional nº 132/2023 :: 4", "++ Imposto Seletivo (IS) :: 4", "++ Transição federativa :: 3",
      "+ Lei Complementar nº 214/2025 :: 4", "++ Incidência e Fato Gerador do IBS e da CBS :: 4", "++ Base de Cálculo e Alíquotas do IBS e da CBS :: 4",
      "+ Imposto Seletivo :: 3", "+ Fato gerador do IBS e da CBS :: 3", "+ Base de cálculo e alíquotas :: 3",
      "@ Direito Civil :: 3", "+ Direitos reais :: 3", "++ Bem de família :: 2", "+ Direito de família :: 3",
      "@ Direito Administrativo :: 4", "+ Licitações e contratos :: 4", "++ Contratos administrativos :: 4",
      "+ Improbidade Administrativa :: 4", "++ Atos de improbidade administrativa :: 4",
      "@ Ética e Gestão :: 2", "+ Responsabilização de pessoas jurídicas por atos contra a administração pública :: 2", "+ Improbidade Administrativa :: 2",
      "@ Proteção de Dados :: 2", "+ LGPD :: 2", "++ Conceitos fundamentais e princípios :: 2",
      "@ Direito Constitucional :: 4", "+ Princípios fundamentais :: 4"].join(NL);
    const rep = a.ramRamosQueSaoTopicos(a.lerEdital(ED), {});
    const nomes = rep.map((x) => x.ramo).sort();
    ok(J(nomes) === J(["Extinção do crédito tributário", "Garantias e privilégios do crédito tributário", "Imposto Seletivo (IS)", "Incidência e Fato Gerador do IBS e da CBS"].sort()),
      "E2 acusa as 4 repetições reais e nada mais: " + J(rep.map((x) => x.ramo + " = " + x.topico)));
    ok(!nomes.includes("Contratos administrativos"), "E2a 'Contratos administrativos' não é '…atos CONTRA a ADMINIStração…' (outra disciplina)");
    ok(!nomes.includes("Bem de família"), "E2b 'Bem de família' não é 'Direito de família' (um radical só)");
    ok(!nomes.includes("Base de Cálculo e Alíquotas do IBS e da CBS"), "E2c a sigla distingue: 'Base de cálculo do IBS' não é 'Base de cálculo e alíquotas'");
    ok(!nomes.includes("Conceitos fundamentais e princípios"), "E2d 'Conceitos fundamentais e princípios' não é 'Princípios fundamentais' (outra disciplina, palavras genéricas)");
    ok(!nomes.includes("Atos de improbidade administrativa"), "E2e o tópico que existe em duas disciplinas: o ramo dele é parte dele, não cópia");
    const ext = rep.find((x) => x.ramo === "Extinção do crédito tributário");
    ok(ext && ext.topicoDoRamo === "Crédito tributário" && ext.topico === "Suspensão, extinção e exclusão do crédito tributário" && ext.linha === 5 && ext.estudado === false,
      "E2f cada achado diz onde está o ramo, que tópico ele repete e a linha: " + J(ext));
    const comEstudo = a.ramRamosQueSaoTopicos(a.lerEdital(ED), { "direito tributário›crédito tributário›#extincao_do_credito_tributario": { feito: "2026-12-01" } });
    ok(comEstudo.find((x) => x.ramo === "Extinção do crédito tributário").estudado === true, "E2g o ramo com marca própria no progresso é 'estudado'");
    ok(a.ramEhTopico("Direitos Sociais", "Direitos sociais", true, null) && !a.ramEhTopico("Conceitos", "Conceitos", false, null),
      "E2h mesmo nome: na mesma disciplina sempre; em outra só com 2+ radicais");
  }

  /* ---- 3 e 5: o editor ---- */
  const ED5 = ["# ISS | prova: 2027-06-01 | horas: 20", "@ Tecnologia :: 5",
    "+ Modelo Relacional e Álgebra Relacional, Linguagem SQL - DDL e DML, Modelagem Entidade-Relacionamento (DER/MER) :: 5",
    "+ Normalização de dados :: 4", "+ Noções de banco de dados :: 3", "++ Índices :: 3",
    "@ Direito :: 3", "+ Processo administrativo federal :: 3"].join(NL);
  const TOP = "Modelo Relacional e Álgebra Relacional, Linguagem SQL - DDL e DML, Modelagem Entidade-Relacionamento (DER/MER)";
  {
    const { api: a } = rodar();
    a.matIniciar(); a.edIniciar();
    const ed = a.edCriar("ISS", ED5);
    a.ramAbrirEditor({ editalId: ed.id, disciplina: "Tecnologia", topico: TOP, chave: a.matChave("Tecnologia", TOP) });
    ok(a.$("btnRamEdital").disabled === false && a.$("btnRamEdital").textContent === a.t("ram_edital", { n: 4 }), "E5 o botão diz quantas partes o texto tem: " + a.$("btnRamEdital").textContent);
    ok(a.$("ramOrigem").hidden === true, "E5a sem ramos, sem nota de origem");
    const r = a.ramProporDoEdital();
    ok(r.novos === 4 && a.ramLinhasAtual().length === 4 && a.ramLinhasAtual()[0].nome === "Modelo Relacional", "E5b as 4 partes entram na lista: " + J(a.ramLinhasAtual().map((l) => l.nome)));
    ok(a.$("ramMsg").textContent === a.t("ram_edital_ok", { n: 4, d: 4 }), "E5c a mensagem diz quantas entraram");
    ok(a.$("ramOrigem").hidden === false && a.$("ramOrigem").textContent === a.t("ram_origem_dentro", { n: 4 }) && /dentro/.test(a.$("ramOrigem").className), "E5d a nota diz que todas estão no texto do edital");
    ok(a.ramProporDoEdital().novos === 0 && a.ramLinhasAtual().length === 4, "E5e de novo: nada se repete");
    /* a lista da IA: um ramo que é outro tópico é barrado; um fora do texto entra com a etiqueta */
    a.$("ramColar").value = ["++ Normalização de dados :: 4", "++ Transações e controle de concorrência :: 3", "++ Álgebra relacional :: 4"].join(NL);
    const est = a.ramIaEstado(a.$("ramColar").value, a.ramLinhasAtual());
    ok(est.est === "atencao" && est.novos === 1 && est.msg.indexOf(a.t("ram_ia_sem_barrados", { b: 1 })) >= 0, "E3 o semáforo já avisa que 1 não vai entrar: " + J(est));
    const cf = a.ramConferirIA("acrescentar");
    ok(cf.barrados.length === 1 && cf.barrados[0].nome === "Normalização de dados" && cf.barrados[0].topico === "Normalização de dados", "E3a 'Normalização de dados' é tópico do edital: barrado");
    ok(!a.ramLinhasAtual().some((l) => l.nome === "Normalização de dados") && a.ramLinhasAtual().some((l) => l.nome === "Transações e controle de concorrência"), "E3b o barrado fica fora; o resto entra");
    ok(a.$("ramMsg").textContent.indexOf(a.t("ram_barrado_um", { r: "Normalização de dados", t: "Normalização de dados" })) >= 0, "E3c a mensagem diz qual e por quê: " + a.$("ramMsg").textContent);
    ok(a.$("ramOrigem").textContent === a.t("ram_origem_fora", { n: 5, f: 1 }) && /fora/.test(a.$("ramOrigem").className), "E5f a nota conta o ramo fora do texto: " + a.$("ramOrigem").textContent);
    const linhas = a.$("ramLista").children;
    const tagDe = (nome) => { const lin = linhas.find((l) => l.children[0].value === nome); return lin && lin.children.find((c) => c.className === "ram-fora-tag"); };
    ok(tagDe("Transações e controle de concorrência") && tagDe("Transações e controle de concorrência").hidden === false && tagDe("Modelo Relacional").hidden === true,
      "E5g a etiqueta só no ramo que não cita nada do texto do tópico");
    /* substituir também barra */
    a.$("ramColar").value = ["++ Processo administrativo federal :: 3", "++ Chaves primárias :: 3"].join(NL);
    const sb = a.ramConferirIA("substituir");
    ok(sb.barrados.length === 1 && sb.barrados[0].disciplina === "Direito" && a.ramLinhasAtual().length === 1 && a.ramLinhasAtual()[0].nome === "Chaves primárias",
      "E3d substituir também barra (tópico de OUTRA disciplina, com 2+ radicais): " + J(a.ramLinhasAtual().map((l) => l.nome)));
    ok(a.$("ramMsg").textContent.indexOf(a.t("ram_barrado_um_outra", { r: "Processo administrativo federal", t: "Processo administrativo federal", d: "Direito" })) >= 0, "E3e a mensagem diz a disciplina");
    a.$("ramColar").value = "++ Normalização de dados :: 4";
    const so = a.ramConferirIA("acrescentar");
    ok(so.ramos.length === 0 && a.$("ramMsg").textContent === a.ramBarradosTexto(so.barrados), "E3f tudo barrado: a lista não muda e a mensagem explica");
  }
  {
    const { api: a } = rodar();
    a.matIniciar(); a.edIniciar();
    const ed = a.edCriar("ISS", ED5);
    a.ramAbrirEditor({ editalId: ed.id, disciplina: "Tecnologia", topico: "Noções de banco de dados", chave: a.matChave("Tecnologia", "Noções de banco de dados") });
    ok(a.$("btnRamEdital").disabled === true && a.$("btnRamEdital").textContent === a.t("ram_edital_sem"), "E5h tópico que não enumera: botão desligado");
    ok(a.$("ramOrigem").hidden === false && a.$("ramOrigem").textContent === a.t("ram_origem_detalhe"), "E5i a nota diz que os ramos são detalhamento (sem etiquetar cada um)");
    const tag = a.$("ramLista").children[0].children.find((c) => c.className === "ram-fora-tag");
    ok(tag && tag.hidden === true, "E5j sem enumeração, nenhuma etiqueta");
    ok(a.ramProporDoEdital().novos === 0 && a.$("ramMsg").textContent === a.t("ram_edital_nada"), "E5k o botão (chamado mesmo assim) explica que não há o que tirar");
    const html = require("fs").readFileSync(require("path").join(__dirname, "..", "docs", "index.html"), "utf8");
    ok(["ram-origem", "ram-fora-tag"].every((c) => html.indexOf("." + c + "{") >= 0) && /id="btnRamEdital"/.test(html) && /id="ramOrigem"/.test(html), "E5l o botão, a nota e as classes novas têm markup e CSS");
  }
  /* a pergunta "acrescentar ou substituir" não conta o barrado como novo (visto no navegador: "2 novos" com 1 barrado) */
  {
    const { api: a } = rodar();
    a.matIniciar(); a.edIniciar();
    const ed = a.edCriar("ISS", ED5);
    a.ramAbrirEditor({ editalId: ed.id, disciplina: "Tecnologia", topico: TOP, chave: a.matChave("Tecnologia", TOP) });
    a.ramProporDoEdital();
    const c = a.ramCompararLista(["++ Normalização de dados :: 4", "++ Transações e controle de concorrência :: 3"].join(NL));
    ok(c.novos === 1 && c.r.ramos.length === 1, "E3g a pergunta conta só o que vai entrar: " + J({ novos: c.novos, lista: c.r.ramos.length }));
  }

  /* ---- 4: a revisão do plano ---- */
  {
    const { api: a } = rodar();
    const ED = ["# X | prova: 2027-06-01 | horas: 20", "@ Direito Tributário :: 5",
      "+ Crédito tributário :: 5", "++ Constituição do crédito tributário :: 5", "++ Extinção do crédito tributário :: 4", "++ Garantias e privilégios do crédito tributário :: 3",
      "+ Suspensão, extinção e exclusão do crédito tributário :: 5", "+ Garantias e privilégios :: 3"].join(NL);
    const r = a.lerEdital(ED);
    const lista = a.edAchadosDeRevisao(ED, r, a.montarPlano(r, { horas: 20, prova: "2027-06-01", feitos: {} }));
    const ach = lista.find((x) => x.id === "ramo_e_topico");
    ok(ach && ach.quem === "app" && ach.fix === "tirar_ramo_topico" && ach.params.n === 2 && ach.linha === 5, "E4 a revisão aponta os 2 ramos repetidos, com conserto do app e a linha: " + J(ach));
    ok(!a.edAchadosParaIA(lista).some((x) => x.id === "ramo_e_topico"), "E4a não vai no pedido à IA (o app resolve)");
    const novo = a.edTirarRamosTopico(ED, {});
    ok(novo.indexOf("++ Extinção do crédito tributário") < 0 && novo.indexOf("++ Garantias e privilégios do crédito tributário") < 0 && novo.indexOf("++ Constituição do crédito tributário") >= 0
      && a.lerEdital(novo).disciplinas[0].topicos.length === 3, "E4b o conserto tira só as linhas repetidas; tópicos intactos");
    const prog = { "direito tributário›crédito tributário›#extincao_do_credito_tributario": { feito: "2026-12-01" } };
    const novo2 = a.edTirarRamosTopico(ED, prog);
    ok(novo2.indexOf("++ Extinção do crédito tributário") >= 0 && novo2.indexOf("++ Garantias e privilégios do crédito tributário") < 0, "E4c o ramo com estudo marcado NÃO sai");
    a.edProgressoDefinir(prog);
    const l2 = a.edAchadosDeRevisao(ED, r, a.montarPlano(r, { horas: 20, prova: "2027-06-01", feitos: {} }));
    const est = l2.find((x) => x.id === "ramo_e_topico_estudado");
    ok(est && est.quem === "voce" && !est.fix && est.params.r === "Extinção do crédito tributário" && l2.find((x) => x.id === "ramo_e_topico").params.n === 1,
      "E4d o estudado vira aviso para a pessoa decidir (sem conserto automático); o outro segue com o conserto: " + J(est));
    ok(a.t(est.chave, est.params).indexOf("Crédito tributário") >= 0, "E4e o aviso diz em que tópico o ramo está");
    ok(a.edAchadosDeRevisao("# X | prova: 2027-06-01 | horas: 20\n@ D :: 3\n+ A :: 3\n++ B c :: 3", null, null).every((x) => x.id !== "ramo_e_topico"), "E4f plano sem repetição: sem achado");
  }

  /* ---- 6: os pedidos à IA ---- */
  {
    const { api: a } = rodar();
    a.matIniciar(); a.edIniciar();
    const ed = a.edCriar("ISS", ED5);
    const p = a.ramPedidoIA({ editalId: ed.id, disciplina: "Tecnologia", topico: TOP, chave: a.matChave("Tecnologia", TOP) }, []);
    ok(/Use as palavras do edital/.test(p) && /Nenhum ramo pode ser outro tópico do edital/.test(p) && /Normalização de dados; Noções de banco de dados/.test(p) && p.indexOf("{outros}") < 0,
      "E6 o pedido de ramos ensina as palavras do edital e lista os outros tópicos da disciplina");
    ok(a.ramLerRespostaIA(p).ehPedido === true, "E6a o pedido colado de volta continua reconhecido como pedido");
    const bloco = a.t("ed_prompt_ramos", { n: 14 });
    ok(/Nenhum ramo pode repetir outro tópico do edital/.test(bloco) && /palavras do edital/.test(bloco), "E6b o pedido do plano inteiro também");
    a.setLanguage("en");
    ok(/No branch may be another topic/.test(a.t("ram_prompt_ia", { t: "X", d: "Y", c: "Z", atuais: "-", outros: "A", indice: "", dados: "" })) && /No branch may repeat another topic/.test(a.t("ed_prompt_ramos", { n: 14 })), "E6c em inglês também");
    a.setLanguage("pt");
  }
  return falhas;
}

module.exports = { testes };
