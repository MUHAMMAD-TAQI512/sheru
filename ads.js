/**
 * Full-Screen YouTube Shorts Ad Script (ads.js)
 *
 * Usage: Add inside the <head> section of your website or game:
 * <script src="ads.js"></script>
 *
 * Behavior:
 * - Shows a full-screen YouTube Shorts ad when the user first visits the game/site.
 * - Does NOT autoplay; the user manually presses Play.
 * - First press (play) starts a 15-second auto-close timer.
 * - Second touch/click (after play starts) opens avelia.oneapp.dev or m.taqi-studio.duckdns.org
 *   in a new tab and dismisses the ad.
 * - If the user does not click a second time, the ad closes automatically 15 seconds
 *   after the first press.
 * - Repeats every 15 minutes (persisted via localStorage and scheduled live in-session).
 */
(function () {
  "use strict";

  // Prevent double initialization if script is accidentally included twice
  if (window.__TA_SHORTS_ADS_LOADED__) return;
  window.__TA_SHORTS_ADS_LOADED__ = true;

  var CONFIG = {
    intervalMs: 15 * 60 * 1000, // 15 minutes between ads
    autoCloseSeconds: 15, // Auto-close 15 seconds after first press/play
    storageKeys: {
      lastShown: "ta_shorts_ads_last_shown",
      lastVideoIdx: "ta_shorts_ads_last_video_idx",
    },
    urls: {
      avelia: "https://avelia.oneapp.dev",
      taqiStudio: "https://m.taqi-studio.duckdns.org",
    },
    ads: [
      {
        id: "cF0Zy6w5xHI",
        title: "AFTER USING M.TAQI-STUDIO",
        url: "https://m.taqi-studio.duckdns.org",
      },
      {
        id: "DzJEq4RoIXE",
        title: "sheru bhai shorts, Create your own game builder by using sheru pages dev",
        url: null, // randomly picks between avelia and taqi-studio
      },
      {
        id: "kEILoCVvuIE",
        title: "Create your own game builder",
        url: null,
      },
      {
        id: "s5zpNrf4WiE",
        title: "Build your own game builder",
        url: null,
      },
      {
        id: "7rADaPl7nJA",
        title: "\uD83C\uDFAEBuild Over 14,500 Games Easily with Avelia",
        url: "https://avelia.oneapp.dev",
      },
      {
        id: "X21B5-K7U9M",
        title: "\uD83C\uDFAEBuild Over 14,500 Games Easily with Avelia",
        url: "https://avelia.oneapp.dev",
      },
    ],
  };

  var state = {
    overlayEl: null,
    player: null,
    ytApiReady: false,
    ytApiLoading: false,
    ytCallbacks: [],
    isOpen: false,
    hasFirstPress: false,
    remainingSeconds: CONFIG.autoCloseSeconds,
    countdownTimer: null,
    nextAdTimer: null,
    previousBodyOverflow: "",
  };

  // Safe localStorage helpers (handles sandboxed iframes / private browsing)
  function storageGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function storageSet(key, value) {
    try {
      window.localStorage.setItem(key, String(value));
    } catch (e) {
      // Ignore storage restrictions
    }
  }

  function pickRandomFallbackUrl() {
    return Math.random() < 0.5 ? CONFIG.urls.avelia : CONFIG.urls.taqiStudio;
  }

  function selectNextAd() {
    var list = CONFIG.ads;
    var lastIdx = parseInt(storageGet(CONFIG.storageKeys.lastVideoIdx), 10);
    var idx = Math.floor(Math.random() * list.length);

    if (list.length > 1 && !isNaN(lastIdx) && idx === lastIdx) {
      idx = (idx + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
    }

    storageSet(CONFIG.storageKeys.lastVideoIdx, idx);
    var chosen = list[idx];
    return {
      id: chosen.id,
      title: chosen.title,
      targetUrl: chosen.url || pickRandomFallbackUrl(),
    };
  }

  function injectStyles() {
    if (document.getElementById("ta-shorts-ads-style")) return;

    var style = document.createElement("style");
    style.id = "ta-shorts-ads-style";
    style.textContent =
      "#ta-shorts-ad-overlay{" +
      "position:fixed;inset:0;width:100vw;height:100vh;height:100dvh;" +
      "background:rgba(8,8,12,0.96);z-index:2147483647;" +
      "display:flex;flex-direction:column;align-items:center;justify-content:center;" +
      "padding:14px;box-sizing:border-box;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;" +
      "opacity:0;transition:opacity 0.25s ease;touch-action:manipulation;" +
      "}" +
      "#ta-shorts-ad-overlay.ta-visible{opacity:1;}" +
      ".ta-ad-shell{" +
      "display:flex;flex-direction:column;align-items:center;width:100%;max-width:440px;max-height:100%;" +
      "gap:10px;position:relative;z-index:2;" +
      "}" +
      ".ta-ad-topbar{" +
      "width:100%;display:flex;align-items:center;justify-content:space-between;gap:10px;" +
      "color:#fff;font-size:13px;line-height:1.2;" +
      "}" +
      ".ta-ad-meta{display:flex;align-items:center;gap:8px;min-width:0;flex:1;}" +
      ".ta-ad-badge{" +
      "background:#ff2d55;color:#fff;font-weight:700;font-size:10px;letter-spacing:0.6px;" +
      "padding:3px 7px;border-radius:4px;flex-shrink:0;" +
      "}" +
      ".ta-ad-title{" +
      "color:#f1f5f9;font-size:13px;font-weight:500;white-space:nowrap;overflow:hidden;" +
      "text-overflow:ellipsis;" +
      "}" +
      ".ta-ad-timer{" +
      "background:rgba(255,255,255,0.14);color:#fff;font-size:12px;font-weight:600;" +
      "padding:4px 10px;border-radius:999px;flex-shrink:0;white-space:nowrap;" +
      "border:1px solid rgba(255,255,255,0.2);transition:opacity 0.2s ease;" +
      "}" +
      ".ta-ad-frame-wrap{" +
      "position:relative;width:100%;aspect-ratio:9/16;" +
      "max-height:calc(100vh - 108px);max-height:calc(100dvh - 108px);" +
      "max-width:min(100%,calc((100vh - 108px) * 9 / 16));" +
      "background:#000;border-radius:14px;overflow:hidden;" +
      "box-shadow:0 18px 48px rgba(0,0,0,0.65);border:1px solid rgba(255,255,255,0.14);" +
      "}" +
      ".ta-ad-frame-wrap iframe,#ta-shorts-yt-player{" +
      "position:absolute;inset:0;width:100%;height:100%;border:0;display:block;" +
      "}" +
      ".ta-ad-second-click-layer{" +
      "position:fixed;inset:0;z-index:2147483647;display:none;cursor:pointer;" +
      "background:transparent;-webkit-tap-highlight-color:transparent;" +
      "}" +
      ".ta-ad-second-click-layer.ta-active{display:block;}" +
      ".ta-ad-hint{" +
      "color:rgba(255,255,255,0.86);font-size:12px;text-align:center;" +
      "background:rgba(255,255,255,0.1);padding:6px 14px;border-radius:999px;" +
      "border:1px solid rgba(255,255,255,0.12);" +
      "}";

    (document.head || document.documentElement).appendChild(style);
  }

  function loadYouTubeApi(callback) {
    if (window.YT && typeof window.YT.Player === "function") {
      state.ytApiReady = true;
      callback(true);
      return;
    }

    state.ytCallbacks.push(callback);

    if (state.ytApiLoading) return;
    state.ytApiLoading = true;

    var prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = function () {
      state.ytApiReady = true;
      if (typeof prevReady === "function") {
        try {
          prevReady();
        } catch (e) {
          // Ignore errors in host page callback
        }
      }
      var queue = state.ytCallbacks.slice();
      state.ytCallbacks = [];
      for (var i = 0; i < queue.length; i++) {
        queue[i](true);
      }
    };

    var tag = document.createElement("script");
    tag.src = "https://www.youtube.com/iframe_api";
    tag.async = true;
    tag.onerror = function () {
      state.ytApiLoading = false;
      var queue = state.ytCallbacks.slice();
      state.ytCallbacks = [];
      for (var i = 0; i < queue.length; i++) {
        queue[i](false);
      }
    };

    var firstScript = document.getElementsByTagName("script")[0];
    if (firstScript && firstScript.parentNode) {
      firstScript.parentNode.insertBefore(tag, firstScript);
    } else {
      (document.head || document.documentElement).appendChild(tag);
    }

    // Fallback timeout in case YouTube API is blocked or slow
    setTimeout(function () {
      if (!state.ytApiReady && state.ytCallbacks.length > 0) {
        var queue = state.ytCallbacks.slice();
        state.ytCallbacks = [];
        for (var i = 0; i < queue.length; i++) {
          queue[i](false);
        }
      }
    }, 5000);
  }

  function clearTimers() {
    if (state.countdownTimer) {
      clearInterval(state.countdownTimer);
      state.countdownTimer = null;
    }
  }

  function scheduleNextAd(delayMs) {
    if (state.nextAdTimer) {
      clearTimeout(state.nextAdTimer);
      state.nextAdTimer = null;
    }
    var safeDelay = Math.max(0, delayMs);
    state.nextAdTimer = setTimeout(function () {
      showAd();
    }, safeDelay);
  }

  function closeAd() {
    if (!state.isOpen) return;
    state.isOpen = false;
    clearTimers();

    if (state.player && typeof state.player.destroy === "function") {
      try {
        state.player.destroy();
      } catch (e) {
        // Ignore teardown issues
      }
    }
    state.player = null;

    if (state.overlayEl) {
      var el = state.overlayEl;
      state.overlayEl = null;
      el.classList.remove("ta-visible");
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 260);
    }

    if (document.body) {
      document.body.style.overflow = state.previousBodyOverflow;
    }

    storageSet(CONFIG.storageKeys.lastShown, Date.now());
    scheduleNextAd(CONFIG.intervalMs);
  }

  function activateSecondPress(targetUrl, timerEl, hintEl, clickLayerEl) {
    if (state.hasFirstPress || !state.isOpen) return;
    state.hasFirstPress = true;
    state.remainingSeconds = CONFIG.autoCloseSeconds;

    if (timerEl) {
      timerEl.style.opacity = "1";
      timerEl.textContent = "Closing in " + state.remainingSeconds + "s";
    }
    if (hintEl) {
      hintEl.textContent = "Tap anywhere to visit • Auto-closes in " + state.remainingSeconds + "s";
    }

    // Enable transparent full-screen layer so the 2nd touch/click is reliably captured
    // even when tapping directly over the YouTube iframe.
    if (clickLayerEl) {
      clickLayerEl.classList.add("ta-active");
      clickLayerEl.addEventListener(
        "click",
        function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          window.open(targetUrl, "_blank", "noopener,noreferrer");
          closeAd();
        },
        { once: true }
      );
    }

    state.countdownTimer = setInterval(function () {
      state.remainingSeconds -= 1;
      if (state.remainingSeconds <= 0) {
        closeAd();
        return;
      }
      if (timerEl) {
        timerEl.textContent = "Closing in " + state.remainingSeconds + "s";
      }
      if (hintEl) {
        hintEl.textContent = "Tap anywhere to visit • Auto-closes in " + state.remainingSeconds + "s";
      }
    }, 1000);
  }

  function mountFallbackIframe(container, ad, onFirstPress) {
    var iframe = document.createElement("iframe");
    iframe.src =
      "https://www.youtube.com/embed/" +
      encodeURIComponent(ad.id) +
      "?autoplay=0&controls=1&playsinline=1&rel=0";
    iframe.title = ad.title;
    iframe.setAttribute("frameborder", "0");
    iframe.setAttribute(
      "allow",
      "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
    );
    iframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    iframe.setAttribute("allowfullscreen", "");
    container.appendChild(iframe);

    // Best-effort first-press detection when YouTube JS API is unavailable
    var handleBlur = function () {
      if (document.activeElement === iframe) {
        window.removeEventListener("blur", handleBlur);
        onFirstPress();
      }
    };
    window.addEventListener("blur", handleBlur);
  }

  function showAd() {
    if (state.isOpen) return;
    if (!document.body) {
      document.addEventListener("DOMContentLoaded", showAd, { once: true });
      return;
    }

    injectStyles();
    state.isOpen = true;
    state.hasFirstPress = false;
    state.remainingSeconds = CONFIG.autoCloseSeconds;

    var ad = selectNextAd();

    var overlay = document.createElement("div");
    overlay.id = "ta-shorts-ad-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Advertisement");

    var shell = document.createElement("div");
    shell.className = "ta-ad-shell";

    var topbar = document.createElement("div");
    topbar.className = "ta-ad-topbar";

    var meta = document.createElement("div");
    meta.className = "ta-ad-meta";

    var badge = document.createElement("span");
    badge.className = "ta-ad-badge";
    badge.textContent = "AD";

    var title = document.createElement("span");
    title.className = "ta-ad-title";
    title.textContent = ad.title;

    meta.appendChild(badge);
    meta.appendChild(title);

    var timer = document.createElement("span");
    timer.className = "ta-ad-timer";
    timer.style.opacity = "0.7";
    timer.textContent = "Press play";

    topbar.appendChild(meta);
    topbar.appendChild(timer);

    var frameWrap = document.createElement("div");
    frameWrap.className = "ta-ad-frame-wrap";

    var playerHost = document.createElement("div");
    playerHost.id = "ta-shorts-yt-player";
    frameWrap.appendChild(playerHost);

    var hint = document.createElement("div");
    hint.className = "ta-ad-hint";
    hint.textContent = "Tap play to start the video";

    // Transparent layer enabled ONLY after the first press/play
    var clickLayer = document.createElement("div");
    clickLayer.className = "ta-ad-second-click-layer";
    clickLayer.setAttribute("aria-label", "Open sponsor website");

    shell.appendChild(topbar);
    shell.appendChild(frameWrap);
    shell.appendChild(hint);

    overlay.appendChild(shell);
    overlay.appendChild(clickLayer);

    state.previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.appendChild(overlay);
    state.overlayEl = overlay;

    // Trigger fade-in
    requestAnimationFrame(function () {
      overlay.classList.add("ta-visible");
    });

    var triggerFirstPress = function () {
      activateSecondPress(ad.targetUrl, timer, hint, clickLayer);
    };

    loadYouTubeApi(function (apiLoaded) {
      if (!state.isOpen) return;

      if (!apiLoaded || !window.YT || typeof window.YT.Player !== "function") {
        frameWrap.innerHTML = "";
        mountFallbackIframe(frameWrap, ad, triggerFirstPress);
        return;
      }

      var playerVars = {
        autoplay: 0, // Never autoplay; user must press play
        controls: 1,
        playsinline: 1,
        rel: 0,
        modestbranding: 1,
        enablejsapi: 1,
      };
      if (window.location.protocol === "http:" || window.location.protocol === "https:") {
        playerVars.origin = window.location.origin;
      }

      try {
        state.player = new window.YT.Player("ta-shorts-yt-player", {
          videoId: ad.id,
          playerVars: playerVars,
          events: {
            onStateChange: function (event) {
              // YT.PlayerState.PLAYING === 1, BUFFERING === 3
              if (event && (event.data === 1 || event.data === 3)) {
                triggerFirstPress();
              }
            },
          },
        });
      } catch (e) {
        frameWrap.innerHTML = "";
        mountFallbackIframe(frameWrap, ad, triggerFirstPress);
      }
    });
  }

  function init() {
    var now = Date.now();
    var lastShown = parseInt(storageGet(CONFIG.storageKeys.lastShown), 10);

    if (isNaN(lastShown) || now - lastShown >= CONFIG.intervalMs) {
      // First visit or 15+ minutes have elapsed since the last ad
      showAd();
    } else {
      // Schedule next ad for the remaining time until 15 minutes pass
      scheduleNextAd(CONFIG.intervalMs - (now - lastShown));
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
