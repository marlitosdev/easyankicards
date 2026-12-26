/* =====================================================================
 * O TECLADO NOS AVISOS (19.338.0)
 *
 * O DEFEITO. O aviso respondia "true" a qualquer Enter e "false" a qualquer Esc, estivesse o foco onde estivesse, e a
 * tecla seguia viagem. Enter em "continuar de onde parei" descartava a rodada de questões; Enter em "Cancelar"
 * confirmava; o aviso reabria sozinho; Esc fechava também a janela de baixo, com o texto dela. Com o mouse nada disso
 * acontece, e os testes respondiam aos avisos por dentro (_uiFechar), sem tecla nenhuma: por isso durou.
 *
 * COMO SE PROVA. O simulador não tem teclado. "teclado()" faz com uma tecla o que o navegador faz, na mesma ordem:
 *   1. keydown em quem está em foco e depois nos ouvintes do documento, até alguém parar a fila. Entre um ouvinte e
 *      outro correm as promessas: o aviso SEGUINTE já pode abrir no meio da mesma tecla;
 *   2. se ninguém impediu, a ação da tecla em quem tem o foco AGORA, e não em quem tinha no começo: Enter aperta o
 *      botão, Esc fecha a janela de cima. Era daqui que o aviso voltava;
 *   3. fechar uma janela devolve o foco a quem o tinha quando ela abriu.
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const { rodar } = require("./fumaca.js");

const HTML = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
/* os elementos fixos de uma janela, na ordem da página */
const idsDaJanela = (id) => {
  const m = new RegExp('<dialog[^>]*\\bid="' + id + '"[^>]*>([\\s\\S]*?)</dialog>').exec(HTML);
  return m ? [...m[1].matchAll(/\bid="([^"]+)"/g)].map((x) => x[1]) : [];
};

const respirar = async () => { for (let i = 0; i < 3; i++) await new Promise((r) => setImmediate(r)); };

/* "tela" é o que rodar() devolve */
function teclado(tela) {
  const { api } = tela, doc = tela.janela.document;
  const T = { foco: null, pilha: [] };
  const comFoco = (el) => {
    if (el && el.focus && !el._comFoco) { const f = el.focus; el._comFoco = true; el.focus = () => { f.call(el); T.foco = el; }; }
    return el;
  };
  /* o que está dentro da janela: os elementos da página e os que o app criou */
  const criados = (el, lista) => { Array.from(el.children || []).forEach((c) => { lista.push(c); criados(c, lista); }); return lista; };
  const dentroDe = (dlg) => idsDaJanela(dlg.id).map((id) => api.$(id)).filter(Boolean).reduce((l, x) => criados(x, l.concat(x)), []).concat(criados(dlg, []));
  /* a janela passa a mexer no foco, como no navegador: abrir leva ao primeiro campo ou botão, fechar devolve */
  T.vestir = (id) => {
    const dlg = api.$(id), abre = dlg.showModal, fecha = dlg.close;
    dlg.showModal = function () {
      abre.call(dlg);
      T.pilha.push({ dlg, antes: T.foco });
      const dentro = dentroDe(dlg);
      dentro.forEach(comFoco);
      T.foco = dentro.find((x) => /^(BUTTON|INPUT|SELECT|TEXTAREA)$/.test(x.tagName) && !x.hidden && x.style.display !== "none") || null;
    };
    dlg.close = function () {
      if (!dlg.open) return;
      fecha.call(dlg);
      const i = T.pilha.map((x) => x.dlg).lastIndexOf(dlg);
      if (i >= 0) T.foco = T.pilha.splice(i, 1)[0].antes;
      ((dlg._ouv && dlg._ouv.close) || []).forEach((f) => f({ target: dlg }));
    };
    return dlg;
  };
  T.novo = (tag, props) => comFoco(Object.assign(doc.createElement(tag), props || {}));
  T.tecla = async (key, segurada) => {
    let parou = false, impediu = false;
    const alvo = T.foco || doc.body;
    const ev = { key, repeat: !!segurada, target: alvo, get defaultPrevented() { return impediu; },
      preventDefault() { impediu = true; }, stopPropagation() { parou = true; }, stopImmediatePropagation() { parou = true; } };
    if (typeof alvo.onkeydown === "function") { alvo.onkeydown(ev); await respirar(); }
    for (const f of api.docOuvintes("keydown").slice()) { if (parou) break; f(ev); await respirar(); }
    if (impediu) return ev;
    if (key === "Enter") {
      const b = T.foco;
      if (b && /^(BUTTON|A|SUMMARY)$/.test(b.tagName) && typeof b.onclick === "function") b.onclick({ target: b });
    } else if (key === "Escape" && T.pilha.length) {
      const d = T.pilha[T.pilha.length - 1].dlg;
      let ficou = false;
      ((d._ouv && d._ouv.cancel) || []).forEach((f) => f({ target: d, preventDefault() { ficou = true; } }));
      if (!ficou) d.close();
    }
    await respirar();
    return ev;
  };
  T.segurar = async (key, vezes) => { for (let i = 0; i < vezes; i++) await T.tecla(key, true); };
  T.vestir("uiModal");
  return T;
}

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const montar = () => { const r = rodar(); return { api: r.api, T: teclado(r), aviso: r.api.$("uiModal") }; };
  /* a resposta de uma pergunta, ou "sem resposta" enquanto ela espera */
  const ouvir = (p) => { const x = { v: "sem resposta" }; p.then((v) => { x.v = v; }); return x; };

  /* ---- T1: o aviso que voltava ---- */
  {
    const { api, T, aviso } = montar();
    let abriu = 0;
    const b = T.novo("button", { onclick: () => { abriu++; api.uiAlert("Dê um nome à disciplina antes de incluir."); } });
    b.focus();
    await T.tecla("Enter");
    ok(abriu === 1 && aviso.open, "T1 Enter no botão abre o aviso");
    await T.tecla("Enter");
    ok(!aviso.open && abriu === 1, "T1a Enter fecha o aviso, e a mesma tecla não aperta de novo o botão que o abriu (abriu " + abriu + " vezes)");
    ok(T.foco === b, "T1b o foco volta ao botão de antes");
  }

  /* ---- T2: sim ou não, vale o botão em foco ---- */
  {
    const { api, T } = montar();
    const caso = async (id) => { const r = ouvir(api.uiConfirm("Apagar este edital?", { perigo: true, ok: "Apagar" })); if (id) api.$(id).focus(); else T.foco = null; await T.tecla("Enter"); return r.v; };
    ok((await caso("uiModalCancel")) === false, "T2 Enter em 'Cancelar' cancela (respondia OK)");
    ok((await caso("uiModalOk")) === true, "T2a Enter no OK confirma");
    ok((await caso("")) === true, "T2b sem nada em foco (a pessoa clicou no texto do aviso), Enter é o botão principal");
  }

  /* ---- T3: três saídas, cada uma responde o próprio valor ---- */
  {
    const { api, T } = montar();
    const ops = [{ valor: "salvar", rot: "Salvar" }, { valor: "sair", rot: "Sair sem salvar" }, { valor: "ficar", rot: "Continuar aqui" }];
    const caso = async (id) => { const r = ouvir(api.uiEscolha("O que fazer com o texto?", ops)); if (id) api.$(id).focus(); await T.tecla("Enter"); return r.v; };
    const v = [await caso(""), await caso("uiModalOk"), await caso("uiModalCancel"), await caso("uiModalTerceiro")];
    ok(JSON.stringify(v) === JSON.stringify(["salvar", "salvar", "sair", "ficar"]), "T3 Enter responde o valor do botão em foco, e nunca um valor que não foi oferecido: " + JSON.stringify(v));
    const r = ouvir(api.uiEscolha("O que fazer com o texto?", ops));
    T.foco = null;
    await T.tecla("Enter");
    ok(r.v === "salvar", "T3a sem nada em foco, Enter é a primeira opção: " + JSON.stringify(r.v));
    const s = ouvir(api.uiConfirm("E a pergunta seguinte?"));
    api.$("uiModalCancel").focus();
    await T.tecla("Enter");
    ok(s.v === false, "T3b depois de uma escolha, os botões do aviso comum voltam a responder sim e não: " + JSON.stringify(s.v));
  }

  /* ---- T4: tecla segurada ---- */
  {
    const { api, T, aviso } = montar();
    let abriu = 0;
    const seq = [];
    const b = T.novo("button", { onclick: async () => { abriu++; seq.push(await api.uiConfirm("Primeira?")); seq.push(await api.uiConfirm("Apagar tudo?", { perigo: true })); } });
    b.focus();
    await T.tecla("Enter");
    await T.segurar("Enter", 4);
    ok(aviso.open && !seq.length, "T4 segurar o Enter que abriu o aviso não o responde: " + JSON.stringify(seq));
    await T.tecla("Enter");
    await T.segurar("Enter", 4);
    ok(aviso.open && seq.length === 1, "T4a segurar o Enter não responde a pergunta seguinte, que ninguém leu: " + JSON.stringify(seq));
    await T.tecla("Enter");
    await T.segurar("Enter", 4);
    ok(!aviso.open && seq.length === 2 && abriu === 1, "T4b nem aperta de novo o botão que recebeu o foco de volta (abriu " + abriu + " vezes)");
    await T.tecla("Enter");
    ok(abriu === 2 && aviso.open, "T4c soltou e apertou de novo: o botão funciona");
    await T.tecla("Enter");                    /* responde as duas e deixa a tela sem aviso */
    await T.tecla("Enter");
    const ta = T.novo("textarea");
    ta.focus();
    const evs = [await T.tecla("Enter"), await T.tecla("Enter", true), await T.tecla("Enter", true)];
    ok(!aviso.open && evs.every((e) => !e.defaultPrevented), "T4d sem aviso na tela, segurar Enter numa caixa de texto continua pulando linhas: " + JSON.stringify(evs.map((e) => e.defaultPrevented)));
  }

  /* ---- T5: Esc fecha só o aviso ---- */
  {
    const { api, T, aviso } = montar();
    const baixo = T.vestir("dlgNovaDisc");
    baixo.showModal();
    const r = ouvir(api.uiConfirm("Dê um nome à disciplina."));
    await T.tecla("Escape");
    ok(r.v === false && !aviso.open, "T5 Esc desiste do aviso");
    ok(baixo.open, "T5a e a janela de baixo continua aberta, com o que a pessoa escreveu");
    await T.segurar("Escape", 3);
    ok(baixo.open, "T5b nem segurando a tecla");
    await T.tecla("Escape");
    ok(!baixo.open, "T5c um Esc novo, sem aviso na tela, é da janela: ela fecha");
  }

  /* ---- T6: a pergunta com caixa de texto ---- */
  {
    const { api, T, aviso } = montar();
    const vistos = [];
    const fluxo = async () => { const v = await api.uiPrompt("Nome deste computador", "PC da sala"); vistos.push(v); if (v !== null) { await api.uiAlert("Agora se chama " + v); vistos.push("leu"); } };
    fluxo();
    ok(T.foco === api.$("uiPromptInput"), "T6 a caixa de texto recebe o foco");
    api.$("uiPromptInput").value = "Notebook";
    await T.tecla("Enter");
    ok(vistos[0] === "Notebook", "T6a Enter na caixa confirma o que foi digitado: " + JSON.stringify(vistos));
    ok(aviso.open && vistos.length === 1 && /Notebook/.test(api.$("uiModalMsg").textContent), "T6b o aviso que vem em seguida fica na tela: a mesma tecla o fechava antes de alguém ler");
    await T.tecla("Enter");
    ok(!aviso.open && vistos.length === 2, "T6c e fecha com o próximo Enter");
    fluxo();
    await T.tecla("Escape");
    ok(vistos[2] === null && !aviso.open, "T6d Esc na caixa desiste, sem gravar nome nenhum: " + JSON.stringify(vistos));
  }

  /* ---- T7: o que houver no texto do aviso ---- */
  {
    const { api, T, aviso } = montar();
    let viu = 0;
    const r = ouvir(api.uiAlert("12 questões gravadas."));
    const ver = T.novo("button", { onclick: () => { viu++; api._uiFechar("viu"); } });
    api.$("uiModalMsg").append(ver);
    ver.focus();
    await T.tecla("Enter");
    ok(viu === 1 && r.v === "viu", "T7 Enter num botão dentro do texto aperta esse botão, e não o OK: " + JSON.stringify([viu, r.v]));
    const s = ouvir(api.uiConfirm("Trocar o texto?"));
    const mais = T.novo("summary", { textContent: "ver o que muda" });
    api.$("uiModalMsg").append(mais);
    mais.focus();
    const ev = await T.tecla("Enter");
    ok(s.v === "sem resposta" && aviso.open && !ev.defaultPrevented, "T7a Enter num 'ver mais' abre a seção (a tecla chega a ele) e não responde a pergunta");
    api._uiFechar(false);
    let abriu = 0;
    const u = ouvir(api.uiConfirm("Trocar o texto?"));
    const ficha = T.novo("div", { onkeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); abriu++; } } });
    api.$("uiModalMsg").append(ficha);
    ficha.focus();
    await T.tecla("Enter");
    ok(abriu === 1 && u.v === "sem resposta" && aviso.open, "T7b um item do texto que já trata o Enter fica com ele: " + JSON.stringify([abriu, u.v]));
    api._uiFechar(false);
  }

  /* ---- T8: a tecla de outra janela não responde o aviso ---- */
  {
    const { api, T, aviso } = montar();
    const campo = T.novo("input", { onkeydown: (ev) => { ev.preventDefault(); api.uiAlert("Já existe uma pasta com esse nome."); } });
    campo.focus();
    await T.tecla("Enter");
    ok(aviso.open, "T8 o aviso aberto por um Enter num campo fica na tela (a mesma tecla o respondia)");
  }
  {
    const { api, T, aviso } = montar();
    const r = ouvir(api.uiConfirm("Apagar este edital?", { perigo: true }));
    const cima = T.vestir("dlgNovaDisc");
    cima.showModal();                          /* uma janela que se abriu sozinha por cima da pergunta */
    let apertou = 0;
    const b = T.novo("button", { onclick: () => { apertou++; } });
    b.focus();
    await T.tecla("Enter");
    ok(apertou === 1 && r.v === "sem resposta" && aviso.open, "T8a com outra janela por cima, Enter é do botão dela, e a pergunta de baixo continua esperando: " + JSON.stringify([apertou, r.v]));
    await T.tecla("Escape");
    ok(!cima.open && r.v === "sem resposta" && aviso.open, "T8b e Esc fecha só a de cima: " + JSON.stringify(r.v));
    api._uiFechar(false);
  }

  /* ---- T9: as duas janelas que respondem pelo mesmo canal ---- */
  {
    const { api, T } = montar();
    api.leiIniciar();
    const src = "Art. 1º Primeiro texto da lei. Art. 2º Segundo texto da lei. Art. 3º Terceiro texto da lei. Art. 4º Quarto texto da lei.";
    const dlg = T.vestir("dlgLeiSep");
    const r = ouvir(api.leiSepConferir(src, api.leiSepararColagem(src), "criar").then((v) => (v ? "continuar" : "voltar")));
    api.$("leiSepIr").focus();
    api.$("leiSepIr").value = "3";
    await T.tecla("Enter");
    ok(r.v === "sem resposta" && dlg.open, "T9 separação da lei: Enter em 'ir ao artigo' só vai ao artigo (continuava a inclusão sem conferir): " + r.v);
    api.$("btnLeiSepFTodos").focus();
    await T.tecla("Enter");
    ok(r.v === "sem resposta" && dlg.open, "T9a e num filtro só filtra: " + r.v);
    api.$("btnLeiSepContinuar").focus();
    await T.tecla("Enter");
    ok(r.v === "continuar" && !dlg.open, "T9b em 'continuar', continua: " + r.v);
    const s = ouvir(api.leiSepConferir(src, api.leiSepararColagem(src), "criar").then((v) => (v ? "continuar" : "voltar")));
    await T.tecla("Escape");
    ok(s.v === "voltar" && !dlg.open, "T9c Esc volta sem mexer em nada: " + s.v);
  }
  {
    const { api, T } = montar();
    api.jurIniciarTela();
    const form = T.vestir("dlgJuris"), dlg = T.vestir("dlgJurParecido");
    form.showModal();
    const novo = { tribunal: "STF", classe: "RE", numero: "111", tese: "Tese nova" };
    const par = [{ j: { id: "j1", tribunal: "STF", classe: "RE", numero: "111", tese: "Tese que já existe", topicos: [] }, motivo: "tese", pct: 100 }];
    const r = ouvir(api.jurConfirmarParecidos(novo, par, ""));
    api.$("btnJurParUsar_0").focus();
    ok(T.foco && T.foco.id === "btnJurParUsar_0", "T9d-pre o foco está em 'usar este'");
    await T.tecla("Enter");
    ok(r.v && r.v.acao === "usar" && r.v.id === "j1", "T9d julgado parecido: Enter em 'usar este' usa o que existe (criava outro, repetido): " + JSON.stringify(r.v));
    const s = ouvir(api.jurConfirmarParecidos(novo, par, ""));
    await T.tecla("Escape");
    ok(s.v && s.v.acao === "cancelar" && !dlg.open && form.open, "T9e Esc volta ao formulário, que continua aberto com o que foi escrito: " + JSON.stringify([s.v, form.open]));
  }

  /* ---- T10: de ponta a ponta, na rodada de questões ---- */
  for (const c of [{ n: 2, nome: "pela metade", rot: /continuar/i }, { n: 3, nome: "terminada", rot: /registrar/i }]) {
    const { api, T, aviso } = montar();
    api.qsBancoPor([1, 2, 3].map((k) => ({ id: "q" + k, enunciado: "enunciado " + k, tipo: "ce", gabarito: "C", opcoes: null,
      disciplina: "Direito Tributário", topico: "Princípios", chave: api.matChave("Direito Tributário", "Princípios") })));
    api.qsSessaoIniciar(api.qsBancoAtual(), { escopo: "teste" });
    for (let k = 0; k < c.n; k++) { api.qsResponder("C"); api.qsAndar(1); }
    api.qsUiResponderAbrir(api.qsBancoAtual(), "aba", "teste");
    await respirar();
    ok(aviso.open && T.foco === api.$("uiModalOk") && c.rot.test(T.foco.textContent), "T10 rodada " + c.nome + ": a pergunta abre com o foco em " + (T.foco && T.foco.textContent));
    await T.tecla("Enter");
    ok(api.qsPlacar().feitas === c.n && !/descartada sem registrar/.test(api.registroTexto()),
       "T10a rodada " + c.nome + ": Enter no botão em foco mantém as " + c.n + " respostas (DESCARTAVA a rodada): ficaram " + api.qsPlacar().feitas);
  }

  /* ---- T11: a tecla que respondeu o aviso não chega aos atalhos da janela de baixo ---- */
  {
    const { api, T, aviso } = montar();
    api.matIniciar(); api.qsUiIniciar();       /* é aqui que a janela de questões liga os atalhos dela */
    api.qsBancoPor([1, 2, 3].map((k) => ({ id: "q" + k, enunciado: "enunciado " + k, tipo: "ce", gabarito: "C", opcoes: null,
      disciplina: "Direito Tributário", topico: "Princípios", chave: api.matChave("Direito Tributário", "Princípios") })));
    T.vestir("dlgQsResponder");
    api.qsUiResponderAbrir(api.qsBancoAtual(), "aba", "teste");
    await respirar();
    api.qsResponder("C");
    api.qsUiPintarSessao();
    const antes = api.qsSessaoAtual().i;
    T.foco = null;
    await T.tecla("Enter");
    const andou = api.qsSessaoAtual().i;
    ok(andou === antes + 1, "T11-pre na janela de questões, Enter vai para a próxima: " + antes + " → " + andou);
    api.qsResponder("C");
    api.qsUiPintarSessao();
    api.uiAlert("Nota guardada.");
    T.foco = null;
    await T.tecla("Enter");
    ok(!aviso.open && api.qsSessaoAtual().i === andou, "T11 Enter fecha o aviso e não pula a questão de baixo: " + andou + " → " + api.qsSessaoAtual().i);
  }

  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes, teclado };
