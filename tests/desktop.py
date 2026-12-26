# -*- coding: utf-8 -*-
"""
O PROGRAMA DE DESKTOP GUARDA OS DADOS? (python tests/desktop.py)

MAPA DO ARQUIVO
  * Abre a janela DE VERDADE (pywebview), grava no localStorage e no IndexedDB, fecha, abre de novo e lê.
  * Cada abertura é um processo novo, como quando a pessoa fecha e abre o programa. O "site" é uma cópia de docs/ servida
    aqui mesmo: derrubar o servidor é ficar sem internet.
  * Precisa de tela e de pywebview: por isso não entra no tests/rodar.js. O GitHub roda no Windows (testes.yml).
    No Linux: pip install "pywebview[pyside6]" e xvfb-run python tests/desktop.py

REGRAS DE OURO
  * Usa uma pasta de dados temporária (EAC_PASTA_DADOS). Nunca toca nos dados de quem roda.
"""

import functools
import http.server
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(RAIZ, "src", "easyankicards"))
PRAZO = 120          # segundos para uma abertura inteira

LER = """(function () {
  return JSON.stringify({ origem: location.origin, versao: typeof VERSAO === "undefined" ? "" : VERSAO,
    local: localStorage.getItem("eac_teste_desktop"), idb: window.__eacIdb === undefined ? "?" : window.__eacIdb,
    guardado: !!(navigator.serviceWorker && navigator.serviceWorker.controller) });
})()"""

# abre o banco, lê o que havia e, se pedido, grava; window.__eacIdb diz como ficou
BANCO = """(function (gravar) {
  window.__eacIdb = undefined;
  var q = indexedDB.open("eac_teste_desktop", 1);
  q.onupgradeneeded = function () { q.result.createObjectStore("s"); };
  q.onerror = function () { window.__eacIdb = "erro"; };
  q.onsuccess = function () {
    var tx = q.result.transaction("s", "readwrite"), s = tx.objectStore("s"), r = s.get("k");
    if (gravar) { s.put(gravar, "k"); localStorage.setItem("eac_teste_desktop", gravar); }
    tx.oncomplete = function () { window.__eacIdb = gravar || r.result || null; q.result.close(); };
  };
})(%s)"""

BAIXAR = """(function () {
  var a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["oi"])); a.download = "eac-teste.apkg";
  document.body.appendChild(a); a.click(); a.remove();
})()"""


def filho(url_site, gravar):
    """Uma abertura do programa: app.main() de verdade, com alguém olhando a janela por fora."""
    import app
    import webview
    app.URL_SITE = url_site
    saida = {}

    def pergunta_onde_salvar(janela):
        """Baixar um arquivo abre a janela "Salvar como" do Windows? (e cancela, para não deixar nada para trás)"""
        import ctypes
        achar, mandar = ctypes.windll.user32.FindWindowW, ctypes.windll.user32.PostMessageW
        achar.restype = ctypes.c_void_p
        janela.evaluate_js(BAIXAR)
        fim = time.time() + 15
        while time.time() < fim:
            dlg = achar("#32770", None)
            if dlg:
                time.sleep(1)
                mandar(ctypes.c_void_p(dlg), 0x0111, 2, 0)      # WM_COMMAND, IDCANCEL
                time.sleep(1)
                return True
            time.sleep(0.3)
        return False

    def ler(janela):
        try:
            return json.loads(janela.evaluate_js(LER) or "{}")
        except Exception:
            return {}

    def olhar():
        fim = time.time() + PRAZO - 30
        while not webview.windows:
            time.sleep(0.1)
        janela = webview.windows[0]
        while time.time() < fim and not ler(janela).get("versao"):
            time.sleep(0.3)
        # a primeira abertura do site recarrega a página uma vez, quando a cópia para usar sem internet fica pronta
        espera = time.time() + 25
        while time.time() < espera and not ler(janela).get("guardado"):
            time.sleep(0.3)
        time.sleep(2)
        janela.evaluate_js(BANCO % json.dumps(gravar))
        while time.time() < fim:
            saida.update(ler(janela))
            if saida.get("idb", "?") != "?":
                break
            time.sleep(0.2)
        saida["titulo"] = janela.title
        if gravar == "um" and sys.platform == "win32":
            saida["salvar"] = pergunta_onde_salvar(janela)
        time.sleep(1)
        janela.destroy()

    threading.Thread(target=olhar, daemon=True).start()
    app.main()
    print("SAIDA " + json.dumps(saida), flush=True)


def abrir(url_site, pasta, gravar=""):
    amb = dict(os.environ, EAC_PASTA_DADOS=pasta, PYTHONIOENCODING="utf-8")
    try:
        p = subprocess.run([sys.executable, os.path.abspath(__file__), "--filho", url_site, gravar], env=amb,
                           stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=PRAZO)
        texto = p.stdout.decode("utf-8", "replace")
    except subprocess.TimeoutExpired as e:
        texto = (e.stdout or b"").decode("utf-8", "replace") + "\n[o programa não fechou em %d s]" % PRAZO
    m = re.search(r"^SAIDA (.*)$", texto, re.M)
    r = json.loads(m.group(1)) if m else {}
    if not r.get("versao"):
        print("--- saída do programa ---\n" + texto[-3000:])
    print("  abriu:", json.dumps(r, ensure_ascii=False), flush=True)
    return r


class Site:
    """docs/ servida como se fosse o site, sem depender da rede (as bibliotecas de fora saem da lista do sw.js)."""

    def __init__(self, pasta, no_fim=""):
        shutil.copytree(os.path.join(RAIZ, "docs"), pasta)
        sw = os.path.join(pasta, "sw.js")
        with open(sw, encoding="utf-8") as f:
            texto = f.read()
        with open(sw, "w", encoding="utf-8") as f:
            f.write(re.sub(r',?\s*"https://[^"]+"', "", texto))
        if no_fim:
            ix = os.path.join(pasta, "index.html")
            with open(ix, encoding="utf-8") as f:
                texto = f.read()
            with open(ix, "w", encoding="utf-8") as f:
                f.write(texto.replace("</body>", no_fim + "\n</body>"))
        self.pasta, self.porta, self.srv = pasta, 0, None
        self.ligar()

    def ligar(self):
        class Quieto(http.server.SimpleHTTPRequestHandler):
            extensions_map = dict(http.server.SimpleHTTPRequestHandler.extensions_map, **{".js": "text/javascript"})

            def log_message(self, *a):
                pass
        self.srv = http.server.ThreadingHTTPServer(("127.0.0.1", self.porta), functools.partial(Quieto, directory=self.pasta))
        self.porta = self.srv.server_address[1]
        self.url = "http://127.0.0.1:%d/" % self.porta
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()

    def desligar(self):
        self.srv.shutdown()
        self.srv.server_close()


def testes(tmp):
    falhas = []

    def ok(cond, msg):
        if not cond:
            falhas.append(msg)

    # as filas não dependem uma da outra: rodam ao mesmo tempo
    filas = [threading.Thread(target=f, args=(tmp, ok)) for f in (com_site, sem_site, site_demorado)]
    for f in filas:
        f.start()
    for f in filas:
        f.join()
    return falhas


def com_site(tmp, ok):
    site = Site(os.path.join(tmp, "site"))
    a = os.path.join(tmp, "dados com espaço")

    print("1. com internet: grava, fecha, abre de novo")
    r = abrir(site.url, a, "um")
    ok(r.get("idb") == "um", "D1 a primeira abertura não gravou: %s" % r)
    ok(r.get("salvar", True), "D10 baixar um arquivo não faz nada no programa: %s" % r)
    r = abrir(site.url, a)
    ok(r.get("local") == "um", "D2 fechar e abrir perdeu o localStorage: %s" % r)
    ok(r.get("idb") == "um", "D3 fechar e abrir perdeu o IndexedDB: %s" % r)

    print("2. sem internet, depois de já ter aberto o site: os mesmos dados")
    site.desligar()
    r = abrir(site.url, a, "dois")
    ok(r.get("versao") and r.get("local") == "dois" and r.get("origem") == site.url.rstrip("/"),
       "D4 sem internet o programa abriu em outro lugar, com os dados separados: %s" % r)

    print("3. a internet volta: o que foi feito sem ela continua lá")
    site.ligar()
    r = abrir(site.url, a)
    ok(r.get("local") == "dois" and r.get("idb") == "dois", "D8 o que foi feito sem internet não apareceu depois: %s" % r)
    site.desligar()


def sem_site(tmp, ok):
    site = Site(os.path.join(tmp, "site-b"))
    site.desligar()
    b, c = os.path.join(tmp, "dados-b"), os.path.join(tmp, "dados-c")

    print("4. sem internet, na primeira vez: a cópia local, que também guarda")
    r = abrir(site.url, b, "tres")
    ok(r.get("versao"), "D5 sem internet na primeira vez o app não abriu: %s" % r)
    ok("sem internet" in r.get("titulo", ""), "D6 a janela não diz que está na cópia sem internet: %s" % r)
    r = abrir(site.url, b)
    ok(r.get("local") == "tres" and r.get("idb") == "tres", "D7 a cópia local perdeu os dados ao fechar: %s" % r)

    print("5. sem internet, e a cópia do site sumiu do navegador: troca pela cópia local em vez da página de erro")
    os.makedirs(c)
    with open(os.path.join(c, "site-guardado.txt"), "w") as f:
        f.write(site.url)
    r = abrir(site.url, c)
    ok(r.get("versao") and "sem internet" in r.get("titulo", ""), "D9 ficou na página de erro do navegador: %s" % r)


def site_demorado(tmp, ok):
    """Com muitos dados, ou o computador ocupado, o app ainda trabalha depois de abrir. A capa da abertura some em 0,4 s: quem
    procurasse por ela concluiria que o site não abriu e mostraria a cópia vazia, com internet e com os dados lá."""
    site = Site(os.path.join(tmp, "site-c"),
                "<script>setTimeout(function () { var t = performance.now(); while (performance.now() - t < 900); }, 0);</script>")
    d = os.path.join(tmp, "dados-d")
    print("6. com internet, e o app demora depois de abrir: continua no site")
    for vez in ("primeira", "segunda"):
        r = abrir(site.url, d, "quatro" if vez == "primeira" else "")
        ok(r.get("origem") == site.url.rstrip("/") and "sem internet" not in r.get("titulo", ""),
           "D11 com internet, o programa trocou o site pela cópia vazia (%s abertura): %s" % (vez, r))
    ok(r.get("local") == "quatro", "D12 os dados não estavam lá na segunda abertura: %s" % r)
    site.desligar()


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--filho":
        filho(sys.argv[2], sys.argv[3])
        sys.exit(0)
    tmp = tempfile.mkdtemp(prefix="eac-desktop-")
    try:
        falhas = testes(tmp)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    for f in falhas:
        print("FALHOU " + f)
        if os.environ.get("GITHUB_ACTIONS"):
            print("::error title=Programa de desktop::" + f)
    print("Tudo certo" if not falhas else "%d falha(s)" % len(falhas))
    sys.exit(1 if falhas else 0)
