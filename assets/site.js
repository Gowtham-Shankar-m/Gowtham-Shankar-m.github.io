(function () {
  "use strict";

  var SITE = window.SITE || {};
  var SETS = (window.ALBUMS && window.ALBUMS.sets) || [];
  var page = document.body.getAttribute("data-page");
  var params = new URLSearchParams(location.search);

  /* ---------- helpers ---------- */
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === "text") node.textContent = v;
      else if (k === "html") node.innerHTML = v;
      else if (k === "style") node.style.cssText = v;
      else node.setAttribute(k, v === true ? "" : v);
    });
    (children || []).forEach(function (c) {
      if (c) node.append(c);
    });
    return node;
  }
  function enc(path) {
    return path.split("/").map(encodeURIComponent).join("/");
  }
  function setUrl(set) { return "gallery.html?set=" + set.slug; }
  function albumUrl(set, album) { return "gallery.html?set=" + set.slug + "&album=" + album.slug; }
  function plural(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }
  function altFor(photo, album) {
    return photo.title || ("Photo from the " + album.name + " album");
  }
  function mailto(email) { return "mailto:" + email; }

  var ICONS = {
    chevron: '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1.5 3.5 5 7l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>',
    prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>',
    next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 4 8 8-8 8" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>'
  };

  var currentSet = page === "gallery" ? SETS.find(function (s) { return s.slug === params.get("set"); }) : null;
  var currentAlbum = currentSet ? currentSet.albums.find(function (a) { return a.slug === params.get("album"); }) : null;

  /* ---------- header, nav, footer ---------- */
  function renderChrome() {
    var name = SITE.name || "Portfolio";
    document.querySelectorAll("[data-site-name]").forEach(function (n) { n.textContent = name; });

    var titles = {
      home: name,
      about: "About · " + name,
      gallery: (currentAlbum ? currentAlbum.name + " · " : "") + (currentSet ? currentSet.name + " · " : "") + name
    };
    document.title = titles[page] || name;

    var nav = document.querySelector("[data-nav]");
    SETS.forEach(function (set, i) {
      var subId = "submenu-" + i;
      var isCurrent = currentSet === set;
      var link = el("a", { class: "nav-link", href: setUrl(set), text: set.name, "aria-current": isCurrent && !currentAlbum ? "page" : null });
      var toggle = el("button", {
        class: "sub-toggle", type: "button", "aria-expanded": "false", "aria-controls": subId,
        "aria-label": "Show " + set.name + " albums", html: ICONS.chevron
      });
      var sub = el("ul", { class: "submenu", id: subId }, set.albums.map(function (album) {
        return el("li", {}, [el("a", {
          href: albumUrl(set, album), text: album.name,
          "aria-current": currentAlbum === album ? "page" : null
        })]);
      }));
      var li = el("li", { class: "has-menu" }, [link, toggle, sub]);
      toggle.addEventListener("click", function () {
        var open = !li.classList.contains("open");
        closeSubmenus();
        li.classList.toggle("open", open);
        toggle.setAttribute("aria-expanded", String(open));
      });
      nav.append(li);
    });
    nav.append(el("li", {}, [el("a", {
      class: "nav-link", href: "about.html", text: "About", "aria-current": page === "about" ? "page" : null
    })]));

    document.addEventListener("click", function (e) {
      if (!e.target.closest(".has-menu")) closeSubmenus();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { closeSubmenus(); setMenu(false); }
    });

    var header = document.querySelector(".site-header");
    var menuBtn = document.querySelector(".menu-toggle");
    function setMenu(open) {
      header.classList.toggle("menu-open", open);
      menuBtn.setAttribute("aria-expanded", String(open));
      menuBtn.querySelector(".sr-only").textContent = open ? "Close menu" : "Menu";
    }
    menuBtn.addEventListener("click", function () {
      setMenu(!header.classList.contains("menu-open"));
    });
    window.matchMedia("(min-width: 761px)").addEventListener("change", function () { setMenu(false); });

    var footer = document.querySelector(".site-footer");
    var links = el("ul", {}, socialLinks().map(function (l) { return el("li", {}, [linkEl(l)]); }));
    footer.append(el("span", { text: "© " + new Date().getFullYear() + " " + name }), links);
  }

  function closeSubmenus() {
    document.querySelectorAll(".has-menu.open").forEach(function (li) {
      li.classList.remove("open");
      li.querySelector(".sub-toggle").setAttribute("aria-expanded", "false");
    });
  }

  function socialLinks() {
    var out = [];
    if (SITE.email) out.push({ label: SITE.email, kind: "Email", href: mailto(SITE.email) });
    if (SITE.phone) out.push({ label: SITE.phone, kind: "Phone", href: "tel:" + SITE.phone.replace(/[^\d+]/g, "") });
    if (SITE.instagram) out.push({ label: "Instagram", kind: "Instagram", href: SITE.instagram, external: true });
    return out;
  }
  function linkEl(l) {
    return el("a", { href: l.href, text: l.label, target: l.external ? "_blank" : null, rel: l.external ? "noopener" : null });
  }

  /* ---------- pages ---------- */
  function renderHome(main) {
    var all = [];
    SETS.forEach(function (set) {
      set.albums.forEach(function (album) {
        album.photos.forEach(function (photo, i) { all.push({ set: set, album: album, photo: photo, index: i }); });
      });
    });
    if (!all.length) {
      main.append(el("p", { class: "empty", text: "No photos yet. Add some to the photos folder and run tools/update_albums.py." }));
      return;
    }

    // A different photo on each visit (never the same one twice in a row).
    var last = null;
    try { last = localStorage.getItem("featured"); } catch (e) {}
    var pool = all.length > 1 ? all.filter(function (x) { return x.photo.src !== last; }) : all;
    var pick = pool[Math.floor(Math.random() * pool.length)];
    try { localStorage.setItem("featured", pick.photo.src); } catch (e) {}

    var img = el("img", {
      src: enc(pick.photo.src), width: pick.photo.w, height: pick.photo.h,
      alt: altFor(pick.photo, pick.album), fetchpriority: "high", decoding: "async",
      style: "background-image:url('" + enc(pick.photo.thumb) + "')"
    });
    var caption = el("figcaption", {}, [
      pick.photo.title ? el("span", { class: "title", text: pick.photo.title }) : null,
      pick.photo.title ? el("span", { class: "sep", text: "·", "aria-hidden": "true" }) : null,
      el("a", { href: albumUrl(pick.set, pick.album), text: pick.set.name + " / " + pick.album.name })
    ]);
    main.append(el("figure", { class: "feature" }, [
      el("a", { href: albumUrl(pick.set, pick.album) + "#photo=" + (pick.index + 1), "aria-label": "Open in " + pick.album.name }, [img]),
      caption
    ]));
  }

  function renderGallery(main) {
    if (!currentSet || (params.get("album") && !currentAlbum)) {
      main.append(el("div", { class: "page-head" }, [el("h1", { text: "Not found" })]),
        el("p", { class: "empty", html: 'This album doesn’t exist. <a href="index.html">Back to the home page</a>.' }));
      return;
    }
    if (!currentAlbum) return renderSet(main, currentSet);
    renderAlbum(main, currentSet, currentAlbum);
  }

  function renderSet(main, set) {
    main.append(el("div", { class: "page-head" }, [el("h1", { text: set.name })]));
    main.append(el("div", { class: "albums" }, set.albums.map(function (album) {
      var cover = album.photos[album.cover] || album.photos[0];
      return el("a", { class: "album-card", href: albumUrl(set, album) }, [
        el("div", { class: "cover" }, [el("img", {
          src: enc(cover.thumb), alt: "", loading: "lazy", decoding: "async", width: cover.w, height: cover.h
        })]),
        el("span", { class: "name", text: album.name }),
        el("span", { class: "meta", text: plural(album.photos.length, "photo") })
      ]);
    })));
  }

  function renderAlbum(main, set, album) {
    main.append(el("div", { class: "page-head" }, [
      el("p", { class: "crumb" }, [el("a", { href: setUrl(set), text: set.name })]),
      el("h1", { text: album.name }),
      el("p", { class: "count", text: plural(album.photos.length, "photo") })
    ]));

    var grid = el("div", { class: "grid" });
    album.photos.forEach(function (photo, i) {
      var img = el("img", {
        src: enc(photo.thumb), alt: altFor(photo, album), loading: "lazy", decoding: "async",
        width: photo.w, height: photo.h
      });
      img.addEventListener("load", function () { img.classList.add("loaded"); });
      if (img.complete) img.classList.add("loaded");
      var tile = el("a", { class: "tile", href: enc(photo.src), style: "--r:" + (photo.w / photo.h).toFixed(4) }, [img]);
      tile.addEventListener("click", function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        lightbox.open(album, i, false);
      });
      grid.append(tile);
    });
    main.append(grid);

    var fromHash = photoFromHash(album);
    if (fromHash !== null) lightbox.open(album, fromHash, true);
    window.addEventListener("popstate", function () {
      var n = photoFromHash(album);
      if (n === null) lightbox.hide();
      else if (!lightbox.isOpen()) lightbox.open(album, n, true);
      else lightbox.show(n);
    });
  }

  function photoFromHash(album) {
    var m = /^#photo=(\d+)$/.exec(location.hash);
    if (!m) return null;
    var n = parseInt(m[1], 10) - 1;
    return n >= 0 && n < album.photos.length ? n : null;
  }

  function renderAbout(main) {
    var paragraphs = [].concat(SITE.about || []);
    var text = el("div", { class: "about-text" }, paragraphs.map(function (p) { return el("p", { text: p }); }));
    var gear = [].concat(SITE.gear || []);
    if (gear.length) {
      text.append(el("section", { class: "about-section" }, [
        el("h2", { text: "Camera" }),
        el("ul", { class: "plain" }, gear.map(function (g) { return el("li", { text: g }); }))
      ]));
    }
    var links = socialLinks();
    if (links.length) {
      text.append(el("section", { class: "about-section" }, [
        el("h2", { text: "Contact" }),
        el("dl", { class: "contact" }, links.reduce(function (acc, l) {
          return acc.concat([el("dt", { text: l.kind }), el("dd", {}, [linkEl(l)])]);
        }, []))
      ]));
    }
    var photo = SITE.aboutPhoto ? el("div", { class: "about-photo" }, [el("img", { src: enc(SITE.aboutPhoto), alt: SITE.name || "" })]) : null;
    main.append(
      el("div", { class: "page-head" }, [el("h1", { text: "About" })]),
      el("div", { class: "about-body" + (photo ? "" : " no-photo") }, [text, photo])
    );
  }

  /* ---------- lightbox ---------- */
  var lightbox = (function () {
    var root, img, titleEl, countEl, closeBtn, prevBtn, nextBtn;
    var album = null, index = 0, pushed = false, lastFocus = null;

    function build() {
      img = el("img", { class: "lb-img", alt: "", draggable: "false" });
      prevBtn = el("button", { class: "lb-btn lb-prev", type: "button", "aria-label": "Previous photo", html: ICONS.prev });
      nextBtn = el("button", { class: "lb-btn lb-next", type: "button", "aria-label": "Next photo", html: ICONS.next });
      closeBtn = el("button", { class: "lb-btn lb-close", type: "button", "aria-label": "Close", html: ICONS.close });
      titleEl = el("span", { class: "lb-title" });
      countEl = el("span", { class: "lb-count" });
      var stage = el("div", { class: "lb-stage" }, [img, prevBtn, nextBtn]);
      root = el("div", { class: "lightbox", role: "dialog", "aria-modal": "true", "aria-label": "Photo viewer", hidden: true }, [
        stage, el("div", { class: "lb-meta", "aria-live": "polite" }, [titleEl, countEl]), closeBtn
      ]);
      document.body.append(root);

      prevBtn.addEventListener("click", function () { step(-1); });
      nextBtn.addEventListener("click", function () { step(1); });
      closeBtn.addEventListener("click", requestClose);
      stage.addEventListener("click", function (e) { if (e.target === stage) requestClose(); });

      document.addEventListener("keydown", function (e) {
        if (!isOpen()) return;
        if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
        else if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
        else if (e.key === "Escape") { e.preventDefault(); requestClose(); }
        else if (e.key === "Tab") {
          var f = [closeBtn, prevBtn, nextBtn];
          var at = f.indexOf(document.activeElement);
          e.preventDefault();
          f[(at + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
        }
      });

      // Swipe left/right to change photo, swipe down to close.
      var sx = 0, sy = 0, tracking = false;
      stage.addEventListener("touchstart", function (e) {
        if (e.touches.length !== 1) { tracking = false; return; }
        tracking = true; sx = e.touches[0].clientX; sy = e.touches[0].clientY;
      }, { passive: true });
      stage.addEventListener("touchend", function (e) {
        if (!tracking) return;
        tracking = false;
        var dx = e.changedTouches[0].clientX - sx;
        var dy = e.changedTouches[0].clientY - sy;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) step(dx < 0 ? 1 : -1);
        else if (dy > 90 && Math.abs(dy) > Math.abs(dx) * 1.5) requestClose();
      }, { passive: true });
    }

    function isOpen() { return root && !root.hidden; }

    function open(a, i, fromHash) {
      if (!root) build();
      album = a;
      lastFocus = document.activeElement;
      root.hidden = false;
      document.documentElement.classList.add("lb-open");
      show(i);
      if (fromHash) { pushed = false; history.replaceState({ lb: true }, "", "#photo=" + (index + 1)); }
      else { pushed = true; history.pushState({ lb: true }, "", "#photo=" + (index + 1)); }
      closeBtn.focus({ preventScroll: true });
    }

    function show(i) {
      var n = album.photos.length;
      index = (i + n) % n;
      var p = album.photos[index];
      img.removeAttribute("src");
      img.width = p.w; img.height = p.h;
      img.style.backgroundImage = "url('" + enc(p.thumb) + "')";
      img.src = enc(p.src);
      img.alt = altFor(p, album);
      titleEl.textContent = p.title || album.name;
      countEl.textContent = (index + 1) + " / " + n;
      prevBtn.hidden = nextBtn.hidden = n < 2;
      [index + 1, index - 1].forEach(function (j) {   // preload neighbours
        var q = album.photos[(j + n) % n];
        if (q) new Image().src = enc(q.src);
      });
    }

    function step(d) {
      show(index + d);
      history.replaceState({ lb: true }, "", "#photo=" + (index + 1));
    }

    function requestClose() {
      if (pushed) history.back();          // popstate then hides it
      else { history.replaceState(null, "", location.pathname + location.search); hide(); }
    }

    function hide() {
      if (!isOpen()) return;
      root.hidden = true;
      pushed = false;
      document.documentElement.classList.remove("lb-open");
      var target = document.querySelectorAll(".grid .tile")[index] || lastFocus;
      if (target && target.focus) target.focus();
    }

    return { open: open, show: show, hide: hide, isOpen: isOpen };
  })();

  /* ---------- boot ---------- */
  renderChrome();
  var main = document.getElementById("main");
  if (page === "home") renderHome(main);
  else if (page === "gallery") renderGallery(main);
  else if (page === "about") renderAbout(main);
})();
