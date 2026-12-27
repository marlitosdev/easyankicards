/* =====================================================================
 * COMO PEDIR À IA — a escolha do jeito, e o preparo do Gemini (19.330.0)
 *
 * POR QUE EXISTE. "Pedir à IA" levava direto à fila do Claude, que pede um programa instalado e um comando no PowerShell. Quem
 * só quer cartões de um assunto não passava dali. Aqui a pessoa escolhe entre três jeitos, do mais simples ao mais completo:
 *   copiar e colar   qualquer IA, sem instalar nada           → dlgPedirIA (pedir-ia.js)
 *   Gemini           a resposta chega sozinha, com uma chave  → dlgPedidos (pedidos.js, pedir-gemini.js)
 *   Claude           o do computador, já conectado            → dlgPedidos (pedidos.js, conectar-claude.js)
 * O app lembra a escolha e da próxima vez abre direto nela; "Trocar", no alto das janelas, traz de volta para cá.
 *
 * PREPARAR O GEMINI (uma vez só): o aviso do Google, a página da chave, colar. O app testa sozinho e cada passo fica verde.
 *
 * ┌── MAPA DO ARQUIVO ───────────────────────────────────────────────┐
 * │ jeiAtual, jeiGravar       o jeito em uso                         │
 * │ jeiAceitou, jeiGemPronto  o Gemini pode ser usado aqui?          │
 * │ jeiAbrir, jeiPintar       a janela (dlgJeitoIA), as duas telas   │
 * │ jeiTestar                 a chave colada → testada → guardada    │
 * │ jeiUsoPintar              "Usando o Gemini · Trocar"             │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * REGRAS DE OURO ao mexer aqui:
 *  1. A CHAVE NÃO APARECE: nem no registro, nem em mensagem, nem na tela. Só o começo e o fim dela (vzChaveResumida).
 *  2. NADA VAI AO GOOGLE ANTES DO "ENTENDI". No plano gratuito ele pode usar e ler o que recebe: a pessoa sabe disso antes.
 *  3. "PRONTO" É PROVADO: só depois de o Gemini responder a uma pergunta (ou recusar apenas pelo limite de uso).
 *  4. COPIAR E COLAR VEM PRIMEIRO e nunca some: é o único que não depende de chave, programa nem limite.
 *
 * "eac_pia_jeito" e "eac_pia_gemini_ok" ficam FORA DO BACKUP, de propósito: valem para este aparelho.
 * ===================================================================== */
const JEI_CHAVE = "eac_pia_jeito";               /* "colar" | "gemini" | "claude" */
const JEI_ACEITE = "eac_pia_gemini_ok";          /* quando a pessoa leu o aviso do Google e quis continuar */
const JEI_PAUSA = 6000;                          /* a chave recém-criada leva até cerca de 1 minuto para valer (Google, 12/2026): */
const JEI_VEZES = 12;                            /* o app tenta de novo de JEI_PAUSA em JEI_PAUSA, este tanto de vezes */
const JEI_FORMA = /^[A-Za-z0-9_.-]{20,300}$/;    /* sem olhar o começo: o Google já trocou "AIza" por "AQ." */
const JEI_OPS = [
  { cod: "colar", ico: "📋", sim: ["sem_inst", "sem_cad", "cel"], nao: [] },
  { cod: "gemini", ico: "✨", sim: ["sem_inst", "cel"], nao: ["uma_vez"] },
  { cod: "claude", ico: "💻", sim: ["gratis"], nao: ["instala", "so_pc"] },
];
let jei = null;      /* a janela: { tela: "escolha"|"gemini", abriu, trocar, st: ""|"testando"|"ok"|"erro", fim, msg, tipo, denovo, vez } */

/* ---------------- o jeito em uso ---------------- */
function jeiLer() { try { return localStorage.getItem(JEI_CHAVE) || ""; } catch (e) { return ""; } }
function jeiGravar(v) {
  const era = jeiLer();
  try { if (v) localStorage.setItem(JEI_CHAVE, v); else localStorage.removeItem(JEI_CHAVE); } catch (e) {}
  if (era !== v) { try { reg("PEDIR IA", "jeito de pedir: " + (v || "nenhum"), era ? "era: " + era : "primeira escolha"); } catch (e) {} }
  try { iamPintar(); } catch (e) {}
}
/* "colar" | "gemini" | "claude" | "": ainda não escolheu. O Claude só conta onde já conectou, e só no computador;
 * quem já o usava antes desta tela existir continua nele, sem precisar escolher */
function jeiAtual() {
  const v = jeiLer();
  if (v === "colar" || v === "gemini") return v;
  return !cncCelular() && cncJaViu() ? "claude" : "";
}
function jeiAceitou() { try { return !!localStorage.getItem(JEI_ACEITE); } catch (e) { return false; } }
function jeiAceitar(sim) {
  try { if (sim) localStorage.setItem(JEI_ACEITE, new Date().toISOString()); else localStorage.removeItem(JEI_ACEITE); } catch (e) {}
  try { reg("PEDIR IA", sim ? "Gemini: aviso do Google lido, quis continuar" : "Gemini: uso no Pedir à IA desligado", ""); } catch (e) {}
  if (!sim) pgParar();
}
function jeiGemPronto() { return jeiAceitou() && !!vzChaveApi(); }
/* o Gemini é o jeito em uso e pode trabalhar agora */
function jeiGemini() { return jeiAtual() === "gemini" && jeiGemPronto(); }
function jeiPronto(cod) { return cod === "gemini" ? jeiGemPronto() : cod === "claude" ? cncJaViu() : true; }
/* (edital-ui.js) a opção na tela da chave: desligar vale na hora; ligar passa pelo aviso, que mora aqui */
function jeiOptin(sim) {
  if (sim === jeiAceitou()) return false;
  if (sim) return jeiAbrir("gemini");
  jeiAceitar(false);
  if (jeiLer() === "gemini") jeiGravar("");
  return true;
}

/* ---------------- a janela ---------------- */
/* tela: "gemini" abre no preparo; opc.trocar: a chave guardada foi recusada, e se pede outra */
function jeiAbrir(tela, opc) {
  if (!$("dlgJeitoIA")) return piaAbrir();
  /* (19.344.0) quem veio de um atalho (pedir-atalhos.js), ou trocou o jeito dentro dele, volta para ele no fim */
  const depois = (opc && opc.depois) || ($("dlgPedirIA") && $("dlgPedirIA").open && pia && pia.atalho) || null;
  if (jei) jei.vez++;
  jei = { depois, tela: tela === "gemini" ? "gemini" : "escolha", abriu: false, trocar: !!(opc && opc.trocar), st: "", fim: "", msg: "", tipo: "", denovo: false, vez: 0 };
  $("jeiChave").value = "";
  jeiPintar();
  abrirModal("dlgJeitoIA");
  try { reg("PEDIR IA", jei.tela === "gemini" ? "preparar o Gemini: aberto" : "como pedir: aberto", "em uso: " + (jeiAtual() || "nenhum") + " · chave guardada: " + (vzChaveApi() ? "sim" : "não")); } catch (e) {}
  /* o aviso já foi aceito e a chave está guardada: falta só provar que ela funciona */
  if (jei.tela === "gemini" && jeiGemPronto() && !jei.trocar) jeiTestar(vzChaveApi());
  return true;
}
function jeiIr(tela) {
  jei.vez++; jei.tela = tela; jei.st = ""; jei.msg = "";
  jeiPintar();
  try { $(tela === "gemini" ? "jeiGemini" : "jeiEscolha").scrollTop = 0; $(tela === "gemini" ? "chkJeiAceito" : "btnJei_colar").focus(); } catch (e) {}
  return true;
}
function jeiPintar() {
  if (!jei || !$("dlgJeitoIA")) return;
  const g = jei.tela === "gemini", lk = $("btnJeiLink");
  $("jeiTit").textContent = t(g ? "jei_g_tit" : "pia_titulo");
  $("jeiEscolha").hidden = g; $("jeiGemini").hidden = !g;
  $("jeiPe").textContent = t(g ? "jei_g_pe" : "pd_rodape");
  lk.textContent = t(g ? "jei_voltar" : "jei_avancado"); lk.hidden = !g && cncCelular();
  if (g) jeiPintarGemini(); else jeiPintarOpcoes();
}

/* 1. as três opções; o azul é um só: o jeito em uso ou, na primeira vez, o mais simples */
function jeiPintarOpcoes() {
  const ul = $("jeiLista"), agora = jeiAtual(), cel = cncCelular(), azul = agora || "colar";
  ul.innerHTML = "";
  JEI_OPS.forEach((o) => {
    const li = estEl("li", o.cod === azul ? "vez" : ""), ico = estEl("span", "cja-ico", o.ico), meio = estEl("div"), selos = estEl("div", "cja-sel");
    ico.setAttribute("aria-hidden", "true");
    o.sim.forEach((s) => selos.append(estEl("span", "", "✓ " + t("jei_s_" + s))));
    o.nao.forEach((s) => { if (!(cel && s === "so_pc")) selos.append(estEl("span", "nao", t("jei_s_" + s))); });      /* no celular, a frase no lugar do botão já diz */
    meio.append(estEl("b", "", t("jei_" + o.cod)), estEl("p", "", t("jei_" + o.cod + "_aj")), selos);
    li.append(ico, meio);
    if (o.cod === "claude" && cel) li.append(estEl("span", "cja-so pia-sutil", t("jei_so_pc")));
    else {
      const b = estBt(t(!jeiPronto(o.cod) ? "jei_preparar" : agora === o.cod ? "jei_continuar" : o.cod === "colar" && !agora ? "jei_comecar" : "jei_usar"), "btn " + (o.cod === azul ? "btn-azul" : "btn-cinza"), () => jeiUsar(o.cod), "btnJei_" + o.cod);
      b.setAttribute("aria-label", b.textContent + ": " + t("jei_" + o.cod));
      li.append(b);
    }
    ul.append(li);
  });
}
function jeiFechar() { ["dlgJeitoIA", "dlgPedidos", "dlgPedirIA"].forEach((id) => { const d = $(id); if (d && d.open) d.close(); }); }
/* escolheu: o que está pronto abre; o que falta preparar começa pelo preparo */
function jeiUsar(cod) {
  if (cod === "gemini" && !jeiGemPronto()) return jeiIr("gemini");
  jeiGravar(cod);
  jeiFechar();
  return cod === "claude" && !cncJaViu() ? cncAbrir() : jeiSeguir();
}
function jeiSeguir() { const f = jei && jei.depois; return f ? f() : pdAbrir(); }

/* 2. preparar o Gemini */
function jeiPintarGemini() {
  const sim = jeiAceitou(), c = jei.trocar ? "" : vzChaveApi(), ok = jei.st === "ok", indo = jei.st === "testando", p1 = jei.abriu || !!c || ok, m = $("jeiMsg");
  $("chkJeiAceito").checked = sim;
  cncPor(1, !sim ? "depois" : p1 ? "ok" : "vez", t("jei_p1"), "jei");
  $("btnJeiPagina").className = (sim && !p1 ? "btn btn-azul" : "btn-min") + " cja-pag";
  $("btnJeiPagina").textContent = t(jei.abriu ? "jei_p1_denovo" : "jei_p1_bt");
  cncPor(2, ok ? "ok" : jei.st === "erro" ? "alerta" : sim && p1 ? "vez" : "depois", ok ? t("jei_p2_ok", { c: vzChaveResumida() }) : t("jei_p2"), "jei");
  $("jeiChaveCx").hidden = ok;
  $("btnJeiColar").className = "btn " + (sim && p1 && !indo ? "btn-azul" : "btn-cinza");
  m.innerHTML = ""; m.hidden = !jei.msg || ok; m.className = "pia-msg" + (jei.tipo ? " pia-" + jei.tipo : "");
  if (!m.hidden) {
    m.append(estEl("span", "", jei.msg));
    if (jei.denovo) m.append(estBt(t("jei_de_novo"), "btn-min", () => jeiTestar($("jeiChave").value || vzChaveApi()), "btnJeiDeNovo"));
  }
  cncPor(3, ok ? "ok" : "depois", t(ok ? "jei_p3_" + (jei.fim || "ok") : "jei_p3"), "jei");
  $("btnJeiPedir").hidden = !ok;
}
function jeiDizer(txt, tipo, denovo) { jei.msg = txt || ""; jei.tipo = tipo || ""; jei.denovo = !!denovo; jeiPintarGemini(); }
/* sem o "Entendi" nada anda: diz o que falta, em vez de um botão morto */
function jeiPode() {
  if (jeiAceitou()) return true;
  try { toastMsg(t("jei_g_marque"), 5000); $("chkJeiAceito").focus(); } catch (e) {}
  return false;
}
function jeiAceito(sim) {
  jeiAceitar(sim);
  if (!sim) { jei.vez++; jei.st = ""; jei.msg = ""; }
  jeiPintarGemini();
  if (sim && jei.st !== "ok" && !jei.trocar && vzChaveApi()) return jeiTestar(vzChaveApi());
  return null;
}
async function jeiColar() {
  if (!jeiPode()) return null;
  let txt = null;
  try { txt = await navigator.clipboard.readText(); } catch (e) { txt = null; }
  if (txt === null) { jeiDizer(t(cncCelular() ? "jei_cole_dedo" : "jei_cole_mao"), "espera"); $("jeiChave").focus(); return null; }
  return jeiTestar(txt);
}
/* o que costuma vir junto na cópia: espaços, quebras de linha, aspas */
function jeiLimpar(v) { return String(semInvisiveis(v) || "").replace(/\s+/g, "").replace(/^["'“”‘’`]+|["'“”‘’`,;]+$/g, ""); }
function jeiDormir(ms) { return new Promise((r) => setTimeout(r, ms)); }

/* a chave: existe? (com calma para a que acabou de nascer) e responde? Só então é guardada. Devolve "" se deu certo, ou o código */
async function jeiTestar(valor) {
  if (!jeiPode()) return "aviso";
  const chave = jeiLimpar(valor), j = jei, vez = ++j.vez, mudou = () => jei !== j || j.vez !== vez, nova = chave !== vzChaveApi();
  if (!JEI_FORMA.test(chave)) { j.st = "erro"; jeiDizer(t(chave ? "jei_e_forma" : "jei_e_vazio"), "atencao"); return "forma"; }
  j.st = "testando"; j.abriu = j.abriu || nova;
  jeiDizer(t("jei_m_testando"), "espera");
  let r = null, n = 0;
  for (; ; n++) {
    r = await iacTestarChave({ chave });
    if (mudou()) return "mudou";
    if (r.ativa || r.status !== 401 || n >= JEI_VEZES) break;
    jeiDizer(t("jei_m_nova", { s: Math.round((n + 1) * JEI_PAUSA / 1000) }), "espera");
    await jeiDormir(JEI_PAUSA);
    if (mudou()) return "mudou";
  }
  let cod = r.ativa ? "" : r.status === 403 ? "permissao" : r.erro || "rede", fim = "ok";
  if (!cod) {
    /* a lista de modelos responde até sem cota: só uma pergunta de verdade prova que dá para pedir */
    jeiDizer(t("jei_m_perguntando"), "espera");
    try { await jurIaPerguntar(t("jei_teste"), { chave, modulo: "PEDIR", tempo: 60000 }); }
    catch (e) {
      const c = (e && e.codigo) || "rede";
      if (c === "cota") fim = "cota"; else if (["chave_recusada", "permissao", "modelo"].indexOf(c) >= 0) cod = c; else fim = "sem";
    }
    if (mudou()) return "mudou";
  }
  try { reg("PEDIR IA", cod ? "Gemini: a chave não passou no teste" : "Gemini: chave testada e guardada", (cod || (fim === "ok" ? "respondeu" : fim === "cota" ? "sem limite agora" : "não respondeu ao teste")) + " · " + (nova ? "nova" : "a que já estava") + (n ? " · esperou " + n + " vez(es)" : "")); } catch (e) {}
  if (cod) {
    j.st = "erro";
    if (!nova) j.trocar = cod === "chave_recusada";      /* a guardada foi recusada: o passo 1 volta */
    jeiDizer(t("jei_e_" + cod), "atencao", ["rede", "servidor", "cota"].indexOf(cod) >= 0);
    return cod;
  }
  vzGuardarChave(chave);
  jeiGravar("gemini");
  pgLiberar();      /* os pedidos que pararam por causa da chave voltam à lista */
  $("jeiChave").value = "";
  j.st = "ok"; j.fim = fim; j.trocar = false;
  jeiDizer("");
  try { vkChavePintar(); } catch (e) {}
  try { iacPintarSelo(); } catch (e) {}
  try { toastMsg(t("jei_m_ok"), 5000); $("btnJeiPedir").focus(); } catch (e) {}
  return "";
}

/* ---------------- "Usando o Gemini · Trocar" ---------------- */
function jeiUsoPintar(id, esconde) {
  const cx = $(id), j = esconde ? "" : jeiAtual();
  if (!cx) return;
  cx.innerHTML = ""; cx.hidden = !j;
  if (!j) return;
  if (j !== "colar") { const l = estEl("span", "hdr-ia-luz" + ((j === "gemini" ? jeiGemPronto() : pmEstadoAgora() === "conectado") ? " acesa" : "")); l.setAttribute("aria-hidden", "true"); cx.append(l); }
  const tx = estEl("span");
  /* o nome vem entre asteriscos no texto */
  t("jei_uso_" + j).split("*").forEach((x, i) => { if (x) tx.append(i % 2 ? estEl("b", "", x) : document.createTextNode(x)); });
  cx.append(tx, estEl("span", "", "·"), estBt(t("jei_trocar"), "btn-link", () => jeiAbrir(), "btnJeiTrocar_" + id));
  /* quem trocou para copiar e colar com pedidos na lista não os perde de vista */
  const c = j === "colar" && id === "piaUso" ? pdConta() : null, n = c ? c.fila + c.fazendo + c.prontos : 0;
  if (n) cx.append(estEl("span", "", "·"), estBt(estN("jei_seus", n), "btn-link", () => { $("dlgPedirIA").close(); return pdAbrir({ lista: true }); }, "btnJeiSeus"));
}

function jeiIniciar() {
  const d = $("dlgJeitoIA"), liga = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  if (!d) return;
  liga("btnJeiX", () => d.close());
  liga("btnJeiLink", () => { if (jei.tela === "gemini") return jeiIr("escolha"); d.close(); return cncAbrir("avancado"); });
  liga("btnJeiPagina", (ev) => {
    if (!jeiPode()) { if (ev && ev.preventDefault) ev.preventDefault(); return false; }
    /* o link abre a página; aqui só se anota que ela foi aberta */
    jei.abriu = true; if (jei.st === "erro") { jei.st = ""; jei.msg = ""; }
    jeiPintarGemini();
    return true;
  });
  liga("btnJeiColar", () => jeiColar());
  liga("btnJeiPedir", () => { jeiFechar(); return jeiSeguir(); });
  $("chkJeiAceito").onchange = () => jeiAceito($("chkJeiAceito").checked);
  /* colou no campo: testa na hora. Escrevendo à mão, espera a pessoa parar */
  let relogio = 0;
  $("jeiChave").oninput = (ev) => {
    const v = $("jeiChave").value, colou = !ev || /paste|drop/i.test(String(ev.inputType || ""));
    clearTimeout(relogio);
    if (!jeiLimpar(v)) { jei.st = ""; jeiDizer(""); return null; }
    if (colou) return jeiTestar(v);
    relogio = setTimeout(() => { if (JEI_FORMA.test(jeiLimpar($("jeiChave").value))) jeiTestar($("jeiChave").value); }, 1200);
    return null;
  };
  /* fechou no meio do teste: nada é guardado */
  if (d.addEventListener) d.addEventListener("close", () => { if (jei) jei.vez++; try { $("jeiChave").value = ""; } catch (e) {} });
}

if (typeof module !== "undefined" && module.exports) module.exports = { JEI_OPS, jeiAtual, jeiLer, jeiGravar, jeiAceitou, jeiAceitar, jeiGemPronto, jeiGemini, jeiOptin, jeiAbrir, jeiPintar, jeiUsar, jeiColar, jeiLimpar, jeiTestar, jeiUsoPintar, jeiIniciar };
