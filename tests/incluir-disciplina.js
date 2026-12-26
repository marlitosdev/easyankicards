/* INCLUIR UMA DISCIPLINA À MÃO, e trocar o peso de uma que já existe (19.336.0).
 *
 * O que precisa valer:
 *  · incluir uma disciplina pesada mostra, NA HORA, quanto ela vale, quanto as outras encolhem e como ficaria com um
 *    peso menor. A oferta de antes nascia numa aba escondida, e o botão dela não trocava peso nenhum;
 *  · manter é a primeira escolha, e fechar sem escolher também mantém;
 *  · só o peso da que entrou muda. Os das outras podem ter vindo do edital;
 *  · trocar o peso NUNCA leva junto o que está na mesma linha: a nota que elimina, a confiança do pré-edital, a optativa;
 *  · o número de questões do edital só sai com um "sim". */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const tique = () => new Promise((r) => setTimeout(r, 0));
  const botoes = (x) => x.querySelectorAll("button");

  const BASE = ["# Prefeitura X | horas: 10", "", "@ Auditoria :: 5 | minimo: 10", "+ Risco :: 4", "+ Amostragem :: 4",
    "@ Português :: 4", "+ Crase :: 4", "+ Regência :: 4", "@ Ética :: 2", "+ Conduta :: 3"].join("\n");
  const abrir = (texto) => {
    const { api } = rodar();
    api.matIniciar(); api.edIniciar();
    api.$("editalTexto").value = texto;
    api.edRender();
    return api;
  };
  const preencher = (api, nome, peso, topicos) => {
    api.ndAbrir();
    api.$("ndNome").value = nome;
    botoes(api.$("ndPesos"))[peso - 1].onclick();
    api.$("ndTopicos").value = topicos;
  };
  const linhaDe = (api, nome) => api.$("editalTexto").value.split("\n").find((l) => l.indexOf("@ " + nome) === 0);
  const desfazer = (api) => Array.from(api.$("toast").children).filter((x) => /toast-acao/.test(x.className || ""))[0];
  const PESADA = "Obrigação tributária :: 5\nCrédito tributário :: 5";
  /* "usar o peso menor": se em vez de terminar o app abrir um aviso, o teste diz qual é, e não fica esperando por ele */
  const usarMenor = async (api, p, onde) => {
    api.$("uiModalCancel").onclick();
    await tique();
    if (api.$("uiModal").open) { ok(false, onde + " em vez de trocar o peso, a tela disse: " + api.$("uiModalMsg").textContent.slice(0, 160)); api.uiModalResponder(true); }
    await p;
  };

  /* ---- N1: a janela aparece na hora, com os números das duas escolhas ---- */
  {
    const api = abrir(BASE);
    preencher(api, "Tributário", 5, PESADA);
    const p = api.ndIncluir();
    await tique();
    ok(api.$("dlgNovaDisc").open !== true, "N1 a janela de incluir continuou aberta por baixo");
    ok(api.$("uiModal").open === true, "N1b incluir uma disciplina que vale 39% da prova não mostrou nada");
    const msg = api.$("uiModalMsg").textContent;
    /* Auditoria 5×8=40, Português 4×8=32, Ética 2×3=6; Tributário 5×10=50 → 50/128 = 39%; com peso 3, 30/108 = 28% */
    ok(/Tributário/.test(msg) && /2 tópicos/.test(msg), "N1c não diz o que entrou: " + msg.slice(0, 120));
    ok(/39%/.test(msg) && /28%/.test(msg), "N1d não diz quanto ela vale com cada peso: " + msg.slice(0, 260));
    ok(!/\{[a-z]\}/.test(msg) && !/nd_|undefined|NaN/.test(msg), "N1e sobrou marcador ou chave no texto: " + msg);
    ok(/Manter peso 5/.test(api.$("uiModalOk").textContent), "N1f manter devia ser a primeira escolha: " + api.$("uiModalOk").textContent);
    ok(/Usar peso 3/.test(api.$("uiModalCancel").textContent), "N1g a segunda devia ser o peso menor: " + api.$("uiModalCancel").textContent);
    const tab = api.$("uiModalMsg").querySelectorAll("tr").map((tr) => Array.from(tr.children).map((c) => c.textContent).join("|"));
    ok(tab.length === 5, "N1h a tabela devia ter o cabeçalho, a nova e as três outras: " + JSON.stringify(tab));
    ok(tab[1] === "Tributário|nova|39%|28%", "N1i a linha da que entrou: " + tab[1]);
    ok(tab[2] === "Auditoria|51%|31%|37%" && tab[3] === "Português|41%|25%|30%" && tab[4] === "Ética|8%|5%|6%",
       "N1j as outras, da que mais encolhe para a que menos: " + JSON.stringify(tab.slice(2)));
    ok(linhaDe(api, "Tributário") === "@ Tributário :: 5", "N1k o peso mudou antes da resposta: " + linhaDe(api, "Tributário"));

    /* fechar sem escolher (Esc, clique fora) mantém: o peso foi a pessoa quem deu */
    api.uiModalResponder(false);
    await p;
    ok(linhaDe(api, "Tributário") === "@ Tributário :: 5", "N1l fechar sem escolher trocou o peso: " + linhaDe(api, "Tributário"));
    ok(/ficou com peso 5/.test(api.$("toast").textContent), "N1m a tela não confirmou o que ficou: " + api.$("toast").textContent);
    ok(api.registroAtual().some((r) => /EDITAL-PESO/.test(JSON.stringify(r)) && /mantido/.test(JSON.stringify(r))),
       "N1n o registro não diz que o peso foi mantido");
  }

  /* ---- N2: usar o peso menor muda UMA linha, avisa e desfaz ---- */
  {
    const api = abrir(BASE);
    preencher(api, "Tributário", 5, PESADA);
    const p = api.ndIncluir();
    await tique();
    await usarMenor(api, p, "N2");
    const tx = api.$("editalTexto").value;
    ok(linhaDe(api, "Tributário") === "@ Tributário :: 3", "N2 o botão não trocou o peso: " + linhaDe(api, "Tributário"));
    ok(BASE.split("\n").every((l) => tx.split("\n").indexOf(l) >= 0), "N2b mexeu em linha que já estava no plano:\n" + tx);
    ok(/peso 3/.test(api.$("toast").textContent) && /28%/.test(api.$("toast").textContent), "N2c a tela não disse o resultado: " + api.$("toast").textContent);
    const reg = JSON.stringify(api.registroAtual());
    ok(/peso baixado ao incluir/.test(reg) && /5 → 3/.test(reg), "N2d o registro não diz o que mudou");
    const b = desfazer(api);
    ok(!!b, "N2e sem Desfazer no aviso");
    if (b) b.onclick();
    ok(linhaDe(api, "Tributário") === "@ Tributário :: 5", "N2f desfazer não devolveu o peso: " + linhaDe(api, "Tributário"));
    ok(/voltou ao peso 5/.test(api.$("toast").textContent), "N2g desfazer não avisou: " + api.$("toast").textContent);
  }

  /* ---- N3: o texto que mudou enquanto a pergunta estava aberta não se perde ---- */
  {
    const api = abrir(BASE);
    preencher(api, "Tributário", 5, PESADA);
    const p = api.ndIncluir();
    await tique();
    api.$("editalTexto").value = api.$("editalTexto").value.replace("+ Conduta :: 3", "+ Conduta :: 3\n+ Sigilo :: 5");
    await usarMenor(api, p, "N3");
    ok(/\+ Sigilo :: 5/.test(api.$("editalTexto").value) && linhaDe(api, "Tributário") === "@ Tributário :: 3",
       "N3 a resposta gravou por cima do que mudou no meio-tempo:\n" + api.$("editalTexto").value);
  }

  /* ---- N4: quando não há o que oferecer, só o aviso de sempre ---- */
  {
    const quieto = async (titulo, texto, nome, peso, tops, esperado) => {
      const api = abrir(texto);
      preencher(api, nome, peso, tops);
      const p = api.ndIncluir();
      await tique();
      const msg = api.$("uiModalMsg").textContent;
      ok(esperado.test(msg) && !/Usar peso/.test(api.$("uiModalCancel").textContent + msg), titulo + ": " + msg.slice(0, 160));
      api.uiModalResponder(true);
      await p;
      ok(linhaDe(api, nome) === "@ " + nome + " :: " + peso, titulo + ": o peso mudou sozinho");
    };
    await quieto("N4 disciplina pequena não pede decisão", BASE, "Inglês", 1, "Verbos :: 1", /^Inglês incluída com 1 tópico\.$/);
    await quieto("N4b a primeira do plano não tem com quem se comparar", "# X | horas: 10\n", "Tributário", 5, PESADA, /^Tributário incluída com 2 tópicos\.$/);
    /* o edital diz o número de questões de todas: a diferença viria da conta (exata → estimada), não do peso */
    await quieto("N4c edital com número de questões não culpa o peso",
      "# X | horas: 10\n@ Auditoria :: 20q\n+ Risco :: 4\n@ Português :: 10q\n+ Crase :: 4", "Tributário", 5, PESADA, /incluída com 2 tópicos/);
  }

  /* ---- N5: trocar o peso na janela da disciplina não leva nada junto ---- */
  {
    const api = abrir(["# X | previsto: 2027-06 | horas: 10", "@ Auditoria :: 5 | minimo: 10", "+ Risco :: 4", "@ Contábil :: 4 :: provavel", "+ Balanço :: 3",
      "@ Inglês :: 2 | minimo: 50% | escolha: Língua", "+ Verbos :: 3", "@ Espanhol :: 2 | escolha: Língua", "+ Verbos :: 3"].join("\n"));
    const trocar = async (nome, peso) => { await api.edMudarPeso(api.lerEdital(api.$("editalTexto").value).disciplinas.find((d) => d.nome === nome), peso); return linhaDe(api, nome); };
    ok(await trocar("Auditoria", 2) === "@ Auditoria :: 2 | minimo: 10", "N5 a nota que elimina saiu junto com o peso: " + linhaDe(api, "Auditoria"));
    ok(await trocar("Contábil", 3) === "@ Contábil :: 3 :: provavel", "N5b a confiança do pré-edital saiu junto: " + linhaDe(api, "Contábil"));
    ok(await trocar("Inglês", 4) === "@ Inglês :: 4 | minimo: 50% | escolha: Língua", "N5c mínimo ou optativa saíram juntos: " + linhaDe(api, "Inglês"));
    const r = api.lerEdital(api.$("editalTexto").value);
    ok((r.blocos || []).some((b) => b.nome === "Auditoria" && b.minimo && b.minimo.valor === 10), "N5d o plano deixou de conhecer o mínimo de Auditoria");
    ok(/“Inglês” agora tem peso 4/.test(api.$("toast").textContent), "N5e trocar o peso não deu retorno na tela: " + api.$("toast").textContent);
  }

  /* ---- N6: o número de questões do edital só sai com um "sim" ---- */
  {
    const T = "# X | horas: 10\n@ Auditoria :: 20q | minimo: 10\n+ Risco :: 4\n@ Português :: 1q\n+ Crase :: 4\n@ Ética :: 5p\n+ Conduta :: 3";
    const api = abrir(T);
    const disc = (nome) => api.lerEdital(api.$("editalTexto").value).disciplinas.find((d) => d.nome === nome);
    let p = api.edMudarPeso(disc("Auditoria"), 2);
    await tique();
    ok(api.$("uiModal").open === true && /20 questões/.test(api.$("uiModalMsg").textContent) && /estimativa/.test(api.$("uiModalMsg").textContent),
       "N6 trocou o número de questões por um peso sem perguntar: " + api.$("uiModalMsg").textContent);
    ok(/Manter 20 questões/.test(api.$("uiModalCancel").textContent) && /Usar peso 2/.test(api.$("uiModalOk").textContent), "N6b os botões não dizem o que fazem");
    api.uiModalResponder(false);
    ok(await p === false && api.$("editalTexto").value === T, "N6c \"manter\" mudou o texto");
    p = api.edMudarPeso(disc("Auditoria"), 2);
    await tique();
    api.uiModalResponder(true);
    ok(await p === true && linhaDe(api, "Auditoria") === "@ Auditoria :: 2 | minimo: 10", "N6d com o \"sim\", só o número dá lugar ao peso: " + linhaDe(api, "Auditoria"));
    /* uma disciplina já sem número: a conta era estimativa antes da pergunta, e dizer que "vira" seria falso */
    p = api.edMudarPeso(disc("Português"), 2); await tique();
    ok(!/estimativa/.test(api.$("uiModalMsg").textContent), "N6j diz que a conta vira estimativa quando ela já é: " + api.$("uiModalMsg").textContent);
    api.uiModalResponder(false); await p;
    /* o texto mudou enquanto a pergunta estava aberta: a linha certa é a do NOME, não a do número de antes */
    p = api.edMudarPeso(disc("Português"), 2); await tique();
    api.$("editalTexto").value = api.$("editalTexto").value.replace("+ Risco :: 4", "+ Risco :: 4\n@ Nova :: 3\n+ x :: 1");
    api.uiModalResponder(true); await p;
    ok(linhaDe(api, "Português") === "@ Português :: 2" && linhaDe(api, "Nova") === "@ Nova :: 3" && /\+ x :: 1/.test(api.$("editalTexto").value),
       "N6g trocou o peso na linha errada:\n" + api.$("editalTexto").value);
    api.$("editalTexto").value = T;
    p = api.edMudarPeso(disc("Português"), 2); await tique();
    api.$("editalTexto").value = api.$("editalTexto").value.replace("@ Português :: 1q\n+ Crase :: 4\n", "");
    const semEla = api.$("editalTexto").value;
    api.uiModalResponder(true); await tique();
    ok(/não está neste edital/.test(api.$("uiModalMsg").textContent), "N6h a disciplina saiu do plano no meio da pergunta e a tela não disse: " + api.$("uiModalMsg").textContent);
    api.uiModalResponder(true);
    ok(await p === false && api.$("editalTexto").value === semEla, "N6i mexeu no texto mesmo sem achar a disciplina");
    api.$("editalTexto").value = T;
    p = api.edMudarPeso(disc("Português"), 2); await tique();
    ok(/1 questão/.test(api.$("uiModalMsg").textContent) && !/1 questões/.test(api.$("uiModalMsg").textContent), "N6e singular: " + api.$("uiModalMsg").textContent);
    api.uiModalResponder(false); await p;
    p = api.edMudarPeso(disc("Ética"), 2); await tique();
    ok(/5 pontos/.test(api.$("uiModalMsg").textContent), "N6f pontos não são questões: " + api.$("uiModalMsg").textContent);
    api.uiModalResponder(false); await p;
  }

  /* ---- N7: a janela de escolha com tabela não deixa rastro na seguinte ---- */
  {
    const { api } = rodar();
    const corpo = api.document.createElement("div");
    corpo.textContent = "CORPO";
    const a = api.uiEscolha("Com tabela", [{ valor: "x", rot: "X" }], { corpo });
    ok(/CORPO/.test(api.$("uiModalMsg").textContent), "N7 o corpo não entrou na janela");
    ok(api.$("uiModal").classList.contains("ui-modal-largo"), "N7b com tabela a janela devia ser a larga");
    api.uiModalResponder("x"); await a;
    const b = api.uiEscolha("Sem tabela", [{ valor: "x", rot: "X" }]);
    ok(!/CORPO/.test(api.$("uiModalMsg").textContent) && !api.$("uiModal").classList.contains("ui-modal-largo"), "N7c a tabela da anterior ficou na janela");
    api.uiModalResponder("x"); await b;
  }

  return falhas;
}

module.exports = { testes };
