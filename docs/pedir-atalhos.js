/* =====================================================================
 * ATALHOS DO "PEDIR À IA" — o pedido já preenchido, no lugar em que a falta aparece (v19.344.0)
 *
 * POR QUE EXISTE. Quem está na ficha do tópico, na agenda ou na biblioteca já sabe o que falta; abrir "Pedir à IA" e procurar
 * o tópico de novo era trabalho repetido. Aqui a mesma janela abre com o tópico e o tipo marcados, no jeito que a pessoa
 * escolheu (copiar e colar, Gemini ou Claude).
 *
 * ┌── MAPA DO ARQUIVO ───────────────────────────────────────────────┐
 * │ patEdital       em qual edital está o tópico                      │
 * │ patAbrir        o pedido do tópico (ficha, agenda, material)      │
 * │ patFracosDe     os cartões fracos que vão no próximo pedido       │
 * │ patFracos       "✨ Melhorar os fracos com a IA" (gerenciador.js)  │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * REGRAS DE OURO ao mexer aqui:
 *  1. NENHUM PEDIDO NOVO NASCE AQUI. Tudo passa por piaAbrir, pdAdicionar ou ceAbrir, que já existiam.
 *  2. NA PRIMEIRA VEZ, A PESSOA ESCOLHE O JEITO E O ATALHO CONTINUA de onde parou (jeiAbrir com opc.depois).
 *  3. O TÓPICO TEM DE ESTAR NUM EDITAL. Fora dele, o resumo segue na tela de copiar e colar de antes (resumo-ia.js).
 * ===================================================================== */

/* o edital que tem o tópico: o indicado, se ele o tem; senão, o primeiro que tiver. "" = nenhum */
function patEdital(chave, prefere) {
  const n = matChaveNormal(chave);
  const tem = (e) => { try { return lerEdital(e.texto || "").disciplinas.some((d) => d.topicos.some((x) => matChaveNormal(matChaveViva(d.nome, x.nome)) === n || matChaveNormal(matChave(d.nome, x.nome)) === n)); } catch (x) { return false; } };
  const L = piaEditais(), p = L.find((e) => String(e.id) === String(prefere || ""));
  const e = p && tem(p) ? p : L.find(tem);
  return e ? e.id : "";
}
/* falta escolher o jeito, ou preparar o Gemini: devolve true e volta sozinho para `depois` */
function patFaltaJeito(depois) {
  const j = jeiAtual();
  if (j && (j !== "gemini" || jeiGemPronto())) return false;
  jeiAbrir(j, { depois });
  return true;
}
/* o: { disciplina, topico, chave?, editalId?, partes?: ["cartoes"], de: "ficha" }. Sem partes, vai marcado o que o tópico ainda não tem */
function patAbrir(o) {
  const chave = o.chave || matChaveViva(o.disciplina, o.topico), editalId = patEdital(chave, o.editalId), P = o.partes || [];
  if (!editalId) return P.join() === "resumo" ? riaAbrirDoTopico(o.disciplina, o.topico, chave) : piaAbrir();
  const depois = () => patAbrir(o);
  if (patFaltaJeito(depois)) return true;
  try { reg("PEDIR IA", "atalho", (o.de || "") + " · " + (P.join(", ") || "o que falta") + " · " + o.topico); } catch (e) {}
  return piaAbrir({ chave, editalId, partes: P.length ? P : null, faltam: !P.length, atalho: depois });
}

/* ---------------- os cartões fracos da pasta aberta ---------------- */
/* os que vão agora: nem os que já têm proposta esperando, nem os de um pedido aberto; os que já voltaram sem melhorar, por último */
function patFracosDe(notas) {
  const fora = new Set([].concat(...estPendentes().filter((p) => p.tipo === "cartao_alterado").map((p) => p.itens.map((x) => x.k)), ...pdLer().filter((p) => p.estado !== "pronto").map((p) => p.rv || p.so || [])));
  const rev = ceRevLer(), T = (n) => (rev[rvcMem(n.card)] || {}).t || 0, vistos = new Set();
  return notas.map((n) => ({ n, id: cqHash(n.chave + "|" + String(n.card.raw || "").trim()) }))
    .filter((x) => !fora.has(x.id) && !vistos.has(x.id) && vistos.add(x.id))
    .sort((a, b) => T(a.n) - T(b.n) || ceAvaliar(a.n.card).nota - ceAvaliar(b.n.card).nota).slice(0, RVC_LOTE);
}
/* o tópico, se é um só; senão a disciplina, se é uma só */
function patOnde(notas) {
  const um = (c) => { const s = new Set(notas.map((n) => n[c] || "")); return s.size === 1 ? Array.from(s)[0] : ""; };
  return (new Set(notas.map((n) => n.chave)).size === 1 && um("topico")) || um("disciplina") || t("pat_varias");
}
/* notas: os fracos à vista; pasta: para voltar a ela ao fechar o "Melhorar cartões" */
async function patFracos(notas, pasta) {
  if (!notas.length || patFaltaJeito(() => patFracos(notas, pasta))) return false;
  const j = jeiAtual(), d = $("dlgGerCartoes");
  if (j === "colar") { if (d.open) d.close(); return ceAbrir({ notas: notas.slice(0, CE_LIM.lote), volta: { pasta } }); }
  try { await bkEsperarDados(); await estCarregar(); } catch (e) { uiAlert((e && e.message) || String(e)); return false; }
  const L = patFracosDe(notas), via = j === "gemini" ? "gemini" : "";
  if (!L.length) { toastMsg(t("pat_fracos_ja"), 6000); return false; }
  const r = pdAdicionar({ tipo: "revisar", texto: estN("pat_t_fracos", L.length, { p: patOnde(L.map((x) => x.n)) }), so: L.map((x) => x.id), via });
  if (!r.p) { uiAlert(t(r.cheia ? "pd_cheia" : r.nada ? "pat_fracos_ja" : "pd_nao_gravou")); return false; }
  if (d.open) d.close();
  await pdAbrir();
  pdDizer(t(via ? "pg_foi" : "pd_na_fila", { p: estCorta(r.p.texto, 80) }), "ok");
  return true;
}
