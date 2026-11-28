/* =====================================================================
 * MODOS — o registro
 *
 * A barra lateral não é um menu com um "if" para cada botão: é um
 * REGISTRO. Acrescentar um modo novo é acrescentar uma entrada aqui e
 * uma <section data-modo="..."> no HTML. Nada mais muda — nem o app.js,
 * nem o parser, nem os modos que já existem.
 *
 * Três decisões que sustentam isso (ver PLANO-edital.md):
 *  - o modo atual mora em localStorage, então reabrir volta onde estava;
 *  - cada modo usa o seu próprio prefixo de armazenamento
 *    (eac_edital_*, eac_resumo_*): nada compartilhado por acidente;
 *  - trocar de modo NÃO recarrega a página nem toca no editor — o texto
 *    dos cartões continua intacto quando você volta.
 * ===================================================================== */

/* Cada entrada diz onde MORA a sua seção. Poderia procurar por
 * "[data-modo]", mas então o registro deixaria de ser a única fonte da
 * verdade: quem lê esta lista sabe tudo sobre os modos sem abrir o HTML. */
/* "rotuloCurto" é opcional — só quem precisa de um rótulo mais curto para
 * caber na fileira de uma linha só do celular o declara. Sem ele,
 * montarBarraModos() repete o rótulo cheio; só "material" precisa hoje. */
/* (19.73.0) a ordem pedida: Edital, Cartões, Discursivas, Questões e o resto */
const MODOS = [
  { id: "edital", secao: "secEdital", icone: "📋", rotulo: "modo_edital", pronto: true },
  { id: "cartoes", secao: "secCartoes", icone: "🗂", rotulo: "modo_cartoes", pronto: true },
  { id: "discursivas", secao: "secDiscursivas", icone: "✍", rotulo: "modo_discursivas", pronto: true },
  { id: "questoes", secao: "secQuestoes", icone: "❓", rotulo: "modo_questoes", pronto: true },
  { id: "material", secao: "secResumos", icone: "📚", rotulo: "modo_material",
    rotuloCurto: "modo_material_curto", pronto: true },
  /* (19.136.0) a aba "Ferramentas" foi extinta: a importação e as versões do texto foram para ⚙ Configurações, e os
   * dois "em breve" (pasta automática, backup completo) já existem no backup */
];

let modoAtual = "cartoes";

function trocarModo(id) {
  if (!MODOS.some((m) => m.id === id)) id = "cartoes";
  /* (19.217.0) o Domínio ou o Painel aberto dentro da aba do edital fecha ao sair dela */
  if (id !== "edital" && typeof portaVistaSoltar === "function") { try { portaVistaSoltar(); } catch (e) {} }
  modoAtual = id;
  MODOS.forEach((m) => {
    const s = document.getElementById(m.secao);
    if (s) s.hidden = m.id !== id;
  });
  const nav = document.getElementById("barraModos");
  if (nav) Array.from(nav.children || []).forEach(marcar);
  function marcar(b) {
    const meu = b.dataset.modo === id;
    b.classList.toggle("ativo", meu);
    b.setAttribute("aria-selected", meu ? "true" : "false");
  }
  /* O rodapé de exportação é da bancada de CARTÕES: "Baixar .txt" e "Baixar
   * .apkg" não significam nada no edital, e botão que não faz sentido no
   * contexto é botão que ensina o usuário a desconfiar da tela.
   *
   * A DIV INTEIRA ESCONDE, não só o conteúdo: desde que a chave da IA e
   * o diagnóstico se mudaram para dlgConfig, "rodapeExportar" é tudo o
   * que resta dentro de "rodape" — escondê-lo sozinho deixava a barra
   * de pé, vazia, ocupando ~20px em todo modo que não é cartões. */
  const rod = document.getElementById("rodape");
  if (rod) rod.hidden = id !== "cartoes";
  if (typeof medirRodape === "function") medirRodape();
  /* (19.39.0) a tela de Questões se refaz ao ser aberta: o banco (IndexedDB) e os editais podem ter chegado depois */
  if (id === "questoes" && typeof qsUiRender === "function") { try { qsUiRender(); } catch (e) {} }
  /* (19.73.0) a tela das discursivas também se refaz ao abrir (o treino pode ter sido marcado na agenda) */
  if (id === "discursivas" && typeof dsRender === "function") { try { dsRender(); } catch (e) {} }
  /* (19.160.0) e a agenda se refaz ao abrir o Edital quando algo das Discursivas mudou (a faixa da discursiva) */
  if (id === "edital" && typeof dsAgendaSuja !== "undefined" && dsAgendaSuja && typeof hubPintarAgenda === "function") {
    dsAgendaSuja = false;
    setTimeout(() => { try { hubPintarAgenda(); } catch (e) {} }, 0);
  }
  try { localStorage.setItem("eac_modo", id); } catch (e) {}
  if (typeof reg === "function") reg("MODO", "modo " + id);
}

/* =====================================================================
 * A BARRA TEM NOME, E PODE ENCOLHER
 *
 * A faixa nunca se apresentou. "Cartões, Edital, Material de estudos,
 * Questões, Ferramentas" são cinco lugares diferentes do aplicativo, e
 * quem chega não tem como saber que aquilo é a navegação — parecia uma
 * fileira de botões soltos acima do conteúdo.
 *
 * E ela custa caro em tela pequena: cinco rótulos por extenso comem uma
 * faixa inteira antes de o conteúdo começar. Recolhida, fica só o ícone;
 * o nome vira dica do botão, e a escolha fica guardada — quem trabalha
 * num monitor pequeno não quer refazer isso toda manhã.
 * ================================================================== */
const MODOS_CHAVE_RECOLHIDA = "eac_modos_recolhida";
let modosRecolhida = false;

function modosCarregarEstado() {
  try { modosRecolhida = localStorage.getItem(MODOS_CHAVE_RECOLHIDA) === "1"; }
  catch (e) { modosRecolhida = false; }
  return modosRecolhida;
}

function modosRecolher(sim) {
  modosRecolhida = sim === undefined ? !modosRecolhida : !!sim;
  try {
    localStorage.setItem(MODOS_CHAVE_RECOLHIDA, modosRecolhida ? "1" : "0");
  } catch (e) {}
  modosPintarRecolhida();
  if (typeof reg === "function") {
    reg("MODO", modosRecolhida ? "barra de modos recolhida" : "barra de modos aberta");
  }
  return modosRecolhida;
}

function modosPintarRecolhida() {
  const cx = document.getElementById("modosCaixa");
  /* "modos-recolhida", nunca "modos-min": esta segunda e' a classe do
   * BOTAO (all:unset, 20x20), e po-la no contentor encolhia a faixa
   * inteira para 20 pixels. */
  if (cx && cx.classList) cx.classList.toggle("modos-recolhida", modosRecolhida);
  const b = document.getElementById("btnModosRecolher");
  if (b) {
    b.textContent = modosRecolhida ? "»" : "«";
    b.title = typeof t === "function"
      ? t(modosRecolhida ? "modos_abrir_ajuda" : "modos_recolher_ajuda") : "";
    b.setAttribute("aria-expanded", modosRecolhida ? "false" : "true");
  }
  /* RECOLHIDA, O RÓTULO VIRA DICA — não some.
   * Um ícone sozinho é um enigma para quem ainda não decorou; o nome
   * continua alcançável parando o mouse em cima, e o leitor de tela
   * continua lendo o botão inteiro. */
  const nav = document.getElementById("barraModos");
  if (nav) {
    (Array.from(nav.children || [])).forEach((b2) => {
      const m = MODOS.filter((x) => x.id === (b2.dataset && b2.dataset.modo))[0];
      if (!m) return;
      const nome = typeof t === "function" ? t(m.rotulo) : m.id;
      b2.title = modosRecolhida ? nome : "";
      b2.setAttribute("aria-label", nome);
    });
  }
}

function montarBarraModos() {
  const nav = document.getElementById("barraModos");
  if (!nav) return;
  nav.innerHTML = "";
  MODOS.forEach((m) => {
    const b = document.createElement("button");
    b.className = "modo-btn" + (m.pronto ? "" : " modo-breve");
    b.dataset.modo = m.id;
    b.type = "button";
    b.setAttribute("role", "tab");
    const ic = document.createElement("span");
    ic.className = "modo-ic";
    ic.textContent = m.icone;
    const rot = document.createElement("span");
    rot.className = "modo-rot";
    rot.textContent = typeof t === "function" ? t(m.rotulo) : m.id;
    /* o rótulo curto é um <span> À PARTE, não um texto trocado por JS: o
     * CSS escolhe qual dos dois mostrar por largura de tela (fileira
     * única no celular, coluna no computador), sem o JS precisar saber
     * de breakpoint nem recriar nada ao redimensionar a janela. */
    const rotC = document.createElement("span");
    rotC.className = "modo-rot-curto";
    rotC.textContent = typeof t === "function" ? t(m.rotuloCurto || m.rotulo) : m.id;
    b.append(ic, rot, rotC);
    if (!m.pronto) {
      const selo = document.createElement("span");
      selo.className = "modo-selo";
      selo.textContent = typeof t === "function" ? t("modo_em_breve") : "em breve";
      b.append(selo);
    }
    b.onclick = () => trocarModo(m.id);
    nav.append(b);
  });
  const b = document.getElementById("btnModosRecolher");
  if (b) b.onclick = () => modosRecolher();
  modosCarregarEstado();
  modosPintarRecolhida();

  let guardado = "cartoes";
  try { guardado = localStorage.getItem("eac_modo") || "cartoes"; } catch (e) {}
  trocarModo(guardado);
}
