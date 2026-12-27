/* =====================================================================
 * OS COMANDOS PARA AGENTES — window.eac (19.280.0; desde a 19.295.0 eles PROPÕEM)
 *
 * O QUE PRECISA SER VERDADE:
 *  1. A lista é a mesma que está documentada no AGENTS.md: cada comando tem descrição, esquema JSON e diz se altera.
 *  2. Argumento errado nunca passa calado: comando desconhecido, argumento a mais, a menos ou do tipo errado (também
 *     dentro de listas) voltam { ok: false, erro } — e nada lança exceção para fora.
 *  3. Nem simular nem EXECUTAR mudam o material: executar deixa uma proposta na esteira e diz isso ao agente.
 *  4. Texto que não forma cartão/questão é recusado; repetido não entra; a mesma proposta não entra duas vezes.
 *  5. O agente não tem como aceitar a própria proposta.
 *  6. O tópico escrito sem acento ou com outra caixa cai na gaveta que já existe.
 * O aceite, o desfazer e a tela estão em tests/esteira.js.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

const EDITAL = [
  "# Concurso Teste | prova: 2027-03-14 | horas: 20",
  "@ Direito Tributário :: 10q", "+ Princípios :: 5", "+ Impostos da União :: 3",
  "@ Português :: 5q", "+ Crase :: 2",
].join("\n");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const preparar = () => {
    const r = rodar({ lojaInicial: {
      eac_editais: JSON.stringify([{ id: "ed1", nome: "Concurso Teste", texto: EDITAL, progresso: {} }]),
      eac_edital_atual: "ed1",
      eac_edital_diario: JSON.stringify([
        { d: "2026-12-01", c: "direito tributário›princípios", n: "Princípios", disc: "Direito Tributário", m: 40, a: "estudo" },
        { d: "2026-12-10", c: "português›crase", n: "Crase", disc: "Português", m: 25, a: "revisão" },
      ]),
    } });
    const antes = { copias: [], ler: async () => antes.copias, gravar: async (l) => { antes.copias = l; } };
    r.api.bkAntesLojaDefinir(antes);
    r.api.matIniciar(); r.api.edIniciar(); r.api.hubIniciar();
    return Object.assign(r, { eac: r.janela.eac, antes, ed: r.doc.getElementById("editor") });
  };

  /* 1. a lista */
  {
    const { eac } = preparar();
    ok(eac && eac.formato === "comandos/2", "C1: window.eac não existe ou formato diferente de comandos/2");
    const lista = eac.comandos();
    const nomes = lista.map((c) => c.nome).join(",");
    ok(nomes === "ajuda.ler,ajuda.pedir,assuntos.avaliar,assuntos.pares,cartoes.anexar,cartoes.editar,cartoes.juntarRepetidos,cartoes.ler,cartoes.listar,cartoes.mover,cobertura.edital,diario.listar,editais.listar,edital.ajustar,edital.ler,edital.topicos,edital.virar,"
      + "estado.resumo,esteira.corrigir,esteira.listar,esteira.resultado,leis.analisar,leis.dispensar,leis.faltantes,leis.incluir,leis.ligar,leis.listar,material.anexarCartoes,material.ler,melhorias.ler,melhorias.listar,menu.ver,pastas.criar,pastas.guardar,pastas.listar,pedidos.concluir,pedidos.criar,pedidos.listar,pedidos.proximo,plano.agenda,plano.diagnostico,questoes.adicionar,questoes.listar,ramos.definir,registros.listar,registros.resumo,resumo.escrever,topicos.listar,trabalhos.listar",
      "C1: a lista de comandos mudou (atualize o AGENTS.md junto): " + nomes);
    const guia = require("fs").readFileSync(require("path").join(__dirname, "..", "AGENTS.md"), "utf8");
    lista.forEach((c) => ok(guia.indexOf("`" + c.nome + "`") >= 0, "C1: " + c.nome + " não está no AGENTS.md"));
    ok(guia.indexOf("comandos/2") >= 0, "C1: o AGENTS.md não fala do formato comandos/2");
    ok(lista.every((c) => c.descricao && c.esquema && c.esquema.type === "object"), "C1: comando sem descrição ou sem esquema de objeto");
    const escrita = lista.filter((c) => c.altera);
    ok(escrita.map((c) => c.nome).join(",") === "ajuda.pedir,assuntos.avaliar,cartoes.anexar,cartoes.editar,cartoes.juntarRepetidos,cartoes.mover,edital.ajustar,edital.topicos,edital.virar,leis.dispensar,leis.incluir,leis.ligar,material.anexarCartoes,pastas.criar,pastas.guardar,questoes.adicionar,ramos.definir,resumo.escrever",
      "C1: os comandos que propõem não são os esperados: " + escrita.map((c) => c.nome).join(","));
    ok(escrita.every((c) => c.esquema.properties.motivo && c.esquema.properties.fonte && c.esquema.properties.trabalho), "C1: comando que propõe sem motivo/fonte/trabalho");
    ok(!eac.descrever("material.ler").esquema.properties.motivo, "C1: leitura aceitando motivo");
    ok(eac.descrever("questoes.adicionar").esquema.required.join(",") === "disciplina,topico,texto", "C1: descrever() não devolve o esquema");
    /* 5. não há porta para o agente aceitar */
    /* (19.313.0) "permissoes" só lê o que o agente pode propor; aceitar continua sem porta */
    ok(Object.isFrozen(eac) && Object.keys(eac).sort().join(",") === "comandos,descrever,executar,formato,permissoes,simular,versao", "C5: window.eac ganhou uma porta nova: " + Object.keys(eac));
    ok(!lista.some((c) => /aceit|aplic|desfaz/i.test(c.nome)), "C5: há comando para aceitar proposta");
  }

  /* 2. argumentos */
  {
    const { eac } = preparar();
    const erro = async (nome, args, cod, re, m) => { const r = await eac.executar(nome, args); ok(!r.ok && r.erro === cod && (!re || re.test(r.mensagem)), "C2: " + m + ": " + JSON.stringify(r)); };
    await erro("nao.existe", undefined, "comando_desconhecido", null, "comando desconhecido");
    await erro("material.ler", { disciplina: "X", topic: "Y" }, "argumentos", /topic/, "argumento desconhecido passou calado");
    await erro("material.ler", { disciplina: "X" }, "argumentos", /topico/, "faltou topico");
    await erro("questoes.listar", { limite: "10" }, "argumentos", null, "limite como texto passou");
    await erro("questoes.listar", { tipo: "vf" }, "argumentos", null, "tipo fora do enum passou");
    await erro("material.ler", "texto", "argumentos", null, "argumentos que não são objeto passaram");
    await erro("diario.listar", { de: "01/12/2026" }, "falhou", null, "data fora do formato passou");
    await erro("cartoes.editar", { edicoes: [] }, "argumentos", /vazio/, "lista vazia passou");
    await erro("cartoes.editar", { edicoes: [{ id: "a", texto: "A :: B" }, { id: "b", text: "A :: B" }] }, "argumentos", /edicoes\[1\].*text/, "argumento errado dentro da lista passou");
    await erro("cartoes.mover", { ids: ["a", 3], disciplina: "D", topico: "T" }, "argumentos", /ids\[1\]/, "número numa lista de textos passou");
    await erro("cartoes.mover", { ids: new Array(201).fill("a"), disciplina: "D", topico: "T" }, "argumentos", /200/, "lista acima do teto passou");
    await erro("cartoes.mover", { ids: ["nao-tem"], disciplina: "D", topico: "T" }, "falhou", /não encontrado/, "id inexistente passou");
    await erro("leis.ligar", { lei: "x" }, "falhou", /disciplina/, "ligação pela metade passou");
  }

  /* leituras */
  {
    const { eac, api, ed: ed0 } = preparar();
    const le = async (n, a) => { const r = await eac.executar(n, a); ok(r.ok, "leitura " + n + " falhou: " + r.mensagem); return r.resultado; };
    const ed = await le("editais.listar");
    ok(ed.length === 1 && ed[0].disciplinas === 2 && ed[0].topicos === 3 && ed[0].aberto && ed[0].prova === "2027-03-14", "leitura: editais.listar: " + JSON.stringify(ed));
    const tp = await le("topicos.listar");
    ok(tp.disciplinas[1].topicos[0].chave === "português›crase", "leitura: topicos.listar não deu a chave");
    const tpX = await eac.executar("topicos.listar", { edital: "nao-existe" });
    ok(!tpX.ok && tpX.erro === "falhou", "leitura: edital inexistente não deu erro");
    const di = await le("diario.listar", { de: "2026-12-05" });
    ok(di.total === 1 && di.sessoes[0].minutos === 25, "leitura: diario.listar não filtrou pela data");
    ok((await le("diario.listar")).sessoes[0].data === "2026-12-10", "leitura: diario.listar não veio do mais novo");
    ok((await le("estado.resumo")).resumo.editais === 1, "leitura: estado.resumo não contou o edital");
    ok((await le("material.ler", { disciplina: "Português", topico: "Crase" })).existe === false, "leitura: tópico sem material não disse existe:false");

    ed0.value = "";
    api.matGravar("português›crase", "Crase é a fusão de a + a.", { disciplina: "Português", topico: "Crase" });
    api.cqGravar("português›crase", "Crase antes de verbo? :: Nunca\nO quê :: é", { disciplina: "Português", topico: "Crase" });
    api.leiGuardar({ id: "ctn", nome: "CTN", texto: "Art. 1º Texto.", topicos: ["português›crase"] });
    const cob = await le("cobertura.edital");
    const cr = cob.topicos.find((x) => x.topico === "Crase");
    ok(cob.total === 3 && cr.resumo > 10 && cr.cartoes === 2 && cr.leis === 1 && cr.questoes === 0, "leitura: cobertura.edital errou a conta: " + JSON.stringify(cr));
    ok((await le("cobertura.edital", { falta: "tudo" })).listados === 2, "leitura: cobertura.edital falta=tudo não trouxe os 2 vazios");
    ok((await le("cobertura.edital", { falta: "questoes" })).listados === 3, "leitura: cobertura.edital falta=questoes não trouxe os 3");
    const cs = await le("cartoes.listar", { disciplina: "Portugues", topico: "crase" });
    ok(cs.total === 2 && cs.cartoes[0].id && cs.cartoes[0].id !== cs.cartoes[1].id && /Nunca/.test(cs.cartoes[0].texto) && cs.cartoes[0].nivel, "C6: cartoes.listar sem acento não achou os 2: " + JSON.stringify(cs));
    ok((await le("cartoes.listar", { busca: "verbo" })).total === 1, "leitura: cartoes.listar não buscou");
    ok((await le("cartoes.listar", { pular: 1 })).cartoes.length === 1, "leitura: cartoes.listar não pulou");
    const nv = await Promise.all(["fraco", "medio", "bom"].map((nivel) => le("cartoes.listar", { nivel })));
    ok(nv[0].total + nv[1].total + nv[2].total === 2, "leitura: os níveis não somam o total");
    const lei = (await le("leis.listar"))[0];
    ok(lei.id === "ctn" && lei.topicos.length === 1 && lei.caracteres > 5, "leitura: leis.listar: " + JSON.stringify(lei));
  }

  /* 3. nem simular nem executar mudam o material */
  {
    const { eac, api, antes, ed } = preparar();
    ed.value = "Velho :: cartão guardado";
    const s = await eac.simular("cartoes.anexar", { texto: "Capital da França :: Paris\nCapital da Itália :: Roma" });
    ok(s.ok && s.simulado && s.resumo.cartoes === 2 && api.estPendentes().length === 0, "C3: simular não contou 2 ou deixou proposta: " + JSON.stringify(s));
    const r = await eac.executar("cartoes.anexar", { texto: "Capital da França :: Paris\nCapital da Itália :: Roma", motivo: "faltava geografia", fonte: "atlas", trabalho: "geo" });
    ok(r.ok && r.proposto === true && r.ids.length === 1 && /esteira/.test(r.mensagem) && r.resultado === undefined, "C3: executar não devolveu a proposta: " + JSON.stringify(r));
    ok(ed.value === "Velho :: cartão guardado" && antes.copias.length === 0, "C3: EXECUTAR mudou a bancada (ou tirou cópia) sem a pessoa");
    const p = api.estPendentes()[0];
    ok(p && p.motivo === "faltava geografia" && p.fonte === "atlas" && p.trabalho === "geo" && p.tipo === "cartao_novo" && p.itens.length === 2, "C3: a proposta não guardou motivo, fonte e trabalho");
    /* 4. de novo: não duplica */
    const r2 = await eac.executar("cartoes.anexar", { texto: "Capital da França :: Paris\nCapital da Itália :: Roma" });
    ok(!r2.ok && r2.erro === "recusado" && api.estPendentes().length === 1, "C4: a mesma proposta entrou duas vezes");
    const nada = await eac.executar("cartoes.anexar", { texto: "isto não é cartão" });
    ok(!nada.ok && nada.erro === "recusado", "C4: texto sem cartão não foi recusado");
    const rep = await eac.executar("cartoes.anexar", { texto: "Velho :: outro verso" });
    ok(!rep.ok && rep.erro === "recusado" && rep.plano.repetidos === 1, "C4: cartão com a pergunta que já está lá não foi recusado: " + JSON.stringify(rep));
    const l = await eac.executar("esteira.listar", { estado: "pendente" });
    ok(l.ok && l.resultado.total === 1 && l.resultado.propostas[0].itens === 2 && l.resultado.propostas[0].trabalho === "geo", "leitura: esteira.listar: " + JSON.stringify(l));
  }

  /* duas ao mesmo tempo entram as duas, na ordem */
  {
    const { eac, api } = preparar();
    const [a, b] = await Promise.all([eac.executar("cartoes.anexar", { texto: "Primeiro assunto :: resposta um" }), eac.executar("cartoes.anexar", { texto: "Segundo tema :: resposta dois" })]);
    ok(a.ok && b.ok && api.estPendentes().map((p) => p.id).join() === a.ids[0] + "," + b.ids[0], "propostas simultâneas se atropelaram");
  }

  /* questões: repetidas não entram; perguntar abre a esteira */
  {
    const { eac, api, doc } = preparar();
    const a = { disciplina: "direito tributario", topico: "PRINCÍPIOS",
      texto: "? CE :: FGV :: A anterioridade nonagesimal se aplica ao imposto de renda.\n= E :: O IR é exceção à noventena.\n\n? CE :: CEBRASPE :: A legalidade tributária exige lei para instituir tributo.\n= C :: Art. 150, I, da CF." };
    const s = await eac.simular("questoes.adicionar", a);
    ok(s.ok && s.resumo.lidas === 2 && s.resumo.novas === 2 && s.resumo.topico === "direito tributário›princípios", "C6: questões não caíram no tópico do edital: " + JSON.stringify(s));
    const r = await eac.executar("questoes.adicionar", a, { perguntar: true });
    ok(r.ok && api.qsTodas().length === 0 && doc.getElementById("dlgEsteira").open, "C3: questoes.adicionar gravou sem a pessoa, ou perguntar não abriu a esteira");
    api.qsAplicar([Object.assign({}, api.estPendentes()[0].itens[0].dado)]);
    const s2 = await eac.simular("questoes.adicionar", a);
    ok(s2.ok && s2.resumo.repetidas === 1 && s2.resumo.novas === 1, "C4: a questão que já está no banco não foi contada como repetida: " + JSON.stringify(s2));
    const l = await eac.executar("questoes.listar", { banca: "FGV" });
    ok(l.ok && l.resultado.total === 1 && l.resultado.questoes[0].gabarito === "E" && l.resultado.questoes[0].concurso === "Concurso Teste", "questões: listar por banca falhou");
    const lixo = await eac.executar("questoes.adicionar", { disciplina: "D", topico: "T", texto: "só uma frase solta" });
    ok(!lixo.ok && lixo.erro === "recusado", "C4: texto sem questão não foi recusado");
  }

  return falhas;
}

module.exports = { testes };
