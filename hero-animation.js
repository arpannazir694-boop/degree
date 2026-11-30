/**
 * Degree — Luxury Hero Slider Engine (v6.0)
 * Continuous 3-second auto-rotation, zero-blink refresh architecture,
 * Fast IndexedDB cache, Google Sheet sync with seamless preloading,
 * Left/Right click navigation and responsive touch swipe.
 */

(function () {
  'use strict';

  // =========================================================================
  // 1. CONFIGURATION & EDITORIAL DATA (4 GOOGLE SHEET SLIDES)
  // =========================================================================
  const SLIDE_DURATION = 3000; // Continuous 3-second auto-rotation
  const DB_NAME = 'DegreeLuxuryDB_v4';
  const DB_VERSION = 4;
  const STORE_NAME = 'heroSlidesStore_v4';

  const GOOGLE_SHEET_ID = '1aoEShi1TG1AywRu9wl8NB_zpt7YAgkJrTivOowEA_JQ';
  const GOOGLE_SHEET_NAME = 'Slide';
  const SHEET_GVIZ_URL = `https://docs.google.com/spreadsheets/d/1aoEShi1TG1AywRu9wl8NB_zpt7YAgkJrTivOowEA_JQ/gviz/tq?sheet=Slide`;

  // Pre-configured luxury editorial slide data matching the Google Sheet images
  const DEFAULT_SLIDES = [
    {
      id: 0,
      url: 'https://res.cloudinary.com/dnrgcigsj/image/upload/v1793015138/Lavender_Editorial_Tote_Fashion_Scene_wlc3rs.png',
      localFallback: 'slide1.png',
      title: 'Carry fashion in every step',
      desc: 'Sculpted from supple full-grain lilac calfskin. An architectural tote engineered for quiet poise and contemporary elegance.',
      align: 'left',
      buttonText: 'SHOP NOW',
      buttonLink: 'collections.html?cat=tote'
    },
    {
      id: 1,
      url: 'https://res.cloudinary.com/dnrgcigsj/image/upload/v1793015138/Minimalist_Leather_Travel_Style_z2dvmq.png',
      localFallback: 'slide2.png',
      title: 'Architectural form meets the journey',
      desc: 'Handcrafted from vegetable-tanned Italian hides. Roomy proportions with solid brass hardware, built for a lifetime of departure.',
      align: 'left',
      buttonText: 'SHOP NOW',
      buttonLink: 'collections.html?col=travel'
    },
    {
      id: 2,
      url: 'https://res.cloudinary.com/dnrgcigsj/image/upload/v1793015138/Minimalist_Brown_Leather_Luxury_Display_pzjgo6.png',
      localFallback: 'slide3.png',
      title: 'Handcrafted precision in every detail',
      desc: 'From executive laptop folios to tactile AirPods cases. Experience full-grain warmth, solid brass accents, and heirloom patina.',
      align: 'right',
      buttonText: 'SHOP NOW',
      buttonLink: 'collections.html?col=essentials'
    },
    {
      id: 3,
      url: 'https://res.cloudinary.com/dnrgcigsj/image/upload/v1793015138/Luxury_Hobo_Bag_Editorial_fh7sp2.png',
      localFallback: 'slide4.png',
      title: 'Sensual drape, unmatched poise',
      desc: 'A masterclass in relaxed structure and artisanal leather drape. Designed to mould effortlessly to your daily rhythm.',
      align: 'right',
      buttonText: 'SHOP NOW',
      buttonLink: 'collections.html?cat=hobo'
    }
  ];

  // Purge legacy v1, v2 & v3 database if present to prevent obsolete blob conflicts
  if (window.indexedDB && indexedDB.deleteDatabase) {
    try {
      indexedDB.deleteDatabase('DegreeLuxuryDB');
      indexedDB.deleteDatabase('DegreeLuxuryDB_v2');
      indexedDB.deleteDatabase('DegreeLuxuryDB_v3');
    } catch (e) {}
  }

  // =========================================================================
  // 2. INDEXEDDB HIGH-SPEED STORAGE ENGINE (CLEAN JSON METADATA)
  // =========================================================================
  class DegreeSlideDB {
    constructor() {
      this.db = null;
    }

    async init() {
      if (!window.indexedDB) {
        return null;
      }
      return new Promise((resolve) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          }
        };
        req.onsuccess = (e) => {
          this.db = e.target.result;
          resolve(this.db);
        };
        req.onerror = () => {
          resolve(null);
        };
      });
    }

    async getAllSlides() {
      if (!this.db) await this.init();
      if (!this.db) return null;

      return new Promise((resolve) => {
        try {
          const tx = this.db.transaction(STORE_NAME, 'readonly');
          const store = tx.objectStore(STORE_NAME);
          const req = store.getAll();
          req.onsuccess = () => resolve(req.result && req.result.length ? req.result : null);
          req.onerror = () => resolve(null);
        } catch (e) {
          resolve(null);
        }
      });
    }

    async saveSlide(slideData) {
      if (!this.db) await this.init();
      if (!this.db) return;

      try {
        const tx = this.db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put(slideData);
      } catch (e) {}
    }
  }

  const slideDB = new DegreeSlideDB();

  // =========================================================================
  // 3. GOOGLE SHEET SYNCHRONIZATION
  // =========================================================================
  async function fetchGoogleSheetSlideUrls() {
    // Attempt 1: Standard fetch from Google Visualization API
    const urlsToTry = [
      `${SHEET_GVIZ_URL}&tqx=out:json`,
      `https://docs.google.com/spreadsheets/d/${GOOGLE_SHEET_ID}/gviz/tq?tqx=out:json`
    ];
    for (const fetchUrl of urlsToTry) {
      try {
        const response = await fetch(fetchUrl, { cache: 'no-cache' });
        if (response.ok) {
          const text = await response.text();
          const urls = parseGVizJson(text);
          if (urls && urls.length > 0) return urls;
        }
      } catch (e) {
        // Fall through
      }
    }

    // Attempt 2: JSONP script injection (zero CORS restrictions)
    return new Promise((resolve) => {
      const callbackName = `__degreeSheetCb_${Date.now()}`;
      const script = document.createElement('script');
      let resolved = false;

      const cleanup = () => {
        delete window[callbackName];
        if (script.parentNode) script.parentNode.removeChild(script);
      };

      const timer = setTimeout(() => {
        if (!resolved) {
          resolved = true;
          cleanup();
          resolve(null);
        }
      }, 4000);

      window[callbackName] = (data) => {
        if (!resolved) {
          resolved = true;
          clearTimeout(timer);
          cleanup();
          const urls = parseGVizObject(data);
          resolve(urls && urls.length > 0 ? urls : null);
        }
      };

      script.src = `${SHEET_GVIZ_URL}&tqx=responseHandler:${callbackName}`;
      script.onerror = () => {
        if (!resolved) {
          resolved = true;
          clearTimeout(timer);
          cleanup();
          resolve(null);
        }
      };

      document.head.appendChild(script);
    });
  }

  function parseGVizJson(raw) {
    try {
      const jsonStart = raw.indexOf('{');
      const jsonEnd = raw.lastIndexOf('}');
      if (jsonStart !== -1 && jsonEnd !== -1) {
        const obj = JSON.parse(raw.substring(jsonStart, jsonEnd + 1));
        return parseGVizObject(obj);
      }
    } catch (e) {}
    return null;
  }

  function parseGVizObject(data) {
    if (!data || !data.table || !data.table.rows) return null;
    const urls = [];
    data.table.rows.forEach((row) => {
      if (row.c && row.c[0] && row.c[0].v) {
        const val = String(row.c[0].v).trim();
        if (val.startsWith('http://') || val.startsWith('https://')) {
          urls.push(val);
        }
      }
    });
    return urls;
  }

  // =========================================================================
  // 4. ZERO-BLINK HERO SLIDER CONTROLLER
  // =========================================================================
  class CarryClubHeroSlider {
    constructor() {
      this.hero = document.getElementById('heroSection');
      if (!this.hero) return;

      this.slides = Array.from(document.querySelectorAll('.carryclub-slide'));
      this.currentIndex = 0;
      this.totalSlides = this.slides.length || 4;
      this.timer = null;

      this.initIndexedDBAndData();
      this.initEvents();
      this.startAutoRotation();
      this.initMouseParallax();
    }

    async initIndexedDBAndData() {
      const startTime = performance.now();

      // 1. Check IndexedDB for instant cached updates
      let cachedSlides = await slideDB.getAllSlides();
      if (cachedSlides && cachedSlides.length >= 4) {
        console.log(`[Degree IndexedDB] Instant cache hit in ${(performance.now() - startTime).toFixed(1)}ms`);
        this.applySlidesData(cachedSlides);
      } else {
        // Cache initial defaults into IndexedDB
        for (const slide of DEFAULT_SLIDES) {
          await slideDB.saveSlide(slide);
        }
      }

      // 2. Sync with Google Sheet in background
      this.syncWithGoogleSheet();
    }

    async syncWithGoogleSheet() {
      try {
        const sheetUrls = await fetchGoogleSheetSlideUrls();
        if (sheetUrls && sheetUrls.length >= 4) {
          console.log('[Degree Sheets] Verified 4 slide images from Google Sheet');

          for (let i = 0; i < 4; i++) {
            const newUrl = sheetUrls[i];
            const slideEl = this.slides[i];
            if (!slideEl) continue;

            const bgEl = slideEl.querySelector('.carryclub-slide-bg');
            if (bgEl) {
              const currentSheetUrl = bgEl.getAttribute('data-sheet-url');

              // Only update background if the sheet URL is genuinely new
              if (currentSheetUrl !== newUrl) {
                const preloader = new Image();
                preloader.onload = () => {
                  bgEl.style.backgroundImage = `url("${newUrl}")`;
                  bgEl.setAttribute('data-sheet-url', newUrl);
                };
                preloader.src = newUrl;
              }
            }

            // Save clean metadata to IndexedDB
            const updatedData = Object.assign({}, DEFAULT_SLIDES[i], {
              url: newUrl,
              updatedAt: Date.now()
            });
            await slideDB.saveSlide(updatedData);
          }
        }
      } catch (err) {
        console.warn('[Degree Sheets] Background sync notice:', err);
      }
    }

    applySlidesData(slideList) {
      slideList.forEach((data, i) => {
        const slideEl = this.slides[i];
        if (!slideEl) return;

        const bgEl = slideEl.querySelector('.carryclub-slide-bg');
        if (bgEl && data.url) {
          const currentSheetUrl = bgEl.getAttribute('data-sheet-url');
          // Only change if different, preventing redundant re-decoding flicker on refresh
          if (currentSheetUrl !== data.url) {
            const preloader = new Image();
            preloader.onload = () => {
              bgEl.style.backgroundImage = `url("${data.url}")`;
              bgEl.setAttribute('data-sheet-url', data.url);
            };
            preloader.src = data.url;
          }
        }

        const titleEl = slideEl.querySelector('.carryclub-hero-title');
        const descEl = slideEl.querySelector('.carryclub-hero-desc');

        if (titleEl && data.title && titleEl.textContent !== data.title) {
          titleEl.textContent = data.title;
        }
        if (descEl && data.desc && descEl.textContent !== data.desc) {
          descEl.textContent = data.desc;
        }
      });
    }

    goToSlide(index) {
      if (index < 0) index = this.totalSlides - 1;
      if (index >= this.totalSlides) index = 0;

      this.currentIndex = index;

      // Update slide active classes (smooth 850ms CSS crossfade)
      this.slides.forEach((slide, i) => {
        const isActive = i === index;
        slide.classList.toggle('active', isActive);
      });

      // Continuous rotation timer reset
      this.startAutoRotation();
    }

    nextSlide() {
      this.goToSlide(this.currentIndex + 1);
    }

    prevSlide() {
      this.goToSlide(this.currentIndex - 1);
    }

    startAutoRotation() {
      this.stopAutoRotation();
      // Continuous non-stop rotation: advances every 3 seconds
      this.timer = setInterval(() => {
        this.nextSlide();
      }, SLIDE_DURATION);
    }

    stopAutoRotation() {
      if (this.timer) {
        clearInterval(this.timer);
        this.timer = null;
      }
    }

    initEvents() {
      // Left / Right Half Screen Click Navigation (No buttons or icons needed)
      this.hero.addEventListener('click', (e) => {
        // Do not intercept clicks on interactive elements (e.g., SHOP NOW button)
        if (e.target.closest('a, button, input, select, textarea')) {
          return;
        }

        const rect = this.hero.getBoundingClientRect();
        const clickX = e.clientX - rect.left;
        const halfWidth = rect.width / 2;

        if (clickX < halfWidth) {
          // Clicked on the Left half -> Previous slide
          this.prevSlide();
        } else {
          // Clicked on the Right half -> Next slide
          this.nextSlide();
        }
      });

      // Tab Visibility Change (prevents timer drift when tab is in background)
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.stopAutoRotation();
        } else {
          this.startAutoRotation();
        }
      });

      // Keyboard arrow navigation
      window.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' && isElementInViewport(this.hero)) {
          this.nextSlide();
        } else if (e.key === 'ArrowLeft' && isElementInViewport(this.hero)) {
          this.prevSlide();
        }
      });

      // Mobile Touch Swipe Handling
      let touchStartX = 0;
      let touchStartY = 0;

      this.hero.addEventListener('touchstart', (e) => {
        if (e.touches.length === 1) {
          touchStartX = e.touches[0].clientX;
          touchStartY = e.touches[0].clientY;
        }
      }, { passive: true });

      this.hero.addEventListener('touchend', (e) => {
        if (e.changedTouches.length === 1) {
          const deltaX = e.changedTouches[0].clientX - touchStartX;
          const deltaY = e.changedTouches[0].clientY - touchStartY;
          if (Math.abs(deltaX) > 40 && Math.abs(deltaX) > Math.abs(deltaY) * 1.4) {
            if (deltaX < 0) {
              this.nextSlide();
            } else {
              this.prevSlide();
            }
          }
        }
      }, { passive: true });
    }

    initMouseParallax() {
      if (window.matchMedia('(hover: none)').matches) return;

      let targetX = 0;
      let targetY = 0;
      let currentX = 0;
      let currentY = 0;
      let isMoving = false;
      let rafId = null;

      const render = () => {
        currentX += (targetX - currentX) * 0.05;
        currentY += (targetY - currentY) * 0.05;

        const activeSlideBg = this.hero.querySelector('.carryclub-slide.active .carryclub-slide-bg');
        if (activeSlideBg) {
          activeSlideBg.style.transform = `scale(1.045) translate3d(${currentX.toFixed(2)}px, ${currentY.toFixed(2)}px, 0)`;
        }

        if (Math.abs(targetX - currentX) > 0.01 || Math.abs(targetY - currentY) > 0.01) {
          rafId = requestAnimationFrame(render);
        } else {
          isMoving = false;
          rafId = null;
        }
      };

      this.hero.addEventListener('mousemove', (e) => {
        const rect = this.hero.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        const ny = (e.clientY - rect.top) / rect.height - 0.5;
        targetX = nx * 10;
        targetY = ny * 6;

        if (!isMoving) {
          isMoving = true;
          rafId = requestAnimationFrame(render);
        }
      });

      this.hero.addEventListener('mouseleave', () => {
        targetX = 0;
        targetY = 0;
        if (!isMoving) {
          isMoving = true;
          rafId = requestAnimationFrame(render);
        }
      });
    }
  }

  function isElementInViewport(el) {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    return (
      rect.top <= (window.innerHeight || document.documentElement.clientHeight) &&
      rect.bottom >= 0
    );
  }

  // =========================================================================
  // 5. INITIALIZATION ON DOM READY
  // =========================================================================
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => new CarryClubHeroSlider());
  } else {
    new CarryClubHeroSlider();
  }
})();
