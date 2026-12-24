/* =====================================================================
 * O MOTIVO DA RECUSA E O RESULTADO POR ITEM (19.319.0)
 *
 * O QUE PRECISA SER VERDADE:
 *  1. A recusa vale na hora; o motivo é opcional, por item (até 3) ou um para todos, e tocar de novo tira.
 *  2. O recusado não volta igual, nem quando o histórico já esqueceu a proposta. A versão corrigida entra.
 *  3. "Desfazer a recusa" devolve o item e tira da lista: ele pode ser proposto de novo.
 *  4. "Decididas" e esteira.resultado dizem a mesma coisa de cada item, com o motivo e o texto final do ajustado.
 *  5. O próximo pedido à IA leva as recusas do tópico; a lista vai no backup.
 *  6. O que o próprio app achou não pede motivo.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

const EDITAL = ["# Concurso Teste | prova: 2027-03-14 | horas: 20", "@ Português :: 5q", "+ Crase :: 2", "+ Pontuação :: 2"].join("\n");
const CR = { disciplina: "Português", topico: "Crase" }, K = "português›crase", PT = { disciplina: "Português", topico: "Pontuação" };
const A = "Usa-se crase em 'às pressas'? :: Sim, é locução adverbial.", B = "Diante de pronome reto existe crase? :: Não, ele rejeita artigo.",
      C = "Há crase em 'a bordo'? :: Não, bordo é masculino.", D = "Vossa Excelência admite crase? :: Não, tratamento a rejeita.", E = "Há crase em 'à noite'? :: Sim, locução de tempo.";

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const preparar = async () => {
    const r = rodar({ lojaInicial: { eac_editais: JSON.stringify([{ id: "ed1", nome: "Concurso Teste", texto: EDITAL, progresso: {} }]), eac_edital_atual: "ed1" } });
    const { api } = r;
    let copias = [];
    api.bkAntesLojaDefinir({ ler: async () => copias, gravar: async (l) => { copias = l; } });
    const fila = { lista: [], ler: async () => JSON.parse(JSON.stringify(fila.lista)), gravar: async (l) => { fila.lista = JSON.parse(JSON.stringify(l)); } };
    api.estLojaDefinir(fila);
    api.matIniciar(); api.edIniciar(); api.hubIniciar();
    await api.estIniciar();
    api.cqGravar(K, "Pode haver crase antes de verbo? :: Não, verbo não aceita artigo.", CR);
    const eac = r.janela.eac, el = (x) => r.doc.getElementById(x), est = (id) => api.estListaVer().find((p) => p.id === id);
    const manda = (texto, mais) => eac.executar("material.anexarCartoes", Object.assign({ texto, agente: "Claude" }, CR, mais));
    const propor = async (texto, mais) => { const x = await manda(texto, mais); ok(x.ok && x.ids.length === 1, "preparo: " + JSON.stringify(x)); return est(x.ids[0]); };
    const lista = () => el("estLista").textContent;
    return Object.assign(r, { eac, el, est, manda, propor, lista, fila });
  };

  /* R1 até três: por item; tocar guarda na hora, tocar de novo tira; o texto livre */
  {
    const { api, el, est, propor, lista } = await preparar();
    const p = await propor([A, B].join("\n")), [a, b] = p.itens.map((x) => x.k);
    await api.estAbrir();
    await api.estAcaoRecusar([p.id]);
    ok(est(p.id).estado === "recusada" && !est(p.id).motivos, "R1a a recusa não valeu na hora");
    ok(/2 cartões recusados\./.test(lista()) && /É opcional/.test(lista()) && /às pressas/.test(lista()) && /pronome reto/.test(lista()), "R1b o painel: " + lista().slice(0, 300));
    ok(!el("recT_errado") && el("recI0_errado") && el("recI1_ja_tenho"), "R1c até três, o motivo é por item");
    await el("recI0_errado").onclick();
    ok((est(p.id).motivos[a] || {}).m === "errado" && !est(p.id).motivos[b] && el("recI0_errado").getAttribute("aria-pressed") === "true", "R1d não guardou: " + JSON.stringify(est(p.id).motivos));
    await el("recI0_ja_tenho").onclick();
    ok(est(p.id).motivos[a].m === "ja_tenho" && el("recI0_errado").getAttribute("aria-pressed") === "false", "R1e um motivo por vez");
    await el("recI0_ja_tenho").onclick();
    ok(!est(p.id).motivos[a] && !api.recLer().some((x) => x.m), "R1f tocar de novo não tirou");
    ok(el("recI1_tx").hidden, "R1g o campo apareceu sem ser pedido");
    await el("recI1_outro").onclick();
    ok(!el("recI1_tx").hidden, "R1h o campo não apareceu");
    el("recI1_tx").value = "usa a regra antiga"; await el("recI1_tx").onchange();
    ok(est(p.id).motivos[b].x === "usa a regra antiga" && api.recLer().some((x) => x.m === "outro" && x.x === "usa a regra antiga"), "R1i o texto livre: " + JSON.stringify(est(p.id).motivos));
    ok((api.registroAtual() || []).some((e) => e.tipo === "ESTEIRA" && /motivo da recusa/.test(e.msg)), "R1j sem registro");
    el("btnRecPronto").onclick();
    ok(!/É opcional/.test(lista()) && /Motivo guardado/.test(el("toast").textContent), "R1k Pronto: " + el("toast").textContent);
  }

  /* R2 acima de três: um para todos, com a opção por item */
  {
    const { api, el, est, propor, lista } = await preparar();
    const p = await propor([A, B, C, D].join("\n"));
    await api.estAbrir();
    await api.estAcaoRecusar([p.id]);
    ok(el("recT_nao_cai") && !el("recI0_errado"), "R2a acima de três deveria ser um para todos");
    await el("recT_nao_cai").onclick();
    ok(Object.keys(est(p.id).motivos).length === 4 && p.itens.every((x) => est(p.id).motivos[x.k].m === "nao_cai"), "R2b não valeu para todos: " + JSON.stringify(est(p.id).motivos));
    el("btnRecPorItem").onclick();
    ok(el("recI3_mal_escrito") && !/Um motivo para os 4/.test(lista()) && /Vossa Excelência/.test(lista()), "R2c por item: " + lista().slice(0, 200));
    await el("recI3_mal_escrito").onclick();
    ok(est(p.id).motivos[p.itens[3].k].m === "mal_escrito" && est(p.id).motivos[p.itens[0].k].m === "nao_cai", "R2d");
    el("btnRecPorItem").onclick();
    ok(el("recT_nao_cai").getAttribute("aria-pressed") === "false", "R2e motivos diferentes não podem aparecer como um só");
  }

  /* R3 o recusado não volta igual (nem com outra etiqueta, nem depois que o histórico esqueceu); a versão corrigida entra */
  {
    const { api, est, manda, propor, eac, fila } = await preparar();
    const p = await propor([A, B].join("\n"));
    await api.estRecusar([p.id]);
    await api.recMotivar(p.id, { [p.itens[0].k]: { m: "errado" } });
    const x = await manda([A, B].join("\n"));
    ok(!x.ok && x.erro === "recusado" && x.jaRecusados.length === 2 && x.jaRecusados[0].motivo === "conteúdo errado" && x.jaRecusados[1].motivo === "sem motivo informado" && /2 itens ficaram de fora/.test(x.mensagem), "R3a voltou igual: " + JSON.stringify(x));
    fila.lista = []; await api.estCarregar();
    const y = await manda([A + " :: etiqueta_nova", C].join("\n"));
    ok(y.ok && y.jaRecusados.length === 1 && est(y.ids[0]).itens.length === 1 && /a bordo/.test(est(y.ids[0]).itens[0].depois) && est(y.ids[0]).titulo === "1 cartão novo" && /1 item ficou de fora/.test(y.mensagem), "R3b o resto não seguiu: " + JSON.stringify(y));
    const s = await eac.simular("material.anexarCartoes", Object.assign({ texto: A }, CR));
    ok(s.ok && (s.jaRecusados || []).length === 1, "R3c a simulação não avisou: " + JSON.stringify(s));
    const z = await manda("Usa-se crase em 'às pressas'? :: Sim: locução adverbial feminina leva acento grave.");
    ok(z.ok && !z.jaRecusados, "R3d a versão corrigida foi barrada: " + JSON.stringify(z));
    const w = await eac.executar("material.anexarCartoes", Object.assign({ texto: B }, PT));
    ok(w.ok, "R3e o mesmo cartão em outro tópico é outra coisa: " + JSON.stringify(w));
    ok((api.registroAtual() || []).some((e) => /já recusados antes/.test(e.msg)), "R3f sem registro");
  }

  /* R4 desfazer a recusa devolve o item e ele deixa a lista */
  {
    const { api, el, est, propor, lista } = await preparar();
    const p = await propor(A);
    await api.estAbrir();
    await api.estAcaoRecusar([p.id]);
    await el("recI0_errado").onclick();
    ok(api.recLer().length === 1, "R4a preparo");
    await el("btnRecDesfazer").onclick();
    ok(est(p.id).estado === "pendente" && !est(p.id).motivos && !api.recLer().length && !/É opcional/.test(lista()), "R4b: " + JSON.stringify([est(p.id).estado, api.recLer()]));
  }

  /* R5 em parte: o painel fala só do recusado, Decididas e o agente dizem o mesmo de cada item */
  {
    const { api, el, est, propor, lista, eac } = await preparar();
    /* (19.328.0) o cartão fraco nasce desmarcado: aqui A e B são completos */
    const p = await propor([A + " feminina: a preposição exigida pela expressão se funde com o artigo que acompanha a palavra pressas.\n+ Saiba mais — vale para “às vezes”.", B, C, D].join("\n"), { trabalho: "Crase" }), [a, b, c, d] = p.itens.map((x) => x.k);
    await api.estAjustar(p.id, b, "Diante de pronome reto existe crase? :: Não. O pronome reto rejeita artigo feminino, e sem o artigo não há fusão com a preposição que o antecede.\n+ Saiba mais — “dirigi-me a ela” fica sem acento.");
    await api.estAbrir();
    el("btnEstIt_nao_" + p.id + "_" + c).onclick(); el("btnEstIt_depois_" + p.id + "_" + d).onclick();
    await el("btnEstAc_" + p.id).onclick();
    ok(/2 cartões entraram\. Mais 1 está em Depois\./.test(lista()) && /1 cartão recusado\./.test(lista()) && el("recI0_errado") && !el("recI1_errado"), "R5a: " + lista().slice(0, 300));
    ok(el("toast").textContent === "✓ Feito.", "R5a2 o aviso de aplicando ficou: " + el("toast").textContent);
    await el("recI0_errado").onclick();
    const r = (await eac.executar("esteira.resultado", { ids: [p.id] })).resultado;
    const de = (s) => [].concat(...r.propostas.map((x) => x.itens)).filter((x) => x.resultado === s);
    ok(r.propostas.length === 3 && de("entrou").length === 1 && de("entrou_ajustado").length === 1 && de("recusado").length === 1 && de("depois").length === 1, "R5b as partes: " + JSON.stringify(r));
    ok(/rejeita artigo feminino/.test(de("entrou_ajustado")[0].textoFinal) && /ele rejeita artigo/.test(de("entrou_ajustado")[0].item), "R5c o texto final: " + JSON.stringify(de("entrou_ajustado")));
    ok(de("recusado")[0].motivo === "conteúdo errado" && /a bordo/.test(de("recusado")[0].item) && r.conta.recusado === 1, "R5d o motivo: " + JSON.stringify(de("recusado")));
    ok((await eac.executar("esteira.resultado", { trabalho: "Crase" })).resultado.total === 3 && (await eac.executar("esteira.resultado", { ids: ["xx"] })).resultado.naoAchei[0] === "xx", "R5e por trabalho, e o id que não existe");
    el("btnEstAba_feito").onclick();
    ok(/recusada: conteúdo errado/.test(lista()) && /O agente recebe o resultado/.test(lista()), "R5f a linha fechada: " + lista().slice(0, 300));
    el("btnEstAbre_" + p.id).onclick();
    ok(/✓ entrou/.test(lista()) && /✓ entrou com seu ajuste/.test(lista()) && /Da mesma proposta: 1 recusado, 1 em Depois\./.test(lista()), "R5g cada item: " + lista().slice(0, 500));
    /* mudar o motivo depois */
    const nao = api.estListaVer().find((x) => x.estado === "recusada");
    el("btnEstAbre_" + nao.id).onclick();
    el("recD_" + nao.id + "_" + c).onclick();
    await el("recD_" + nao.id + "_" + c + "_mal_escrito").onclick();
    el("recD_" + nao.id + "_" + c + "_ok").onclick();
    ok(/recusada: mal escrito/.test(lista()) && api.recLer()[0].m === "mal_escrito", "R5h mudar o motivo: " + lista().slice(0, 300));
  }

  /* R6 recusar o ajustado barra o que o agente mandou, e não o texto da pessoa */
  {
    const { api, propor, manda } = await preparar();
    const p = await propor(E);
    await api.estAjustar(p.id, p.itens[0].k, "Há crase em 'à noite'? :: Sim, sempre.");
    await api.estRecusar([p.id]);
    const x = await manda(E);
    ok(!x.ok && x.jaRecusados && x.jaRecusados.length === 1, "R6 o original voltou: " + JSON.stringify(x));
  }

  /* R7 o pedido à IA e o backup */
  {
    const { api, propor } = await preparar();
    const p = await propor([A, B].join("\n"));
    await api.estRecusar([p.id]);
    await api.recMotivar(p.id, { [p.itens[0].k]: { m: "errado" } });
    const tx = api.recParaPedido(K, { cartoes: true });
    ok(/JÁ RECUSEI/.test(tx) && /- \[conteúdo errado\] Usa-se crase em 'às pressas'\?/.test(tx) && /\n- Diante de pronome reto/.test("\n" + tx.split("\n").sort().reverse().join("\n")), "R7a o trecho: " + tx);
    ok(!api.recParaPedido(K, { questoes: true }) && !api.recParaPedido("português›pontuação", { cartoes: true }), "R7b só do tópico e do que se pede");
    const ped = api.piaPedido(api.piaContexto({ disciplina: "Português", topico: "Crase", chave: K }, "ed1"), { cartoes: true }, "saber");
    ok(/JÁ RECUSEI/.test(ped) && ped.indexOf("JÁ RECUSEI") < ped.indexOf("ANTES DOS BLOCOS"), "R7c o pedido não leva as recusas");
    ok(JSON.stringify(api.montarBackup().dados).indexOf("eac_recusas") >= 0, "R7d fora do backup");
  }

  /* R8 o que o app achou não pede motivo, e pergunta recusada não entra na lista */
  {
    const { api, el, lista, eac, est } = await preparar();
    const q = await api.eacExecutar("material.anexarCartoes", Object.assign({ texto: A }, CR));
    const h = await eac.executar("ajuda.pedir", { pergunta: "Qual edital uso?", agente: "Claude" });
    await api.estAbrir();
    await api.estAcaoRecusar([q.ids[0]]);
    ok(!/É opcional/.test(lista()) && /Recusada/.test(el("toast").textContent) && est(q.ids[0]).estado === "recusada", "R8a pediu motivo do que o app achou");
    await api.estAcaoRecusar(h.ids);
    ok(!/É opcional/.test(lista()) && api.recLer().length === 1, "R8b a pergunta entrou na lista: " + JSON.stringify(api.recLer()));
  }

  /* R9 a lista não cresce sem fim, e um armazenamento estragado não derruba nada */
  {
    const { api, janela, propor } = await preparar();
    janela.localStorage.setItem("eac_recusas", JSON.stringify(Array.from({ length: 400 }, (x, i) => ({ a: "h" + i, tipo: "cartao_novo", ch: K, tx: "x" }))));
    const p = await propor(A);
    await api.estRecusar([p.id]);
    ok(api.recLer().length === 400 && api.recLer()[0].a === "h1" && /às pressas/.test(api.recLer()[399].tx), "R9a o limite: " + api.recLer().length);
    janela.localStorage.setItem("eac_recusas", "{quebrado");
    ok(api.recLer().length === 0 && (await propor(B)), "R9b lista estragada");
  }
  return falhas;
}
module.exports = { testes };
if (require.main === module) testes().then((f) => { console.log(f.length ? f.join("\n") : "ok"); process.exit(f.length ? 1 : 0); });
