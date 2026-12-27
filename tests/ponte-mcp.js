/* =====================================================================
 * A PONTE MCP, DO LADO DO APP (19.314.0)
 *
 * O QUE PRECISA SER VERDADE:
 *  M1. Desligada por padrão: nenhuma conexão, selo do topo escondido, a seção diz "Desligado".
 *  M2. Ligar grava a chave, conecta em ws://127.0.0.1:47321 e, aberta a conexão, manda o "ola" com a versão e os comandos.
 *  M3. O programa diz o nome do agente: estado "conectado", selo "🔌 <nome> conectado" no topo, aviso e registro.
 *  M4. Pedido de leitura: roda e devolve a resposta com o mesmo id; conta como leitura de hoje.
 *  M5. Pedido de escrita: vira proposta com o autor "agente" e o nome da conexão; as permissões da tela Agentes valem
 *      (tipo bloqueado volta sem_permissao e não entra); simulação não propõe.
 *  M6. Mensagem estranha não derruba nada e fica no registro; comando desconhecido volta como erro.
 *  M7. A conexão caiu: "procurando" e tenta de novo com espera; desligar fecha, não tenta mais, esconde o selo.
 *  M8. Chave ligada sobrevive ao recarregar (pmIniciar conecta); a chave não vai no backup.
 *  M9. Os comandos baixam o programa por cima do arquivo certo e o instalam.
 *  M11. Várias conversas (19.322.0): a lista, os nomes, o autor de cada proposta, a contagem e o programa velho.
 *  M12. A extensão do Claude (19.331.0): o nome técnico vira "Claude", o app sabe que veio da extensão; quem está instalando ou
 *       acabou de abrir o Claude é procurado de 3 em 3 s, e voltar à página procura na hora.
 *  M10. O programa está em docs/mcp, a tela e o selo estão no index.html, e "Agentes" está sempre no menu.
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const { rodar } = require("./fumaca.js");

const EDITAL = ["# Concurso Teste | prova: 2027-03-14 | horas: 20", "@ Português :: 5q", "+ Crase :: 2"].join("\n");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const criados = [];
  class FakeWS {
    constructor(url) { this.url = url; this.enviados = []; this.fechado = false; criados.push(this); }
    send(x) { this.enviados.push(JSON.parse(x)); }
    close() { this.fechado = true; }
    abrir() { this.onopen && this.onopen(); }
    cair() { this.onclose && this.onclose(); }
    receber(o) { this.onmessage && this.onmessage({ data: typeof o === "string" ? o : JSON.stringify(o) }); }
  }
  const r = rodar({ WebSocket: FakeWS, lojaInicial: {
    eac_editais: JSON.stringify([{ id: "ed1", nome: "Concurso Teste", texto: EDITAL, progresso: {} }]), eac_edital_atual: "ed1",
  } });
  const { api, janela } = r;
  const doc = janela.document;
  const el = (id) => doc.getElementById(id);
  const fila = { lista: [], ler: async () => JSON.parse(JSON.stringify(fila.lista)), gravar: async (l) => { fila.lista = JSON.parse(JSON.stringify(l)); } };
  api.estLojaDefinir(fila);
  api.bkAntesLojaDefinir({ c: [], ler: async () => [], gravar: async () => {} });
  api.matIniciar(); api.edIniciar(); api.hubIniciar();
  const log = () => JSON.stringify(api.registroAtual().slice(-10));
  const resp = (ws, id) => ws.enviados.find((m) => m.t === "resposta" && m.id === id);

  /* ---- M1 ---- */
  api.pmIniciar();
  ok(!api.pmLigado() && criados.length === 0 && api.pmEstadoAtual() === "desligado", "M1a ligou sozinha");
  ok(el("pmSelo").hidden === true && /Desligado/.test(el("pmEstado").textContent) && el("pmChave").getAttribute("aria-checked") === "false", "M1b a tela desligada: " + el("pmEstado").textContent);

  /* ---- M2 ---- */
  api.segurarAdiados();
  el("pmChave").onclick();
  ok(api.pmLigado() && janela.localStorage.getItem("eac_mcp_ligado") === "1", "M2a a chave não gravou");
  ok(criados.length === 1 && criados[0].url === "ws://127.0.0.1:47321" && api.pmEstadoAtual() === "procurando", "M2b não procurou o programa: " + (criados[0] && criados[0].url) + " " + api.pmEstadoAtual());
  ok(/Procurando o Claude/.test(el("pmEstado").textContent) && el("pmChave").getAttribute("aria-checked") === "true", "M2c a tela não diz que procura");
  /* a frase manda tocar num botão: o nome tem de ser o que está escrito nele, nos dois idiomas */
  const I18 = fs.readFileSync(path.join(__dirname, "..", "docs", "i18n.js"), "utf8").replace(/\r\n/g, "\n");
  const texto = (k) => Array.from(I18.matchAll(new RegExp('^\\s*"' + k + '": "(.*)",$', "gm")), (m) => m[1]);
  const frase = texto("pm_e_procurando"), nomeBt = texto("cnc_titulo");
  ok(frase.length === 2 && nomeBt.length === 2 && frase.every((f, i) => (/“([^”]+)”/.exec(f) || [])[1] === nomeBt[i].replace(/^\S+\s/, "") && !/\.js|MCP|programa|program\b/.test(f)),
    "M2h a frase manda tocar num botão que não tem esse nome: " + frase.join(" / ") + " × " + nomeBt.join(" / "));
  ok(/pm-e-procurando/.test(el("pmEstado").className), "M2i falta preparar, e a frase não chama a atenção: " + el("pmEstado").className);
  const ws = criados[0];
  ws.abrir();
  const ola = ws.enviados[0];
  ok(ola && ola.t === "ola" && /^19\./.test(ola.versao), "M2d o 'ola' não saiu: " + JSON.stringify(ola).slice(0, 100));
  ok(ola && Array.isArray(ola.comandos) && ola.comandos.some((c) => c.nome === "editais.listar" && c.esquema) && ola.comandos.some((c) => c.nome === "material.anexarCartoes" && c.altera),
    "M2e o 'ola' sem os comandos");
  ok(api.pmEstadoAtual() === "programa" && /Programa encontrado/.test(el("pmEstado").textContent) && el("pmSelo").hidden === true, "M2f o estado do programa sem agente");

  /* ---- M3 ---- */
  ws.receber({ t: "ola", agente: "Claude Code", versao: "19.314.0" });
  ok(api.pmEstadoAtual() === "conectado" && api.pmAgenteAtual() === "Claude Code", "M3a não ficou conectado: " + api.pmEstadoAtual());
  ok(el("pmSelo").hidden === false && el("pmSelo").textContent === "🔌 Claude Code conectado" && /Conectado: Claude Code/.test(el("pmEstado").textContent), "M3b o selo do topo: " + el("pmSelo").textContent);
  ok(/MCP: agente conectado/.test(log()) && /Claude Code/.test(log()), "M3c o registro da conexão: " + log());

  /* ---- M4 ---- */
  ws.receber({ t: "executar", id: "c1", nome: "editais.listar", args: {} });
  await espera(20);
  const r1 = resp(ws, "c1");
  ok(r1 && r1.resposta.ok && JSON.stringify(r1.resposta).includes("Concurso Teste"), "M4a a leitura não voltou: " + JSON.stringify(r1).slice(0, 200));
  ok(api.pmUso().leituras === 1 && /Hoje: 1 leitura/.test(el("pmUso").textContent), "M4b a leitura não contou: " + JSON.stringify(api.pmUso()));

  /* ---- M5 ---- */
  ws.receber({ t: "executar", id: "c2", nome: "material.anexarCartoes", args: { disciplina: "Português", topico: "Crase", texto: "Usa-se crase em 'à medida que'? :: Sim.", motivo: "teste" } });
  await espera(60);
  const r2 = resp(ws, "c2");
  const p = r2 && r2.resposta.ids && api.estListaVer().find((x) => x.id === r2.resposta.ids[0]);
  ok(r2 && r2.resposta.ok && p && p.autor && p.autor.tipo === "agente" && p.autor.nome === "Claude Code", "M5a a proposta sem o autor da conexão: " + JSON.stringify(r2).slice(0, 200));
  ok(api.pmUso().propostas === 1, "M5b a proposta não contou");
  ws.receber({ t: "executar", id: "c3", nome: "edital.ajustar", args: { fonte: "edital", ficha: { salario: "R$ 1" } } });
  await espera(30);
  const r3 = resp(ws, "c3");
  ok(r3 && !r3.resposta.ok && r3.resposta.erro === "sem_permissao" && /Claude Code/.test(r3.resposta.mensagem), "M5c a permissão da tela Agentes não valeu: " + JSON.stringify(r3));
  const n0 = api.estListaVer().length;
  ws.receber({ t: "executar", id: "c4", nome: "material.anexarCartoes", simular: true, args: { disciplina: "Português", topico: "Crase", texto: "Há crase antes de verbo? :: Não." } });
  await espera(40);
  const r4 = resp(ws, "c4");
  ok(r4 && r4.resposta.ok && r4.resposta.simulado && api.estListaVer().length === n0, "M5d a simulação propôs: " + JSON.stringify(r4).slice(0, 200));

  /* ---- M6 ---- */
  ws.receber("isto não é json");
  ok(/mensagem que não é JSON/.test(log()) && api.pmEstadoAtual() === "conectado", "M6a mensagem estranha derrubou ou não registrou");
  ws.receber({ t: "executar", id: "c5", nome: "nada.disso", args: {} });
  await espera(10);
  const r5 = resp(ws, "c5");
  ok(r5 && !r5.resposta.ok && r5.resposta.erro === "comando_desconhecido", "M6b comando desconhecido: " + JSON.stringify(r5));
  ws.receber({ t: "executar", id: "c6", nome: "editais.listar", args: [1, 2] });
  await espera(10);
  ok(resp(ws, "c6") && resp(ws, "c6").resposta.ok, "M6c argumentos em lista viraram erro em vez de vazio");

  /* ---- M7 ---- */
  const presos = api.adiadosPresos();
  ws.cair();
  ok(api.pmEstadoAtual() === "procurando" && el("pmSelo").hidden === true && api.adiadosPresos() > presos, "M7a a queda não procura de novo: " + api.pmEstadoAtual());
  ok(/caiu/.test(log()) || /MCP: procurando/.test(log()), "M7b a queda não ficou no registro");
  /* (19.331.0) já preparado: o Claude só está fechado. Nem manda preparar de novo, nem usa a cor de problema */
  ok(/está fechado/.test(el("pmEstado").textContent) && !/Preparar/.test(el("pmEstado").textContent) && /pm-e-fechado/.test(el("pmEstado").className), "M7f Claude fechado tratado como não instalado: " + el("pmEstado").textContent + " " + el("pmEstado").className);
  api.soltarAdiados();
  ok(criados.length === 2, "M7c não tentou de novo: " + criados.length);
  criados[1].abrir();
  criados[1].receber({ t: "agente", nome: "Claude Desktop" });
  ok(api.pmEstadoAtual() === "conectado" && api.pmAgenteAtual() === "Claude Desktop", "M7d a reconexão com outro agente");
  api.segurarAdiados();
  el("pmChave").onclick();
  ok(!api.pmLigado() && criados[1].fechado && api.pmEstadoAtual() === "desligado" && el("pmSelo").hidden === true, "M7e desligar não fechou tudo: " + api.pmEstadoAtual());
  criados[1].cair();
  api.soltarAdiados();
  ok(criados.length === 2 && api.pmEstadoAtual() === "desligado", "M7f depois de desligado, ainda tentou: " + criados.length);

  /* desligada, nada conecta, nem por um pedido que sobrou */
  api.pmConectar();
  ok(criados.length === 2, "M7g conectou com a chave desligada");
  /* a chave desligada em outra aba: a queda não procura de novo */
  el("pmChave").onclick();
  const w3 = criados[criados.length - 1];
  w3.abrir();
  janela.localStorage.setItem("eac_mcp_ligado", "");
  api.segurarAdiados();
  w3.cair();
  api.soltarAdiados();
  ok(api.pmEstadoAtual() === "desligado" && criados.length === 3, "M7h desligada em outra aba, a queda ainda procurou: " + api.pmEstadoAtual() + " " + criados.length);

  /* ---- M8 ---- */
  const r8 = rodar({ WebSocket: FakeWS, lojaInicial: { eac_mcp_ligado: "1" } });
  const antes8 = criados.length;
  r8.api.pmIniciar();
  ok(criados.length === antes8 + 1 && r8.api.pmEstadoAtual() === "procurando", "M8a a chave ligada não conectou ao recarregar");
  const bk = fs.readFileSync(path.join(__dirname, "..", "docs", "backup.js"), "utf8");
  ok(!/eac_mcp_ligado/.test(bk), "M8b a chave do computador foi para o backup");
  r8.api.pmFechar();

  /* ---- M9 ---- */
  const url = 'iwr -UseBasicParsing "https://exemplo.test/mcp/eac-mcp.js" -OutFile "$env:USERPROFILE\\Downloads\\eac-mcp.js"';
  const ARQ = '"$env:USERPROFILE\\Downloads\\eac-mcp.js"';
  ok(api.pmTextoAtualizar() === url + "; if ($?) { node " + ARQ + " --skill }" && api.pmTextoSkill() === "node " + ARQ + " --skill", "M9a o comando que troca o arquivo: " + api.pmTextoAtualizar());
  ok(api.pmTextoCode() === url + "; if ($?) { claude mcp add --scope user easyankicards -- node " + ARQ + "; node " + ARQ + " --skill }" && api.pmTextoDesktop() === url + '; node "$env:USERPROFILE\\Downloads\\eac-mcp.js" --config', "M9b os comandos de instalar: " + api.pmTextoCode());
  janela.__area = "";
  ok(await api.pmCopiar(api.pmTextoCode(), "Claude Code") && janela.__area === api.pmTextoCode() && /comando copiado/.test(log()), "M9d copiar o comando: " + janela.__area);

  /* ---- M11: várias conversas ---- */
  {
    api.pmLigar(true);
    const w = criados[criados.length - 1];
    w.abrir();
    ok(w.enviados[0].conversas === true, "M11a o app não disse que entende a lista");
    const PG = /const VERSAO = "([^"]+)"/.exec(fs.readFileSync(path.join(__dirname, "..", "docs", "mcp", "eac-mcp.js"), "utf8"))[1];
    w.receber({ t: "ola", agente: "", versao: PG, conversas: [] });
    ok(api.pmEstadoAtual() === "programa", "M11b sem conversa com nome, 'conectado': " + api.pmEstadoAtual());
    w.receber({ t: "conversas", lista: [{ id: "a1", nome: "Claude Code", pasta: "estudos", versao: PG }] });
    ok(api.pmEstadoAtual() === "conectado" && el("pmSelo").textContent === "🔌 Claude Code conectado", "M11c uma conversa: " + el("pmSelo").textContent);
    w.receber({ t: "conversas", lista: [{ id: "a1", nome: "Claude Code", pasta: "estudos", versao: PG }, { id: "b2", nome: "Codex<b>", pasta: "", versao: PG }, { id: "c3", nome: "Claude Code", pasta: "estudos", versao: PG }, null, { id: "d4", nome: "" }] });
    ok(el("pmSelo").textContent === "🔌 3 conversas conectadas" && /3 conversas/.test(el("pmEstado").textContent), "M11d três conversas: " + el("pmSelo").textContent);
    ok(api.pmRotulos().join("|") === "Claude Code · estudos (conversa 1)|Codexb|Claude Code · estudos (conversa 2)", "M11e os nomes: " + api.pmRotulos().join("|"));
    ok(/Codexb · programa/.test(log()), "M11f quem entrou não ficou no registro");
    w.receber({ t: "executar", id: "m1", nome: "material.anexarCartoes", conversa: "b2", agente: "Codex", args: { disciplina: "Português", topico: "Crase", texto: "Crase antes de nome de cidade? :: Depende do artigo.", motivo: "teste" } });
    await espera(60);
    const rm = resp(w, "m1"), pp = rm && rm.resposta.ids && api.estListaVer().find((x) => x.id === rm.resposta.ids[0]);
    ok(pp && pp.autor.nome === "Codexb", "M11g a proposta saiu com o nome de outra conversa: " + JSON.stringify(pp && pp.autor) + JSON.stringify(rm));
    w.receber({ t: "executar", id: "m2", nome: "editais.listar", conversa: "a1", agente: "Claude Code", args: {} });
    await espera(20);
    const cv = api.pmConversasVer();
    ok(cv[1].propostas === 1 && cv[0].leituras === 1 && cv[2].leituras === 0 && /Claude Code · estudos \(conversa 1\)/.test(log()), "M11h a contagem de cada uma: " + JSON.stringify(cv));
    ok(api.pmVelho() === "", "M11i o programa atual visto como velho (PM_PROG diferente do eac-mcp.js " + PG + "): " + api.pmVelho());
    w.receber({ t: "conversas", lista: [{ id: "a1", nome: "Claude Code", pasta: "estudos", versao: "19.321.0" }, { id: "c3", nome: "Claude Code", pasta: "outra", versao: "19.9.0" }] });
    ok(api.pmVelho() === "19.9.0" && api.pmConversasVer()[0].leituras === 1 && /MCP: conversa saiu/.test(log()), "M11j o mais velho, ou a contagem perdida: " + api.pmVelho());
    w.receber({ t: "conversas", lista: [{ id: "a1", nome: "Claude Code", versao: "99.1.0" }] });
    ok(api.pmVelho() === "", "M11k programa mais novo que o app visto como velho");
    w.cair();
    ok(api.pmConversasVer().length === 0 && el("pmSelo").hidden === true, "M11l a queda deixou conversas na lista");
    api.pmLigar(false);
  }

  /* ---- M12 ---- */
  {
    const cria = () => {
      const prazos = [], n = criados.length, x = rodar({ WebSocket: FakeWS, lojaInicial: { eac_mcp_ligado: "1" }, setTimeout: (f, ms) => { prazos.push({ f, ms }); return prazos.length; } });
      const conexoes = () => criados.slice(n), ultima = () => criados[criados.length - 1], espera = () => prazos.filter((p) => p.ms >= 1000).pop();
      x.api.pmIniciar();
      return { x, api: x.api, prazos, conexoes, ultima, cai: () => { ultima().cair(); return espera().ms; }, volta: () => espera().f() };
    };
    const a = cria();
    ok(["claude-ai", "Claude AI", "local-agent-mode-easyankicards"].every((n) => a.api.pmNome(n) === "Claude") && a.api.pmNome("Claude Code") === "Claude Code" && a.api.pmNome("Codex<b>") === "Codexb", "M12a o nome técnico: " + a.api.pmNome("claude-ai"));
    a.ultima().abrir();
    a.ultima().receber({ t: "conversas", lista: [{ id: "x", nome: "claude-ai", pasta: "", versao: "19.331.0", jeito: "extensao" }, { id: "y", nome: "Claude Code", pasta: "p", versao: "19.331.0", jeito: "<b>" }] });
    const cv = a.api.pmConversasVer(), lg = JSON.stringify(a.api.registroAtual());
    ok(cv[0].nome === "Claude" && cv[0].jeito === "extensao" && cv[1].jeito === "" && /Claude · programa 19\.331\.0 · extensao/.test(lg), "M12b a extensão: " + JSON.stringify(cv));
    ok(a.api.agLer && a.api.pmAgenteAtual() === "Claude", "M12c o nome no topo: " + a.api.pmAgenteAtual());
    /* sem pressa a espera cresce; com pressa é curta e não cresce */
    const b = cria(), normais = [b.cai()]; b.volta(); normais.push(b.cai()); b.volta(); normais.push(b.cai());
    ok(normais.join() === "2000,5000,10000", "M12d a espera de sempre: " + normais);
    const antes = b.conexoes().length;
    b.api.pmPressa(60000);
    ok(b.conexoes().length === antes + 1, "M12e com pressa, não procurou na hora");
    const p = [b.cai()]; b.volta(); p.push(b.cai()); b.volta(); p.push(b.cai());
    ok(p.join() === "3000,3000,3000", "M12f a espera com pressa: " + p);
    /* voltar à página */
    const doc = b.x.janela.document, mudou = () => doc._ouvintes.visibilitychange.forEach((f) => f({})), n1 = b.conexoes().length;
    doc.visibilityState = "hidden"; mudou(); ok(b.conexoes().length === n1, "M12g procurou ao sair da página");
    doc.visibilityState = "visible"; mudou(); ok(b.conexoes().length === n1 + 1, "M12h voltou à página, e o app esperou a vez");
    b.ultima().abrir(); mudou(); ok(b.conexoes().length === n1 + 1, "M12i já ligado, abriu outra conexão");
    b.api.pmLigar(false); b.api.pmPressa(60000); mudou(); ok(b.conexoes().length === n1 + 1, "M12j desligada, procurou");
  }

  /* ---- M10 ---- */
  const prog = path.join(__dirname, "..", "docs", "mcp", "eac-mcp.js");
  const h = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
  ok(fs.existsSync(prog), "M10a o programa não está em docs/mcp");
  ok(/<script src="ponte-mcp\.js"><\/script>/.test(h) && /id="pmSelo"/.test(h) && /id="pmChave"/.test(h) && /pmIniciar\(\)/.test(h), "M10b a tela ou o script fora do index.html");
  ok(/id="btnEstAgentes" data-i18n="est_agentes" data-i18n-title="est_agentes_aj"><\/button>/.test(h), "M10c 'Agentes' escondido em Para conferir");

  return falhas;
}

module.exports = { testes };
