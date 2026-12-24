/* =====================================================================
 * A CONFERÊNCIA AUTOMÁTICA DO MATERIAL (19.328.0)
 *
 * O QUE PRECISA SER VERDADE:
 *  1. Cartão fraco, artigo que não existe, texto da lei que não bate e questão malformada nascem desmarcados, com o motivo.
 *     O que está certo não recebe alerta; lei fora da biblioteca é "não conferido", nunca erro.
 *  2. A tela separa "Precisam de você" de "Prontos", mostra a lei ao lado do cartão e marca as palavras.
 *  3. A pessoa ajusta ou troca o artigo e o app confere de novo; o que ainda falta continua à vista.
 *  4. A correção pela IA só entra se melhorou e se é o mesmo assunto; sem o Gemini ligado, nada sai sozinho.
 *  5. "Preparar o tópico" grava o que está bom e manda o resto para "Para conferir"; desfazer tira os dois.
 *  6. O agente vê o defeito na simulação e na resposta, e só conserta a própria proposta.
 *  7. Incluir a lei que faltava confere de novo o que espera.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

const EDITAL = ["# Concurso Teste | prova: 2027-03-14 | horas: 20", "@ Direito Financeiro :: 5q", "+ Dívida pública :: 2", "+ Orçamento :: 2"].join("\n");
const DV = { disciplina: "Direito Financeiro", topico: "Dívida pública" }, K = "direito financeiro›dívida pública";
const LEI = ["Art. 1º Esta Lei estabelece normas de gestão das finanças municipais.",
  "Art. 2º O limite da dívida consolidada será fixado pelo Senado Federal, por proposta do Presidente da República.",
  "Art. 3º O ente que ultrapassar o limite da dívida deverá reconduzi-la ao limite até o término dos três quadrimestres subsequentes, reduzindo o excedente em pelo menos vinte e cinco por cento no primeiro.",
  "Art. 4º É vedada a operação de crédito entre uma instituição financeira estatal e o ente que a controle.",
  "Art. 5º Esta Lei entra em vigor na data de sua publicação."].join("\n");
const TAIL = " A regra protege o equilíbrio das contas e vale para todos os entes, sem distinção de porte ou de receita.";
const cartao = (f, v, m) => f + " :: " + v + TAIL + "\n" + (m || "+ Saiba mais — o controle cabe ao tribunal de contas.");
const BOM = cartao("Quem fixa o limite da dívida consolidada?", "O Senado Federal (art. 2º da Lei 9.999/2001).", "+ Literalidade — “O limite da dívida consolidada será fixado pelo Senado Federal, por proposta do Presidente da República.”");
const DIFERE = cartao("Qual autoridade propõe o teto do endividamento?", "Do Presidente da República (art. 2º da Lei 9.999/2001).", "+ Literalidade — “O limite da dívida consolidada será fixado pelo Congresso Nacional, por proposta do Presidente da República.”");
const NAOEX = cartao("Em quanto tempo o ente deve reconduzir a dívida ao limite?", "Nos três quadrimestres subsequentes, reduzindo o excedente em vinte e cinco por cento no primeiro (art. 45 da Lei 9.999/2001).");
const SEMLEI = cartao("Que norma do Senado trata do teto dos Municípios?", "A que fixa o múltiplo da receita (art. 3º da Lei 8.888/1999).");
const FRACO = "O que é dívida flutuante? :: A de curto prazo.";

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const achar = (no, f, out) => { out = out || []; if (f(no)) out.push(no); Array.from(no.children || []).forEach((x) => achar(x, f, out)); return out; };
  const preparar = async (o) => {
    const r = rodar(Object.assign({ lojaInicial: { eac_editais: JSON.stringify([{ id: "ed1", nome: "Concurso Teste", texto: EDITAL, progresso: {} }]), eac_edital_atual: "ed1" } }, o));
    const { api } = r;
    let copias = [];
    api.bkAntesLojaDefinir({ ler: async () => copias, gravar: async (l) => { copias = l; } });
    const fila = { lista: [], ler: async () => JSON.parse(JSON.stringify(fila.lista)), gravar: async (l) => { fila.lista = JSON.parse(JSON.stringify(l)); } };
    api.estLojaDefinir(fila);
    api.matIniciar(); api.qsUiIniciar(); api.edIniciar(); api.hubIniciar();
    await api.estIniciar();
    api.leiGuardar({ id: "l9", nome: "Lei 9.999/2001", texto: LEI, topicos: [K] });
    const eac = r.janela.eac, el = (x) => r.doc.getElementById(x), est = (id) => api.estListaVer().find((p) => p.id === id);
    const manda = (texto, mais) => eac.executar("material.anexarCartoes", Object.assign({ texto, agente: "Claude" }, DV, mais));
    const propor = async (L, mais) => { const x = await manda([].concat(L).join("\n"), mais); ok(x.ok && x.ids.length === 1, "preparo: " + JSON.stringify(x).slice(0, 400)); return est(x.ids[0]); };
    const lista = () => el("estLista").textContent;
    return Object.assign(r, { eac, el, est, manda, propor, lista, fila });
  };
  const cods = (it) => it.avisos.map((a) => a.c).join();

  /* 1 as regras, pela proposta */
  {
    const { propor, eac, api } = await preparar();
    const p = await propor([BOM, DIFERE, NAOEX, SEMLEI, FRACO]);
    ok(p.itens.length === 5, "1 preparo: " + p.itens.length);
    const [b, d, n, s, f] = p.itens;
    ok(!b.avisos.length && b.marcado && b.conf.igual && b.conf.ok[0].a === "2", "1a o certo: " + JSON.stringify([b.avisos, b.conf]));
    ok(cods(d) === "lei_difere" && !d.marcado && /Senado Federal/i.test(JSON.stringify(d.avisos[0])) && /Congresso Nacional/i.test(JSON.stringify(d.avisos[0])), "1b a troca de órgão: " + JSON.stringify(d.avisos));
    ok(cods(n) === "art_nao_existe" && !n.marcado && n.avisos[0].a === "45" && String(n.avisos[0].u) === "5" && n.avisos[0].s === "3", "1c o artigo que não existe, com a sugestão: " + JSON.stringify(n.avisos));
    ok(!s.avisos.length && s.marcado && s.conf.sem.length === 1 && /8\.888/.test(s.conf.sem[0]), "1d a lei fora da biblioteca virou erro: " + JSON.stringify([s.avisos, s.conf]));
    ok(cods(f) === "fraco" && !f.marcado, "1e o fraco: " + JSON.stringify(f.avisos));
    ok((api.registroAtual() || []).some((e) => e.tipo === "CONFERIR" && /5 item\(ns\) · 3 com aviso/.test(e.extra || "")), "1f sem registro");
    const x = await eac.executar("questoes.adicionar", Object.assign({ agente: "Claude", texto: "? CE :: FGV :: Excelente! Preparei esta: o limite da dívida é fixado pelo Senado.\n= C :: Art. 2º da Lei 9.999/2001.\n\n? CE :: FGV :: É vedado o crédito entre o banco estatal e o ente controlador.\n= C :: Art. 77 da Lei 9.999/2001." }, DV));
    const q = api.estListaVer().find((y) => y.id === x.ids[0]).itens;
    ok(cods(q[0]) === "q_defeito" && cods(q[1]) === "art_nao_existe", "1g as questões: " + JSON.stringify(q.map((y) => y.avisos)));
    const z = await eac.executar("resumo.escrever", Object.assign({ agente: "Claude", texto: "O prazo de recondução está no art. 88 da Lei 9.999/2001." }, DV));
    ok(cods(api.estListaVer().find((y) => y.id === z.ids[0]).itens[0]) === "art_nao_existe", "1h o resumo");
  }

  /* 2 a tela */
  {
    const { propor, api, el, lista } = await preparar();
    const p = await propor([BOM, DIFERE, NAOEX, SEMLEI]), [b, d, n] = p.itens.map((x) => x.k);
    await api.estAbrir();
    const L = el("estLista"), cls = (c) => achar(L, (x) => (" " + (x.className || "") + " ").indexOf(" " + c + " ") >= 0);
    ok(/O app conferiu 4 cartões/.test(lista()) && /✓ 2 prontos/.test(lista()) && /⚠ 2 precisam de você/.test(lista()) && /8\.888\/1999: a lei não está na sua biblioteca/.test(lista()) && el("btnCnfLei_" + p.id), "2a a faixa: " + lista().slice(0, 400));
    ok(/Precisam de você \(2\)/.test(lista()) && /Prontos \(2\)/.test(lista()), "2b as abas");
    ok(/“Congresso Nacional” no cartão, “Senado Federal” na lei/i.test(lista()) && /Na sua biblioteca · Lei 9\.999\/2001, art\. 2º/.test(lista()), "2c a explicação e a lei ao lado: " + lista().slice(0, 1200));
    ok(cls("cnf-ruim").some((x) => x.textContent === "Congresso Nacional"), "2n as palavras erradas sem marca: " + cls("cnf-ruim").map((x) => x.textContent));
    ok(/vai até o art\. 5º/.test(lista()) && /Talvez seja este · Lei 9\.999\/2001, art\. 3º/.test(lista()) && /Trocar para o art\. 3º/.test(lista()) && el("btnCnfTroca_" + p.id + "_" + n), "2d a sugestão: " + lista().slice(0, 1600));
    ok(cls("cnf-como").length === 2 && el("btnCnfIa_" + p.id + "_" + d) && el("btnCnfArt_" + p.id + "_" + d), "2e os botões do item");
    ok(/^2 entram/.test(el("estBarra").textContent) && el("btnEstAc_" + p.id).textContent === "Aceitar 2 prontos", "2f a barra: " + el("estBarra").textContent);
    el("btnEstItAba_sem_" + p.id).onclick();
    ok(cls("cnf-lin").length === 2 && /✓ Completo/.test(lista()) && /✓ art\. 2º · Lei 9\.999\/2001/.test(lista()) && /✓ Texto igual ao da lei/.test(lista()) && /\? Não conferido: falta Lei 8\.888\/1999 na biblioteca/.test(lista()) && !el("btnEstIt_nao_" + p.id + "_" + b), "2l os prontos em linha: " + lista().slice(0, 900));
    el("btnCnfVer_" + p.id + "_" + b).onclick();
    ok(cls("cnf-lin").length === 1 && el("btnEstIt_nao_" + p.id + "_" + b), "2m o Ver não abriu o cartão");
    api.setLanguage("en"); api.estPintar();
    ok(/The app checked 4 cards/.test(lista()) && /Need you \(2\)/.test(lista()), "2g em inglês");
    api.setLanguage("pt"); api.estPintar();
    await el("btnEstAc_" + p.id).onclick();
    const T = api.cqTexto(K);
    ok(/Quem fixa o limite/.test(T) && /múltiplo da receita/.test(T) && !/Congresso Nacional/.test(T) && !/art\. 45/.test(T), "2h aceitou o que tinha problema: " + T.slice(0, 300));
  }

  /* 2 os fracos entram de uma vez, se a pessoa quiser */
  {
    const { propor, api, el } = await preparar();
    const p = await propor([FRACO, "O que é dívida fundada? :: A de longo prazo.", NAOEX]);
    await api.estAbrir();
    ok(el("btnCnfFracos_" + p.id) && /2 fracos/.test(el("btnCnfFracos_" + p.id).textContent), "2i o aceite dos fracos");
    el("btnCnfFracos_" + p.id).onclick();
    ok(api.estEscolhidos ? api.estEscolhidos(p).length === 2 : /^2 entram/.test(el("estBarra").textContent), "2j não marcou só os fracos: " + el("estBarra").textContent);
  }

  /* 3 ajustar e trocar o artigo */
  {
    const { propor, api, est, el } = await preparar();
    const p = await propor([DIFERE, NAOEX]), [d, n] = p.itens.map((x) => x.k), it = (k) => est(p.id).itens.find((x) => x.k === k);
    await api.estAbrir();
    await api.estAjustar(p.id, d, DIFERE.replace("Qual autoridade", "Que autoridade"));
    ok(cods(it(d)) === "lei_difere" && !it(d).marcado && it(d).ajustado, "3a o ajuste apagou o alerta sem resolver: " + JSON.stringify(it(d).avisos));
    await api.estAjustar(p.id, d, DIFERE.replace("Congresso Nacional", "Senado Federal"));
    ok(!it(d).avisos.length && it(d).marcado && it(d).conf.igual, "3b o ajuste certo não foi reconhecido: " + JSON.stringify(it(d).avisos));
    await el("btnCnfTroca_" + p.id + "_" + n).onclick();
    ok(/\(art\. 3º da Lei 9\.999\/2001\)/.test(it(n).depois) && !it(n).avisos.length, "3c a troca do artigo: " + it(n).depois.slice(0, 260));
    ok(/está pronto/.test(el("toast").textContent), "3d sem aviso: " + el("toast").textContent);
    const tr = (s) => api.cnfTrocaArtigo(s, { a: "45", s: "3" });
    ok(tr("Conforme o art. 45, § 2º, I, da Lei 9.999/2001, vale.") === "Conforme o art. 3º da Lei 9.999/2001, vale.", "3e o inciso do artigo errado ficou: " + tr("Conforme o art. 45, § 2º, I, da Lei 9.999/2001, vale."));
    ok(tr("Nada a trocar aqui.") === "" && tr("São 45 dias (art. 45 da Lei 9.999/2001).") === "São 45 dias (art. 3º da Lei 9.999/2001).", "3f trocou o que não era citação: " + tr("São 45 dias (art. 45 da Lei 9.999/2001)."));
  }

  /* 4 a correção: copiar e colar */
  {
    const { propor, api, est, el, janela, lista } = await preparar();
    const p = await propor([DIFERE, NAOEX, FRACO]), it = (i) => est(p.id).itens[i];
    await api.estAbrir();
    let copiado = "";
    janela.navigator.clipboard.writeText = async (x) => { copiado = x; };
    await el("btnCnfTodos_" + p.id).onclick();
    ok(/^@@ 1$/m.test(copiado) && /^@@ 3$/m.test(copiado) && /DEFEITO: o texto da lei não bate/.test(copiado) && /“Congresso Nacional” no cartão/i.test(copiado) && /resposta é curta demais/.test(copiado) && /LEI \(art\. 2º, Lei 9\.999\/2001\):\nArt\. 2º O limite/.test(copiado) && /Não invente artigo/.test(copiado), "4a o pedido: " + copiado.slice(0, 1800));
    ok(/Pedido copiado/.test(lista()) && el("btnCnfColar"), "4b o painel");
    ok(await api.cnfReceber(copiado) === null && /Isto é o pedido/.test(lista()), "4c o pedido colado de volta");
    ok(await api.cnfReceber("não sei") === null && /Não achei os itens/.test(lista()), "4d resposta sem itens");
    const era1 = it(1).depois;
    const r = await api.cnfReceber(["Claro!", "@@ 1", DIFERE.replace("Congresso Nacional", "Senado Federal"), "", "**@@ 2**", "Qual a capital da França? :: Paris, cidade luz, sede do governo francês e principal destino turístico da Europa inteira, com museus, teatros e universidades muito antigos.\n+ Saiba mais — fica às margens do Sena.", "@@ 3", FRACO].join("\n"));
    ok(r && r.feitos.length === 1 && r.iguais.length === 2, "4e o que entrou: " + JSON.stringify(r));
    ok(!it(0).avisos.length && it(0).marcado && it(0).corrigido.join() === "lei_difere" && it(0).original && /disc_/.test(it(0).depois), "4f o corrigido: " + JSON.stringify(it(0)));
    ok(it(1).depois === era1 && it(1).tentou === 1, "4g outro assunto entrou no lugar: " + it(1).depois);
    ok(cods(it(2)) === "fraco" && it(2).tentou === 1 && /A IA já tentou/.test(lista()), "4h o que não melhorou");
    ok(/1 estava com problema e a IA corrigiu/.test(lista()), "4i a faixa não conta o corrigido: " + lista().slice(0, 300));
    ok(/1 item corrigido\. 2 continuam/.test(el("toast").textContent), "4j o aviso: " + el("toast").textContent);
  }

  /* 4 uma questão corrigida */
  {
    const { eac, api } = await preparar();
    const x = await eac.executar("questoes.adicionar", Object.assign({ agente: "Claude", texto: "? ME :: FGV :: Quem fixa o limite da dívida consolidada?\na) O Senado Federal\nb) O Congresso Nacional\n= A :: Art. 77 da Lei 9.999/2001." }, DV));
    const p = () => api.estListaVer().find((y) => y.id === x.ids[0]), tx = api.cnfQuestaoTexto(p().itens[0].dado);
    ok(cods(p().itens[0]) === "art_nao_existe" && /^\? ME :: FGV :: Quem fixa/.test(tx) && /\n= A :: Art\. 77/.test(tx), "4k a questão: " + tx);
    const r = await api.cnfCorrigir(p().id, [{ k: p().itens[0].k, texto: tx.replace("Art. 77", "Art. 2º") }], "teste");
    ok(r.feitos.length === 1 && !p().itens[0].avisos.length && p().itens[0].dado.gabarito === "A" && p().itens[0].dado.opcoes.length === 2 && /Art\. 2º/.test(p().itens[0].dado.comentario) && p().itens[0].dado.chave === K, "4l a questão corrigida: " + JSON.stringify(p().itens[0]));
  }

  /* 5 Preparar o tópico */
  {
    const { api, el, lista } = await preparar();
    const ctx = { disciplina: DV.disciplina, topico: DV.topico, chave: K, editalId: "ed1", concurso: "Concurso Teste", ramos: [] };
    api.prepAbrir(ctx);
    el("prepResposta").value = ["[QUESTOES]", "[QUESTAO]", "TIPO: CE", "ENUNCIADO: É vedado o crédito entre o banco estatal e o ente controlador.", "GABARITO: C", "COMENTARIO: Art. 77 da Lei 9.999/2001.", "[/QUESTAO]", "[/QUESTOES]", "[CARTOES]", BOM, DIFERE, "[/CARTOES]"].join("\n");
    api.prepConferir();
    ok(/2 itens não entram direto/.test(el("prepConf").textContent), "5a a conferência não avisou");
    ok(/^gravar os prontos \(0 questões · 1 cartões · 0/.test(el("btnPrepGravar").textContent), "5a2 o botão conta o que não entra: " + el("btnPrepGravar").textContent);
    await api.prepAplicar();
    const P = api.estPendentes();
    ok(/Quem fixa o limite/.test(api.cqTexto(K)) && !/Congresso Nacional/.test(api.cqTexto(K)) && api.qsTodas().length === 0, "5b gravou o que tinha problema: " + api.cqTexto(K));
    ok(P.length === 2 && P.map((x) => x.tipo).sort().join() === "cartao_novo,questao" && P.every((x) => x.itens.length === 1 && x.itens[0].avisos.length && x.autor.tipo === "colada"), "5c o resto não foi para conferir: " + JSON.stringify(P.map((x) => [x.tipo, x.autor, x.itens.map(cods)])));
    ok(/2 itens com problema foram/.test(el("prepMsg").textContent) && el("btnPrepIrConferir").hidden === false, "5d a mensagem: " + el("prepMsg").textContent);
    await el("btnPrepIrConferir").onclick();
    ok(el("dlgEsteira").open && /Qual autoridade propõe/.test(lista()), "5e o botão não abriu a tela");
    el("btnPrepDesfazer").onclick(); await new Promise((r) => setTimeout(r, 30));
    ok(!api.estPendentes().length && !/Quem fixa o limite/.test(api.cqTexto(K)), "5f o desfazer deixou sobra: " + api.estPendentes().length);
  }

  /* 5 com o Gemini ligado: o que ele escreveu errado é corrigido uma vez, sozinho; o colado não sai do aparelho */
  {
    const { api, el, janela, propor } = await preparar();
    const ctx = { disciplina: DV.disciplina, topico: DV.topico, chave: K, editalId: "ed1", concurso: "Concurso Teste", ramos: [] };
    const pedidos = []; let respostas = [];
    janela.fetch = async (u, o) => { pedidos.push(JSON.parse(o.body).contents[0].parts.map((x) => x.text || "").join("\n")); return { ok: true, status: 200, json: async () => ({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: respostas.shift() || "nada" }] } }] }) }; };
    const cards = (L) => ["[CARTOES]"].concat(L, "[/CARTOES]").join("\n");
    api.vzGuardarChave("AIzaTESTE123456"); api.prepIaLigar(true);
    ok(api.prepIaPronta(), "5g preparo do Gemini");
    /* colado: nenhuma chamada */
    api.prepAbrir(ctx); el("prepResposta").value = cards([BOM, DIFERE]); api.prepConferir(); await api.prepAplicar();
    ok(!pedidos.length && api.estPendentes().length === 1, "5h o material colado foi mandado ao Gemini: " + pedidos.length);
    await el("btnPrepDesfazer").onclick(); await new Promise((r) => setTimeout(r, 20));
    /* do Gemini: um pedido para gerar, um para corrigir */
    api.matGravar(K, "O Senado fixa o limite da dívida consolidada. ".repeat(10), DV);
    api.prepAbrir(ctx); api.prepIaLigar(true);
    respostas = [cards([BOM, DIFERE, NAOEX]), "@@ 1\n" + DIFERE.replace("Congresso Nacional", "Senado Federal") + "\n@@ 2\n" + NAOEX];
    await api.prepIaGerar(false);
    ok(pedidos.length === 1, "5i preparo: " + pedidos.length + " " + el("prepIaSt").textContent);
    await api.prepAplicar();
    const p = api.estPendentes()[0];
    ok(pedidos.length === 2 && /@@ 2/.test(pedidos[1]) && /DEFEITO/.test(pedidos[1]), "5j não pediu a correção: " + pedidos.length);
    ok(p && p.autor.tipo === "gemini" && p.itens[0].marcado && p.itens[0].corrigido.join() === "lei_difere" && cods(p.itens[1]) === "art_nao_existe" && p.itens[1].tentou === 1, "5k o corrigido: " + JSON.stringify(p && p.itens.map((x) => [x.marcado, x.corrigido, cods(x), x.tentou])));
    ok(/O Gemini corrigiu 1/.test(el("prepMsg").textContent), "5l a mensagem: " + el("prepMsg").textContent);
    ok(await api.cnfAuto([p.id]) === 0 && pedidos.length === 2, "5m corrigiu sozinho mais de uma vez: " + pedidos.length);
    /* desligado, o botão copia */
    api.prepIaLigar(false);
    await api.estAbrir();
    ok(await api.cnfAuto([p.id]) === 0, "5n automático com o Gemini desligado");
    await api.cnfPedir(p.id, [p.itens[1].k], true);
    ok(pedidos.length === 2, "5o com o Gemini desligado, saiu do aparelho");
    /* a falha do Gemini não perde o pedido */
    api.prepIaLigar(true); janela.fetch = async () => { throw new Error("sem rede"); };
    await api.cnfPedir(p.id, [p.itens[1].k], true);
    ok(/copiar o pedido e usar outra IA/.test(el("estLista").textContent) && el("btnCnfCopiar"), "5p a falha: " + el("estLista").textContent.slice(0, 300));
    void propor;
  }

  /* 6 o agente */
  {
    const { eac, manda, est, api } = await preparar();
    const s = await eac.simular("material.anexarCartoes", Object.assign({ texto: [BOM, DIFERE].join("\n"), agente: "Claude" }, DV));
    ok(/texto da lei não bate/.test(JSON.stringify(s)) && !api.estPendentes().length, "6a a simulação não diz o defeito: " + JSON.stringify(s).slice(0, 500));
    const x = await manda([BOM, DIFERE].join("\n")), c = x.conferencia;
    ok(c && c.itens === 2 && c.comDefeito === 1 && c.defeitos.length === 1 && /Senado Federal/.test(c.defeitos[0].lei.texto) && c.defeitos[0].lei.artigo === "2" && c.oQueFazer, "6b o retorno: " + JSON.stringify(c));
    const arg = { proposta: c.defeitos[0].proposta, itens: [{ k: c.defeitos[0].k, texto: DIFERE.replace("Congresso Nacional", "Senado Federal") }] };
    const outro = await eac.executar("esteira.corrigir", Object.assign({ agente: "Outro" }, arg));
    ok(!outro.ok && /proposta sua/.test(outro.mensagem) && cods(est(arg.proposta).itens[1]) === "lei_difere", "6c outro agente mexeu: " + JSON.stringify(outro));
    const r = await eac.executar("esteira.corrigir", Object.assign({ agente: "Claude" }, arg));
    ok(r.ok && r.resultado.corrigidos.length === 1 && !r.resultado.aindaComDefeito.length && est(arg.proposta).itens[1].marcado && est(arg.proposta).estado === "pendente", "6d a correção do agente: " + JSON.stringify(r));
    await api.estAceitar([arg.proposta]);
    ok(!(await eac.executar("esteira.corrigir", Object.assign({ agente: "Claude" }, arg))).ok, "6e corrigiu proposta já decidida");
  }

  /* 7 a lei que faltava foi incluída */
  {
    const { propor, api, est } = await preparar();
    const p = await propor([BOM, SEMLEI.replace("art. 3º", "art. 30")]);
    ok(est(p.id).itens[1].marcado && !(await api.cnfRever()), "7a conferiu de novo sem a biblioteca mudar");
    api.leiGuardar({ id: "l8", nome: "Lei 8.888/1999", texto: "Art. 1º O teto dos Municípios é um múltiplo da receita.\nArt. 2º Esta Lei entra em vigor na data de sua publicação.", topicos: [] });
    await api.estAbrir();
    ok(cods(est(p.id).itens[1]) === "art_nao_existe" && !est(p.id).itens[1].marcado && !est(p.id).itens[1].conf.sem.length && est(p.id).itens[0].marcado, "7b não conferiu com a lei nova: " + JSON.stringify(est(p.id).itens[1]));
  }
  return falhas;
}
module.exports = { testes };
if (require.main === module) testes().then((f) => { console.log(f.length ? f.join("\n") : "ok"); process.exit(f.length ? 1 : 0); });
