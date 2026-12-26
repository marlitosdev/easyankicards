/* =====================================================================
 * VÁRIAS CONVERSAS NA MESMA PORTA (19.322.0) — o programa eac-mcp.js de verdade, várias cópias ao mesmo tempo
 *
 * O QUE PRECISA SER VERDADE:
 *  V1. Três cópias na mesma porta: a segunda e a terceira enxergam as ferramentas e recebem respostas, sem "porta em uso".
 *  V2. O app recebe a lista das conversas (nome, pasta, versão), e cada pedido leva a conversa e o nome de quem pediu.
 *  V3. Respostas não se trocam: pedidos simultâneos voltam cada um ao seu dono, mesmo fora de ordem.
 *  V4. Um ramo fechou: sai da lista, e os outros continuam.
 *  V5. A principal fechou no meio de um pedido de um ramo: o pedido é solto com o aviso de conferir antes de repetir;
 *      outra assume a porta; o app volta; quem chamou durante a troca espera e recebe a resposta.
 *  V6. O app fechou: todas as conversas perdem as ferramentas; voltou, todas ganham.
 *  V7. O programa antigo (que não divide) na porta: a nova explica e assume sozinha quando ele fecha.
 *  V8. Página de navegador não entra como conversa (Origin presente é recusado); a pasta pessoal não é dita.
 *  V10. O agente fechou a principal do jeito normal (fim do stdin, em qualquer sistema): vale o mesmo que em V5.
 *  V11. O app sumiu sem se despedir (o navegador caiu: só o fim da conexão): as conversas ficam sabendo.
 *  V9. Um app de antes da 19.322.0 (só entende um nome) ainda recebe o nome do agente.
 * ===================================================================== */
const { spawn } = require("child_process");
const fs = require("fs");
const http = require("http");
const net = require("net");
const os = require("os");
const path = require("path");
const { portaLivre } = require("./porta-livre.js");
const PROG = path.join(__dirname, "..", "docs", "mcp", "eac-mcp.js");
const ORIGEM = "https://marlitosdev.github.io";
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function ateQue(f, ms) { const fim = Date.now() + (ms || 5000); while (Date.now() < fim) { if (f()) return true; await espera(15); } return false; }
const CMDS = [{ nome: "editais.listar", descricao: "Os editais.", altera: false, esquema: { type: "object", properties: {} } }];

function conversa(porta, nome, pasta, extra) {
  const env = Object.assign({}, process.env, { EAC_PORTA: String(porta), EAC_RETENTA_MS: "300" }, extra || {});
  delete env.CLAUDE_PROJECT_DIR;
  if (pasta) { env.CLAUDE_PROJECT_DIR = pasta; }
  const p = spawn(process.execPath, [PROG], { env, cwd: os.homedir() });      /* sem pasta dita: a pessoal, que não vai para a lista */
  const c = { p, err: "", msgs: [], esp: new Map(), n: 0 };
  let resto = "";
  p.stdout.setEncoding("utf8");
  p.stdout.on("data", (d) => {
    resto += d;
    let i;
    while ((i = resto.indexOf("\n")) >= 0) { const m = JSON.parse(resto.slice(0, i)); resto = resto.slice(i + 1); c.msgs.push(m); if (c.esp.has(m.id)) { c.esp.get(m.id)(m); c.esp.delete(m.id); } }
  });
  p.stderr.on("data", (d) => { c.err += d; });
  c.pedir = (method, params) => new Promise((ok, no) => {
    const id = ++c.n, t = setTimeout(() => no(new Error(nome + ": sem resposta a " + method + "\n" + c.err)), 9000);
    c.esp.set(id, (m) => { clearTimeout(t); ok(m); });
    p.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
  c.iniciar = () => c.pedir("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: nome } });
  c.chamar = async (tool, args) => (await c.pedir("tools/call", { name: tool, arguments: args || {} })).result;
  c.ferramentas = async () => (await c.pedir("tools/list")).result.tools.map((x) => x.name);
  c.mudancas = () => c.msgs.filter((m) => m.method === "notifications/tools/list_changed").length;
  return c;
}
/* o app: conecta, manda os comandos e responde "eco"; com "segurar", guarda os pedidos para responder depois */
async function abrirApp(porta, opc) {
  const a = { msgs: [], presos: [], segurar: false, fechou: false, lista: [] };
  a.ws = new WebSocket("ws://127.0.0.1:" + porta, { headers: { Origin: ORIGEM } });
  a.responder = (m, x) => a.ws.send(JSON.stringify({ t: "resposta", id: m.id, resposta: { ok: true, resultado: { eco: m.args.q, de: m.agente, x } } }));
  a.ws.onmessage = (e) => {
    const m = JSON.parse(e.data); a.msgs.push(m);
    if (m.t === "ola" && m.conversas) a.lista = m.conversas;
    if (m.t === "conversas") a.lista = m.lista;
    if (m.t === "executar") { if (a.segurar) a.presos.push(m); else a.responder(m); }
  };
  a.ws.onclose = () => { a.fechou = true; };
  const abriu = await new Promise((r) => { a.ws.onopen = () => r(true); a.ws.onerror = () => r(false); });
  if (!abriu) return null;
  a.ws.send(JSON.stringify(Object.assign({ t: "ola", versao: "19.322.0", comandos: CMDS, conversas: true }, opc || {})));
  return a;
}
async function insistir(porta) { const fim = Date.now() + 6000; while (Date.now() < fim) { const a = await abrirApp(porta); if (a) return a; await espera(100); } return null; }
const j = (r) => JSON.parse(r.content[0].text);

async function testes() {
  const falhas = [], vivos = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const nova = (...a) => { const c = conversa(...a); vivos.push(c); return c; };
  const porta = await portaLivre([0, 1, 2]);
  try {
    /* ---- V1, V2 ---- */
    const A = nova(porta, "Claude Code", "C:/proj/easyankicards");
    await ateQue(() => /esperando o app/.test(A.err));
    await A.iniciar();
    let app = await abrirApp(porta);
    const B = nova(porta, "Claude Code", "C:/proj/estudos"), C = nova(porta, "Codex", "");
    await Promise.all([B.iniciar(), C.iniciar()]);
    await ateQue(() => app.lista.length === 3 && B.mudancas() && C.mudancas());
    ok((await B.ferramentas()).join() === "app_estado,app_simular,editais_listar" && (await C.ferramentas()).length === 3, "V1a as ferramentas dos ramos: " + (await B.ferramentas()));
    const eb = await B.chamar("app_estado");
    ok(!eb.isError && /dividida com outras conversas/.test(eb.content[0].text) && !/em uso/.test(B.err + C.err), "V1b app_estado no ramo: " + eb.content[0].text);
    ok(app.lista.map((x) => x.nome + "|" + x.pasta).sort().join() === "Claude Code|easyankicards,Claude Code|estudos,Codex|" && app.lista.every((x) => x.versao === /const VERSAO = "([\d.]+)"/.exec(require("fs").readFileSync(require("path").join(__dirname, "..", "docs", "mcp", "eac-mcp.js"), "utf8"))[1] && /^[0-9a-f]{8}$/.test(x.id)), "V2a a lista no app: " + JSON.stringify(app.lista));
    ok(app.lista.every((x) => x.jeito === ""), "V2e instalado pelo PowerShell, e se diz da extensão: " + JSON.stringify(app.lista));
    const rb = j(await B.chamar("editais_listar", { q: "b" })), rc = j(await C.chamar("editais_listar", { q: "c" })), ra = j(await A.chamar("editais_listar", { q: "a" }));
    ok(rb.resultado.eco === "b" && rb.resultado.de === "Claude Code" && rc.resultado.eco === "c" && rc.resultado.de === "Codex" && ra.resultado.eco === "a", "V2b quem pediu: " + JSON.stringify([rb, rc, ra]));
    const ex = app.msgs.filter((m) => m.t === "executar"), idDe = (pasta) => (app.lista.find((x) => x.pasta === pasta) || {}).id;
    ok(ex[0].conversa === idDe("estudos") && ex[2].conversa === idDe("easyankicards"), "V2c a conversa de cada pedido: " + JSON.stringify(ex.map((x) => x.conversa)));
    const sb = await B.chamar("app_simular", { comando: "editais.listar", argumentos: { q: "s" } });
    ok(!sb.isError && app.msgs.filter((m) => m.t === "executar").pop().simular === true, "V2d a simulação pelo ramo");

    /* ---- V3 ---- */
    app.segurar = true;
    const tres = [A.chamar("editais_listar", { q: "A1" }), B.chamar("editais_listar", { q: "B1" }), C.chamar("editais_listar", { q: "C1" })];
    await ateQue(() => app.presos.length === 3);
    app.presos.splice(0).reverse().forEach((m) => app.responder(m, "ñ é " + "z".repeat(90000)));
    const vt = (await Promise.all(tres)).map(j);
    ok(vt.map((x) => x.resultado.eco).join() === "A1,B1,C1" && vt.every((x) => x.resultado.x.startsWith("ñ é z")), "V3 respostas trocadas: " + vt.map((x) => x.resultado.eco));

    /* ---- V4 ---- */
    C.p.stdin.end();
    await ateQue(() => app.lista.length === 2);
    ok(app.lista.length === 2 && !app.lista.some((x) => x.nome === "Codex"), "V4a a que saiu ficou na lista: " + JSON.stringify(app.lista));
    app.segurar = false;
    ok(j(await B.chamar("editais_listar", { q: "b2" })).resultado.eco === "b2", "V4b os outros pararam");

    /* ---- V5 ---- */
    const D = nova(porta, "Claude Code", "C:/proj/terceira");
    await D.iniciar(); await ateQue(() => app.lista.length === 3 && D.mudancas());
    app.segurar = true;
    const meio = B.chamar("editais_listar", { q: "meio" });
    await ateQue(() => app.presos.length === 1);
    const mudou = B.mudancas();
    A.p.kill();
    const rm = await meio;
    ok(rm.isError && /confira .*antes de repetir/.test(rm.content[0].text), "V5a o pedido do meio: " + rm.content[0].text);
    const durante = D.chamar("editais_listar", { q: "durante" });
    ok((await B.ferramentas()).length === 3, "V5b as ferramentas sumiram na troca");
    app = await insistir(porta);
    ok(!!app, "V5c ninguém assumiu a porta: " + B.err + D.err);
    const rd = await durante;
    ok(!rd.isError && j(rd).resultado.eco === "durante", "V5d quem chamou durante a troca não esperou: " + rd.content[0].text);
    await ateQue(() => app.lista.length === 2);
    ok(app.lista.length === 2 && app.lista.map((x) => x.pasta).sort().join() === "estudos,terceira", "V5e a lista depois da troca: " + JSON.stringify(app.lista));
    ok(j(await B.chamar("editais_listar", { q: "b3" })).resultado.eco === "b3" && B.mudancas() > mudou, "V5f o ramo depois da troca");

    /* ---- V6 ---- */
    const bAntes = B.mudancas(), dAntes = D.mudancas();
    app.ws.close();
    await ateQue(() => B.mudancas() > bAntes && D.mudancas() > dAntes);
    ok((await B.ferramentas()).join() === "app_estado" && (await D.ferramentas()).join() === "app_estado" && (await B.chamar("editais_listar")).isError, "V6a o app fechou e as ferramentas ficaram");
    app = await abrirApp(porta);
    await ateQue(() => B.mudancas() > bAntes + 1 && D.mudancas() > dAntes + 1);
    ok((await B.ferramentas()).length === 3 && (await D.ferramentas()).length === 3, "V6b o app voltou e faltou ferramenta");

    /* ---- V10: a principal agora é B ou D; quem ficou com a porta é quem está "esperando o app" ---- */
    const dona = /esperando o app/.test(B.err) ? B : D, outra = dona === B ? D : B;
    app.segurar = true;
    const meio2 = outra.chamar("editais_listar", { q: "meio2" });
    await ateQue(() => app.presos.length === 1);
    dona.p.stdin.end();
    const rm2 = await meio2;
    ok(rm2.isError && /confira .*antes de repetir/.test(rm2.content[0].text), "V10a o pedido do meio: " + rm2.content[0].text);
    const durante2 = outra.chamar("editais_listar", { q: "durante2" });
    ok((await outra.ferramentas()).length === 3, "V10b as ferramentas sumiram na troca");
    app = await insistir(porta);
    const rd2 = await durante2;
    ok(!!app && !rd2.isError && j(rd2).resultado.eco === "durante2", "V10c quem chamou durante a troca não esperou: " + rd2.content[0].text);

    /* ---- V11 ---- */
    app.ws.close();
    await ateQue(() => /o app desconectou/.test(outra.err));
    const cru = net.connect({ port: porta, host: "127.0.0.1", allowHalfOpen: true });      /* manda o fim e não fecha o outro lado */
    cru.on("error", () => {}); cru.resume();
    cru.write("GET / HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Key: eA==\r\nOrigin: " + ORIGEM + "\r\n\r\n");
    const conectados = () => (outra.err.match(/o app desconectou/g) || []).length, cAntes = conectados();
    await espera(150);
    cru.end();
    ok(await ateQue(() => conectados() > cAntes, 2000), "V11 o app sumiu sem se despedir e a conexão ficou presa");
    cru.destroy();
    app = await abrirApp(porta);

    /* ---- V8 ---- */
    const comOrigem = await new Promise((r) => {
      const q = http.request({ host: "127.0.0.1", port: porta, path: "/conversa", headers: { Connection: "Upgrade", Upgrade: "eac-conversa", Origin: ORIGEM } });
      q.on("upgrade", (x, s) => { s.destroy(); r("entrou"); }); q.on("response", (x) => { x.resume(); r(x.statusCode); }); q.on("error", () => r("erro")); q.end();
    });
    ok(comOrigem === 403, "V8a página de navegador entrou como conversa: " + comOrigem);
    const E = nova(porta, "Casa", os.homedir());
    await E.iniciar(); await ateQue(() => app.lista.some((x) => x.nome === "Casa"));
    ok((app.lista.find((x) => x.nome === "Casa") || { pasta: "?" }).pasta === "", "V8b a pasta pessoal foi dita");

    /* ---- V9 ---- */
    app.ws.close(); await espera(60);
    const velhoApp = await abrirApp(porta, { conversas: undefined });
    ok(await ateQue(() => velhoApp.msgs.some((m) => (m.t === "ola" && m.agente === "Claude Code") || (m.t === "agente" && m.nome === "Claude Code"))), "V9 o app antigo sem o nome: " + JSON.stringify(velhoApp.msgs));
    velhoApp.ws.close();
    const G = nova(porta + 2, "Claude Code", "C:/proj/g");
    await ateQue(() => /esperando o app/.test(G.err));
    const va2 = await abrirApp(porta + 2, { conversas: undefined });
    await ateQue(() => /app conectado/.test(G.err));
    await G.iniciar();
    ok(await ateQue(() => va2.msgs.some((m) => m.t === "agente" && m.nome === "Claude Code")), "V9b o agente se apresentou depois, e o app antigo não soube: " + JSON.stringify(va2.msgs));
    va2.ws.close();

    /* ---- V7: a dona da porta é a versão antiga: responde o próprio nome e recusa conversas ---- */
    const p7 = porta + 1;
    const socks = new Set();
    const antigo = http.createServer((q, r) => r.end("eac-mcp 19.321.0 · esperando o app\n"));
    antigo.on("connection", (s) => { socks.add(s); s.on("close", () => socks.delete(s)); });
    antigo.on("upgrade", (q, s) => s.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n"));
    await new Promise((r) => antigo.listen(p7, "127.0.0.1", r));
    const F = nova(p7, "Claude Code", "C:/proj/nova");
    await F.iniciar(); await ateQue(() => /não entrei/.test(F.err));
    const ef = await F.chamar("app_estado");
    ok(ef.isError && /versão antiga deste programa \(19\.321\.0\)/.test(ef.content[0].text) && /fechar as conversas antigas/.test(ef.content[0].text), "V7a a explicação: " + ef.content[0].text);
    socks.forEach((s) => s.destroy()); await new Promise((r) => antigo.close(r));
    ok(await ateQue(() => /esperando o app/.test(F.err)), "V7b não assumiu a porta quando a antiga fechou: " + F.err);
    ok(/não está conectado/.test((await F.chamar("app_estado")).content[0].text), "V7c o erro antigo ficou grudado");
  } catch (e) {
    falhas.push("ERRO " + (e && e.stack));
  } finally {
    vivos.forEach((c) => { try { c.p.kill(); } catch (e) {} });
  }
  return falhas;
}
module.exports = { testes };
