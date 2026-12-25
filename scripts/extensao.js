/* =====================================================================
 * MONTA docs/mcp/easyankicards.mcpb — A EXTENSÃO DO CLAUDE (19.331.0)
 *
 *   node scripts/extensao.js               (monta e grava)
 *   node scripts/extensao.js --conferir    (não grava: diz se o arquivo publicado está em dia; sai com 1 quando não está)
 *
 * QUANDO RODAR. Sempre que mudar docs/mcp/eac-mcp.js, o ícone ou a definição de um comando (nome, título, descrição, esquema).
 * O teste tests/extensao.js reprova enquanto o pacote estiver velho.
 *
 * POR QUE EXISTE. Ligar o Claude ao app pedia PowerShell e Node. Com a extensão a pessoa baixa um arquivo, arrasta para a
 * página Extensões do Claude e clica em Instalar: o Claude já traz o Node dentro dele, e serve a conta gratuita.
 *
 * O QUE TEM DENTRO (um .mcpb é um ZIP):
 *   manifest.json          quem é, como abrir o programa e o que ele oferece
 *   icon.png               o ícone do app
 *   server/eac-mcp.js      o MESMO programa de docs/mcp, sem uma linha diferente
 *   server/comandos.json   os comandos, tirados do app de verdade (eacLista): as ferramentas aparecem com o app fechado
 *   server/package.json    só diz que o programa é CommonJS
 *
 * REGRAS DE OURO ao mexer aqui:
 *  1. NADA É ESCRITO DUAS VEZES. Versão, comandos e títulos saem do programa e do app.
 *  2. NADA DA PESSOA ENTRA NO PACOTE: nem caminho do computador, nem nome. O arquivo é público.
 *  3. O MANIFESTO SEGUE O ESQUEMA 0.3 À RISCA: o Claude recusa a extensão com uma chave que ele não conhece.
 *     (https://github.com/modelcontextprotocol/mcpb/blob/main/MANIFEST.md)
 *  4. DATAS FIXAS NO ZIP: montar duas vezes dá o mesmo arquivo, e o git só vê mudança quando ela existe.
 * ===================================================================== */
"use strict";
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const DOCS = path.join(__dirname, "..", "docs");
const SAIDA = path.join(DOCS, "mcp", "easyankicards.mcpb");
const SITE = "https://marlitosdev.github.io/easyankicards/", REPO = "https://github.com/marlitosdev/easyankicards";

const LONGA = [
  "O Claude passa a ver o que você tem no app (editais, tópicos, cartões, questões e leis) e a preparar material para você.",
  "",
  "**Como usar**",
  "",
  "1. Abra o EasyAnkiCards no navegador deste computador e deixe a página aberta.",
  "2. No Claude, peça com as suas palavras. Exemplo: *crie cartões do assunto que estudo hoje*.",
  "",
  "**O que você precisa saber**",
  "",
  "- Nada entra no seu material sem o seu aceite: o que o Claude prepara espera por você em *Para conferir*, no app.",
  "- A extensão só conversa com o app aberto neste computador. Ela não usa a internet e não guarda nada.",
  "- O que o Claude lê do app entra na conversa com ele, como um texto que você cola lá.",
].join("\n");

/* o texto como ele vai para o pacote: sem depender de como o git gravou os finais de linha neste computador */
function texto(arq) { return fs.readFileSync(arq, "utf8").replace(/\r\n/g, "\n"); }
/* a lista de comandos como o app a entrega aos agentes */
function comandosDoApp() {
  const { rodar } = require("../tests/fumaca.js");
  return JSON.parse(JSON.stringify(rodar().janela.eac.comandos()));
}
function manifesto(versao, comandos) {
  const fer = (nome, titulo) => ({ name: nome.replace(/\./g, "_"), description: titulo });
  return {
    manifest_version: "0.3",
    name: "easyankicards",
    display_name: "EasyAnkiCards",
    version: versao,
    description: "Liga o Claude ao EasyAnkiCards, o seu app de estudo para concurso, aberto no navegador deste computador.",
    long_description: LONGA,
    author: { name: "MarlitosDev", url: "https://github.com/marlitosdev" },
    homepage: SITE,
    documentation: REPO + "#readme",
    support: REPO + "/issues",
    icon: "icon.png",
    server: {
      type: "node",
      entry_point: "server/eac-mcp.js",
      mcp_config: { command: "node", args: ["${__dirname}/server/eac-mcp.js"], env: { EAC_JEITO: "extensao" } },
    },
    tools: [fer("app.estado", "Ver se o app está aberto"), fer("app.simular", "Simular uma proposta, sem propor")].concat(comandos.map((c) => fer(c.nome, c.titulo))),
    tools_generated: true,        /* o app aberto pode ter comandos mais novos que os do pacote */
    prompts_generated: true,
    keywords: ["concurso", "estudo", "flashcards", "anki"],
    license: "MIT",
    compatibility: { platforms: ["win32", "darwin", "linux"], runtimes: { node: ">=18.0.0" } },
  };
}
/* os arquivos do pacote, em ordem: [nome, conteúdo] */
function conteudo(comandos) {
  const prog = texto(path.join(DOCS, "mcp", "eac-mcp.js")), v = /const VERSAO = "([\d.]+)"/.exec(prog);
  if (!v) throw new Error("não achei a VERSAO em docs/mcp/eac-mcp.js");
  const lista = comandos || comandosDoApp(), js = (o) => Buffer.from(JSON.stringify(o, null, 1) + "\n", "utf8");
  return [
    ["manifest.json", js(manifesto(v[1], lista))],
    ["icon.png", fs.readFileSync(path.join(DOCS, "icon-512.png"))],
    ["server/eac-mcp.js", Buffer.from(prog, "utf8")],
    ["server/comandos.json", js(lista)],
    ["server/package.json", js({ name: "eac-mcp", version: v[1], private: true, type: "commonjs", main: "eac-mcp.js" })],
  ];
}

/* ---------------- ZIP: só o necessário, sem biblioteca ---------------- */
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
const DIA = 0x0021;                          /* 1º de janeiro de 1980, 0h: sempre a mesma data */
const MODO = (0o100644 << 16) >>> 0;         /* arquivo comum, que todos leem: no Mac o Claude aplica isto ao abrir o pacote */
function zipar(arquivos) {
  const partes = [], indice = [];
  let onde = 0;
  for (const [nome, dado] of arquivos) {
    const n = Buffer.from(nome, "utf8"), z = zlib.deflateRawSync(dado, { level: 9 }), crc = crc32(dado);
    const comum = Buffer.alloc(26);          /* os campos que o cabeçalho e o índice têm iguais */
    comum.writeUInt16LE(20, 0); comum.writeUInt16LE(0, 2); comum.writeUInt16LE(8, 4); comum.writeUInt16LE(0, 6); comum.writeUInt16LE(DIA, 8);
    comum.writeUInt32LE(crc, 10); comum.writeUInt32LE(z.length, 14); comum.writeUInt32LE(dado.length, 18); comum.writeUInt16LE(n.length, 22); comum.writeUInt16LE(0, 24);
    const cab = Buffer.concat([Buffer.from([0x50, 0x4B, 3, 4]), comum, n, z]);
    const fim = Buffer.alloc(14);            /* comentário, disco, atributos internos, atributos externos, onde começa */
    fim.writeUInt32LE(MODO, 6); fim.writeUInt32LE(onde, 10);
    indice.push(Buffer.concat([Buffer.from([0x50, 0x4B, 1, 2, 20, 3]), comum, fim, n]));      /* 20, 3 = feito por ZIP 2.0, em Unix */
    partes.push(cab); onde += cab.length;
  }
  const ind = Buffer.concat(indice), cauda = Buffer.alloc(22);
  cauda.writeUInt32LE(0x06054B50, 0); cauda.writeUInt16LE(arquivos.length, 8); cauda.writeUInt16LE(arquivos.length, 10);
  cauda.writeUInt32LE(ind.length, 12); cauda.writeUInt32LE(onde, 16);
  return Buffer.concat(partes.concat([ind, cauda]));
}
/* abre um ZIP simples pelo índice (como o Claude faz) e confere cada soma: { nome: conteúdo } */
function deszipar(b) {
  const c = b.length - 22, saida = {};
  if (c < 0 || b.readUInt32LE(c) !== 0x06054B50) throw new Error("não é um ZIP");
  let p = b.readUInt32LE(c + 16);
  for (let i = b.readUInt16LE(c + 10); i > 0; i--) {
    if (b.readUInt32LE(p) !== 0x02014B50) throw new Error("índice do ZIP quebrado");
    const met = b.readUInt16LE(p + 10), crc = b.readUInt32LE(p + 16), tam = b.readUInt32LE(p + 20), nn = b.readUInt16LE(p + 28), onde = b.readUInt32LE(p + 42);
    const nome = b.toString("utf8", p + 46, p + 46 + nn), ini = onde + 30 + b.readUInt16LE(onde + 26) + b.readUInt16LE(onde + 28), cru = b.subarray(ini, ini + tam);
    const dado = met === 8 ? zlib.inflateRawSync(cru) : cru;
    if (crc32(dado) !== crc) throw new Error("soma errada em " + nome);
    saida[nome] = dado;
    p += 46 + nn + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
  }
  return saida;
}
/* o que está diferente entre o pacote publicado e o que o projeto pede ([] = em dia) */
function velhos(comandos) {
  if (!fs.existsSync(SAIDA)) return ["o arquivo não existe"];
  const tem = deszipar(fs.readFileSync(SAIDA)), pede = conteudo(comandos), nomes = pede.map((x) => x[0]);
  return pede.filter(([n, d]) => !tem[n] || !tem[n].equals(d)).map((x) => x[0]).concat(Object.keys(tem).filter((n) => nomes.indexOf(n) < 0).map((n) => n + " (sobrando)"));
}

if (require.main === module) {
  if (process.argv.includes("--conferir")) {
    const v = velhos();
    console.log(v.length ? "Velho: " + v.join(", ") + ". Rode: node scripts/extensao.js" : "Em dia.");
    process.exit(v.length ? 1 : 0);
  }
  const L = conteudo(), z = zipar(L);
  fs.writeFileSync(SAIDA, z);
  L.forEach(([n, d]) => console.log("  " + n + "  " + d.length + " bytes"));
  console.log("Gravado: docs/mcp/easyankicards.mcpb  " + z.length + " bytes, versão " + JSON.parse(L[0][1]).version);
  process.exit(0);
}
module.exports = { SAIDA, conteudo, zipar, deszipar, velhos };
