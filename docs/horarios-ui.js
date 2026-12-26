/* =====================================================================
 * horarios-ui.js — A JANELA "MEUS HORÁRIOS" (19.341.0)
 *
 * Uma linha por dia, com as faixas dele. As contas e o que se guarda moram em horarios.js; aqui só se desenha.
 *
 * MAPA DO ARQUIVO
 *   hrAbrir, hrFechar ........ a janela, com o rascunho (hrRasc); nada vale antes de "usar estes horários"
 *   hrPintar, hrContas ....... as linhas; e o que muda enquanto se digita, sem refazer os campos (o foco fica onde está)
 *   hrPintarPlano ............ a linha dos horários na aba Plano, no lugar das horas e dos dias
 *   hrParteTexto ............. "seg 40min, continua sáb", na tarefa dividida
 *
 * REGRAS DE OURO
 *  1. A primeira vez já vem preenchida com as horas e os dias que a agenda usa hoje: ninguém começa do zero.
 *  2. Fechar não muda nada, e pergunta antes quando há mudança por gravar. Usar e desligar têm "Desfazer".
 * ===================================================================== */
let hrRasc = null;     /* { dias, orig, nova, manter } enquanto a janela está aberta */

function hrCopia(dias) { const c = {}; HR_ORDEM.forEach((d) => { if ((dias[d] || []).length) c[d] = dias[d].slice(); }); return c; }
function hrMudou() { return !!hrRasc && JSON.stringify(hrCopia(hrRasc.dias)) !== hrRasc.orig; }

function hrAbrir() {
  const g = hrLer(), tem = !!(g && Object.keys(g.dias).length);
  const dias = tem ? hrCopia(g.dias) : hrSugestao(hrUsoTotal(), hubPref("dias", 5));
  hrRasc = { dias, orig: JSON.stringify(hrCopia(dias)), nova: !tem, ligada: !!(g && g.ligada), manter: false };
  try { fdPainelAbrir(false, true); } catch (e) {}
  const liga = (id, fn) => { const b = document.getElementById(id); if (b) b.onclick = fn; };
  liga("btnHrCancelar", () => hrFechar());
  liga("btnHrUsar", hrUsar);
  liga("btnHrDesligar", hrParar);
  const dl = document.getElementById("dlgHorarios");
  if (dl && !dl._hrLigado) {
    dl._hrLigado = true;
    dl.addEventListener("cancel", (ev) => { if (ev && ev.preventDefault) ev.preventDefault(); hrFechar(); });
  }
  hrPintar();
  abrirModal("dlgHorarios");
}
async function hrFechar() {
  if (hrMudou() && !(await uiConfirm(t("hr_descartar")))) return false;
  hrRasc = null;
  const d = document.getElementById("dlgHorarios");
  if (d && d.open) d.close();
  return true;
}
/* a agenda, o Plano e o que mais mostra as horas */
function hrRepintar() {
  /* edRender lê a caixa do edital: vazia, ele tomaria o edital por vazio */
  try { if (edAberto() && $("editalTexto").value) edRender(); } catch (e) {}
  try { hubPintarAgenda(); } catch (e) {}
}
function hrAplicado(foto, texto) {
  hrRasc = null;
  const d = document.getElementById("dlgHorarios");
  if (d && d.open) d.close();
  hrRepintar();
  toastDesfazer(texto, () => { hrVoltar(foto); hrRepintar(); });
}
function hrUsar() {
  if (!hrRasc) return false;
  const foto = hrFoto(), C = hrConferir(hrRasc.dias);
  if (!C.ok || !C.total || !hrGravar(hrRasc.dias, hrRasc.manter)) return false;
  hrAplicado(foto, t("hr_ok", { h: horasTexto(hrTotalMin()) }));
  return true;
}
function hrParar() {
  const foto = hrFoto();
  if (!hrDesligar()) return false;
  hrAplicado(foto, t("hr_ok_desligou", { h: horasTexto(hrUsoTotal()) }));
  return true;
}

/* ---------------- as linhas ---------------- */
function hrPintar() {
  const cx = document.getElementById("hrCorpo");
  if (!cx || !hrRasc) return;
  cx.innerHTML = "";
  cx.append(fdEl("p", "hr-lead", t(hrRasc.nova ? "hr_lead_nova" : "hr_lead")));
  const pf = fdEl("div", "hr-perfis");
  pf.setAttribute("role", "group");
  pf.setAttribute("aria-label", t("hr_perfis"));
  pf.append(fdEl("span", "hr-perfis-rot", t("hr_perfis")));
  Object.keys(HR_PERFIS).forEach((k) => {
    const b = fdEl("button", "btn-min", t("hr_perfil_" + k));
    b.id = "btnHrPerfil_" + k;
    b.title = t("hr_perfil_" + k + "_aj");
    b.onclick = () => { hrRasc.dias = hrCopia(HR_PERFIS[k]); hrPintar(); hrFoco("btnHrPerfil_" + k); };
    pf.append(b);
  });
  cx.append(pf);
  HR_ORDEM.forEach((d) => cx.append(hrLinhaDia(d)));
  hrEscolhaMeta(hubMinEmUso() ? hrUsoTotal() : 0);
  hrContas();
}
function hrFoco(id) { try { const x = document.getElementById(id); if (x && x.focus) x.focus(); } catch (e) {} }
function hrLinhaDia(d) {
  const nome = t("hr_dia_" + d), L = hrRasc.dias[d] || [];
  const ln = fdEl("div", "hr-dia" + (L.length ? "" : " hr-folga"));
  ln.id = "hrDia_" + d;
  ln.setAttribute("role", "group");
  ln.setAttribute("aria-label", nome);
  ln.append(fdEl("b", "hr-nome", nome));
  const meio = fdEl("div", "hr-faixas");
  L.forEach((f, k) => {
    const v = f.split("-"), par = fdEl("span", "hr-faixa");
    [0, 1].forEach((p) => {
      const i = document.createElement("input");
      i.type = "time"; i.className = "hr-hora"; i.value = v[p] || "";
      i.id = "hrHora_" + d + "_" + k + "_" + p;
      i.setAttribute("aria-label", t(p ? "hr_ate" : "hr_das", { d: nome }));
      i.oninput = () => {
        const w = hrRasc.dias[d][k].split("-");
        w[p] = i.value;
        hrRasc.dias[d][k] = (w[0] || "") + "-" + (w[1] || "");
        hrContas();
      };
      if (p) par.append(fdEl("span", "hr-a", "–"));
      par.append(i);
    });
    const x = fdEl("button", "btn-quieto hr-tirar", "✕");
    x.id = "btnHrTirar_" + d + "_" + k;
    x.title = t("hr_tirar"); x.setAttribute("aria-label", t("hr_tirar") + ": " + nome + " " + f.replace("-", "–"));
    x.onclick = () => { hrRasc.dias[d].splice(k, 1); hrPintar(); hrFoco("btnHrMais_" + d); };
    par.append(x);
    meio.append(par);
  });
  if (!L.length) meio.append(fdEl("span", "hr-sem", t("hr_folga")));
  const acoes = fdEl("span", "hr-acoes");
  if (L.length < HR_MAX_DIA) {
    const m = fdEl("button", "btn-quieto", t("hr_mais"));
    m.id = "btnHrMais_" + d;
    m.setAttribute("aria-label", t("hr_mais") + ": " + nome);
    m.onclick = () => { (hrRasc.dias[d] = hrRasc.dias[d] || []).push(hrProxima(d)); hrPintar(); hrFoco("hrHora_" + d + "_" + (hrRasc.dias[d].length - 1) + "_0"); };
    acoes.append(m);
  }
  if (d === 1 && L.length) {
    const c = fdEl("button", "btn-quieto", t("hr_repetir"));
    c.id = "btnHrRepetir";
    c.title = t("hr_repetir_aj");
    c.onclick = () => { [2, 3, 4, 5].forEach((x) => { hrRasc.dias[x] = hrRasc.dias[1].slice(); }); hrPintar(); hrFoco("btnHrRepetir"); };
    acoes.append(c);
  }
  meio.append(acoes);
  const du = fdEl("span", "hr-dur");
  du.id = "hrDur_" + d;
  const er = fdEl("p", "hr-erro");
  er.id = "hrErro_" + d; er.hidden = true;
  er.setAttribute("role", "alert");
  ln.append(meio, du, er);
  return ln;
}
/* a faixa nova: depois da última do dia, com uma hora de intervalo; no dia vazio, à noite */
function hrProxima(d) {
  const L = (hrRasc.dias[d] || []).map(hrFaixa).filter((f) => !f.erro);
  if (!L.length) return "19:00-21:00";
  const fim = Math.max(...L.map((f) => f.b)), ini = Math.min(...L.map((f) => f.a));
  if (fim + 120 <= 1440) return hrRelogio(fim + 60) + "-" + hrRelogio(fim + 120);
  return ini >= 120 ? hrRelogio(ini - 120) + "-" + hrRelogio(ini - 60) : "-";
}
/* a meta (ou o ritmo real) que estava em uso: segue valendo, repartida pelos horários, ou dá lugar à soma deles */
function hrEscolhaMeta(uso) {
  const cx = document.getElementById("hrMeta");
  if (!cx) return;
  cx.innerHTML = "";
  cx._uso = uso;
  if (!uso) return;
  cx.setAttribute("aria-label", t("hr_meta_tit"));
  cx.append(fdEl("p", "hr-meta-tit", t(hubMetaMin() ? "hr_meta_tem" : "hr_meta_ritmo", { h: horasTexto(uso) })));
  [["hrMetaSoma", false], ["hrMetaManter", true]].forEach(([id, m]) => {
    const lb = fdEl("label", "hr-op"), r = document.createElement("input");
    r.type = "radio"; r.name = "hrMeta"; r.id = id; r.checked = hrRasc.manter === m;
    r.onchange = () => { hrRasc.manter = m; hrContas(); };
    const s = fdEl("span", "", "");
    s.id = id + "Tx";
    lb.append(r, s);
    cx.append(lb);
  });
}
/* o que muda enquanto se digita: a soma de cada dia, os avisos, o total e o que cabe até a prova */
function hrContas() {
  if (!hrRasc) return null;
  const C = hrConferir(hrRasc.dias);
  HR_ORDEM.forEach((d) => {
    const du = document.getElementById("hrDur_" + d), er = document.getElementById("hrErro_" + d);
    if (du) du.textContent = C.min[d] ? horasTexto(C.min[d]) : "–";
    if (er) { er.hidden = !C.erros[d]; er.textContent = C.erros[d] ? t("hr_e_" + C.erros[d]) : ""; }
  });
  const mt = document.getElementById("hrMeta"), uso = (mt && mt._uso) || 0, cabeMeta = uso > 0 && uso < C.total;
  if (mt) {
    mt.hidden = !cabeMeta;
    if (cabeMeta) {
      document.getElementById("hrMetaSomaTx").textContent = t("hr_meta_soma", { h: horasTexto(C.total) });
      document.getElementById("hrMetaManterTx").textContent = t("hr_meta_manter", { h: horasTexto(uso) });
    } else hrRasc.manter = false;
  }
  const min = hrRasc.manter && cabeMeta ? uso : C.total;
  const pe = document.getElementById("hrPe");
  if (pe) {
    pe.innerHTML = "";
    const n = HR_ORDEM.filter((d) => C.min[d]).length;
    pe.append(fdEl("b", "hr-total", C.total ? t(n === 1 ? "hr_total1" : "hr_total", { h: horasTexto(C.total), n }) : t("hr_total0")));
    if (C.total && C.ok) {
      let c = null;
      try { c = hubCenario(min, null, true); } catch (e) { c = null; }
      if (c) pe.append(fdEl("span", "hr-cabe", t("hr_cabe", { c: c.cabem, n: c.pend, e: agdNome(hubRitmoCtx.e) })));
      const L = hubEditaisNaVista();
      if (L.length > 1) pe.append(fdEl("span", "hr-cabe", t("hr_divide", { l: L.map((e) => agdNome(e) + " " + horasTexto(hrParteMin(e, min))).join(" · ") })));
    }
  }
  const b = document.getElementById("btnHrUsar");
  if (b) b.disabled = !C.ok || !C.total;
  const off = document.getElementById("btnHrDesligar");
  if (off) off.hidden = !hrRasc.ligada;
  return C;
}

/* ---------------- fora da janela ---------------- */
/* na aba Plano: com horários, eles tomam o lugar dos dias e da régua. As horas do edital continuam no texto do plano; com mais de
 * um edital na agenda, o campo delas fica à vista, porque é o que divide a semana entre eles. */
function hrPintarPlano() {
  const cx = document.getElementById("edHorarios");
  if (!cx) return;
  const tot = hrTotalMin(), parte = tot === null ? null : hrParteMin(edAberto(), tot), usa = parte !== null, varios = usa && hubEditaisNaVista().length > 1;
  const pai = (id) => { const x = document.getElementById(id); return x ? x.parentNode : null; };
  if (pai("edDias")) pai("edDias").hidden = usa;
  if (pai("edHoras")) pai("edHoras").hidden = usa && !varios;
  const sl = document.getElementById("edHorasSlider");
  if (sl) sl.hidden = usa;
  if (varios) document.getElementById("edHorasRot").textContent = t("hr_horas_divide");
  cx.innerHTML = "";
  const g = hrGrade();
  const tx = usa ? (varios ? t("hr_plano_varios", { p: horasTexto(parte), h: horasTexto(tot), d: hrDiasTexto(g) }) : t("hr_linha", { h: horasTexto(tot) }) + " · " + hrDiasTexto(g))
    : g ? t("hr_plano_fora") : t(hrLer() ? "hr_linha_desligada" : "hr_linha_sem");
  cx.append(fdLinhaPainel(t("hr_tit"), tx, t(g ? "fd_mudar" : hrLer() ? "hr_ver" : "hr_montar"), () => hrAbrir(), "btnEdHorarios"));
}
/* o tópico dividido em mais de um dia: "hoje 40min, continua sáb" */
function hrParteTexto(i, hoje) {
  const P = i && i.partes;
  if (!P || !P.length) return "";
  const dia = (iso) => (iso === hoje ? t("hr_hoje") : DIAS_SEMANA[new Date(iso + "T00:00:00").getDay()]);
  const o = { d: dia(P[0].iso), h: horasTexto(P[0].min), l: P.slice(1).map((x) => dia(x.iso)).join(", ") };
  return t(P.length > 1 ? "hr_parte" : "hr_parte_prox", o);
}
