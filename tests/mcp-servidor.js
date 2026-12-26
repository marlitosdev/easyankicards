/* =====================================================================
 * O PROGRAMA eac-mcp.js DE PONTA A PONTA (19.314.0)
 *
 * Roda o programa de verdade (docs/mcp/eac-mcp.js) numa porta de teste. Um AGENTE FALSO fala MCP pelo stdin/stdout e
 * um APP FALSO conecta pelo WebSocket do Node, como a aba do navegador faria.
 *
 * O QUE PRECISA SER VERDADE:
 *  S1. initialize: devolve o servidor, a capacidade de avisar mudança de ferramentas e instruções; o nome do agente
 *      vem do clientInfo. ping responde; método desconhecido dá -32601; JSON quebrado dá -32700 sem derrubar.
 *  S2. Sem o app: só app_estado, que explica como ligar; chamar outra ferramenta dá isError com o mesmo caminho.
 *  S3. Só o endereço do app conecta: outra origem ou nenhuma é recusada.
 *  S4. O app conecta: recebe o "ola" com o nome do agente; manda os comandos; o agente recebe list_changed e as
 *      ferramentas aparecem com "_" no lugar do ponto, o esquema sem "agente", e a marca de leitura ou escrita. O título
 *      e o aviso de "só lê" (19.331.0) são o que o Claude mostra ao pedir licença; o app antigo, sem título, não quebra.
 *  S5. tools/call vira "executar" no app, com os argumentos; a resposta volta como texto JSON; ok:false vira isError.
 *  S6. app_simular manda simular:true.
 *  S7. O app cai no meio de um pedido: o agente recebe isError na hora, e as ferramentas somem (list_changed).
 *  S8. Mensagens grandes (acima de 64 KB) nos dois sentidos.
 *  S9. A saída padrão só tem JSON-RPC, uma mensagem por linha.
 *  S10. --config mostra o trecho do Claude Desktop com o caminho do próprio arquivo.
 *  S12. O comando pronto (19.325.0): prompts/list mostra "pedidos"; prompts/get traz o texto, que manda parar; nome errado dá -32602.
 *  S13. --skill grava o /easyankicards, regrava o próprio, não mexe no de outra pessoa; --tirar-skill apaga.
 *  S11. Prazo: o app não respondeu, o agente recebe isError e o pedido não fica pendurado.
 * ===================================================================== */
const fs = require("fs");
const { spawn, execFileSync } = require("child_process");
const path = require("path");
const { portaLivre } = require("./porta-livre.js");

const PROG = path.join(__dirname, "..", "docs", "mcp", "eac-mcp.js");
const ORIGEM = "https://marlitosdev.github.io";

function iniciar(porta, extra) {
  const p = spawn(process.execPath, [PROG], { env: Object.assign({}, process.env, { EAC_PORTA: String(porta) }, extra || {}) });
  const s = { p, linhas: [], esperas: [], err: "" };
  let resto = "";
  p.stdout.setEncoding("utf8");
  p.stdout.on("data", (d) => {
    resto += d;
    let i;
    while ((i = resto.indexOf("\n")) >= 0) {
      const l = resto.slice(0, i); resto = resto.slice(i + 1);
      s.linhas.push(l);
      let m = null; try { m = JSON.parse(l); } catch (e) {}
      s.esperas = s.esperas.filter((w) => { if (m && w.f(m)) { w.ok(m); return false; } return true; });
    }
  });
  p.stderr.on("data", (d) => { s.err += d; });
  s.mandar = (o) => p.stdin.write((typeof o === "string" ? o : JSON.stringify(o)) + "\n");
  s.esperar = (f, ms) => new Promise((ok, falha) => {
    const ja = s.linhas.map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).find((m) => m && f(m) && !m.__visto);
    if (ja) { ja.__visto = true; return ok(ja); }
    const t = setTimeout(() => falha(new Error("tempo esgotado esperando a resposta")), ms || 4000);
    s.esperas.push({ f, ok: (m) => { clearTimeout(t); ok(m); } });
  });
  let n = 100;
  s.pedir = async (method, params) => { const id = ++n; s.mandar({ jsonrpc: "2.0", id, method, params }); return s.esperar((m) => m.id === id); };
  return s;
}
function conectar(porta, origem) {
  return new Promise((ok) => {
    const ws = new WebSocket("ws://127.0.0.1:" + porta, origem === null ? undefined : { headers: { Origin: origem } });
    const r = { ws, msgs: [], aberto: false, fechou: false };
    ws.onopen = () => { r.aberto = true; ok(r); };
    ws.onmessage = (e) => { r.msgs.push(JSON.parse(e.data)); r.aoMsg && r.aoMsg(JSON.parse(e.data)); };
    ws.onerror = () => { if (!r.aberto) ok(r); };
    ws.onclose = () => { r.fechou = true; if (!r.aberto) ok(r); };
  });
}
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function ateQue(f, ms) { const fim = Date.now() + (ms || 3000); while (Date.now() < fim) { if (f()) return true; await espera(20); } return false; }

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const porta = await portaLivre([0, 1]);
  const s = iniciar(porta);
  try {
    await ateQue(() => /esperando o app/.test(s.err), 4000);

    /* ---- S1 ---- */
    const ini = await s.pedir("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "claude-code", title: "Claude Code", version: "1" } });
    ok(ini.result && ini.result.serverInfo.name === "easyankicards" && ini.result.capabilities.tools.listChanged === true && ini.result.protocolVersion === "2025-06-18"
      && /app_estado/.test(ini.result.instructions), "S1a initialize: " + JSON.stringify(ini));
    s.mandar({ jsonrpc: "2.0", method: "notifications/initialized" });
    ok((await s.pedir("ping")).result && true, "S1b ping");
    const desc = await s.pedir("algo/inexistente");
    ok(desc.error && desc.error.code === -32601, "S1c método desconhecido: " + JSON.stringify(desc));
    s.mandar("{isto não é json");
    const q = await s.esperar((m) => m.error && m.error.code === -32700);
    ok(q && (await s.pedir("ping")).result, "S1d JSON quebrado derrubou o programa");

    /* ---- S12 ---- */
    {
      const pl = await s.pedir("prompts/list", {}), pg = await s.pedir("prompts/get", { name: "pedidos" }), pe = await s.pedir("prompts/get", { name: "x" });
      ok(pl.result.prompts.length === 1 && pl.result.prompts[0].name === "pedidos" && !pl.result.prompts[0].texto && pl.result.prompts[0].description, "S12 a lista: " + JSON.stringify(pl));
      const m = pg.result && pg.result.messages[0];
      ok(m && m.role === "user" && m.content.type === "text" && /pedidos_proximo[\s\S]*pedidos_concluir[\s\S]*pare[\s\S]*Não fique esperando/.test(m.content.text), "S12 o texto: " + JSON.stringify(pg));
      ok(pe.error && pe.error.code === -32602, "S12 nome errado: " + JSON.stringify(pe));
    }
    /* ---- S2 ---- */
    const l0 = await s.pedir("tools/list");
    ok(l0.result.tools.length === 1 && l0.result.tools[0].name === "app_estado", "S2a sem o app, ferramentas demais: " + JSON.stringify(l0.result.tools.map((x) => x.name)));
    const e0 = await s.pedir("tools/call", { name: "app_estado", arguments: {} });
    ok(e0.result.isError === true && /botão IA \(no alto\) › Claude/.test(e0.result.content[0].text), "S2b app_estado sem o app: " + JSON.stringify(e0.result));
    const c0 = await s.pedir("tools/call", { name: "editais_listar", arguments: {} });
    ok(c0.result.isError === true && /não está conectado/.test(c0.result.content[0].text), "S2c ferramenta sem o app: " + JSON.stringify(c0.result));

    /* ---- S3 ---- */
    const mau = await conectar(porta, "https://outro-site.example");
    ok(!mau.aberto, "S3a outra origem conectou");
    const sem = await conectar(porta, null);
    ok(!sem.aberto, "S3b conexão sem origem conectou");
    ok(/conexão recusada de https:\/\/outro-site\.example/.test(s.err), "S3c a recusa não ficou no aviso");
    /* só dentro do computador: pelo endereço da rede (se houver um), a porta nem atende */
    const ip = Object.values(require("os").networkInterfaces()).flat().find((x) => x && x.family === "IPv4" && !x.internal);
    if (ip) {
      const atendeu = await new Promise((r) => { const q = require("http").get({ host: ip.address, port: porta, timeout: 1500 }, () => r(true)); q.on("error", () => r(false)); q.on("timeout", () => { q.destroy(); r(false); }); });
      ok(!atendeu, "S3d o programa atende pela rede (" + ip.address + "), não só dentro do computador");
    }
    ok(/servidor\.listen\(PORTA, "127\.0\.0\.1"/.test(require("fs").readFileSync(PROG, "utf8")), "S3e o programa não escuta só em 127.0.0.1");

    /* ---- S4 ---- */
    const app = await conectar(porta, ORIGEM);
    ok(app.aberto, "S4a o app não conectou");
    await ateQue(() => app.msgs.length > 0);
    ok(app.msgs[0] && app.msgs[0].t === "ola" && app.msgs[0].agente === "Claude Code", "S4b o 'ola' para o app: " + JSON.stringify(app.msgs[0]));
    const grande = "x".repeat(70000);
    const comandos = [
      { nome: "editais.listar", descricao: "Os editais.", altera: false, esquema: { type: "object", properties: {} } },
      { nome: "material.anexarCartoes", titulo: "Propor cartões novos num tópico", descricao: "Cartões novos num tópico. " + grande, altera: true,
        esquema: { type: "object", required: ["texto"], properties: { texto: { type: "string" }, motivo: { type: "string" }, agente: { type: "string" } } } },
    ];
    app.ws.send(JSON.stringify({ t: "ola", versao: "19.314.0", comandos }));
    ok(!!(await s.esperar((m) => m.method === "notifications/tools/list_changed")), "S4c o agente não soube das ferramentas novas");
    const l1 = await s.pedir("tools/list");
    const nomes = l1.result.tools.map((x) => x.name);
    ok(nomes.join() === "app_estado,app_simular,editais_listar,material_anexarCartoes", "S4d as ferramentas: " + nomes);
    const fa = l1.result.tools.find((x) => x.name === "material_anexarCartoes");
    ok(fa && !fa.inputSchema.properties.agente && fa.inputSchema.required[0] === "texto" && /ESCRITA/.test(fa.description) && fa.description.length > 70000,
      "S4e o esquema e a marca da escrita (e a mensagem grande do app)");
    ok(/LEITURA/.test(l1.result.tools.find((x) => x.name === "editais_listar").description), "S4f a marca da leitura");
    const fl = l1.result.tools.find((x) => x.name === "editais_listar");
    ok(fa.title === "Propor cartões novos num tópico" && fa.annotations.readOnlyHint === false && fa.annotations.destructiveHint === false && fl.title === "editais.listar" && fl.annotations.readOnlyHint === true && !("destructiveHint" in fl.annotations), "S4h o título e o aviso: " + JSON.stringify([fa.title, fa.annotations, fl.title, fl.annotations]));
    const e1 = await s.pedir("tools/call", { name: "app_estado", arguments: {} });
    ok(!e1.result.isError && /Conectado ao EasyAnkiCards 19\.314\.0/.test(e1.result.content[0].text), "S4g app_estado conectado: " + JSON.stringify(e1.result));

    /* ---- S5, S8 ---- */
    app.aoMsg = (m) => {
      if (m.t !== "executar") return;
      if (m.nome === "editais.listar") app.ws.send(JSON.stringify({ t: "resposta", id: m.id, resposta: { ok: true, comando: m.nome, resultado: { eco: m.args, grande: "y".repeat(80000) } } }));
      if (m.nome === "material.anexarCartoes") app.ws.send(JSON.stringify({ t: "resposta", id: m.id, resposta: m.simular ? { ok: true, simulado: true } : { ok: false, erro: "sem_permissao", mensagem: "bloqueado" } }));
    };
    const c1 = await s.pedir("tools/call", { name: "editais_listar", arguments: { busca: "fisco", longo: "z".repeat(70000) } });
    const ex1 = app.msgs.find((m) => m.t === "executar" && m.nome === "editais.listar");
    ok(ex1 && ex1.args.busca === "fisco" && ex1.args.longo.length === 70000 && ex1.simular === false, "S5a o pedido no app: " + JSON.stringify(ex1 || {}).slice(0, 120));
    const j1 = JSON.parse(c1.result.content[0].text);
    ok(!c1.result.isError && j1.ok && j1.resultado.eco.busca === "fisco" && j1.resultado.grande.length === 80000, "S5b/S8 a resposta grande voltou");
    const c2 = await s.pedir("tools/call", { name: "material_anexarCartoes", arguments: { texto: "a :: b" } });
    ok(c2.result.isError === true && /sem_permissao/.test(c2.result.content[0].text), "S5c ok:false sem isError: " + JSON.stringify(c2.result));
    const c3 = await s.pedir("tools/call", { name: "ferramenta_nenhuma", arguments: {} });
    ok(c3.result.isError && /desconhecida/.test(c3.result.content[0].text), "S5d ferramenta desconhecida");

    /* ---- S6 ---- */
    const c4 = await s.pedir("tools/call", { name: "app_simular", arguments: { comando: "material.anexarCartoes", argumentos: { texto: "c :: d" } } });
    const ex4 = app.msgs.filter((m) => m.t === "executar" && m.nome === "material.anexarCartoes").pop();
    ok(ex4 && ex4.simular === true && ex4.args.texto === "c :: d" && !c4.result.isError, "S6 a simulação: " + JSON.stringify(ex4));

    /* ---- S7 ---- */
    app.aoMsg = null;
    const pend = s.pedir("tools/call", { name: "editais_listar", arguments: {} });
    await ateQue(() => app.msgs.filter((m) => m.t === "executar").length >= 4);
    app.ws.close();
    const c5 = await pend;
    ok(c5.result.isError && /fechou/.test(c5.result.content[0].text), "S7a o pedido não foi solto quando o app caiu: " + JSON.stringify(c5.result));
    await s.esperar((m) => m.method === "notifications/tools/list_changed");
    const l2 = await s.pedir("tools/list");
    ok(l2.result.tools.length === 1, "S7b as ferramentas não sumiram com o app");

    /* ---- S9 ---- */
    ok(s.linhas.every((l) => { try { const m = JSON.parse(l); return m.jsonrpc === "2.0"; } catch (e) { return false; } }), "S9 saída padrão com algo que não é JSON-RPC");
  } catch (e) {
    falhas.push("ERRO " + (e && e.stack) + "\nstderr: " + s.err.slice(-500));
  } finally {
    s.p.kill();
  }

  /* ---- S10 ---- */
  const cfg = execFileSync(process.execPath, [PROG, "--config"], { encoding: "utf8" });
  const j = JSON.parse(cfg.slice(0, cfg.indexOf("\n}\n") + 2));
  ok(j.mcpServers.easyankicards.command === "node" && j.mcpServers.easyankicards.args[0] === PROG && /claude_desktop_config\.json/.test(cfg), "S10 --config: " + cfg.slice(0, 200));

  /* ---- S13: --skill, numa pasta de faz de conta ---- */
  {
    const casa = fs.mkdtempSync(path.join(require("os").tmpdir(), "eac-skill-")), arq = path.join(casa, "skills", "easyankicards", "SKILL.md");
    const roda = (op) => { try { return { c: 0, s: execFileSync(process.execPath, [PROG, op], { encoding: "utf8", env: Object.assign({}, process.env, { CLAUDE_CONFIG_DIR: casa }), timeout: 10000 }) }; } catch (e) { return { c: e.status, s: String(e.stdout) }; } };
    try {
      ok(/não estava instalado/.test(roda("--tirar-skill").s) && !fs.existsSync(arq), "S13a tirar sem ter");
      const a = roda("--skill"), txt = fs.existsSync(arq) ? fs.readFileSync(arq, "utf8") : "";
      ok(a.c === 0 && /^Pronto/.test(a.s) && /^---\nname: easyankicards\ndescription: [^\n]{40,1000}\nargument-hint: "[^"]+"\n---\n/.test(txt) && !/^description:.*: /m.test(txt.replace(/^description: /m, "description:")), "S13b o arquivo: " + a.s + txt.slice(0, 200));
      ok(/\$ARGUMENTS/.test(txt) && /digitou só \/easyankicards, chame menu_ver/.test(txt) && /pedidos_criar/.test(txt) && /pedidos_concluir/.test(txt) && /Não fique esperando/.test(txt) && !/próximos tópicos/.test(txt), "S13c o que a skill manda");
      fs.appendFileSync(arq, "velho"); ok(roda("--skill").c === 0 && fs.readFileSync(arq, "utf8") === txt, "S13d não atualizou a própria");
      fs.writeFileSync(arq, "escrito pela pessoa");
      const b = roda("--skill"), d = roda("--tirar-skill");
      ok(b.c === 1 && d.c === 1 && /Não mexi/.test(b.s) && fs.readFileSync(arq, "utf8") === "escrito pela pessoa", "S13e mexeu no arquivo da pessoa: " + b.s);
      fs.writeFileSync(arq, txt); ok(roda("--tirar-skill").c === 0 && !fs.existsSync(arq) && !fs.existsSync(path.dirname(arq)), "S13f não apagou");
    } finally { fs.rmSync(casa, { recursive: true, force: true }); }
  }

  /* ---- S11 ---- */
  const porta2 = porta + 1;
  const s2 = iniciar(porta2, { EAC_PRAZO_MS: "300" });
  try {
    await ateQue(() => /esperando o app/.test(s2.err), 4000);
    await s2.pedir("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "x" } });
    const app2 = await conectar(porta2, "http://localhost:8765");
    ok(app2.aberto, "S11a o app servido no próprio computador não conectou");
    app2.ws.send(JSON.stringify({ t: "ola", versao: "1", comandos: [{ nome: "editais.listar", descricao: "", altera: false, esquema: { type: "object", properties: {} } }] }));
    await s2.esperar((m) => m.method === "notifications/tools/list_changed");
    const c = await s2.pedir("tools/call", { name: "editais_listar", arguments: {} });
    ok(c.result.isError && /não respondeu/.test(c.result.content[0].text), "S11b o prazo: " + JSON.stringify(c.result));
    app2.ws.close();
  } catch (e) {
    falhas.push("ERRO S11 " + (e && e.stack));
  } finally {
    s2.p.kill();
  }
  return falhas;
}

module.exports = { testes };
