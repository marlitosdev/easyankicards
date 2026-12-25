/* =====================================================================
 * COMO PEDIR À IA: A ESCOLHA E O PREPARO DO GEMINI (19.330.0) — docs/jeito-ia.js
 *
 * O QUE PRECISA SER VERDADE:
 *  J1. Na primeira vez, "Pedir à IA" pergunta como; há um botão azul só, o mais simples; nada sai para o Google.
 *  J2. A escolha fica lembrada e a próxima abre direto nela; "Trocar" volta às opções. Quem já usava o Claude continua nele.
 *  J3. Sem o "Entendi", nada é enviado nem testado, e o app diz o que falta.
 *  J4. Colou, testou sozinho: a chave existe e o Gemini responde. Só então é guardada, e os passos ficam verdes.
 *  J5. A chave nova que o Google ainda não reconhece: o app espera e tenta de novo, sem mandar a pessoa embora.
 *  J6. Cada recusa diz o que fazer, e chave recusada não é guardada. Sem limite agora não é chave errada.
 *  J7. Fechar no meio não guarda nada. A chave inteira não aparece na tela nem no registro, e fica fora do backup.
 *  J8. O navegador não deixou colar: o app diz como, e testa assim que a pessoa colar no campo.
 *  J9. No celular o Claude aparece sem botão, com o porquê.
 *  J10. A tela da chave: a opção liga pelo aviso e desliga na hora; guardar com o campo vazio NÃO apaga a chave.
 *  J11. Tudo ligado, nos dois idiomas.
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const { rodar } = require("./fumaca.js");
const src = (a) => fs.readFileSync(path.join(__dirname, "..", a), "utf8");
const CHAVE = "AQ.TesteFalsa-0000_1111.2222aaaa";

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const erroG = (status, message) => ({ status, json: { error: { message: message || "x" } } });
  const cria = (loja, celular) => {
    const r = rodar({ lojaInicial: loja || {}, setTimeout: (f, ms) => { if (typeof f === "function" && (ms || 0) < 60000) setImmediate(f); return 1; } });
    const { api, janela } = r, el = (id) => janela.document.getElementById(id);
    if (celular) Object.defineProperty(janela.navigator, "userAgent", { value: "Mozilla/5.0 (Linux; Android 14) Mobile", configurable: true });
    api.bkAntesLojaDefinir({ ler: async () => [], gravar: async () => {} });
    api.estLojaDefinir({ ler: async () => [], gravar: async () => {} });
    api.matIniciar(); api.edIniciar(); api.hubIniciar(); api.vkIniciarTela(); api.cncIniciar(); api.estIniciar(); api.piaIniciar(); api.pdIniciar(); api.jeiIniciar(); api.pgIniciar();
    api.edCriar("ISS", "# ISS | horas: 20\n@ Direito Financeiro :: 5\n+ Crédito público :: 3\n+ Despesa pública :: 3");
    /* um Google de mentira: lista = respostas do teste da chave; gera = as da pergunta */
    const g = { idas: [], lista: [], gera: [] };
    janela.fetch = async (u, o) => {
      const post = !!(o && o.method === "POST");
      g.idas.push({ post, chave: ((o || {}).headers || {})["x-goog-api-key"], u: String(u) });
      const x = (post ? g.gera : g.lista).shift() || { status: 200, json: post ? { candidates: [{ finishReason: "STOP", content: { parts: [{ text: "pronto" }] } }] } : { models: [{ name: "models/gemini-3.8-flash" }] } };
      if (x instanceof Error) throw x;
      if (x.antes) x.antes();
      return { ok: x.status === 200, status: x.status, json: async () => x.json };
    };
    const passo = (n) => /cnc-(vez|ok|alerta|depois)/.exec(el("jeiP" + n).className)[1], passos = () => [1, 2, 3].map(passo).join();
    const azuis = () => ["btnJei_colar", "btnJei_gemini", "btnJei_claude"].filter((id) => el(id) && /btn-azul/.test(el(id).className));
    const log = () => api.registroAtual().map((x) => JSON.stringify(x)).join("\n"), loja0 = (k) => janela.localStorage.getItem(k);
    const espera = async (fn) => { for (let i = 0; i < 400 && !fn(); i++) await new Promise((s) => setImmediate(s)); return fn(); };
    return { r, api, janela, el, g, passos, azuis, log, loja: loja0, espera };
  };
  const pronto = (z) => { z.api.vzGuardarChave(CHAVE); z.api.jeiAceitar(true); z.api.jeiGravar("gemini"); };

  /* ---- J1, J2 ---- */
  {
    const z = cria(), { api, el, g, azuis, loja } = z;
    await api.pdAbrir();
    ok(el("dlgJeitoIA").open && !el("dlgPedidos").open && !el("dlgPedirIA").open && !el("jeiEscolha").hidden && el("jeiGemini").hidden, "J1a não perguntou como");
    ok(el("jeiLista").children.length === 3 && azuis().join() === "btnJei_colar" && el("btnJei_colar").textContent === "Começar" && el("btnJei_gemini").textContent === "Preparar" && el("btnJei_claude").textContent === "Preparar", "J1b as opções: " + azuis() + " " + el("jeiLista").textContent);
    ok(g.idas.length === 0 && loja("eac_pia_jeito") === null && !el("btnJeiLink").hidden, "J1c saiu algo, ou escolheu sozinho");
    ok(/✓ Serve a conta gratuita/.test(el("jeiLista").children[2].textContent) && /Instala uma vez só/.test(el("jeiLista").children[2].textContent) && !/PowerShell|Node/.test(el("jeiLista").textContent), "J1d o cartão do Claude: " + el("jeiLista").children[2].textContent);
    el("btnJeiLink").onclick(); ok(el("dlgClaude").open && el("cncAv").open === true && !el("dlgJeitoIA").open, "J1e o caminho avançado não abre no lugar certo");
    el("btnCncVoltar").onclick(); ok(!el("dlgClaude").open && el("dlgJeitoIA").open, "J1f não voltou às opções");
    await el("btnJei_colar").onclick();
    ok(loja("eac_pia_jeito") === "colar" && el("dlgPedirIA").open && !el("dlgJeitoIA").open, "J2a copiar e colar não abriu");
    ok(!el("piaUso").hidden && /Usando copiar e colar/.test(el("piaUso").textContent) && el("btnPiaFila").hidden, "J2b a linha do jeito: " + el("piaUso").textContent);
    el("dlgPedirIA").close(); await api.pdAbrir();
    ok(el("dlgPedirIA").open && !el("dlgJeitoIA").open, "J2c perguntou de novo");
    el("btnJeiTrocar_piaUso").onclick();
    ok(el("dlgJeitoIA").open && azuis().join() === "btnJei_colar" && el("btnJei_colar").textContent === "Continuar", "J2d Trocar não voltou às opções: " + el("btnJei_colar").textContent);
    /* escolher o Claude sem ele conectado leva a conectar, e a próxima vez ainda oferece as opções */
    await el("btnJei_claude").onclick();
    ok(el("dlgClaude").open && !el("dlgJeitoIA").open && loja("eac_pia_jeito") === "claude" && api.jeiAtual() === "", "J2e o Claude sem conexão");
    el("dlgClaude").close(); await api.pdAbrir();
    ok(el("dlgJeitoIA").open, "J2f ficou preso no Claude que não conectou");
  }
  {
    const { api, el } = cria({ eac_mcp_visto: "1" });
    await api.pdAbrir();
    ok(el("dlgPedidos").open && !el("dlgJeitoIA").open && /Usando o Claude/.test(el("pdUso").textContent) && !el("btnPdAjuda").hidden && el("btnPdAdd").textContent === "Adicionar pedido", "J2g quem já usava o Claude teve de escolher: " + el("pdUso").textContent);
  }

  {
    /* a chave foi apagada, e o jeito escolhido ainda é o Gemini: volta ao preparo dele, e não às opções nem a uma janela morta */
    const z = cria(), { api, el } = z; pronto(z);
    api.vzGuardarChave("");
    await api.pdAbrir();
    ok(el("dlgJeitoIA").open && !el("jeiGemini").hidden && !el("dlgPedidos").open && z.passos() === "vez,depois,depois", "J2h sem a chave, abriu os pedidos: " + z.passos());
  }

  /* ---- J3, J4 ---- */
  {
    const z = cria(), { api, el, g, passos, log, loja, janela } = z;
    await api.pdAbrir(); el("btnJei_gemini").onclick();
    ok(!el("jeiGemini").hidden && el("jeiEscolha").hidden && passos() === "depois,depois,depois" && !el("chkJeiAceito").checked, "J3a o preparo: " + passos());
    janela.__area = CHAVE;
    let barrou = false;
    ok(el("btnJeiPagina").onclick({ preventDefault() { barrou = true; } }) === false && barrou, "J3b abriu a página do Google antes do Entendi");
    ok((await api.jeiColar()) === null && (await api.jeiTestar(CHAVE)) === "aviso" && g.idas.length === 0 && !loja("eac_chave_gemini") && /Primeiro marque/.test(el("toast").textContent), "J3c testou sem o Entendi: " + el("toast").textContent);
    el("chkJeiAceito").checked = true; await el("chkJeiAceito").onchange();
    ok(passos() === "vez,depois,depois" && /btn-azul/.test(el("btnJeiPagina").className) && !/btn-azul/.test(el("btnJeiColar").className) && g.idas.length === 0, "J3d depois do Entendi: " + passos());
    ok(el("btnJeiPagina").onclick({}) === true && passos() === "ok,vez,depois" && el("btnJeiPagina").textContent === "Abrir de novo" && /btn-azul/.test(el("btnJeiColar").className), "J4a depois de abrir a página: " + passos());
    janela.__area = "  \"" + CHAVE + "\"\n ";
    await el("btnJeiColar").onclick();
    ok(g.idas.length === 2 && !g.idas[0].post && g.idas[1].post && g.idas.every((x) => x.chave === CHAVE && x.u.indexOf(CHAVE) < 0), "J4b não provou a chave com uma pergunta, ou ela foi suja: " + JSON.stringify(g.idas));
    ok(loja("eac_chave_gemini") === CHAVE && loja("eac_pia_jeito") === "gemini" && passos() === "ok,ok,ok" && !el("btnJeiPedir").hidden && el("jeiChaveCx").hidden && api.jeiGemini(), "J4c não ficou pronto: " + passos() + " " + el("jeiMsg").textContent);
    ok(["jeiT1", "jeiT2", "jeiT3", "jeiMsg", "toast"].every((id) => el(id).textContent.indexOf("0000_1111") < 0) && /aaaa/.test(el("jeiT2").textContent) && el("jeiChave").value === "" && log().indexOf(CHAVE) < 0 && log().indexOf("0000_1111") < 0 && /chave testada e guardada/.test(log()), "J7a a chave apareceu na tela ou no registro");
    await el("btnJeiPedir").onclick();
    ok(el("dlgPedidos").open && !el("dlgJeitoIA").open && /Usando o Gemini/.test(el("pdUso").textContent) && el("btnPdAdd").textContent === "Pedir" && el("btnPdAjuda").hidden, "J4d não foi para os pedidos: " + el("pdUso").textContent);
    /* o registro completo também mascara as chaves novas, venham de onde vierem */
    ok(!/outraChave-/.test(api.rtMascarar("veio AQ.outraChave-123456789 no texto")), "J7b o registro não esconde as chaves que começam com AQ.");
    ok(!/eac_pia_jeito|eac_pia_gemini_ok/.test(src("docs/backup.js") + src("docs/backup-ui.js") + src("docs/backup-auto.js")), "J7c a escolha foi para o backup");
  }

  /* ---- J5 ---- */
  {
    const z = cria(), { api, el, g, passos, loja } = z;
    api.jeiAbrir("gemini"); el("chkJeiAceito").checked = true; el("chkJeiAceito").onchange();
    let msg = "";
    g.lista = [erroG(401, "API key not valid."), Object.assign(erroG(401), { antes: () => { msg = el("jeiMsg").textContent; } })];
    ok((await api.jeiTestar(CHAVE)) === "" && g.idas.filter((x) => !x.post).length === 3 && loja("eac_chave_gemini") === CHAVE && passos() === "ok,ok,ok", "J5a a chave nova não teve tempo de valer: " + g.idas.length + " " + passos());
    ok(/pode levar 1 minuto/.test(msg), "J5b não explicou a espera: " + msg);
    /* nunca vale: desiste, e diz o que fazer */
    const y = cria(); y.api.jeiAbrir("gemini"); y.el("chkJeiAceito").checked = true; y.el("chkJeiAceito").onchange();
    y.g.lista = Array.from({ length: 40 }, () => erroG(401));
    ok((await y.api.jeiTestar(CHAVE)) === "chave_recusada" && y.g.idas.length < 20 && !y.loja("eac_chave_gemini") && y.passos() === "ok,alerta,depois" && /Copie de novo, inteira/.test(y.el("jeiMsg").textContent), "J5c insistiu sem fim, ou guardou: " + y.g.idas.length + " " + y.passos());
  }

  /* ---- J6 ---- */
  for (const [lista, gera, volta, guarda, re, nome] of [
    [[erroG(400, "API key not valid. Please pass a valid API key.")], [], "chave_recusada", false, /não aceitou esta chave/, "a inválida"],
    [[erroG(403, "Permission denied")], [], "permissao", false, /não tem permissão/, "sem permissão"],
    [[], [erroG(403, "blocked"), erroG(403, "blocked"), erroG(403, "blocked")], "permissao", false, /não tem permissão/, "a lista responde e a pergunta não"],
    [[], [erroG(404), erroG(404), erroG(404)], "modelo", false, /não dá acesso/, "sem o modelo"],
    [[new Error("Failed to fetch")], [], "rede", false, /Confira a internet/, "sem internet"],
    [[erroG(500)], [], "servidor", false, /daqui a pouco/, "o Google fora do ar"],
    [[], [erroG(429), erroG(429), erroG(429)], "", true, /limite gratuito do Google acabou por agora/, "sem limite agora"],
    [[], [erroG(503), erroG(503), erroG(503)], "", true, /não respondeu ao teste agora/, "o Gemini ocupado"],
  ]) {
    const { api, el, g, loja } = cria();
    api.jeiAbrir("gemini"); el("chkJeiAceito").checked = true; el("chkJeiAceito").onchange();
    g.lista = lista; g.gera = gera;
    const cod = await api.jeiTestar(CHAVE), dito = el("jeiMsg").hidden ? el("jeiT3").textContent : el("jeiMsg").textContent;
    ok(cod === volta && !!loja("eac_chave_gemini") === guarda && re.test(dito), "J6 " + nome + ": " + [cod, loja("eac_chave_gemini"), dito].join(" | "));
    ok(!!el("btnJeiDeNovo") === (["rede", "servidor"].indexOf(volta) >= 0) || !!guarda, "J6b " + nome + ": o botão de testar de novo");
  }
  {
    const { api, el, g } = cria();
    api.jeiAbrir("gemini"); el("chkJeiAceito").checked = true; el("chkJeiAceito").onchange();
    ok((await api.jeiTestar("oi")) === "forma" && /não parece uma chave/.test(el("jeiMsg").textContent) && (await api.jeiTestar("  ")) === "forma" && /Não havia nada/.test(el("jeiMsg").textContent) && !g.idas.length, "J6c o que não é chave foi testado: " + el("jeiMsg").textContent);
  }

  /* ---- J7 ---- */
  {
    const { api, el, g, loja } = cria();
    api.jeiAbrir("gemini"); el("chkJeiAceito").checked = true; el("chkJeiAceito").onchange();
    g.gera = [{ status: 200, json: { candidates: [{ content: { parts: [{ text: "pronto" }] } }] }, antes: () => { api.jeiEstado().vez++; } }];
    ok((await api.jeiTestar(CHAVE)) === "mudou" && !loja("eac_chave_gemini"), "J7d fechou no meio e a chave ficou");
    /* a chave que já estava, recusada: continua guardada, e o passo 1 volta para a pessoa pegar outra */
    const y = cria(); pronto(y); y.g.lista = [erroG(400, "API key not valid.")];
    y.api.jeiAbrir("gemini"); await y.espera(() => y.api.jeiEstado().st === "erro");
    ok(y.loja("eac_chave_gemini") === CHAVE && y.passos() === "vez,alerta,depois", "J7e a guardada que deixou de valer: " + y.passos() + " " + y.el("jeiMsg").textContent);
  }

  /* ---- J8 ---- */
  {
    const z = cria(), { api, el, g, loja, janela } = z;
    api.jeiAbrir("gemini"); el("chkJeiAceito").checked = true; el("chkJeiAceito").onchange();
    janela.navigator.clipboard.readText = async () => { throw new Error("negado"); };
    ok((await api.jeiColar()) === null && /Ctrl\+V/.test(el("jeiMsg").textContent) && !g.idas.length, "J8a não disse como colar: " + el("jeiMsg").textContent);
    el("jeiChave").value = "AQ.pela"; el("jeiChave").oninput({ inputType: "insertText" });
    await new Promise((s) => setImmediate(s));
    ok(!g.idas.length && !/não parece uma chave/.test(el("jeiMsg").textContent), "J8b testou ou reclamou com a pessoa ainda escrevendo: " + el("jeiMsg").textContent);
    el("jeiChave").value = CHAVE; await el("jeiChave").oninput({ inputType: "insertFromPaste" });
    ok(loja("eac_chave_gemini") === CHAVE, "J8c colou no campo e não testou sozinho");
  }

  /* ---- J9 ---- */
  {
    const { api, el, azuis } = cria({ eac_mcp_visto: "1" }, true);
    await api.pdAbrir();
    ok(el("dlgJeitoIA").open && !el("btnJei_claude") && el("jeiLista").textContent.split("Só no computador").length === 2 && el("btnJeiLink").hidden && azuis().join() === "btnJei_colar", "J9a o Claude no celular: " + el("jeiLista").textContent);
    api.jeiAbrir("gemini");
    ok(!el("btnJeiLink").hidden && /Voltar/.test(el("btnJeiLink").textContent), "J9b no preparo, sem caminho de volta no celular");
    el("btnJeiLink").onclick();
    ok(!el("jeiEscolha").hidden, "J9c não voltou");
  }

  /* ---- J10 ---- */
  {
    const z = cria(), { api, el, g, loja } = z;
    api.vzGuardarChave(CHAVE);
    api.vzAbrirChave();
    ok(el("chkVzPedir").checked === false, "J10a a opção nasce ligada");
    el("vzChaveCampo").value = ""; el("btnVzChaveOk").onclick();
    ok(loja("eac_chave_gemini") === CHAVE && /a chave atual continua/.test(z.log()), "J10b guardar com o campo vazio apagou a chave");
    api.vzAbrirChave(); el("chkVzPedir").checked = true; el("btnVzChaveOk").onclick();
    ok(el("dlgJeitoIA").open && !el("jeiGemini").hidden && !el("dlgVzChave").open && !api.jeiAceitou() && !g.idas.length, "J10c ligou sem passar pelo aviso");
    el("chkJeiAceito").checked = true; await el("chkJeiAceito").onchange();
    ok(api.jeiAceitou() && api.jeiGemini() && z.passos() === "ok,ok,ok", "J10d com a chave guardada, aceitar devia bastar: " + z.passos());
    el("dlgJeitoIA").close(); api.vzAbrirChave();
    ok(el("chkVzPedir").checked === true, "J10e a opção não mostra que está ligada");
    el("chkVzPedir").checked = false; el("btnVzChaveOk").onclick();
    ok(!api.jeiAceitou() && api.jeiAtual() === "" && loja("eac_chave_gemini") === CHAVE, "J10f desligar não valeu na hora");
    api.vzAbrirChave(); el("vzChaveCampo").value = "outra-chave-0000000000000000"; el("btnVzChaveOk").onclick();
    ok(loja("eac_chave_gemini") === "outra-chave-0000000000000000", "J10g a chave nova não entrou");
  }

  /* ---- J11 ---- */
  {
    const h = src("docs/index.html"), m = src("docs/jeito-ia.js") + src("docs/pedir-gemini.js") + src("docs/pedidos.js") + src("docs/pedir-ia.js") + src("docs/conectar-claude.js"), i = src("docs/i18n.js"), sw = src("docs/sw.js");
    ["jeito-ia.js", "pedir-gemini.js"].forEach((f) => ok(h.indexOf('src="' + f + '"') > 0 && sw.indexOf('"' + f + '"') > 0, "J11a sem " + f));
    ok(/jeiIniciar\(\)/.test(h) && /pgIniciar\(\)/.test(h), "J11b não está ligado");
    const usadas = new Set(Array.from((m + h).matchAll(/["']((?:jei|pg)_[a-z0-9_]+)["']/g), (x) => x[1]).filter((k) => !/_$/.test(k)));
    const { JEI_OPS } = (() => { const o = /const JEI_OPS = (\[[\s\S]*?\n\]);/.exec(m)[1]; return { JEI_OPS: eval(o) }; })();
    JEI_OPS.forEach((o) => { ["jei_" + o.cod, "jei_" + o.cod + "_aj", "jei_uso_" + o.cod].forEach((k) => usadas.add(k)); o.sim.concat(o.nao).forEach((s) => usadas.add("jei_s_" + s)); });
    ["ok", "cota", "sem"].forEach((f) => usadas.add("jei_p3_" + f));
    ["chave_recusada", "permissao", "modelo", "rede", "servidor", "cota"].forEach((f) => usadas.add("jei_e_" + f));
    ["cota", "cota_dia", "chave_recusada", "permissao", "modelo", "sem_chave", "servidor", "rede", "tempo", "sem_resposta", "ocupado", "formato", "cancelado", "app"].forEach((f) => usadas.add("pg_e_" + f));
    ["cota", "servidor", "rede", "ocupado", "sem_resposta"].forEach((f) => usadas.add("pg_espera_" + f));
    ["cartao_novo", "resumo", "questao", "assunto", "lei_nova", "item"].forEach((f) => { usadas.add("pd_q_" + f); usadas.add("pd_q_" + f + "1"); });
    ok(usadas.size > 90, "J11c poucas chaves conferidas: " + usadas.size);
    usadas.forEach((k) => ok(i.split('"' + k + '":').length === 3 || i.split('"' + k + '1":').length === 3, "J11d texto fora dos dois idiomas: " + k));
    /* e o contrário: nenhum texto novo sobrando */
    Array.from(i.matchAll(/"((?:jei|pg)_[a-z0-9_]+)":/g), (x) => x[1]).forEach((k) => ok(usadas.has(k) || usadas.has(k.replace(/1$/, "")), "J11e texto que ninguém usa: " + k));
    ok(/href="https:\/\/aistudio\.google\.com\/apikey" target="_blank" rel="noopener noreferrer"/.test(h) && /href="https:\/\/ai\.google\.dev\/gemini-api\/terms" target="_blank" rel="noopener noreferrer"/.test(h), "J11f os endereços do Google");
  }
  return falhas;
}
module.exports = { testes };
if (require.main === module) testes().then((f) => { console.log(f.length ? f.join("\n") : "ok"); process.exit(f.length ? 1 : 0); });
