// Mantém o ecrã aceso nas páginas do Cantinácio (docs/Movimento/Cantinácio.md
// e docs/Movimento/Cantinácio/*.md), para que a música não desapareça a meio
// de se cantar. Só actua em telemóveis e tablets (ponteiro grosso), que são os
// que apagam o ecrã sozinhos, e usa a Screen Wake Lock API, suportada pelo
// Chrome e pelo Safari do iOS 16.4 em diante. Onde não houver, não acontece
// nada: a página fica exactamente como estava.
(function () {
  "use strict";

  if (!("wakeLock" in navigator)) return;

  // As páginas do Cantinácio estão todas debaixo de Movimento/Cantinácio
  // (a própria secção e cada uma das páginas de músicas). No endereço o
  // «á» vem escrito em percentagem, por isso compara-se já descodificado.
  function paginaDeMusicas() {
    var caminho = window.location.pathname;
    try {
      caminho = decodeURIComponent(caminho);
    } catch (e) { /* endereço estranho: fica como está */ }
    return /\/Movimento\/Cantin[áa]cio(\.html|\/|$)/i.test(caminho);
  }

  function emTelemovel() {
    return !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  }

  var trava = null;       // a WakeLockSentinel enquanto o ecrã está preso
  var ligado = false;     // se estamos numa página que quer o ecrã aceso
  var aPedir = false;

  function pedir() {
    if (!ligado || trava || aPedir || document.visibilityState !== "visible") return;
    aPedir = true;
    navigator.wakeLock.request("screen").then(function (nova) {
      aPedir = false;
      if (!ligado) {
        nova.release();
        return;
      }
      trava = nova;
      nova.addEventListener("release", function () {
        if (trava === nova) trava = null;
      });
    }).catch(function () {
      // Alguns navegadores só dão a trava depois de se tocar na página;
      // tenta-se outra vez ao primeiro toque (ver aoPrimeiroToque).
      aPedir = false;
    });
  }

  function largar() {
    ligado = false;
    if (trava) {
      trava.release().catch(function () { /* já estava largada */ });
      trava = null;
    }
  }

  // Primeiro toque, deslize ou tecla: segunda oportunidade para pedir a trava
  // nos navegadores que a exigem depois de uma acção da pessoa.
  var TOQUES = ["pointerdown", "touchstart", "keydown", "scroll"];
  function aoPrimeiroToque() {
    pedir();
  }
  function ouvirToques() {
    TOQUES.forEach(function (nome) {
      window.addEventListener(nome, aoPrimeiroToque, { passive: true });
    });
  }

  // Ao voltar ao separador o sistema já largou a trava: pede-se de novo.
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") pedir();
  });

  function arrancar() {
    if (!emTelemovel() || !paginaDeMusicas()) {
      largar();
      return;
    }
    ligado = true;
    pedir();
  }

  ouvirToques();

  if (window.document$ && window.document$.subscribe) {
    window.document$.subscribe(arrancar);  // navegação instantânea do Material
  } else if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", arrancar);
  } else {
    arrancar();
  }
})();
