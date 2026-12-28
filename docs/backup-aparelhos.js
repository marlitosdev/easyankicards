/* =====================================================================
 * TROCAR DE APARELHO SEM PERDER O MAIS AVANÇADO (19.348.0)
 *
 * O PEDIDO (28/12/2026): "avalie como reduzir as chances de uma perda de dados de backup ao abrir aplicativo em um dispositivo
 * diferente e salvar por cima de um save mais avançado".
 *
 * O QUE AINDA ESCAPAVA, visto com o código da 19.347.0 e uma pasta de mentira (tests/backup-aparelhos.js refaz cada um):
 *  · dois aparelhos com o MESMO NOME gravavam no mesmo arquivo do dia: uma cópia com 40 questões virou uma com 31, sem aviso;
 *  · depois de trocar tudo por um arquivo antigo, o automático do mesmo dia regravava a cópia avançada deste aparelho;
 *  · com a permissão da pasta vencida, com o app já aberto, ou com o outro aparelho salvando à mão, ninguém dizia que havia mais lá.
 *
 * AS REGRAS
 *  1. O NOME É DE UM APARELHO SÓ. Cada aparelho tem um código ("eac_aparelho_id", que vai em todo backup como "aparelho_id"). Se o
 *     arquivo mais novo com o meu nome tem o código de outro, quem descobriu muda o próprio nome, e diz. O outro passa a ser "outro
 *     aparelho", e tudo o que já existia para isso (avisar, guardar à parte, juntar) vale para ele.
 *  2. A CÓPIA MAIS COMPLETA NÃO É REGRAVADA. Antes de escrever por cima de um arquivo que não é a continuação do que o app tem (houve
 *     um restauro, um "fui eu", ou não fui eu que o gravei), ele é aberto; se tem algo que falta aqui, vira "…-HHMM-antes" e fica
 *     30 dias. Não deu para guardá-lo? Então não se grava por cima.
 *  3. QUEM ABRE FICA SABENDO. A faixa no alto diz o que o outro tem e o app não, com o botão de juntar; e, quando não deu para
 *     conferir, diz isso. A procura se repete ao voltar para o app e a cada 30 minutos.
 *
 * O que nenhuma regra resolve daqui: a nuvem que ainda não trouxe o arquivo do outro aparelho.
 * Os nomes daqui começam por "bkn". O estado mora no de sempre ("eac_bk_auto", backup-auto.js).
 * ===================================================================== */
const BKN_ID = "eac_aparelho_id";
const BKN_ANTES_DIAS = 30;
const BKN_VOLTA_MIN = 3 * 60 * 1000;      /* ao voltar para o app, não procura de novo antes disto */
const BKN_MESMO = 180000;                 /* a hora de gerar e a de gravar o mesmo arquivo ficam a menos disto */
const BKN_MANUAL_RE = /^easyankicards-(\d{8})-(\d{4})(?: ?\(\d+\))?\.json(?:\.gz)?$/i;
const BKN_MANUAIS_LER = 5;

let bknViu = null;            /* { ok, q }: a última procura na pasta, e se ela conseguiu olhar */
let bknPronto = false;        /* o automático já terminou de abrir (antes disso, "sem pasta" não quer dizer nada) */
let bknDispensada = "";       /* a faixa que a pessoa fechou nesta sessão */
let bknConferindo = false;

function bknCodigo() { return Array.from({ length: 3 }, () => Math.random().toString(36).slice(2, 6).padEnd(4, "0")).join(""); }
function bknId() {
  let a = "";
  try { a = localStorage.getItem(BKN_ID) || ""; } catch (e) {}
  if (!a) { a = bknCodigo(); try { localStorage.setItem(BKN_ID, a); } catch (e) {} }
  return a;
}
function bknHora(nome) {
  const m = bkaLerNome(nome);
  return m && m.hora ? new Date(Number(m.dia.slice(0, 4)), Number(m.dia.slice(4, 6)) - 1, Number(m.dia.slice(6, 8)), Number(m.hora.slice(0, 2)), Number(m.hora.slice(2, 4))).getTime() : 0;
}
/* de quando é o conteúdo: a cópia "antes" foi escrita hoje, mas é da hora que está no nome */
function bknQuando(nome, mod) { const m = bkaLerNome(nome); return m && m.antes ? bknHora(nome) : mod; }

/* ---------------- regra 1: um nome, um aparelho ---------------- */
/* fui eu que gravei este arquivo? O código responde; o arquivo de antes da 19.348.0 não o tem, e aí vale a hora: ninguém além de mim
 * grava com o meu nome depois da minha última cópia */
function bknEhMeu(bk, est) {
  if (bk.aparelho_id) return bk.aparelho_id === bknId();
  if (!(est.ultimo && est.ultimo.nome)) return false;
  const q = Math.max(...[est.ultimo, est.separado, est.pausado].map((x) => Date.parse((x || {}).quando || "") || 0));
  return (Date.parse(bk.gerado || "") || 0) <= q + BKN_MESMO;
}
/* confere o arquivo mais novo com o meu nome; se é de outro aparelho, muda o nome daqui. Devolve { de, para } ou null */
async function bknNomeSoMeu() {
  const meu = bkaSlug(bkaAparelho()), L = [];
  for (const [nome, h] of await bkaListar()) { const m = bkaLerNome(nome); if (m && m.aparelho === meu && !m.encolheu && !m.antes) L.push({ nome, h, dia: m.dia }); }
  const dia = L.reduce((a, x) => (x.dia > a ? x.dia : a), "");
  let ult = null;
  for (const x of L.filter((y) => y.dia === dia)) { x.q = (await x.h.getFile()).lastModified; if (!ult || x.q > ult.q) ult = x; }
  if (!ult) return null;
  const visto = bkaEstado().nomeVisto;
  if (visto && visto.n === ult.nome && visto.q === ult.q) return null;
  let bk;
  try { bk = await bkaLerCopia(ult.h); } catch (e) { return null; }      /* estragado: não diz de quem é */
  const est = bkaEstado();
  if (bknEhMeu(bk, est)) { est.nomeVisto = { n: ult.nome, q: ult.q }; bkaEstadoGravar(est); return null; }
  const de = bkaAparelho(), para = bkaAparelhoDefinir(meu.slice(0, 20).replace(/-+$/, "") + "-" + bknCodigo().slice(0, 3));
  est.trocouNome = { de, para, quando: new Date(bkaRelogio()).toISOString() };
  /* o que ele gravou enquanto parecia ser daqui também se compara */
  if (!(Date.parse(est.base || "") <= ult.q)) est.base = new Date(ult.q - 60000).toISOString();
  delete est.nomeVisto; delete est.separado;
  bkaEstadoGravar(est);
  try { reg("BACKUP", "outro aparelho já usa este nome: o daqui mudou", de + " → " + para + " · " + ult.nome); } catch (e) {}
  try { toastMsg(t("bkn_nome_toast", { de, para }), 9000); } catch (e) {}
  return { de, para };
}

/* ---------------- regra 2: a cópia mais completa não é regravada ---------------- */
/* os arquivos daqui que um restauro deixou para trás: antes de gravar por cima deles, confere */
function bknDeixados(est) {
  const vi = new Set();
  return [(est.ultimo || {}).nome, (est.separado || {}).nome].concat(est.deixados || []).filter((n) => n && !vi.has(n) && vi.add(n)).slice(0, 4);
}
/* a última cópia que eu mesmo gravei neste arquivo, sem nada no meio: regravar é só continuar */
function bknContinua(bk, nome, est) {
  const u = [est.ultimo, est.separado].filter((x) => x && x.nome === nome)[0];
  if (!u) return false;
  if (bk.aparelho_id && bk.aparelho_id !== bknId()) return false;
  return u.gerado ? bk.gerado === u.gerado : Math.abs((Date.parse(bk.gerado || "") || 0) - Date.parse(u.quando || "")) < BKN_MESMO;
}
/* vai gravar "nome": se o que está lá tem algo que falta em "dados", guarda aquele arquivo com outro nome. Devolve o nome da cópia
 * guardada ("" = não precisou). Se não conseguir ler ou guardar, rejeita, e quem chama não grava */
async function bknGuardarAntes(nome, dados, conferir) {
  const est = bkaEstado(), todos = await bkaListar(), alvo = todos.filter((x) => x[0] === nome)[0];
  if (!alvo) return "";
  const f = await alvo[1].getFile(), v = est.nomeVisto, forcado = !!conferir || (est.deixados || []).indexOf(nome) >= 0;
  if (!forcado && v && v.n === nome && v.q === f.lastModified) return "";
  const bytes = new Uint8Array(await f.arrayBuffer());
  let bk;
  try { bk = JSON.parse(await bkTextoDosBytes(bytes)); if (validarBackup(bk)) return ""; } catch (e) { return ""; }      /* estragado: não há o que guardar */
  if (!forcado && bknContinua(bk, nome, est)) return "";
  if (bkcTrabalho(bk.dados) === bkcTrabalho(dados)) return "";
  const dif = bkcComparar(bkcItens(bkjApelidar(bk).dados), bkcItens(bkcComLapis(dados, bk.dados)));
  if (!dif.traz.length) return "";
  const m = bkaLerNome(nome), ext = /\.gz$/.test(nome) ? ".json.gz" : ".json", tem = new Map(todos), p = (n) => String(n).padStart(2, "0");
  for (let i = 0, ms = f.lastModified; i < 60; i++, ms += 60000) {
    const d = new Date(ms), n = "easyankicards-auto-" + m.aparelho + "-" + bkaDia(d) + "-" + p(d.getHours()) + p(d.getMinutes()) + "-antes" + ext;
    if (tem.has(n)) {
      /* a tentativa de antes já o guardou, e a gravação é que falhou */
      let g = ""; try { g = (await bkaLerCopia(tem.get(n))).gerado; } catch (e) {}
      if (g && g === bk.gerado) return n;
      continue;
    }
    await bkaEscrever(n, bytes);
    try { reg("BACKUP", "a cópia mais completa foi guardada antes de gravar por cima", nome + " → " + n + " · " + bkcFrase(bkcContar(dif.traz))); } catch (e) {}
    return n;
  }
  throw new Error("sem nome livre para guardar a cópia de antes");
}
/* gravei: a próxima vez que este arquivo estiver igual, não precisa ser aberto */
async function bknGravei(nome) {
  let q = 0;
  try { q = (await bkaComPrazo((async () => (await bkaPasta.getFileHandle(nome)).getFile())(), "listar")).lastModified; } catch (e) {}
  const est = bkaEstado();
  est.nomeVisto = { n: nome, q };
  est.deixados = (est.deixados || []).filter((x) => x !== nome);
  bkaEstadoGravar(est);
}

/* ---------------- regra 3: quem abre fica sabendo ---------------- */
/* os backups salvos À MÃO por outro aparelho nesta pasta: só abrindo se sabe de quem são, e o que se viu fica anotado
 * ("manuais": { nome: { q, a, g } }; a = "" quando é daqui, ou não diz). [{ aparelho, quando, nome, handle, manual }] */
async function bknManuais(lista, desde) {
  const meu = bkaSlug(bkaAparelho()), man = Object.assign({}, bkaEstado().manuais), L = [];
  lista.forEach(([nome, h]) => {
    const m = BKN_MANUAL_RE.exec(nome);
    if (m) { const d = new Date(Number(m[1].slice(0, 4)), Number(m[1].slice(4, 6)) - 1, Number(m[1].slice(6, 8)), Number(m[2].slice(0, 2)), Number(m[2].slice(2, 4))).getTime(); if (d > desde) L.push({ nome, h, d }); }
  });
  const out = [], novos = {};
  for (const x of L.sort((a, b) => b.d - a.d).slice(0, BKN_MANUAIS_LER)) {
    const f = await x.h.getFile();
    let v = man[x.nome];
    if (!v || v.q !== f.lastModified) {
      v = { q: f.lastModified, a: "", g: 0 };
      try {
        const bk = await bkaLerCopia(x.h), a = bkaSlug(bk.aparelho || "");
        if (bk.aparelho && a !== meu && bk.aparelho_id !== bknId()) v = { q: f.lastModified, a, g: Date.parse(bk.gerado || "") || x.d };
      } catch (e) {}
    }
    novos[x.nome] = v;
    if (v.a) out.push({ aparelho: v.a, quando: v.g, nome: x.nome, handle: x.h, manual: true });
  }
  const est = bkaEstado();
  if (JSON.stringify(est.manuais || {}) !== JSON.stringify(novos)) { est.manuais = novos; bkaEstadoGravar(est); }
  return out;
}
/* procura de novo, se dá (sem pedir permissão a ninguém). true = procurou */
async function bknProcurar() {
  if (!bkaEstado().ligado || !bkaPasta || bkaGravando) return false;
  await bkaPermitido(false);
  if (bkaPermissao !== "granted") { bkaPintarTudo(); return false; }
  try { await bkaComPrazo(bkaProcurarMaisNovo(), "procurar"); } catch (e) { bknViu = { ok: false, q: bkaRelogio() }; bkaPintarTudo(); }
  return true;
}
async function bknVoltou() {
  if (!bknPronto || (bknViu && bkaRelogio() - bknViu.q < BKN_VOLTA_MIN)) return false;
  return bknProcurar();
}
/* o que a faixa diz agora (null = nada): { k: "novo" | "cego", id, tit, txt, bt, fn } */
function bknFaixaEstado() {
  const est = bkaEstado();
  if (!bknPronto || !bkaPodeAutomatico() || !est.ligado || bknConferindo) return null;
  let x = null;
  if (bkaMaisNovo) {
    const m = bkaMaisNovo, dois = !!m.nFalta;
    x = { k: "novo", id: m.nome + "|" + JSON.stringify(m.novos), tit: t(dois ? "bkn_tit_dois" : "bkn_tit_novo", { a: m.aparelho }),
      txt: t(dois ? "bkn_txt_dois" : "bkn_txt_novo", { l: bkcFrase(m.novos), m: bkcFrase(m.falta || {}), q: bkcQuando(m.quando) }),
      bt: t(dois ? "bka_av_juntar" : "bkn_trazer"), fn: bknTrazer };
  } else if ((est.temOutros || (est.temOutros === undefined && Object.keys(est.vistos || {}).length)) && (!bkaPasta || bkaPermVencida() || bkaPermissao === "sem_resposta" || (bknViu && !bknViu.ok))) {
    x = { k: "cego", id: "cego", tit: t("bkn_tit_cego"), txt: t(!bkaPasta ? "bkn_txt_sem_pasta" : bkaPermVencida() ? "bkn_txt_permissao" : "bkn_txt_muda"), bt: t("bkn_conferir"), fn: bknConferir };
  }
  return x && x.id !== bknDispensada ? x : null;
}
/* o app ainda vazio não tem o que juntar: vai para a conferência, como no painel */
function bknTrazer() {
  const m = bkaMaisNovo;
  if (!m) return null;
  const d = montarBackup().dados, a = { h: m.handle, nome: m.nome, quando: m.quando, aparelho: m.aparelho, meu: false };
  return bkcVazio(bkcTotais(d, bkcItens(d))) ? bkcVer(a) : bkjAbrir(a);
}
/* "Conferir agora": o toque é o que o navegador exige para devolver a permissão */
async function bknConferir() {
  if (!bkaPasta || bkaPastaMuda()) return bkAbrirPainel();
  bknConferindo = true;
  bknFaixaPintar();
  let r = null;
  try { if (bkaPermVencida()) r = await bkaReconectar(); else await bknProcurar(); } finally { bknConferindo = false; bkaPintarTudo(); }
  if (bkaPermissao === "granted" && bknViu && bknViu.ok && !bkaMaisNovo) { try { toastMsg(t("bkn_conferido"), 5000); } catch (e) {} }
  return r;
}
function bknFaixaPintar() {
  const cx = $("bknFaixa");
  if (!cx) return null;
  let x = null;
  try { x = bknFaixaEstado(); } catch (e) { x = null; }
  const era = cx.hidden;
  cx.hidden = !x;
  if (x) {
    cx.className = "bkn-faixa bkn-" + x.k;
    $("bknTit").textContent = x.tit;
    $("bknTxt").textContent = x.txt;
    const b = $("btnBknFazer");
    b.textContent = x.bt;
    b.onclick = () => x.fn();
    $("btnBknVer").hidden = x.k !== "novo";
    $("btnBknVer").onclick = () => bkAbrirPainel();
    $("btnBknDepois").onclick = () => { bknDispensada = x.id; try { reg("BACKUP", "faixa do outro aparelho: agora não", x.k); } catch (e) {} bknFaixaPintar(); };
    if (era) { try { reg("BACKUP", "faixa do outro aparelho à vista", x.k + " · " + x.txt); } catch (e) {} }
  }
  if (x || !era) { try { medirCabecalho(); } catch (e) {} }
  return x;
}
