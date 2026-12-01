/**
 * Runs an interactive (scripted) design in the preview without giving it any
 * reach into the app.
 *
 * Isolation, each layer enough on its own:
 * 1. `sandbox="allow-scripts allow-forms"` and never `allow-same-origin`: the
 *    design runs in an opaque (`null`) origin. It cannot read this page's DOM,
 *    cookies, storage or tokens, navigate the top page, open popups or show
 *    alert/confirm/prompt.
 * 2. A Content-Security-Policy `<meta>` is the first thing in `<head>`: no
 *    network at all (fetch, XHR, WebSocket, beacons), no form submission, no
 *    frames, no eval; only inline script/style, Google Fonts, data/blob images.
 * 3. The API only accepts the app's own origin (CORS), so a `null` origin is
 *    refused even if a request got out.
 *
 * Comment mode needs the design's DOM, which this page can no longer touch.
 * A small picker script is injected *before* the design's own script and talks
 * to this page over a private `MessageChannel` port: the page hands the port
 * over once, the picker takes it and stops the event there, so the design's
 * code never sees it. In comment mode the picker swallows clicks in the
 * capture phase (the design's handlers never fire) and reports the element.
 * Messages from the frame are validated here; the worst a hostile design can
 * do is send a made-up pin.
 */

import type { PickedElement, PinAnchor } from "./versions";

/** Sandbox flags of the live preview. Never add `allow-same-origin`. */
export const DESIGN_FRAME_SANDBOX = "allow-scripts allow-forms";

export const DESIGN_FRAME_CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com data:",
  "img-src data: blob:",
  "media-src data: blob:",
  "connect-src 'none'",
  "form-action 'none'",
  "frame-src 'none'",
  "child-src 'none'",
  "worker-src 'none'",
  "object-src 'none'",
  "manifest-src 'none'",
].join("; ");

const INIT = "cyc-frame:init";
/** Element HTML sent to the model is cut at this length (as html-components does). */
const MAX_ELEMENT_HTML = 1500;

/**
 * Picker, as plain ES2017 source: it runs inside the design's realm, so it
 * keeps its own references to the built-ins it needs before the design's
 * script can patch them. Must never contain a closing script tag.
 */
export const PICKER_SCRIPT = `(function () {
  "use strict";
  var w = window, d = document;
  var apply = Reflect.apply;
  var on = EventTarget.prototype.addEventListener;
  var post = MessagePort.prototype.postMessage;
  var rectOf = Element.prototype.getBoundingClientRect;
  var query = Document.prototype.querySelector;
  var raf = w.requestAnimationFrame;
  var MO = w.MutationObserver;
  var stringify = JSON.stringify;
  var port = null;
  var comment = false;
  var anchors = [];
  var queued = false;
  var lastPositions = "";
  var hoverTarget = null;
  var hoverQueued = false;
  var cursor = null;
  var MAX = ${MAX_ELEMENT_HTML};

  function listen(target, type, fn, opts) { apply(on, target, [type, fn, opts]); }
  function send(msg) { if (port) { try { apply(post, port, [msg]); } catch (e) {} } }
  function frame(fn) { apply(raf, w, [fn]); }
  function box(el) {
    var r = apply(rectOf, el, []);
    return { x: r.left, y: r.top, width: r.width, height: r.height };
  }
  function isContent(el) {
    return !!el && el.nodeType === 1 && el !== d.body && el !== d.documentElement;
  }

  function kindOf(el) { return rawKind(el).slice(0, 64); }
  function rawKind(el) {
    var slot = el.getAttribute("data-slot");
    if (slot) return slot;
    var mui = (el.getAttribute("class") || "").match(/\\bMui([A-Za-z]+)-root\\b/);
    if (mui) return mui[1].replace(/([a-z])([A-Z])/g, "$1-$2").toLowerCase();
    var tag = el.tagName.toLowerCase();
    var role = el.getAttribute("role");
    if (role) return role;
    if (/^h[1-6]$/.test(tag)) return "heading";
    if (tag === "a") return "link";
    if (tag === "img") return "image";
    if (tag === "ul" || tag === "ol") return "list";
    return tag;
  }
  function spacedText(el) {
    var parts = [];
    var walker = d.createTreeWalker(el, 4);
    for (var node = walker.nextNode(); node; node = walker.nextNode()) {
      var text = (node.textContent || "").trim();
      if (text) parts.push(text);
    }
    return parts.join(" ");
  }
  function nameOf(el) {
    var heading = el.matches("h1, h2, h3, h4, h5, h6") ? null : el.querySelector("h1, h2, h3, h4, h5, h6, strong");
    var label = el.getAttribute("aria-label") || el.getAttribute("alt") || el.getAttribute("placeholder") ||
      (el.children.length > 3 && heading ? spacedText(heading) : "") || spacedText(el) || "";
    var text = label.replace(/\\s+/g, " ").trim();
    if (!text) return kindOf(el);
    return text.length > 32 ? text.slice(0, 31) + "\\u2026" : text;
  }
  function originalHtml(el) {
    var clone = el.cloneNode(true);
    var links = [clone].concat(Array.prototype.slice.call(clone.querySelectorAll("[data-href]")));
    for (var i = 0; i < links.length; i++) {
      var href = links[i].getAttribute("data-href");
      if (href !== null) { links[i].setAttribute("href", href); links[i].removeAttribute("data-href"); }
    }
    var html = clone.outerHTML;
    return html.length > MAX ? html.slice(0, MAX) + "\\u2026" : html;
  }
  function pathOf(el) {
    var parts = [];
    for (var node = el; node && node.tagName !== "BODY"; node = node.parentElement) {
      var index = 1;
      for (var sib = node.previousElementSibling; sib; sib = sib.previousElementSibling) {
        if (sib.tagName === node.tagName) index += 1;
      }
      parts.unshift(node.tagName.toLowerCase() + ":nth-of-type(" + index + ")");
    }
    return ["body"].concat(parts).join(" > ");
  }

  function measure() {
    queued = false;
    var out = {};
    for (var i = 0; i < anchors.length; i++) {
      var a = anchors[i];
      var el = null;
      try { el = apply(query, d, [a.path]); } catch (e) { el = null; }
      if (!el) continue;
      var r = box(el);
      if (r.width === 0 && r.height === 0) continue;
      out[a.id] = { x: r.x + a.x * r.width, y: r.y + a.y * r.height, rect: r };
    }
    var key = stringify(out);
    if (key === lastPositions) return;
    lastPositions = key;
    send({ type: "positions", positions: out });
  }
  function schedule() {
    if (queued || !port) return;
    queued = true;
    frame(measure);
  }

  function sendHover() {
    hoverQueued = false;
    if (!comment || !isContent(hoverTarget)) { send({ type: "hover", hover: null }); return; }
    send({ type: "hover", hover: { kind: kindOf(hoverTarget), rect: box(hoverTarget) } });
  }

  function setComment(next) {
    comment = next;
    if (next && !cursor) {
      cursor = d.createElement("style");
      cursor.textContent = "*, *::before, *::after { cursor: crosshair !important; }";
      (d.head || d.documentElement).appendChild(cursor);
    } else if (!next && cursor) {
      cursor.remove();
      cursor = null;
    }
    if (!next) { hoverTarget = null; send({ type: "hover", hover: null }); }
  }

  function onParent(e) {
    var m = e.data;
    if (!m || typeof m !== "object") return;
    if (m.type === "mode") setComment(m.comment === true);
    else if (m.type === "anchors" && Array.isArray(m.anchors)) { anchors = m.anchors; lastPositions = ""; schedule(); }
    else if (m.type === "ping") send({ type: "pong", n: m.n });
  }

  // The port is handed over once by the parent; the design never sees it.
  listen(w, "message", function (e) {
    var m = e.data;
    if (!m || m.type !== "${INIT}") return;
    e.stopImmediatePropagation();
    if (port || e.source !== w.parent || !e.ports || !e.ports[0]) return;
    port = e.ports[0];
    port.onmessage = onParent;
    send({ type: "ready" });
  }, true);

  // Comment mode: the design does not react; the click becomes a pin.
  var blocked = ["click", "dblclick", "auxclick", "contextmenu", "mousedown", "mouseup",
    "pointerdown", "pointerup", "touchstart", "touchend", "submit"];
  for (var i = 0; i < blocked.length; i++) {
    listen(w, blocked[i], function (e) {
      if (e.type === "pointerdown") send({ type: "pointerdown" });
      if (!comment) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.type !== "click") return;
      var el = e.target;
      if (!isContent(el)) return;
      var r = box(el);
      var clamp = function (n) { return Math.min(1, Math.max(0, n)); };
      hoverTarget = null;
      send({ type: "hover", hover: null });
      send({
        type: "pick",
        element: { kind: kindOf(el), name: nameOf(el), html: originalHtml(el) },
        anchor: {
          path: pathOf(el),
          x: r.width > 0 ? clamp((e.clientX - r.x) / r.width) : 0.5,
          y: r.height > 0 ? clamp((e.clientY - r.y) / r.height) : 0.5
        }
      });
    }, { capture: true, passive: false });
  }

  listen(w, "mousemove", function (e) {
    if (!comment) return;
    hoverTarget = e.target;
    if (!hoverQueued) { hoverQueued = true; frame(sendHover); }
  }, true);
  listen(d, "mouseout", function (e) {
    if (comment && !e.relatedTarget) { hoverTarget = null; send({ type: "hover", hover: null }); }
  }, true);

  // Pins follow their elements through scroll, resize, view changes and animation.
  listen(w, "scroll", schedule, { capture: true, passive: true });
  listen(w, "resize", schedule);
  listen(w, "transitionend", schedule, true);
  listen(w, "animationend", schedule, true);
  new MO(schedule).observe(d.documentElement, { subtree: true, childList: true, attributes: true });
})();`;

/** Puts the CSP and the picker in front of everything else in the design's `<head>`. */
export function injectFrameGuards(doc: Document): void {
  doc.querySelectorAll("meta[http-equiv]").forEach((meta) => meta.remove());
  const csp = doc.createElement("meta");
  csp.setAttribute("http-equiv", "Content-Security-Policy");
  csp.setAttribute("content", DESIGN_FRAME_CSP);
  const picker = doc.createElement("script");
  picker.textContent = PICKER_SCRIPT;
  doc.head.prepend(csp, picker);
}

/* ------------------------------------------------------------------ */
/* Messages from the frame, validated                                  */
/* ------------------------------------------------------------------ */

export interface FrameRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FramePosition {
  x: number;
  y: number;
  rect: FrameRect;
}

export type FrameMessage =
  | { type: "ready" }
  | { type: "pointerdown" }
  | { type: "pong"; n: number }
  | { type: "hover"; hover: { kind: string; rect: FrameRect } | null }
  | { type: "pick"; element: PickedElement; anchor: PinAnchor }
  | { type: "positions"; positions: Record<string, FramePosition> };

const MAX_POSITIONS = 500;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isStr = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max;
const unit = (v: unknown): v is number => isNum(v) && v >= 0 && v <= 1;

function toRect(v: unknown): FrameRect | null {
  if (!isRecord(v)) return null;
  const { x, y, width, height } = v;
  return isNum(x) && isNum(y) && isNum(width) && isNum(height) ? { x, y, width, height } : null;
}

/** The frame is untrusted: anything not exactly shaped like a known message is dropped. */
export function parseFrameMessage(data: unknown): FrameMessage | null {
  if (!isRecord(data)) return null;
  switch (data.type) {
    case "ready":
    case "pointerdown":
      return { type: data.type };
    case "pong":
      return isNum(data.n) ? { type: "pong", n: data.n } : null;
    case "hover": {
      if (data.hover === null) return { type: "hover", hover: null };
      if (!isRecord(data.hover) || !isStr(data.hover.kind, 64)) return null;
      const rect = toRect(data.hover.rect);
      return rect ? { type: "hover", hover: { kind: data.hover.kind, rect } } : null;
    }
    case "pick": {
      const { element, anchor } = data;
      if (!isRecord(element) || !isRecord(anchor)) return null;
      if (!isStr(element.kind, 64) || !isStr(element.name, 64) || !isStr(element.html, MAX_ELEMENT_HTML + 1)) return null;
      if (!isStr(anchor.path, 2000) || !anchor.path.startsWith("body") || !unit(anchor.x) || !unit(anchor.y)) return null;
      return {
        type: "pick",
        element: { kind: element.kind, name: element.name, html: element.html },
        anchor: { path: anchor.path, x: anchor.x, y: anchor.y },
      };
    }
    case "positions": {
      if (!isRecord(data.positions)) return null;
      const entries = Object.entries(data.positions);
      if (entries.length > MAX_POSITIONS) return null;
      const positions: Record<string, FramePosition> = {};
      for (const [id, value] of entries) {
        if (!isRecord(value) || !isNum(value.x) || !isNum(value.y)) continue;
        const rect = toRect(value.rect);
        if (rect) positions[id] = { x: value.x, y: value.y, rect };
      }
      return { type: "positions", positions };
    }
    default:
      return null;
  }
}

/* ------------------------------------------------------------------ */
/* Connection                                                          */
/* ------------------------------------------------------------------ */

export interface FrameAnchor extends PinAnchor {
  id: string;
}

export interface DesignFrameConnection {
  setComment: (on: boolean) => void;
  setAnchors: (anchors: FrameAnchor[]) => void;
  close: () => void;
}

/** No answer to a ping for this long: the design is stuck (an endless loop). */
const STALL_MS = 6000;
const PING_MS = 2000;

/**
 * Hands the picker its port. Call once per document, from the iframe's first
 * `load`: a later load means the design navigated its frame away, and that
 * page must not get a port.
 */
export function connectDesignFrame(
  frame: HTMLIFrameElement,
  onMessage: (message: FrameMessage) => void,
  onStall: (stalled: boolean) => void
): DesignFrameConnection | null {
  const target = frame.contentWindow;
  if (!target) return null;
  const channel = new MessageChannel();
  const port = channel.port1;
  let lastPong = Date.now();
  let stalled = false;
  let pingN = 0;

  port.onmessage = (event) => {
    const message = parseFrameMessage(event.data);
    if (!message) return;
    if (message.type === "pong" || message.type === "ready") {
      lastPong = Date.now();
      if (stalled) {
        stalled = false;
        onStall(false);
      }
      if (message.type === "pong") return;
    }
    onMessage(message);
  };
  // The frame's origin is opaque ("null"), so "*" is the only target that
  // reaches it; nothing secret is sent, only an empty init and the port.
  target.postMessage({ type: INIT }, "*", [channel.port2]);

  const timer = window.setInterval(() => {
    port.postMessage({ type: "ping", n: ++pingN });
    if (!stalled && Date.now() - lastPong > STALL_MS) {
      stalled = true;
      onStall(true);
    }
  }, PING_MS);

  return {
    setComment: (on) => port.postMessage({ type: "mode", comment: on }),
    setAnchors: (anchors) =>
      port.postMessage({
        type: "anchors",
        anchors: anchors.map(({ id, path, x, y }) => ({ id, path, x, y })),
      }),
    close: () => {
      window.clearInterval(timer);
      port.close();
    },
  };
}
