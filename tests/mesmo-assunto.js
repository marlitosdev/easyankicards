/* =====================================================================
 * SÃO O MESMO ASSUNTO? (19.323.0): a janela dos pares repetidos, com a ajuda da IA
 *
 * O QUE PRECISA SER VERDADE:
 *  A1. O par de mesmo nome nasce "mesmo"; o de mesma lei nasce SEM resposta. Os dois lados mostram a disciplina.
 *  A2. O código do par é sempre o mesmo e não depende da ordem.
 *  A3. O relatório leva tudo o que a IA precisa, e o leitor não confunde o relatório com a resposta.
 *  A4. A resposta é lida nos jeitos que as IAs escrevem; o que não deu para ler é contado, e não vira resposta.
 *  A5. A IA preenche e não grava; a escolha da pessoa fica.
 *  A6. Guardar: mesmo = ALTA (uma linha na agenda), em parte = MEDIA (duas linhas), diferente = não volta; sem resposta fica.
 *  A7. Desfazer volta tudo, com as respostas ainda na janela. Fechar sem guardar não perde as respostas.
 *  A8. O Gemini: sem chave leva à chave; com erro, as respostas ficam; resposta incompleta pede só o que falta.
 *  A9. Tudo ligado no index.html e no sw.js; os textos nos dois idiomas.
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const { rodar } = require("./fumaca.js");
const src = (a) => fs.readFileSync(path.join(__dirname, "..", "docs", a), "utf8");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const daqui = (d) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);
  const lado = (ed, edNome, disciplina, topico, ramos) => ({ ed, edNome, disciplina, topico, chave: disciplina.toLowerCase() + "›" + topico.toLowerCase(), ramos: ramos || [] });
  const par = (d1, t1, d2, t2, lei, ramos) => { const de = lado(1, "SEFAZ Alagoas", d1, t1, ramos), para = lado(2, "ISS Goiana", d2, t2); return { a: de.chave, b: para.chave, de, para, motivo: lei ? "lei" : "nome", lei: lei || "" }; };
  const P = () => [
    par("Direito Administrativo", "Licitações e contratos", "Noções de Direito Administrativo", "Licitações e contratos", "", ["Dispensa", "Inexigibilidade"]),
    par("Direito Tributário", "Administração tributária", "Legislação Tributária", "Administração tributária"),
    par("Direito Constitucional", "Constituição da República", "Direito Tributário", "Sistema Tributário Nacional", "CONSTITUIÇÃO DA REPÚBLICA FEDERATIVA DO BRASIL DE 1988"),
  ];
  const cria = (loja) => {
    const r = rodar({ lojaInicial: loja || {}, setTimeout: () => 1 });
    const el = (id) => r.janela.document.getElementById(id);
    r.api.masIniciar();
    return { api: r.api, janela: r.janela, el, loja: r.janela.localStorage, L: () => r.api.masLista(), log: () => r.api.registroAtual().map((x) => JSON.stringify(x)) };
  };
  const sim = (el, i) => ["mesmo", "parte", "diferente"].filter((r) => el("btnMas_" + i + "_" + r).getAttribute("aria-pressed") === "true").join();

  /* ---- A1, A2 ---- */
  {
    const { api, el, L } = cria();
    api.masAbrir(P());
    ok(el("dlgMesmoAssunto").open && L().map((x) => x.r).join() === "mesmo,mesmo,", "A1a como nascem: " + L().map((x) => x.r).join());
    ok(sim(el, 0) === "mesmo" && sim(el, 2) === "" && /mas-par-sem/.test(el("masPar_2").className) && !/mas-par-sem/.test(el("masPar_0").className), "A1b a tela não mostra quem está sem resposta");
    ok(/Direito Constitucional/.test(el("masPar_2").textContent) && /Direito Tributário/.test(el("masPar_2").textContent) && /ISS Goiana/.test(el("masPar_2").textContent), "A1c a disciplina e o edital não aparecem: " + el("masPar_2").textContent);
    ok(/não basta/.test(el("masPq_2").textContent) && el("masPq_0").textContent === "mesmo nome", "A1d o porquê: " + el("masPq_2").textContent);
    ok(/3 pares/.test(el("masConta").textContent) && /2 iguais/.test(el("masConta").textContent) && /1 sem resposta/.test(el("masConta").textContent) && el("btnMasGuardar").textContent === "Guardar 2 respostas", "A1e a conta: " + el("masConta").textContent + " / " + el("btnMasGuardar").textContent);
    api.masResponder(2, "diferente");
    ok(sim(el, 2) === "diferente" && el("btnMasGuardar").textContent === "Guardar 3 respostas" && !/sem resposta/.test(el("masConta").textContent), "A1f responder não mudou a conta");
    api.masResponder(2, "diferente");
    ok(L()[2].r === "", "A1g tocar de novo não tirou a resposta");
    const c1 = api.masMontar(P()).map((x) => x.cod), c2 = api.masMontar(P().reverse().slice(0, 2)).map((x) => x.cod);
    ok(c1[2] === c2[0] && c1[1] === c2[1] && new Set(c1).size === 3 && c1.every((c) => /^[A-Z][2-9][A-Z][2-9][A-Z]$/.test(c)), "A2a o código mudou com a ordem: " + c1 + " / " + c2);
    const muitos = []; for (let i = 0; i < 3000; i++) muitos.push(par("D", "Tópico " + i, "E", "Tópico " + i));
    ok(new Set(api.masMontar(muitos).map((x) => x.cod)).size === 3000, "A2b dois pares com o mesmo código");
    const virado = P()[2]; [virado.a, virado.b] = [virado.b, virado.a];
    ok(api.masMontar([virado])[0].cod === c1[2], "A2c o par virado mudou de código");
  }

  /* ---- A3, A4 ---- */
  {
    const { api, janela, el, L } = cria();
    api.masAbrir(P());
    const [a, b, c] = L().map((x) => x.cod);
    const ped = await api.masCopiar();
    ok(janela.__area === ped && [a, b, c].every((x) => ped.indexOf("[" + x + "]") > 0), "A3a o relatório sem os códigos");
    ok(/SEFAZ Alagoas: Direito Administrativo > Licitações e contratos \(subtópicos: Dispensa; Inexigibilidade\)/.test(ped) && /mesma lei: CONSTITUIÇÃO/.test(ped) && /Na dúvida, responda EM PARTE/.test(ped), "A3b falta contexto no relatório: " + ped.slice(-500));
    ok(/3 pares copiado/.test(el("masMsg").textContent), "A3c copiar sem dizer o próximo passo: " + el("masMsg").textContent);
    await api.masColar();
    ok(/ainda é o relatório/.test(el("masMsg").textContent) && L()[2].r === "", "A3d o relatório foi lido como resposta: " + el("masMsg").textContent);
    const le = (txt) => { const r = api.masLer(txt, L()); return r.estado + ":" + [a, b, c].map((k) => (r.lidos.get(k) || {}).r || "-").join(","); };
    ok(le(`${a} | MESMO | mesma norma\n${b} | EM PARTE | Goiana cobra o código municipal\n${c} | DIFERENTE | um é a CF inteira`) === "ok:mesmo,parte,diferente", "A4a o formato pedido");
    ok(le(`| Código | Resposta | Motivo |\n|---|---|---|\n| **${a}** | **Mesmo** | x |\n| ${b} | Em parte | y |\n| [${c}] | Diferente | z |`) === "ok:mesmo,parte,diferente", "A4b a tabela");
    ok(api.masLer(`${a} | **MESMO** | **mesma** norma; o CTN: arts. 1 - 5 |`, L()).lidos.get(a).por === "mesma norma; o CTN: arts. 1 - 5", "A4h o motivo com os sinais do negrito");
    ok(le(`- [${a}]: MESMO - igual\n1. ${b.toLowerCase()} — em parte — y\n${c} :: Diferentes :: z`) === "ok:mesmo,parte,diferente" && le(`${a} | DIFERENTE | parte da lei\n${b} | MESMO | igual`) === "ok:diferente,mesmo,-", "A4c listas e outros separadores");
    ok(le(`${a} | Licitações e contratos | MESMO | x\n${c} | NÃO É O MESMO | z`) === "ok:mesmo,-,diferente" && le(`${a} | NÃO | x`) === "ok:diferente,-,-", "A4d o nome antes, e a negação: " + le(`${a} | Licitações e contratos | MESMO | x\n${c} | NÃO É O MESMO | z`));
    const r1 = api.masLer(`${a} | MESMO / EM PARTE / DIFERENTE | motivo\n${b} | MESMO | EM PARTE | DIFERENTE\n${c} | talvez | não sei`, L());
    ok(r1.estado === "nada" && r1.ruins === 3, "A4e quem repetiu as opções virou resposta: " + r1.estado + " " + r1.ruins);
    const r2 = api.masLer(`${a} | MESMO | x\n${a} | DIFERENTE | y\n${b} | MESMO | não é diferente\nZ9Z9Z | MESMO | de outra`, L());
    ok(!r2.lidos.has(a) && r2.brigas === 1 && r2.lidos.get(b).r === "mesmo" && r2.lidos.get(b).por === "não é diferente" && r2.outros === 1, "A4f duas respostas para o mesmo par: " + JSON.stringify([...r2.lidos]) + r2.brigas + r2.outros);
    ok(api.masLer("", L()).estado === "vazio" && api.masLer("Claro! Posso ajudar.", L()).estado === "nada" && api.masLer("Z9Z9Z | MESMO | x", L()).estado === "outra", "A4g os estados sem resposta");
  }

  /* ---- A5, A7 (fechar) ---- */
  {
    const { api, janela, el, L, loja } = cria();
    api.masAbrir(P());
    const [a, b, c] = L().map((x) => x.cod);
    api.masResponder(0, "mesmo"); api.masResponder(0, "parte");
    janela.__area = `${a} | MESMO | mesma norma\n${b} | EM PARTE | Goiana cobra o código municipal`;
    await api.masColar();
    ok(L().map((x) => x.r).join() === "parte,parte," && L()[1].de === "ia", "A5a a IA trocou a escolha da pessoa, ou não preencheu: " + L().map((x) => x.r).join());
    ok(/A IA marcaria Mesmo: mesma norma/.test(el("masPq_0").textContent) && el("masPq_1").textContent === "IA: Goiana cobra o código municipal", "A5b os motivos: " + el("masPq_0").textContent + " / " + el("masPq_1").textContent);
    const m = el("masMsg").textContent;
    ok(/respondeu 2/.test(m) && /Em 1 par ela pensa diferente/.test(m) && /Ficou 1 par sem/.test(m) && el("btnMasFaltam") && /mas-msg-atencao/.test(el("masMsg").className), "A5c o recado: " + m);
    ok(api.vinculosAtual().length === 0 && api.vkSugRecusados().length === 0, "A5d a resposta da IA gravou sozinha");
    const falta = await api.masCopiar();
    ok(falta.indexOf(c) > 0 && falta.indexOf(a) < 0, "A5e o segundo relatório não levou só o que falta");
    api.masAoFechar();
    ok(/Nada foi guardado/.test(el("toast").textContent), "A7a fechar sem dizer que nada foi guardado: " + el("toast").textContent);
    const k = cria({ eac_mesmo_assunto: loja.getItem("eac_mesmo_assunto") });
    k.api.masAbrir(P().reverse());
    ok(k.L().map((x) => x.r).join() === ",parte,parte" && /Retomei 2/.test(k.el("masMsg").textContent), "A7b as respostas se perderam: " + k.L().map((x) => x.r).join() + " " + k.el("masMsg").textContent);
    const velho = JSON.parse(loja.getItem("eac_mesmo_assunto")); velho.q -= 4 * 24 * 3600 * 1000;
    const v = cria({ eac_mesmo_assunto: JSON.stringify(velho) });
    v.api.masAbrir(P());
    ok(v.L().map((x) => x.r).join() === "mesmo,mesmo,", "A7c o rascunho de quatro dias voltou");
  }

  /* ---- A6, A7 (desfazer): na agenda de verdade ---- */
  {
    const { api } = rodar();
    api.matIniciar(); api.edIniciar(); api.masIniciar();
    const T = ["+ Receita pública orçamentária :: 5", "+ Crédito público municipal :: 5", "++ Operações de crédito", "+ Despesa pública empenhada :: 5"];
    const E = (n, d) => api.edCriar(n, ["# " + n + " | prova: " + daqui(60) + " | horas: 40", "@ " + d + " :: 5"].concat(T).join("\n"));
    E("ISS", "Direito Financeiro"); E("SEFAZ", "Noções de Direito Financeiro");
    const linhas = () => { const out = []; const anda = (e) => Array.from((e && e.children) || []).forEach((f) => { if (/(^| )ed-item( |$)/.test(f.className || "")) out.push(f.textContent); anda(f); }); anda(api.$("edAgendaTopo")); return out; };
    const quantas = (re) => linhas().filter((x) => re.test(x)).length;
    api.hubPintarAgenda();
    ok(quantas(/Receita/) === 2 && quantas(/Crédito/) === 2, "A6a a agenda de partida: " + linhas().length);
    const sugs = api.hubVinculosSugeridos(api.editaisLista());
    ok(sugs.length === 3, "A6b as sugestões: " + sugs.length);
    api.masAbrir(sugs);
    ok(/subtópicos: Operações de crédito\)/.test(api.masPedido(api.masLista())), "A6h os subtópicos do edital não chegam ao relatório");
    const de = (re) => api.masLista().findIndex((x) => re.test(x.s.de.topico));
    api.masReceber(api.masLista()[de(/Crédito/)].cod + " | EM PARTE | leis diferentes", "teste");
    api.masResponder(de(/Despesa/), "diferente");
    const r = api.masGuardar();
    const v = api.vinculosAtual(), vc = v.filter((x) => /cr[eé]dito/.test(x.a))[0], vr = v.filter((x) => /receita/.test(x.a))[0];
    ok(r && r.novos === 2 && r.recusados === 1 && vr.conf === "ALTA" && vr.origem === "auto_nome" && vc.conf === "MEDIA" && vc.sugestao === "RECORTE" && vc.origem === "ia" && vc.por === "leis diferentes" && vc.modo === "ambos", "A6c o que foi gravado: " + JSON.stringify([r, v]));
    ok(quantas(/Receita/) === 1 && quantas(/Crédito/) === 2 && quantas(/Despesa/) === 2, "A6d mesmo = uma linha, em parte e diferente = duas: " + [quantas(/Receita/), quantas(/Crédito/), quantas(/Despesa/)]);
    ok(api.hubVinculosSugeridos(api.editaisLista()).length === 0 && !api.$("dlgMesmoAssunto").open, "A6e o respondido voltou a ser sugerido");
    ok(/1 igual · 1 em parte · 1 diferente/.test(api.$("toast").textContent), "A6f o aviso: " + api.$("toast").textContent);
    const bt = Array.from(api.$("toast").children).filter((x) => /toast-acao/.test(x.className))[0];
    bt.onclick();
    ok(api.vinculosAtual().length === 0 && api.vkSugRecusados().length === 0 && quantas(/Receita/) === 2, "A7d desfazer não voltou tudo: " + api.vinculosAtual().length + " " + api.vkSugRecusados().length);
    api.masAbrir(api.hubVinculosSugeridos(api.editaisLista()));
    ok(api.masLista()[de(/Crédito/)].r === "parte" && api.masLista()[de(/Despesa/)].r === "diferente", "A7e as respostas não ficaram depois de desfazer");
    api.masResponder(de(/Despesa/), "diferente");
    const r2 = api.masGuardar();
    ok(r2.sem === 1 && api.hubVinculosSugeridos(api.editaisLista()).length === 1 && /1 par continua/.test(api.$("toast").textContent), "A6g o par sem resposta saiu da lista: " + JSON.stringify(r2));
  }

  /* ---- A8 ---- */
  {
    const { api, janela, el, L, log } = cria();
    api.masAbrir(P());
    ok(el("btnMasGemini").textContent === "Ligar o Gemini", "A8a sem a chave: " + el("btnMasGemini").textContent);
    await api.masGemini();
    ok(el("dlgVzChave").open, "A8b sem a chave, não levou à tela da chave");
    api.vzGuardarChave("AIzaTESTE123456");
    api.masAbrir(P());
    ok(el("btnMasGemini").textContent === "Perguntar ao Gemini" && /btn-azul/.test(el("btnMasGemini").className), "A8c com a chave");
    const [a, b, c] = L().map((x) => x.cod);
    let corpo = "", url = "", no = "";
    const gem = (texto, st) => { janela.fetch = async (u, o) => { url = u; corpo = o.body; no = el("masMsg").textContent + "|" + el("btnMasGemini").disabled + "|" + !!el("btnMasParar"); return { ok: !st, status: st || 200, json: async () => (st ? { error: { message: "x" } } : { candidates: [{ content: { parts: [{ text: texto }] }, finishReason: "STOP" }] }) }; }; };
    gem("", 429);
    await api.masGemini();
    ok(/Cota esgotada/.test(el("masMsg").textContent) && /continuam como estavam/.test(el("masMsg").textContent) && L().map((x) => x.r).join() === "mesmo,mesmo," && el("btnMasGemini").disabled === false, "A8d o erro: " + el("masMsg").textContent);
    ok(log().some((x) => /ERRO.*Gemini não respondeu/.test(x)), "A8e o erro não foi para o registro");
    gem(`${a} | MESMO | x\n${c} | EM PARTE | só um capítulo`);
    await api.masGemini();
    ok(/Perguntando ao Gemini sobre 3 pares.*\|true\|/.test(no) && url.indexOf("AIza") < 0, "A8f durante a pergunta: " + no);
    ok(L().map((x) => x.r).join() === "mesmo,mesmo,parte" && corpo.indexOf(b) > 0, "A8g a resposta do Gemini: " + L().map((x) => x.r).join());
    gem(`${b} | DIFERENTE | y`);
    await api.masGemini();
    ok(corpo.indexOf(b) > 0 && corpo.indexOf(a) < 0 && L()[1].r === "diferente" && /mas-msg-ok/.test(el("masMsg").className) && api.vinculosAtual().length === 0, "A8h a segunda pergunta não levou só o que faltava");
    ok(log().some((x) => /resposta da IA lida/.test(x)) && !log().some((x) => /Licitações/.test(x)), "A8i o registro");
  }

  /* ---- A9 ---- */
  {
    const h = src("index.html"), i = src("i18n.js"), m = src("mesmo-assunto.js");
    ok(h.indexOf('<script src="mesmo-assunto.js">') > 0 && src("sw.js").indexOf('"mesmo-assunto.js"') > 0 && /masIniciar\(\)/.test(h), "A9a arquivo sem ligação");
    ok(/onclick = \(\) => masAbrir\(sugs\)/.test(src("edital-hub.js")), "A9b o botão da agenda não abre a janela");
    ["mas_tit", "mas_pedido", "mas_mantive1", "mas_e_outra", "mas_desfez"].forEach((k) => ok(i.split('"' + k + '"').length === 3, "A9c texto sem os dois idiomas: " + k));
    ["dlgMesmoAssunto", "masConta", "masIa", "masMsg", "masMeio", "masLista", "btnMasGuardar", "btnMasFechar", "btnMasX"].forEach((id) => ok(h.indexOf('id="' + id + '"') > 0 && m.indexOf('"' + id + '"') > 0, "A9d id solto: " + id));
  }
  return falhas;
}
module.exports = { testes };
if (require.main === module) testes().then((f) => { console.log(f.length ? f.join("\n") : "mesmo-assunto: tudo certo"); process.exit(f.length ? 1 : 0); });
