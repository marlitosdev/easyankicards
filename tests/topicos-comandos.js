/* =====================================================================
 * OS TÓPICOS, OS RAMOS, A VIRADA E AS PASTAS PELOS COMANDOS (19.342.0)
 *
 * O QUE PRECISA SER VERDADE:
 *  T1. edital.topicos só propõe; sem "fonte" é recusado; a simulação mostra como era e como fica.
 *  T2. O aceite grava o que foi mostrado, e nada mais; desfazer devolve o texto exato.
 *  T3. Tópico que muda de nome leva progresso (e o dos ramos), diário, fora da agenda, resumo, cartões, leis, julgados,
 *      questões, citações e vínculos; desfazer traz tudo de volta, com o que a pessoa escreveu no meio.
 *  T4. Se outro edital tem o mesmo tópico, o material não sai de lá, e os dois nomes ficam ligados.
 *  T5. Tópico que sai deixa tudo guardado; a disciplina que ficou vazia sai junto, e o desfazer a traz.
 *  T6. Plano mudado depois do aceite: o desfazer devolve só o que é da proposta, ou diz que mudou.
 *  T7. Pedido errado é recusado dizendo o quê. T8. Vale para o edital fechado, sem tocar no aberto.
 *  R1. ramos.definir usa a regra do editor de ramos: o ramo renomeado ("era") continua com o que está ligado a ele.
 *  R2. O desfazer dos ramos vale mesmo com o plano mudado em outro lugar, e não apaga essa mudança.
 *  V1. edital.virar entra inteira, leva o que é da pessoa, e desfaz inteira. V2. Só vale para o previsto, e só se ele não mudou.
 *  V3. "Escolher os destinos na janela da virada" abre a janela com o texto da proposta.
 *  P1. pastas.criar e pastas.guardar propõem, aceitam e desfazem; o desfazer não apaga pasta com coisa dentro.
 *  G1. Agente novo precisa de licença para o edital, e não para as pastas. G2. Arquivos ligados, textos nos dois idiomas.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");
const fs = require("fs"), path = require("path");
const src = (f) => fs.readFileSync(path.join(__dirname, "..", "docs", f), "utf8");

const A = ["# Fisco Teste | prova: 2027-03-21 | horas: 20", "@ Português :: 10p", "+ Crase :: 2", "++ Crase facultativa :: 3 :: cai sempre", "++ Crase proibida", "+ Sintaxe :: 4 :: peso alto",
  "@ Direito Tributário :: 24p", "+ Impostos da União :: 5 !d", "@ Ética :: 4p", "+ Código de ética :: 3"].join("\n");
const B = ["# Outro Concurso | prova: 2027-06-01 | horas: 10", "@ Português :: 3", "+ Sintaxe :: 3", "@ Administração :: 4", "+ Licitações :: 3", "+ Contratos :: 2"].join("\n");
const PRE = ["# ISS Teste | previsto: 2027-03..2027-06 | horas: 15", "@ Contabilidade :: 4 :: provável", "+ PCASP :: 4", "+ Mineração de dados :: 2", "@ Direito Tributário :: 5", "+ ISS :: 5"].join("\n");
const POS = ["# ISS Teste — Auditor | prova: 2027-04-20 | horas: 12", "@ Direito Tributário :: 20q", "+ ISS :: 5", "+ ITBI :: 3", "@ Contabilidade Pública :: 10q", "+ Plano de Contas :: 4",
  "= Contabilidade :: PCASP => Contabilidade Pública :: Plano de Contas"].join("\n");
const F = "Edital 2/2026, anexo I";

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const preparar = (atual, agentes) => {
    const tx = { a: A, b: B, p: PRE }, pg = { "português›crase": { e: "feito", d: "2026-12-01" }, "português›crase›#crase_facultativa": { e: "feito", d: "2026-12-01" } };
    const at = atual || "a";
    const r = rodar({ lojaInicial: {
      eac_agentes: JSON.stringify({ ag: { "-": { nome: "", bloq: [], barrados: {} } } }),
      eac_editais: JSON.stringify([{ id: "a", nome: "Fisco Teste", texto: A, progresso: pg }, { id: "b", nome: "Outro Concurso", texto: B, progresso: {} }, { id: "p", nome: "ISS Teste", texto: PRE, progresso: {} }]),
      eac_edital_atual: at, eac_edital_texto: tx[at], eac_edital_progresso: JSON.stringify(at === "a" ? pg : {}),
    } });
    const antes = { c: [], ler: async () => antes.c, gravar: async (l) => { antes.c = l; } };
    r.api.bkAntesLojaDefinir(antes);
    const fila = { l: [], ler: async () => JSON.parse(JSON.stringify(fila.l)), gravar: async (l) => { fila.l = JSON.parse(JSON.stringify(l)); } };
    r.api.estLojaDefinir(fila);
    r.api.matIniciar(); r.api.edIniciar(); r.api.hubIniciar();
    const el = (x) => r.doc.getElementById(x), eac = r.janela.eac, api = r.api;
    const salvo = (id) => JSON.parse(api.lojaLer("eac_editais")).find((e) => e.id === id);
    const p = (x) => api.estListaVer().find((q) => q.id === x.ids[0]);
    /* propõe e aceita tudo, inclusive o que nasceu desmarcado por ter alerta */
    const aceitar = async (nome, args) => {
      const x = await eac.executar(nome, args);
      if (!x.ok) { ok(false, nome + " não propôs: " + JSON.stringify(x)); return { x: { ids: [] }, r: { itens: 0, falhas: [x.mensagem] } }; }
      const q = p(x);
      return { x, P: q, r: await api.estAceitar(x.ids, { [q.id]: q.itens.map((it) => it.k) }) };
    };
    return Object.assign(r, { el, eac, salvo, p, aceitar, tx: () => el("editalTexto").value, desf: (x) => api.estAcaoDesfazer(x.ids[0]) });
  };

  /* T1 T2 */
  {
    const { eac, tx, p, aceitar, desf, salvo, api } = preparar();
    const args = { fonte: F, incluir: [{ disciplina: "português", topico: "Pontuação", peso: 4, motivo: "cai :: sempre" }, { disciplina: "Informática", topico: "Redes", vale: "6p" }],
      mudar: [{ disciplina: "Português", topico: "Sintaxe", peso: 5 }], tirar: [{ disciplina: "Ética", topico: "Código de ética" }] };
    const sem = await eac.executar("edital.topicos", { incluir: args.incluir });
    ok(!sem.ok && sem.erro === "argumentos" && /fonte/.test(sem.mensagem), "T1 aceitou sem fonte: " + JSON.stringify(sem));
    const s = await eac.simular("edital.topicos", args);
    ok(s.ok && s.resumo.incluir === 2 && s.resumo.mudar === 1 && s.resumo.tirar === 1 && tx() === A, "T1 a simulação errou: " + JSON.stringify(s));
    const { x, P, r } = await aceitar("edital.topicos", args);
    ok(P && P.tipo === "edital" && P.itens.length === 4 && /Peso no plano: 4/.test(P.itens.find((i) => /Sintaxe/.test(i.onde)).antes) && /Peso no plano: 5/.test(P.itens.find((i) => /Sintaxe/.test(i.onde)).depois), "T1b proposta mal montada: " + JSON.stringify(P));
    ok(P && P.itens.some((i) => i.avisos.some((a) => a.c === "disc_nova")) && P.itens.some((i) => i.avisos.some((a) => a.c === "disc_sai")), "T1c sem os alertas de disciplina");
    ok(r.itens === 4 && !r.falhas.length, "T2 o aceite falhou: " + JSON.stringify(r));
    const L = tx().split("\n");
    ok(L.indexOf("+ Pontuação :: 4 :: cai - sempre") === L.indexOf("+ Sintaxe :: 5 :: peso alto") + 1 && !/Ética|ética/.test(tx()) && /@ Informática :: 6p\n\+ Redes :: 3/.test(tx()), "T2b o texto saiu errado:\n" + tx());
    ok(["++ Crase facultativa :: 3 :: cai sempre", "++ Crase proibida", "+ Impostos da União :: 5 !d", "# Fisco Teste | prova: 2027-03-21 | horas: 20"].every((l) => L.indexOf(l) >= 0), "T2c mexeu no que não foi pedido:\n" + tx());
    ok(salvo("a").texto === tx(), "T2d a lista de editais ficou com o texto velho");
    await desf(x);
    ok(tx() === A && salvo("a").texto === A && p(x).estado !== "aplicada", "T2e desfazer não devolveu o texto:\n" + tx());
    const de = await eac.simular("edital.topicos", { fonte: F, incluir: [{ disciplina: "Português", topico: "crase" }] });
    ok(!de.ok && de.erro === "recusado", "T2f propôs um tópico que já existe: " + JSON.stringify(de));
    ok(api.edProgresso["português›crase"].e === "feito", "T2g o progresso mudou");
  }

  /* T3 */
  {
    const { api, eac, tx, aceitar, desf, janela, salvo } = preparar();
    const ch = api.matChave("Português", "Crase"), ch2 = api.matChave("Língua", "x");
    void ch2;
    api.matGravar(ch, "Resumo da crase.", { disciplina: "Português", topico: "Crase" });
    api.leiGuardar({ id: "l1", nome: "Lei 1/2000", texto: "Art. 1º Um.", topicos: [ch] });
    api.citVinculoSalvar({ trecho: "art. 1º", leiId: "l1", artigos: [{ num: "1", numCru: "1" }], chave: ch });
    api.jurGravar({ id: "j1", tribunal: "STF", classe: "RE", numero: "1", tese: "Tese.", topicos: [ch] });
    api.jurLigarRamo("j1", ch, "crase_facultativa", "Crase facultativa");
    api.qsBancoPor([{ id: "q1", chave: ch, disciplina: "Português", topico: "Crase", ramo: "crase_facultativa", ramoNome: "Crase facultativa", banca: "X", enunciado: "?" }]);
    api.diarioPor([{ d: "2026-12-01", c: "português›crase", disc: "Português", n: "Crase", a: "feito", m: 30, cc: "Fisco Teste" }, { d: "2026-12-02", c: "português›sintaxe", disc: "Português", n: "Sintaxe", a: "feito", m: 10 }]);
    api.faTirar({ chave: "português›crase", disciplina: "Português", nome: "Crase", minutos: 30 }, Object.values(api.FA_MOTIVOS)[0].id || Object.keys(api.FA_MOTIVOS)[0]);
    api.vkAplicar([{ de: { chave: api.vkChave("Português", "Crase") }, para: { chave: api.vkChave("Administração", "Licitações") }, conf: "ALTA" }], "b");
    api.difDefinir("Português", "Crase", "alta", "declarada");
    janela.localStorage.setItem("eac_mm_treino", JSON.stringify({ "português›crase": { "Regras": "nao" }, "português›crase|ia": { "Casos": "sim" } }));
    const foto = () => JSON.stringify([api.matResumosAtual(), api.leiDe("l1").topicos, api.jurDe("j1").topicos, api.jurDe("j1").ramos, api.qsBancoAtual(), api.diarioAtual(), JSON.parse(janela.localStorage.getItem(api.FA_CHAVE)), api.vinculosAtual(), api.edProgresso, api.citVinculosLer(), JSON.parse(janela.localStorage.getItem("eac_mm_treino")), api.difLer()].map((v) => v));
    const f0 = foto();
    const { x, P, r } = await aceitar("edital.topicos", { fonte: F, mudar: [{ disciplina: "Português", topico: "Crase", novoNome: "Emprego da crase", novaDisciplina: "Direito Tributário" }] });
    const n = "direito tributário›emprego da crase", n2 = api.matChave("Direito Tributário", "Emprego da crase");
    ok(r.itens === 1 && !r.falhas.length, "T3 o aceite falhou: " + JSON.stringify(r));
    ok(P && /Nome: Crase\nDisciplina: Português/.test(P.itens[0].antes) && /Nome: Emprego da crase\nDisciplina: Direito Tributário/.test(P.itens[0].depois), "T3a mostra errado: " + JSON.stringify(P && P.itens));
    ok(/\+ Impostos da União :: 5 !d\n\+ Emprego da crase :: 2\n\+\+ Crase facultativa :: 3 :: cai sempre\n\+\+ Crase proibida/.test(tx()) && !/\+ Crase ::/.test(tx()), "T3b o tópico não foi com os ramos:\n" + tx());
    ok(api.edProgresso[n] && api.edProgresso[n + "›#crase_facultativa"] && !api.edProgresso["português›crase"], "T3c o progresso ficou para trás: " + JSON.stringify(api.edProgresso));
    ok(api.diarioAtual()[0].c === n && api.diarioAtual()[0].n === "Emprego da crase" && api.diarioAtual()[1].c === "português›sintaxe", "T3d o diário: " + JSON.stringify(api.diarioAtual()));
    ok(api.matResumosAtual()[n2] && /Resumo da crase/.test(api.matResumosAtual()[n2].texto) && !api.matResumosAtual()[ch], "T3e o resumo não foi");
    ok(api.leiDe("l1").topicos.join() === n2 && api.jurDe("j1").topicos.join() === n2 && Object.keys(api.jurDe("j1").ramos).join() !== "" && Object.keys(api.jurDe("j1").ramos)[0].indexOf("emprego") >= 0, "T3f lei ou julgado: " + JSON.stringify([api.leiDe("l1").topicos, api.jurDe("j1").topicos, api.jurDe("j1").ramos]));
    const q = api.qsBancoAtual()[0];
    ok(q.chave === n2 && q.ramo === "crase_facultativa", "T3g a questão: " + JSON.stringify(q));
    ok(api.faDe(n) && !api.faDe("português›crase"), "T3h o fora da agenda não foi");
    const mm = JSON.parse(janela.localStorage.getItem("eac_mm_treino"));
    ok(mm[n] && mm[n + "|ia"] && !mm["português›crase"] && api.difLer()[n] && !api.difLer()["português›crase"], "T3n o treino do mapa ou a dificuldade ficou para trás: " + JSON.stringify(mm));
    ok(api.vinculosAtual().some((v) => v.a === api.vkChave("Direito Tributário", "Emprego da crase")), "T3i o vínculo: " + JSON.stringify(api.vinculosAtual()));
    ok(JSON.stringify(salvo("a").progresso) === JSON.stringify(api.edProgresso), "T3j a lista guardou outro progresso");
    /* a pessoa escreve no meio, e desfaz */
    await desf(x);
    ok(tx() === A, "T3k o texto não voltou:\n" + tx());
    const limpo = (s) => JSON.stringify(JSON.parse(s, (k, v) => (["editado", "tocado", "remanejadoEm", "atualizado", "em", "mod", "quando"].indexOf(k) >= 0 ? undefined : v && typeof v === "object" && !Array.isArray(v) ? Object.keys(v).sort().reduce((o, c) => { o[c] = v[c]; return o; }, {}) : v)));
    const f1 = foto(), a0 = JSON.parse(limpo(f0)), a1 = JSON.parse(limpo(f1));
    a0.forEach((v, i) => ok(JSON.stringify(v) === JSON.stringify(a1[i]), "T3l parte " + i + " não voltou:\n   era  " + JSON.stringify(v) + "\n   está " + JSON.stringify(a1[i])));
    const y = await aceitar("edital.topicos", { fonte: F + " (de novo)", mudar: [{ disciplina: "Português", topico: "Crase", novoNome: "Emprego da crase" }] });
    const n3 = api.matChave("Português", "Emprego da crase");
    api.matGravar(n3, "Resumo da crase. E mais.", { disciplina: "Português", topico: "Emprego da crase" });
    await desf(y.x);
    ok(api.matResumosAtual()[ch] && /E mais/.test(api.matResumosAtual()[ch].texto) && !api.matResumosAtual()[n3], "T3m o que a pessoa escreveu no meio se perdeu");
  }

  /* T4 */
  {
    const { api, aceitar, desf, tx } = preparar();
    const ch = api.matChave("Português", "Sintaxe"), nv = api.vinculosAtual().length;
    api.matGravar(ch, "Dos dois.", { disciplina: "Português", topico: "Sintaxe" });
    const { x, P } = await aceitar("edital.topicos", { fonte: F, mudar: [{ disciplina: "Português", topico: "Sintaxe", novoNome: "Sintaxe da oração" }] });
    ok(P && P.itens[0].avisos.some((a) => a.c === "topico_de_outro" && /Outro Concurso/.test(a.e)), "T4 não avisou que é de outro edital: " + JSON.stringify(P && P.itens));
    ok(api.matResumosAtual()[ch] && /Dos dois/.test(api.matResumosAtual()[ch].texto) && api.vinculosAtual().length === nv + 1 && /Sintaxe da oração/.test(tx()), "T4b o material do outro edital saiu do lugar");
    await desf(x);
    ok(api.vinculosAtual().length === nv && tx() === A && api.matResumosAtual()[ch], "T4c desfazer deixou o vínculo");
  }

  /* T5 T6 */
  {
    const { api, aceitar, desf, tx, el, p } = preparar();
    const ch = api.matChave("Ética", "Código de ética");
    api.matGravar(ch, "Meu.", { disciplina: "Ética", topico: "Código de ética" });
    const { x, P } = await aceitar("edital.topicos", { fonte: F, tirar: [{ disciplina: "Ética", topico: "Código de ética" }] });
    ok(P && P.itens[0].avisos.some((a) => a.c === "topico_com_algo" && /resumo/.test(a.x)) && !P.itens[0].marcado && /continua guardado/.test(P.itens[0].depois), "T5 não avisou do que é da pessoa: " + JSON.stringify(P && P.itens));
    ok(!/Ética/.test(tx()) && api.matResumosAtual()[ch], "T5b tirou o material junto");
    el("editalTexto").value = tx().replace("+ Sintaxe :: 4", "+ Sintaxe :: 1"); api.edSalvar();
    await desf(x);
    ok(/\+ Sintaxe :: 1/.test(tx()) && /@ Ética :: 4p\n\+ Código de ética :: 3/.test(tx()) && p(x).estado !== "aplicada", "T6 desfazer com o plano mudado:\n" + tx());
    const y = await aceitar("edital.topicos", { fonte: F, incluir: [{ disciplina: "Português", topico: "Pontuação" }] });
    el("editalTexto").value = tx().replace("+ Pontuação :: 3", "+ Pontuação :: 3\n++ Vírgula"); api.edSalvar();
    const t0 = tx();
    await desf(y.x);
    ok(tx() === t0 && p(y.x).estado === "aplicada", "T6b apagou o tópico em que a pessoa já trabalhou:\n" + tx());
  }

  /* T7 */
  {
    const { eac, tx } = preparar();
    const erro = async (args, re, nome) => { const r = await eac.simular("edital.topicos", Object.assign({ fonte: F }, args)); ok(!r.ok && re.test(r.mensagem), "T7 " + nome + ": " + JSON.stringify(r).slice(0, 300)); };
    await erro({}, /incluir/, "nada pedido");
    await erro({ tirar: [{ disciplina: "Português", topico: "Nada" }] }, /não está no plano/, "tópico que não existe");
    await erro({ tirar: [{ disciplina: "Português", topico: "Crase" }], mudar: [{ disciplina: "Português", topico: "crase", peso: 1 }] }, /duas vezes/, "o mesmo tópico duas vezes");
    await erro({ mudar: [{ disciplina: "Português", topico: "Crase", novoNome: "Sintaxe" }] }, /já há um tópico/, "nome que já existe");
    await erro({ mudar: [{ disciplina: "Português", topico: "Crase", novaDisciplina: "Física" }] }, /não há disciplina/, "disciplina que não existe");
    await erro({ incluir: [{ disciplina: "Física", topico: "Ondas", vale: "2" }] }, /Faltou dizer|pontos/, "medida misturada");
    await erro({ incluir: [{ disciplina: "Português", topico: "Verbo", vale: "2p" }] }, /edital\.ajustar/, "vale em disciplina que já existe");
    await erro({ incluir: [{ disciplina: "Português", topico: "@ ::" }] }, /não serve/, "nome ruim");
    await erro({ tirar: [["Português", "Crase"], ["Português", "Sintaxe"], ["Direito Tributário", "Impostos da União"], ["Ética", "Código de ética"]].map(([disciplina, topico]) => ({ disciplina, topico })) }, /sem nenhum tópico/, "plano vazio");
    ok(tx() === A, "T7 mexeu no texto");
  }

  /* T8 */
  {
    const { aceitar, desf, tx, salvo } = preparar();
    const { x, r } = await aceitar("edital.topicos", { edital: "b", fonte: F, mudar: [{ disciplina: "Administração", topico: "Contratos", novoNome: "Contratos administrativos" }] });
    ok(r.itens === 1 && /\+ Contratos administrativos :: 2/.test(salvo("b").texto) && tx() === A && salvo("a").texto === A, "T8 o edital fechado: " + salvo("b").texto);
    await desf(x);
    ok(salvo("b").texto === B, "T8b não voltou: " + salvo("b").texto);
  }

  /* R1 R2 */
  {
    const { api, aceitar, desf, tx, eac, el, salvo, p } = preparar();
    const ch = api.matChave("Português", "Crase");
    api.qsBancoPor([{ id: "q1", chave: ch, disciplina: "Português", topico: "Crase", ramo: "crase_facultativa", ramoNome: "Crase facultativa", banca: "X", enunciado: "?" }]);
    const args = { topicos: [{ disciplina: "Português", topico: "Crase", ramos: [{ nome: "Casos facultativos", era: "Crase facultativa" }, { nome: "Crase obrigatória", peso: 5, nota: "o mais cobrado" }] }] };
    const s = await eac.simular("ramos.definir", args);
    ok(s.ok && tx() === A && s.resumo.topicos === 1, "R1 simular: " + JSON.stringify(s));
    const { x, P, r } = await aceitar("ramos.definir", args);
    ok(P && /^Crase facultativa · peso 3 \(1 a 5\) · cai sempre\nCrase proibida$/.test(P.itens[0].antes) && /^Casos facultativos · peso 3 \(1 a 5\) · cai sempre\nCrase obrigatória · peso 5/.test(P.itens[0].depois), "R1b como era e como fica: " + JSON.stringify(P && P.itens));
    ok(r.itens === 1 && !r.falhas.length && /\+ Crase :: 2\n\+\+ Casos facultativos :: 3 :: cai sempre\n\+\+ Crase obrigatória :: 5 :: o mais cobrado\n\+ Sintaxe/.test(tx()), "R1c o texto: " + JSON.stringify(r) + "\n" + tx());
    ok(api.qsBancoAtual()[0].ramoNome === "Casos facultativos" && Object.keys(api.edProgresso).some((k) => k.indexOf("casos_facultativos") > 0 || k.indexOf("crase_facultativa") > 0), "R1d a questão perdeu o ramo: " + JSON.stringify([api.qsBancoAtual(), api.edProgresso]));
    el("editalTexto").value = tx().replace("+ Sintaxe :: 4", "+ Sintaxe :: 1"); api.edSalvar();
    await desf(x);
    ok(tx() === A.replace("+ Sintaxe :: 4", "+ Sintaxe :: 1") && salvo("a").texto === tx() && api.qsBancoAtual()[0].ramoNome === "Crase facultativa" && api.edProgresso["português›crase›#crase_facultativa"], "R2 desfazer:\n" + tx() + JSON.stringify([api.qsBancoAtual(), api.edProgresso]));
    const y = await aceitar("ramos.definir", { topicos: [{ disciplina: "Português", topico: "Crase", ramos: [{ nome: "Crase proibida" }] }] });
    ok(y.P && y.P.itens[0].avisos.some((a) => a.c === "ramo_sai" && a.r === "Crase facultativa"), "R1e não avisou do ramo com coisas: " + JSON.stringify(y.P && y.P.itens));
    el("editalTexto").value = tx().replace("++ Crase proibida", "++ Crase proibida :: 2"); api.edSalvar();
    await desf(y.x);
    ok(p(y.x).estado === "aplicada" && /\+\+ Crase proibida :: 2/.test(tx()), "R2b desfez por cima do que a pessoa mudou:\n" + tx());
    const b = await aceitar("ramos.definir", { edital: "b", topicos: [{ disciplina: "Administração", topico: "Licitações", ramos: [{ nome: "Modalidades" }, { nome: "Contratos" }] }] });
    ok(b.P && b.P.itens[0].avisos.some((a) => a.c === "ramo") && /\+ Licitações :: 3\n\+\+ Modalidades\n\+\+ Contratos/.test(salvo("b").texto), "R1f o edital fechado, ou o ramo com nome de tópico sem alerta: " + JSON.stringify(b.P && b.P.itens) + salvo("b").texto);
    await desf(b.x);
    ok(salvo("b").texto === B, "R2c o fechado não voltou: " + salvo("b").texto);
    const e1 = await eac.simular("ramos.definir", { topicos: [{ disciplina: "Português", topico: "Sintaxe", ramos: [{ nome: "X", era: "Y" }] }] });
    ok(!e1.ok && /não há ramo/.test(e1.mensagem), "R1g era que não existe: " + JSON.stringify(e1));
  }

  /* V1 V2 V3, com o edital aberto e fechado */
  for (const at of ["p", "a"]) {
    const { api, eac, aceitar, desf, salvo, el, p, tx } = preparar(at);
    const ch = api.matChave("Contabilidade", "PCASP"), n = api.matChave("Contabilidade Pública", "Plano de Contas"), q = at + ": ";
    api.matGravar(ch, "Resumo do PCASP.", { disciplina: "Contabilidade", topico: "PCASP" });
    api.leiGuardar({ id: "l1", nome: "Lei 4.320/1964", texto: "Art. 1º Um.", topicos: [ch] });
    const s = await eac.simular("edital.virar", { edital: "p", texto: POS, fonte: F });
    ok(s.ok && s.resumo.prova === "2027-04-20" && s.resumo.ficam === 1 && s.resumo.mudam.length === 1 && s.resumo.novos.length === 1 && s.resumo.saem.length === 1 && s.resumo.daPessoa.length === 1 && s.resumo.daPessoa[0].vaiPara.topico === "Plano de Contas", q + "V1 a simulação: " + JSON.stringify(s));
    ok(salvo("p").texto === PRE, q + "V1a simular mudou o plano");
    const { x, P, r } = await aceitar("edital.virar", { edital: "p", texto: POS, fonte: F });
    ok(P && P.itens.length === 1 && /Prova: 20\/04\/2027/.test(P.itens[0].depois) && /PCASP.*→.*Plano de Contas/.test(P.itens[0].depois) && /ITBI/.test(P.itens[0].depois) && /Mineração/.test(P.itens[0].depois), q + "V1b como fica: " + JSON.stringify(P && P.itens));
    ok(r.itens === 1 && !r.falhas.length && /^# ISS Teste \| prova: 2027-04-20 \| horas: 15/.test(salvo("p").texto) && !/^= /m.test(salvo("p").texto) && api.matResumosAtual()[n] && api.leiDe("l1").topicos.join() === n, q + "V1c o aceite: " + JSON.stringify(r) + salvo("p").texto);
    ok(at === "a" ? tx() === A && salvo("a").texto === A : tx() === salvo("p").texto, q + "V1d mexeu no edital aberto errado");
    const de = await eac.simular("edital.virar", { edital: "p", texto: POS, fonte: F });
    ok(!de.ok && /não há virada/.test(de.mensagem), q + "V2 virou duas vezes: " + JSON.stringify(de));
    await desf(x);
    ok(salvo("p").texto === PRE && api.matResumosAtual()[ch] && !api.matResumosAtual()[n] && api.leiDe("l1").topicos.join() === ch && p(x).estado !== "aplicada", q + "V1e desfazer: " + salvo("p").texto);
    if (at === "p") {
      ok(tx() === PRE, q + "V1f a tela não voltou");
      /* desfeita, ela volta a esperar */
      const y = x;
      await api.estAbrir();
      const bt = el("btnTcJanela_" + y.ids[0]);
      ok(!!bt, "V3a sem o botão da janela");
      if (bt) bt.onclick();
      ok(el("dlgVirada") ? el("dlgVirada").open : true, "V3b a janela não abriu");
      ok(el("vrTexto").value === POS && api.vrOrfaosAtuais().length === 1 && !el("dlgEsteira").open, "V3c a janela abriu sem o texto da proposta");
      el("editalTexto").value = PRE + "\n+ IPTU :: 2"; api.edSalvar();
      const z = await api.estAceitar(y.ids, { [y.ids[0]]: ["virada"] });
      ok(z.itens === 0 && z.pulados === 1 && /IPTU/.test(tx()), "V2b aceitou com o previsto mudado: " + JSON.stringify(z));
    }
  }

  /* P1 */
  {
    const { api, eac, aceitar, desf, p } = preparar();
    api.leiGuardar({ id: "l1", nome: "Lei 1/2000", texto: "Art. 1º Um.", topicos: [] });
    api.jurGravar({ id: "j1", tribunal: "STF", classe: "RE", numero: "1", tese: "Tese.", topicos: [] });
    const c = await aceitar("pastas.criar", { pastas: [{ disciplina: "Revisão", topico: "Véspera" }, { disciplina: "Português", topico: "Crase" }] });
    ok(c.P && c.P.tipo === "pasta" && c.P.itens.length === 1 && c.x.resumo.jaExistem.length === 1 && api.gerPastasCriadas().some((x) => x.topico === "Véspera"), "P1 criar: " + JSON.stringify(c));
    ok(!(await eac.simular("pastas.criar", { pastas: [{ disciplina: "revisão", topico: "véspera" }] })).ok, "P1a criou de novo");
    await desf(c.x);
    ok(!api.gerPastasCriadas().length, "P1b a pasta não saiu");
    const d = await aceitar("pastas.criar", { pastas: [{ disciplina: "Revisão", topico: "Fim" }] }), chF = api.matChave("Revisão", "Fim");
    api.matGravarCartoes(chF, "Q? :: R :: x", { disciplina: "Revisão", topico: "Fim" });
    await desf(d.x);
    ok(p(d.x).estado === "aplicada" && /Q\?/.test(api.matResumosAtual()[chF].cartoes), "P1c desfez uma pasta com cartões");
    const g = await aceitar("pastas.guardar", { pasta: "Área fiscal", leis: ["l1"], julgados: ["j1"] });
    ok(g.r.itens === 2 && api.pasDoItem("lei", "l1").some((x) => x.nome === "Área fiscal"), "P1d guardar: " + JSON.stringify(g));
    const l = (await eac.executar("pastas.listar")).resultado;
    ok(l.leisEJulgados.length === 1 && l.leisEJulgados[0].itens.map((x) => x.tipo).join() === "lei,julgado" && l.leis[0].pastas.join() === "Área fiscal" && l.cartoes.some((x) => x.topico === "Fim" && x.cartoes === 1), "P1e listar: " + JSON.stringify(l));
    ok(!(await eac.simular("pastas.guardar", { pasta: "area fiscal", leis: ["l1"] })).ok, "P1f guardou de novo");
    await desf(g.x);
    ok(!api.pasLer().length, "P1g a pasta que o aceite criou ficou: " + JSON.stringify(api.pasLer()));
    const so = api.pasCriar("Minha"), h = await aceitar("pastas.guardar", { pasta: "minha", leis: ["l1"] });
    await desf(h.x);
    ok(api.pasLer().length === 1 && api.pasLer()[0].id === so.id && !(api.pasLer()[0].itens || []).length, "P1h apagou a pasta da pessoa");
    const e = await eac.simular("pastas.guardar", { pasta: "Minha", leis: ["nada"] });
    ok(!e.ok && /não há lei/.test(e.mensagem), "P1i id errado: " + JSON.stringify(e));
  }

  /* G1 G2 */
  {
    const { eac } = preparar();
    const a = await eac.executar("ramos.definir", { agente: "Novo", topicos: [{ disciplina: "Português", topico: "Sintaxe", ramos: [{ nome: "Sujeito" }] }] });
    const b = await eac.executar("pastas.criar", { agente: "Novo", pastas: [{ disciplina: "Revisão", topico: "Véspera" }] });
    ok(!a.ok && a.erro === "sem_permissao" && b.ok, "G1 a licença: " + JSON.stringify([a, b]));
    const h = src("index.html"), i = src("i18n.js"), chaves = new Set();
    ["topicos-comandos.js", "pastas-comandos.js"].forEach((f) => {
      ok(h.indexOf('<script src="' + f + '">') > h.indexOf('<script src="comandos.js">') && src("sw.js").indexOf('"' + f + '"') > 0, "G2 arquivo sem ligação: " + f);
      const s = src(f);
      (s.match(/"(?:tc|psc)_[a-z0-9_]+"/g) || []).forEach((k) => chaves.add(k.slice(1, -1)));
      (s.match(/\bc: "[a-z_]+"/g) || []).forEach((k) => chaves.add("est_av_" + k.slice(4, -1)));
    });
    chaves.forEach((k) => ok(i.split('"' + k + '"').length === 3, "G2 texto sem os dois idiomas: " + k));
  }
  return falhas;
}
module.exports = { testes };
if (require.main === module) testes().then((f) => { console.log(f.length ? f.join("\n") : "topicos-comandos: tudo certo"); process.exit(f.length ? 1 : 0); });
