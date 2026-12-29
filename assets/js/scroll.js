/* Endereços sem .html: links antigos continuam abrindo, e o final some da
   barra de endereço. O GitHub Pages já serve a mesma página sem o .html. */
(() => {
  if (location.protocol !== "https:" || !/\.html$/.test(location.pathname)) return;
  const path = location.pathname.replace(/(\/)index\.html$|\.html$/, "$1");
  history.replaceState(history.state, "", path + location.search + location.hash);
})();

/* Rolagem suave com Lenis. Âncoras internas também deslizam até a seção,
   descontando a altura do topo fixo. Desligado para quem pede menos movimento. */
(() => {
  if (!window.Lenis) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 1 });

  const raf = (time) => {
    lenis.raf(time);
    requestAnimationFrame(raf);
  };
  requestAnimationFrame(raf);

  const topbar = document.querySelector(".topbar");

  document.addEventListener("click", (e) => {
    const link = e.target.closest('a[href*="#"]');
    if (!link) return;
    const url = new URL(link.href);
    if (url.pathname !== location.pathname || !url.hash) return;
    const target = document.querySelector(url.hash);
    if (!target) return;
    e.preventDefault();
    // sai e chega devagar, mesmo em trechos longos
    lenis.scrollTo(target, {
      offset: -(topbar ? topbar.offsetHeight : 0),
      duration: 1.2,
      easing: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    });
    history.pushState(null, "", url.hash);
  });
})();

/* Antecipa o que vem a seguir: imagens e vídeos começam a carregar cerca de
   duas telas antes de aparecer, sempre no arquivo original, para já estarem
   prontos na hora. Com economia de dados ligada, cada um espera a sua vez. */
(() => {
  if (!("IntersectionObserver" in window)) return;
  if (navigator.connection && navigator.connection.saveData) return;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const io = new IntersectionObserver((entries) => {
    entries.forEach(({ target, isIntersecting }) => {
      if (!isIntersecting) return;
      io.unobserve(target);
      if (target.tagName === "VIDEO") target.preload = "auto";
      else target.loading = "eager";
    });
  }, { rootMargin: "200% 0px" });
  document.querySelectorAll('main img[loading="lazy"]').forEach((el) => io.observe(el));
  if (!still) document.querySelectorAll('video.autoplay[preload="none"]').forEach((el) => io.observe(el));
})();

/* Entre páginas: o navegador busca a próxima página quando o mouse ou o dedo
   chega no link, e o clique abre sem espera. Onde não há suporte, nada muda. */
(() => {
  if (!(HTMLScriptElement.supports && HTMLScriptElement.supports("speculationrules"))) return;
  const rules = document.createElement("script");
  rules.type = "speculationrules";
  rules.textContent = JSON.stringify({
    prefetch: [{ where: { href_matches: "/*" }, eagerness: "moderate" }],
  });
  document.head.appendChild(rules);
})();

/* O carrossel da Zouti só anda quando está na tela. */
(() => {
  if (!("IntersectionObserver" in window)) return;
  const io = new IntersectionObserver((entries) => {
    entries.forEach(({ target, isIntersecting }) => {
      target.style.animationPlayState = isIntersecting ? "" : "paused";
    });
  }, { rootMargin: "20% 0px" });
  document.querySelectorAll(".marquee-track").forEach((el) => io.observe(el));
})();

/* Vídeos: rodam sempre que qualquer parte deles está na tela. O navegador pode
   interromper um vídeo sozinho (aba em segundo plano, economia de energia, queda
   de rede); por isso cada um é vigiado e volta a tocar, de onde parou. Só fica
   parado o que a pessoa pausou (data-stopped). Quem pede menos movimento vê
   apenas o quadro final (poster). */
(() => {
  const videos = document.querySelectorAll("video.autoplay");
  if (!videos.length) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const CHECK = 2000; // intervalo da vigia, em ms
  const STALL = 12000; // tempo sem avançar nem baixar nada até recarregar
  const onScreen = new Map(); // vídeo -> último avanço visto

  const progress = (v) => {
    const b = v.buffered;
    return `${v.currentTime}/${b.length ? b.end(b.length - 1) : 0}`;
  };
  const play = (v) => {
    if (onScreen.has(v) && !v.dataset.stopped && v.paused && !document.hidden) {
      v.play().catch(() => {});
    }
  };
  const reload = (v) => {
    const at = v.currentTime;
    v.load();
    if (at) v.addEventListener("loadedmetadata", () => { v.currentTime = at; }, { once: true });
    play(v);
  };
  const check = () => {
    if (document.hidden) return;
    const now = performance.now();
    onScreen.forEach((last, v) => {
      const mark = progress(v);
      if (v.dataset.stopped || mark !== last.mark) {
        onScreen.set(v, { mark, at: now });
      } else if (now - last.at > STALL) {
        onScreen.set(v, { mark, at: now });
        // pausado com dados prontos: o navegador só não deixou tocar ainda
        if (v.error || v.readyState < 3) return reload(v);
      }
      play(v);
    });
  };
  // ao voltar para a página, a contagem de travamento recomeça
  const resume = () => {
    onScreen.forEach((last, v) => onScreen.set(v, { mark: last.mark, at: performance.now() }));
    check();
  };

  const io = new IntersectionObserver((entries) => {
    entries.forEach(({ target, isIntersecting }) => {
      if (isIntersecting) {
        if (!onScreen.has(target)) onScreen.set(target, { mark: progress(target), at: performance.now() });
        play(target);
      } else {
        onScreen.delete(target);
        target.pause();
      }
    });
  }, { rootMargin: "10% 0px" });
  videos.forEach((v) => io.observe(v));

  setInterval(check, CHECK);
  document.addEventListener("visibilitychange", resume);
  window.addEventListener("pageshow", resume);
  window.addEventListener("online", resume);
  // no modo de economia de energia, o celular só libera o vídeo depois de um toque
  ["touchend", "click"].forEach((e) => document.addEventListener(e, check, { passive: true }));
})();

/* Home: alterna os projetos entre grade e lista. A grade é sempre o padrão:
   ao abrir a home ou clicar no nome no topo, ela volta para a grade. */
(() => {
  const work = document.querySelector(".work[data-view]");
  if (!work) return;
  const buttons = work.querySelectorAll(".view-toggle button");
  const set = (view) => {
    work.dataset.view = view;
    buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === view)));
  };
  try { localStorage.removeItem("projetos-view"); } catch (e) {}
  // ao trocar de visualização, os itens da vista nova entram de novo em cascata
  const replay = () => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const items = work.querySelectorAll(
      work.dataset.view === "list" ? ".projects .project" : ".works .work-tile"
    );
    items.forEach((el, i) => {
      el.classList.add(el.classList.contains("work-tile") ? "rv-tile" : "rv-item");
      el.classList.remove("is-in");
      el.style.transitionDelay = `${Math.min(i, 8) * 0.06}s`;
    });
    void work.offsetHeight; // força o navegador a registrar o estado inicial
    requestAnimationFrame(() => items.forEach((el) => el.classList.add("is-in")));
  };
  buttons.forEach((b) => b.addEventListener("click", () => {
    if (work.dataset.view === b.dataset.view) return;
    set(b.dataset.view);
    replay();
  }));
  // voltando pelo botão "voltar" do navegador (página restaurada da memória)
  window.addEventListener("pageshow", (e) => {
    if (e.persisted && work.dataset.view !== "grid") set("grid");
  });
})();

/* Scroll reveal
   - imagens e vídeos abrem como cortina, com um leve zoom saindo
   - textos sobem com fade
   - itens de listas (cores, tipografia, símbolos, carreira) entram em cascata
   Sem JavaScript ou com movimento reduzido, tudo aparece normalmente. */
(() => {
  if (!("IntersectionObserver" in window)) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const MEDIA = "main .media, .media-grid > .media, .logo-hero";
  const TILES = ".work-tile";
  const TEXT = ".section, .ds-head, .case-next, .work-head, .lv-band";
  const STAGGER = ".cs-item, .ts-row, .sym-item, .project, .pillars > div";

  const io = new IntersectionObserver((entries) => {
    entries.forEach(({ target, isIntersecting }) => {
      if (!isIntersecting) return;
      io.unobserve(target);
      ready(target).then(() => target.classList.add("is-in"));
    });
  }, { rootMargin: "0px 0px -10% 0px", threshold: 0.12 });

  // a imagem só entra depois de pronta, para não surgir pela metade;
  // em rede lenta, a espera acaba em 1,2 s
  const ready = (el) => {
    const img = el.matches(".rv-media, .rv-tile") && el.querySelector("img");
    if (!img || (img.complete && img.naturalWidth)) return Promise.resolve();
    return Promise.race([
      img.decode().catch(() => {}),
      new Promise((done) => setTimeout(done, 1200)),
    ]);
  };

  // atraso em cascata para elementos lado a lado (mesma linha visual)
  const cascade = (el, step) => {
    const prev = el.previousElementSibling;
    if (!prev || !prev.style.getPropertyValue("--d")) return 0;
    const same = Math.abs(prev.getBoundingClientRect().top - el.getBoundingClientRect().top) < 8;
    return same ? parseFloat(prev.style.getPropertyValue("--d")) + step : 0;
  };

  document.querySelectorAll(MEDIA).forEach((el) => {
    if (el.closest(".media-grid") && el.parentElement.matches(".media-grid") === false) return;
    el.classList.add("rv-media");
    el.style.setProperty("--d", `${cascade(el, 0.12)}s`);
    io.observe(el);
  });
  // cards da home: fade simples e rápido, em cascata na mesma linha
  document.querySelectorAll(TILES).forEach((el) => {
    el.classList.add("rv-tile");
    el.style.setProperty("--d", `${cascade(el, 0.08)}s`);
    io.observe(el);
  });
  document.querySelectorAll(TEXT).forEach((el) => {
    if (el.classList.contains("rv-media")) return;
    el.classList.add("rv-text");
    io.observe(el);
  });
  document.querySelectorAll(STAGGER).forEach((el) => {
    el.classList.add("rv-item");
    // cascata pela ordem dentro do grupo; quebra a cada linha nova
    const i = Array.prototype.indexOf.call(el.parentElement.children, el);
    el.style.setProperty("--d", `${Math.min(i, 8) * 0.07}s`);
    io.observe(el);
  });
})();

/* Seletor de idioma: fecha ao clicar fora ou apertar Esc. */
(() => {
  const lang = document.querySelector("details.lang");
  if (!lang) return;
  document.addEventListener("click", (e) => {
    if (lang.open && !lang.contains(e.target)) lang.open = false;
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && lang.open) {
      lang.open = false;
      lang.querySelector("summary").focus();
    }
  });
})();

/* Vídeo com controles: tocar, pausar, avançar, voltar, som e tela cheia. */
(() => {
  const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const onView = (el) => {
    const r = el.getBoundingClientRect();
    return r.bottom > 0 && r.top < window.innerHeight;
  };
  document.querySelectorAll(".media--player").forEach((fig) => {
    const video = fig.querySelector("video");
    const seek = fig.querySelector(".player-seek");
    const time = fig.querySelector(".player-time");
    let dragging = false;

    const total = () => video.duration || Number(seek.max);
    const paint = (at) => {
      seek.style.setProperty("--p", `${(at / total()) * 100}%`);
      seek.setAttribute("aria-valuetext", clock(at));
      time.textContent = `${clock(at)} / ${clock(Math.round(total()))}`;
    };
    const toggle = () => {
      if (video.paused) {
        delete video.dataset.stopped;
        video.play().catch(() => {});
      } else {
        video.dataset.stopped = "1";
        video.pause();
      }
    };

    fig.querySelector(".player-play").addEventListener("click", toggle);
    video.addEventListener("click", toggle);
    video.addEventListener("play", () => {
      delete video.dataset.stopped;
      fig.classList.add("is-playing");
    });
    /* pausa feita nos controles do próprio navegador (tela cheia) ou com o som
       ligado (tecla de mídia, fone) também é escolha da pessoa */
    video.addEventListener("pause", () => {
      fig.classList.remove("is-playing");
      const full = document.fullscreenElement === video || video.webkitDisplayingFullscreen;
      if ((full || !video.muted) && !document.hidden && onView(video)) video.dataset.stopped = "1";
    });
    // o iPhone pausa sozinho ao fechar a tela cheia
    video.addEventListener("webkitendfullscreen", () => { delete video.dataset.stopped; });
    video.addEventListener("volumechange", () => fig.classList.toggle("is-loud", !video.muted));
    video.addEventListener("loadedmetadata", () => { seek.max = video.duration; });
    video.addEventListener("timeupdate", () => {
      if (dragging) return;
      seek.value = video.currentTime;
      paint(video.currentTime);
    });

    seek.addEventListener("input", () => {
      dragging = true;
      video.currentTime = Number(seek.value);
      paint(Number(seek.value));
    });
    seek.addEventListener("change", () => { dragging = false; });

    /* ligar o som recomeça o vídeo, para ninguém pegar o áudio no meio */
    fig.querySelector(".player-sound").addEventListener("click", () => {
      video.muted = !video.muted;
      if (video.muted) return;
      video.currentTime = 0;
      paint(0);
      if (video.paused) toggle();
    });

    const full = fig.querySelector(".player-full");
    if (!video.requestFullscreen && !video.webkitEnterFullscreen) full.hidden = true;
    full.addEventListener("click", () => {
      if (video.requestFullscreen) video.requestFullscreen().catch(() => {});
      else video.webkitEnterFullscreen();
    });
  });
})();
