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
