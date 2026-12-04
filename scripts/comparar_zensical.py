#!/usr/bin/env python3
"""Compara o site construído com o MkDocs e com o Zensical (issue #275).

Enquanto o site é publicado com o MkDocs, o job «Comparar com o Zensical»
(.github/workflows/zensical.yml) constrói-o também com o Zensical e corre
este script, para se saber a cada pedido se a troca continua a ser segura.

Uso:
    python3 scripts/comparar_zensical.py comparar SITE_MKDOCS SITE_ZENSICAL
    python3 scripts/comparar_zensical.py pesquisa SITE_ZENSICAL

«comparar» confirma, página a página:
  - o mesmo conjunto de ficheiros .html (os endereços não mudam);
  - os mesmos id dos títulos (as âncoras, com acentos, do pymdownx.slugs);
  - o mesmo número de blocos <pre> (os blocos de código e as cifras);
  - o GoatCounter e o Open Graph de overrides/main.html;
  - os JS de extra_javascript e o assets/pesquisa-pt.js.

«pesquisa» abre o site do Zensical no Chromium (precisa do pacote
playwright), pesquisa um termo e confirma que a janela de pesquisa mostra
resultados e não tem textos em inglês. Para usar outro Chromium, ponha o
caminho em CHROMIUM.

Sai com 1 se encontrar diferenças ou problemas.
"""

import functools
import http.server
import os
import re
import sys
import threading

import yaml

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

TITULO = re.compile(r'<h[1-6][^>]*\bid="([^"]+)"')
MARCAS = {
    "GoatCounter": "data-goatcounter=",
    "Open Graph": 'property="og:title"',
}
MAX_EXEMPLOS = 10

# Textos da janela de pesquisa do Zensical que não podem aparecer em inglês.
INGLES = re.compile(
    r"\b(\d[\d,]* results?|No results|Loading search|Search results|"
    r"Close search|Search|Filters|Tags)\b"
)


def paginas(pasta):
    resultado = set()
    for raiz, _, ficheiros in os.walk(pasta):
        for nome in ficheiros:
            if nome.endswith(".html"):
                resultado.add(os.path.relpath(os.path.join(raiz, nome), pasta))
    return resultado


def ler(pasta, pagina):
    with open(os.path.join(pasta, pagina), encoding="utf-8") as f:
        return f.read()


def conteudo(html):
    """O HTML a partir do conteúdo, sem o cabeçalho e a navegação do tema."""
    return html.split("md-content", 1)[-1]


def scripts_esperados():
    with open(os.path.join(RAIZ, "mkdocs.yml"), encoding="utf-8") as f:
        texto = f.read()
    # O mkdocs.yml usa etiquetas !!python que o yaml.safe_load não aceita.
    texto = re.sub(r"!!python/\S+", "", texto)
    config = yaml.safe_load(texto)
    return list(config.get("extra_javascript", [])) + ["assets/pesquisa-pt.js"]


def comparar(site_mkdocs, site_zensical):
    problemas = []

    def anotar(tipo, exemplos):
        if exemplos:
            problemas.append((tipo, exemplos))

    a, b = paginas(site_mkdocs), paginas(site_zensical)
    print(f"Páginas: {len(a)} no MkDocs, {len(b)} no Zensical.")
    anotar("Páginas só no MkDocs", sorted(a - b))
    anotar("Páginas só no Zensical", sorted(b - a))

    ids, pres, marcas, js = [], [], [], []
    esperados = scripts_esperados()
    for pagina in sorted(a & b):
        ha, hb = ler(site_mkdocs, pagina), ler(site_zensical, pagina)
        ia, ib = TITULO.findall(conteudo(ha)), TITULO.findall(conteudo(hb))
        if ia != ib:
            diferentes = sorted(set(ia) ^ set(ib))[:3]
            ids.append(f"{pagina}: {', '.join(diferentes) or 'outra ordem'}")
        if ha.count("<pre") != hb.count("<pre"):
            pres.append(f"{pagina}: {ha.count('<pre')} no MkDocs, {hb.count('<pre')} no Zensical")
        for nome, marca in MARCAS.items():
            if (marca in ha) != (marca in hb):
                marcas.append(f"{pagina}: {nome}")
        if pagina == "404.html":
            continue
        for script in esperados:
            if os.path.basename(script) not in hb:
                js.append(f"{pagina}: falta {script}")

    anotar("Âncoras dos títulos diferentes", ids)
    anotar("Número de blocos <pre> diferente", pres)
    anotar("GoatCounter ou Open Graph só num dos sites", marcas)
    anotar("JS em falta no Zensical", js)

    total_pre = sum(ler(site_zensical, p).count("<pre") for p in b)
    print(f"Blocos <pre> no Zensical: {total_pre}.")
    return relatorio(problemas)


def pesquisa(site_zensical, termo="Farol"):
    from playwright.sync_api import sync_playwright

    class Calado(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    servir = functools.partial(Calado, directory=site_zensical)
    servidor = http.server.ThreadingHTTPServer(("127.0.0.1", 0), servir)
    threading.Thread(target=servidor.serve_forever, daemon=True).start()
    endereco = f"http://127.0.0.1:{servidor.server_address[1]}/index.html"

    problemas, erros = [], []
    with sync_playwright() as p:
        navegador = p.chromium.launch(executable_path=os.environ.get("CHROMIUM") or None)
        pagina = navegador.new_page(viewport={"width": 1280, "height": 900})
        pagina.on("pageerror", lambda e: erros.append(str(e)))
        pagina.goto(endereco)
        pagina.locator(':visible:text-is("Pesquisar")').first.click()
        pagina.wait_for_timeout(800)
        pagina.keyboard.type(termo)
        pagina.wait_for_timeout(2500)
        janela = pagina.evaluate(
            """() => {
              const anfitriao = [...document.querySelectorAll('*')].find(e => e.shadowRoot);
              if (!anfitriao) return null;
              const r = anfitriao.shadowRoot;
              const atributos = [...r.querySelectorAll('[aria-label],[placeholder],[title]')]
                .flatMap(e => ['aria-label', 'placeholder', 'title'].map(a => e.getAttribute(a)))
                .filter(Boolean);
              const estado = [...r.querySelectorAll('[role=status]')].map(e => e.innerText);
              return {texto: r.textContent, atributos, estado};
            }"""
        )
        navegador.close()
    servidor.shutdown()

    if janela is None:
        problemas.append(("Janela de pesquisa", ["não encontrei o Shadow DOM da pesquisa"]))
    else:
        estado = " ".join(janela["estado"]).strip()
        print(f"Pesquisa de «{termo}»: {estado or '(sem estado)'}")
        if not re.search(r"\d+ resultados?", estado):
            problemas.append(("Janela de pesquisa sem resultados", [estado or "(vazio)"]))
        # O texto dos resultados vem das páginas do site; só os rótulos e o
        # estado são da janela. Os títulos das páginas não estão em inglês.
        ingles = sorted(set(INGLES.findall(" | ".join(janela["atributos"] + janela["estado"]))))
        if ingles:
            problemas.append(("Textos em inglês na janela de pesquisa", ingles))
    if erros:
        problemas.append(("Erros de JS na página", erros))
    return relatorio(problemas)


def relatorio(problemas):
    if not problemas:
        print("Sem diferenças.")
        return 0
    for tipo, exemplos in problemas:
        print(f"\n{tipo} ({len(exemplos)}):")
        for exemplo in exemplos[:MAX_EXEMPLOS]:
            print(f"  - {exemplo}")
        if len(exemplos) > MAX_EXEMPLOS:
            print(f"  … e mais {len(exemplos) - MAX_EXEMPLOS}")
    return 1


def main(argumentos):
    if len(argumentos) == 3 and argumentos[0] == "comparar":
        return comparar(argumentos[1], argumentos[2])
    if len(argumentos) == 2 and argumentos[0] == "pesquisa":
        return pesquisa(argumentos[1])
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
