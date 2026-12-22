(() => {
  const records = window.portfolioCertificates;
  const section = document.querySelector("#certificates");
  if (!section || !records?.length) return;

  const dialog = document.querySelector("#certificate-viewer");
  const viewport = section.querySelector(".cert-window");
  const track = viewport.querySelector(".cert-track");
  const toggle = section.querySelector(".cert-toggle");
  const status = section.querySelector(".cert-status");
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const count = records.length;
  const wrap = (n, size) => ((n % size) + size) % size;
  const buttons = [];
  let paused = motion.matches;
  let hovered = false;
  let visible = false;
  let drag = null;
  let position = 0;
  let previousTime = 0;
  let frame = 0;
  let period = 0;
  let stops = [];

  function createSet(copy) {
    const set = document.createElement("div");
    set.className = "cert-set";
    if (copy) set.setAttribute("aria-hidden", "true");
    records.forEach(({ title, thumbnail, alt }, index) => {
      const tile = document.createElement(copy ? "div" : "button");
      tile.className = "cert-tile";
      tile.dataset.index = index;
      tile.style.aspectRatio = thumbnail.width + "/" + thumbnail.height;
      if (!copy) {
        tile.type = "button";
        tile.setAttribute("aria-label", "View " + title);
        tile.setAttribute("aria-haspopup", "dialog");
        buttons.push(tile);
      }
      const image = new Image(thumbnail.width, thumbnail.height);
      image.alt = copy ? "" : alt;
      image.loading = "lazy";
      image.draggable = false;
      image.addEventListener("error", () => {
        const label = document.createElement("span");
        label.textContent = title;
        tile.replaceChildren(label);
      });
      image.src = thumbnail.path;
      tile.append(image);
      set.append(tile);
    });
    track.append(set);
    return set;
  }

  const originals = createSet(false);
  const copies = count > 1 ? createSet(true) : null;
  section.querySelector(".cert-controls").hidden = count === 1;
  section.hidden = false;

  // The second set starts exactly one period after the first, including its gap.
  function draw(distance) {
    position = period ? wrap(distance, period) : 0;
    track.style.transform = `translate3d(${-position}px, 0, 0)`;
  }

  function measure() {
    const origin = originals.getBoundingClientRect();
    const progress = period ? position / period : 0;
    period = copies ? copies.getBoundingClientRect().left - origin.left : 0;
    stops = buttons.map(button => button.getBoundingClientRect().left - origin.left);
    viewport.style.width = origin.width + "px";
    draw(progress * period);
  }

  function tick(now) {
    if (previousTime) draw(position + Math.min(now - previousTime, 100) * 0.02);
    previousTime = now;
    frame = requestAnimationFrame(tick);
  }

  function updatePlayback() {
    const run = count > 1 && visible && !paused && !hovered && !drag && !document.hidden && !dialog.open;
    if (run && !frame) {
      previousTime = 0;
      frame = requestAnimationFrame(tick);
    } else if (!run && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  function setPaused(value) {
    paused = value;
    toggle.setAttribute("aria-label", paused ? "Play certificate scroll" : "Pause certificate scroll");
    toggle.querySelector("path").setAttribute("d", paused ? "M6 4l13 8-13 8Z" : "M8 5v14M16 5v14");
    updatePlayback();
  }

  function move(direction) {
    setPaused(true);
    const next = direction > 0
      ? stops.findIndex(stop => stop > position + 1)
      : stops.findLastIndex(stop => stop < position - 1);
    const index = next < 0 ? (direction > 0 ? 0 : count - 1) : next;
    draw(stops[index]);
    status.textContent = records[index].title;
  }

  measure();
  setPaused(paused);
  // Native lazy loading can defer a tile beyond the clipped edge until its first visible frame.
  // Warm the small thumbnails together as the row approaches, leaving full pages on demand.
  const warmThumbnails = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    viewport.querySelectorAll("img").forEach(img => { img.loading = "eager"; });
    warmThumbnails.disconnect();
  }, { rootMargin: "480px 0px" });
  warmThumbnails.observe(viewport);
  new ResizeObserver(measure).observe(originals);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    updatePlayback();
  }).observe(viewport);
  document.addEventListener("visibilitychange", updatePlayback);
  motion.addEventListener("change", () => { if (motion.matches) setPaused(true); });
  toggle.addEventListener("click", () => setPaused(!paused));
  section.querySelectorAll("[data-step]").forEach(control => {
    control.addEventListener("click", () => move(Number(control.dataset.step)));
  });

  section.addEventListener("focusin", event => {
    if (!event.target.matches(":focus-visible")) return;
    setPaused(true);
    const index = buttons.indexOf(event.target);
    if (index >= 0) draw(stops[index]);
  });
  section.addEventListener("keydown", event => {
    if (event.key === "Tab") setPaused(true);
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const index = buttons.indexOf(event.target);
    const direction = event.key === "ArrowRight" ? 1 : -1;
    if (index === -1) move(direction);
    else buttons[wrap(index + direction, count)].focus({ preventScroll: true });
  });

  viewport.addEventListener("pointerenter", event => {
    hovered = event.pointerType === "mouse";
    updatePlayback();
  });
  viewport.addEventListener("pointerleave", () => {
    hovered = false;
    updatePlayback();
  });
  let dragged = false;
  viewport.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    dragged = false;
    drag = { id: event.pointerId, x: event.clientX, start: position };
    updatePlayback();
  });
  viewport.addEventListener("pointermove", event => {
    if (event.pointerId !== drag?.id) return;
    const delta = drag.x - event.clientX;
    if (!dragged && Math.abs(delta) > 5) {
      dragged = true;
      viewport.setPointerCapture(event.pointerId);
      setPaused(true);
    }
    if (dragged) draw(drag.start + delta);
  });
  function finishDrag(event) {
    if (event.pointerId !== drag?.id) return;
    drag = null;
    updatePlayback();
  }
  window.addEventListener("pointerup", finishDrag);
  window.addEventListener("pointercancel", finishDrag);
  viewport.addEventListener("click", event => {
    const tile = event.target.closest(".cert-tile");
    if (!tile || (event.detail && dragged)) return;
    const index = Number(tile.dataset.index);
    opener = buttons[index];
    if (!dialog.showModal) {
      window.location.href = records[index].full.path;
      return;
    }
    show(index);
    dialog.showModal();
    updatePlayback();
  });

  const stage = dialog.querySelector(".cert-stage");
  const message = stage.querySelector(".cert-message");
  const original = dialog.querySelector(".cert-original");
  original.target = "_blank";
  original.rel = "noopener noreferrer";
  const zoomControls = [...dialog.querySelectorAll("[data-zoom]")];
  const pointers = new Map();
  const dates = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });
  let opener;
  let current = 0;
  let image;
  let scale = 1;
  let x = 0;
  let y = 0;
  let gesture;
  const clamp = (value, max) => Math.max(-max, Math.min(max, value));

  function transform() {
    if (!image) return;
    x = clamp(x, Math.max(0, (image.offsetWidth * scale - stage.clientWidth) / 2));
    y = clamp(y, Math.max(0, (image.offsetHeight * scale - stage.clientHeight) / 2));
    image.style.transform = `translate(${x}px,${y}px) scale(${scale})`;
    stage.classList.toggle("zoomed", scale > 1);
  }

  function zoom(value) {
    scale = Math.min(6, Math.max(1, value));
    if (scale === 1) x = y = 0;
    transform();
  }

  function show(index) {
    current = wrap(index, count);
    const item = records[current];
    dialog.querySelector("#cert-title").textContent = item.title;
    dialog.querySelector("#cert-description").textContent =
      [item.issuer, item.date && dates.format(new Date(item.date))].filter(Boolean).join(" · ");
    dialog.querySelector(".cert-count").textContent = `${current + 1} / ${count}`;
    original.hidden = !item.source;
    if (item.source) original.href = item.source;
    else original.removeAttribute("href");
    pointers.clear();
    gesture = null;
    image?.remove();
    message.textContent = "Loading certificate…";
    zoomControls.forEach(control => { control.disabled = true; });
    const next = new Image();
    image = next;
    next.alt = item.alt;
    next.draggable = false;
    next.hidden = true;
    next.onload = () => {
      if (next !== image) return;
      message.textContent = "";
      next.hidden = false;
      zoomControls.forEach(control => { control.disabled = false; });
      zoom(1);
    };
    next.onerror = () => {
      if (next !== image) return;
      message.textContent = "This certificate image could not load.";
    };
    stage.append(next);
    zoom(1);
    next.src = item.full.path;
  }

  dialog.querySelectorAll("[data-step]").forEach(control => {
    control.hidden = count === 1;
    control.addEventListener("click", () => show(current + Number(control.dataset.step)));
  });
  zoomControls.forEach(control => {
    const step = Number(control.dataset.zoom);
    control.addEventListener("click", () => zoom(step ? scale + step * 0.5 : 1));
  });
  dialog.querySelector(".cert-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    image?.remove();
    image = null;
    pointers.clear();
    opener.focus({ preventScroll: true });
    updatePlayback();
  });
  dialog.addEventListener("keydown", event => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const key = event.key;
    if (key.startsWith("Arrow") && scale > 1 && event.target === stage) {
      if (key === "ArrowLeft") x += 52;
      if (key === "ArrowRight") x -= 52;
      if (key === "ArrowUp") y += 52;
      if (key === "ArrowDown") y -= 52;
      transform();
    } else if (key === "ArrowLeft" || key === "ArrowRight") {
      if (count > 1) show(current + (key === "ArrowLeft" ? -1 : 1));
    } else if (key === "+" || key === "=") zoom(scale + 0.5);
    else if (key === "-") zoom(scale - 0.5);
    else if (key === "0" || key === "Home") zoom(1);
    else return;
    event.preventDefault();
  });
  new ResizeObserver(transform).observe(stage);

  // A single pointer swipes at fit size or pans when zoomed. Two pointers pinch.
  function span() {
    const [a, b] = pointers.values();
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  }
  stage.addEventListener("pointerdown", event => {
    if (event.button !== 0 || pointers.size >= 2) return;
    stage.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, event);
    if (pointers.size === 2) gesture = { distance: Math.max(1, span()), scale };
    else gesture = { start: event, x, y, scale };
  });
  stage.addEventListener("pointermove", event => {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, event);
    if (pointers.size === 2) zoom(gesture.scale * span() / gesture.distance);
    else if (gesture.start && scale > 1) {
      x = gesture.x + event.clientX - gesture.start.clientX;
      y = gesture.y + event.clientY - gesture.start.clientY;
      transform();
    }
  });
  function release(event) {
    if (!pointers.delete(event.pointerId)) return;
    if (event.type === "pointerup" && gesture.start && gesture.scale === 1 && count > 1) {
      const dx = event.clientX - gesture.start.clientX;
      const dy = event.clientY - gesture.start.clientY;
      if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy)) show(current + (dx < 0 ? 1 : -1));
    }
    if (pointers.size === 1) gesture = { start: pointers.values().next().value, scale: 0, x, y };
  }
  stage.addEventListener("pointerup", release);
  stage.addEventListener("pointercancel", release);
})();
