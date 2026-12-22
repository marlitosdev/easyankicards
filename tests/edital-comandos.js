/* =====================================================================
 * OS DADOS DO EDITAL PELOS COMANDOS (19.301.0)
 *
 * O QUE PRECISA SER VERDADE:
 *  E1. edital.ler devolve ficha, pontos, mínimos e discursiva, e diz o que falta.
 *  E2. edital.ajustar só propõe: o plano não muda antes do aceite. Sem "fonte", é recusado.
 *  E3. O aceite grava o que foi mostrado, e nada mais: tópicos, ramos, progresso e as outras linhas ficam iguais.
 *  E4. Desfazer devolve o texto exato; com o plano mudado depois, volta só o dado, sem apagar a mudança da pessoa.
 *  E5. O dado que mudou entre propor e aceitar não entra.
 *  E6. Pedido errado é recusado dizendo o quê: disciplina que não existe, medida misturada, discursiva pela metade.
 *  E7. Vale também para o edital que não está aberto, sem tocar no aberto.
 *  E8. A mesma coisa escrita de outro jeito não vira proposta.
 *  E9. Na virada, a diferença da ficha vai ao painel e o resumo final diz; desfazer a virada a retira.
 *  E10. O pedido da virada pede o formato da discursiva; a simulação mostra cada item; a Lei 9.784 não cai em Administração.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

const A = [
  "# Fisco Teste | prova: 2027-03-21 | horas: 20", "# fase 2: discursiva | prova: 2027-03-21 | horas: 10",
  "# ficha | banca: FGV | cargo: Auditor | vagas: 30 | salario: R$ 24.113,71",
  "& Básicos | minimo: 50%", "@ Português :: 10p", "+ Crase :: 2", "++ Crase facultativa :: 3 :: cai sempre",
  "& Específicos | minimo: 50%", "@ Direito Tributário :: 24p", "+ Impostos da União :: 5 :: peso alto !d", "@ Legislação Aduaneira :: 24p", "+ Regimes aduaneiros :: 4",
].join("\n");
const B = ["# Outro Concurso | prova: 2027-06-01 | horas: 10", "@ Administração Geral e Pública :: 3", "+ Processo administrativo :: 3 :: planejar e controlar", "@ Direito Administrativo :: 4", "+ Processo administrativo federal :: 3"].join("\n");
const DISC = { pontos: 60, minimo: "50%", linhas: "20-30", corrigida: 120, disciplinas: ["direito tributario", "Legislação Aduaneira"] };
const FONTE = "Edital 1/2026, item 4";

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const preparar = () => {
    /* (19.313.0) o agente sem nome destes testes pode ajustar o edital (agente novo nasce com edital bloqueado) */
    const r = rodar({ lojaInicial: {
      eac_agentes: JSON.stringify({ ag: { "-": { nome: "", bloq: [], barrados: {} } } }), 
      eac_editais: JSON.stringify([{ id: "a", nome: "Fisco Teste", texto: A, progresso: { "português›crase": { e: "feito", d: "2026-12-01" } } }, { id: "b", nome: "Outro Concurso", texto: B, progresso: {} }]),
      eac_edital_atual: "a", eac_edital_texto: A, eac_edital_progresso: JSON.stringify({ "português›crase": { e: "feito", d: "2026-12-01" } }),
    } });
    const antes = { c: [], ler: async () => antes.c, gravar: async (l) => { antes.c = l; } };
    r.api.bkAntesLojaDefinir(antes);
    const fila = { l: [], ler: async () => JSON.parse(JSON.stringify(fila.l)), gravar: async (l) => { fila.l = JSON.parse(JSON.stringify(l)); } };
    r.api.estLojaDefinir(fila);
    r.api.matIniciar(); r.api.edIniciar(); r.api.hubIniciar();
    const el = (x) => r.doc.getElementById(x), eac = r.janela.eac;
    const salvo = (id) => JSON.parse(r.api.lojaLer("eac_editais")).find((e) => e.id === id);
    return Object.assign(r, { el, eac, salvo, tx: () => el("editalTexto").value, p: (x) => r.api.estListaVer().find((p) => p.id === x.ids[0]) });
  };

  /* E1 */
  {
    const { eac, tx } = preparar();
    const r = (await eac.executar("edital.ler")).resultado;
    ok(tx() === A, "preparo: o edital aberto não é o A");
    ok(r && r.ficha.salario === "R$ 24.113,71" && r.prova === "2027-03-21" && r.fase2.prova === "2027-03-21", "E1: ficha ou data erradas: " + JSON.stringify(r));
    ok(r.disciplinas.map((d) => d.vale).join() === "10p,24p,24p" && r.disciplinas[1].bloco === "Específicos", "E1: pontos ou blocos errados: " + JSON.stringify(r.disciplinas));
    ok(r.blocos.length === 2 && r.blocos[0].minimo === "50%" && r.discursiva === null, "E1: mínimos ou discursiva errados");
    ok(r.falta.join() === "ficha.inscricoes,ficha.taxa,ficha.zerar,ficha.edital,discursiva", "E1: o que falta saiu errado: " + r.falta);
    const b = (await eac.executar("edital.ler", { edital: "b" })).resultado;
    ok(!b.edital.aberto && b.disciplinas[0].vale === "" && b.disciplinas[0].peso === 3 && b.falta.indexOf("pesos") >= 0, "E1: o edital fechado foi mal lido: " + JSON.stringify(b));
    const tl = (await eac.executar("topicos.listar", { edital: "a" })).resultado;
    ok(tl.disciplinas[1].vale === "24p", "E1: topicos.listar não diz quanto a disciplina vale");
  }

  /* E2 E3 E4: a ficha e a discursiva */
  {
    const { eac, api, tx, p, salvo, el } = preparar();
    const args = { ficha: { salario: "R$ 22.921,71", inscricoes: "4/2/2027", banca: "fgv" }, discursiva: DISC, fonte: FONTE, motivo: "conferido" };
    const sem = await eac.executar("edital.ajustar", { ficha: { salario: "R$ 1" } });
    ok(!sem.ok && sem.erro === "argumentos" && /fonte/.test(sem.mensagem), "E2: aceitou proposta sem fonte: " + JSON.stringify(sem));
    const s = await eac.simular("edital.ajustar", args);
    ok(s.ok && s.resumo.muda.join() === "ficha.inscricoes,ficha.salario,discursiva" && s.resumo.jaEstao.join() === "ficha.banca", "E2: a simulação errou o que muda: " + JSON.stringify(s));
    ok(s.previa.propostas[0].itens[1].antes === "R$ 24.113,71" && s.previa.propostas[0].itens[1].depois === "R$ 22.921,71", "E10: a simulação não mostra os itens: " + JSON.stringify(s.previa));
    const x = await eac.executar("edital.ajustar", args);
    ok(x.ok && x.proposto && tx() === A && salvo("a").texto === A, "E2: mudou o plano antes do aceite");
    const P = p(x);
    ok(P.tipo === "edital" && P.itens.length === 3 && P.fonte === FONTE, "E2: proposta mal montada: " + JSON.stringify(P));
    ok(/Vale 60 pontos\nA objetiva vale 58 pontos\nNota mínima: 50%\n20 a 30 linhas\n[^\n]*120[^\n]*\nCai em: Direito Tributário; Legislação Aduaneira/.test(P.itens[2].depois), "E2: a discursiva não foi dita por inteiro (a objetiva sai da soma dos pontos): " + P.itens[2].depois);
    const it = api.estItemEl(P, P.itens[1]);
    ok(/Salário/.test(it.textContent) && /24\.113,71/.test(it.textContent) && /22\.921,71/.test(it.textContent), "E2: o painel não mostra o campo, como era e como fica: " + it.textContent);
    ok(/Não estava preenchido/.test(api.estItemEl(P, P.itens[2]).textContent), "E2: o campo vazio não é dito");
    ok(/Salário: R\$ 24\.113,71\s+→ R\$ 22\.921,71/.test(api.estTextoDecisoes([P], true)), "E2: o texto para copiar não diz era e fica: " + api.estTextoDecisoes([P], true));
    const r = await api.estAceitar(x.ids);
    ok(r.itens === 3 && !r.falhas.length, "E3: o aceite falhou: " + JSON.stringify(r));
    const L0 = A.split("\n"), L1 = tx().split("\n");
    const novas = L1.filter((l) => L0.indexOf(l) < 0);
    ok(novas.length === 2 && L0.filter((l) => L1.indexOf(l) < 0).length === 1, "E3: mudou linha que não devia: " + JSON.stringify(novas));
    ok(novas.indexOf("# discursiva | pontos: 60 | objetiva: 58 | minimo: 50% | linhas: 20-30 | corrigida: 120 | disciplinas: Direito Tributário; Legislação Aduaneira") >= 0, "E3: a linha da discursiva saiu errada: " + JSON.stringify(novas));
    ok(/salario: R\$ 22\.921,71/.test(tx()) && /inscricoes: 2027-02-04/.test(tx()) && /cargo: Auditor/.test(tx()), "E3: a ficha perdeu ou não trocou campo");
    ok(salvo("a").texto === tx() && Object.keys(salvo("a").progresso).length === 1 && salvo("b").texto === B, "E3: não gravou no edital, ou mexeu no progresso ou no outro edital");
    ok(api.lerEdital(tx()).cfg.discursiva.pontos === 60, "E3: o app não lê a discursiva gravada");
    const d = await api.estAcaoDesfazer(x.ids[0]);
    ok(tx() === A && salvo("a").texto === A && p(x).estado === "pendente", "E4: desfazer não devolveu o texto exato");
    /* com mudança da pessoa no meio */
    await api.estAceitar(x.ids);
    el("editalTexto").value = tx().replace("horas: 20", "horas: 33"); api.edSalvar();
    await api.estAcaoDesfazer(x.ids[0]);
    ok(/horas: 33/.test(tx()) && /24\.113,71/.test(tx()) && !/# discursiva/.test(tx()) && !/inscricoes/.test(tx()), "E4: o desfazer apagou a mudança da pessoa, ou não voltou o dado");
    await api.estAceitar(x.ids);
    el("editalTexto").value = tx().replace("22.921,71", "20.000,00"); api.edSalvar();
    await api.estAcaoDesfazer(x.ids[0]);
    ok(/20\.000,00/.test(tx()) && p(x).estado === "aplicada", "E4: desfez por cima do dado que a pessoa trocou");
  }

  /* E5 */
  {
    const { eac, api, tx, el } = preparar();
    const x = await eac.executar("edital.ajustar", { ficha: { salario: "R$ 22.921,71", taxa: "R$ 230,00" }, fonte: FONTE });
    el("editalTexto").value = tx().replace("24.113,71", "19.000,00"); api.edSalvar();
    const r = await api.estAceitar(x.ids);
    ok(r.pulados === 1 && r.itens === 1 && /19\.000,00/.test(tx()) && /taxa: R\$ 230,00/.test(tx()), "E5: entrou por cima do que mudou depois: " + JSON.stringify(r) + tx());
  }

  /* pesos e blocos */
  {
    const { eac, api, tx, p } = preparar();
    const x = await eac.executar("edital.ajustar", { pesos: [{ disciplina: "PORTUGUES", vale: "12p" }, { disciplina: "Direito Tributário", vale: "24P" }], fonte: FONTE });
    ok(x.ok && p(x).itens.length === 1 && p(x).itens[0].antes === "Português: 10 pontos" && p(x).itens[0].depois === "Português: 12 pontos", "E3: só o peso que muda devia aparecer: " + JSON.stringify(x.ok ? p(x).itens : x));
    await api.estAceitar(x.ids);
    ok(tx() === A.replace("@ Português :: 10p", "@ Português :: 12p"), "E3: o peso mexeu em outra linha");
    const y = await eac.executar("edital.ajustar", { blocos: [{ nome: "Básicos", minimo: "40%", disciplinas: ["Português"] }, { nome: "Específicos", minimo: "60%", disciplinas: ["Direito Tributário", "Legislação Aduaneira"] }], fonte: FONTE });
    await api.estAceitar(y.ids);
    const r = api.lerEdital(tx());
    ok(r.blocos.map((b) => b.minimo.valor).join() === "40,60" && r.disciplinas[0].topicos[0].ramos.length === 1 && r.disciplinas[0].abs === 12, "E3: os blocos não entraram, ou perderam ramo ou peso: " + tx());
    await api.estAcaoDesfazer(y.ids[0]);
    ok(api.lerEdital(tx()).blocos.map((b) => b.minimo.valor).join() === "50,50", "E4: os blocos não voltaram");
  }

  /* a optativa continua sendo de escolha depois de mudar o peso */
  {
    const { eac, api, salvo } = preparar();
    const e = JSON.parse(api.lojaLer("eac_editais"));
    ok(e.length === 2, "preparo");
    api.edListaTeste((L) => { L[1].texto = "# Outro Concurso | prova: 2027-06-01 | escolhas: Língua=Inglês\n@ Inglês :: 3 | escolha: Língua\n+ Leitura :: 3\n@ Espanhol :: 3 | escolha: Língua\n+ Leitura :: 3\n@ Direito :: 4\n+ Atos :: 3"; });
    const x = await eac.executar("edital.ajustar", { edital: "b", pesos: [{ disciplina: "Inglês", vale: "5" }], fonte: FONTE });
    const r = await api.estAceitar(x.ids || []);
    ok(r.itens === 1 && /@ Inglês :: 5 \| escolha: Língua/.test(salvo("b").texto), "E3: mudar o peso tirou a escolha da optativa: " + JSON.stringify(x) + salvo("b").texto);
  }

  /* E6 E8 */
  {
    const { eac, tx, api } = preparar();
    const pede = (a) => eac.executar("edital.ajustar", Object.assign({ fonte: FONTE }, a));
    const ruim = async (a, re, nome) => { const r = await pede(a); ok(!r.ok && re.test(r.mensagem), "E6: " + nome + ": " + JSON.stringify(r)); };
    await ruim({ pesos: [{ disciplina: "Astronomia", vale: "10p" }] }, /Astronomia/, "disciplina que não existe");
    await ruim({ pesos: [{ disciplina: "Português", vale: "3" }] }, /Português/, "medida misturada");
    await ruim({ pesos: [{ disciplina: "Português", vale: "10q" }] }, /mesma medida/, "pontos com questões");
    await ruim({ pesos: [{ disciplina: "Português", vale: "muito" }] }, /muito/, "valor sem sentido");
    await ruim({ discursiva: { minimo: "50%" } }, /quanto a discursiva vale/, "discursiva pela metade");
    await ruim({ discursiva: Object.assign({}, DISC, { pontos: "60" }) }, /pontos precisa ser number/, "tipo errado dentro do objeto");
    await ruim({ ficha: { salrio: "1" } }, /salrio/, "campo da ficha com nome errado");
    await ruim({ ficha: { edital: "javascript:alert(1)" } }, /http/, "endereço que não é http");
    await ruim({ ficha: { inscricoes: "amanhã" } }, /amanhã/, "data sem sentido");
    await ruim({ ficha: { zerar: "talvez" } }, /talvez/, "regra do zero que não é sim nem não");
    await ruim({}, /nenhum dado/, "pedido vazio");
    await ruim({ ficha: { salario: "24113,71", vagas: "30" } }, /já tem/, "E8, o mesmo dado escrito de outro jeito");
    ok(tx() === A && !api.estPendentes().length, "E6: pedido recusado deixou rastro");
    const av = await eac.simular("edital.ajustar", { discursiva: Object.assign({ objetiva: 220 }, DISC), fonte: FONTE });
    ok(/220/.test(av.previa.propostas[0].itens[0].alertas.join()) && /58/.test(av.previa.propostas[0].itens[0].alertas.join()), "E6: a objetiva que não bate com a soma devia alertar: " + JSON.stringify(av));
    ok(api.gcMesmoDado("salario", "R$ 25.270", "25270") && !api.gcMesmoDado("salario", "R$ 25.270,10", "25270") && api.gcMesmoDado("inscricoes", "04/02/2027", "2027-02-04") && !api.gcMesmoDado("salario", "até R$ 9 mil", "R$ 9.000"), "E8: a comparação de valores errou");
  }

  /* E7 */
  {
    const { eac, api, tx, salvo } = preparar();
    const x = await eac.executar("edital.ajustar", { edital: "b", ficha: { banca: "FCC" }, fonte: FONTE });
    await api.estAceitar(x.ids);
    ok(/# ficha \| banca: FCC/.test(salvo("b").texto) && tx() === A && salvo("a").texto === A, "E7: o edital fechado não recebeu, ou o aberto mudou");
    await api.estAcaoDesfazer(x.ids[0]);
    ok(salvo("b").texto === B, "E7: desfazer não devolveu o edital fechado");
  }

  /* E9 */
  {
    const { api, el, tx, eac } = preparar();
    const pub = A.replace("R$ 24.113,71", "R$ 22.921,71").replace("cargo: Auditor", "cargo: AUDITOR");
    api.vrAbrir();
    el("vrTexto").value = pub;
    api.vrConferir();
    ok(/24\.113,71/.test(el("vrAviso").textContent) && /para conferir/.test(el("vrAviso").textContent), "E9: a conferência não diz que a diferença vai ao painel: " + el("vrAviso").textContent);
    const fim = api.vrAplicar();
    for (let i = 0; i < 40; i++) { await new Promise((r) => setImmediate(r)); if (el("uiModal") && el("uiModal").open) { api._uiFechar(true); } }
    await fim;
    const P = api.estPendentes();
    ok(P.length === 1 && P[0].itens.length === 1 && P[0].itens[0].k === "ficha.salario" && /24\.113,71/.test(tx()), "E9: a diferença não foi ao painel: " + JSON.stringify(P));
    const d = api.vrDesfazer(async () => true);
    for (let i = 0; i < 20; i++) { await new Promise((r) => setImmediate(r)); if (el("uiModal") && el("uiModal").open) api._uiFechar(true); }
    await d;
    ok(tx() === A && !api.estPendentes().length, "E9: desfazer a virada deixou a proposta esperando");
  }

  /* E10 */
  {
    const { api } = preparar();
    const pr = api.vrPrompt(A, "EDITAL X");
    ok(/# discursiva \| pontos: 40/.test(pr), "E10: o pedido da virada não pede o formato da discursiva");
    const n = (pr.match(/(?:^|\n)(\d+)\. /g) || []).map((x) => Number(x.trim().replace(".", "")));
    ok(n.every((x, i) => i === 0 || x === n[i - 1] + 1), "E10: as regras do pedido saíram fora da ordem: " + n);
    const sem = (x, d) => api.ledAssuntosNoTexto(x, d).map((y) => y.canon).join();
    ok(sem("Processo administrativo", "Administração Geral e Pública") === "" && sem("Processo administrativo", "Direito Administrativo") === "Lei 9.784/1999"
      && sem("Processo administrativo", "Administração Pública e Direito Administrativo") === "Lei 9.784/1999" && sem("Licitações", "Administração Pública") === "Lei 14.133/2021" && sem("Processo administrativo") === "Lei 9.784/1999", "E10: a Lei 9.784 caiu na disciplina errada");
  }
  return falhas;
}
module.exports = { testes };
