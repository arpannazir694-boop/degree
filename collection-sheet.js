/**
 * ==============================================================================
 * De Degree - Real-Time Google Sheet Collection Engine
 * ==============================================================================
 * High-performance, offline-first collection engine with:
 *  - Direct Google Sheet GViz API connection
 *  - Fast asynchronous IndexedDB local persistence & instant rendering
 *  - 5-Second silent background polling with smart fingerprint diff checking
 *  - Slide-out Side Filter Drawer (Categories & Sub-Categories)
 *  - Angle switcher mini thumbnails on product cards
 *  - Quick View / Full Specifications Modal with 3s rotational slideshow
 *  - Top-right Wishlist heart buttons on cards & modal
 *  - "Add to Bag" (integrated with Degree Cart Drawer) & "Order Now" (WhatsApp CTA)
 * ==============================================================================
 */

(function () {
  'use strict';

  // --- Configuration ---
  const SHEET_CONFIG = {
    sheetId: '1aoEShi1TG1AywRu9wl8NB_zpt7YAgkJrTivOowEA_JQ',
    tabName: 'collection',
    cacheKey: 'degree_collection_sheet_v4',
    whatsappNumber: '918104099425',
    pollIntervalMs: 5000 // 5-second silent refresh
  };

  const IDB_CONFIG = {
    name: 'DegreeAtelierDB',
    version: 1,
    store: 'collection_store',
    dataKey: 'active_collection'
  };

  // Built-in verified fallback data (ensures page renders instantaneously in 0ms)
  const FALLBACK_ITEMS = [
    {
      id: 'deg-col-1',
      name: 'Beige Canvas Tote Bag with Brown Leather Trims',
      images: [
        'https://res.cloudinary.com/dsvyn62lc/image/upload/v1794828204/Gemini_Generated_Image_60qpf160qpf160qp_xz6zte.png',
        'https://res.cloudinary.com/dsvyn62lc/image/upload/v1794828204/Gemini_Generated_Image_8m1uw8m1uw8m1uw8_y5sld8.png',
        'https://res.cloudinary.com/dsvyn62lc/image/upload/v1794828204/Gemini_Generated_Image_69i4zh69i4zh69i4_ovzmlv.png'
      ],
      category: "WOMEN'S",
      categoryKey: 'womens',
      categoryDisplay: "Women's",
      subCategory: 'Tote',
      priceINR: 12500,
      description: 'A sophisticated everyday tote crafted from premium-textured beige canvas, complemented by rich brown leather accents. Designed with spacious storage and multiple functional pockets, it combines timeless elegance with everyday convenience.',
      details: [
        'Premium beige canvas body.',
        'Brown leather shoulder handles.',
        'Front leather-trimmed zipper pocket.',
        'Multiple functional exterior pockets.',
        'Leather flap closures with antique brass buckles.',
        'Antique brass-tone metal hardware.',
        'Reinforced leather detailing and neat stitching.'
      ]
    },
    {
      id: 'deg-col-2',
      name: 'Beige Canvas Messenger Bag with Brown Leather Flap',
      images: [
        'https://res.cloudinary.com/dsvyn62lc/image/upload/v1794829505/Gemini_Generated_Image_3oxzde3oxzde3oxz_pmmzjh.png',
        'https://res.cloudinary.com/dsvyn62lc/image/upload/v1794829505/Gemini_Generated_Image_w6ro1jw6ro1jw6ro_yq9ja2.png',
        'https://res.cloudinary.com/dsvyn62lc/image/upload/v1794829505/Gemini_Generated_Image_to4j5wto4j5wto4j_sgcwsf.png'
      ],
      category: "MEN'S",
      categoryKey: 'mens',
      categoryDisplay: "Men's",
      subCategory: 'Messenger bag',
      priceINR: 12500,
      description: 'A classic messenger bag featuring a durable beige canvas body with rich brown textured leather detailing. Designed with a front flap closure, adjustable shoulder strap and spacious main compartment, it offers a practical and stylish solution for everyday use.',
      details: [
        'Beige canvas body with textured finish.',
        'Brown pebbled leather front flap.',
        'Central leather strap with buckle closure.',
        'Adjustable brown woven shoulder strap.',
        'Leather strap attachments with antique brass hardware.',
        'Spacious main compartment.',
        'Minimal printed front branding.',
        'Reinforced side panels with neat stitching.'
      ]
    },
    {
      id: 'deg-col-3',
      name: 'Tan Brown Leather Document Folder with Wrap-Around Strap',
      images: [
        'https://res.cloudinary.com/dsvyn62lc/image/upload/v1794830552/Gemini_Generated_Image_vbudncvbudncvbud_stkrfb.png',
        'https://res.cloudinary.com/dsvyn62lc/image/upload/v1794830552/Gemini_Generated_Image_krrdi2krrdi2krrd_sgpmkx.png',
        'https://res.cloudinary.com/dsvyn62lc/image/upload/v1794830552/Gemini_Generated_Image_tbxt3ytbxt3ytbxt_waagtn.png'
      ],
      category: 'EVERYDAY ESSENTIALS',
      categoryKey: 'essentials',
      categoryDisplay: 'Everyday Essentials',
      subCategory: 'File Folder cover',
      priceINR: 12500,
      description: 'A minimalist document folder crafted from tan brown leather with a smooth, natural finish. Designed with a flap closure and a wrap-around leather strap, it provides a neat and elegant way to carry and organize important documents, papers and files.',
      details: [
        'Tan brown leather exterior.',
        'Rectangular flat folder construction.',
        'Envelope-style flap closure.',
        'Central wrap-around leather strap.',
        'Leather loop fastening detail.',
        'Clean edge stitching.',
        'Slim profile with a structured design.',
        'Minimal and hardware-free appearance.'
      ]
    }
  ];

  // --- Runtime State ---
  let currentItems = [...FALLBACK_ITEMS];
  let activeCategoryKey = 'all';
  let activeSubCategory = 'all';
  let lastDataFingerprint = '';
  let isSyncing = false;
  let syncTimer = null;

  // Modal State
  let activeModalItemId = null;
  let modalSlideshowTimer = null;
  let currentModalImages = [];
  let currentModalIndex = 0;

  // ==============================================================================
  // 1. IndexedDB Helper Functions
  // ==============================================================================
  function openCollectionDB() {
    return new Promise((resolve, reject) => {
      if (typeof window === 'undefined' || !('indexedDB' in window)) {
        return reject(new Error('IndexedDB not supported'));
      }
      const request = window.indexedDB.open(IDB_CONFIG.name, IDB_CONFIG.version);
      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(IDB_CONFIG.store)) {
          db.createObjectStore(IDB_CONFIG.store);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => {
        console.warn('[IndexedDB] DB open request blocked by another connection');
        resolve(null);
      };
    });
  }

  async function idbGet(key) {
    try {
      const db = await openCollectionDB();
      if (!db) return null;
      return new Promise((resolve) => {
        const tx = db.transaction(IDB_CONFIG.store, 'readonly');
        const store = tx.objectStore(IDB_CONFIG.store);
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch (err) {
      console.warn('[IndexedDB] Get record error:', err);
      return null;
    }
  }

  async function idbSet(key, value) {
    try {
      const db = await openCollectionDB();
      if (!db) return false;
      return new Promise((resolve) => {
        const tx = db.transaction(IDB_CONFIG.store, 'readwrite');
        const store = tx.objectStore(IDB_CONFIG.store);
        const req = store.put(value, key);
        req.onsuccess = () => resolve(true);
        req.onerror = () => resolve(false);
      });
    } catch (err) {
      console.warn('[IndexedDB] Set record error:', err);
      return false;
    }
  }

  // ==============================================================================
  // 2. Data Fingerprint & Category Normalization
  // ==============================================================================
  function computeDataFingerprint(items) {
    if (!items || !items.length) return '';
    return items.map(item => [
      item.id,
      item.name,
      (item.images || []).join(';'),
      item.category,
      item.subCategory,
      item.description,
      (item.details || []).join(';'),
      item.priceINR || '',
      item.hasSheetPrice ? '1' : '0'
    ].join('@@')).join('###');
  }

  function normalizeCategory(rawCat) {
    if (!rawCat) return { key: 'other', display: 'Special Edition' };
    const clean = rawCat.trim();
    const upper = clean.toUpperCase();

    if (upper.includes("WOMEN") || upper.includes("LADIES") || upper.includes("LADY")) {
      return { key: 'womens', display: "Women's" };
    }
    if (upper.includes("MEN") && !upper.includes("WOMEN")) {
      return { key: 'mens', display: "Men's" };
    }
    if (upper.includes("ESSENTIAL") || upper.includes("EVERYDAY")) {
      return { key: 'essentials', display: 'Everyday Essentials' };
    }
    if (upper.includes("TRAVEL") || upper.includes("DUFFLE")) {
      return { key: 'travel', display: 'Travel' };
    }

    const formatted = clean.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
    const slugKey = clean.toLowerCase().replace(/[^a-z0-9]/g, '');
    return { key: slugKey || 'other', display: formatted };
  }

  function generateStableId(name, index) {
    if (!name) return `deg-col-${index + 1}`;
    const clean = name.trim().toLowerCase();
    if (clean.includes('canvas tote bag')) return 'deg-col-1';
    if (clean.includes('canvas messenger')) return 'deg-col-2';
    if (clean.includes('tan brown leather document')) return 'deg-col-3';

    const slug = clean
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
    return `deg-${slug || ('item-' + (index + 1))}`;
  }

  // ==============================================================================
  // 3. Google Sheet GViz Response Parser
  // ==============================================================================
  function parseGoogleSheetResponse(rawText) {
    try {
      const match = rawText.match(/setResponse\(([\s\S]*)\);/);
      if (!match || !match[1]) return null;
      const json = JSON.parse(match[1]);
      const table = json.table;
      if (!table || !table.rows || table.rows.length === 0) return null;

      let colName = 0, colImg = 1, colCat = 2, colSubCat = 3, colDesc = 4, colDetails = 5, colPrice = -1;
      let startRow = 0;

      const firstRowVals = table.rows[0].c ? table.rows[0].c.map(cell => cell && cell.v ? String(cell.v).trim().toLowerCase() : '') : [];
      if (firstRowVals.some(v => v.includes('item') || v.includes('name') || v.includes('image') || v.includes('category'))) {
        startRow = 1;
        firstRowVals.forEach((val, idx) => {
          if (val.includes('item') || val.includes('product name') || (val.includes('name') && !val.includes('category'))) colName = idx;
          else if (val.includes('image') || val.includes('photo') || val.includes('link') || val.includes('img')) colImg = idx;
          else if (val.includes('sub')) colSubCat = idx;
          else if (val.includes('category')) colCat = idx;
          else if (val.includes('desc')) colDesc = idx;
          else if (val.includes('detail') || val.includes('design')) colDetails = idx;
          else if (val.includes('price') || val.includes('inr') || val.includes('cost') || val.includes('mrp')) colPrice = idx;
        });
      }

      const parsedItems = [];
      for (let i = startRow; i < table.rows.length; i++) {
        const row = table.rows[i];
        if (!row || !row.c) continue;
        const cells = row.c.map(c => c && c.v != null ? String(c.v) : '');

        const name = (cells[colName] || '').trim();
        if (!name) continue;

        const imgRaw = (cells[colImg] || '').trim();
        const images = imgRaw
          .replace(/\r/g, '')
          .split(/[\n,]/)
          .map(u => u.trim())
          .filter(u => u.startsWith('http'));

        if (images.length === 0) {
          images.push('about-bag-frameless.png');
        }

        const rawCat = (cells[colCat] || '').trim();
        const catInfo = normalizeCategory(rawCat);
        const subCat = (cells[colSubCat] || '').trim();
        const desc = (cells[colDesc] || '').trim();
        const detRaw = (cells[colDetails] || '').trim();

        const details = detRaw
          .replace(/\r/g, '')
          .split('\n')
          .map(d => d.replace(/^[-•* \t]+/, '').trim())
          .filter(d => d.length > 0);

        let priceINR = 12500;
        let hasSheetPrice = false;
        if (colPrice !== -1 && cells[colPrice]) {
          const numOnly = cells[colPrice].replace(/[^0-9]/g, '');
          if (numOnly) {
            priceINR = parseInt(numOnly, 10);
            hasSheetPrice = true;
          }
        }

        parsedItems.push({
          id: generateStableId(name, i),
          name: name,
          images: images,
          category: rawCat || catInfo.display,
          categoryKey: catInfo.key,
          categoryDisplay: catInfo.display,
          subCategory: subCat,
          priceINR: priceINR,
          hasSheetPrice: hasSheetPrice,
          description: desc,
          details: details
        });
      }

      return parsedItems.length > 0 ? parsedItems : null;
    } catch (err) {
      console.error('[DeDegree Collection] Error parsing sheet response:', err);
      return null;
    }
  }

  // ==============================================================================
  // 4. Live Sync Engine & 5-Second Silent Polling
  // ==============================================================================
  async function syncGoogleSheetData(isInitial = false) {
    if (isSyncing) return;
    isSyncing = true;

    try {
      let parsed = null;
      let unauthorizedEncountered = false;

      // Multi-strategy endpoints: 1) requested tabName ('collection'), 2) default first tab
      const candidateUrls = [
        `https://docs.google.com/spreadsheets/d/${SHEET_CONFIG.sheetId}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(SHEET_CONFIG.tabName)}&_t=${Date.now()}`,
        `https://docs.google.com/spreadsheets/d/${SHEET_CONFIG.sheetId}/gviz/tq?tqx=out:json&_t=${Date.now()}`
      ];

      for (const url of candidateUrls) {
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 4500);

          const resp = await fetch(url, { signal: controller.signal, cache: 'no-store' });
          clearTimeout(timeoutId);

          if (resp.status === 401 || resp.status === 403) {
            unauthorizedEncountered = true;
            console.error(
              `[DeDegree Collection] Google Sheet is private/restricted (${resp.status} Unauthorized). ` +
              `Please open your Google Sheet (https://docs.google.com/spreadsheets/d/${SHEET_CONFIG.sheetId}), ` +
              `click 'Share' > set General Access to 'Anyone with the link' (Viewer).`
            );
            break;
          }

          if (resp.ok) {
            const text = await resp.text();
            parsed = parseGoogleSheetResponse(text);
            if (parsed && parsed.length > 0) {
              break; // Found valid collection items!
            }
          }
        } catch (fetchErr) {
          if (fetchErr.name !== 'AbortError' && isInitial) {
            console.warn('[DeDegree Collection] Fetch attempt warning:', fetchErr.message);
          }
        }
      }

      if (unauthorizedEncountered) {
        return;
      }

      if (parsed && parsed.length > 0) {
        const newFingerprint = computeDataFingerprint(parsed);

        // Smart Diff Checking: Only touch DOM if Google Sheet content actually changed
        if (newFingerprint !== lastDataFingerprint) {
          lastDataFingerprint = newFingerprint;
          currentItems = parsed;

          // 1. Asynchronously persist to IndexedDB
          idbSet(IDB_CONFIG.dataKey, {
            timestamp: Date.now(),
            fingerprint: newFingerprint,
            items: parsed,
            count: parsed.length
          });

          // 2. Also keep localStorage as a secondary fallback
          try {
            localStorage.setItem(SHEET_CONFIG.cacheKey, JSON.stringify({
              timestamp: Date.now(),
              fingerprint: newFingerprint,
              items: parsed
            }));

            // Sync with cross-page product cache
            const savedProds = JSON.parse(localStorage.getItem('degree_cached_products') || '{}');
            parsed.forEach(item => {
              if (item && item.id) {
                savedProds[item.id] = {
                  id: item.id,
                  title: item.name || item.title || 'Bespoke Creation',
                  leather: item.subCategory || item.categoryDisplay || 'Bespoke Edition',
                  priceINR: item.priceINR || 0,
                  originalPriceINR: 0,
                  image: (item.images && item.images[0]) || item.image || 'about-bag-frameless.png',
                  category: item.categoryKey || 'all',
                  categoryTitle: item.categoryDisplay || 'Bespoke'
                };
              }
            });
            localStorage.setItem('degree_cached_products', JSON.stringify(savedProds));
          } catch (e) {}

          // 3. Register items with global app state if loaded
          if (typeof window.DegreeRegisterProduct === 'function') {
            parsed.forEach(item => window.DegreeRegisterProduct(item));
          }

          // 4. Seamlessly update UI
          renderSideFilterDrawer(currentItems);
          renderProducts(currentItems);

          // 5. If modal is currently open, smoothly refresh its details in place
          updateOpenModalIfActive(currentItems);
        }
      }
    } catch (err) {
      if (err.name !== 'AbortError' && isInitial) {
        console.warn('[DeDegree Collection] Sheet sync check failed:', err.message);
      }
    } finally {
      isSyncing = false;
    }
  }

  function startSilentPolling() {
    if (syncTimer) clearInterval(syncTimer);

    syncTimer = setInterval(() => {
      // Background poll only when page is visible to conserve client resources
      if (!document.hidden) {
        syncGoogleSheetData();
      }
    }, SHEET_CONFIG.pollIntervalMs);

    // Immediate check when user tabs back into the page (e.g. after editing sheet)
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        syncGoogleSheetData();
      }
    });

    window.addEventListener('online', () => {
      syncGoogleSheetData();
    });
  }

  // ==============================================================================
  // 5. Filtering & UI Rendering
  // ==============================================================================
  function getFilteredItems(items) {
    return items.filter(item => {
      const matchCat = activeCategoryKey === 'all' || item.categoryKey === activeCategoryKey;
      const matchSub = activeSubCategory === 'all' || (item.subCategory && item.subCategory.toLowerCase() === activeSubCategory.toLowerCase());
      return matchCat && matchSub;
    });
  }

  function openSideFilter() {
    const overlay = document.getElementById('sideFilterOverlay');
    if (overlay) {
      overlay.classList.add('active');
      overlay.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
    }
  }

  function closeSideFilter() {
    const overlay = document.getElementById('sideFilterOverlay');
    if (overlay) {
      overlay.classList.remove('active');
      overlay.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
    }
  }

  function renderSideFilterDrawer(items) {
    const catListContainer = document.getElementById('sideFilterCategoryList');
    const subCatListContainer = document.getElementById('sideFilterSubCategoryList');
    const subCatSection = document.getElementById('sideFilterSubCatSection');
    const filterActivePill = document.getElementById('filterActivePill');
    const floatingBadge = document.getElementById('floatingFilterBadge');

    // 1. Unique Categories
    const categoryMap = new Map();
    items.forEach(item => {
      if (!categoryMap.has(item.categoryKey)) {
        categoryMap.set(item.categoryKey, {
          key: item.categoryKey,
          display: item.categoryDisplay,
          count: 0
        });
      }
      categoryMap.get(item.categoryKey).count++;
    });

    const categories = Array.from(categoryMap.values());

    if (catListContainer) {
      let catHtml = `
        <button type="button" class="side-filter-option-btn ${activeCategoryKey === 'all' ? 'active' : ''}" data-cat="all">
          <span class="side-filter-radio"></span>
          <span class="side-filter-opt-name">All Collections</span>
          <span class="side-filter-opt-count">${items.length}</span>
        </button>
      `;

      categories.forEach(cat => {
        const isActive = activeCategoryKey === cat.key;
        catHtml += `
          <button type="button" class="side-filter-option-btn ${isActive ? 'active' : ''}" data-cat="${cat.key}">
            <span class="side-filter-radio"></span>
            <span class="side-filter-opt-name">${cat.display}</span>
            <span class="side-filter-opt-count">${cat.count}</span>
          </button>
        `;
      });

      catListContainer.innerHTML = catHtml;

      catListContainer.querySelectorAll('.side-filter-option-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const cat = btn.getAttribute('data-cat') || 'all';
          activeCategoryKey = cat;
          activeSubCategory = 'all';
          applyFilters();
        });
      });
    }

    // 2. Sub-Categories (filtered by current category, or all)
    const relevantItems = activeCategoryKey === 'all' 
      ? items 
      : items.filter(it => it.categoryKey === activeCategoryKey);

    const subCategoryMap = new Map();
    relevantItems.forEach(item => {
      if (item.subCategory && item.subCategory.trim()) {
        const subClean = item.subCategory.trim();
        const subKey = subClean.toLowerCase();
        if (!subCategoryMap.has(subKey)) {
          subCategoryMap.set(subKey, {
            key: subKey,
            display: subClean,
            count: 0
          });
        }
        subCategoryMap.get(subKey).count++;
      }
    });

    const subCategories = Array.from(subCategoryMap.values());

    if (subCatListContainer && subCatSection) {
      if (subCategories.length > 0) {
        subCatSection.style.display = 'block';
        let subHtml = `
          <button type="button" class="side-filter-option-btn ${activeSubCategory === 'all' ? 'active' : ''}" data-subcat="all">
            <span class="side-filter-radio"></span>
            <span class="side-filter-opt-name">All Types</span>
            <span class="side-filter-opt-count">${relevantItems.length}</span>
          </button>
        `;

        subCategories.forEach(sub => {
          const isActive = activeSubCategory.toLowerCase() === sub.key;
          subHtml += `
            <button type="button" class="side-filter-option-btn ${isActive ? 'active' : ''}" data-subcat="${sub.key}">
              <span class="side-filter-radio"></span>
              <span class="side-filter-opt-name">${sub.display}</span>
              <span class="side-filter-opt-count">${sub.count}</span>
            </button>
          `;
        });

        subCatListContainer.innerHTML = subHtml;

        subCatListContainer.querySelectorAll('.side-filter-option-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            const sub = btn.getAttribute('data-subcat') || 'all';
            activeSubCategory = sub;
            applyFilters();
          });
        });
      } else {
        subCatSection.style.display = 'none';
      }
    }

    // 3. Update Toolbar Pills & Counts
    const filtered = getFilteredItems(items);

    if (filterActivePill) {
      if (activeCategoryKey === 'all' && activeSubCategory === 'all') {
        filterActivePill.textContent = 'All';
      } else if (activeSubCategory !== 'all') {
        filterActivePill.textContent = `${activeSubCategory}`;
      } else {
        const catObj = categories.find(c => c.key === activeCategoryKey);
        filterActivePill.textContent = catObj ? catObj.display : 'Filtered';
      }
    }

    if (floatingBadge) {
      floatingBadge.textContent = filtered.length;
    }
  }

  function applyFilters() {
    renderSideFilterDrawer(currentItems);
    renderProducts(currentItems);

    const url = new URL(window.location.href);
    if (activeCategoryKey === 'all') {
      url.searchParams.delete('col');
      url.searchParams.delete('cat');
      url.searchParams.delete('gender');
    } else {
      url.searchParams.set('col', activeCategoryKey);
    }
    if (activeSubCategory !== 'all') {
      url.searchParams.set('sub', activeSubCategory);
    } else {
      url.searchParams.delete('sub');
    }
    window.history.replaceState({}, '', url.toString());
  }

  function isItemWishlisted(id) {
    if (typeof window.DegreeIsWishlisted === 'function') {
      return window.DegreeIsWishlisted(id);
    }
    try {
      const saved = localStorage.getItem('degree_wishlist');
      if (saved) {
        const arr = JSON.parse(saved);
        return Array.isArray(arr) && arr.includes(id);
      }
    } catch(e) {}
    return false;
  }

  function isUserLoggedIn() {
    if (typeof window.DegreeIsLoggedIn === 'function') {
      return window.DegreeIsLoggedIn();
    }
    try {
      const u = localStorage.getItem('degree_vip_user');
      if (u) {
        const parsed = JSON.parse(u);
        return !!(parsed && parsed.email);
      }
    } catch(e) {}
    return false;
  }

  function requireUserAuth(promptMsg = 'Please sign in to proceed') {
    if (typeof window.DegreeRequireAuth === 'function') {
      return window.DegreeRequireAuth(promptMsg);
    }
    if (isUserLoggedIn()) return true;
    const loginModal = document.getElementById('loginModalOverlay');
    if (loginModal) loginModal.classList.add('active');
    return false;
  }

  // ==============================================================================
  // 6. Cart Quantity & Inline Stepper Helpers
  // ==============================================================================
  function getItemCartQuantity(itemId) {
    if (typeof window.DegreeGetCartQuantity === 'function') {
      return parseInt(window.DegreeGetCartQuantity(itemId), 10) || 0;
    }
    try {
      const saved = localStorage.getItem('degree_cart');
      if (saved) {
        const cart = JSON.parse(saved);
        if (Array.isArray(cart)) {
          const found = cart.find(c => c.id === itemId);
          return found ? (parseInt(found.quantity, 10) || 0) : 0;
        }
      }
    } catch(e) {}
    return 0;
  }

  function setItemCartQuantity(item, newQty) {
    let resultQty = Math.max(0, newQty);
    if (typeof window.DegreeSetCartQuantity === 'function') {
      resultQty = window.DegreeSetCartQuantity(item, resultQty);
    } else {
      try {
        const saved = localStorage.getItem('degree_cart');
        let cart = saved ? JSON.parse(saved) : [];
        if (!Array.isArray(cart)) cart = [];
        const idx = cart.findIndex(c => c.id === item.id);

        if (resultQty <= 0) {
          if (idx > -1) cart.splice(idx, 1);
        } else {
          if (idx > -1) {
            cart[idx].quantity = resultQty;
          } else {
            cart.push({
              id: item.id,
              title: item.name,
              variant: item.subCategory || item.categoryDisplay || 'Bespoke Edition',
              priceINR: item.priceINR || 12500,
              quantity: resultQty,
              image: (item.images && item.images[0]) || 'about-bag-frameless.png'
            });
          }
        }
        localStorage.setItem('degree_cart', JSON.stringify(cart));
        const totalCount = cart.reduce((sum, c) => sum + (parseInt(c.quantity, 10) || 0), 0);
        document.querySelectorAll('#cartCountBadge, #cartTriggerBtn .cart-count-badge').forEach(b => {
          if (b.id === 'wishlistCountBadge' || b.closest('#wishlistTriggerBtn')) return;
          b.textContent = totalCount;
          b.classList.toggle('badge-zero', totalCount <= 0);
        });
        window.dispatchEvent(new CustomEvent('degree:cart-updated', { detail: { id: item.id, quantity: resultQty, cart: cart } }));
      } catch(err) {
        console.error(err);
      }
    }

    // Instantly refresh slots across card and modal
    updateCardActionSlot(item.id);
    updateModalActionSlot(item.id);
    return resultQty;
  }

  function renderCardActionSlot(item) {
    const qty = getItemCartQuantity(item.id);
    if (qty > 0) {
      return `
        <div class="col-card-qty-stepper" data-id="${item.id}">
          <button type="button" class="col-qty-step-btn col-qty-minus" data-action="col-qty-minus" data-id="${item.id}" title="Decrease quantity" aria-label="Decrease quantity">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
              <line x1="5" y1="12" x2="19" y2="12"></line>
            </svg>
          </button>
          <span class="col-qty-step-val">${qty}</span>
          <button type="button" class="col-qty-step-btn col-qty-plus" data-action="col-qty-plus" data-id="${item.id}" title="Increase quantity" aria-label="Increase quantity">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
              <line x1="12" y1="5" x2="12" y2="19"></line>
              <line x1="5" y1="12" x2="19" y2="12"></line>
            </svg>
          </button>
        </div>
      `;
    }

    return `
      <button type="button" class="btn-col-action-addbag" data-action="add-bag" data-id="${item.id}" title="Add to Bag">
        <span>ADD TO BAG +</span>
      </button>
    `;
  }

  function renderModalActionSlot(item) {
    const qty = getItemCartQuantity(item.id);
    if (qty > 0) {
      return `
        <div class="col-modal-qty-stepper" data-id="${item.id}">
          <button type="button" class="col-qty-step-btn col-qty-minus" data-action="modal-qty-minus" data-id="${item.id}" title="Decrease quantity" aria-label="Decrease quantity">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
              <line x1="5" y1="12" x2="19" y2="12"></line>
            </svg>
          </button>
          <span class="col-qty-step-val">${qty}</span>
          <button type="button" class="col-qty-step-btn col-qty-plus" data-action="modal-qty-plus" data-id="${item.id}" title="Increase quantity" aria-label="Increase quantity">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
              <line x1="12" y1="5" x2="12" y2="19"></line>
              <line x1="5" y1="12" x2="19" y2="12"></line>
            </svg>
          </button>
        </div>
      `;
    }

    return `
      <button type="button" class="btn-col-modal-addbag" data-action="modal-add-bag" data-id="${item.id}" title="Add to Bag">
        <span>ADD TO BAG +</span>
      </button>
    `;
  }

  function updateCardActionSlot(itemId) {
    const slot = document.querySelector(`.col-card-action-slot[data-slot-id="${itemId}"]`);
    if (!slot) return;
    const item = currentItems.find(p => p.id === itemId);
    if (!item) return;

    slot.innerHTML = renderCardActionSlot(item);
    bindCardSlotListeners(slot, item);
  }

  function bindCardSlotListeners(slot, item) {
    const addBtn = slot.querySelector('[data-action="add-bag"]');
    if (addBtn) {
      addBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!requireUserAuth('Please sign in to add pieces to your bag')) {
          return;
        }
        setItemCartQuantity(item, 1);
      });
    }

    const plusBtn = slot.querySelector('[data-action="col-qty-plus"]');
    if (plusBtn) {
      plusBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!requireUserAuth('Please sign in to manage your bag')) {
          return;
        }
        const current = getItemCartQuantity(item.id);
        setItemCartQuantity(item, current + 1);
      });
    }

    const minusBtn = slot.querySelector('[data-action="col-qty-minus"]');
    if (minusBtn) {
      minusBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const current = getItemCartQuantity(item.id);
        setItemCartQuantity(item, current - 1);
      });
    }
  }

  function updateModalActionSlot(itemId) {
    const slot = document.querySelector(`.col-modal-action-slot[data-modal-slot-id="${itemId}"]`);
    if (!slot) return;
    const item = currentItems.find(p => p.id === itemId);
    if (!item) return;

    slot.innerHTML = renderModalActionSlot(item);
    bindModalSlotListeners(slot, item);
  }

  function bindModalSlotListeners(slot, item) {
    const addBtn = slot.querySelector('[data-action="modal-add-bag"]');
    if (addBtn) {
      addBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!requireUserAuth('Please sign in to add pieces to your bag')) {
          return;
        }
        setItemCartQuantity(item, 1);
      });
    }

    const plusBtn = slot.querySelector('[data-action="modal-qty-plus"]');
    if (plusBtn) {
      plusBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!requireUserAuth('Please sign in to manage your bag')) {
          return;
        }
        const current = getItemCartQuantity(item.id);
        setItemCartQuantity(item, current + 1);
      });
    }

    const minusBtn = slot.querySelector('[data-action="modal-qty-minus"]');
    if (minusBtn) {
      minusBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const current = getItemCartQuantity(item.id);
        setItemCartQuantity(item, current - 1);
      });
    }
  }

  function optimizeCloudinaryUrl(url, width = 700) {
    if (!url || typeof url !== 'string') return url;
    if (url.includes('res.cloudinary.com') && url.includes('/image/upload/') && !url.includes('/f_auto')) {
      return url.replace('/image/upload/', `/image/upload/f_auto,q_auto,w_${width}/`);
    }
    return url;
  }

  // ==============================================================================
  // 7. Product Cards Rendering
  // ==============================================================================
  function renderProducts(items) {
    const grid = document.getElementById('collectionGrid');
    const emptyState = document.getElementById('collectionEmpty');
    if (!grid) return;

    const filtered = getFilteredItems(items);

    if (filtered.length === 0) {
      grid.innerHTML = '';
      grid.classList.remove('few-items');
      if (emptyState) emptyState.style.display = 'block';
      return;
    }

    if (emptyState) emptyState.style.display = 'none';
    grid.classList.toggle('few-items', filtered.length < 4);
    const tb = document.querySelector('.collection-toolbar-bar');
    if (tb) {
      tb.classList.toggle('toolbar-cols-3', filtered.length === 3);
      tb.classList.toggle('toolbar-cols-2', filtered.length > 0 && filtered.length <= 2);
    }

    grid.innerHTML = filtered.map(item => {
      const rawPrimaryImg = item.images[0] || 'about-bag-frameless.png';
      const primaryImg = optimizeCloudinaryUrl(rawPrimaryImg, 700);
      const secondaryImg = item.images[1] ? optimizeCloudinaryUrl(item.images[1], 700) : '';
      const isWishlisted = isItemWishlisted(item.id);
      const formattedPrice = (item.hasSheetPrice && item.priceINR)
        ? `₹${Number(item.priceINR).toLocaleString('en-IN')}`
        : '';

      return `
        <article class="col-card" data-id="${item.id}" data-cat="${item.categoryKey}">
          <div class="col-card-media-wrap">
            ${item.subCategory ? `<span class="col-card-editorial-tag">${item.subCategory}</span>` : ''}

            <button type="button" class="wishlist-toggle-btn ${isWishlisted ? 'active' : ''}" 
                    data-id="${item.id}" 
                    title="Save to Wishlist" 
                    aria-label="Save to Wishlist">
              <svg width="16" height="16" fill="${isWishlisted ? '#d93d3d' : 'none'}" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"></path>
              </svg>
            </button>

            <div class="col-card-img-holder ${item.images.length > 1 ? 'has-secondary' : ''}" data-action="view-modal" data-id="${item.id}">
              <img src="${primaryImg}" alt="${item.name}" class="col-card-img col-card-img-primary" id="img-${item.id}" decoding="async">
              ${item.images.length > 1 ? `
                <img src="${secondaryImg}" alt="${item.name} Alternate View" class="col-card-img col-card-img-secondary" id="img-sec-${item.id}" loading="lazy" decoding="async">
              ` : ''}
            </div>
          </div>

          <div class="col-card-content">
            <h3 class="col-card-title" data-action="view-modal" data-id="${item.id}">${item.name}</h3>

            ${formattedPrice ? `<div class="col-card-price">${formattedPrice}</div>` : ''}

            <div class="col-card-meta-row">
              <span class="col-card-collection-label">Collection: ${item.categoryDisplay}</span>
              <button type="button" class="col-card-view-details" data-action="view-modal" data-id="${item.id}" title="View details and full specifications">
                <span>Details</span>
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="9 18 15 12 9 6"></polyline>
                </svg>
              </button>
            </div>

            ${item.images.length > 1 ? `
              <div class="col-card-angles-bar" aria-label="Product views">
                ${item.images.map((img, idx) => `
                  <button type="button" class="col-card-angle-thumb ${idx === 0 ? 'active' : ''}" 
                          data-target-id="${item.id}" 
                          data-src="${optimizeCloudinaryUrl(img, 700)}" 
                          title="View Angle ${idx + 1}"
                          aria-label="Angle ${idx + 1}">
                    <img src="${optimizeCloudinaryUrl(img, 140)}" alt="Angle ${idx + 1}" loading="lazy" decoding="async">
                  </button>
                `).join('')}
              </div>
            ` : ''}
          </div>

          <div class="col-card-action-bar">
            <div class="col-card-action-slot" data-slot-id="${item.id}">
              ${renderCardActionSlot(item)}
            </div>
          </div>
        </article>
      `;
    }).join('');

    // Angle switcher thumbnail click handler
    grid.querySelectorAll('.col-card-angle-thumb').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const targetId = btn.getAttribute('data-target-id');
        const newSrc = btn.getAttribute('data-src');
        const imgEl = document.getElementById(`img-${targetId}`);
        const secImgEl = document.getElementById(`img-sec-${targetId}`);
        const item = items.find(p => p.id === targetId);

        if (imgEl && newSrc) {
          imgEl.src = newSrc;

          if (secImgEl && item && item.images && item.images.length > 1) {
            const curIdx = item.images.indexOf(newSrc);
            const nextIdx = (curIdx >= 0 ? curIdx + 1 : 1) % item.images.length;
            secImgEl.src = item.images[nextIdx];
          }

          const parent = btn.parentElement;
          if (parent) {
            parent.querySelectorAll('.col-card-angle-thumb').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
          }
        }
      });
    });

    // Wishlist Heart Click Handler
    grid.querySelectorAll('.wishlist-toggle-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!requireUserAuth('Please sign in to save pieces to your wishlist')) {
          return;
        }
        const itemId = btn.getAttribute('data-id');
        const item = items.find(p => p.id === itemId);
        if (!item) return;

        let activeNow = false;
        if (typeof window.DegreeToggleWishlist === 'function') {
          activeNow = window.DegreeToggleWishlist(item);
        } else {
          try {
            const saved = localStorage.getItem('degree_wishlist');
            let list = saved ? JSON.parse(saved) : [];
            if (!Array.isArray(list)) list = [];
            const idx = list.indexOf(item.id);
            if (idx > -1) {
              list.splice(idx, 1);
              activeNow = false;
            } else {
              list.push(item.id);
              activeNow = true;
            }
            localStorage.setItem('degree_wishlist', JSON.stringify(list));
            document.querySelectorAll('#wishlistCountBadge').forEach(b => b.textContent = list.length);
          } catch(err) {
            console.error(err);
          }
        }

        btn.classList.toggle('active', activeNow);
        const svg = btn.querySelector('svg');
        if (svg) svg.setAttribute('fill', activeNow ? '#d93d3d' : 'none');
      });
    });

    // WhatsApp Order Button Auth Guard
    grid.querySelectorAll('.btn-col-action-whatsapp').forEach(btn => {
      btn.addEventListener('click', (e) => {
        if (!requireUserAuth('Please sign in to order this handcrafted piece')) {
          e.preventDefault();
          e.stopPropagation();
        }
      });
    });

    // Bind Card Add-to-Bag / Quantity Stepper Slot Listeners
    grid.querySelectorAll('.col-card-action-slot').forEach(slot => {
      const itemId = slot.getAttribute('data-slot-id');
      const item = items.find(p => p.id === itemId);
      if (item) bindCardSlotListeners(slot, item);
    });

    // Modal Click Triggers
    grid.querySelectorAll('[data-action="view-modal"]').forEach(trigger => {
      trigger.addEventListener('click', () => {
        const itemId = trigger.getAttribute('data-id');
        openModal(itemId);
      });
    });
  }

  // ==============================================================================
  // 7. Quick View / Full Specifications Modal
  // ==============================================================================
  // Helper to switch image in modal with smooth crossfade & active thumbnail sync
  function setModalActiveImage(idx, crossfade = true) {
    const modalContent = document.getElementById('collectionDetailContent');
    if (!modalContent || !currentModalImages.length) return;

    currentModalIndex = (idx >= 0 && idx < currentModalImages.length) ? idx : 0;
    const mainImg = modalContent.querySelector('#modalMainImg');
    const thumbs = modalContent.querySelectorAll('.col-modal-thumb');
    if (!mainImg) return;

    if (crossfade) {
      mainImg.style.opacity = '0.35';
      mainImg.style.transform = 'scale(0.985)';
      setTimeout(() => {
        mainImg.src = currentModalImages[currentModalIndex];
        mainImg.style.opacity = '1';
        mainImg.style.transform = 'scale(1)';
      }, 180);
    } else {
      mainImg.src = currentModalImages[currentModalIndex];
      mainImg.style.opacity = '1';
      mainImg.style.transform = 'scale(1)';
    }

    thumbs.forEach((th, i) => {
      th.classList.toggle('active', i === currentModalIndex);
    });
  }

  // 3-second rotational slideshow
  function startModalSlideshow() {
    clearInterval(modalSlideshowTimer);
    if (currentModalImages.length > 1) {
      modalSlideshowTimer = setInterval(() => {
        const nextIdx = (currentModalIndex + 1) % currentModalImages.length;
        setModalActiveImage(nextIdx, true);
      }, 3000);
    }
  }

  function openModal(itemOrId) {
    const modal = document.getElementById('collectionDetailModal');
    const modalContent = document.getElementById('collectionDetailContent');
    if (!modal || !modalContent) return false;

    // Always fetch the freshest item data from currentItems
    const id = typeof itemOrId === 'string' ? itemOrId : (itemOrId && itemOrId.id);
    let item = currentItems.find(p => p.id === id);
    if (!item && typeof itemOrId === 'object' && itemOrId) {
      item = itemOrId;
    }
    if (!item && typeof itemOrId === 'string') {
      item = currentItems.find(p => 
        (p.name && p.name.trim().toLowerCase() === itemOrId.trim().toLowerCase()) ||
        (p.title && p.title.trim().toLowerCase() === itemOrId.trim().toLowerCase())
      );
    }
    if (!item) return false;

    activeModalItemId = item.id;
    currentModalImages = (item.images && item.images.length > 0 ? item.images : (item.image ? [item.image] : ['about-bag-frameless.png'])).map(u => optimizeCloudinaryUrl(u, 1200));
    currentModalIndex = 0;
    clearInterval(modalSlideshowTimer);

    const primaryImg = currentModalImages[0];
    const isWishlisted = isItemWishlisted(item.id);
    const itemName = item.name || item.title || 'Handcrafted Leather Piece';
    const itemCatDisplay = item.categoryDisplay || item.category || 'Signature Collection';
    const itemDesc = item.description || 'A timeless, meticulously handcrafted luxury piece from De Degree.';
    const itemDetails = (item.details && Array.isArray(item.details)) ? item.details : ((item.specs && Array.isArray(item.specs)) ? item.specs : []);
    const whatsappText = encodeURIComponent(
      `Hello De Degree, I would like to order the handcrafted "${itemName}" (${itemCatDisplay}${item.subCategory ? ' • ' + item.subCategory : ''}). Image: ${primaryImg}`
    );

    const modalPriceHtml = (item.hasSheetPrice && item.priceINR)
      ? `<div class="col-modal-price-row">
           <span class="col-modal-price">₹${Number(item.priceINR).toLocaleString('en-IN')}</span>
           <span class="col-modal-tax-note">Inclusive of all taxes</span>
         </div>`
      : '';

    modalContent.innerHTML = `
      <div class="col-modal-page-shell">
        <div class="col-modal-topbar">
          <nav class="col-modal-breadcrumb" aria-label="Breadcrumb">
            <button type="button" class="col-modal-crumb-link" data-action="modal-back">Collections</button>
            <span class="col-modal-crumb-sep">/</span>
            <span class="col-modal-crumb-cat">${itemCatDisplay}</span>
            ${item.subCategory ? `<span class="col-modal-crumb-sep">/</span><span class="col-modal-crumb-sub">${item.subCategory}</span>` : ''}
            <span class="col-modal-crumb-sep">/</span>
            <span class="col-modal-breadcrumb-current">${itemName}</span>
          </nav>
        </div>

        <div class="col-modal-layout">
          <!-- Left Media Gallery (Mai Soli Vertical Thumbs + Studio Stage) -->
          <div class="col-modal-media ${currentModalImages.length <= 1 ? 'single-image' : ''}">
            ${currentModalImages.length > 1 ? `
              <div class="col-modal-gallery-thumbs" aria-label="Product angles">
                ${currentModalImages.map((img, idx) => `
                  <button type="button" class="col-modal-thumb ${idx === 0 ? 'active' : ''}" 
                          data-img="${img}" 
                          title="View Angle ${idx + 1}"
                          aria-label="Angle ${idx + 1}">
                    <img src="${optimizeCloudinaryUrl(img, 180)}" alt="${itemName} View ${idx + 1}">
                  </button>
                `).join('')}
              </div>
            ` : ''}

            <div class="col-modal-main-img-box">
              <button type="button" class="wishlist-toggle-btn col-modal-wishlist-btn ${isWishlisted ? 'active' : ''}" 
                      data-id="${item.id}" 
                      title="Save to Wishlist" 
                      aria-label="Save to Wishlist">
                <svg width="17" height="17" fill="${isWishlisted ? '#d93d3d' : 'none'}" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"></path>
                </svg>
              </button>

              ${currentModalImages.length > 1 ? `
                <button type="button" class="col-modal-nav-arrow prev" data-action="modal-prev-img" aria-label="Previous image">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">
                    <polyline points="15 18 9 12 15 6"></polyline>
                  </svg>
                </button>
                <button type="button" class="col-modal-nav-arrow next" data-action="modal-next-img" aria-label="Next image">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">
                    <polyline points="9 18 15 12 9 6"></polyline>
                  </svg>
                </button>
              ` : ''}

              <img src="${primaryImg}" alt="${itemName}" id="modalMainImg" class="col-modal-main-image">
            </div>
          </div>

          <!-- Right Editorial Product Details & Actions -->
          <div class="col-modal-info">
            <div class="col-modal-kicker-row">
              <span class="col-modal-kicker">${itemCatDisplay}</span>
              ${item.subCategory ? `<span class="col-modal-kicker-dot">·</span><span class="col-modal-subcat-inline">${item.subCategory}</span>` : ''}
            </div>

            <h2 class="col-modal-title">${itemName}</h2>
            ${modalPriceHtml}

            <div class="col-modal-cta-row">
              <div class="col-modal-action-slot" data-modal-slot-id="${item.id}">
                ${renderModalActionSlot(item)}
              </div>

              <a href="https://wa.me/${SHEET_CONFIG.whatsappNumber}?text=${whatsappText}" 
                 target="_blank" 
                 rel="noopener" 
                 id="colModalOrderBtn"
                 class="btn-col-modal-whatsapp"
                 title="Order via WhatsApp">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2zm.01 1.67c2.2 0 4.26.86 5.82 2.42a8.225 8.225 0 0 1 2.41 5.83c0 4.54-3.7 8.24-8.24 8.24-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.196 8.196 0 0 1-1.26-4.36c0-4.54 3.7-8.24 8.24-8.24zm4.52 11.66c-.25-.13-1.47-.72-1.7-.81-.23-.08-.39-.13-.56.13-.17.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.13-1.06-.39-2.03-1.25-.75-.67-1.26-1.5-1.41-1.75-.14-.25-.02-.39.11-.51.11-.11.25-.29.38-.44.13-.14.17-.25.25-.42.08-.17.04-.31-.02-.44-.06-.13-.56-1.35-.77-1.85-.2-.49-.41-.42-.56-.43h-.48c-.17 0-.44.06-.67.31-.23.25-.88.86-.88 2.1 0 1.24.9 2.44 1.03 2.61.13.17 1.78 2.71 4.3 3.8.6.26 1.07.41 1.43.53.6.19 1.15.16 1.58.1.48-.07 1.47-.6 1.68-1.18.21-.58.21-1.07.15-1.18-.06-.1-.23-.17-.48-.29z"/>
                </svg>
                <span>ORDER VIA WHATSAPP</span>
              </a>
            </div>

            <!-- Collapsible Editorial Accordions (Mai Soli PDP Style) -->
            <div class="col-modal-accordions">
              <div class="col-modal-accordion is-open">
                <button type="button" class="col-modal-acc-trigger" aria-expanded="true">
                  <span>DESCRIPTION</span>
                  <span class="col-modal-acc-icon" aria-hidden="true"></span>
                </button>
                <div class="col-modal-acc-panel">
                  <div class="col-modal-acc-inner">
                    <p class="col-modal-text">${itemDesc}</p>
                  </div>
                </div>
              </div>

              ${itemDetails.length > 0 ? `
                <div class="col-modal-accordion is-open">
                  <button type="button" class="col-modal-acc-trigger" aria-expanded="true">
                    <span>SPECIFICATIONS &amp; DETAILING</span>
                    <span class="col-modal-acc-icon" aria-hidden="true"></span>
                  </button>
                  <div class="col-modal-acc-panel">
                    <div class="col-modal-acc-inner">
                      <ul class="col-modal-details-list">
                        ${itemDetails.map(d => `
                          <li>
                            <span class="col-modal-bullet"></span>
                            <span>${d}</span>
                          </li>
                        `).join('')}
                      </ul>
                    </div>
                  </div>
                </div>
              ` : ''}

              <div class="col-modal-accordion">
                <button type="button" class="col-modal-acc-trigger" aria-expanded="false">
                  <span>CARE GUIDE</span>
                  <span class="col-modal-acc-icon" aria-hidden="true"></span>
                </button>
                <div class="col-modal-acc-panel">
                  <div class="col-modal-acc-inner">
                    <ul class="col-modal-details-list">
                      <li><span class="col-modal-bullet"></span><span>Wipe gently with a clean, soft dry cotton cloth to remove dust.</span></li>
                      <li><span class="col-modal-bullet"></span><span>Keep away from water, oils, ink, harsh chemicals, and direct heat.</span></li>
                      <li><span class="col-modal-bullet"></span><span>Store inside the complimentary breathable dust bag when not in use.</span></li>
                    </ul>
                  </div>
                </div>
              </div>

              <div class="col-modal-accordion">
                <button type="button" class="col-modal-acc-trigger" aria-expanded="false">
                  <span>SHIPPING &amp; RETURNS</span>
                  <span class="col-modal-acc-icon" aria-hidden="true"></span>
                </button>
                <div class="col-modal-acc-panel">
                  <div class="col-modal-acc-inner">
                    <p class="col-modal-text">Insured dispatch typically takes 2-4 business days with live consignment tracking. For bespoke requests or dispatch assistance, contact dedegreebysarmistha@gmail.com.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    // Modal Wishlist Toggle
    const modalWishlistBtn = modalContent.querySelector('.col-modal-wishlist-btn');
    if (modalWishlistBtn) {
      modalWishlistBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!requireUserAuth('Please sign in to save pieces to your wishlist')) {
          return;
        }
        let activeNow = false;
        if (typeof window.DegreeToggleWishlist === 'function') {
          activeNow = window.DegreeToggleWishlist(item);
        } else {
          try {
            const saved = localStorage.getItem('degree_wishlist');
            let list = saved ? JSON.parse(saved) : [];
            if (!Array.isArray(list)) list = [];
            const idx = list.indexOf(item.id);
            if (idx > -1) {
              list.splice(idx, 1);
              activeNow = false;
            } else {
              list.push(item.id);
              activeNow = true;
            }
            localStorage.setItem('degree_wishlist', JSON.stringify(list));
            document.querySelectorAll('#wishlistCountBadge').forEach(b => b.textContent = list.length);
          } catch(err) {
            console.error(err);
          }
        }

        modalWishlistBtn.classList.toggle('active', activeNow);
        const svg = modalWishlistBtn.querySelector('svg');
        if (svg) svg.setAttribute('fill', activeNow ? '#d93d3d' : 'none');

        // Sync card button outside modal
        const cardBtn = document.querySelector(`.col-card[data-id="${item.id}"] .wishlist-toggle-btn`);
        if (cardBtn) {
          cardBtn.classList.toggle('active', activeNow);
          const cardSvg = cardBtn.querySelector('svg');
          if (cardSvg) cardSvg.setAttribute('fill', activeNow ? '#d93d3d' : 'none');
        }
      });
    }

    // Modal Add-to-Bag / Stepper Slot Handler
    const modalSlot = modalContent.querySelector('.col-modal-action-slot');
    if (modalSlot) {
      bindModalSlotListeners(modalSlot, item);
    }

    // Modal WhatsApp Order Button Auth Guard
    const modalOrderBtn = modalContent.querySelector('.btn-col-modal-whatsapp');
    if (modalOrderBtn) {
      modalOrderBtn.addEventListener('click', (e) => {
        if (!requireUserAuth('Please sign in to order this handcrafted piece')) {
          e.preventDefault();
          e.stopPropagation();
        }
      });
    }

    // Breadcrumb back button closes modal
    const crumbBackBtn = modalContent.querySelector('[data-action="modal-back"]');
    if (crumbBackBtn) {
      crumbBackBtn.addEventListener('click', closeModal);
    }

    // Accordions toggle
    modalContent.querySelectorAll('.col-modal-acc-trigger').forEach(btn => {
      btn.addEventListener('click', () => {
        const itemAcc = btn.closest('.col-modal-accordion');
        if (!itemAcc) return;
        const nextOpen = !itemAcc.classList.contains('is-open');
        itemAcc.classList.toggle('is-open', nextOpen);
        btn.setAttribute('aria-expanded', String(nextOpen));
      });
    });

    // Gallery prev / next arrows
    const prevImgBtn = modalContent.querySelector('[data-action="modal-prev-img"]');
    const nextImgBtn = modalContent.querySelector('[data-action="modal-next-img"]');
    if (prevImgBtn) {
      prevImgBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const prevIdx = (currentModalIndex - 1 + currentModalImages.length) % currentModalImages.length;
        setModalActiveImage(prevIdx, true);
        startModalSlideshow();
      });
    }
    if (nextImgBtn) {
      nextImgBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const nextIdx = (currentModalIndex + 1) % currentModalImages.length;
        setModalActiveImage(nextIdx, true);
        startModalSlideshow();
      });
    }

    // Modal Rotational Slideshow Setup
    modalContent.querySelectorAll('.col-modal-thumb').forEach((btn, idx) => {
      btn.addEventListener('click', () => {
        setModalActiveImage(idx, true);
        startModalSlideshow();
      });
    });

    const imgBox = modalContent.querySelector('.col-modal-main-img-box');
    if (imgBox) {
      imgBox.addEventListener('mouseenter', () => clearInterval(modalSlideshowTimer));
      imgBox.addEventListener('mouseleave', () => startModalSlideshow());
    }

    startModalSlideshow();

    modal.classList.add('active');
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeModal() {
    activeModalItemId = null;
    clearInterval(modalSlideshowTimer);
    modalSlideshowTimer = null;
    const modal = document.getElementById('collectionDetailModal');
    if (modal) {
      modal.classList.remove('active');
      modal.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
    }
    try {
      const url = new URL(window.location);
      if (url.searchParams.has('openItem') || url.searchParams.has('item')) {
        url.searchParams.delete('openItem');
        url.searchParams.delete('item');
        window.history.replaceState({}, '', url.pathname + (url.search ? url.search : ''));
      }
    } catch (e) {}
  }

  // Seamless in-place modal update if sheet changes while modal is open
  function updateOpenModalIfActive(items) {
    if (!activeModalItemId) return;
    const modal = document.getElementById('collectionDetailModal');
    if (!modal || !modal.classList.contains('active')) {
      activeModalItemId = null;
      return;
    }

    const updated = items.find(it => it.id === activeModalItemId);
    if (!updated) {
      closeModal();
      return;
    }

    const modalContent = document.getElementById('collectionDetailContent');
    if (!modalContent) return;

    // 1. Live Image & Thumbnails Synchronization
    const newImages = updated.images && updated.images.length > 0 ? [...updated.images] : ['about-bag-frameless.png'];
    const imagesChanged = newImages.join('|') !== currentModalImages.join('|');

    if (imagesChanged) {
      currentModalImages = newImages;
      if (currentModalIndex >= currentModalImages.length) {
        currentModalIndex = 0;
      }

      // Smoothly update the main image with crossfade
      const mainImg = modalContent.querySelector('#modalMainImg');
      if (mainImg) {
        mainImg.style.opacity = '0.35';
        mainImg.style.transform = 'scale(0.985)';
        setTimeout(() => {
          mainImg.src = currentModalImages[currentModalIndex];
          mainImg.alt = updated.name;
          mainImg.style.opacity = '1';
          mainImg.style.transform = 'scale(1)';
        }, 180);
      }

      // Update gallery thumbnails strip
      const mediaCol = modalContent.querySelector('.col-modal-media');
      if (mediaCol) {
        let galleryThumbs = mediaCol.querySelector('.col-modal-gallery-thumbs');
        if (currentModalImages.length > 1) {
          const thumbsHtml = currentModalImages.map((img, idx) => `
            <button type="button" class="col-modal-thumb ${idx === currentModalIndex ? 'active' : ''}" 
                    data-img="${img}" 
                    title="View Angle ${idx + 1}"
                    aria-label="Angle ${idx + 1}">
              <img src="${img}" alt="${updated.name} View ${idx + 1}">
            </button>
          `).join('');

          if (galleryThumbs) {
            galleryThumbs.innerHTML = thumbsHtml;
          } else {
            galleryThumbs = document.createElement('div');
            galleryThumbs.className = 'col-modal-gallery-thumbs';
            galleryThumbs.setAttribute('aria-label', 'Product angles');
            galleryThumbs.innerHTML = thumbsHtml;
            mediaCol.appendChild(galleryThumbs);
          }

          galleryThumbs.querySelectorAll('.col-modal-thumb').forEach((btn, idx) => {
            btn.addEventListener('click', () => {
              setModalActiveImage(idx, true);
              startModalSlideshow();
            });
          });
        } else if (galleryThumbs) {
          galleryThumbs.remove();
        }
      }

      // Restart rotational slideshow with new images
      startModalSlideshow();
    }

    // 2. Live Title Update
    const titleEl = modalContent.querySelector('.col-modal-title');
    if (titleEl && titleEl.textContent !== updated.name) {
      titleEl.textContent = updated.name;
    }
    const crumbTitleEl = modalContent.querySelector('.col-modal-breadcrumb-current');
    if (crumbTitleEl && crumbTitleEl.textContent !== updated.name) {
      crumbTitleEl.textContent = updated.name;
    }

    // 3. Live Category & Subcategory Update
    const kickerEl = modalContent.querySelector('.col-modal-kicker');
    if (kickerEl) kickerEl.textContent = updated.categoryDisplay;

    const subcatBadge = modalContent.querySelector('.col-modal-subcat-inline');
    if (subcatBadge && updated.subCategory) {
      subcatBadge.textContent = updated.subCategory;
    }

    // 4. Live Description Update
    const descEl = modalContent.querySelector('.col-modal-accordions .col-modal-text');
    if (descEl && descEl.textContent !== updated.description) {
      descEl.textContent = updated.description;
    }

    // 5. Live WhatsApp CTA Link Update
    const waBtn = modalContent.querySelector('.btn-col-modal-whatsapp');
    if (waBtn) {
      const primaryImg = currentModalImages[0] || 'about-bag-frameless.png';
      const whatsappText = encodeURIComponent(
        `Hello De Degree, I would like to order the handcrafted "${updated.name}" (${updated.categoryDisplay}${updated.subCategory ? ' • ' + updated.subCategory : ''}). Image: ${primaryImg}`
      );
      waBtn.href = `https://wa.me/${SHEET_CONFIG.whatsappNumber}?text=${whatsappText}`;
    }

    // 6. Live Specifications & Detailing List Update
    const detailsList = modalContent.querySelector('.col-modal-details-list');
    if (detailsList && updated.details) {
      detailsList.innerHTML = updated.details.map(d => `
        <li>
          <span class="col-modal-bullet"></span>
          <span>${d}</span>
        </li>
      `).join('');
    }

    // 7. Live Action Slot (Add to Bag / Stepper) Update
    updateModalActionSlot(updated.id);
  }

  // ==============================================================================
  // 8. Event Listeners & URL Routing
  // ==============================================================================
  function initFilterFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const colParam = params.get('col') || params.get('gender') || params.get('category');
    const subParam = params.get('sub');

    if (colParam) {
      const lower = colParam.toLowerCase();
      if (lower === 'ladies' || lower === 'women' || lower === 'womens') {
        activeCategoryKey = 'womens';
      } else if (lower === 'men' || lower === 'mens') {
        activeCategoryKey = 'mens';
      } else if (lower === 'essentials' || lower === 'everyday') {
        activeCategoryKey = 'essentials';
      } else if (lower === 'travel') {
        activeCategoryKey = 'travel';
      } else {
        activeCategoryKey = lower;
      }
    }

    if (subParam) {
      activeSubCategory = subParam.toLowerCase();
    }
  }

  function setupEventListeners() {
    const openBtn = document.getElementById('btnOpenSideFilter');
    const floatingBtn = document.getElementById('floatingSideFilterBtn');
    const closeBtn = document.getElementById('sideFilterCloseBtn');
    const applyBtn = document.getElementById('sideFilterApplyBtn');
    const overlay = document.getElementById('sideFilterOverlay');
    const resetCatBtn = document.getElementById('sideFilterResetCatBtn');
    const resetAllBtn = document.getElementById('sideFilterResetAllBtn');

    if (openBtn) openBtn.addEventListener('click', openSideFilter);
    if (floatingBtn) floatingBtn.addEventListener('click', openSideFilter);
    if (closeBtn) closeBtn.addEventListener('click', closeSideFilter);
    if (applyBtn) applyBtn.addEventListener('click', closeSideFilter);

    if (overlay) {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeSideFilter();
      });
    }

    if (resetCatBtn) {
      resetCatBtn.addEventListener('click', () => {
        activeCategoryKey = 'all';
        activeSubCategory = 'all';
        applyFilters();
      });
    }

    if (resetAllBtn) {
      resetAllBtn.addEventListener('click', () => {
        activeCategoryKey = 'all';
        activeSubCategory = 'all';
        applyFilters();
      });
    }

    const modal = document.getElementById('collectionDetailModal');
    const modalCloseBtn = document.getElementById('collectionDetailCloseBtn');
    if (modalCloseBtn) modalCloseBtn.addEventListener('click', closeModal);
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeSideFilter();
        closeModal();
      }
    });

    const resetEmptyBtn = document.getElementById('btnResetCollectionFilter');
    if (resetEmptyBtn) {
      resetEmptyBtn.addEventListener('click', () => {
        activeCategoryKey = 'all';
        activeSubCategory = 'all';
        applyFilters();
      });
    }

    // Dropdown links on current page
    document.querySelectorAll('a[href*="collections.html?"]').forEach(link => {
      link.addEventListener('click', (e) => {
        const href = link.getAttribute('href');
        const qIndex = href.indexOf('?');
        if (qIndex !== -1) {
          const params = new URLSearchParams(href.substring(qIndex));
          const colParam = params.get('col') || params.get('gender') || params.get('category');
          if (colParam) {
            e.preventDefault();
            const lower = colParam.toLowerCase();
            let targetKey = 'all';
            if (lower === 'ladies' || lower === 'women' || lower === 'womens') targetKey = 'womens';
            else if (lower === 'men' || lower === 'mens') targetKey = 'mens';
            else if (lower === 'essentials' || lower === 'everyday') targetKey = 'essentials';
            else if (lower === 'travel') targetKey = 'travel';
            else targetKey = lower;

            activeCategoryKey = targetKey;
            activeSubCategory = 'all';
            applyFilters();

            const targetEl = document.getElementById('collectionSheetSection');
            if (targetEl) {
              const topPos = targetEl.getBoundingClientRect().top + window.pageYOffset - 80;
              window.scrollTo({ top: Math.max(0, topPos), behavior: 'smooth' });
            }
          }
        }
      });
    });

    // Sync Action Slots across Card, Modal, and Cart Drawer in real time
    window.addEventListener('degree:cart-updated', (e) => {
      const changedId = e.detail && e.detail.id;
      if (changedId) {
        updateCardActionSlot(changedId);
        updateModalActionSlot(changedId);
      } else {
        document.querySelectorAll('.col-card-action-slot').forEach(slot => {
          const slotId = slot.getAttribute('data-slot-id');
          if (slotId) updateCardActionSlot(slotId);
        });
        document.querySelectorAll('.col-modal-action-slot').forEach(slot => {
          const slotId = slot.getAttribute('data-modal-slot-id');
          if (slotId) updateModalActionSlot(slotId);
        });
      }

      const totalCount = typeof window.DegreeGetTotalCartCount === 'function'
        ? window.DegreeGetTotalCartCount()
        : (function() {
            try {
              const saved = localStorage.getItem('degree_cart');
              if (saved) {
                const cart = JSON.parse(saved);
                if (Array.isArray(cart)) return cart.reduce((s, c) => s + (parseInt(c.quantity, 10) || 0), 0);
              }
            } catch(e) {}
            return 0;
          })();
      document.querySelectorAll('#cartCountBadge, #cartTriggerBtn .cart-count-badge').forEach(b => {
        if (b.id === 'wishlistCountBadge' || b.closest('#wishlistTriggerBtn')) return;
        b.textContent = totalCount;
        b.classList.toggle('badge-zero', totalCount <= 0);
      });
    });
  }

  // ==============================================================================
  // 9. Engine Initialization
  // ==============================================================================
  async function init() {
    const section = document.getElementById('collectionSheetSection');
    if (!section) return;

    // 1. Process URL routing
    initFilterFromUrl();

    // 2. High-speed Asynchronous Cache Reading via IndexedDB (with localStorage backup)
    let loadedFromCache = false;
    try {
      const cached = await idbGet(IDB_CONFIG.dataKey);
      if (cached && Array.isArray(cached.items) && cached.items.length > 0) {
        currentItems = cached.items;
        lastDataFingerprint = cached.fingerprint || computeDataFingerprint(currentItems);
        loadedFromCache = true;
      }
    } catch (err) {
      console.warn('[IndexedDB] Initial read failed:', err);
    }

    if (!loadedFromCache) {
      try {
        const localSaved = localStorage.getItem(SHEET_CONFIG.cacheKey);
        if (localSaved) {
          const parsed = JSON.parse(localSaved);
          if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0) {
            currentItems = parsed.items;
            lastDataFingerprint = parsed.fingerprint || computeDataFingerprint(currentItems);
            loadedFromCache = true;
          }
        }
      } catch (err) {}
    }

    if (!lastDataFingerprint) {
      lastDataFingerprint = computeDataFingerprint(currentItems);
    }

    // 3. Instant UI render (zero-latency initial paint)
    renderSideFilterDrawer(currentItems);
    renderProducts(currentItems);

    // Ensure all badges match current cart count on initial render
    const initialCartCount = typeof window.DegreeGetTotalCartCount === 'function'
      ? window.DegreeGetTotalCartCount()
      : (function() {
          try {
            const saved = localStorage.getItem('degree_cart');
            if (saved) {
              const cart = JSON.parse(saved);
              if (Array.isArray(cart)) return cart.reduce((s, c) => s + (parseInt(c.quantity, 10) || 0), 0);
            }
          } catch(e) {}
          return 0;
        })();
    document.querySelectorAll('#cartCountBadge, #cartTriggerBtn .cart-count-badge').forEach(b => {
      if (b.id === 'wishlistCountBadge' || b.closest('#wishlistTriggerBtn')) return;
      b.textContent = initialCartCount;
      b.classList.toggle('badge-zero', initialCartCount <= 0);
    });

    // 4. Attach event listeners
    setupEventListeners();

    // 5. Register with app.js global registry
    if (typeof window.DegreeRegisterProduct === 'function') {
      currentItems.forEach(item => window.DegreeRegisterProduct(item));
    }

    // Auto open modal from URL query param (?openItem=... or ?item=...)
    const urlParams = new URLSearchParams(window.location.search);
    const autoOpenId = urlParams.get('openItem') || urlParams.get('item');
    if (autoOpenId) {
      setTimeout(() => {
        openModal(autoOpenId);
      }, 120);
    }

    // 6. Perform initial live sync check with Google Sheet
    await syncGoogleSheetData(true);

    if (autoOpenId && (!activeModalItemId || activeModalItemId !== autoOpenId)) {
      openModal(autoOpenId);
    }

    // 7. Start 5-second silent polling loop
    startSilentPolling();
  }

  // Expose global methods
  window.DegreeSyncCollection = syncGoogleSheetData;
  window.DegreeOpenItemModal = openModal;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
