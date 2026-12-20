/*
 * Enki prototype feedback overlay — drop-in, framework-agnostic.
 *
 * Purpose: let a UI/UX expert leave contextual comments directly on a running
 * web prototype, then hand every comment back to the agent in one file — so
 * feedback never depends on prose like "third button, bottom row, move it right".
 *
 * How to wire it in:
 *   - Reference this file in place from the skill directory — do not copy its
 *     contents into the prototype. A single-file HTML prototype points a
 *     <script src> at it; a bundled prototype imports it. Referencing it means
 *     iterating on the feedback layer never requires regenerating the prototype.
 *   - Set the current review round before it loads, e.g.
 *       <script>window.ENKI_PROTO_ROUND = 2;</script>
 *     Defaults to 1 when unset.
 *
 * The chrome:
 *   A thin strip is docked at the bottom of the screen and the page is padded up
 *   so nothing hides behind it. The strip holds, left to right:
 *     - an "Enki UI prototype" label,
 *     - the view switcher (see routing, below),
 *     - Annotate toggle, Comments (N), and Complete review.
 *
 * Routing (multi-view prototypes):
 *   Register the prototype's views so switching lives inside the strip, not mixed
 *   into the app's own UI:
 *       window.EnkiProto.setRoutes(
 *         [ { id: "view:home", label: "Home" }, { id: "view:checkout", label: "Checkout" } ],
 *         { onNavigate: (id) => router.go(id), initial: "view:home" }
 *       );
 *   onNavigate wires to whatever the prototype uses (a real router, or show/hide).
 *   The selected route becomes the "view" recorded on new comments, and the eye
 *   button on a comment navigates back to it.
 *
 * data-proto-id contract:
 *   - Every reviewable component carries a stable, human-legible id:
 *       <button data-proto-id="checkout/pay-button">Pay</button>
 *   - Keep the SAME id for the SAME component across iterations, so round-N
 *     feedback maps cleanly onto round-N+1.
 *   - A view id may double as a component id on its container element; when no
 *     route is registered, the nearest ancestor id prefixed "view:" is recorded.
 *
 * Feedback file schema (downloaded by "Complete review"):
 *   filename: enki-prototype-feedback-round-<N>.json
 *   contents: array of entries, each:
 *     {
 *       "protoId":   "checkout/pay-button",   // the annotated component
 *       "view":      "view:checkout",         // active route or nearest view, or null
 *       "comment":   "Move this to the right, align with the total.",
 *       "timestamp": "2026-01-01T12:00:00.000Z"
 *     }
 *
 * The prototype behaves normally until the expert turns on Annotate mode from the
 * strip; then clicking a component captures a comment instead of triggering it.
 */
(() => {
  const ROUND = window.ENKI_PROTO_ROUND || 1;
  const ATTR = "data-proto-id";
  const VIEW_PREFIX = "view:";
  const BAR_H = 44;

  const comments = [];
  let annotating = false;
  let onNavigate = null;
  let currentView = null;

  let routeSelect;
  let countBtn;
  let panel;

  const esc = (v) => (window.CSS?.escape ? CSS.escape(v) : v);
  const findEl = (protoId) => document.querySelector(`[${ATTR}="${esc(protoId)}"]`);

  const nearestView = (el) => {
    for (let n = el; n; n = n.parentElement) {
      const id = n.getAttribute?.(ATTR);
      if (id && id.indexOf(VIEW_PREFIX) === 0) return id;
    }
    return null;
  };

  const annotatable = (el) => {
    for (let n = el; n; n = n.parentElement) {
      if (n.getAttribute?.(ATTR)) return n;
    }
    return null;
  };

  const flash = (el) => {
    if (!el) return;
    el.classList.add("enki-flash");
    setTimeout(() => el.classList.remove("enki-flash"), 1400);
  };

  // Navigate (if routed) then scroll to and highlight a component, retrying while
  // the target route renders asynchronously.
  const locate = (protoId, view) => {
    if (view && view !== currentView) navigate(view);
    let tries = 0;
    const tick = () => {
      const el = findEl(protoId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        flash(el);
      } else if (tries++ < 12) {
        setTimeout(tick, 60);
      }
    };
    tick();
  };

  const style = () => {
    const css = document.createElement("style");
    css.textContent =
      `body{padding-bottom:${BAR_H}px!important}` +
      `[${ATTR}]{scroll-margin:${BAR_H + 8}px}` +
      `.enki-annotating [${ATTR}]:hover{outline:2px dashed #d33;outline-offset:2px;cursor:crosshair}` +
      ".enki-flash{outline:3px solid #d33!important;outline-offset:2px;transition:outline .2s}" +
      ".enki-ui{font:13px/1.4 system-ui,sans-serif;box-sizing:border-box}" +
      ".enki-ui *{box-sizing:border-box}" +
      `.enki-bar{position:fixed;left:0;right:0;bottom:0;height:${BAR_H}px;z-index:2147483647;` +
      "display:flex;align-items:center;gap:10px;padding:0 12px;background:#111;color:#fff;border-top:1px solid #333}" +
      ".enki-bar .enki-brand{font-weight:600;letter-spacing:.02em}" +
      ".enki-bar .enki-spacer{flex:1}" +
      ".enki-bar select,.enki-bar button{font:inherit;color:#fff;background:#333;border:1px solid #444;border-radius:6px;padding:6px 10px;cursor:pointer}" +
      ".enki-bar button.on{background:#d33;border-color:#d33}" +
      `.enki-panel{position:fixed;right:12px;bottom:${BAR_H + 8}px;width:360px;max-height:50vh;z-index:2147483647;` +
      "display:none;flex-direction:column;background:#1a1a1a;color:#fff;border:1px solid #333;border-radius:10px;overflow:hidden;box-shadow:0 8px 28px rgba(0,0,0,.4)}" +
      ".enki-panel.open{display:flex}" +
      ".enki-panel .enki-list{overflow:auto;padding:8px}" +
      ".enki-panel .enki-empty{padding:16px;opacity:.6;text-align:center}" +
      ".enki-row{border:1px solid #333;border-radius:8px;padding:8px;margin-bottom:8px}" +
      ".enki-row .enki-meta{font-size:11px;opacity:.7;margin-bottom:6px;word-break:break-all}" +
      ".enki-row textarea{width:100%;min-height:44px;resize:vertical;background:#111;color:#fff;border:1px solid #444;border-radius:6px;padding:6px;font:inherit}" +
      ".enki-row .enki-actions{display:flex;justify-content:flex-end;gap:6px;margin-top:6px}" +
      ".enki-row .enki-actions button{background:#333;border:1px solid #444;border-radius:6px;color:#fff;cursor:pointer;padding:4px 8px}";
    document.head.appendChild(css);
  };

  const updateCount = () => {
    if (countBtn) countBtn.textContent = `Comments (${comments.length})`;
  };

  const renderPanel = () => {
    const list = panel.querySelector(".enki-list");
    list.textContent = "";
    if (!comments.length) {
      const empty = document.createElement("div");
      empty.className = "enki-empty";
      empty.textContent = "No comments yet. Turn on Annotate, then click a component.";
      list.appendChild(empty);
      return;
    }
    comments.forEach((c, i) => {
      const row = document.createElement("div");
      row.className = "enki-row";

      const meta = document.createElement("div");
      meta.className = "enki-meta";
      meta.textContent = c.view ? `${c.view} — ${c.protoId}` : c.protoId;

      const ta = document.createElement("textarea");
      ta.value = c.comment;
      ta.addEventListener("input", () => {
        c.comment = ta.value;
      });

      const actions = document.createElement("div");
      actions.className = "enki-actions";

      const eye = document.createElement("button");
      eye.textContent = "👁 Locate";
      eye.title = "Go to this component and highlight it";
      eye.addEventListener("click", () => locate(c.protoId, c.view));

      const del = document.createElement("button");
      del.textContent = "🗑 Delete";
      del.addEventListener("click", () => {
        comments.splice(i, 1);
        updateCount();
        renderPanel();
      });

      actions.append(eye, del);
      row.append(meta, ta, actions);
      list.appendChild(row);
    });
  };

  const capture = (target) => {
    const el = annotatable(target);
    if (!el) return;
    const protoId = el.getAttribute(ATTR);
    flash(el);
    const comment = window.prompt(`Comment on ${protoId}:`);
    if (comment == null || comment.trim() === "") return;
    comments.push({
      protoId,
      view: currentView ?? nearestView(el),
      comment: comment.trim(),
      timestamp: new Date().toISOString(),
    });
    updateCount();
    renderPanel();
  };

  const download = () => {
    if (!comments.length) {
      window.alert("No comments captured yet.");
      return;
    }
    const blob = new Blob([JSON.stringify(comments, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `enki-prototype-feedback-round-${ROUND}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // Routing API exposed to the prototyping agent.
  const navigate = (id) => {
    currentView = id;
    if (routeSelect && routeSelect.value !== id) routeSelect.value = id;
    onNavigate?.(id);
  };

  const setRoutes = (routes = [], opts = {}) => {
    onNavigate = opts.onNavigate ?? onNavigate;
    routeSelect.textContent = "";
    routeSelect.style.display = routes.length ? "" : "none";
    for (const r of routes) {
      const o = document.createElement("option");
      o.value = r.id;
      o.textContent = r.label ?? r.id;
      routeSelect.appendChild(o);
    }
    const initial = opts.initial ?? routes[0]?.id ?? null;
    if (initial) navigate(initial);
  };

  const chrome = () => {
    const bar = document.createElement("div");
    bar.className = "enki-ui enki-bar";

    const brand = document.createElement("span");
    brand.className = "enki-brand";
    brand.textContent = "Enki UI prototype";

    routeSelect = document.createElement("select");
    routeSelect.style.display = "none";
    routeSelect.addEventListener("change", () => navigate(routeSelect.value));

    const spacer = document.createElement("span");
    spacer.className = "enki-spacer";

    const toggle = document.createElement("button");
    toggle.textContent = "Annotate";
    toggle.addEventListener("click", () => {
      annotating = !annotating;
      toggle.classList.toggle("on", annotating);
      document.documentElement.classList.toggle("enki-annotating", annotating);
    });

    countBtn = document.createElement("button");
    countBtn.addEventListener("click", () => {
      panel.classList.toggle("open");
      if (panel.classList.contains("open")) renderPanel();
    });

    const done = document.createElement("button");
    done.textContent = "Complete review";
    done.addEventListener("click", download);

    bar.append(brand, routeSelect, spacer, toggle, countBtn, done);

    panel = document.createElement("div");
    panel.className = "enki-ui enki-panel";
    const list = document.createElement("div");
    list.className = "enki-list";
    panel.appendChild(list);

    document.body.append(bar, panel);
    updateCount();
  };

  document.addEventListener(
    "click",
    (e) => {
      if (!annotating) return;
      if (e.target.closest(".enki-ui")) return;
      e.preventDefault();
      e.stopPropagation();
      capture(e.target);
    },
    true,
  );

  const init = () => {
    style();
    chrome();
    window.EnkiProto = { setRoutes, navigate, getCurrentView: () => currentView };
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
