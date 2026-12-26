/* =====================================================================
 * A EXTENSÃO DO CLAUDE, docs/mcp/easyankicards.mcpb (19.331.0)
 *
 * O QUE PRECISA SER VERDADE:
 *  X1. O pacote publicado está em dia com o programa, o ícone e os comandos do app. (Reprovou? node scripts/extensao.js)
 *  X2. O manifesto segue o esquema 0.3: só chaves conhecidas (o Claude recusa a extensão com outra), tudo o que é obrigatório,
 *      endereços https, a versão do programa e a que o app espera, e os arquivos citados existem no pacote.
 *  X3. Nada da pessoa dentro do pacote: caminho do computador, e-mail, número de documento, chave.
 *  X4. O ZIP: montar duas vezes dá o mesmo arquivo, abre de volta igual, e um byte trocado é percebido.
 *  X5. Instalada e com o app fechado, o Claude já vê todas as ferramentas, com título em português; chamar uma diz como abrir
 *      o app, com o endereço. Na saída, só o protocolo.
 *  X6. Quem só lê diz que só lê; quem propõe ou grava diz que não. O título conta a mesma história.
 *  X7. Com o app aberto vale a lista dele, e a conversa chega ao app como vinda da extensão; fechou, volta a do pacote.
 *  X8. Fora da extensão, um comandos.json ao lado do programa é ignorado (Downloads recebe arquivo de qualquer site).
 *  X9. Funciona num hospedeiro que troca a entrada e a saída do Node, como o Claude faz.
 * ===================================================================== */
const { spawn, fork } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const E = require("../scripts/extensao.js");
const { portaLivre } = require("./porta-livre.js");
const { rodar } = require("./fumaca.js");
const src = (a) => fs.readFileSync(path.join(__dirname, "..", "docs", a), "utf8");
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function ateQue(f, ms) { const fim = Date.now() + (ms || 5000); while (Date.now() < fim) { if (f()) return true; await espera(15); } return false; }

/* o esquema 0.3 (github.com/modelcontextprotocol/mcpb, schemas/mcpb-manifest-v0.3.schema.json, lido em 24/12/2026) */
const CHAVES = {
  "": ["manifest_version", "name", "display_name", "version", "description", "long_description", "author", "repository", "homepage", "documentation", "support", "icon", "icons",
    "screenshots", "localization", "server", "tools", "tools_generated", "prompts", "prompts_generated", "keywords", "license", "privacy_policies", "compatibility", "user_config"],
  author: ["name", "email", "url"], server: ["type", "entry_point", "mcp_config"], mcp_config: ["command", "args", "env"],
  tools: ["name", "description"], compatibility: ["claude_desktop", "platforms", "runtimes"], runtimes: ["python", "node"],
};
/* quem grava algo no app sem propor: se o nome de uma destas aparece num comando "só de leitura", falta mexe: true */
const GRAVA = /\b(estMudar|estPropor|pdMudar|pdGravar|pdAdicionar|pdPegar|cnfCorrigir|qsGravar|matGravar\w*|setItem)\(/;
const HOSPEDEIRO = `
const { PassThrough, Writable } = require("stream"), { pathToFileURL } = require("url");
const entra = new PassThrough();
Object.defineProperty(process, "stdin", { value: entra, configurable: true });
Object.defineProperty(process, "stdout", { value: new Writable({ write(c, e, f) { process.send(String(c)); f(); } }), configurable: true });
process.on("message", (m) => entra.write(m));
import(pathToFileURL(process.argv[2]).href).catch((e) => { process.stderr.write("FALHOU " + e.stack); process.exit(3); });
`;

/* fala MCP com o programa. canal: { manda(texto), ouve(fn) } */
function falar(p, manda) {
  const s = { p, err: "", lixo: [], msgs: [], esp: new Map(), n: 0 };
  let resto = "";
  s.chegou = (d) => {
    resto += d;
    let i;
    while ((i = resto.indexOf("\n")) >= 0) {
      const l = resto.slice(0, i); resto = resto.slice(i + 1);
      let m = null; try { m = JSON.parse(l); } catch (e) { s.lixo.push(l); continue; }
      s.msgs.push(m);
      if (s.esp.has(m.id)) { s.esp.get(m.id)(m.result || m); s.esp.delete(m.id); }
    }
  };
  p.stderr.on("data", (d) => { s.err += d; });
  s.pedir = (method, params) => new Promise((ok, no) => {
    const id = ++s.n, t = setTimeout(() => no(new Error("sem resposta a " + method + "\n" + s.err)), 9000);
    s.esp.set(id, (r) => { clearTimeout(t); ok(r); });
    manda(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
  s.iniciar = (nome) => s.pedir("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: nome || "claude-ai", version: "0.1.0" } });
  s.ferramentas = async () => (await s.pedir("tools/list")).tools;
  return s;
}
/* como o manifesto manda: o comando, os argumentos com a pasta no lugar, e só as variáveis dele */
function pelaExtensao(m, pasta, porta) {
  const c = m.server.mcp_config, args = c.args.map((x) => x.split("${__dirname}").join(pasta));
  const p = spawn(c.command === "node" ? process.execPath : c.command, args, { env: Object.assign({}, process.env, { EAC_PORTA: String(porta) }, c.env), cwd: os.homedir() });
  const s = falar(p, (t) => p.stdin.write(t));
  p.stdout.setEncoding("utf8"); p.stdout.on("data", s.chegou);
  return s;
}
async function abrirApp(porta, comandos) {
  const a = { msgs: [], lista: null };
  a.ws = new WebSocket("ws://127.0.0.1:" + porta, { headers: { Origin: "https://marlitosdev.github.io" } });
  a.ws.onmessage = (e) => { const x = JSON.parse(e.data); a.msgs.push(x); if (x.conversas) a.lista = x.conversas; if (x.t === "conversas") a.lista = x.lista; };
  if (!(await new Promise((r) => { a.ws.onopen = () => r(true); a.ws.onerror = () => r(false); }))) return null;
  a.ws.send(JSON.stringify({ t: "ola", versao: "99.0.0", comandos, conversas: true }));
  return a;
}

async function testes() {
  const falhas = [], vivos = [], pasta = fs.mkdtempSync(path.join(os.tmpdir(), "eac-ext-"));
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const porta = await portaLivre([0, 1000, 2000, 3000]);
  try {
    const { janela } = rodar(), comandos = JSON.parse(JSON.stringify(janela.eac.comandos())), nome = (c) => c.nome.replace(/\./g, "_");
    const PG = /const VERSAO = "([^"]+)"/.exec(src("mcp/eac-mcp.js"))[1];

    /* ---- X1 ---- */
    const velhos = E.velhos(comandos);
    ok(velhos.length === 0, "X1 o pacote publicado está velho (" + velhos.join(", ") + "). Rode: node scripts/extensao.js");
    const bruto = fs.readFileSync(E.SAIDA), Z = E.deszipar(bruto), m = JSON.parse(Z["manifest.json"]);

    /* ---- X2 ---- */
    const alheias = (o, k) => Object.keys(o).filter((x) => CHAVES[k].indexOf(x) < 0);
    const fora = [].concat(alheias(m, ""), alheias(m.author, "author"), alheias(m.server, "server"), alheias(m.server.mcp_config, "mcp_config"), alheias(m.compatibility, "compatibility"),
      alheias(m.compatibility.runtimes, "runtimes"), ...m.tools.map((x) => alheias(x, "tools")));
    ok(!fora.length, "X2a chave que o esquema não conhece, e o Claude recusa a extensão: " + fora.join(", "));
    ok(m.manifest_version === "0.3" && ["name", "version", "description"].every((k) => typeof m[k] === "string" && m[k]) && m.author.name && m.server.type === "node" && m.server.mcp_config.command === "node", "X2b falta o obrigatório");
    ok([m.author.url, m.homepage, m.documentation, m.support].every((u) => /^https:\/\/[a-z.]+\/marlitosdev|^https:\/\/marlitosdev\.github\.io\//.test(u)), "X2c endereço estranho: " + [m.author.url, m.homepage, m.documentation, m.support]);
    ok(m.version === PG && /const PM_PROG = "([^"]+)"/.exec(src("ponte-mcp.js"))[1] === PG && JSON.parse(Z["server/package.json"]).version === PG && JSON.parse(Z["server/package.json"]).type === "commonjs", "X2d versões diferentes: " + m.version + " " + PG);
    const vars = m.server.mcp_config.args.concat(Object.values(m.server.mcp_config.env)).join(" ").match(/\$\{[^}]*\}/g) || [];
    ok(vars.every((v) => v === "${__dirname}") && Object.values(m.server.mcp_config.env).every((v) => typeof v === "string"), "X2e variável que o Claude não troca: " + vars);
    ok(!!Z[m.server.entry_point] && m.server.mcp_config.args[0] === "${__dirname}/" + m.server.entry_point, "X2f o manifesto aponta para um arquivo que não está no pacote");
    const png = Z[m.icon];
    ok(png && png.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" && png.readUInt32BE(16) === 512 && png.readUInt32BE(20) === 512, "X2g o ícone não é um PNG de 512×512");
    ok(m.compatibility.platforms.every((x) => ["win32", "darwin", "linux"].indexOf(x) >= 0) && m.tools.length === comandos.length + 2, "X2h plataformas ou lista de ferramentas");
    ok(/Nada entra no seu material sem o seu aceite/.test(m.long_description) && /não usa a internet/.test(m.long_description), "X2i a apresentação não diz o que a pessoa precisa saber");

    /* ---- X3 ---- */
    Object.keys(Z).filter((n) => !/\.png$/.test(n)).forEach((n) => {
      const s = String(Z[n]), achou = s.match(/[A-Za-z]:\\{1,2}Users\\{1,2}(?!Você|\$|<)[^\s"\\]+|\/(?:home|Users)\/[a-z]+|[\w.+-]+@[\w-]+\.[a-z]{2,}|(?<!\d)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)|\bAIza[\w-]{10,}|\bAQ\.[\w-]{10,}/g);
      ok(!achou, "X3 dado pessoal ou chave em " + n + ": " + achou);
      ok([os.homedir(), os.homedir().replace(/\\/g, "/"), os.homedir().replace(/\\/g, "\\\\")].every((x) => s.indexOf(x) < 0), "X3b a pasta pessoal deste computador em " + n);
    });

    /* ---- X4 ---- */
    const L = E.conteudo(comandos), um = E.zipar(L), dois = E.zipar(L), volta = E.deszipar(um);
    ok(um.equals(dois) && L.every(([n, d]) => volta[n].equals(d)) && Object.keys(volta).length === L.length, "X4a montar de novo mudou o arquivo, ou ele não abre igual");
    const mexido = Buffer.from(um); mexido[mexido.indexOf("icon.png") + 60] ^= 255;
    let viu = ""; try { E.deszipar(mexido); } catch (e) { viu = String(e.message || e); }
    ok(!!viu, "X4b um byte trocado passou");
    const soma = Buffer.from(um); soma[um.readUInt32LE(um.length - 6) + 16] ^= 255;      /* a soma do primeiro arquivo, no índice */
    viu = ""; try { E.deszipar(soma); } catch (e) { viu = String(e.message || e); }
    ok(/soma errada em manifest\.json/.test(viu), "X4d a soma não é conferida: " + viu);
    ok(L.every(([n]) => /^[a-z/._-]+$/i.test(n) && n.indexOf("..") < 0), "X4c nome de arquivo estranho no pacote");

    /* ---- X6: os títulos e o que cada comando diz de si ---- */
    const mexem = comandos.filter((c) => c.mexe).map((c) => c.nome).join();
    ok(mexem === "ajuda.ler,esteira.corrigir,pedidos.concluir,pedidos.criar,pedidos.proximo", "X6a os que gravam sem propor: " + mexem);
    const ruins = comandos.filter((c) => !c.titulo || c.titulo.length > 60 || (c.altera ? !/^(Propor|Perguntar) /.test(c.titulo) : !c.mexe && !/^(Ver|Ler) /.test(c.titulo)));
    ok(!ruins.length && new Set(comandos.map((c) => c.titulo)).size === comandos.length, "X6b título que falta, repete ou promete outra coisa: " + ruins.map((c) => c.nome + "=" + c.titulo).join(" | "));
    let vistos = 0;
    fs.readdirSync(path.join(__dirname, "..", "docs")).filter((f) => /\.js$/.test(f)).forEach((f) => src(f).split(/^eacComando\("/m).slice(1).forEach((b) => {
      const n = b.slice(0, b.indexOf('"')), c = comandos.find((x) => x.nome === n), corpo = b.slice(0, (b.search(/^\}\);/m) + 1 || b.length + 1) - 1);
      if (!c) return;
      vistos++;
      if (!c.altera && !c.mexe) ok(!GRAVA.test(corpo), "X6c " + n + " grava (" + (GRAVA.exec(corpo) || [])[1] + ") e se diz só leitura: falta mexe: true");
    }));
    ok(vistos === comandos.length, "X6d não li a definição de todos os comandos: " + vistos + " de " + comandos.length);

    /* ---- X5 ---- */
    Object.keys(Z).forEach((n) => { const a = path.join(pasta, n); fs.mkdirSync(path.dirname(a), { recursive: true }); fs.writeFileSync(a, Z[n]); });
    const s = pelaExtensao(m, pasta, porta); vivos.push(s.p);
    ok((await s.iniciar()).serverInfo.version === PG && await ateQue(() => /esperando o app/.test(s.err)), "X5a não abriu: " + s.err);
    const F = await s.ferramentas(), acha = (n) => F.find((x) => x.name === n);
    ok(F.length === comandos.length + 2 && comandos.every((c) => acha(nome(c)) && acha(nome(c)).title === c.titulo), "X5b com o app fechado, o Claude não vê as ferramentas: " + F.length);
    const diz = await s.pedir("tools/call", { name: "editais_listar", arguments: {} }), est = await s.pedir("tools/call", { name: "app_estado", arguments: {} });
    ok([diz, est].every((r) => r.isError && r.content[0].text.indexOf("https://marlitosdev.github.io/easyankicards/") > 0 && /não está conectado/.test(r.content[0].text)), "X5c não disse como abrir o app: " + JSON.stringify(diz));
    comandos.concat({ nome: "app.estado" }, { nome: "app.simular" }).forEach((c) => {
      const a = (acha(nome(c)) || {}).annotations || {}, le = !c.altera && !c.mexe;
      ok(a.readOnlyHint === le && a.openWorldHint === false && (le ? a.destructiveHint === undefined : a.destructiveHint === false) && a.title === acha(nome(c)).title, "X6e " + c.nome + " mente sobre o que faz: " + JSON.stringify(a));
    });
    ok(/grava só no app/.test(acha("pedidos_criar").description) && /\[LEITURA\]$/.test(acha("editais_listar").description) && /ESCRITA/.test(acha("cartoes_mover").description), "X6f a descrição");

    /* ---- X7 ---- */
    const novo = { nome: "novo.comando", titulo: "Ver a novidade", descricao: "x", altera: false, mexe: false, esquema: { type: "object", properties: {} } };
    const app = await abrirApp(porta, [novo]);
    ok(!!app && await ateQue(() => s.msgs.some((x) => x.method === "notifications/tools/list_changed")), "X7a o app não entrou");
    ok((await s.ferramentas()).map((x) => x.name).join() === "app_estado,app_simular,novo_comando", "X7b com o app aberto, a lista não é a dele");
    ok(await ateQue(() => app.lista && app.lista.length === 1) && app.lista[0].jeito === "extensao" && app.lista[0].nome === "claude-ai" && app.lista[0].versao === PG, "X7c a conversa chegou sem dizer que é da extensão: " + JSON.stringify(app.lista));
    /* outra conversa, também da extensão, entra pela primeira e leva o jeito */
    const s2 = pelaExtensao(m, pasta, porta); vivos.push(s2.p);
    await s2.iniciar("Claude Code");
    ok(await ateQue(() => app.lista.length === 2) && app.lista.every((c) => c.jeito === "extensao"), "X7d a segunda conversa: " + JSON.stringify(app.lista));
    app.ws.close();
    ok(await ateQue(() => /o app desconectou/.test(s.err)) && (await s.ferramentas()).length === comandos.length + 2, "X7e o app fechou e as ferramentas sumiram");
    ok(!s.lixo.length && !s2.lixo.length && !/lista que vem no pacote/.test(s.err), "X5d escreveu fora do protocolo: " + s.lixo.join(" ") + s.err);

    /* ---- X8 ---- */
    const solto = Object.assign({}, m, { server: Object.assign({}, m.server, { mcp_config: Object.assign({}, m.server.mcp_config, { env: {} }) }) });
    const s3 = pelaExtensao(solto, pasta, porta + 1000); vivos.push(s3.p);
    await s3.iniciar();
    ok((await s3.ferramentas()).map((x) => x.name).join() === "app_estado", "X8 fora da extensão, leu o comandos.json que estava ao lado");
    fs.writeFileSync(path.join(pasta, "server", "comandos.json"), "{quebrado");
    const s4 = pelaExtensao(m, pasta, porta + 2000); vivos.push(s4.p);
    await s4.iniciar();
    ok((await s4.ferramentas()).length === 1 && /lista que vem no pacote não abriu/.test(s4.err), "X8b a lista estragada derrubou o programa ou passou calada: " + s4.err);

    /* ---- X9 ---- */
    const h = path.join(pasta, "hospedeiro.cjs"); fs.writeFileSync(h, HOSPEDEIRO); fs.writeFileSync(path.join(pasta, "server", "comandos.json"), Z["server/comandos.json"]);
    const p5 = fork(h, [path.join(pasta, m.server.entry_point)], { env: Object.assign({}, process.env, { EAC_PORTA: String(porta + 3000) }, m.server.mcp_config.env), silent: true }); vivos.push(p5);
    const s5 = falar(p5, (t) => p5.send(t)); p5.on("message", s5.chegou);
    ok((await s5.iniciar()).serverInfo.name === "easyankicards" && (await s5.ferramentas()).length === comandos.length + 2, "X9 com a entrada e a saída trocadas, não responde: " + s5.err);
  } catch (e) { falhas.push("X? " + ((e && e.stack) || e)); }
  finally {
    vivos.forEach((p) => { try { p.kill(); } catch (e) {} });
    await espera(60);
    try { fs.rmSync(pasta, { recursive: true, force: true }); } catch (e) {}
  }
  return falhas;
}
module.exports = { testes };
if (require.main === module) testes().then((f) => { console.log(f.length ? f.join("\n") : "ok"); process.exit(f.length ? 1 : 0); });
