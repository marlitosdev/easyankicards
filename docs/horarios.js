/* =====================================================================
 * horarios.js — OS HORÁRIOS DE ESTUDO DE CADA DIA DA SEMANA (19.341.0; PLANO-agenda-e-cobertura, E3 e E4)
 *
 * POR QUE EXISTE. A agenda só sabia "tantas horas por semana, em tantos dias", e repartia por igual. Quem tem 5 horas no
 * sábado e 1 hora na terça recebia a mesma cota nos dois, e um tópico de 60 min caía num intervalo de 40.
 *
 * MAPA DO ARQUIVO
 *   ler e guardar ...... hrLer, hrGravar, hrDesligar, hrFoto e hrVoltar (o "Desfazer")
 *   conferir ........... hrMinuto, hrFaixa, hrConferir
 *   a grade em uso ..... hrGrade (null = sem horários: tudo segue como sempre foi)
 *   as horas ........... hrTotalMin (da semana), hrParteMin e hrHorasEdital (de cada edital)
 *   pontos de partida .. hrSugestao, HR_PERFIS
 * A janela mora em horarios-ui.js; a conta de cada dia e a divisão da lista, em edital.js (edCotasDaSemana, edEncaixarSemana).
 *
 * REGRAS DE OURO
 *  1. SEM HORÁRIOS, NADA MUDA: hrGrade() devolve null e cada conta segue o caminho antigo.
 *  2. NADA É APAGADO. As horas do edital (no texto), os dias por semana, a meta e o ritmo real ficam guardados como estavam; os
 *     horários só passam na frente deles. Desligar devolve o que valia antes, e os horários também ficam guardados.
 *  3. UM TOTAL SÓ. Com horários, a semana é a soma deles, dividida entre os editais da agenda na proporção das horas de cada um.
 *     A meta escolhida e o ritmo real, se ligados DEPOIS, valem para a semana inteira e nunca passam dessa soma.
 *  4. O dia é guardado pelo número de Date.getDay() (0 = domingo): não depende do idioma.
 * ===================================================================== */
const HR_CHAVE = "eac_estudo_grade";     /* { ligada, dias: { "1": ["19:00-21:00"], … }, antes: { meta, real, pos } | null, em } */
const HR_ORDEM = [1, 2, 3, 4, 5, 6, 0];
const HR_MIN = 10, HR_MAX_FAIXA = 16 * 60, HR_MAX_NOITE = 8 * 60, HR_MAX_DIA = 6;     /* minutos por faixa; faixas por dia */
const HR_PERFIS = {
  depois: { 1: ["19:00-21:00"], 2: ["19:00-21:00"], 3: ["19:00-21:00"], 4: ["19:00-21:00"], 5: ["19:00-21:00"], 6: ["09:00-12:00"] },
  antes: { 1: ["06:00-07:30"], 2: ["06:00-07:30"], 3: ["06:00-07:30"], 4: ["06:00-07:30"], 5: ["06:00-07:30"], 6: ["09:00-12:00"] },
  integral: { 1: ["08:00-12:00", "14:00-18:00"], 2: ["08:00-12:00", "14:00-18:00"], 3: ["08:00-12:00", "14:00-18:00"], 4: ["08:00-12:00", "14:00-18:00"], 5: ["08:00-12:00", "14:00-18:00"] },
};

/* ---------------- conferir ---------------- */
function hrMinuto(x) {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(x || "").trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}
function hrRelogio(min) { const m = ((min % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); }
/* "19:00-21:00" → { ini, fim, a, b, min } (a e b em minutos do dia; b passa de 1440 quando a faixa vira a noite) ou { erro } */
function hrFaixa(tx) {
  const [ini, fim] = String(tx || "").split("-");
  const a = hrMinuto(ini);
  let b = hrMinuto(fim);
  if (a === null || b === null) return { erro: "falta" };
  if (a === b) return { erro: "ordem" };
  /* 22:00 às 00:30 vira a noite; 21:00 às 19:00 é engano */
  if (b < a) { if (b + 1440 - a > HR_MAX_NOITE) return { erro: "ordem" }; b += 1440; }
  if (b - a < HR_MIN) return { erro: "curta" };
  if (b - a > HR_MAX_FAIXA) return { erro: "longa" };
  return { ini: hrRelogio(a), fim: hrRelogio(b), a, b, min: b - a };
}
/* a semana inteira: { erros: { dia: código }, faixas: { dia: [faixa] em ordem }, min: { dia: minutos }, total }. A faixa que
 * vira a noite também não pode bater na primeira do dia seguinte. */
function hrConferir(dias) {
  const erros = {}, faixas = {}, min = {};
  let total = 0;
  HR_ORDEM.forEach((d) => {
    const L = ((dias || {})[d] || []).map(hrFaixa);
    const ruim = L.find((f) => f.erro);
    const boas = L.filter((f) => !f.erro).sort((x, y) => x.a - y.a);
    if (ruim) erros[d] = ruim.erro;
    else if (boas.some((f, k) => k && f.a < boas[k - 1].b)) erros[d] = "bate";
    faixas[d] = boas;
    min[d] = boas.reduce((s, f) => s + f.min, 0);
    total += min[d];
  });
  HR_ORDEM.forEach((d, k) => {
    const ult = faixas[d][faixas[d].length - 1], prox = HR_ORDEM[(k + 1) % 7], pri = faixas[prox][0];
    if (ult && pri && ult.b - 1440 > pri.a && !erros[prox]) erros[prox] = "noite";
  });
  return { erros, faixas, min, total, ok: !Object.keys(erros).length };
}

/* ---------------- ler e guardar ---------------- */
/* o que está guardado, limpo: faixa que não se lê fica de fora. null = nunca montou */
function hrLer() {
  let v = null;
  try { v = JSON.parse(localStorage.getItem(HR_CHAVE) || "null"); } catch (e) { v = null; }
  if (!v || typeof v !== "object" || !v.dias || typeof v.dias !== "object") return null;
  const dias = {};
  HR_ORDEM.forEach((d) => {
    const l = (Array.isArray(v.dias[d]) ? v.dias[d] : []).map(hrFaixa).filter((f) => !f.erro).sort((x, y) => x.a - y.a);
    if (l.length) dias[d] = l.map((f) => f.ini + "-" + f.fim);
  });
  return { ligada: v.ligada !== false, dias, antes: v.antes && typeof v.antes === "object" ? v.antes : null };
}
/* "em" diz ao "Juntar os dois" (backup-juntar.js) qual dos aparelhos tem os horários mais novos: valem inteiros */
function hrGuardar(ligada, dias, antes) {
  try { localStorage.setItem(HR_CHAVE, JSON.stringify({ ligada, dias, antes, em: new Date().toISOString() })); return true; } catch (e) { return false; }
}
function hrResumoLog(dias) {
  return HR_ORDEM.filter((d) => (dias[d] || []).length).map((d) => DIAS_SEMANA[d] + " " + dias[d].join(", ")).join(" | ");
}
/* a foto do que manda nas horas da semana, para o "Desfazer" devolver tudo igual */
function hrFoto() {
  const p = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  return { [HR_CHAVE]: p(HR_CHAVE), [HUB_META]: p(HUB_META), [HUB_RITMO_REAL]: p(HUB_RITMO_REAL) };
}
function hrVoltar(foto) {
  Object.keys(foto).forEach((k) => { try { if (foto[k] === null) localStorage.removeItem(k); else localStorage.setItem(k, foto[k]); } catch (e) {} });
  try { reg("EDITAL", "horários de estudo: desfeito", ""); } catch (e) {}
}
/* os minutos por semana que a agenda usa agora, somando os editais (sem horários, a meta vale para cada um) */
function hrUsoTotal() {
  const g = hrGrade(), uso = hubMinEmUso(), L = hubEditaisNaVista();
  if (g) return uso || g.total;
  return L.reduce((a, e) => a + (uso || edHorasDaFase(lerEdital(e.texto || "").cfg) * 60), 0);
}
/* passa a valer. manterMeta: a meta (ou o ritmo real) em uso continua, repartida pelos horários; senão a semana passa a ser a
 * soma deles. O que valia antes fica em "antes", para o dia em que os horários forem desligados ("pos" = a meta que ficou). */
function hrGravar(dias, manterMeta) {
  const ant = hrLer(), C = hrConferir(dias);
  if (!C.ok || !C.total) return false;
  const limpo = {};
  HR_ORDEM.forEach((d) => { if (C.faixas[d].length) limpo[d] = C.faixas[d].map((f) => f.ini + "-" + f.fim); });
  const jaLigada = !!(ant && ant.ligada), meta = hubMetaMin(), real = hubRitmoRealLigado();
  let antes = jaLigada ? ant.antes : null, pos = null;
  if (meta || real) {
    if (!manterMeta) pos = 0;
    /* sem horários a meta é de cada edital; com eles, da semana inteira */
    else if (!jaLigada && hubEditaisNaVista().length > 1) pos = hrUsoTotal();
    if (pos !== null) antes = { meta: antes ? antes.meta : meta, real: antes ? antes.real : real, pos };
  }
  if (!hrGuardar(true, limpo, antes)) return false;
  if (pos !== null) { hubMetaDefinir(pos); if (real) hubRitmoRealDefinir(false); }
  try { reg("EDITAL", "horários de estudo gravados", horasTexto(C.total) + "/semana · " + hrResumoLog(limpo) + (manterMeta && (meta || real) ? " · meta mantida" : "")); } catch (e) {}
  return true;
}
/* de volta às horas por semana. Os horários ficam guardados, e a meta e o ritmo de que eles tomaram o lugar voltam, se nada foi
 * escolhido depois */
function hrDesligar() {
  const v = hrLer();
  if (!v || !v.ligada) return false;
  if (!hrGuardar(false, v.dias, null)) return false;
  const a = v.antes;
  if (a && hubMetaMin() === (a.pos || 0) && !hubRitmoRealLigado()) {
    hubMetaDefinir(a.meta > 0 ? a.meta : 0);
    if (a.real) hubRitmoRealDefinir(true);
  }
  try { reg("EDITAL", "horários de estudo: desligados (de volta às horas por semana)", hrResumoLog(v.dias)); } catch (e) {}
  return true;
}

/* ---------------- a grade em uso ---------------- */
let _hrMemo = { raw: null, g: null };
/* { min: { seg: 180, … }, faixas: { seg: [{ ini, fim, min }], … }, total, n (dias com horário) }, como edEhGrade pede; ou null */
function hrGrade() {
  let raw = null;
  try { raw = localStorage.getItem(HR_CHAVE); } catch (e) { raw = null; }
  if (raw === null || raw === "") return null;
  if (_hrMemo.raw === raw) return _hrMemo.g;
  const v = hrLer();
  _hrMemo = { raw, g: v && v.ligada ? hrGradeDe(v.dias) : null };
  return _hrMemo.g;
}
function hrGradeDe(dias) {
  const C = hrConferir(dias);
  if (!C.total) return null;
  const g = { min: {}, faixas: {}, total: C.total, n: 0 };
  HR_ORDEM.forEach((d) => {
    const cod = DIAS_SEMANA[d];
    g.min[cod] = C.min[d];
    g.faixas[cod] = C.faixas[d].map((f) => ({ ini: f.ini, fim: f.fim, min: f.min }));
    if (C.min[d]) g.n++;
  });
  return g;
}
/* os dias de estudo de quem monta a semana: a grade, ou o número de dias de sempre */
function hrDias() { return hrGrade() || hubPref("dias", 5); }
/* "19:00–21:00 · 21:30–22:00" */
function hrFaixasTexto(faixas) { return (faixas || []).map((f) => f.ini + "–" + f.fim).join(" · "); }
/* "seg, qua, sáb" */
function hrDiasTexto(g) { return edDiasDeEstudo(g).join(", "); }

/* ---------------- as horas ---------------- */
/* os minutos da semana inteira (null = sem horários): a soma dos horários, ou a meta/o ritmo em uso, se couberem nela */
function hrTotalMin() {
  const g = hrGrade();
  return g ? hubMinEmUso() || g.total : null;
}
/* a parte de um edital em `total` minutos da semana, na proporção das horas de cada edital da agenda. O arredondamento não
 * cria nem perde minuto: as partes somam o total. null = o edital não está na agenda. */
function hrParteMin(e, total) {
  const L = hubEditaisNaVista(), k = e ? L.findIndex((x) => String(x.id) === String(e.id)) : -1;
  if (k < 0) return null;
  if (L.length === 1) return total;
  const h = L.map((x) => edHorasDaFase(lerEdital(x.texto || "").cfg)), soma = h.reduce((a, x) => a + x, 0) || 1;
  const ate = (n) => Math.round((total * h.slice(0, n).reduce((a, x) => a + x, 0)) / soma);
  return ate(k + 1) - ate(k);
}
/* as horas por semana com que se planeja um edital: a parte dele nos horários, ou as que ele pede (como sempre foi) */
function hrHorasEdital(e, cfg) {
  const tot = hrTotalMin(), m = tot === null ? null : hrParteMin(e, tot);
  return m === null ? edHorasDaFase(cfg) : m / 60;
}

/* ---------------- pontos de partida ---------------- */
/* o que a agenda já faz hoje, em horários: tantos minutos em tantos dias. Noite para quem tem até 4 h por dia; acima disso,
 * manhã e tarde. É só o rascunho da primeira vez: a pessoa ajusta. */
function hrSugestao(totalMin, nDias) {
  const idx = edOrdemDiasEstudo(nDias);
  const dia = Math.max(30, Math.min(12 * 60, Math.round((Number(totalMin) || 0) / idx.length / 5) * 5));
  const f = (ini, min) => ini + "-" + hrRelogio(hrMinuto(ini) + min);
  const faixas = dia <= 240 ? [f("19:00", dia)] : dia <= 480 ? [f("08:00", 240), f("14:00", Math.max(HR_MIN, dia - 240))]
    : [f("08:00", 240), f("13:00", 240), f("18:30", Math.max(HR_MIN, dia - 480))];
  const out = {};
  idx.forEach((d) => { out[d] = faixas.slice(); });
  return out;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { hrMinuto, hrFaixa, hrConferir, hrGradeDe, hrSugestao };
}
