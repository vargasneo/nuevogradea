(() => {
  const priceList = Array.isArray(window.GRADEA_PRICE_LIST) ? window.GRADEA_PRICE_LIST : [];
  const products = priceList
    .filter(p => p && p.name)
    .map(p => ({
      id: p.id || p.sku || `${p.name}-${p.presentation}`,
      sku: p.sku || p.id || '',
      name: p.name,
      presentation: p.presentation || 'Consultar presentación',
      categoryId: p.categoryId || 'general',
      categoryTitle: p.categoryTitle || p.category || 'General',
      type: p.type || 'Producto',
      price: Number(p.price || 0),
      status: p.status || 'Activo'
    }));

  const state = {
    quote: new Map(),
    step: 'products',
    orderNumber: '',
    animationTimer: null
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const normalize = (str='') => str.toString().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const money = value => new Intl.NumberFormat('es-MX', { style:'currency', currency:'MXN' }).format(Number(value || 0));
  const escapeHtml = (value='') => value.toString().replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[ch]));



  function linePriceLabel(item){
    return item.price ? `${money(item.price || 0)} c/u` : 'Precio por confirmar';
  }

  function lineTotalLabel(item){
    return item.price ? money((item.price || 0) * item.qty) : 'Por confirmar';
  }

  function updateMainResultCount(count, available, title){
    const el = document.querySelector('[data-main-result-count]');
    if (!el) return;
    el.textContent = count ? `${count} resultados · ${available} disponibles · ${title}` : 'No aparece ese producto. Agrégalo y lo revisamos contigo.';
  }

  function requestMainSpecialProduct(){
    const q = (searchInput?.value || '').trim();
    const name = q ? `Solicitar este producto: ${q}` : 'Producto a revisar';
    const id = `special-${normalize(name).replace(/[^a-z0-9]+/g,'-')}`;
    const item = state.quote.get(id) || {
      id,
      sku: '',
      name,
      presentation: 'Presentación por confirmar',
      categoryId: 'custom',
      categoryTitle: 'Producto solicitado',
      type: 'Producto especial',
      price: 0,
      status: 'Activo',
      qty: 0
    };
    item.qty += 1;
    state.quote.set(id, item);
    renderQuote();
    showMainQuoteToast('Lo agregamos para revisión');
  }

  function showMainQuoteToast(message){
    let toast = document.querySelector('[data-main-quote-toast]');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'catalog-toast main-catalog-toast';
      toast.setAttribute('data-main-quote-toast', '');
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add('is-visible');
    window.clearTimeout(showMainQuoteToast.timer);
    showMainQuoteToast.timer = window.setTimeout(() => toast.classList.remove('is-visible'), 1800);
  }


  const sidebar = $('[data-main-quote-sidebar]');
  const overlay = $('[data-main-quote-overlay]');
  const catalog = $('[data-main-quote-catalog]');
  const categorySelect = $('[data-main-quote-category]');
  const searchInput = $('[data-main-quote-search]');
  const categoryChips = $('[data-main-category-chips]');
  const selectedWrap = $('[data-main-selected-items]');
  const form = $('[data-main-details-form]');
  const confirmItems = $('[data-main-confirm-items]');
  const confirmDetails = $('[data-main-confirm-details]');
  const sentSummary = $('[data-main-sent-summary]');
  const orderNumberEl = $('[data-main-order-number]');

  if (!sidebar || !overlay || !catalog || !categorySelect || !searchInput || !selectedWrap || !form) {
    return;
  }

  function getCategories(){
    const map = new Map();
    products.forEach(product => {
      const id = product.categoryId || 'general';
      if (!map.has(id)) {
        map.set(id, {
          id,
          title: product.categoryTitle || 'General',
          count: 0,
          available: 0
        });
      }
      const item = map.get(id);
      item.count += 1;
      if (!product.status || product.status === 'Activo') item.available += 1;
    });
    return [...map.values()].sort((a, b) => a.title.localeCompare(b.title));
  }

  function setupCategories(){
    const categories = getCategories();
    categorySelect.innerHTML = '<option value="all">Todos</option>' + categories
      .map(cat => `<option value="${escapeHtml(cat.id)}">${escapeHtml(cat.title)} (${cat.available})</option>`)
      .join('');
    renderCategoryChips();
  }

  function renderCategoryChips(){
    if (!categoryChips) return;
    const current = categorySelect.value || 'all';
    const totalAvailable = products.filter(product => !product.status || product.status === 'Activo').length;
    const categories = getCategories();

    categoryChips.innerHTML = `
      <button type="button" class="${current === 'all' ? 'is-active' : ''}" data-main-chip-category="all">
        <strong>Todos</strong>
        <span>${totalAvailable} productos</span>
      </button>
      ${categories.map(cat => `
        <button type="button" class="${current === cat.id ? 'is-active' : ''}" data-main-chip-category="${escapeHtml(cat.id)}">
          <strong>${escapeHtml(cat.title)}</strong>
          <span>${cat.available} productos</span>
        </button>
      `).join('')}
    `;

    $$('[data-main-chip-category]', categoryChips).forEach(btn => {
      btn.addEventListener('click', () => {
        categorySelect.value = btn.dataset.mainChipCategory;
        renderCategoryChips();
        renderCatalog();
      });
    });
  }

  function selectedCategoryTitle(){
    const current = categorySelect.value || 'all';
    if (current === 'all') return 'Todos';
    const category = getCategories().find(cat => cat.id === current);
    return category ? category.title : 'Categoría';
  }

  function filteredProducts(){
    const q = normalize(searchInput.value || '');
    const category = categorySelect.value || 'all';

    return products.filter(product => {
      const statusOk = !product.status || product.status === 'Activo' || product.status === 'Consultar';
      const categoryOk = category === 'all' || product.categoryId === category;
      const haystack = normalize(`${product.name} ${product.presentation} ${product.categoryTitle} ${product.type} ${product.sku}`);
      return statusOk && categoryOk && (!q || haystack.includes(q));
    });
  }

  function renderCatalog(){
    const list = filteredProducts();
    const title = selectedCategoryTitle();
    const available = list.filter(p => !p.status || p.status === 'Activo').length;
    updateMainResultCount(list.length, available, title);

    catalog.innerHTML = `
      <div class="main-quote-catalog-head">
        <div>
          <p class="eyebrow">Productos para agregar</p>
          <h3>${escapeHtml(title)}</h3>
        </div>
        <span>${available} opciones</span>
      </div>
      ${list.length ? list.map(product => {
        const unavailable = product.status && product.status !== 'Activo';
        const hasPrice = product.price && Number(product.price) > 0;
        return `
          <article class="main-quote-product ${unavailable ? 'is-unavailable' : ''}">
            <div>
              <strong>${escapeHtml(product.name)}</strong>
              <span>${escapeHtml(product.presentation)}</span>
              <div class="main-quote-product-meta">
                <em>${escapeHtml(product.categoryTitle)}</em>
                <b class="${hasPrice ? '' : 'is-pending-price'}">${hasPrice ? money(product.price || 0) : 'Precio por confirmar'}</b>
                ${unavailable ? '<small>Sujeto a disponibilidad</small>' : '<small>Para cocina</small>'}
              </div>
            </div>
            <button type="button" data-main-add-product="${escapeHtml(product.id)}" ${unavailable ? 'disabled' : ''}>${unavailable ? 'Consultar' : 'Agregar'}</button>
          </article>
        `;
      }).join('') : `
        <div class="main-empty-state empty-state-action">
          <strong>No aparece ese producto.</strong>
          <span>Agrégalo a tu pedido y lo revisamos contigo.</span>
          <button type="button" data-main-request-special>Solicitar este producto</button>
        </div>
      `}
    `;

    $$('[data-main-add-product]', catalog).forEach(btn => {
      btn.addEventListener('click', () => addProduct(btn.dataset.mainAddProduct));
    });
    $$('[data-main-request-special]', catalog).forEach(btn => {
      btn.addEventListener('click', requestMainSpecialProduct);
    });
  }

  function addProduct(id){
    const product = products.find(p => p.id === id);
    if (!product) return;
    const item = state.quote.get(id) || {...product, qty:0};
    item.qty += 1;
    state.quote.set(id, item);
    renderQuote();
    showMainQuoteToast('Agregado a tu pedido');
  }

  function setQty(id, qty){
    const item = state.quote.get(id);
    if (!item) return;
    item.qty = Math.max(1, Number(qty || 1));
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
      total: items.reduce((sum, item) => sum + ((item.price || 0) * item.qty), 0)
    };
  }

  function renderSelected(){
    const items = [...state.quote.values()];
    selectedWrap.innerHTML = items.length ? items.map(item => `
      <article class="main-selected-item">
        <div>
          <strong>${escapeHtml(item.name)}</strong>
          <span>${escapeHtml(item.presentation)} · ${escapeHtml(item.categoryTitle)} · ${linePriceLabel(item)}</span>
          <button class="main-remove-item" type="button" data-main-remove-product="${escapeHtml(item.id)}">Quitar</button>
        </div>
        <div class="main-qty-control">
          <button type="button" data-main-minus="${escapeHtml(item.id)}">−</button>
          <input type="number" min="1" value="${item.qty}" data-main-qty="${escapeHtml(item.id)}">
          <button type="button" data-main-plus="${escapeHtml(item.id)}">+</button>
        </div>
      </article>
    `).join('') : '<span class="main-empty-state">Tu pedido está vacío. Busca arriba y agrega productos para empezar.</span>';

    $$('[data-main-remove-product]', selectedWrap).forEach(btn => {
      btn.addEventListener('click', () => removeProduct(btn.dataset.mainRemoveProduct));
    });

    $$('[data-main-minus]', selectedWrap).forEach(btn => {
      btn.addEventListener('click', () => {
        const item = state.quote.get(btn.dataset.mainMinus);
        if (item) setQty(item.id, item.qty - 1);
      });
    });

    $$('[data-main-plus]', selectedWrap).forEach(btn => {
      btn.addEventListener('click', () => {
        const item = state.quote.get(btn.dataset.mainPlus);
        if (item) setQty(item.id, item.qty + 1);
      });
    });

    $$('[data-main-qty]', selectedWrap).forEach(input => {
      input.addEventListener('change', () => setQty(input.dataset.mainQty, parseInt(input.value || '1', 10)));
    });
  }

  function updateTotals(){
    const t = totals();
    const hasItems = t.units > 0;
    $$('[data-main-quote-count]').forEach(el => el.textContent = t.units);
    $$('[data-main-total-lines]').forEach(el => el.textContent = t.lines);
    $$('[data-main-total-units], [data-main-total-units-mirror]').forEach(el => el.textContent = t.units);
    $$('[data-main-total-money]').forEach(el => el.textContent = money(t.total));
    sidebar?.classList.toggle('quote-empty', !hasItems);
    $$('[data-main-go-step="details"]').forEach(btn => {
      btn.classList.toggle('is-disabled', !hasItems);
      btn.setAttribute('aria-disabled', String(!hasItems));
    });
    $$('.main-quote-fab').forEach(el => {
      el.classList.toggle('has-items', hasItems);
      const label = el.querySelector('span');
      if (label) label.textContent = hasItems ? 'Ver pedido' : 'Empezar pedido';
      el.setAttribute('aria-label', hasItems ? `Ver pedido (${t.units})` : 'Empezar pedido');
    });
  }

  function renderConfirm(){
    const items = [...state.quote.values()];
    confirmItems.innerHTML = items.length ? items.map(item => `
      <div class="main-confirm-line">
        <div>
          <strong>${escapeHtml(item.name)}</strong>
          <span>${escapeHtml(item.presentation)} · ${escapeHtml(item.categoryTitle)} · ${linePriceLabel(item)}</span>
        </div>
        <strong>${item.qty} · ${lineTotalLabel(item)}</strong>
      </div>
    `).join('') + `
      <div class="main-confirm-line confirm-line-total">
        <div><strong>Subtotal para confirmar</strong><span>No se cobra aquí. Primero revisamos tu pedido contigo.</span></div>
        <strong>${money(totals().total)}</strong>
      </div>
    ` : '<span class="main-empty-state">Tu pedido está vacío. Busca arriba y agrega productos para empezar.</span>';

    const data = new FormData(form);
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
    const data = new FormData(form);
    const items = [...state.quote.values()];

    sentSummary.innerHTML = `
      <div class="main-confirm-details sent-summary-pro">
        <div class="sent-summary-intro"><strong>Listo, recibimos tu pedido.</strong><span>El equipo de GRADE A revisará precio, disponibilidad y entrega.</span></div>
        <div><strong>Negocio:</strong> ${escapeHtml(data.get('business') || '')}</div>
        <div><strong>Contacto:</strong> ${escapeHtml(data.get('contact') || '')}</div>
        <div><strong>Productos:</strong> ${totals().lines}</div>
        <div><strong>Cantidad total:</strong> ${totals().units}</div>
        <div><strong>Subtotal para confirmar:</strong> ${money(totals().total)}</div>
        <div><strong>Productos:</strong><br>${items.map(item => `${item.qty} x ${escapeHtml(item.name)} (${escapeHtml(item.presentation)}) - ${lineTotalLabel(item)}`).join('<br>')}</div>
      </div>
    `;

    orderNumberEl.textContent = state.orderNumber;
  }

  function renderQuote(){
    renderSelected();
    updateTotals();
    renderConfirm();
  }

  function restartSuccessAnimation(){
    const successBox = $('[data-main-success-animation]');
    if (!successBox) return;
    successBox.classList.remove('main-sent-animated');
    void successBox.offsetWidth;
    successBox.classList.add('main-sent-animated');
  }

  function setStep(step){
    if (step === 'details' && !state.quote.size) {
      alert('Primero agrega al menos un producto.');
      return;
    }
    if (step === 'confirm') {
      if (!state.quote.size) {
        alert('Primero agrega al menos un producto.');
        return;
      }
      if (!form.reportValidity()) return;
      renderConfirm();
    }

    state.step = step;
    $$('[data-main-step]').forEach(section => section.classList.toggle('is-active', section.dataset.mainStep === step));
    $$('[data-main-step-button]').forEach(btn => btn.classList.toggle('is-active', btn.dataset.mainStepButton === step));
    sidebar.classList.toggle('success-mode', step === 'sent');

    if (step === 'sent') restartSuccessAnimation();
  }

  function openQuote(){
    sidebar.removeAttribute('hidden');
    overlay.removeAttribute('hidden');

    if (state.animationTimer) {
      clearTimeout(state.animationTimer);
      state.animationTimer = null;
    }

    overlay.classList.remove('is-opening');
    sidebar.classList.remove('is-opening');
    void sidebar.offsetWidth;

    overlay.classList.add('is-opening');
    sidebar.classList.add('is-opening');
    sidebar.classList.remove('success-mode');
    document.body.classList.add('quote-opened');

    setStep('products');
    renderCategoryChips();
    renderCatalog();
    renderQuote();

    state.animationTimer = setTimeout(() => {
      overlay.classList.remove('is-opening');
      sidebar.classList.remove('is-opening');
    }, 760);
  }

  function closeQuote(){
    if (state.animationTimer) {
      clearTimeout(state.animationTimer);
      state.animationTimer = null;
    }
    overlay.classList.remove('is-opening');
    sidebar.classList.remove('is-opening');
    sidebar.setAttribute('hidden', '');
    overlay.setAttribute('hidden', '');
    sidebar.classList.remove('success-mode');
    document.body.classList.remove('quote-opened');
  }

  function createFolio(){
    const now = new Date();
    return `GA-${now.getFullYear()}${String(now.getMonth()+1).padStart(2,'0')}${String(now.getDate()).padStart(2,'0')}-${String(Math.floor(Math.random()*9000)+1000)}`;
  }

  function submitQuote(){
    if (!state.quote.size) {
      alert('Primero agrega al menos un producto.');
      setStep('products');
      return;
    }
    if (!form.reportValidity()) {
      setStep('details');
      return;
    }

    state.orderNumber = createFolio();
    const data = new FormData(form);
    const items = [...state.quote.values()];

    const bodyText = encodeURIComponent(
`Folio: ${state.orderNumber}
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

Precios y disponibilidad sujetos a confirmación final. No se realiza pago en línea.`
    );

    const subject = encodeURIComponent(`Solicitud de cotización GRADE A ${state.orderNumber}`);
    renderSent();
    setStep('sent');

    // Abre correo sin romper la confirmación visual de la página.
    setTimeout(() => {
      window.location.href = `mailto:gradeacorporation@gmail.com?subject=${subject}&body=${bodyText}`;
    }, 650);
  }

  function bindEvents(){
    $$('[data-main-open-quote]').forEach(btn => {
      btn.addEventListener('click', event => {
        event.preventDefault();
        openQuote();
      });
    });

    $('[data-main-close-quote]')?.addEventListener('click', closeQuote);
    overlay.addEventListener('click', closeQuote);

    $$('[data-main-step-button]').forEach(btn => {
      btn.addEventListener('click', () => setStep(btn.dataset.mainStepButton));
    });

    $$('[data-main-go-step]').forEach(btn => {
      btn.addEventListener('click', () => setStep(btn.dataset.mainGoStep));
    });

    $('[data-main-clear-quote]')?.addEventListener('click', () => {
      state.quote.clear();
      renderQuote();
    });

    $('[data-main-submit-quote]')?.addEventListener('click', submitQuote);
    $('[data-main-print-summary]')?.addEventListener('click', () => window.print());

    searchInput.addEventListener('input', renderCatalog);
    categorySelect.addEventListener('change', () => {
      renderCategoryChips();
      renderCatalog();
    });

    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') closeQuote();
    });
  }

  setupCategories();
  renderCatalog();
  renderQuote();
  bindEvents();
})();
