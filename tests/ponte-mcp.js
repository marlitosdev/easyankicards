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
 *  M9. Como instalar: baixar busca o programa e salva "eac-mcp.js" com aviso; os comandos copiados apontam para ele.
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
  ok(/Procurando o programa/.test(el("pmEstado").textContent) && el("pmChave").getAttribute("aria-checked") === "true", "M2c a tela não diz que procura");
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
  const baixados = [];
  janela.baixarArquivo = (txt, nome) => baixados.push([nome, txt.length]);
  janela.fetch = async (u) => ({ ok: true, status: 200, text: async () => fs.readFileSync(path.join(__dirname, "..", "docs", u), "utf8") });
  const okB = await api.pmBaixarPrograma();
  ok(okB && baixados.length === 1 && baixados[0][0] === "eac-mcp.js" && /programa baixado/.test(log()), "M9a baixar o programa: " + JSON.stringify(baixados) + " " + log());
  janela.fetch = async () => ({ ok: false, status: 404, text: async () => "" });
  ok(!(await api.pmBaixarPrograma()) && /não baixei o programa/.test(log()), "M9b a falha de baixar sem registro");
  ok(/claude mcp add --scope user easyankicards -- node ".*eac-mcp\.js"/.test(api.pmTextoCode()) && /eac-mcp\.js" --config$/.test(api.pmTextoDesktop()), "M9c os comandos");
  janela.__area = "";
  ok(await api.pmCopiar(api.pmTextoCode(), "Claude Code") && janela.__area === api.pmTextoCode() && /comando copiado/.test(log()), "M9d copiar o comando: " + janela.__area);

  /* ---- M10 ---- */
  const prog = path.join(__dirname, "..", "docs", "mcp", "eac-mcp.js");
  const h = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
  ok(fs.existsSync(prog), "M10a o programa não está em docs/mcp");
  ok(/<script src="ponte-mcp\.js"><\/script>/.test(h) && /id="pmSelo"/.test(h) && /id="pmChave"/.test(h) && /pmIniciar\(\)/.test(h), "M10b a tela ou o script fora do index.html");
  ok(/id="btnEstAgentes" data-i18n="est_agentes" data-i18n-title="est_agentes_aj"><\/button>/.test(h), "M10c 'Agentes' escondido no menu");

  return falhas;
}

module.exports = { testes };
