/* =====================================================================
 * AGENTES: QUEM PROPÕE E O QUE CADA UM PODE PROPOR (19.313.0)
 *
 * O QUE PRECISA SER VERDADE:
 *  G1. Pela porta pública (window.eac), a proposta leva o autor "agente" com o nome que ele declarou (nos argumentos ou
 *      no terceiro parâmetro); sem nome, é o "Agente sem nome". Dizer-se "app" em opc.autor não muda nada.
 *  G2. Por dentro, o padrão é o próprio app; a resposta colada leva "colada" (pedir-ia.js e lei-etapas.js mandam).
 *  G3. Agente novo nasce com edital e leis para incluir bloqueados; o resto permitido. Ler é sempre livre.
 *  G4. Tipo bloqueado não vira proposta: volta "sem_permissao" com o caminho para liberar, conta a tentativa, registra.
 *      Simular diz "permitido: false" e não conta. eac.permissoes diz o que pode e o que não pode.
 *  G5. O nome é limpo (sem < >, sem controle, até 40 letras) e "claude" e "Claude" são o mesmo agente.
 *  G6. Painel: o autor aparece na proposta; "De quem" só com mais de um autor, e filtra; o menu mostra "Agentes".
 *  G7. Tela Agentes: um selo por tipo, tocar alterna e fica gravado; o aviso de bloqueadas libera ou dispensa.
 *  G8. As permissões vão no backup (preferências) e o autor sobrevive ao restauro das pendentes.
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const { rodar } = require("./fumaca.js");

const EDITAL = [
  "# Concurso Teste | prova: 2027-03-14 | horas: 20",
  "@ Português :: 5q", "+ Crase :: 2", "+ Pontuação :: 2",
].join("\n");
const CR = { disciplina: "Português", topico: "Crase" };
const C1 = "Usa-se crase na locução 'à medida que'? :: Sim, é locução conjuntiva feminina.";
const C2 = "Diante de pronome pessoal reto existe acento grave? :: Nunca ocorre.";
const C3 = "Há crase antes de horas determinadas, como em 'às 10 horas'? :: Sim, sempre.";

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const r = rodar({ lojaInicial: {
    eac_editais: JSON.stringify([{ id: "ed1", nome: "Concurso Teste", texto: EDITAL, progresso: {} }]), eac_edital_atual: "ed1",
  } });
  const { api, janela } = r;
  const doc = janela.document;
  const antes = { copias: [], ler: async () => antes.copias, gravar: async (l) => { antes.copias = l; } };
  api.bkAntesLojaDefinir(antes);
  const fila = { lista: [], ler: async () => JSON.parse(JSON.stringify(fila.lista)), gravar: async (l) => { fila.lista = JSON.parse(JSON.stringify(l)); } };
  api.estLojaDefinir(fila);
  api.matIniciar(); api.edIniciar(); api.hubIniciar();
  const eac = janela.eac;
  const prop = (x) => (x && x.ids ? api.estListaVer().find((p) => p.id === x.ids[0]) : null);
  const log = () => JSON.stringify(api.registroAtual().slice(-8));
  const anexar = (texto, extra, opc) => eac.executar("material.anexarCartoes", Object.assign({ texto }, CR, extra || {}), opc);

  /* ---- G1 ---- */
  const x1 = await anexar(C1, { agente: "Claude" });
  const p1 = prop(x1);
  ok(x1.ok && p1 && p1.autor && p1.autor.tipo === "agente" && p1.autor.nome === "Claude", "G1a o autor declarado nos argumentos: " + JSON.stringify(x1) + " " + JSON.stringify(p1 && p1.autor));
  ok(!/agente/.test(JSON.stringify((p1 && p1.itens) || [])), "G1b o nome do agente vazou para os itens");
  const x2 = await anexar(C2, {}, { autor: { tipo: "app" } });
  const p2 = prop(x2);
  ok(x2.ok && p2 && p2.autor && p2.autor.tipo === "agente" && p2.autor.nome === "", "G1c quem entra pela porta pública e se diz 'app' continua agente: " + JSON.stringify(p2 && p2.autor));
  ok(api.agRotulo(p2.autor) === "🤖 Agente sem nome" && api.agRotulo(p1.autor) === "🤖 Claude", "G1d o rótulo do autor: " + api.agRotulo(p2.autor));
  const x3 = await anexar(C3, {}, { agente: "ChatGPT" });
  ok(x3.ok && prop(x3).autor.nome === "ChatGPT", "G1e o nome no terceiro parâmetro: " + JSON.stringify(x3));

  /* ---- G2 ---- */
  const x4 = await api.eacExecutar("material.anexarCartoes", Object.assign({ texto: "O acento grave indica crase obrigatória antes de 'a qual'? :: Depende da regência." }, CR));
  ok(x4.ok && prop(x4).autor && prop(x4).autor.tipo === "app", "G2a por dentro, o autor é o app: " + JSON.stringify(x4) + " " + JSON.stringify(prop(x4) && prop(x4).autor));
  const x5 = await api.eacExecutar("material.anexarCartoes", Object.assign({ texto: "Há crase em 'refiro-me a ela'? :: Não, pronome pessoal." }, CR), { autor: { tipo: "colada" } });
  ok(x5.ok && prop(x5).autor.tipo === "colada" && api.agRotulo(prop(x5).autor) === "📋 Resposta colada", "G2b a resposta colada: " + JSON.stringify(prop(x5) && prop(x5).autor));
  const src = (f) => fs.readFileSync(path.join(__dirname, "..", "docs", f), "utf8");
  ok(/autor: \{ tipo: "colada" \}/.test(src("pedir-ia.js")) && (src("lei-etapas.js").match(/autor: \{ tipo:/g) || []).length === 2, "G2c pedir-ia e lei-etapas não dizem que a resposta foi colada");

  /* ---- G3 ---- */
  const L = api.agLer().ag;
  ok(L.claude && L.claude.bloq.join() === "edital,lei_nova" && L["-"] && L.chatgpt, "G3a os agentes nascem com edital e leis para incluir bloqueados: " + JSON.stringify(L));
  ok(!L.app && Object.keys(L).length === 3, "G3b o app ou a resposta colada viraram agente: " + Object.keys(L));
  const leu = await eac.executar("topicos.listar", { agente: "Gemini" });
  ok(leu.ok && api.agLer().ag.gemini, "G3c a leitura com o nome nos argumentos: " + JSON.stringify(leu).slice(0, 200));

  /* ---- G4 ---- */
  api.agAlternar("claude", "cartao_novo");
  ok(api.agLer().ag.claude.bloq.indexOf("cartao_novo") >= 0, "G4a bloquear não gravou");
  const nAntes = api.estListaVer().length;
  const sim = await eac.simular("material.anexarCartoes", Object.assign({ texto: "A crase antes de 'Maria' é facultativa? :: Sim, nome feminino.", agente: "Claude" }, CR));
  ok(sim.ok && sim.simulado && sim.permitido === false && /não tem permissão/.test(sim.aviso) && !(api.agLer().ag.claude.barrados || {}).cartao_novo,
    "G4b a simulação avisa e não conta: " + JSON.stringify(sim).slice(0, 300));
  const bar = await anexar("A crase antes de 'Maria' é facultativa? :: Sim, nome feminino.", { agente: "claude" });
  ok(!bar.ok && bar.erro === "sem_permissao" && /Claude não tem permissão para propor "Cartões novos"/.test(bar.mensagem) && /🔌 Agentes, no alto da tela/.test(bar.mensagem),
    "G4c o bloqueio volta ao agente com o caminho: " + JSON.stringify(bar));
  ok(api.estListaVer().length === nAntes, "G4d a proposta bloqueada entrou no painel");
  ok(api.agLer().ag.claude.barrados.cartao_novo === 1 && /proposta bloqueada: material\.anexarCartoes/.test(log()), "G4e a tentativa não foi contada ou registrada: " + log());
  const pm = eac.permissoes("Claude");
  ok(pm.agente === "Claude" && pm.naoPode.join() === "lei_nova,cartao_novo,edital" && pm.pode.indexOf("questao") >= 0 && /Agentes/.test(pm.comoLiberar),
    "G4f eac.permissoes: " + JSON.stringify(pm));
  const outro = await anexar("A crase antes de 'Maria' é facultativa? :: Sim, nome feminino.", { agente: "ChatGPT" });
  ok(outro.ok, "G4g o bloqueio de um agente pegou outro: " + JSON.stringify(outro));

  /* ---- G5 ---- */
  ok(api.agNomeLimpo("  <b>Bot</b>\u0007 ") === "bBot/b" && api.agNomeLimpo("x".repeat(90)).length === 40 && api.agChave("CLAUDE ") === api.agChave("claude"),
    "G5 a limpeza do nome: " + api.agNomeLimpo("  <b>Bot</b>\u0007 "));
  ok(api.agAutorLimpo({ tipo: "dono", nome: "x" }) === null && JSON.stringify(api.agAutorLimpo({ tipo: "app", nome: "x" })) === '{"tipo":"app"}', "G5b autor desconhecido ou com nome a mais");

  /* ---- G6 ---- */
  await api.estAbrir();
  const prA = doc.getElementById("estP_" + p1.id);
  ok(prA && /🤖 Claude/.test(prA.textContent), "G6a o autor não aparece na proposta: " + (prA && prA.textContent.slice(0, 200)));
  const de = doc.getElementById("estAutores");
  ok(de && !de.hidden && /De quem:/.test(de.textContent) && /Todos 6/.test(de.textContent) && /📋 Resposta colada 1/.test(de.textContent), "G6b o 'De quem': " + (de && de.textContent));
  const chips = de.children.filter((x) => /🤖 Claude/.test(x.textContent));
  ok(chips.length === 1, "G6c um chip por agente");
  chips[0].onclick();
  const lista = doc.getElementById("estLista").textContent;
  ok(/🤖 Claude/.test(lista) && !/📋 Resposta colada/.test(lista) && !/⚙️ O app/.test(lista), "G6d o filtro não filtrou: " + lista.slice(0, 300));
  ok(/filtro de quem/.test(log()), "G6e o filtro não foi registrado");
  ok(doc.getElementById("btnEstAgentes").hidden === false, "G6f Agentes não está à vista");
  api.estPintarAutores([p1]);
  ok(doc.getElementById("estAutores").hidden === true, "G6g com um autor só, o 'De quem' aparece");

  /* ---- G7 ---- */
  api.agAbrir();
  const L2 = api.agLista();
  const iC = L2.findIndex((a) => a.chave === "claude");
  const sec = doc.getElementById("agIt_" + iC);
  ok(sec && /Claude/.test(sec.textContent) && /1 esperando/.test(sec.textContent), "G7a a ficha do agente: " + (sec && sec.textContent.slice(0, 200)));
  const bEd = doc.getElementById("btnAg_" + iC + "_edital"), bQ = doc.getElementById("btnAg_" + iC + "_questao");
  ok(bEd && bEd.getAttribute("aria-pressed") === "false" && / ag-nao/.test(" " + bEd.className) && bQ.getAttribute("aria-pressed") === "true" && / ag-sim/.test(" " + bQ.className),
    "G7b os selos de permitido e bloqueado");
  const av = sec.children.find((x) => / ag-barrados/.test(" " + x.className));
  ok(av && /1 proposta bloqueada \(Cartões novos\)\. Permitir\?/.test(av.textContent), "G7c o aviso de bloqueada: " + (av && av.textContent));
  doc.getElementById("btnAg_" + iC + "_questao").onclick();
  ok(api.agLer().ag.claude.bloq.indexOf("questao") >= 0 && doc.getElementById("btnAg_" + iC + "_questao").getAttribute("aria-pressed") === "false" && /bloqueado/.test(log()),
    "G7d tocar no selo não bloqueou (ou não repintou, ou não registrou)");
  doc.getElementById("btnAgPermitir_" + iC).onclick();
  const cl = api.agLer().ag.claude;
  ok(cl.bloq.indexOf("cartao_novo") < 0 && !Object.keys(cl.barrados).length && cl.bloq.indexOf("questao") >= 0, "G7e o Permitir do aviso: " + JSON.stringify(cl));
  ok(!/Permitir\?/.test(doc.getElementById("agLista").textContent), "G7f o aviso continuou depois de permitir");
  const de2 = await anexar("Há crase antes de palavra masculina? :: Não, salvo palavra feminina subentendida.", { agente: "claude" });
  ok(de2.ok && prop(de2).autor.nome === "Claude", "G7g2 o nome escrito de outro jeito não ficou com o da ficha: " + JSON.stringify(prop(de2) && prop(de2).autor));
  ok(de2.ok, "G7g depois de permitido, a proposta não entra: " + JSON.stringify(de2));
  await anexar("Há crase em 'a partir de'? :: Não.", { agente: "Gemini" });
  api.agAlternar("gemini", "cartao_novo");
  await anexar("Há crase em 'a partir de'? :: Não.", { agente: "Gemini" });
  api.agPintar();
  const iG = api.agLista().findIndex((a) => a.chave === "gemini");
  ok(doc.getElementById("btnAgDispensar_" + iG), "G7h o aviso do outro agente não apareceu");
  doc.getElementById("btnAgDispensar_" + iG).onclick();
  ok(!Object.keys(api.agLer().ag.gemini.barrados).length && api.agLer().ag.gemini.bloq.indexOf("cartao_novo") >= 0, "G7i dispensar liberou ou não limpou");

  /* ---- G9 (19.331.0): "claude-ai" virou Claude, e o que estava bloqueado continua ---- */
  {
    const velha = (ag) => {
      const x = rodar({ lojaInicial: { eac_editais: JSON.stringify([{ id: "ed1", nome: "Concurso Teste", texto: EDITAL, progresso: {} }]), eac_edital_atual: "ed1", eac_agentes: JSON.stringify({ ag }) } });
      x.api.matIniciar(); x.api.edIniciar(); x.api.hubIniciar();
      return x;
    };
    const ficha = (nome, bloq) => ({ nome, primeiro: "2026-12-01T10:00:00.000Z", visto: "2026-12-02T10:00:00.000Z", bloq, barrados: {} });
    const so = velha({ "claude-ai": ficha("claude-ai", ["questao"]) });
    ok((await so.janela.eac.executar("topicos.listar", { agente: "Claude" })).ok, "G9a a leitura não rodou");
    const a1 = so.api.agLer().ag;
    ok(!a1["claude-ai"] && a1.claude.nome === "Claude" && a1.claude.bloq.join() === "questao" && a1.claude.primeiro === "2026-12-01T10:00:00.000Z" && /ficha de claude-ai agora é a de Claude/.test(JSON.stringify(so.api.registroAtual())), "G9b a ficha não veio junto: " + JSON.stringify(a1));
    const dois = velha({ "claude-ai": ficha("claude-ai", ["questao", "edital"]), claude: ficha("Claude", ["cartao_novo", "edital"]) });
    await dois.janela.eac.executar("topicos.listar", { agente: "Claude" });
    const a2 = dois.api.agLer().ag;
    ok(!a2["claude-ai"] && a2.claude.bloq.slice().sort().join() === "cartao_novo,edital,questao", "G9c juntar as duas liberou o que estava bloqueado: " + JSON.stringify(a2));
    await dois.janela.eac.executar("topicos.listar", { agente: "ChatGPT" });
    ok(Object.keys(dois.api.agLer().ag).sort().join() === "chatgpt,claude", "G9d outro agente: " + Object.keys(dois.api.agLer().ag));
  }

  /* ---- G8 ---- */
  ok(/"eac_agentes"\]/.test(src("backup.js")), "G8a as permissões fora do backup");
  const bk = JSON.parse(api.estParaBackup());
  ok(bk.some((p) => p.autor && p.autor.nome === "Claude"), "G8b o autor não vai no backup");
  api.estRestaurar(bk);
  ok(api.estListaVer().find((p) => p.id === p1.id).autor.nome === "Claude", "G8c o autor se perdeu no restauro");
  const h = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
  ok(/<script src="agentes\.js"><\/script>/.test(h) && /id="dlgAgentes"/.test(h) && /agIniciar\(\)/.test(h), "G8d a tela ou o script não estão no index.html");

  return falhas;
}

module.exports = { testes };
