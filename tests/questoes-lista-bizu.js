/* =====================================================================
 * (19.275.0) A LISTA DE QUESTÕES EM PÁGINAS E O BIZU NUMA JANELA
 *
 * O RELATO: a lista "está abrindo e mostrando uma lista enorme de questões, fazendo até mesmo a barra de rolagem ficar
 * gigante sem necessidade já que tem filtros"; e o bizu "ao abrir está tomando a maioria do espaço da página e
 * arrastando para baixo o restante de interface".
 *
 * O QUE PRECISA SER VERDADE:
 *  L1 a lista mostra 20 questões e, no fim, quantas aparecem de quantas e "mostrar mais 20 (faltam N)";
 *  L2 "mostrar mais" soma 20; na última página o botão some;
 *  L3 trocar um filtro volta para as 20 primeiras; responder/gravar sem trocar filtro mantém a página;
 *  L4 "Responder as N" continua contando todas as filtradas, não só as visíveis;
 *  B1 o bizu abre numa janela (dlgQsBizu), com título, contagem e de onde vêm as dicas;
 *  B2 o botão do caderno só diz "ver como bizu (N)" — fechar é na janela; fechar deixa o estado em dia;
 *  B3 pela véspera da Revisão 360, a janela abre com todo o caderno do edital, sem mexer nos filtros da aba;
 *  B4 sem dica nenhuma no escopo, não abre janela vazia: avisa.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const NL = String.fromCharCode(10);
  const T = (d, acertou) => ({ q: "2026-11-" + String(d).padStart(2, "0") + "T10:00:00Z", resp: "C", acertou });

  /* ---------------- L: a lista em páginas ---------------- */
  {
    const { api } = rodar();
    api.matIniciar(); api.qsUiIniciar();
    const qs = [];
    for (let i = 1; i <= 45; i++) qs.push({ id: "q" + i, enunciado: "Questão número " + i + " sobre o tema.", gabarito: "C", tipo: "ce",
      disciplina: i <= 30 ? "Financeiro" : "Tributário", topico: "T", chave: (i <= 30 ? "financeiro" : "tributario") + "›t", tentativas: [T(1, false)] });
    api.qsBancoPor(qs);
    api.qsUiRender();
    const itens = () => api.$("qsLista").querySelectorAll(".qs-item").length;
    const mais = () => api.$("qsLista").querySelectorAll("button").find((b) => b.id === "btnQsListaMais");
    const pe = () => api.$("qsLista").querySelectorAll(".qs-lista-mais")[0];
    ok(itens() === 20, "L1 a lista começa com 20: " + itens());
    ok(mais() && /mostrar mais 20 \(faltam 25\)/.test(mais().textContent) && pe() && /Mostrando 20 de 45/.test(pe().textContent),
      "L1b o fim da página diz quantas e quantas faltam: " + (pe() && pe().textContent));
    ok(/Responder as 45|45/.test(api.$("btnQsResponderTudo").textContent), "L4 'Responder' conta todas as filtradas: " + api.$("btnQsResponderTudo").textContent);
    (mais() || { onclick() {} }).onclick();
    ok(itens() === 40 && mais() && /mostrar mais 5 \(faltam 5\)/.test(mais().textContent), "L2 mais 20, e o último lote diz o que sobra: " + itens() + " · " + (mais() && mais().textContent));
    api.qsUiRender();
    ok(itens() === 40, "L3b redesenhar sem trocar filtro mantém a página: " + itens());
    (mais() || { onclick() {} }).onclick();
    ok(itens() === 45 && !mais() && !pe(), "L2b a última página, sem botão: " + itens());
    api.qsUiCadernoAbrir();
    ok(itens() === 20, "L3 trocar um filtro volta para as 20 primeiras: " + itens());
  }

  /* ---------------- B: o bizu numa janela ---------------- */
  {
    const { api } = rodar();
    api.matIniciar(); api.edIniciar(); api.qsUiIniciar();
    const ed = api.edCriar("TCE", ["# TCE | prova: 2027-06-01 | horas: 20", "@ Financeiro :: 5", "+ Créditos :: 5"].join(NL));
    const chE = api.matChave("Financeiro", "Créditos");
    api.qsBancoPor([
      { id: "a1", enunciado: "Do edital", gabarito: "C", tipo: "ce", disciplina: "Financeiro", topico: "Créditos", chave: chE, tentativas: [T(1, false)], dica: "Crédito especial se reforça com novo crédito especial." },
      { id: "a2", enunciado: "De fora", gabarito: "C", tipo: "ce", disciplina: "Outra", topico: "Solto", chave: "outra›solto", tentativas: [T(1, false)], dica: "Imunidade não é isenção." },
      { id: "a3", enunciado: "Sem dica", gabarito: "C", tipo: "ce", disciplina: "Outra", topico: "Solto", chave: "outra›solto", tentativas: [T(1, false)] },
    ]);
    api.qsUiRender();
    const bb = api.$("btnQsBizu");
    ok(!bb.hidden && bb.textContent === "💡 ver como bizu (2)", "B2 o botão só diz quantas dicas: " + bb.textContent);
    const n = api.qsUiBizuAbrir(null);
    ok(n === 2 && api.qsUiBizuAbertoAgora() && api.$("dlgQsBizu").open, "B1 abre a janela com as 2 dicas: " + n);
    ok(/Bizu para a véspera · 2 dica/.test(api.$("qsBizuTit").textContent), "B1b o título com a contagem: " + api.$("qsBizuTit").textContent);
    ok(/caderno de erros e chutes · todas as disciplinas/.test(api.$("qsBizuEscopo").textContent), "B1c diz de onde vêm: " + api.$("qsBizuEscopo").textContent);
    ok(/Imunidade/.test(api.$("qsBizu").textContent) && /Crédito especial/.test(api.$("qsBizu").textContent), "B1d as linhas dentro da janela");
    ok(bb.textContent === "💡 ver como bizu (2)", "B2b com a janela aberta, o botão não vira 'fechar': " + bb.textContent);
    api.qsUiBizuFechar();
    ok(!api.qsUiBizuAbertoAgora() && !api.$("dlgQsBizu").open, "B2c fechar deixa o estado em dia");
    /* a disciplina escolhida aparece no "de onde" */
    api.qsUiFiltroAtual().disciplina = "Outra";
    ok(/caderno de erros e chutes · Outra · todos os tópicos/.test(api.qsUiBizuEscopoTexto(null)), "B1e o filtro da aba no 'de onde': " + api.qsUiBizuEscopoTexto(null));
    api.qsUiFiltroAtual().disciplina = "";
    /* a véspera: todo o caderno do edital, sem mexer nos filtros */
    const antes = JSON.stringify(api.qsUiFiltroAtual());
    const n2 = api.qsUiBizuAbrir({ edital: ed.id });
    ok(n2 === 1 && /Crédito especial/.test(api.$("qsBizu").textContent) && !/Imunidade/.test(api.$("qsBizu").textContent), "B3 pela véspera, só o caderno do edital: " + n2);
    ok(/TCE/.test(api.$("qsBizuEscopo").textContent), "B3b o nome do edital no 'de onde': " + api.$("qsBizuEscopo").textContent);
    ok(JSON.stringify(api.qsUiFiltroAtual()) === antes, "B3c os filtros da aba ficam como estavam");
    api.qsUiBizuFechar();
    /* sem dica no escopo: não abre janela vazia */
    const n3 = api.qsUiBizuAbrir({ edital: "nao-existe" });
    ok(n3 === 0 && !api.qsUiBizuAbertoAgora() && !api.$("dlgQsBizu").open, "B4 sem dica, não abre janela vazia");
    ["qs_bizu_dlg_tit", "qs_bizu_fechar_dlg", "qs_bizu_vazio", "qs_bizu_de_caderno", "qs_bizu_de_todas", "qs_bizu_de_topicos", "qs_lista_mostrando", "qs_lista_mais"]
      .forEach((k) => ["pt", "en"].forEach((lg) => { api.setLanguage(lg); ok(api.t(k) !== k, "falta " + k + " em " + lg); }));
    api.setLanguage("pt");
  }
  return falhas;
}
module.exports = { testes };
