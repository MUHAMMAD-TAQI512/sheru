/**
 * ============================================================
 *  AIK ADS SCRIPT v1.0
 *  Full-page YouTube Shorts ads for websites
 * ============================================================
 *
 *  BEHAVIOR:
 *  1. Page load ke 15 minute baad full-screen ad overlay aayega
 *  2. Pehla ad AUTO-PLAY NAHI hoga — user ko khud play karna hoga
 *  3. User play kare (first press) ke baad:
 *      - 15 second baad next ad AUTOMATICALLY load + play hoga
 *      - Agar user dubara touch kare (video pause ho) → redirect
 *        to avelia.oneapp.dev OR m.taqi-studio.duckdns.org
 *  4. Redirect target randomly pick hota hai
 *
 *  USAGE: <script src="ads.js"></script> in <head>
 * ============================================================
 */
(function () {
  'use strict';

  /* ================= CONFIGURATION ================= */
  var CONFIG = {
    FIRST_AD_DELAY:      15 * 60 * 1000,  // 15 minutes before first ad
    AUTO_ADVANCE_DELAY:  15 * 1000,        // 15 sec after play → next ad
    PAUSE_CONFIRM_DELAY: 1500,             // 1.5s filter (ignores seeks)
    REDIRECT_URLS: [
      'https://avelia.oneapp.dev',
      'https://m.taqi-studio.duckdns.org'
    ],
    VIDEO_IDS: [
      'cF0Zy6w5xHI',
      'DzJEq4RoIXE',
      'kEILoCVvuIE',
      's5zpNrf4WiE',
      '7rADaPl7nJA',
      'X21B5-K7U9M'
    ]
  };

  /* ================= STATE ================= */
  var state = {
    adShown: false,
    videoIndex: 0,
    playDetected: false,
    autoTimer: null,
    pauseTimer: null,
    redirecting: false,
    overlay: null,
    player: null
  };

  /* ================= HELPERS ================= */
  function pickRedirectUrl() {
    return CONFIG.REDIRECT_URLS[
      Math.floor(Math.random() * CONFIG.REDIRECT_URLS.length)
    ];
  }

  function redirect() {
    if (state.redirecting) return;
    state.redirecting = true;
    var url = pickRedirectUrl();
    try {
      window.location.href = url;
    } catch (e) {
      window.open(url, '_blank');
    }
  }

  function loadYouTubeAPI(callback) {
    if (window.YT && window.YT.Player) {
      callback();
      return;
    }
    var tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    tag.async = true;

    window.onYouTubeIframeAPIReady = function () {
      callback();
    };

    var first = document.getElementsByTagName('script')[0];
    if (first && first.parentNode) {
      first.parentNode.insertBefore(tag, first);
    } else {
      document.head.appendChild(tag);
    }
  }

  /* ================= OVERLAY UI ================= */
  function createOverlay() {
    var overlay = document.createElement('div');
    overlay.id = 'aik-ad-overlay';
    overlay.style.cssText =
      'position:fixed;top:0;left:0;width:100vw;height:100vh;' +
      'background:#000;z-index:2147483647;' +
      'display:flex;align-items:center;justify-content:center;' +
      'padding:0;margin:0;box-sizing:border-box;overflow:hidden;';

    // "Ad" badge (top-left)
    var badge = document.createElement('div');
    badge.style.cssText =
      'position:absolute;top:8px;left:8px;' +
      'background:rgba(0,0,0,0.65);color:#fff;' +
      'font-size:11px;font-family:Arial,sans-serif;' +
      'padding:3px 8px;border-radius:3px;' +
      'pointer-events:none;z-index:10;';
    badge.textContent = 'Ad';
    overlay.appendChild(badge);

    // Player container
    var container = document.createElement('div');
    container.id = 'aik-ad-container';
    container.style.cssText = 'width:100%;height:100%;';
    overlay.appendChild(container);

    document.body.appendChild(overlay);
    return overlay;
  }

  /* ================= VIDEO MOUNT ================= */
  function mountVideo(autoPlay) {
    var container = document.getElementById('aik-ad-container');
    if (!container) return;

    var videoId = CONFIG.VIDEO_IDS[
      state.videoIndex % CONFIG.VIDEO_IDS.length
    ];

    container.innerHTML = '';
    var playerDiv = document.createElement('div');
    playerDiv.id = 'aik-ad-player';
    playerDiv.style.cssText = 'width:100%;height:100%;';
    container.appendChild(playerDiv);

    // Reset flag for new video
    state.playDetected = false;

    state.player = new window.YT.Player('aik-ad-player', {
      videoId: videoId,
      width: '100%',
      height: '100%',
      playerVars: {
        autoplay: autoPlay ? 1 : 0,   // First ad: NO autoplay
        controls: 1,
        rel: 0,
        playsinline: 1,
        modestbranding: 1,
        fs: 0,
        iv_load_policy: 3
      },
      events: {
        onStateChange: onPlayerStateChange
      }
    });
  }

  /* ================= YT STATE HANDLER ================= */
  function onPlayerStateChange(event) {
    var YT = window.YT;
    if (!YT || !YT.PlayerState) return;

    var code    = event.data;
    var PLAYING = YT.PlayerState.PLAYING;   // 1
    var PAUSED  = YT.PlayerState.PAUSED;    // 2

    // Kisi bhi non-pause state par pending redirect cancel karo
    // (taaki user seek kare to galti se redirect na ho)
    if (code !== PAUSED && state.pauseTimer) {
      clearTimeout(state.pauseTimer);
      state.pauseTimer = null;
    }

    // ► FIRST PRESS: User ne play button dabaya
    if (code === PLAYING && !state.playDetected) {
      state.playDetected = true;
      startAutoAdvance();
    }

    // ► SECOND PRESS: User ne video pause ki (dubara touch)
    if (code === PAUSED && state.playDetected && !state.redirecting) {
      state.pauseTimer = setTimeout(function () {
        state.pauseTimer = null;
        redirect();
      }, CONFIG.PAUSE_CONFIRM_DELAY);
    }
  }

  /* ================= AUTO ADVANCE ================= */
  function startAutoAdvance() {
    if (state.autoTimer) clearTimeout(state.autoTimer);
    state.autoTimer = setTimeout(function () {
      state.autoTimer = null;
      state.videoIndex++;
      // Next ad auto-play (15s ke baad)
      mountVideo(true);
    }, CONFIG.AUTO_ADVANCE_DELAY);
  }

  /* ================= SHOW AD ================= */
  function showAd() {
    if (state.adShown) return;
    state.adShown = true;

    state.overlay = createOverlay();

    loadYouTubeAPI(function () {
      // Pehla ad: autoplay = FALSE (user khud play kare)
      mountVideo(false);
    });
  }

  /* ================= INIT ================= */
  function init() {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
      return;
    }
    // 15 minute baad ad show karo
    setTimeout(showAd, CONFIG.FIRST_AD_DELAY);
  }

  init();

})();
