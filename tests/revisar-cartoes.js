/* =====================================================================
 * REVISAR CARTÕES COM A IA (19.329.0) — docs/revisar-cartoes.js
 *
 * O QUE PRECISA SER VERDADE:
 *  R1. O app acha sozinho e na ordem do estrago: marcado como errado, diferente da lei, marcado, errado muitas vezes, fraco.
 *      O cartão bom fica de fora; a lei que muda na biblioteca muda o resultado.
 *  R2. A sugestão aparece em "Pedir à IA" e no menu do agente, com a conta por motivo; pedida, some.
 *  R3. O agente recebe cada cartão com o motivo, a anotação da pessoa e o texto da lei; simular não muda nada.
 *  R4. A pessoa vê por que o cartão foi mexido. Aceitar tira a marca e devolve o cartão à agenda; desfazer põe a marca de volta.
 *  R5. Recusado, ou sem proposta, duas vezes: para de ser oferecido. Marca nova traz de volta.
 *  R6. Em linguagem natural: "melhore os cartões de X" revê; "cartões para revisar X" cria; pergunta continua pergunta.
 *      X é procurado em tudo o que está guardado (tópico ou disciplina), não só no edital aberto; não achado, o app diz.
 *  R7. O registro não leva o texto dos cartões nem a anotação.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

const EDITAL = ["# Concurso Teste | prova: 2027-03-14 | horas: 20", "@ Direito Financeiro :: 5q", "+ Dívida pública :: 2", "+ Orçamento público :: 2"].join("\n");
const K = "direito financeiro›dívida pública", K2 = "direito financeiro›orçamento público";
const LEI = ["Art. 1º Esta Lei estabelece normas de gestão das finanças municipais.",
  "Art. 2º O limite da dívida consolidada será fixado pelo Senado Federal, por proposta do Presidente da República.",
  "Art. 3º Esta Lei entra em vigor na data de sua publicação."].join("\n");
const TAIL = " A regra protege o equilíbrio das contas e vale para todos os entes, sem distinção de porte ou de receita.";
const cartao = (f, v, m) => f + " :: " + v + TAIL + "\n" + (m || "+ Saiba mais — o controle cabe ao tribunal de contas.");
const BOM = cartao("Quem controla as contas do Município?", "O Poder Legislativo, com o auxílio do tribunal de contas.");
const ERRADO = cartao("Quem pode emitir títulos da dívida?", "Só o Estado, em qualquer caso e sem limite.");
const CONFUSO = cartao("Qual o conceito de dívida fundada?", "A de prazo maior que doze meses, para equilíbrio ou obras.");
const ERRA = cartao("O que integra a dívida consolidada?", "Os precatórios não pagos no exercício em que foram incluídos.");
const VELHA = cartao("Quem fixa o teto do endividamento?", "Órgão do Legislativo (art. 2º da Lei 9.999/2001).", "+ Literalidade — “O limite da dívida consolidada será fixado pelo Congresso Nacional, por proposta do Presidente da República.”");
const NOVA = VELHA.replace("Congresso Nacional", "Senado Federal");
const FRACO = "O que é dívida flutuante? :: A de curto prazo.";

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const preparar = async (cartoes, outros) => {
    const ws = [];
    class W { constructor() { this.idas = []; ws.push(this); } send(x) { this.idas.push(JSON.parse(x)); } close() {} }
    const r = rodar({ WebSocket: W, setTimeout: () => 1, lojaInicial: { eac_editais: JSON.stringify([{ id: "ed1", nome: "Concurso Teste", texto: EDITAL, progresso: {} }]), eac_edital_atual: "ed1" } });
    const { api } = r, el = (id) => r.doc.getElementById(id);
    let copias = [];
    api.bkAntesLojaDefinir({ ler: async () => copias, gravar: async (l) => { copias = l; } });
    const fila = { lista: [], ler: async () => JSON.parse(JSON.stringify(fila.lista)), gravar: async (l) => { fila.lista = JSON.parse(JSON.stringify(l)); } };
    api.estLojaDefinir(fila);
    api.matIniciar(); api.edIniciar(); api.hubIniciar(); api.masIniciar(); api.pmIniciar(); api.cncIniciar(); api.piaIniciar(); api.pdIniciar();
    await api.estIniciar();
    api.leiGuardar({ id: "l9", nome: "Lei 9.999/2001", texto: LEI, topicos: [K] });
    api.cqGravar(K, cartoes.join("\n"), { disciplina: "Direito Financeiro", topico: "Dívida pública" });
    if (outros) api.cqGravar(K2, outros.join("\n"), { disciplina: "Direito Financeiro", topico: "Orçamento público" });
    api.pmLigar(true);
    const w = ws[ws.length - 1];
    let seq = 0;
    w.onopen(); w.onmessage({ data: JSON.stringify({ t: "ola", versao: "19.326.0", conversas: [{ id: "c1", nome: "Claude Code", pasta: "", versao: "19.326.0" }] }) });
    const pede = async (nome, args, simular) => {
      const id = "q" + (++seq);
      w.onmessage({ data: JSON.stringify({ t: "executar", id, nome, args: args || {}, conversa: "c1", simular: !!simular }) });
      for (let i = 0; i < 2000; i++) { const x = w.idas.find((y) => y.t === "resposta" && y.id === id); if (x) return x.resposta; await new Promise((s) => setImmediate(s)); }
      throw new Error("sem resposta: " + nome);
    };
    const nota = (re) => api.estNotas().find((n) => re.test(n.card.front));
    const grupos = async (ch) => { await api.rvcPreparar(); return api.rvcLista(ch).map((x) => x.m.grupo).join(); };
    const lista = () => el("estLista").textContent, log = () => api.registroAtual().map((x) => JSON.stringify(x)).join("\n");
    return { r, api, el, pede, nota, grupos, lista, log, janela: r.janela };
  };
  const TODOS = [BOM, FRACO, ERRA, CONFUSO, VELHA, ERRADO];
  /* as marcas e os erros da pessoa */
  const marcar = ({ api, nota, janela }) => {
    api.cavMarcar(nota(/emitir títulos/), ["errado"], "segredo: a União também emite");
    api.cavMarcar(nota(/dívida fundada/), ["confuso"]);
    const regs = {}; api.estcIdsDoCard(nota(/integra a dívida/).card).forEach((id) => { regs[id] = { l: 9 }; });
    janela.localStorage.setItem("eac_cartao_estudo", JSON.stringify(regs));
  };

  /* ---- R1 ---- */
  {
    const c = await preparar(TODOS, [cartao("O que é o orçamento?", "A lei que estima a receita e fixa a despesa."), "O que é LOA? :: Lei anual."]), { api, grupos, nota } = c;
    marcar(c);
    ok(api.rvcLista().map((x) => x.m.grupo).indexOf("lei") < 0, "R1a a lei apareceu antes de comparar: o teste não prova a espera");
    ok(await grupos() === "errado,lei,marcado,erra,fraco,fraco", "R1b a ordem: " + await grupos());
    ok(!api.rvcLista().some((x) => /controla as contas|O que é o orçamento/.test(x.n.card.front)), "R1c o cartão bom entrou");
    ok(await grupos([K2]) === "fraco", "R1d só do tópico: " + await grupos([K2]));
    ok(api.rvcContaTxt(api.rvcConta(api.rvcLista())) === "1 marcado como errado · 1 diferente da lei · 1 marcado por você · 1 que você erra muito · 2 fracos", "R1e a conta: " + api.rvcContaTxt(api.rvcConta(api.rvcLista())));
    api.leiGuardar({ id: "l9", nome: "Lei 9.999/2001", texto: LEI.replace("Senado Federal", "Congresso Nacional"), topicos: [K] });
    ok(!api.rvcLista().some((x) => x.m.grupo === "lei"), "R1i a lista usou a comparação de antes de a lei mudar");
    ok(!/lei/.test(await grupos()), "R1f a lei mudou e o app usou a comparação velha: " + await grupos());
    ok(await api.rvcPreparar() === 0, "R1g comparou de novo o que não mudou");
    ok(nota(/teto do endividamento/), "R1h preparo");
  }

  /* ---- R2 ---- */
  {
    const c = await preparar(TODOS), { api, el, pede } = c;
    marcar(c); await api.rvcPreparar();
    const s = api.pdSugestoes().find((x) => x.cod === "revisar");
    ok(s && s.rot === "Revisar 5 cartões que precisam de atenção", "R2a a sugestão: " + JSON.stringify(s));
    const m = await pede("menu.ver");
    ok(/Revisar 5 cartões que precisam de atenção/.test(m.resultado.texto) && m.resultado.opcoes.some((o) => o.ferramenta === "pedidos_criar" && o.dados.sugestao === "revisar"), "R2b o menu: " + JSON.stringify(m).slice(0, 500));
    const l = await pede("pedidos.listar");
    ok(l.resultado.sugestoes.some((x) => x.codigo === "revisar"), "R2c o agente não vê a sugestão");
    /* sem ninguém perguntar: a consulta que o agente faz ao chegar já diz */
    const er = await pede("estado.resumo");
    ok(er.ok && er.resultado.cartoesParaRevisar.total === 5 && er.resultado.cartoesParaRevisar.motivos.errado === 1 && er.resultado.cartoesParaRevisar.motivos.lei === 1 && er.resultado.resumo, "R2j o resumo do estado: " + JSON.stringify(er).slice(0, 300));
    const cl = await pede("cartoes.listar", { busca: "emitir" }), cb = await pede("cartoes.listar", { busca: "controla as contas" });
    ok(cl.resultado.cartoes[0].marca.motivos.join() === "errado" && /União também/.test(cl.resultado.cartoes[0].marca.observacao) && !("marca" in cb.resultado.cartoes[0]), "R2k a marca na lista: " + JSON.stringify(cl).slice(0, 400));
    await api.pdAbrir();
    const i = api.pdSugestoes().findIndex((x) => x.cod === "revisar");
    el("btnPdSug_" + i).onclick();
    ok(api.pdLer().length === 1 && api.pdLer()[0].tipo === "revisar" && /1 marcado como errado · 1 diferente da lei/.test(el("pdLista").textContent), "R2d o pedido na fila: " + el("pdLista").textContent);
    ok(!api.pdSugestoes().some((x) => x.cod === "revisar"), "R2e pedida, a sugestão continua");
    /* só o cartão com a lei errada: sem esperar a comparação, o menu não o mostraria */
    const so = await preparar([BOM, VELHA]), ms = await so.pede("menu.ver");
    ok(/Revisar 1 cartão que precisa/.test(ms.resultado.texto), "R2i o menu não esperou a comparação: " + ms.resultado.texto);
    const re = await (await preparar([BOM, VELHA])).pede("estado.resumo");
    ok(re.resultado.cartoesParaRevisar.motivos.lei === 1, "R2m o resumo do estado não esperou a comparação: " + JSON.stringify(re.resultado.cartoesParaRevisar));
    const v = await preparar([BOM]);
    await v.api.rvcPreparar();
    ok(!v.api.pdSugestoes().some((x) => x.cod === "revisar") && v.api.pdAdicionar({ tipo: "revisar", texto: "x" }).nada && !v.api.pdLer().length, "R2f ofereceu sem ter o que rever");
    const n = await v.pede("pedidos.criar", { texto: "revise meus cartões" });
    ok(n.ok && n.resultado.criado === false && /não achou cartão/.test(n.resultado.mensagem), "R2g ao agente: " + JSON.stringify(n));
    /* o lote é limitado */
    const g = await preparar(Array.from({ length: 22 }, (_, k) => "Pergunta número " + k + "? :: Curta " + k + "."));
    ok(g.api.rvcLista().length === 22 && g.api.rvcEscolher({}).length === 15 && /Revisar 15 /.test(g.api.pdSugestoes().find((x) => x.cod === "revisar").rot), "R2h o lote: " + g.api.rvcEscolher({}).length);
    /* de lote em lote: terminado um, o agente sabe quantos faltam (o que espera em Para conferir não conta) e oferece o próximo */
    const gp = (await g.pede("pedidos.criar", { sugestao: "revisar" })).resultado;
    await g.pede("cartoes.editar", { edicoes: gp.cartoes.map((x) => ({ id: x.id, texto: cartao(x.texto.split(" :: ")[0], "Resposta inteira.") })) });
    const gf = (await g.pede("pedidos.concluir", { pedido: gp.pedido.id, resposta: "feito" })).resultado;
    ok(gf.aindaParaRever === 7 && /Ainda há 7 cartões para revisar/.test(gf.mensagem) && gf.continuar === false, "R2n o próximo lote: " + JSON.stringify(gf));
  }

  /* ---- R3, R4 ---- */
  {
    const c = await preparar(TODOS), { api, el, pede, nota, lista, log, grupos } = c;
    marcar(c);
    ok(api.cavForaDaAgenda(nota(/emitir títulos/)), "R4a preparo: o errado estava na agenda");
    const sim = await pede("pedidos.criar", { sugestao: "revisar" }, true);
    ok(sim.ok && !api.pdLer().length, "R3a simular criou o pedido: " + JSON.stringify(sim).slice(0, 300));
    const p = (await pede("pedidos.criar", { sugestao: "revisar" })).resultado, C = p.cartoes || [];
    ok(C.length === 5 && /cartoes_editar/.test(p.comoFazer) && !p.topicos.length, "R3b o pacote: " + JSON.stringify(p).slice(0, 600));
    ok(/marcou este cartão no estudo: errado/.test(C[0].porque.join(" ")) && /a União também emite/.test(C[0].porque.join(" ")) && !C[0].lei, "R3c o motivo e a anotação: " + JSON.stringify(C[0]));
    ok(/Senado Federal/.test(C[1].lei.texto) && C[1].lei.artigo === "2" && /Congresso Nacional/i.test(C[1].porque.join(" ")) && /Congresso Nacional/.test(C[1].texto), "R3d a lei ao lado: " + JSON.stringify(C[1]));
    ok(/já errou este cartão 9 vezes/.test(C[3].porque.join(" ")) && /ajuda pouco/.test(C[4].porque.join(" ")), "R3e os outros motivos: " + JSON.stringify(C.slice(3)));
    const e = await pede("cartoes.editar", { edicoes: [{ id: C[0].id, texto: ERRADO.replace("Quem pode emitir títulos da dívida?", "Quais entes podem emitir títulos da dívida?").replace("Só o Estado, em qualquer caso e sem limite.", "A União, os Estados e os Municípios, nos limites do Senado.") }, { id: C[1].id, texto: NOVA }], motivo: "m", fonte: "f" });
    ok(e.ok && e.ids.length === 1, "R4b a proposta: " + JSON.stringify(e).slice(0, 400));
    const pr = api.estListaVer().find((x) => x.id === e.ids[0]);
    ok(pr.itens[0].rv[0].c === "marca" && pr.itens[1].rv[0].c === "lei_difere" && !pr.itens[1].avisos.length, "R4c o motivo no item: " + JSON.stringify(pr.itens.map((x) => [x.rv, x.avisos])));
    ok(await grupos() === "marcado,erra,fraco", "R4d o que espera em Para conferir foi oferecido de novo: " + await grupos());
    await api.estAbrir(); api.estAbrirProp(pr.id);
    ok(/Motivo da revisão: você marcou o cartão \(errado\)/.test(lista()) && /o texto não batia com o art\. 2º \(Lei 9\.999\/2001\)/.test(lista()), "R4e o motivo na tela: " + lista().slice(0, 900));
    /* a volta: o mesmo pedido entrega só o que falta */
    const v = (await pede("pedidos.proximo")).resultado;
    ok(v.continuacao && v.cartoes.length === 3 && !v.cartoes.some((x) => x.id === C[0].id), "R3f a volta: " + JSON.stringify(v.cartoes.map((x) => x.texto.slice(0, 30))));
    await api.estAceitar([pr.id]);
    const novo = nota(/Quais entes podem/);
    ok(novo && !api.cavForaDaAgenda(novo) && !Object.keys(JSON.parse(c.janela.localStorage.getItem("eac_cartao_avaliacao"))).some((k) => /emitir/.test(k)), "R4f a marca ficou depois do aceite");
    ok(api.cavDe(nota(/dívida fundada/)), "R4g o aceite tirou a marca de outro cartão");
    const d = await api.estDesfazer(pr.id);
    ok(d.ok && api.cavForaDaAgenda(nota(/Quem pode emitir/)) && /a União também emite/.test(api.cavDe(nota(/Quem pode emitir/)).obs), "R4h desfazer não devolveu a marca: " + JSON.stringify(d));
    await api.estAceitar([pr.id], { [pr.id]: pr.itens.map((x) => x.k) });
    ok(await grupos() === "marcado,erra,fraco", "R4i o corrigido voltou à fila: " + await grupos());
    /* R7 */
    ok(/"REVISAR"/.test(log()) && !/segredo|União também/.test(log()), "R7 o registro levou a anotação ou não tem nada");
    ok(!/undefined|\{[a-z]\}/.test(lista() + JSON.stringify(p)), "R4j texto sem preencher");
  }
  /* o fraco reescrito que continua fraco: a tela não diz que melhorou */
  {
    const { api, pede, nota, lista } = await preparar([FRACO]);
    const e = await pede("cartoes.editar", { edicoes: [{ id: nota(/flutuante/).id, texto: "O que é dívida flutuante? :: A de curtíssimo prazo." }] });
    await api.estAbrir(); api.estAbrirProp(e.ids[0]);
    ok(/estava fraco, e continua/.test(lista()), "R4k: " + lista().slice(0, 500));
  }

  /* etiquetas gravadas em dobro por versão antiga: a reescrita deixa uma de cada, sem alerta falso; reenviar igual não é mudança */
  {
    const tg = "disc_Direito_Financeiro top_Financas_Publicas_na_Constituicao_Federal concurso_TCE_PE_Auditor_de_Controle_Externo_Contas_Publicas de_questao", dobro = tg + " " + tg;
    const velho = "O que é dívida mobiliária? :: A de títulos. :: " + dobro + "\n+ Saiba mais — inclui os do Banco Central.";
    const { api, pede, nota } = await preparar([velho]), n = nota(/mobiliária/);
    ok((n.card.issues || []).length === 1, "R4l preparo: o cartão em dobro já não dispara o alerta");
    const e = await pede("cartoes.editar", { edicoes: [{ id: n.id, texto: velho.replace("A de títulos.", "A representada por títulos emitidos pela União, inclusive os do Banco Central, pelos Estados e pelos Municípios.") }] });
    const it = api.estListaVer().find((x) => x.id === e.ids[0]).itens[0];
    ok(!it.avisos.length && it.marcado && it.depois.split("de_questao").length === 2 && it.depois.indexOf(tg) > 0 && /Banco Central, pelos Estados/.test(it.depois), "R4m as etiquetas em dobro: " + JSON.stringify([it.avisos, it.depois]));
    /* dividido em dois: o que veio sem etiquetas herda as do original, uma de cada */
    const dois = await pede("cartoes.editar", { edicoes: [{ id: n.id, texto: velho.replace("A de títulos.", "A que o ente representa por títulos.") + "\nQuem emite títulos da dívida mobiliária? :: A União, os Estados e os Municípios." }] });
    const d2 = api.estListaVer().find((x) => x.id === dois.ids[0]).itens[0].depois.split("\n").filter((l) => / :: /.test(l));
    ok(d2.length === 2 && d2.every((l) => l.split("de_questao").length === 2 && l.split("disc_Direito_Financeiro").length === 2), "R4o o cartão dividido: " + JSON.stringify(d2));
    const igual = await pede("cartoes.editar", { edicoes: [{ id: n.id, texto: velho }] });
    ok(!igual.ok, "R4n o mesmo texto virou proposta: " + JSON.stringify(igual).slice(0, 200));
  }

  /* ---- R5 ---- */
  {
    const { api, pede, nota, grupos } = await preparar([BOM, VELHA]);
    const tentar = async (n) => { const e = await pede("cartoes.editar", { edicoes: [{ id: nota(/teto do endividamento/).id, texto: NOVA.replace("Órgão do Legislativo", "O Senado, versão " + n) }] }); return e.ids[0]; };
    ok(await grupos() === "lei", "R5a preparo");
    const a = await tentar(1); await api.estRecusar([a]);
    await api.estVoltar(a); await api.estRecusar([a]);
    ok(await grupos() === "lei", "R5b uma recusa só já tirou o cartão com a lei errada: " + await grupos());
    await api.estRecusar([await tentar(2)]);
    ok(await grupos() === "", "R5c duas recusas e continua: " + await grupos());
    await new Promise((s) => { const t0 = Date.now(); (function f() { if (Date.now() > t0 + 3) s(); else setImmediate(f); })(); });
    api.cavMarcar(nota(/teto do endividamento/), ["errado"]);
    ok(await grupos() === "errado", "R5e a marca nova não trouxe de volta: " + await grupos());
    /* o agente concluiu sem propor nada */
    const o = await preparar([FRACO]);
    for (let i = 0; i < 2; i++) { const p = (await o.pede("pedidos.criar", { sugestao: "revisar" })).resultado; ok(p.cartoes && p.cartoes.length === 1, "R5f a " + (i + 1) + "ª vez: " + JSON.stringify(p).slice(0, 300)); const f = await o.pede("pedidos.concluir", { pedido: p.pedido.id, resposta: "sem fonte" }); ok(/Nenhuma proposta/.test(f.resultado.aviso || ""), "R5g o aviso de nada veio"); if (i) ok(f.resultado.aindaParaRever === 0 && !/Ainda há/.test(f.resultado.mensagem), "R5i ofereceu o que não há: " + JSON.stringify(f.resultado)); }
    ok(await o.grupos() === "", "R5h sem proposta duas vezes e continua");
  }

  /* ---- R6 ---- */
  {
    const c = await preparar(TODOS), { api, pede, el } = c, T = api.piaTopicos("ed1");
    const casos = [["melhore os cartões de dívida pública", "revisar:Dívida pública"], ["Revise meus cartões", "revisar:"], ["corrija os cartões errados", "revisar:"], ["Faça uma revisão dos meus cartões", "revisar:"],
      ["meus cartões fracos de dívida pública", "revisar:Dívida pública"], ["faça cartões para revisar dívida pública", "topicos:Dívida pública"], ["faça 5 cartões de dívida pública dos pontos fracos", "topicos:Dívida pública"],
      ["quantos cartões devo revisar hoje?", "livre:"], ["preciso revisar cartões hoje?", "livre:"], ["revise o resumo e faça cartões de dívida pública", "topicos:Dívida pública"], ["improve my weak cards", "revisar:"]];
    casos.forEach(([s, q]) => { const x = api.pdEntender(s, T), v = x.tipo + ":" + (x.achados[0] ? x.achados[0].topico : ""); ok(v === q, "R6 \"" + s + "\" → " + v + " (esperado " + q + ")"); });
    const p = (await pede("pedidos.criar", { texto: "melhore os cartões de orçamento público" })).resultado;
    ok(p.criado === false, "R6b reviu cartão de outro tópico: " + JSON.stringify(p).slice(0, 300));
    await api.pdAbrir();
    el("pdTexto").value = "corrija meus cartões"; api.pdEntendi();
    ok(/O app escolhe os mais graves/.test(el("pdEntendi").textContent), "R6c a tela: " + el("pdEntendi").textContent);
    await api.pdAdd();
    ok(api.pdLer().length === 1 && api.pdLer()[0].tipo === "revisar", "R6d pelo texto: " + JSON.stringify(api.pdLer()));
    el("pdTexto").value = "melhore os cartões de orçamento público"; api.pdEntendi(); await api.pdAdd();
    ok(api.pdLer().length === 1 && /Nada a revisar em “Orçamento público”/.test(el("pdMsg").textContent), "R6e sem o que rever: " + el("pdMsg").textContent);
  }
  /* o assunto pedido, em cartões de outros editais */
  {
    const c = await preparar(TODOS, ["O que é LOA? :: Lei anual."]), { api, pede, el } = c;
    const poe = (d, tp, L) => api.cqGravar((d + "›" + tp).toLowerCase(), L.join("\n"), { disciplina: d, topico: tp }), curto = (s, n) => Array.from({ length: n }, (_, k) => "O que diz " + s + " no ponto " + (k + 1) + "? :: Curta " + (k + 1) + ".");
    poe("Sistema Tributário Brasileiro", "Código Tributário Municipal", curto("o código", 3));
    poe("Sistema Tributário Brasileiro", "Crédito tributário", [cartao("O que constitui o crédito?", "O lançamento, atividade privativa da autoridade administrativa.")]);
    poe("Sistema Tributário Brasileiro", "Suspensão e extinção do crédito tributário", curto("a suspensão", 2));
    poe("Finanças do Estado", "Lei Federal nº 4.320/1964", curto("a lei", 1));
    poe("Direito Administrativo", "Atos Administrativos", [cartao("O que é ato administrativo?", "Declaração unilateral do Estado, no exercício de função administrativa.")]);
    poe("Noções de Direito Administrativo", "Atos administrativos", curto("o ato", 4));
    poe("Direito Penal", "Prescrição", curto("a penal", 1)); poe("Direito Civil", "Prescrição", curto("a civil", 2));
    poe("Finanças do Estado", "Receita pública", curto("a receita", 1)); poe("Finanças do Estado", "Receita pública orçamentária", curto("a orçamentária", 3));
    await api.rvcPreparar();
    const T = api.piaTopicos("ed1"), e = (s) => { const x = api.pdEntender(s, T), a = x.achados[0]; return x.tipo + ":" + (a ? a.disciplina + "›" + a.topico + "=" + a.rever : x.semAchar ? "não achei" : ""); };
    [["melhore os cartões de código tributário municipal", "Sistema Tributário Brasileiro›Código Tributário Municipal=3"], ["Melhore meus cartões de direito tributário", "Sistema Tributário Brasileiro›=5"],
      ["reveja os cartões de Direito Financeiro", "Direito Financeiro›=3"], ["corrija os cartões da lei 4320", "Finanças do Estado›Lei Federal nº 4.320/1964=1"], ["corrija os cartões da Lei nº 4.320", "Finanças do Estado›Lei Federal nº 4.320/1964=1"],
      ["revise os cartões de crédito tributário", "Sistema Tributário Brasileiro›Suspensão e extinção do crédito tributário=2"], ["melhore os cartões de atos administrativos", "Noções de Direito Administrativo›Atos administrativos=4"],
      ["melhore os cartões de ato administrativo", "Noções de Direito Administrativo›Atos administrativos=4"], ["revise os cartões de prescrição de direito penal", "Direito Penal›Prescrição=1"], ["revise os cartões de receita pública", "Finanças do Estado›Receita pública=1"], ["revise os cartões de direito previdenciário", "não achei"], ["revise os cartões que precisam de atenção", ""], ["corrija os 10 piores cartões", ""]]
      .forEach(([s, q]) => ok(e(s) === "revisar:" + q, "R6f \"" + s + "\" → " + e(s) + " (esperado " + q + ")"));
    /* o lote vem só dali: o tópico, e a disciplina inteira */
    const um = (await pede("pedidos.criar", { texto: "melhore os cartões de código tributário municipal" })).resultado;
    ok(um.criado && um.cartoes.length === 3 && um.cartoes.every((x) => x.topico === "Código Tributário Municipal"), "R6g o tópico de outro edital: " + JSON.stringify(um).slice(0, 400));
    await pede("pedidos.concluir", { pedido: um.pedido.id, resposta: "nada" });
    const dois = (await pede("pedidos.criar", { texto: "revise os cartões", topicos: [{ disciplina: "Sistema Tributário Brasileiro", topico: "" }] })).resultado;
    ok(dois.criado && dois.cartoes.length === 5 && dois.cartoes.every((x) => x.disciplina === "Sistema Tributário Brasileiro"), "R6h a disciplina toda: " + JSON.stringify(dois).slice(0, 400));
    await pede("pedidos.concluir", { pedido: dois.pedido.id, resposta: "nada" });
    const falta = await pede("pedidos.criar", { texto: "faça 5 cartões", topicos: [{ disciplina: "Sistema Tributário Brasileiro" }] });
    ok(!falta.ok && /falta o argumento: topico/.test(falta.mensagem), "R6p criar sem tópico: " + JSON.stringify(falta).slice(0, 300));
    /* não achou: o agente não recebe os de outro assunto, e sim onde há o que rever */
    const antes = api.pdLer().length, tr = (await pede("pedidos.criar", { texto: "revise os cartões de direito previdenciário" })).resultado;
    ok(tr.criado === false && !tr.cartoes && api.pdLer().length === antes && /não achou esse assunto/.test(tr.mensagem) && tr.temParaRever.some((x) => x.topico === "Atos administrativos" && x.cartoes === 4) && !tr.temParaRever.some((x) => x.topico === "Crédito tributário"), "R6i o assunto que não existe: " + JSON.stringify(tr).slice(0, 500));
    const cr = (await pede("pedidos.criar", { texto: "revise os cartões", topicos: [{ disciplina: "Sistema Tributário Brasileiro", topico: "Crédito tributário" }] })).resultado;
    ok(cr.criado === false && cr.procurei.join() === "Crédito tributário" && cr.temParaRever.length, "R6j nada ali: " + JSON.stringify(cr).slice(0, 300));
    /* o agente que diz "entregar cartões" num pedido de melhora não cria outros */
    const tipo = async (entregar) => (await pede("pedidos.criar", { texto: "melhore os cartões de atos administrativos", entregar }, true)).resultado.entendi.tipo;
    ok(await tipo(["cartoes"]) === "revisar" && await tipo(["resumo"]) !== "revisar", "R6q entregar mudou o pedido: " + await tipo(["cartoes"]) + ", " + await tipo(["resumo"]));
    /* a tela: a escolha com a conta, e o que vai para a fila */
    await api.pdAbrir();
    const diz = (s) => { el("pdTexto").value = s; api.pdEntendi(); return el("pdEntendi").textContent; };
    ok(/Atos administrativos · Noções de Direito Administrativo · 4 a revisar/.test(diz("melhore os cartões de atos administrativos")) && /Atos Administrativos · Direito Administrativo · nada a revisar/.test(el("pdEntendi").textContent) && /Todos os meus cartões/.test(el("pdEntendi").textContent), "R6k a escolha: " + el("pdEntendi").textContent);
    ok(/Direito Financeiro · a disciplina toda · 3 a revisar/.test(diz("melhore os cartões de direito financeiro")), "R6l a disciplina: " + el("pdEntendi").textContent);
    ok(/Não achei esse assunto/.test(diz("revise os cartões de direito previdenciário")), "R6m não achou: " + el("pdEntendi").textContent);
    diz("melhore os cartões de atos administrativos"); await api.pdAdd();
    const p = api.pdLer().pop();
    ok(p.alvos.length === 1 && p.alvos[0].disciplina === "Noções de Direito Administrativo" && /Atos administrativos · 4 fracos/.test(el("pdLista").textContent), "R6n na fila: " + JSON.stringify(p.alvos) + el("pdLista").textContent);
    ok(!/undefined|\{[a-z]\}/.test(el("pdLista").textContent + el("pdEntendi").textContent + JSON.stringify(tr)), "R6o texto sem preencher");
  }
  /* sem edital nenhum, os cartões continuam a precisar de revisão */
  {
    const c = await preparar([FRACO]);
    c.api.editaisLista().length = 0;
    await c.api.rvcPreparar();
    ok(c.api.pdSugestoes().map((x) => x.cod).join() === "revisar", "R2l sem edital: " + JSON.stringify(c.api.pdSugestoes()));
  }
  return falhas;
}
module.exports = { testes };
if (require.main === module) testes().then((f) => { console.log(f.length ? f.join("\n") : "ok"); process.exit(f.length ? 1 : 0); });
