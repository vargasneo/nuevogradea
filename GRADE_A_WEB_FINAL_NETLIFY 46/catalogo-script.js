document.querySelectorAll('#year, [data-year]').forEach(el => el.textContent = new Date().getFullYear());
(() => {
  const CATALOG = window.GRADEA_CATALOG || [];
  let quoteAnimationTimer = null;
  let productRenderTimer = null;

  const state = {
    activeIndex: 0,
    sector: 'all',
    query: '',
    sort: 'featured',
    view: 'grid',
    quote: new Map(),
    step: 'products',
    lastOrderNumber: '',
    lastSummaryText: ''
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const normalize = (str='') => str.toString().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const money = (value) => new Intl.NumberFormat('es-MX', {style:'currency', currency:'MXN'}).format(value);
  const escapeHtml = (value='') => value.toString().replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[ch]));


  function showCatalogToast(message){
    let toast = document.querySelector('[data-catalog-toast]');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'catalog-toast catalog-toast-v56';
      toast.setAttribute('data-catalog-toast', '');
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      document.body.appendChild(toast);
    }
    toast.innerHTML = `<span>${escapeHtml(message)}</span><button type="button" data-toast-open-order>Ver pedido</button>`;
    toast.classList.add('is-visible');
    toast.querySelector('[data-toast-open-order]')?.addEventListener('click', () => openQuote());
    window.clearTimeout(showCatalogToast.timer);
    showCatalogToast.timer = window.setTimeout(() => toast.classList.remove('is-visible'), 2600);
  }



  const loader = $('[data-loader]');
  const loaderTitle = $('[data-loader-title]');
  const loaderStatus = $('[data-loader-status]');
  const loaderProgress = $('[data-loader-progress]');

  document.body.classList.add('is-loading');

  const LOADER_STAGES = [
    { title: 'Preparando catálogo foodservice', status: 'Categorías · Productos · Cotizador', target: 0.42 },
    { title: 'Cargando productos', status: 'Activando filtros y pedido', target: 0.72 },
    { title: 'Catálogo listo', status: 'Entrando al catálogo', target: 0.90 }
  ];

  let loaderStageIndex = 0;
  let loaderValue = 0;
  let loaderReady = false;
  let loaderClosed = false;
  const loaderStartedAt = performance.now();

  const setLoaderStage = (index) => {
    const safeIndex = Math.max(0, Math.min(index, LOADER_STAGES.length - 1));
    loaderStageIndex = safeIndex;
    const stage = LOADER_STAGES[safeIndex];
    if (loaderTitle) loaderTitle.textContent = stage.title;
    if (loaderStatus) loaderStatus.textContent = stage.status;
  };

  const closeLoader = () => {
    if (!loader || loaderClosed) return;
    loaderClosed = true;
    loader.classList.add('is-complete');
    if (loaderTitle) loaderTitle.textContent = 'Catálogo listo';
    if (loaderStatus) loaderStatus.textContent = 'Entrando al catálogo';
    if (loaderProgress) loaderProgress.style.setProperty('--loader-progress', '100%');
    window.setTimeout(() => {
      loader.classList.add('is-hidden');
      document.body.classList.remove('is-loading');
    }, 360);
  };

  const animateLoader = () => {
    if (!loader || loaderClosed) return;
    const elapsed = performance.now() - loaderStartedAt;
    if (!loaderReady) {
      if (elapsed > 760) setLoaderStage(1);
      if (elapsed > 1500) setLoaderStage(2);
    }
    const target = loaderReady ? 1 : LOADER_STAGES[loaderStageIndex].target;
    loaderValue += (target - loaderValue) * (loaderReady ? 0.16 : 0.035);
    if (loaderProgress) loaderProgress.style.setProperty('--loader-progress', `${Math.min(100, Math.round(loaderValue * 100))}%`);
    if (loaderReady && loaderValue > 0.986) {
      closeLoader();
      return;
    }
    window.requestAnimationFrame(animateLoader);
  };

  const finishLoader = () => {
    if (loaderReady) return;
    const minDuration = 900;
    const elapsed = performance.now() - loaderStartedAt;
    const wait = Math.max(0, minDuration - elapsed);
    window.setTimeout(() => {
      loaderReady = true;
      if (loaderTitle) loaderTitle.textContent = 'Catálogo listo';
      if (loaderStatus) loaderStatus.textContent = 'Entrando al catálogo';
    }, wait);
  };

  setLoaderStage(0);
  animateLoader();
  window.addEventListener('load', finishLoader, { once: true });
  window.setTimeout(finishLoader, 1900);

  const QUOTE_CATEGORY_MAP = {
    pizza: 'pizza',
    quesos: 'dairy',
    proteinas: 'proteins',
    salsas: 'sauces',
    fritura: 'fry',
    bebidas: 'beverages',
    empaque: 'packaging',
    limpieza: 'cleaning',
    personalizadas: 'custom'
  };

  function quoteCategoryFromCatalog(categoryId){
    return QUOTE_CATEGORY_MAP[categoryId] || categoryId || 'all';
  }

  function prepareQuoteForCategory(categoryId){
    const mapped = quoteCategoryFromCatalog(categoryId);
    if (quoteCategory && [...quoteCategory.options].some(option => option.value === mapped)) {
      quoteCategory.value = mapped;
    }
    if (quoteSearch) quoteSearch.value = '';
    renderQuoteCategoryChips();
    renderQuoteCatalog();
  }


  const categoryRail = $('[data-category-rail]');
  const activeCategoryWrap = $('[data-active-category]');
  const productGrid = $('[data-product-grid]');
  const fullList = $('[data-full-list]');
  const productSectionTitle = $('[data-product-section-title]');
  const productSectionCopy = $('[data-product-section-copy]');
  const fullTitle = $('[data-full-title]');
  const productsCount = $('[data-products-count]');
  const searchInput = $('#catalog-search');
  const searchStatus = $('[data-search-status]');
  const stickySearch = $('[data-sticky-search]');
  const stickySearchInput = $('[data-sticky-search-input]');
  const sectorButtons = $$('[data-sector]');
  const productSort = $('[data-product-sort]');
  const viewButtons = $$('[data-view-mode]');

  const quoteSidebar = $('[data-quote-sidebar]');
  const quoteOverlay = $('[data-quote-overlay]');
  const quoteCatalog = $('[data-quote-catalog]');
  const quoteCategory = $('[data-quote-category]');
  const quoteSearch = $('[data-quote-search]');
  const selectedItems = $('[data-selected-items]');
  const detailsForm = $('[data-details-form]');
  const confirmItems = $('[data-confirm-items]');
  const confirmDetails = $('[data-confirm-details]');
  const sentSummary = $('[data-sent-summary]');
  const orderNumber = $('[data-order-number]');
  const pendingPriceNote = $('[data-pending-price-note]');

  function visibleCategories(){
    return CATALOG.filter(cat => {
      const sectorOk = state.sector === 'all' || (cat.sectors || []).includes(state.sector);
      const query = state.query;
      if (!query) return sectorOk;
      const text = normalize([
        cat.title, cat.subtitle,
        ...(cat.products || []).flat(),
        ...(cat.featured || []).map(p => `${p.name} ${p.presentation} ${p.type}`)
      ].join(' '));
      return sectorOk && text.includes(query);
    });
  }

  function activeCategory(){
    const cats = visibleCategories();
    if (!cats.length) return null;
    if (state.activeIndex >= cats.length) state.activeIndex = 0;
    return cats[state.activeIndex];
  }

  function productObject(category, item, index, prefix='product'){
    if (Array.isArray(item)) {
      return {
        id: `${category.id}-${prefix}-${index}-${normalize(item[0]).replace(/[^a-z0-9]+/g,'-')}`,
        name: item[0],
        presentation: item[1] || 'Consultar presentación',
        type: item[2] || category.title,
        categoryId: category.id,
        categoryTitle: category.title,
        price: null
      };
    }
    return {
      id: `${category.id}-${prefix}-${index}-${normalize(item.name).replace(/[^a-z0-9]+/g,'-')}`,
      name: item.name,
      presentation: item.presentation || 'Consultar presentación',
      type: item.type || category.title,
      categoryId: category.id,
      categoryTitle: category.title,
      price: item.price ?? null
    };
  }

  function allProducts(){
    const list = [];
    CATALOG.forEach(category => {
      (category.products || []).forEach((item, index) => list.push(productObject(category, item, index, 'quote')));
    });
    return list;
  }
  const ALL_PRODUCTS = (window.GRADEA_PRICE_LIST && window.GRADEA_PRICE_LIST.length) ? window.GRADEA_PRICE_LIST : allProducts();

  const CATEGORY_ICON_FILE = {
    pizza: 'pizza.svg',
    dairy: 'dairy.svg',
    proteins: 'proteins.svg',
    sauces: 'sauces.svg',
    fry: 'fry.svg',
    beverages: 'beverages.svg',
    packaging: 'packaging.svg',
    cleaning: 'cleaning.svg',
    custom: 'custom.svg',
    alcohol: 'alcohol.svg'
  };

  function categoryIconMarkup(cat, size='default'){
    const icon = CATEGORY_ICON_FILE[cat.id] || cat.icon || 'custom.svg';
    return `<span class="category-icon-mark ${size === 'large' ? 'is-large' : ''}" aria-hidden="true"><img src="assets/icons/${icon}" alt=""></span>`;
  }

  
function productPriceMarkup(p){
    const hasPrice = typeof p.price === 'number' && p.price > 0;
    return `<div class="product-price-line ${hasPrice ? '' : 'is-pending'}"><strong>${hasPrice ? money(p.price) : 'Precio por confirmar'}</strong><small>${hasPrice ? 'Precio base · MXN' : 'Agregar para cotizar'}</small></div>`;
  }

  function productsForCategory(categoryId){
    const mappedId = quoteCategoryFromCatalog(categoryId);
    return ALL_PRODUCTS
      .filter(item => (item.categoryId || 'general') === mappedId)
      .sort((a,b) => (a.name || '').localeCompare(b.name || ''));
  }

  function categoryStats(cat){
    const products = productsForCategory(cat.id);
    const priced = products.filter(item => Number(item.price || 0) > 0);
    return {
      total: products.length,
      priced: priced.length,
      minPrice: priced.length ? Math.min(...priced.map(item => Number(item.price || 0))) : 0,
      maxPrice: priced.length ? Math.max(...priced.map(item => Number(item.price || 0))) : 0
    };
  }


  const CATEGORY_SHOWCASE = {
    pizza: {
      label: 'Producción diaria',
      title: 'Todo para pizza y producción.',
      image: 'v46-pizza-production.webp',
      note: 'Bases, queso, salsa, toppings y empaque para mantener ritmo en cocina.',
      tip: 'Ideal para pizzerías y cocinas con alto volumen.'
    },
    quesos: {
      label: 'Línea fría',
      title: 'Quesos y refrigerados listos para operar.',
      image: 'cat-cheese-dairy.webp',
      note: 'Productos fríos para preparación, producción y venta diaria.',
      tip: 'Revisa presentaciones antes de agregar al pedido.'
    },
    dairy: {
      label: 'Línea fría',
      title: 'Quesos y refrigerados listos para operar.',
      image: 'cat-cheese-dairy.webp',
      note: 'Productos fríos para preparación, producción y venta diaria.',
      tip: 'Revisa presentaciones antes de agregar al pedido.'
    },
    proteinas: {
      label: 'Cocina lista',
      title: 'Proteínas y toppings para producción.',
      image: 'cat-proteins-toppings.webp',
      note: 'Opciones para restaurantes, pizzerías, alitas, comedores y cocinas de volumen.',
      tip: 'Agrega los básicos y confirma disponibilidad con el equipo.'
    },
    proteins: {
      label: 'Cocina lista',
      title: 'Proteínas y toppings para producción.',
      image: 'cat-proteins-toppings.webp',
      note: 'Opciones para restaurantes, pizzerías, alitas, comedores y cocinas de volumen.',
      tip: 'Agrega los básicos y confirma disponibilidad con el equipo.'
    },
    salsas: {
      label: 'Sabor constante',
      title: 'Salsas, aderezos y condimentos.',
      image: 'cat-sauces-dressings.webp',
      note: 'Productos para mantener sabor, preparación y consistencia en cada servicio.',
      tip: 'Úsalos para completar pedidos recurrentes.'
    },
    sauces: {
      label: 'Sabor constante',
      title: 'Salsas, aderezos y condimentos.',
      image: 'cat-sauces-dressings.webp',
      note: 'Productos para mantener sabor, preparación y consistencia en cada servicio.',
      tip: 'Úsalos para completar pedidos recurrentes.'
    },
    fritura: {
      label: 'Guarniciones',
      title: 'Fritura, guarniciones y despensa.',
      image: 'cat-fry-pantry.webp',
      note: 'Básicos para acompañamientos, preparación y operación diaria.',
      tip: 'Ordena por precio para ubicar opciones rápidamente.'
    },
    fry: {
      label: 'Guarniciones',
      title: 'Fritura, guarniciones y despensa.',
      image: 'cat-fry-pantry.webp',
      note: 'Básicos para acompañamientos, preparación y operación diaria.',
      tip: 'Ordena por precio para ubicar opciones rápidamente.'
    },
    bebidas: {
      label: 'Bebidas y postres',
      title: 'Mezcladores, bebidas y postres.',
      image: 'cat-beverages-desserts.webp',
      note: 'Complementos para barra, postres, bebidas y servicio.',
      tip: 'Busca por nombre si necesitas una marca o presentación específica.'
    },
    beverages: {
      label: 'Bebidas y postres',
      title: 'Mezcladores, bebidas y postres.',
      image: 'cat-beverages-desserts.webp',
      note: 'Complementos para barra, postres, bebidas y servicio.',
      tip: 'Busca por nombre si necesitas una marca o presentación específica.'
    },
    empaque: {
      label: 'Salida y delivery',
      title: 'Empaque para entregar mejor.',
      image: 'v46-delivery-packaging.webp',
      note: 'Cajas, vasos, bolsas, contenedores y desechables para salida ordenada.',
      tip: 'Muy útil para delivery, mostrador y operación por volumen.'
    },
    packaging: {
      label: 'Salida y delivery',
      title: 'Empaque para entregar mejor.',
      image: 'v46-delivery-packaging.webp',
      note: 'Cajas, vasos, bolsas, contenedores y desechables para salida ordenada.',
      tip: 'Muy útil para delivery, mostrador y operación por volumen.'
    },
    limpieza: {
      label: 'Operación diaria',
      title: 'Limpieza y suministros de operación.',
      image: 'cat-cleaning-supplies.webp',
      note: 'Básicos para mantener cocina, servicio y operación funcionando.',
      tip: 'Agrega estos productos junto con tu pedido de cocina.'
    },
    cleaning: {
      label: 'Operación diaria',
      title: 'Limpieza y suministros de operación.',
      image: 'cat-cleaning-supplies.webp',
      note: 'Básicos para mantener cocina, servicio y operación funcionando.',
      tip: 'Agrega estos productos junto con tu pedido de cocina.'
    },
    personalizadas: {
      label: 'A la medida',
      title: 'Productos especiales para tu operación.',
      image: 'cat-custom-solutions.webp',
      note: 'Si no encuentras algo, agrégalo para revisión y el equipo lo confirma contigo.',
      tip: 'Usa el buscador o solicita producto especial.'
    },
    custom: {
      label: 'A la medida',
      title: 'Productos especiales para tu operación.',
      image: 'cat-custom-solutions.webp',
      note: 'Si no encuentras algo, agrégalo para revisión y el equipo lo confirma contigo.',
      tip: 'Usa el buscador o solicita producto especial.'
    },
    alcohol: {
      label: 'Próximamente',
      title: 'Bebidas alcohólicas.',
      image: 'cat-alcohol-coming.webp',
      note: 'Línea en preparación para negocios que requieren complemento de barra.',
      tip: 'Consulta disponibilidad con el equipo.'
    }
  };

  function categoryShowcase(cat){
    return CATEGORY_SHOWCASE[cat.id] || CATEGORY_SHOWCASE[quoteCategoryFromCatalog(cat.id)] || CATEGORY_SHOWCASE.custom;
  }


  function commercialBadge(product){
    const text = normalize(`${product.name} ${product.type} ${product.categoryTitle}`);
    if (text.includes('pizza') || text.includes('pepperoni') || text.includes('mozzarella') || text.includes('caja')) return 'Alta rotación';
    if (text.includes('vaso') || text.includes('tapa') || text.includes('contenedor') || text.includes('bolsa')) return 'Salida y delivery';
    if (text.includes('aderezo') || text.includes('salsa') || text.includes('catsup')) return 'Sabor constante';
    if (text.includes('pollo') || text.includes('boneless') || text.includes('ala')) return 'Cocina lista';
    return 'Para cocina';
  }

  function sortedProducts(products){
    const copy = [...products];
    if (state.sort === 'az') return copy.sort((a,b) => (a.name || '').localeCompare(b.name || ''));
    if (state.sort === 'price-low') return copy.sort((a,b) => Number(a.price || Infinity) - Number(b.price || Infinity));
    if (state.sort === 'price-high') return copy.sort((a,b) => Number(b.price || 0) - Number(a.price || 0));
    return copy;
  }

  
function renderCategories(){
    const cats = visibleCategories();
    categoryRail.innerHTML = cats.map((cat, index) => {
      const stats = categoryStats(cat);
      return `
      <button class="category-card category-card-v52 ${index === state.activeIndex ? 'is-active' : ''}" type="button" data-category-index="${index}">
        <div class="category-card-top-v52">
          ${categoryIconMarkup(cat)}
          <span class="category-count-pill-v52">${stats.total}</span>
        </div>
        <h3>${escapeHtml(cat.title)}</h3>
        <p>${escapeHtml(cat.subtitle)}</p>
        <div class="category-card-meta-v52">
          <span>${stats.priced} con precio</span>
          <strong>${stats.minPrice ? `Desde ${money(stats.minPrice)}` : 'Cotizar'}</strong>
        </div>
      </button>`;
    }).join('') || '<span class="empty-state">No hay categorías con ese filtro.</span>';

    $$('[data-category-index]', categoryRail).forEach(btn => {
      btn.addEventListener('click', () => {
        state.activeIndex = Number(btn.dataset.categoryIndex);
        renderCatalog({skeleton:true});
      });
    });
  }

  function renderActiveCategory(){
    const cat = activeCategory();
    if (!cat) {
      activeCategoryWrap.innerHTML = '<span class="empty-state">No hay resultados para mostrar.</span>';
      return;
    }
    const stats = categoryStats(cat);
    const showcase = categoryShowcase(cat);
    activeCategoryWrap.innerHTML = `
      <div class="active-category-inner-v56">
        <div class="category-icon-clean-v56">${categoryIconMarkup(cat, 'large')}</div>
        <div class="category-copy-v56">
          <p class="eyebrow">${escapeHtml(showcase.label)}</p>
          <h3>${escapeHtml(cat.title)}</h3>
          <p>${escapeHtml(showcase.note)}</p>
        </div>
        <div class="category-meta-v56">
          <span>${stats.total} productos</span>
          <span>${stats.priced} con precio</span>
          <strong>${stats.minPrice ? `Desde ${money(stats.minPrice)}` : 'Precio por confirmar'}</strong>
        </div>
        <button class="btn btn-primary" type="button" data-open-quote data-jump-category="${cat.id}">Ver pedido</button>
      </div>
    `;
    bindOpenButtons(activeCategoryWrap);
  }


  function renderProducts(options = {}){
    const shouldSkeleton = Boolean(options.skeleton);
    window.clearTimeout(productRenderTimer);

    if (shouldSkeleton) {
      renderProductSkeleton();
      productRenderTimer = window.setTimeout(() => {
        renderProductsNow();
        productGrid?.classList.remove('is-loading-v72');
        fullList?.classList.remove('is-loading-v72');
        productGrid?.classList.add('is-transitioning-v72');
        fullList?.classList.add('is-transitioning-v72');
        window.setTimeout(() => {
          productGrid?.classList.remove('is-transitioning-v72');
          fullList?.classList.remove('is-transitioning-v72');
        }, 260);
      }, 170);
      return;
    }

    renderProductsNow();
    productGrid?.classList.remove('is-loading-v72');
    fullList?.classList.remove('is-loading-v72');
  }

  function renderProductsNow(){
    const cat = activeCategory();
    if (!cat) {
      productGrid.innerHTML = premiumProductEmptyState('No hay productos para mostrar.', 'Prueba con otra búsqueda o categoría.');
      fullList.innerHTML = '';
      if (productsCount) productsCount.textContent = '0';
      return;
    }

    const products = sortedProducts(productsForCategory(cat.id));
    productSectionTitle.textContent = cat.title;
    productSectionCopy.textContent = products.length
      ? `${products.length} productos visibles con precio para hacer tu pedido más rápido.`
      : 'Selecciona una categoría para ver productos disponibles.';
    fullTitle.textContent = `Más productos de ${cat.title}`;
    if (productsCount) productsCount.textContent = String(products.length);
    productGrid?.classList.toggle('is-list-view', state.view === 'list');

    const featured = products.slice(0, state.view === 'list' ? 12 : 8);
    const remainder = products.slice(state.view === 'list' ? 12 : 8);

    productGrid.innerHTML = featured.length ? featured.map(p => productCard(p)).join('') : premiumProductEmptyState();

    fullList.innerHTML = remainder.length ? remainder.map(p => `
      <article class="full-product full-product-v52 full-product-v53">
        <div class="product-text">
          <strong>${escapeHtml(p.name)}</strong>
          <span>${escapeHtml(p.presentation)}</span>
          
        </div>
        ${productPriceMarkup(p)}
        <button type="button" data-direct-add="${p.id}">Agregar</button>
      </article>
    `).join('') : '<div class="premium-empty-state-v72 premium-empty-state-small-v72"><strong>Ya viste los principales de esta línea.</strong><p>Usa el buscador si necesitas otro producto.</p></div>';

    bindOpenButtons(productGrid);
    bindOpenButtons(fullList);
    bindDirectAddButtons(productGrid);
    bindDirectAddButtons(fullList);
    $$('[data-request-special]', productGrid).forEach(btn => btn.addEventListener('click', requestSpecialProduct));
    $$('[data-request-special]', fullList).forEach(btn => btn.addEventListener('click', requestSpecialProduct));
  }

  
  function updateSearchStatus(mode = 'ready'){
    if (!searchStatus || !searchInput) return;
    const value = (searchInput.value || '').trim();
    const controls = searchInput.closest('.search-block-v53');
    controls?.classList.toggle('has-query-v71', Boolean(value));
    controls?.classList.toggle('is-searching-v71', mode === 'searching');

    if (mode === 'focus' && !value) {
      searchStatus.textContent = '¿Qué necesitas surtir hoy?';
      return;
    }

    if (mode === 'searching') {
      searchStatus.textContent = 'Buscando en catálogo…';
      return;
    }

    if (!value) {
      searchStatus.textContent = 'Listo para buscar en catálogo.';
      return;
    }

    const currentProducts = activeCategory() ? sortedProducts(productsForCategory(activeCategory().id)) : [];
    const totalMatches = visibleCategories().reduce((sum, cat) => sum + productsForCategory(cat.id).length, 0);
    const shown = currentProducts.length;
    searchStatus.textContent = totalMatches
      ? `${totalMatches} resultado${totalMatches === 1 ? '' : 's'} encontrados · ${shown} en esta línea`
      : 'No aparece ese producto. Agrégalo y lo revisamos contigo.';
  }


  function syncSearchInputs(source){
    if (!searchInput || !stickySearchInput) return;
    const value = source === stickySearchInput ? stickySearchInput.value : searchInput.value;
    if (source !== searchInput) searchInput.value = value;
    if (source !== stickySearchInput) stickySearchInput.value = value;
  }

  function updateStickySearchState(){
    if (!stickySearch) return;
    const isMobile = window.innerWidth <= 760;
    const keyboardOpen = document.body.classList.contains('search-keyboard-v74');
    const show = isMobile && window.scrollY > 340 && !document.body.classList.contains('quote-opened');
    stickySearch.hidden = !show;
    stickySearch.classList.toggle('is-visible-v72', show);
    stickySearch.classList.toggle('keyboard-mode-v74', keyboardOpen && show);
    document.body.classList.toggle('sticky-search-visible-v74', show);
  }

  function setSearchKeyboardMode(active){
    const isMobile = window.innerWidth <= 760;
    document.body.classList.toggle('search-keyboard-v74', Boolean(active && isMobile));
    updateStickySearchState();
  }

  function productSkeletonMarkup(count = 6){
    return Array.from({length:count}).map(() => `
      <article class="product-card product-card-v56 product-skeleton-v72" aria-hidden="true">
        <div class="skeleton-line skeleton-kicker-v72"></div>
        <div class="skeleton-line skeleton-title-v72"></div>
        <div class="skeleton-line skeleton-copy-v72"></div>
        <div class="skeleton-line skeleton-price-v72"></div>
        <div class="skeleton-line skeleton-button-v72"></div>
      </article>
    `).join('');
  }

  function fullSkeletonMarkup(count = 4){
    return Array.from({length:count}).map(() => `
      <article class="full-product full-product-v52 full-product-v53 full-product-skeleton-v72" aria-hidden="true">
        <div class="skeleton-line skeleton-title-v72"></div>
        <div class="skeleton-line skeleton-copy-v72"></div>
        <div class="skeleton-line skeleton-price-v72"></div>
      </article>
    `).join('');
  }

  function renderProductSkeleton(){
    productGrid?.classList.add('is-loading-v72');
    fullList?.classList.add('is-loading-v72');
    if (productGrid) productGrid.innerHTML = productSkeletonMarkup(state.view === 'list' ? 6 : 6);
    if (fullList) fullList.innerHTML = fullSkeletonMarkup(3);
  }

  function premiumProductEmptyState(title = 'No encontramos productos con esa búsqueda.', copy = 'Prueba con otro nombre o agrégalo al pedido para revisarlo contigo.'){
    return `
      <div class="premium-empty-state-v72">
        <span class="premium-empty-icon-v72">+</span>
        <strong>${escapeHtml(title)}</strong>
        <p>${escapeHtml(copy)}</p>
        <button type="button" data-request-special>Solicitar este producto</button>
      </div>
    `;
  }

  function orderSummaryText(){
    const data = new FormData(detailsForm);
    const items = [...state.quote.values()];
    return `Folio: ${state.lastOrderNumber || 'Por asignar'}\nNegocio: ${data.get('business') || ''}\nContacto: ${data.get('contact') || ''}\nTeléfono: ${data.get('phone') || ''}\nCorreo: ${data.get('email') || ''}\nZona: ${data.get('zone') || ''}\n\nProductos:\n${items.map(item => `- ${item.qty} x ${item.name} (${item.presentation}) - ${linePriceLabel(item)} - ${lineTotalLabel(item)}`).join('\n')}\n\nSubtotal para confirmar: ${money(totals().total)}\n\nNota: No se cobra aquí. Precio final, disponibilidad y entrega se confirman con el equipo de GRADE A.`;
  }

  async function copyTextToClipboard(text, successMessage){
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
      else {
        const area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.left = '-999px';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        area.remove();
      }
      showCatalogToast(successMessage);
    } catch (error) {
      showCatalogToast('No se pudo copiar. Inténtalo de nuevo.');
    }
  }

  function updateMobileNavState(forceOrder = false){
    const items = $$('.mobile-catalog-bar a, .mobile-catalog-bar button');
    if (!items.length) return;
    const isOrderOpen = forceOrder || document.body.classList.contains('quote-opened');
    const productTop = document.querySelector('#productos')?.getBoundingClientRect().top ?? 9999;
    let active = isOrderOpen ? 'pedido' : (productTop < 220 ? 'productos' : 'inicio');

    items.forEach(item => {
      const label = item.textContent.toLowerCase();
      const href = item.getAttribute('href') || '';
      const isActive =
        (active === 'inicio' && href === '#top') ||
        (active === 'productos' && href === '#productos') ||
        (active === 'pedido' && label.includes('pedido'));
      item.classList.toggle('is-active-v71', isActive);
      if (isActive) item.setAttribute('aria-current', 'page');
      else item.removeAttribute('aria-current');
    });
  }

  function pulseQuoteIndicators(){
    $$('.header-quote, .mobile-catalog-bar button[data-open-quote]').forEach(el => {
      el.classList.remove('is-count-pulse-v71');
      void el.offsetWidth;
      el.classList.add('is-count-pulse-v71');
    });
  }

  function premiumAddFeedback(btn){
    if (!btn) return;
    const oldHTML = btn.innerHTML;
    btn.classList.add('is-added-v71');
    btn.innerHTML = '<span>Agregado</span><strong>✓</strong>';
    window.clearTimeout(btn._premiumResetTimer);
    btn._premiumResetTimer = window.setTimeout(() => {
      btn.classList.remove('is-added-v71');
      btn.innerHTML = oldHTML;
    }, 950);
  }


  function productCard(p){
    const hasPrice = typeof p.price === 'number' && p.price > 0;
    return `
      <article class="product-card product-card-v56">
        <div class="product-info-v56">
          <span>${escapeHtml(p.categoryTitle)}</span>
          <h3>${escapeHtml(p.name)}</h3>
          <p>${escapeHtml(p.presentation)}</p>
        </div>
        <div class="product-buy-v56">
          ${productPriceMarkup(p)}
          <button type="button" data-direct-add="${p.id}">
            <span>Agregar</span>
            <strong>${hasPrice ? money(p.price) : 'Cotizar'}</strong>
          </button>
        </div>
      </article>
    `;
  }

  function bindDirectAddButtons(root){
    $$('[data-direct-add]', root).forEach(btn => {
      if (btn.dataset.directBound) return;
      btn.dataset.directBound = '1';
      btn.addEventListener('click', () => {
        premiumAddFeedback(btn);
        addProduct(btn.dataset.directAdd);
      });
    });
  }

  function renderCatalog(options = {}){
    renderCategories();
    renderActiveCategory();
    renderProducts(options);
    updateSearchStatus();
    updateMobileNavState();
    updateStickySearchState();
  }


  function renderQuoteCategoryChips(){
    const wrap = document.querySelector('[data-quote-category-chips]');
    if (!wrap) return;
    const categories = getQuoteCategories();
    const current = quoteCategory?.value || 'all';

    const totalAvailable = ALL_PRODUCTS.filter(product => !product.status || product.status === 'Activo').length;
    wrap.innerHTML = `
      <button type="button" class="${current === 'all' ? 'is-active' : ''}" data-chip-category="all">
        <strong>Todos</strong>
        <span>${totalAvailable} productos</span>
      </button>
      ${categories.map(cat => `
        <button type="button" class="${current === cat.id ? 'is-active' : ''}" data-chip-category="${cat.id}">
          <strong>${escapeHtml(cat.title)}</strong>
          <span>${cat.available} productos</span>
        </button>
      `).join('')}
    `;

    wrap.querySelectorAll('[data-chip-category]').forEach(btn => {
      btn.addEventListener('click', () => {
        quoteCategory.value = btn.dataset.chipCategory;
        renderQuoteCategoryChips();
        renderQuoteCatalog();
      });
    });
  }

  function getSelectedQuoteCategoryTitle(){
    const value = quoteCategory?.value || 'all';
    if (value === 'all') return 'Todos';
    const category = getQuoteCategories().find(cat => cat.id === value);
    return category ? category.title : 'Categoría';
  }

  function getQuoteCategories(){
    const map = new Map();
    ALL_PRODUCTS.forEach(product => {
      const id = product.categoryId || 'general';
      const title = product.categoryTitle || 'General';
      if (!map.has(id)) {
        map.set(id, {
          id,
          title,
          count: 0,
          available: 0,
          subtotal: 0
        });
      }
      const item = map.get(id);
      item.count += 1;
      if (!product.status || product.status === 'Activo') item.available += 1;
      item.subtotal += Number(product.price || 0);
    });
    return [...map.values()].sort((a, b) => a.title.localeCompare(b.title));
  }

  function setupQuoteFilters(){
    if (!quoteCategory) return;
    const categories = getQuoteCategories();
    quoteCategory.innerHTML = '<option value="all">Todos</option>' + categories.map(cat => `<option value="${cat.id}">${escapeHtml(cat.title)} (${cat.available})</option>`).join('');
    renderQuoteCategoryChips();
  }


  function linePriceLabel(item){
    return item.price ? `${money(item.price || 0)} c/u` : 'Precio por confirmar';
  }

  function lineTotalLabel(item){
    return item.price ? money((item.price || 0) * item.qty) : 'Por confirmar';
  }

  function updateQuoteResultCount(count, available, title){
    const el = document.querySelector('[data-quote-result-count]');
    if (!el) return;
    el.textContent = count ? `${count} resultados · ${available} disponibles · ${title}` : 'No aparece ese producto. Escríbelo y lo revisamos contigo.';
  }

  function requestSpecialProduct(){
    const q = (quoteSearch?.value || searchInput?.value || stickySearchInput?.value || '').trim();
    const name = q ? `Solicitar este producto: ${q}` : 'Producto a revisar';
    const id = `special-${normalize(name).replace(/[^a-z0-9]+/g,'-')}`;
    const current = state.quote.get(id) || {
      id,
      name,
      presentation: 'Presentación por confirmar',
      categoryId: 'custom',
      categoryTitle: 'Producto solicitado',
      type: 'Producto especial',
      price: 0,
      status: 'Activo',
      qty: 0
    };
    current.qty += 1;
    state.quote.set(id, current);
    renderQuote();
    showCatalogToast('Lo agregamos para revisión');
  }

  function quoteFilteredProducts(){
    const q = normalize(quoteSearch?.value || '');
    const cat = quoteCategory?.value || 'all';
    return ALL_PRODUCTS.filter(p => {
      const matchCat = cat === 'all' || p.categoryId === cat;
      const text = normalize(`${p.name} ${p.presentation} ${p.type} ${p.categoryTitle}`);
      return matchCat && (!q || text.includes(q));
    });
  }

  
function renderQuoteCatalog(){
    if (!quoteCatalog) return;
    const products = quoteFilteredProducts();
    const activeTitle = getSelectedQuoteCategoryTitle();
    const availableCount = products.filter(p => !p.status || p.status === 'Activo').length;
    updateQuoteResultCount(products.length, availableCount, activeTitle);

    quoteCatalog.innerHTML = `
      <div class="quote-catalog-head quote-catalog-head-v52">
        <div>
          <p class="eyebrow">Productos para agregar</p>
          <h3>${escapeHtml(activeTitle)}</h3>
        </div>
        <span>${availableCount} opciones</span>
      </div>
      ${products.length ? products.map(p => {
        const unavailable = p.status && p.status !== 'Activo';
        const hasPrice = p.price && Number(p.price) > 0;
        return `
          <article class="quote-product quote-product-v52 ${unavailable ? 'is-unavailable' : ''}">
            <div class="quote-product-copy-v52">
              <strong>${escapeHtml(p.name)}</strong>
              <span>${escapeHtml(p.presentation)}</span>
              <div class="quote-product-meta">
                <em>${escapeHtml(p.categoryTitle)}</em>
                ${unavailable ? '<small>Sujeto a disponibilidad</small>' : '<small>Listo para agregar</small>'}
              </div>
            </div>
            <div class="quote-product-side-v52">
              <b class="${hasPrice ? '' : 'is-pending-price'}">${hasPrice ? money(p.price || 0) : 'Precio por confirmar'}</b>
              <button type="button" data-add-product="${p.id}" ${unavailable ? 'disabled' : ''}>${unavailable ? 'Consultar' : 'Agregar'}</button>
            </div>
          </article>
        `;
      }).join('') : `
        <div class="empty-state empty-state-action">
          <strong>No aparece ese producto.</strong>
          <span>Agrégalo a tu pedido y lo revisamos contigo.</span>
          <button type="button" data-request-special>Solicitar este producto</button>
        </div>
      `}
    `;

    quoteCatalog.querySelectorAll('[data-add-product]').forEach(btn => {
      btn.addEventListener('click', () => addProduct(btn.dataset.addProduct));
    });
    quoteCatalog.querySelectorAll('[data-request-special]').forEach(btn => {
      btn.addEventListener('click', requestSpecialProduct);
    });
  }

  function addProduct(id){
    const product = ALL_PRODUCTS.find(p => p.id === id);
    if (!product) return;
    if (product.status && product.status !== 'Activo') {
      alert('Este producto está sujeto a disponibilidad. Podemos revisarlo en tu pedido.');
      return;
    }
    const current = state.quote.get(id) || {...product, qty:0};
    current.qty += 1;
    state.quote.set(id, current);
    renderQuote();
    pulseQuoteIndicators();
    updateMobileNavState();
    showCatalogToast('Producto agregado');
    document.body.classList.add('quote-has-new-item');
    window.setTimeout(() => document.body.classList.remove('quote-has-new-item'), 650);
  }

  function setQty(id, qty){
    const item = state.quote.get(id);
    if (!item) return;
    item.qty = Math.max(1, qty);
    state.quote.set(id, item);
    renderQuote();
  }

  function removeProduct(id){
    state.quote.delete(id);
    renderQuote();
  }

  function totals(){
    const items = [...state.quote.values()];
    return {
      lines: items.length,
      units: items.reduce((sum, item) => sum + item.qty, 0),
      total: items.reduce((sum, item) => item.price ? sum + item.price * item.qty : sum, 0),
      hasPrices: items.some(item => item.price),
      pending: items.filter(item => !item.price || Number(item.price) <= 0).length
    };
  }

  function renderSelected(){
    const items = [...state.quote.values()];
    selectedItems.innerHTML = items.length ? items.map(item => `
      <article class="selected-item selected-item-v55">
        <div class="selected-item-copy-v55">
          <strong>${escapeHtml(item.name)}</strong>
          <span>${escapeHtml(item.presentation)}</span>
          <small>${linePriceLabel(item)} · ${lineTotalLabel(item)}</small>
          <button class="remove-item" type="button" data-remove-product="${item.id}">Quitar</button>
        </div>
        <div class="qty-control qty-control-v55">
          <button type="button" data-minus="${item.id}">−</button>
          <input type="number" min="1" value="${item.qty}" data-qty="${item.id}" aria-label="Cantidad">
          <button type="button" data-plus="${item.id}">+</button>
        </div>
      </article>
    `).join('') : `
      <div class="premium-empty-state-v72 premium-empty-bag-v72">
        <span class="premium-empty-icon-v72">+</span>
        <strong>Tu pedido está vacío.</strong>
        <p>Agrega productos desde el catálogo para revisar subtotal y disponibilidad.</p>
        <button type="button" data-empty-shop>Elegir productos</button>
      </div>
    `;

    $$('[data-remove-product]', selectedItems).forEach(btn => btn.addEventListener('click', () => removeProduct(btn.dataset.removeProduct)));
    $$('[data-minus]', selectedItems).forEach(btn => btn.addEventListener('click', () => {
      const item = state.quote.get(btn.dataset.minus);
      if (item) setQty(item.id, item.qty - 1);
    }));
    $$('[data-plus]', selectedItems).forEach(btn => btn.addEventListener('click', () => {
      const item = state.quote.get(btn.dataset.plus);
      if (item) setQty(item.id, item.qty + 1);
    }));
    $$('[data-qty]', selectedItems).forEach(input => input.addEventListener('change', () => setQty(input.dataset.qty, parseInt(input.value || '1', 10))));
    $$('[data-empty-shop]', selectedItems).forEach(btn => btn.addEventListener('click', closeQuote));
  }

  function updateCounts(){
    const t = totals();
    const hasItems = t.units > 0;
    $$('[data-quote-count]').forEach(el => el.textContent = t.units);
    $$('[data-total-lines]').forEach(el => el.textContent = t.lines);
    $$('[data-total-units], [data-total-units-mirror]').forEach(el => el.textContent = t.units);
    $$('[data-total-estimate]').forEach(el => el.textContent = money(t.total));
    if (pendingPriceNote) {
      pendingPriceNote.hidden = !t.pending;
      pendingPriceNote.textContent = t.pending ? `${t.pending} producto${t.pending === 1 ? '' : 's'} por confirmar. El subtotal calcula solo productos con precio visible.` : '';
    }
    quoteSidebar?.classList.toggle('quote-empty', !hasItems);
    $$('[data-go-step="details"]').forEach(btn => {
      btn.classList.toggle('is-disabled', !hasItems);
      btn.setAttribute('aria-disabled', String(!hasItems));
    });
    $$('.quote-fab,.header-quote').forEach(el => {
      el.classList.toggle('has-items', hasItems);
      const label = el.querySelector('span');
      if (label) label.textContent = hasItems ? 'Ver pedido' : (el.classList.contains('header-quote') ? 'Pedido' : 'Pedido');
      el.setAttribute('aria-label', hasItems ? `Ver pedido (${t.units})` : 'Empezar pedido');
    });
  }

  function renderConfirm(){
    const items = [...state.quote.values()];
    confirmItems.innerHTML = items.length ? items.map(item => `
      <div class="confirm-line">
        <div>
          <strong>${escapeHtml(item.name)}</strong>
          <span>${escapeHtml(item.presentation)} · ${escapeHtml(item.categoryTitle)}</span>
          <span>${linePriceLabel(item)} · ${lineTotalLabel(item)}</span>
        </div>
        <strong>${item.qty}</strong>
      </div>
    `).join('') + `
      <div class="confirm-line confirm-line-total">
        <div><strong>Subtotal para confirmar</strong><span>No se cobra aquí. Primero revisamos tu pedido contigo.</span></div>
        <strong>${money(totals().total)}</strong>
      </div>
    ` : '<span class="empty-state">Tu bolsa está vacía. Agrega productos para empezar.</span>';

    const data = new FormData(detailsForm);
    confirmDetails.innerHTML = `
      <div><strong>Negocio:</strong> ${escapeHtml(data.get('business') || 'Por completar')}</div>
      <div><strong>Contacto:</strong> ${escapeHtml(data.get('contact') || 'Por completar')}</div>
      <div><strong>Correo:</strong> ${escapeHtml(data.get('email') || 'Por completar')}</div>
      <div><strong>Teléfono:</strong> ${escapeHtml(data.get('phone') || 'Por completar')}</div>
      <div><strong>Zona:</strong> ${escapeHtml(data.get('zone') || 'Por completar')}</div>
      <div><strong>Comentarios:</strong> ${escapeHtml(data.get('comments') || 'Sin comentarios')}</div>
    `;
  }

  function renderSent(){
    const data = new FormData(detailsForm);
    const items = [...state.quote.values()];
    sentSummary.innerHTML = `
      <div class="confirm-details sent-summary-pro">
        <div class="sent-summary-intro"><strong>Listo, recibimos tu pedido.</strong><span>El equipo de GRADE A revisará precio, disponibilidad y entrega.</span></div>
        <div><strong>Negocio:</strong> ${escapeHtml(data.get('business') || '')}</div>
        <div><strong>Contacto:</strong> ${escapeHtml(data.get('contact') || '')}</div>
        <div><strong>Productos:</strong> ${totals().lines}</div>
        <div><strong>Cantidad total:</strong> ${totals().units}</div>
        <div><strong>Subtotal para confirmar:</strong> ${money(totals().total)}</div>
        <div><strong>Productos:</strong><br>${items.map(item => `${item.qty} x ${escapeHtml(item.name)} (${escapeHtml(item.presentation)}) - ${lineTotalLabel(item)}`).join('<br>')}</div>
      </div>
    `;
    state.lastSummaryText = orderSummaryText();
    orderNumber.textContent = state.lastOrderNumber;
  }

  function renderQuote(){
    renderSelected();
    updateCounts();
    renderConfirm();
  }


  function restartSuccessAnimation(){
    const successBox = $('[data-success-animation]');
    if (!successBox) return;
    successBox.classList.remove('sent-animated');
    void successBox.offsetWidth;
    successBox.classList.add('sent-animated');
  }

  function setStep(step){
    if (step === 'details' && !state.quote.size) {
      alert('Agrega al menos un producto para continuar.');
      return;
    }
    if (step === 'confirm') {
      if (!state.quote.size) {
        alert('Agrega al menos un producto para continuar.');
        return;
      }
      if (!detailsForm.reportValidity()) return;
      renderConfirm();
    }
    state.step = step;
    $$('[data-step]').forEach(section => section.classList.toggle('is-active', section.dataset.step === step));
    $$('[data-step-button]').forEach(btn => btn.classList.toggle('is-active', btn.dataset.stepButton === step));
    quoteSidebar?.classList.toggle('success-mode', step === 'sent');
    if (step === 'sent') restartSuccessAnimation();
  }

  function openQuote(){
    quoteSidebar.removeAttribute('hidden');
    quoteOverlay.removeAttribute('hidden');

    if (quoteAnimationTimer) {
      clearTimeout(quoteAnimationTimer);
      quoteAnimationTimer = null;
    }

    quoteOverlay.classList.remove('is-opening');
    quoteSidebar.classList.remove('is-opening');
    void quoteSidebar.offsetWidth;

    quoteOverlay.classList.add('is-opening');
    quoteSidebar.classList.add('is-open', 'is-opening');
    document.body.classList.add('quote-opened');
    updateMobileNavState(true);
    quoteSidebar?.classList.remove('success-mode');
    setStep('products');
    renderQuoteCatalog();
    renderQuote();

    quoteAnimationTimer = setTimeout(() => {
      quoteOverlay.classList.remove('is-opening');
      quoteSidebar.classList.remove('is-opening');
    }, 760);
  }

  function closeQuote(){
    if (quoteAnimationTimer) {
      clearTimeout(quoteAnimationTimer);
      quoteAnimationTimer = null;
    }
    quoteOverlay.classList.remove('is-opening');
    quoteSidebar.classList.remove('is-opening');
    quoteSidebar.setAttribute('hidden','');
    quoteOverlay.setAttribute('hidden','');
    quoteSidebar.classList.remove('is-open');
    document.body.classList.remove('quote-opened');
    updateMobileNavState();
  }

  function bindOpenButtons(root = document){
    $$('[data-open-quote]', root).forEach(btn => {
      if (btn.dataset.boundOpen) return;
      btn.dataset.boundOpen = '1';
      btn.addEventListener('click', (event) => {
        event.preventDefault();
        if (btn.dataset.jumpCategory) {
          prepareQuoteForCategory(btn.dataset.jumpCategory);
        }
        if (btn.dataset.jumpSearch && quoteSearch) {
          quoteSearch.value = btn.dataset.jumpSearch;
          renderQuoteCatalog();
        }
        openQuote();
      });
    });
  }

  function submitQuote(){
    if (!state.quote.size) {
      alert('Agrega al menos un producto para continuar.');
      setStep('products');
      return;
    }
    if (!detailsForm.reportValidity()) {
      setStep('details');
      return;
    }
    const now = new Date();
    state.lastOrderNumber = `GA-${now.getFullYear()}${String(now.getMonth()+1).padStart(2,'0')}${String(now.getDate()).padStart(2,'0')}-${String(Math.floor(Math.random()*9000)+1000)}`;
    const data = new FormData(detailsForm);
    const items = [...state.quote.values()];
    const bodyText = encodeURIComponent(
`Folio: ${state.lastOrderNumber}
Negocio: ${data.get('business')}
Contacto: ${data.get('contact')}
Correo: ${data.get('email')}
Teléfono: ${data.get('phone')}
Zona de entrega: ${data.get('zone') || ''}

Productos:
${items.map(item => `- ${item.qty} x ${item.name} (${item.presentation}) - ${linePriceLabel(item)} - ${lineTotalLabel(item)}`).join('\n')}

Subtotal para confirmar: ${money(totals().total)}

Comentarios:
${data.get('comments') || ''}

Nota: subtotal estimado sin pago en línea. Precio, disponibilidad, condiciones comerciales y entrega sujetos a confirmación final.`
    );
    const subject = encodeURIComponent(`Solicitud de cotización GRADE A ${state.lastOrderNumber}`);
    window.location.href = `mailto:gradeacorporation@gmail.com?subject=${subject}&body=${bodyText}`;
    renderSent();
    setStep('sent');
  }

  $('[data-prev-category]')?.addEventListener('click', () => {
    const cats = visibleCategories();
    if (!cats.length) return;
    state.activeIndex = (state.activeIndex - 1 + cats.length) % cats.length;
    renderCatalog({skeleton:true});
  });
  $('[data-next-category]')?.addEventListener('click', () => {
    const cats = visibleCategories();
    if (!cats.length) return;
    state.activeIndex = (state.activeIndex + 1) % cats.length;
    renderCatalog({skeleton:true});
  });
  searchInput?.addEventListener('focus', () => {
    searchInput.closest('.search-block-v53')?.classList.add('is-focused-v71');
    setSearchKeyboardMode(true);
    syncSearchInputs(searchInput);
    updateSearchStatus('focus');
  });
  searchInput?.addEventListener('blur', () => {
    searchInput.closest('.search-block-v53')?.classList.remove('is-focused-v71');
    window.setTimeout(() => setSearchKeyboardMode(false), 140);
    updateSearchStatus();
  });
  stickySearchInput?.addEventListener('focus', () => {
    stickySearch?.classList.add('is-focused-v72');
    setSearchKeyboardMode(true);
  });
  stickySearchInput?.addEventListener('blur', () => {
    stickySearch?.classList.remove('is-focused-v72');
    window.setTimeout(() => setSearchKeyboardMode(false), 140);
  });
  stickySearchInput?.addEventListener('input', () => {
    syncSearchInputs(stickySearchInput);
    state.query = normalize(stickySearchInput.value);
    state.activeIndex = 0;
    updateSearchStatus('searching');
    window.clearTimeout(stickySearchInput._searchTimer);
    stickySearchInput._searchTimer = window.setTimeout(() => renderCatalog({skeleton:true}), 120);
  });
  searchInput?.addEventListener('input', () => {
    state.query = normalize(searchInput.value);
    state.activeIndex = 0;
    updateSearchStatus('searching');
    window.clearTimeout(searchInput._searchTimer);
    searchInput._searchTimer = window.setTimeout(() => {
      syncSearchInputs(searchInput);
      renderCatalog({skeleton:true});
    }, 120);
  });
  sectorButtons.forEach(btn => btn.addEventListener('click', () => {
    state.sector = btn.dataset.sector;
    sectorButtons.forEach(b => b.classList.toggle('is-active', b === btn));
    state.activeIndex = 0;
    renderCatalog({skeleton:true});
  }));

  productSort?.addEventListener('change', () => {
    state.sort = productSort.value || 'featured';
    renderProducts({skeleton:true});
  });
  viewButtons.forEach(btn => btn.addEventListener('click', () => {
    state.view = btn.dataset.viewMode || 'grid';
    viewButtons.forEach(button => button.classList.toggle('is-active', button === btn));
    renderProducts({skeleton:true});
  }));

  quoteSearch?.addEventListener('input', renderQuoteCatalog);
  quoteCategory?.addEventListener('change', () => { renderQuoteCategoryChips(); renderQuoteCatalog(); });
  quoteOverlay?.addEventListener('click', closeQuote);
  $$('[data-close-quote]').forEach(btn => btn.addEventListener('click', closeQuote));
  $$('[data-step-button]').forEach(btn => btn.addEventListener('click', () => setStep(btn.dataset.stepButton)));
  $$('[data-go-step]').forEach(btn => btn.addEventListener('click', () => setStep(btn.dataset.goStep)));
  $('[data-clear-quote]')?.addEventListener('click', () => {
    state.quote.clear();
    renderQuote();
  });
  $('[data-submit-quote]')?.addEventListener('click', submitQuote);
  $('[data-print-summary]')?.addEventListener('click', () => window.print());
  $('[data-copy-folio]')?.addEventListener('click', () => copyTextToClipboard(state.lastOrderNumber || orderNumber?.textContent || '', 'Folio copiado'));
  $('[data-copy-summary]')?.addEventListener('click', () => copyTextToClipboard(state.lastSummaryText || orderSummaryText(), 'Resumen copiado'));
  document.addEventListener('keydown', event => { if (event.key === 'Escape') closeQuote(); });
  window.addEventListener('scroll', () => { updateMobileNavState(); updateStickySearchState(); }, { passive:true });
  window.addEventListener('resize', () => { updateMobileNavState(); updateStickySearchState(); });



  /* V73 · Editorial motion: scroll progress + image reveal */
  const catalogProgressV73 = document.querySelector('[data-catalog-scroll-progress]');
  const updateCatalogProgressV73 = () => {
    if (!catalogProgressV73) return;
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const value = Math.min(1, Math.max(0, window.scrollY / max));
    catalogProgressV73.style.transform = `scaleX(${value})`;
  };
  updateCatalogProgressV73();
  window.addEventListener('scroll', updateCatalogProgressV73, { passive:true });
  window.addEventListener('resize', updateCatalogProgressV73);

  const editorialObserverV73 = 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-visible-v73');
          editorialObserverV73.unobserve(entry.target);
        });
      }, { threshold:.18, rootMargin:'0px 0px -8% 0px' })
    : null;

  document.querySelectorAll('.v73-editorial-image').forEach((el) => {
    if (editorialObserverV73) editorialObserverV73.observe(el);
    else el.classList.add('is-visible-v73');
  });


  setupQuoteFilters();
  renderCatalog();
  renderQuoteCatalog();
  renderQuote();
  updateStickySearchState();
  bindOpenButtons();
})();
