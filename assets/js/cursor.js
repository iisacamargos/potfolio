/* Cursor personalizado: um ponto que segue o mouse, vira anel sobre links
   e mostra um rótulo (data-cursor) sobre os projetos. Só em mouse/trackpad. */
(() => {
  if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const cursor = document.createElement("div");
  cursor.className = "cursor";
  cursor.setAttribute("aria-hidden", "true");
  cursor.innerHTML = '<div class="cursor-dot"><span class="cursor-label"></span></div>';
  document.body.appendChild(cursor);
  document.documentElement.classList.add("has-cursor");

  const label = cursor.querySelector(".cursor-label");
  let x = 0;
  let y = 0;
  let cx = 0;
  let cy = 0;
  let visible = false;
  let raf = 0;
  let last = 0;

  const show = () => {
    cx = x;
    cy = y;
    visible = true;
    cursor.classList.add("is-visible");
  };

  // mesma velocidade em telas de 60 e 120 Hz; para quando alcança o mouse
  const ease = reduceMotion ? 1 : 0.22;
  const tick = (now) => {
    const k = 1 - Math.pow(1 - ease, Math.min(now - last, 100) / (1000 / 60));
    last = now;
    cx += (x - cx) * k;
    cy += (y - cy) * k;
    const there = Math.abs(x - cx) < 0.1 && Math.abs(y - cy) < 0.1;
    if (there) {
      cx = x;
      cy = y;
    }
    cursor.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
    raf = there ? 0 : requestAnimationFrame(tick);
  };
  const wake = () => {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  };

  window.addEventListener("mousemove", (e) => {
    x = e.clientX;
    y = e.clientY;
    if (!visible) show();
    wake();
  }, { passive: true });

  // ao trocar de página, o cursor continua de onde estava em vez de sumir
  try {
    const at = JSON.parse(sessionStorage.getItem("cursor") || "null");
    sessionStorage.removeItem("cursor");
    if (at) {
      [x, y] = at;
      show();
      wake();
    }
  } catch (e) {}
  window.addEventListener("pagehide", () => {
    try {
      if (visible) sessionStorage.setItem("cursor", JSON.stringify([x, y]));
    } catch (e) {}
  });

  document.addEventListener("mouseleave", () => {
    visible = false;
    cursor.classList.remove("is-visible");
  });

  window.addEventListener("mousedown", () => cursor.classList.add("is-down"));
  window.addEventListener("mouseup", () => cursor.classList.remove("is-down"));

  document.addEventListener("mouseover", (e) => {
    const target = e.target.closest("[data-cursor], a, button");
    const text = target ? target.dataset.cursor || "" : "";
    label.textContent = text;
    cursor.classList.toggle("is-label", Boolean(text));
    cursor.classList.toggle("is-link", Boolean(target) && !text);
  });
})();
