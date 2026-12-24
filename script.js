/* ================= WHATSAPP FORM SUBMISSION ================= */
const contactForm = document.getElementById("contactForm");
if (contactForm) {
    contactForm.addEventListener("submit", function (e) {
        e.preventDefault();
        const myWhatsAppNumber = "923008285784";

        const name = document.getElementById("name").value.trim();
        const email = document.getElementById("email").value.trim();
        const industry = document.getElementById("industrySelect")?.value || "Not Specified";
        const country = document.getElementById("countrySelect")?.value || "Not Specified";
        const service = document.getElementById("serviceSelect").value;
        const message = document.getElementById("message").value.trim();

        const whatsappText =
            `*New Inquiry - To Easy Solution*%0A%0A` +
            `*Name:* ${encodeURIComponent(name)}%0A` +
            `*Email:* ${encodeURIComponent(email)}%0A` +
            `*Industry:* ${encodeURIComponent(industry)}%0A` +
            `*Country:* ${encodeURIComponent(country)}%0A` +
            `*Service:* ${encodeURIComponent(service)}%0A` +
            `*Details:* ${encodeURIComponent(message)}`;

        const whatsappURL = `https://wa.me/${myWhatsAppNumber}?text=${whatsappText}`;
        window.open(whatsappURL, "_blank", "noopener,noreferrer");

        const formResponse = document.getElementById("formResponse");
        if (formResponse) {
            formResponse.textContent = `Redirecting to WhatsApp to send your inquiry for ${service}...`;
        }
        e.target.reset();
    });
}

<script>
  (() => {
    const wrap = document.getElementById("tesNavWrap");
    if (!wrap) return;

    const links = Array.from(wrap.querySelectorAll(".tes-nav-link"));
    const scrollBox = document.getElementById("tesLinksScroll");
    const pill = document.getElementById("tesActivePill");
    const searchBtn = document.getElementById("tesSearchBtn");
    const searchDrop = document.getElementById("tesSearchDrop");
    const searchInput = document.getElementById("tesSearchInput");
    const searchClear = document.getElementById("tesSearchClear");
    const searchStatus = document.getElementById("tesSearchStatus");
    const searchResults = document.getElementById("tesSearchResults");

    /* Position sliding orange + RGB pill over the active nav link */
    function movePill(target, instant = false) {
      if (!target) return;
      if (instant) pill.style.transition = "none";
      pill.style.width = `${target.offsetWidth}px`;
      pill.style.height = `${target.offsetHeight}px`;
      pill.style.transform = `translate3d(${target.offsetLeft}px, ${target.offsetTop}px, 0)`;
      pill.classList.add("is-ready");
      if (instant) {
        void pill.offsetWidth;
        pill.style.transition = "";
      }
      if (scrollBox.scrollWidth > scrollBox.clientWidth) {
        const left = target.offsetLeft - (scrollBox.clientWidth - target.offsetWidth) / 2;
        scrollBox.scrollTo({ left: Math.max(0, left), behavior: instant ? "auto" : "smooth" });
      }
    }

    /* Detect which of the 7 pages is currently open */
    function detectActiveLink() {
      const cleanPath = location.pathname.toLowerCase().replace(/\/+$/, "");
      const segment = cleanPath.split("/").pop().replace(/\.html?$/, "");
      if (!segment || segment === "index") return links[0];

      return (
        links.find((a) => {
          const keys = (a.dataset.match || "").split(",").map((k) => k.trim());
          return keys.includes(segment);
        }) || links[0]
      );
    }

    let activeLink = detectActiveLink();
    function applyActive(link, instant = false) {
      activeLink = link;
      links.forEach((a) => {
        const on = a === link;
        a.classList.toggle("is-active", on);
        if (on) a.setAttribute("aria-current", "page");
        else a.removeAttribute("aria-current");
      });
      movePill(link, instant);
    }

    applyActive(activeLink, true);
    window.addEventListener("load", () => movePill(activeLink, true));
    window.addEventListener("resize", () => movePill(activeLink, true));
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => movePill(activeLink, true));
    }

    links.forEach((link) => {
      link.addEventListener("click", () => applyActive(link, false));
    });

    /* Free-text Search across current page + all other 6 pages */
    const siteIndex = new Map();
    let indexLoaded = false;

    function extractCleanText(docRoot) {
      const clone = docRoot.cloneNode(true);
      clone.querySelectorAll(".tes-nav-wrap, script, style, noscript, svg").forEach((n) => n.remove());
      return (clone.textContent || "").replace(/\s+/g, " ").trim();
    }

    function indexCurrentPage() {
      const key = activeLink.getAttribute("href") || "index.html";
      siteIndex.set(key, {
        title: activeLink.textContent.trim(),
        href: key,
        isCurrent: true,
        text: extractCleanText(document.body),
      });
    }

    async function loadOtherPages() {
      if (indexLoaded) return;
      indexLoaded = true;
      indexCurrentPage();

      await Promise.all(
        links.map(async (a) => {
          const href = a.getAttribute("href") || "";
          if (!href || href.startsWith("#") || siteIndex.has(href)) return;
          try {
            const res = await fetch(href, { cache: "no-cache" });
            if (!res.ok) return;
            const html = await res.text();
            const parsed = new DOMParser().parseFromString(html, "text/html");
            const body = parsed.body;
            if (!body) return;
            siteIndex.set(href, {
              title: a.textContent.trim(),
              href,
              isCurrent: false,
              text: extractCleanText(body),
            });
          } catch {
            /* Falls back cleanly when testing offline via file:// */
          }
        })
      );

      if (!searchDrop.hidden && searchInput.value.trim()) {
        runSearch(searchInput.value);
      }
    }

    function escapeRegex(s) {
      return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }

    function appendHighlighted(parent, text, terms) {
      if (!terms.length) {
        parent.appendChild(document.createTextNode(text));
        return;
      }
      const pattern = new RegExp(`(${terms.map(escapeRegex).join("|")})`, "gi");
      const parts = text.split(pattern);
      for (const part of parts) {
        if (!part) continue;
        if (terms.some((t) => part.toLowerCase() === t)) {
          const mark = document.createElement("mark");
          mark.textContent = part;
          parent.appendChild(mark);
        } else {
          parent.appendChild(document.createTextNode(part));
        }
      }
    }

    function highlightOnCurrentPage(query) {
      const q = query.trim().toLowerCase();
      if (!q) return false;
      const candidates = document.querySelectorAll("main h1, main h2, main h3, main p, main li, h1, h2, h3, p, li");
      for (const node of candidates) {
        if (wrap.contains(node)) continue;
        if ((node.textContent || "").toLowerCase().includes(q)) {
          node.scrollIntoView({ behavior: "smooth", block: "center" });
          node.classList.add("tes-search-hit");
          setTimeout(() => node.classList.remove("tes-search-hit"), 2200);
          return true;
        }
      }
      return false;
    }

    function runSearch(rawQuery) {
      const q = rawQuery.trim();
      searchResults.innerHTML = "";

      if (!q) {
        searchStatus.textContent = "Type any word — searches live text across all 7 pages.";
        return;
      }

      const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
      const hits = [];

      siteIndex.forEach((entry) => {
        const hay = `${entry.title} ${entry.text}`.toLowerCase();
        if (!terms.every((t) => hay.includes(t))) return;

        const firstPos = entry.text.toLowerCase().indexOf(terms[0]);
        let snippet = "";
        if (firstPos >= 0) {
          const start = Math.max(0, firstPos - 45);
          const end = Math.min(entry.text.length, firstPos + q.length + 95);
          snippet = (start > 0 ? "…" : "") + entry.text.slice(start, end) + (end < entry.text.length ? "…" : "");
        } else {
          snippet = entry.text.slice(0, 120) + (entry.text.length > 120 ? "…" : "");
        }

        hits.push({ ...entry, snippet });
      });

      hits.sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent));

      if (!hits.length) {
        searchStatus.textContent = `No matches found for "${q}".`;
        return;
      }

      searchStatus.textContent = `${hits.length} page${hits.length === 1 ? "" : "s"} matched "${q}"`;
      for (const hit of hits) {
        const li = document.createElement("li");
        const a = document.createElement("a");
        a.href = hit.isCurrent ? "#" : `${hit.href}?search=${encodeURIComponent(q)}`;

        const top = document.createElement("div");
        top.className = "tes-res-top";
        const title = document.createElement("span");
        title.className = "tes-res-title";
        appendHighlighted(title, hit.title, terms);
        const badge = document.createElement("span");
        badge.className = "tes-res-badge";
        badge.textContent = hit.isCurrent ? "This page" : "Open page";
        top.append(title, badge);

        const snip = document.createElement("div");
        snip.className = "tes-res-snippet";
        appendHighlighted(snip, hit.snippet, terms);

        a.append(top, snip);
        if (hit.isCurrent) {
          a.addEventListener("click", (e) => {
            e.preventDefault();
            closeSearch();
            highlightOnCurrentPage(q);
          });
        }
        li.appendChild(a);
        searchResults.appendChild(li);
      }
    }

    function openSearch() {
      indexCurrentPage();
      searchDrop.hidden = false;
      requestAnimationFrame(() => searchDrop.classList.add("is-open"));
      searchBtn.classList.add("is-open");
      searchBtn.setAttribute("aria-expanded", "true");
      setTimeout(() => searchInput.focus(), 50);
      loadOtherPages();
    }

    function closeSearch() {
      if (searchDrop.hidden) return;
      searchDrop.classList.remove("is-open");
      searchBtn.classList.remove("is-open");
      searchBtn.setAttribute("aria-expanded", "false");
      setTimeout(() => {
        searchDrop.hidden = true;
      }, 200);
    }

    searchBtn.addEventListener("click", () => {
      if (searchDrop.hidden) openSearch();
      else closeSearch();
    });

    searchInput.addEventListener("input", () => runSearch(searchInput.value));
    searchInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        const firstResult = searchResults.querySelector("a");
        if (firstResult) firstResult.click();
      }
    });

    searchClear.addEventListener("click", () => {
      if (searchInput.value) {
        searchInput.value = "";
        runSearch("");
        searchInput.focus();
      } else {
        closeSearch();
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !searchDrop.hidden) closeSearch();
    });
    document.addEventListener("click", (e) => {
      if (!searchDrop.hidden && !wrap.contains(e.target)) closeSearch();
    });

    /* Auto-highlight searched word when arriving from another page */
    const incomingSearch = new URLSearchParams(location.search).get("search");
    if (incomingSearch) {
      window.addEventListener("load", () => {
        setTimeout(() => highlightOnCurrentPage(incomingSearch), 250);
      });
    }
  })();
</script>
<!-- ===== End Modern Glassy RGB Navbar ===== -->

    
/* ================= LEARNING SECTION: INSTANT WHATSAPP ENROLLMENT ================= */
document.querySelectorAll(".enroll-whatsapp-btn").forEach(button => {
    button.addEventListener("click", function () {
        const myWhatsAppNumber = "923008285784";
        const selectedCourse = this.getAttribute("data-course");

        const enrollMessage =
            `Hello To Easy Solution!%0A%0A` +
            `I want to enroll and learn *${encodeURIComponent(selectedCourse)}*.%0A` +
            `Please share the course schedule, fee details, and next steps.`;

        const whatsappURL = `https://wa.me/${myWhatsAppNumber}?text=${enrollMessage}`;
        window.open(whatsappURL, "_blank", "noopener,noreferrer");
    });
});

/* ================= JELLY SERVICE DROPDOWN & URL ?service= PREFILL ================= */
(function () {
    const dropdown = document.getElementById("jellyServiceDropdown");
    if (!dropdown) return;

    const trigger = dropdown.querySelector(".jelly-select-trigger");
    const selectedText = document.getElementById("jellySelectedText");
    const hiddenInput = document.getElementById("serviceSelect");
    const options = dropdown.querySelectorAll(".jelly-option");

    function selectServiceOption(value, animate) {
        if (!value) return;
        let matched = false;
        options.forEach(opt => {
            if (opt.getAttribute("data-value").toLowerCase() === value.toLowerCase()) {
                opt.classList.add("selected");
                selectedText.textContent = opt.getAttribute("data-value");
                hiddenInput.value = opt.getAttribute("data-value");
                matched = true;
            } else {
                opt.classList.remove("selected");
            }
        });
        if (!matched) {
            selectedText.textContent = value;
            hiddenInput.value = value;
        }
        if (animate) {
            trigger.classList.remove("jelly-bounce-pick");
            void trigger.offsetWidth;
            trigger.classList.add("jelly-bounce-pick");
        }
    }

    // Check URL parameter ?service=... when arriving from Services or Portfolio
    const params = new URLSearchParams(window.location.search);
    const prefill = params.get("service");
    if (prefill) {
        selectServiceOption(prefill, false);
    }

    trigger.addEventListener("click", (e) => {
        e.stopPropagation();
        dropdown.classList.toggle("open");
    });

    options.forEach(option => {
        option.addEventListener("click", () => {
            const value = option.getAttribute("data-value");
            selectServiceOption(value, true);
            dropdown.classList.remove("open");
        });
    });

    document.addEventListener("click", (e) => {
        if (!dropdown.contains(e.target)) {
            dropdown.classList.remove("open");
        }
    });
})();

/* ================= PORTFOLIO FILTER ================= */
(function () {
    const filterButtons = document.querySelectorAll("#portfolioFilters .filter-pill-btn");
    const projectCards = document.querySelectorAll(".case-study-card");

    filterButtons.forEach(btn => {
        btn.addEventListener("click", () => {
            filterButtons.forEach(b => b.classList.remove("active"));
            btn.classList.add("active");

            const filter = btn.getAttribute("data-filter");
            projectCards.forEach(card => {
                if (filter === "all" || card.getAttribute("data-category") === filter) {
                    card.classList.remove("hidden-project");
                } else {
                    card.classList.add("hidden-project");
                }
            });
        });
    });
})();

/* ================= BLOG CATEGORY FILTER ================= */
(function () {
    const blogFilterBtns = document.querySelectorAll("#blogFilters .filter-pill-btn");
    const blogCards = document.querySelectorAll(".blog-card");

    blogFilterBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            blogFilterBtns.forEach(b => b.classList.remove("active"));
            btn.classList.add("active");

            const filter = btn.getAttribute("data-blog-filter");
            blogCards.forEach(card => {
                if (filter === "all" || card.getAttribute("data-blog-category") === filter) {
                    card.classList.remove("hidden-blog");
                } else {
                    card.classList.add("hidden-blog");
                }
            });
        });
    });
})();

/* ================= LAUNCHING ROCKET PILL SCROLL BEHAVIOR ================= */
(function () {
    const rocketBtn = document.getElementById("rocketTopBtn");
    if (!rocketBtn) return;

    window.addEventListener("scroll", () => {
        if (window.scrollY > 260) {
            rocketBtn.classList.add("show");
        } else if (!rocketBtn.classList.contains("launching")) {
            rocketBtn.classList.remove("show");
        }
    });

    rocketBtn.addEventListener("click", () => {
        rocketBtn.classList.add("launching");
        window.scrollTo({ top: 0, behavior: "smooth" });

        setTimeout(() => {
            rocketBtn.classList.remove("launching", "show");
        }, 750);
    });
})();

/* =========================================
   GLOBAL PAGE LOADER & TRANSITION HANDLER
   ========================================= */
(function () {
    const NAV_LABEL_KEY = "tes_nav_label";
    const FIRST_LOAD_MIN_MS = 850;  // First visit display time
    const NEXT_LOAD_MIN_MS = 350;   // Smooth fade-out on destination page
    const CLICK_DELAY_MS = 450;     // Visible animation before leaving page
    const MAX_WAIT_MS = 2200;       // Failsafe cap so slow images never trap users

    const PAGE_LABELS = {
        "/": "Home",
        "/index": "Home",
        "/index.html": "Home",
        "/services": "Services",
        "/services.html": "Services",
        "/portfolio": "Portfolio",
        "/portfolio.html": "Portfolio",
        "/blog": "Blog",
        "/blog.html": "Blog",
        "/learning": "Learning Academy",
        "/learning.html": "Learning Academy",
        "/team": "Our Team",
        "/team.html": "Our Team",
        "/contact": "Contact Us",
        "/contact.html": "Contact Us",
        "/privacy-policy": "Privacy Policy",
        "/privacy-policy.html": "Privacy Policy",
        "/ecommerce": "E-Commerce Store",
        "/ecommerce.html": "E-Commerce Store"
    };

    const startTime = Date.now();
    let hideTimer = null;
    let failsafeTimer = null;
    let isNavigating = false;
    let isHidden = false;

    function getLogoSrc() {
        const navLogo = document.querySelector(".brand-logo-img");
        return navLogo ? navLogo.getAttribute("src") : "/logo.png";
    }

    function ensureLoader() {
        let loader = document.getElementById("tesPreloader");
        if (!loader) {
            loader = document.createElement("div");
            loader.id = "tesPreloader";
            loader.className = "tes-preloader";
            loader.setAttribute("role", "status");
            loader.setAttribute("aria-live", "polite");
            loader.innerHTML =
                '<div class="tes-loader-logo-wrap" aria-hidden="true">' +
                    '<div class="tes-loader-ring-outer"></div>' +
                    '<div class="tes-loader-ring-inner"></div>' +
                    '<div class="tes-loader-logo-core">' +
                        '<img src="' + getLogoSrc() + '" alt="To Easy Solution Logo">' +
                    '</div>' +
                '</div>' +
                '<div class="tes-loader-text" id="tesLoaderText">Loading To Easy Solution...</div>' +
                '<div class="tes-loader-bar" aria-hidden="true"></div>';
            document.body.prepend(loader);
        }
        return loader;
    }

    const loader = ensureLoader();
    const loaderText = document.getElementById("tesLoaderText") || loader.querySelector(".tes-loader-text");

    function setLoaderText(text) {
        if (loaderText) loaderText.textContent = text;
    }

    function showLoader(text) {
        if (hideTimer) clearTimeout(hideTimer);
        if (failsafeTimer) clearTimeout(failsafeTimer);
        isHidden = false;
        setLoaderText(text);
        loader.setAttribute("aria-hidden", "false");
        loader.classList.remove("tes-hide");
        document.body.classList.add("tes-loading");
    }

    function hideLoader(instant) {
        if (hideTimer) clearTimeout(hideTimer);
        if (failsafeTimer) clearTimeout(failsafeTimer);
        isHidden = true;

        if (instant) {
            const prevTransition = loader.style.transition;
            loader.style.transition = "none";
            loader.classList.add("tes-hide");
            loader.setAttribute("aria-hidden", "true");
            document.body.classList.remove("tes-loading");
            void loader.offsetWidth;
            loader.style.transition = prevTransition;
            return;
        }

        loader.classList.add("tes-hide");
        loader.setAttribute("aria-hidden", "true");
        document.body.classList.remove("tes-loading");
    }

    function getTargetLabel(targetUrl, linkEl) {
        const custom = linkEl.getAttribute("data-loader-text");
        if (custom) return custom.trim();

        const path = targetUrl.pathname.replace(/\/+$/, "") || "/";
        if (PAGE_LABELS[path]) return PAGE_LABELS[path];
        if (path.startsWith("/blog/")) return "Article";

        const rawText = (linkEl.textContent || "").replace(/\s+/g, " ").trim();
        if (rawText.length > 0 && rawText.length <= 28 && !/read more|learn more|click here/i.test(rawText)) {
            return rawText;
        }
        return "Page";
    }

    // 1. Initial load: "Loading To Easy Solution..." on first visit, or "Loading <Page>..." after clicking a link
    let incomingLabel = null;
    try {
        incomingLabel = sessionStorage.getItem(NAV_LABEL_KEY);
        if (incomingLabel) sessionStorage.removeItem(NAV_LABEL_KEY);
    } catch (err) {
        incomingLabel = null;
    }

    const minDuration = incomingLabel ? NEXT_LOAD_MIN_MS : FIRST_LOAD_MIN_MS;
    showLoader(incomingLabel ? ("Loading " + incomingLabel + "...") : "Loading To Easy Solution...");

    function scheduleInitialHide() {
        if (isNavigating || isHidden) return;
        const elapsed = Date.now() - startTime;
        const wait = Math.max(0, minDuration - elapsed);
        if (hideTimer) clearTimeout(hideTimer);
        hideTimer = setTimeout(function () {
            if (!isNavigating) hideLoader(false);
        }, wait);
    }

    if (document.readyState === "complete") {
        scheduleInitialHide();
    } else {
        window.addEventListener("load", scheduleInitialHide, { once: true });
    }

    // Failsafe so slow external images never block the page
    failsafeTimer = setTimeout(function () {
        if (!isNavigating && !isHidden) hideLoader(false);
    }, MAX_WAIT_MS);

    // 2. Intercept internal page link clicks -> show loader -> then open next page
    document.addEventListener("click", function (e) {
        if (e.defaultPrevented) return;
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

        const link = e.target.closest("a[href]");
        if (!link) return;
        if (link.hasAttribute("download") || link.hasAttribute("data-no-loader")) return;

        const targetAttr = (link.getAttribute("target") || "").toLowerCase();
        if (targetAttr && targetAttr !== "_self") return;

        const rawHref = (link.getAttribute("href") || "").trim();
        if (
            !rawHref ||
            rawHref.startsWith("#") ||
            /^(mailto:|tel:|javascript:)/i.test(rawHref)
        ) {
            return;
        }

        let targetUrl;
        try {
            targetUrl = new URL(rawHref, window.location.href);
        } catch (err) {
            return;
        }

        // Skip external sites (WhatsApp, LinkedIn, Facebook, Instagram, Maps, etc.)
        if (targetUrl.origin !== window.location.origin) return;

        // Skip same-page hash jumps (e.g., Privacy Policy TOC links)
        const currentPath = window.location.pathname.replace(/\/+$/, "") || "/";
        const nextPath = targetUrl.pathname.replace(/\/+$/, "") || "/";
        if (currentPath === nextPath && targetUrl.search === window.location.search) return;

        if (isNavigating) {
            e.preventDefault();
            return;
        }

        e.preventDefault();
        isNavigating = true;

        const label = getTargetLabel(targetUrl, link);
        try {
            sessionStorage.setItem(NAV_LABEL_KEY, label);
        } catch (err) {
            // Ignore storage restrictions
        }

        showLoader("Loading " + label + "...");

        setTimeout(function () {
            window.location.assign(targetUrl.href);
        }, CLICK_DELAY_MS);
    });

    // 3. Reset loader if visitor presses browser Back/Forward (bfcache restore)
    window.addEventListener("pageshow", function (e) {
        isNavigating = false;
        if (e.persisted) {
            hideLoader(true);
        }
    });
})();
