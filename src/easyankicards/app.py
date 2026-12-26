# -*- coding: utf-8 -*-
"""
EasyAnkiCards — aplicativo de desktop (Windows/Linux/macOS).

COMO FUNCIONA:
  * A interface é a MESMA da versão web. Para manter o desktop sempre na
    última versão sem reinstalar, ele carrega a interface direto do SITE
    (GitHub Pages) quando há internet; sem internet, usa a cópia local
    embutida (pasta docs/) como reserva.
  * Sobre essa interface, o desktop expõe uma ponte Python ao JavaScript
    (window.pywebview.api). O pywebview injeta essa ponte em QUALQUER
    página carregada — inclusive a do site —, então o botão "Importar
    arquivo" (MarkItDown) FUNCIONA mesmo exibindo a versão da internet.

ONDE FICAM OS DADOS (19.336.0):
  * Na pasta fixa de pasta_dados(). O padrão do pywebview é o modo privado,
    que apaga tudo quando a janela fecha: nunca volte a chamar
    webview.start() sem private_mode=False.
  * O navegador guarda os dados POR ENDEREÇO. Por isso, sem internet, quem já
    abriu o site continua no endereço do site (ele abre da cópia que o sw.js
    guardou), e a cópia local tem porta fixa: a porta sorteada do pywebview
    seria um endereço novo, e vazio, a cada abertura.
  * tests/desktop.py abre, fecha e abre de novo a janela de verdade.

Execução:  python app.py
Requisitos: pip install pywebview 'markitdown[all]'
Executável: scripts\\build_exe.bat  (gera release\\EasyAnkiCards.exe)
"""

import os
import sys
import threading
import time

URL_SITE = "https://marlitosdev.github.io/easyankicards/"
# mudar esta porta é mudar de endereço: os dados feitos na cópia local ficariam para trás
PORTA_LOCAL = 47322
TITULO = "EasyAnkiCards"
TITULO_LOCAL = "EasyAnkiCards (sem internet: cópia deste computador)"


def caminho_recurso(rel):
    base = getattr(sys, "_MEIPASS", None)
    if base:
        return os.path.join(base, rel)
    raiz = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    return os.path.join(raiz, rel)


def pasta_dados():
    """A pasta onde o programa guarda os dados entre uma abertura e outra (None = não deu para criar)."""
    pasta = os.environ.get("EAC_PASTA_DADOS")
    if not pasta:
        if sys.platform == "win32":
            base = os.environ.get("LOCALAPPDATA") or os.path.expanduser("~")
        elif sys.platform == "darwin":
            base = os.path.expanduser("~/Library/Application Support")
        else:
            base = os.environ.get("XDG_DATA_HOME") or os.path.expanduser("~/.local/share")
        pasta = os.path.join(base, "EasyAnkiCards")
    try:
        os.makedirs(pasta, exist_ok=True)
        return pasta
    except OSError:
        return None


def _marca_site(pasta):
    """O arquivo que diz: o site já abriu aqui e tem cópia para usar sem internet."""
    return os.path.join(pasta, "site-guardado.txt")


def _humano(nbytes):
    for unidade in ("B", "KB", "MB", "GB"):
        if nbytes < 1024 or unidade == "GB":
            txt = "%.1f %s" % (nbytes, unidade)
            return txt.replace(".0 ", " ")
        nbytes /= 1024.0


def _site_no_ar(timeout=2.5):
    """Verifica rapidamente se o site está acessível (para decidir a fonte)."""
    try:
        import urllib.request
        req = urllib.request.Request(URL_SITE, method="HEAD")
        urllib.request.urlopen(req, timeout=timeout)
        return True
    except Exception:
        return False


def _servir_local(pasta):
    """Serve a cópia local de docs/ em endereço fixo e devolve o endereço."""
    import functools
    from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

    class Pedido(SimpleHTTPRequestHandler):
        # o Windows tira o tipo dos arquivos do Registro, e lá o .js às vezes vira texto puro, que o navegador não roda
        extensions_map = dict(SimpleHTTPRequestHandler.extensions_map, **{
            ".js": "text/javascript", ".json": "application/json", ".webmanifest": "application/manifest+json"})

        def log_message(self, *args):       # sem janela de console (pythonw, .exe), escrever no log derruba o pedido
            pass

    class Servidor(ThreadingHTTPServer):
        # no Windows, "reusar" deixaria dois programas na mesma porta
        allow_reuse_address = sys.platform != "win32"

    try:
        srv = Servidor(("127.0.0.1", PORTA_LOCAL), functools.partial(Pedido, directory=pasta))
    except OSError:
        # o app já está aberto em outra janela, que serve a mesma cópia
        return "http://127.0.0.1:%d/index.html" % PORTA_LOCAL
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return "http://127.0.0.1:%d/index.html" % PORTA_LOCAL


class Api:
    """Funções Python expostas ao JavaScript via window.pywebview.api."""

    def __init__(self):
        self._janela = None

    def set_janela(self, janela):
        self._janela = janela

    def escolher_arquivos(self):
        """Abre o seletor nativo (múltiplos) e devolve a lista de caminhos."""
        try:
            import webview
        except Exception:
            return []
        tipos = ("Arquivos suportados (*.pdf;*.docx;*.pptx;*.xlsx;*.csv;*.html;"
                 "*.txt;*.json;*.xml;*.epub)",)
        try:
            arqs = self._janela.create_file_dialog(
                webview.OPEN_DIALOG, allow_multiple=True, file_types=tipos)
        except Exception:
            arqs = self._janela.create_file_dialog(webview.OPEN_DIALOG, allow_multiple=True)
        return list(arqs) if arqs else []

    def converter_um(self, caminho):
        """Converte UM arquivo com MarkItDown. {nome, tamIn, tamOut, texto}|{erro}"""
        try:
            from markitdown import MarkItDown
        except Exception as e:
            return {"erro": "MarkItDown não instalado (pip install 'markitdown[all]'): %s" % e}
        try:
            tam_in = os.path.getsize(caminho)
            texto = MarkItDown().convert_local(caminho).text_content or ""
            return {
                "nome": os.path.basename(caminho),
                "tamIn": _humano(tam_in),
                "tamOut": _humano(len(texto.encode("utf-8"))),
                "texto": texto,
            }
        except Exception as e:
            return {"nome": os.path.basename(caminho), "erro": str(e)}


# o que existe na página do app do começo ao fim. A capa da abertura não serve: o app a apaga 0,4 s depois de iniciar, e a
# pergunta que chegasse depois (muitos dados, computador ocupado) diria "não abriu" com o app aberto
JS_APP_NA_JANELA = "!!document.getElementById('editalTexto')"


def _app_na_janela(janela):
    """O app está na janela? Só diz "não" depois de perguntar de novo: a página que está recarregando não responde."""
    for i in range(4):
        if i:
            time.sleep(1)
        if janela.evaluate_js(JS_APP_NA_JANELA):
            return True
    return False


def _vigiar_site(janela, pasta, local):
    """Quando o site abre, anota que ele já tem cópia para usar sem internet; quando não abre, troca pela cópia local."""
    estado = {"trocou": False}

    def ao_carregar(*_):
        if estado["trocou"]:
            return
        try:
            abriu = _app_na_janela(janela)
        except Exception:
            return
        if abriu:
            # controller só existe com o sw.js no comando, ou seja, com a cópia inteira guardada. Na primeira abertura a página
            # recarrega sozinha quando isso acontece, e este aviso volta a tocar.
            try:
                if pasta and janela.evaluate_js("!!(navigator.serviceWorker && navigator.serviceWorker.controller)"):
                    with open(_marca_site(pasta), "w", encoding="utf-8") as f:
                        f.write(URL_SITE)
            except Exception:
                pass
        elif local:
            estado["trocou"] = True
            janela.set_title(TITULO_LOCAL)
            janela.load_url(_servir_local(os.path.dirname(local)))

    janela.events.loaded += ao_carregar


def main():
    # fonte da interface: site (sempre atualizado) ou cópia local (offline)
    local = caminho_recurso(os.path.join("docs", "index.html"))
    tem_local = os.path.exists(local)
    pasta = pasta_dados()
    # sem internet, mas com o site já guardado: o endereço continua o do site, porque é lá que estão os dados
    no_site = _site_no_ar() or bool(pasta and os.path.exists(_marca_site(pasta)))
    if not no_site and not tem_local:
        print("[ERRO] Sem internet e sem cópia local em:", local)
        input("Pressione Enter para sair...")
        return 1

    try:
        import webview
    except ImportError:
        import webbrowser
        print("pywebview não instalado — abrindo no navegador (sem importar arquivos).")
        webbrowser.open(URL_SITE if no_site else "file:///" + local.replace("\\", "/"))
        return 0

    api = Api()
    janela = webview.create_window(
        TITULO if no_site else TITULO_LOCAL,
        URL_SITE if no_site else _servir_local(os.path.dirname(local)),
        width=1180, height=820, min_size=(820, 600), text_select=True, js_api=api)
    api.set_janela(janela)
    if no_site:
        _vigiar_site(janela, pasta, local if tem_local else None)
    # sem isto o pywebview cancela, calado, todo download: baralho, .txt, .csv e backup
    webview.settings["ALLOW_DOWNLOADS"] = True
    # private_mode=False é o que faz os dados ficarem depois de fechar
    webview.start(private_mode=False, storage_path=pasta)
    return 0


if __name__ == "__main__":
    sys.exit(main())
