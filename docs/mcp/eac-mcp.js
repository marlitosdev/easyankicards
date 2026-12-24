#!/usr/bin/env node
/* =====================================================================
 * eac-mcp.js — liga um agente de IA (Claude Code, Claude Desktop…) ao EasyAnkiCards aberto no navegador (19.314.0)
 *
 * COMO SE USA
 *   Claude Code (PowerShell):  claude mcp add --scope user easyankicards -- node "$env:USERPROFILE\Downloads\eac-mcp.js"
 *   Claude Desktop:            node "<onde está>\eac-mcp.js" --config     (mostra o trecho para o claude_desktop_config.json)
 *   Depois, no app: botão IA (no alto) › Claude › Ligar a conexão.
 *
 * O CAMINHO
 *   agente ──MCP (stdin/stdout, JSON-RPC)──▶ este programa ──WebSocket em 127.0.0.1──▶ o app aberto (ponte-mcp.js)
 *   O app roda o comando pela mesma porta dos agentes (comandos.js): ler devolve dados; escrever vira PROPOSTA em
 *   "Para conferir", que só a pessoa aceita. O nome do agente é o que o próprio cliente MCP diz em "initialize".
 *
 * SEGURANÇA
 *   - Escuta só em 127.0.0.1 (nada de fora do computador chega aqui).
 *   - Só aceita a conexão do navegador vinda do endereço do app (EAC_ORIGENS acrescenta outros): outro site aberto no
 *     navegador não consegue usar o programa.
 *   - Não guarda nada em disco. Não fala com a internet.
 *
 * REGRA DO MCP POR STDIO: a saída padrão é SÓ do protocolo, uma mensagem JSON por linha. Todo aviso vai para stderr.
 *
 * Variáveis: EAC_PORTA (47321) · EAC_ORIGENS (lista separada por vírgula) · EAC_PRAZO_MS (120000) · EAC_AGENTE (nome)
 * Sem dependências: só Node 18 ou mais novo.
 * ===================================================================== */
"use strict";
const http = require("http");
const crypto = require("crypto");

const VERSAO = "19.321.0";
const PORTA = Number(process.env.EAC_PORTA) || 47321;
const PRAZO_MS = Number(process.env.EAC_PRAZO_MS) || 120000;
const ORIGENS = ["https://marlitosdev.github.io"].concat(String(process.env.EAC_ORIGENS || "").split(",").map((x) => x.trim()).filter(Boolean));
const ORIGEM_LOCAL = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/;      /* o app servido no próprio computador */
const WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const MAX_MSG = 32 * 1024 * 1024;

/* ---------------- avisos (stderr) ---------------- */
function aviso(...a) { try { process.stderr.write("[eac-mcp] " + a.join(" ") + "\n"); } catch (e) {} }

/* ---------------- --config: o trecho do Claude Desktop, com o caminho deste arquivo ---------------- */
if (process.argv.includes("--config")) {
  const cfg = { mcpServers: { easyankicards: { command: "node", args: [__filename] } } };
  process.stdout.write(JSON.stringify(cfg, null, 2) + "\n");
  process.stdout.write("\nCole o trecho acima no claude_desktop_config.json (Claude Desktop › Configurações › Desenvolvedor ›\n"
    + "Editar configuração). Se o arquivo já tiver \"mcpServers\", junte só a parte \"easyankicards\". Depois reinicie o Claude Desktop.\n");
  process.exit(0);
}

/* ---------------- o estado ---------------- */
let cliente = process.env.EAC_AGENTE || "";   /* o nome do agente, do initialize */
let app = null;                                /* a conexão com o navegador */
let appComandos = [];                          /* o que o app disse que sabe fazer */
let appVersao = "";
let portaErro = "";
let seq = 0;
const pendentes = new Map();                   /* id → { ok, timer } */

/* ---------------- MCP: JSON-RPC por linhas no stdin/stdout ---------------- */
function enviar(msg) { process.stdout.write(JSON.stringify(msg) + "\n"); }
function responder(id, result) { enviar({ jsonrpc: "2.0", id, result }); }
function falhar(id, code, message) { enviar({ jsonrpc: "2.0", id, error: { code, message } }); }

const COMO_LIGAR = "O EasyAnkiCards não está conectado. Peça à pessoa: abrir o app no navegador deste computador, tocar no botão IA (no alto) › Claude e seguir os três passos. Se já fez isso, a conexão pode levar até 30 s: espere e chame app_estado de novo.";

function nomeFerramenta(cmd) { return cmd.replace(/\./g, "_"); }
function ferramentas() {
  const estado = {
    name: "app_estado",
    description: "Diz se o EasyAnkiCards está aberto e conectado, a versão, e o que fazer se não estiver. Chame primeiro.",
    inputSchema: { type: "object", properties: {} },
  };
  if (!app) return [estado];
  const simular = {
    name: "app_simular",
    description: "Mostra o que um comando de ESCRITA mudaria, sem propor nada. Use antes de propor muitos itens.",
    inputSchema: { type: "object", required: ["comando"], properties: {
      comando: { type: "string", description: "o nome do comando com ponto, ex.: material.anexarCartoes" },
      argumentos: { type: "object", description: "os argumentos do comando" } } },
  };
  return [estado, simular].concat(appComandos.map((c) => {
    const esq = JSON.parse(JSON.stringify(c.esquema || { type: "object", properties: {} }));
    if (esq.properties) delete esq.properties.agente;      /* o nome vem da conexão, não do argumento */
    return {
      name: nomeFerramenta(c.nome),
      description: String(c.descricao || "") + (c.altera ? " [ESCRITA: vira proposta em 'Para conferir'; nada muda sem o aceite da pessoa. Preencha motivo e fonte.]" : " [LEITURA]"),
      inputSchema: esq,
    };
  }));
}
function textoResultado(obj, erro) {
  return { content: [{ type: "text", text: typeof obj === "string" ? obj : JSON.stringify(obj, null, 2) }], isError: !!erro };
}
function estadoTexto() {
  if (portaErro) return "Este programa não conseguiu abrir a porta " + PORTA + ": " + portaErro + ". Talvez outra cópia (de outro agente) já esteja usando. Feche a outra ou use EAC_PORTA.";
  if (!app) return COMO_LIGAR;
  return "Conectado ao EasyAnkiCards " + (appVersao || "") + ". " + appComandos.length + " comandos. Ler devolve dados; escrever vira proposta que a pessoa aceita em 'Para conferir'. Comece por estado_resumo ou plano_diagnostico.";
}

/* manda um comando ao app e espera a resposta */
function noApp(nome, args, simular) {
  return new Promise((ok) => {
    if (!app) { ok(textoResultado(COMO_LIGAR, true)); return; }
    const id = "c" + (++seq);
    const timer = setTimeout(() => { pendentes.delete(id); ok(textoResultado("O app não respondeu em " + Math.round(PRAZO_MS / 1000) + " s. A página pode estar em segundo plano ou ocupada; tente de novo.", true)); }, PRAZO_MS);
    pendentes.set(id, { ok: (r) => { clearTimeout(timer); ok(textoResultado(r, !(r && r.ok))); }, timer });
    wsEnviar(app, { t: "executar", id, nome, args: args || {}, simular: !!simular });
  });
}
function soltarPendentes(motivo) {
  pendentes.forEach((p) => { clearTimeout(p.timer); p.ok({ ok: false, erro: "desconectado", mensagem: motivo }); });
  pendentes.clear();
}

async function tratar(msg) {
  if (!msg || typeof msg !== "object") return;
  const { id, method, params } = msg;
  const temId = id !== undefined && id !== null;
  if (!method) return;                                    /* resposta a algo que não pedimos: ignora */
  try {
    if (method === "initialize") {
      const ci = (params && params.clientInfo) || {};
      if (!process.env.EAC_AGENTE) cliente = String(ci.title || ci.name || "").slice(0, 40);
      aviso("agente:", cliente || "(sem nome)");
      if (app) wsEnviar(app, { t: "agente", nome: cliente });
      return responder(id, {
        protocolVersion: (params && params.protocolVersion) || "2025-06-18",
        capabilities: { tools: { listChanged: true } },
        serverInfo: { name: "easyankicards", title: "EasyAnkiCards", version: VERSAO },
        instructions: "Ferramentas do EasyAnkiCards, o app de estudo para concurso da pessoa. Chame app_estado primeiro. "
          + "Ler é livre; escrever deixa uma proposta que a pessoa confere e aceita. Nunca invente texto de lei.",
      });
    }
    if (method === "ping") return temId && responder(id, {});
    if (method.startsWith("notifications/")) return;
    if (method === "tools/list") return responder(id, { tools: ferramentas() });
    if (method === "tools/call") {
      const nome = params && params.name, a = (params && params.arguments) || {};
      if (nome === "app_estado") return responder(id, textoResultado(estadoTexto(), !app));
      if (nome === "app_simular") {
        if (!a.comando) return responder(id, textoResultado("Falta 'comando'.", true));
        return responder(id, await noApp(String(a.comando), a.argumentos || {}, true));
      }
      const c = appComandos.find((x) => nomeFerramenta(x.nome) === nome);
      if (!app) return responder(id, textoResultado(COMO_LIGAR, true));
      if (!c) return responder(id, textoResultado("Ferramenta desconhecida: " + nome + ". Veja tools/list.", true));
      return responder(id, await noApp(c.nome, a, false));
    }
    if (method === "resources/list") return responder(id, { resources: [] });
    if (method === "prompts/list") return responder(id, { prompts: [] });
    if (temId) falhar(id, -32601, "método desconhecido: " + method);
  } catch (e) {
    aviso("erro:", e && e.stack);
    if (temId) falhar(id, -32603, "erro interno: " + ((e && e.message) || e));
  }
}

let resto = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (pedaco) => {
  resto += pedaco;
  let i;
  while ((i = resto.indexOf("\n")) >= 0) {
    const linha = resto.slice(0, i).trim();
    resto = resto.slice(i + 1);
    if (!linha) continue;
    let msg;
    try { msg = JSON.parse(linha); } catch (e) { enviar({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "JSON inválido" } }); continue; }
    if (Array.isArray(msg)) msg.forEach(tratar); else tratar(msg);
  }
});
process.stdin.on("end", () => { aviso("o agente fechou; saindo"); sair(); });

/* ---------------- WebSocket (só o necessário, sem biblioteca) ---------------- */
function origemBoa(o) { return !!o && (ORIGENS.indexOf(o) >= 0 || ORIGEM_LOCAL.test(o)); }

function wsEnviar(sock, obj) {
  if (!sock || sock.destroyed) return;
  const dados = Buffer.from(JSON.stringify(obj), "utf8");
  const n = dados.length;
  let cab;
  if (n < 126) cab = Buffer.from([0x81, n]);
  else if (n < 65536) { cab = Buffer.alloc(4); cab[0] = 0x81; cab[1] = 126; cab.writeUInt16BE(n, 2); }
  else { cab = Buffer.alloc(10); cab[0] = 0x81; cab[1] = 127; cab.writeBigUInt64BE(BigInt(n), 2); }
  sock.write(Buffer.concat([cab, dados]));
}
function wsControle(sock, op, corpo) {
  const c = corpo || Buffer.alloc(0);
  if (!sock.destroyed) sock.write(Buffer.concat([Buffer.from([0x80 | op, c.length]), c]));
}

/* lê os quadros que chegaram; devolve o que sobrou no buffer */
function wsLer(sock, buf, aoTexto) {
  while (buf.length >= 2) {
    const fin = (buf[0] & 0x80) !== 0, op = buf[0] & 0x0f, mascara = (buf[1] & 0x80) !== 0;
    let n = buf[1] & 0x7f, p = 2;
    if (n === 126) { if (buf.length < 4) break; n = buf.readUInt16BE(2); p = 4; }
    else if (n === 127) { if (buf.length < 10) break; const g = buf.readBigUInt64BE(2); if (g > BigInt(MAX_MSG)) { sock.destroy(); return Buffer.alloc(0); } n = Number(g); p = 10; }
    if (!mascara) { sock.destroy(); return Buffer.alloc(0); }      /* quadro do navegador sem máscara: protocolo quebrado */
    if (buf.length < p + 4 + n) break;
    const m = buf.slice(p, p + 4), dados = Buffer.from(buf.slice(p + 4, p + 4 + n));
    for (let k = 0; k < n; k++) dados[k] ^= m[k & 3];
    buf = buf.slice(p + 4 + n);
    if (op === 0x8) { wsControle(sock, 0x8); sock.end(); return Buffer.alloc(0); }
    if (op === 0x9) { wsControle(sock, 0xA, dados); continue; }
    if (op === 0xA) continue;
    if (op === 0x1 || op === 0x0) {
      sock._partes = (sock._partes || []).concat([dados]);
      if (fin) { const txt = Buffer.concat(sock._partes).toString("utf8"); sock._partes = []; aoTexto(txt); }
    }
  }
  return buf;
}

function doApp(txt) {
  let m;
  try { m = JSON.parse(txt); } catch (e) { aviso("mensagem do app que não é JSON"); return; }
  if (!m || typeof m !== "object") return;
  if (m.t === "ola" || m.t === "comandos") {
    appComandos = Array.isArray(m.comandos) ? m.comandos.filter((c) => c && typeof c.nome === "string") : [];
    if (m.versao) appVersao = String(m.versao);
    aviso("app conectado:", appVersao, appComandos.length + " comandos");
    enviar({ jsonrpc: "2.0", method: "notifications/tools/list_changed" });
    return;
  }
  if (m.t === "resposta" && pendentes.has(m.id)) {
    const p = pendentes.get(m.id);
    pendentes.delete(m.id);
    p.ok(m.resposta);
  }
}

const servidor = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("eac-mcp " + VERSAO + (app ? " · app conectado" : " · esperando o app") + "\n");
});
servidor.on("upgrade", (req, sock) => {
  const origem = req.headers.origin;
  const chave = req.headers["sec-websocket-key"];
  if (!origemBoa(origem) || !chave || String(req.headers.upgrade || "").toLowerCase() !== "websocket") {
    aviso("conexão recusada de", origem || "(sem origem)");
    sock.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
    return;
  }
  const aceite = crypto.createHash("sha1").update(chave + WS_GUID).digest("base64");
  sock.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + aceite + "\r\n\r\n");
  sock.setNoDelay(true);
  if (app && app !== sock) { aviso("outra aba do app conectou; a anterior sai"); try { wsControle(app, 0x8); app.end(); } catch (e) {} soltarPendentes("Outra aba do app assumiu a conexão."); }
  app = sock;
  let buf = Buffer.alloc(0);
  sock.on("data", (d) => {
    buf = Buffer.concat([buf, d]);
    if (buf.length > MAX_MSG + 16) { sock.destroy(); return; }
    buf = wsLer(sock, buf, doApp);
  });
  const fim = () => {
    if (app !== sock) return;
    app = null; appComandos = []; appVersao = "";
    aviso("o app desconectou");
    soltarPendentes("O app fechou ou desligou a conexão antes de responder.");
    enviar({ jsonrpc: "2.0", method: "notifications/tools/list_changed" });
  };
  sock.on("close", fim);
  sock.on("error", fim);
  wsEnviar(sock, { t: "ola", agente: cliente, versao: VERSAO });
});
servidor.on("error", (e) => {
  portaErro = e && e.code === "EADDRINUSE" ? "a porta já está em uso" : ((e && e.message) || String(e));
  aviso("não abri a porta", PORTA + ":", portaErro);
});
servidor.listen(PORTA, "127.0.0.1", () => aviso("esperando o app em ws://127.0.0.1:" + PORTA));

function sair() {
  try { if (app) { wsControle(app, 0x8); app.end(); } } catch (e) {}
  try { servidor.close(); } catch (e) {}
  setTimeout(() => process.exit(0), 50);
}
process.on("SIGINT", sair);
process.on("SIGTERM", sair);
