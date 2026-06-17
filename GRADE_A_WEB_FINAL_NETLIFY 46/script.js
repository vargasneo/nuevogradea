const body = document.body;
const header = document.querySelector('[data-header]');
const navToggle = document.querySelector('[data-nav-toggle]');
const toast = document.querySelector('[data-toast]');
const form = document.querySelector('#member-form');
const loader = document.querySelector('[data-loader]');
const loaderTitle = document.querySelector('[data-loader-title]');
const loaderStatus = document.querySelector('[data-loader-status]');
const loaderProgress = document.querySelector('[data-loader-progress]');
const loaderCount = document.querySelector('[data-loader-count]');

if (loader) body.classList.add('is-loading');

document.querySelectorAll('#year, [data-year]').forEach(el => el.textContent = new Date().getFullYear());

const updateHeader = () => {
  header?.classList.toggle('is-scrolled', window.scrollY > 12);
};
updateHeader();
window.addEventListener('scroll', updateHeader, { passive: true });

const LOADER_STAGES = [
  { title: 'Ordenando catálogo por categoría', status: 'Productos · Presentaciones · Pedidos', target: 0.38 },
  { title: 'Preparando pedido', status: 'Productos · Datos · Revisión', target: 0.70 },
  { title: 'Preparando seguimiento local', status: 'Ciudad Juárez · Entrega local', target: 0.92 }
];

let loaderStageIndex = 0;
let loaderValue = 0;
let loaderAnimFrame = null;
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
  if (loaderTitle) loaderTitle.textContent = 'Todo listo';
  if (loaderStatus) loaderStatus.textContent = 'Entrando a GRADE A';
  if (loaderProgress) loaderProgress.style.setProperty('--loader-progress', '100%');
  if (loaderCount) loaderCount.textContent = '100';
  window.setTimeout(() => {
    loader.classList.add('is-hidden');
    body.classList.remove('is-loading');
  }, 360);
};

const animateLoader = () => {
  if (!loader || loaderClosed) return;
  const elapsed = performance.now() - loaderStartedAt;

  if (!loaderReady) {
    if (elapsed > 760) setLoaderStage(1);
    if (elapsed > 1500) setLoaderStage(2);
  }

  const stageTarget = loaderReady ? 1 : LOADER_STAGES[loaderStageIndex].target;
  const easing = loaderReady ? 0.16 : 0.035;
  loaderValue += (stageTarget - loaderValue) * easing;

  if (loaderProgress) {
    loaderProgress.style.setProperty('--loader-progress', `${Math.min(100, Math.round(loaderValue * 100))}%`);
  }
  if (loaderCount) {
    loaderCount.textContent = String(Math.min(100, Math.round(loaderValue * 100)));
  }

  if (loaderReady && loaderValue > 0.986) {
    closeLoader();
    return;
  }

  loaderAnimFrame = window.requestAnimationFrame(animateLoader);
};

const finishLoader = () => {
  if (loaderReady) return;
  const minDuration = 1000;
  const elapsed = performance.now() - loaderStartedAt;
  const wait = Math.max(0, minDuration - elapsed);
  window.setTimeout(() => {
    loaderReady = true;
    if (loaderTitle) loaderTitle.textContent = 'Todo listo';
    if (loaderStatus) loaderStatus.textContent = 'Entrando a GRADE A';
  }, wait);
};

setLoaderStage(0);
animateLoader();
window.addEventListener('load', finishLoader, { once: true });
window.setTimeout(finishLoader, 1800);

navToggle?.addEventListener('click', () => {
  const isOpen = body.classList.toggle('nav-open');
  navToggle.setAttribute('aria-expanded', String(isOpen));
});

document.querySelectorAll('a[href^="#"]').forEach((link) => {
  link.addEventListener('click', () => {
    body.classList.remove('nav-open');
    navToggle?.setAttribute('aria-expanded', 'false');
  });
});

const revealObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      entry.target.classList.add('is-visible');
      revealObserver.unobserve(entry.target);
    }
  });
}, { threshold: 0.15 });

document.querySelectorAll('.reveal').forEach((el) => revealObserver.observe(el));

form?.addEventListener('submit', (event) => {
  event.preventDefault();

  const data = new FormData(form);
  const folio = `GA-CLIENTE-${new Date().getFullYear()}${String(new Date().getMonth()+1).padStart(2,'0')}${String(new Date().getDate()).padStart(2,'0')}-${String(Math.floor(Math.random()*9000)+1000)}`;

  const bodyText = encodeURIComponent(
`Folio: ${folio}

Solicitud de alta de cliente GRADE A

Negocio: ${data.get('business') || ''}
Encargado: ${data.get('name') || ''}
Tipo de negocio: ${data.get('type') || ''}
WhatsApp: ${data.get('phone') || ''}
Correo: ${data.get('email') || ''}

Productos de interés:
${data.get('interest') || ''}

Origen: formulario Hazte cliente en sitio web`
  );

  const subject = encodeURIComponent(`Alta de cliente GRADE A ${folio}`);
  window.location.href = `mailto:gradeacorporation@gmail.com?subject=${subject}&body=${bodyText}`;

  if (toast) {
    toast.textContent = 'Solicitud preparada. Se abrirá tu correo para enviarla a GRADE A.';
    toast.classList.add('is-visible');
    setTimeout(() => toast.classList.remove('is-visible'), 3800);
  }

  form.reset();
});

const sectorTabs = document.querySelectorAll('.sector-tab');
const sectorImage = document.querySelector('[data-sector-image]');
const sectorKicker = document.querySelector('[data-sector-kicker]');
const sectorTitle = document.querySelector('[data-sector-title]');
const sectorDescription = document.querySelector('[data-sector-description]');
const sectorTags = document.querySelector('[data-sector-tags]');
const sectorData = window.GRADEA_SECTORS || {};

let sectorRotateTimer = null;
const sectorKeys = Object.keys(sectorData);
let activeSectorIndex = Math.max(0, sectorKeys.indexOf('pizzerias'));

const restartSectorRotation = () => {
  clearInterval(sectorRotateTimer);
  if (sectorKeys.length < 2) return;
  sectorRotateTimer = setInterval(() => {
    activeSectorIndex = (activeSectorIndex + 1) % sectorKeys.length;
    updateSectorPanel(sectorKeys[activeSectorIndex], true);
  }, 5200);
};

const updateSectorPanel = (key, fromAuto = false) => {
  const sector = sectorData[key];
  if (!sector) return;

  activeSectorIndex = Math.max(0, sectorKeys.indexOf(key));
  sectorImage?.classList.add('is-switching');

  window.setTimeout(() => {
    if (sectorImage) {
      sectorImage.src = sector.image;
      sectorImage.alt = sector.imageAlt;
    }
    if (sectorKicker) sectorKicker.textContent = sector.kicker;
    if (sectorTitle) sectorTitle.textContent = sector.title;
    if (sectorDescription) sectorDescription.textContent = sector.description;
    if (sectorTags) {
      sectorTags.innerHTML = '';
      sector.tags.forEach((tag) => {
        const span = document.createElement('span');
        span.textContent = tag;
        sectorTags.appendChild(span);
      });
    }
    sectorImage?.classList.remove('is-switching');
  }, 120);

  sectorTabs.forEach((tab) => {
    const active = tab.dataset.sector === key;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
  });

  if (!fromAuto) restartSectorRotation();
};

sectorTabs.forEach((tab) => {
  tab.addEventListener('click', () => updateSectorPanel(tab.dataset.sector));
});
restartSectorRotation();

const catalogSearch = document.querySelector('#catalog-search');
const catalogSections = document.querySelectorAll('[data-catalog-section]');
const productCards = document.querySelectorAll('[data-product-card]');

const normalizeText = (value) => (value || '')
  .toString()
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .trim();

const filterCatalog = () => {
  const query = normalizeText(catalogSearch?.value);
  productCards.forEach((card) => {
    const haystack = normalizeText(`${card.dataset.name} ${card.dataset.category} ${card.dataset.tags} ${card.textContent}`);
    card.classList.toggle('is-hidden', query && !haystack.includes(query));
  });

  catalogSections.forEach((section) => {
    const visibleCards = section.querySelectorAll('[data-product-card]:not(.is-hidden)').length;
    section.classList.toggle('is-hidden', query && visibleCards === 0);
  });
};

catalogSearch?.addEventListener('input', filterCatalog);


document.addEventListener('click', (event) => {
  if (!body.classList.contains('nav-open')) return;
  const isInsideNav = event.target.closest('[data-nav]') || event.target.closest('[data-nav-toggle]');
  if (!isInsideNav) {
    body.classList.remove('nav-open');
    navToggle?.setAttribute('aria-expanded', 'false');
  }
});


/* V45 Royalbev-inspired interaction layer */
(() => {
  const body = document.body;
  const progress = document.querySelector('[data-scroll-progress]');
  const transition = document.querySelector('[data-page-transition]');
  const revealItems = [...document.querySelectorAll('.rb-reveal')];
  const process = document.querySelector('[data-rb-process]');

  const updateProgress = () => {
    if (!progress) return;
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    progress.style.transform = `scaleX(${Math.min(1, Math.max(0, window.scrollY / max))})`;
  };
  updateProgress();
  window.addEventListener('scroll', updateProgress, { passive: true });
  window.addEventListener('resize', updateProgress);

  const revealObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      revealObserver.unobserve(entry.target);
    });
  }, { threshold: 0.16, rootMargin: '0px 0px -6% 0px' });

  revealItems.forEach((item) => revealObserver.observe(item));

  if (process) {
    const processObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        process.style.setProperty('--rb-process', '100%');
        process.querySelectorAll('article').forEach((article, index) => {
          window.setTimeout(() => article.classList.add('is-active'), 130 * index);
        });
        processObserver.unobserve(process);
      });
    }, { threshold: 0.28 });
    processObserver.observe(process);
  }

  document.querySelectorAll('a[href]').forEach((link) => {
    const href = link.getAttribute('href') || '';
    const isInternal = href.endsWith('.html') || href.includes('.html#');
    if (!isInternal || href.startsWith('http')) return;
    link.addEventListener('click', (event) => {
      if (!transition || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      transition.classList.add('is-leaving');
      window.setTimeout(() => { window.location.href = href; }, 210);
    });
  });

  window.addEventListener('pageshow', () => transition?.classList.remove('is-leaving'));
})();


/* V46 interaction layer: scroll underline, active process, premium page transitions */
(() => {
  const progress = document.querySelector('[data-scroll-progress]');
  const transition = document.querySelector('[data-page-transition]');
  const revealItems = [...document.querySelectorAll('.v46-reveal, .v46-underline')];
  const process = document.querySelector('[data-v46-process]');
  const navLinks = [...document.querySelectorAll('.nav-v46 a[href^="#"]')];
  const sections = navLinks
    .map((link) => document.querySelector(link.getAttribute('href')))
    .filter(Boolean);

  const updateProgress = () => {
    if (!progress) return;
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    progress.style.transform = `scaleX(${Math.min(1, Math.max(0, window.scrollY / max))})`;
  };

  updateProgress();
  window.addEventListener('scroll', updateProgress, { passive: true });
  window.addEventListener('resize', updateProgress);

  const revealObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      revealObserver.unobserve(entry.target);
    });
  }, { threshold: 0.14, rootMargin: '0px 0px -7% 0px' });

  revealItems.forEach((item) => revealObserver.observe(item));

  if (process) {
    const processObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        process.classList.add('is-active');
        process.style.setProperty('--v46-process', '100%');
        process.querySelectorAll('article').forEach((article, index) => {
          window.setTimeout(() => article.classList.add('is-active'), 140 * index);
        });
        processObserver.unobserve(process);
      });
    }, { threshold: 0.28 });
    processObserver.observe(process);
  }

  if (sections.length && navLinks.length) {
    const navObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const id = `#${entry.target.id}`;
        navLinks.forEach((link) => link.classList.toggle('is-active', link.getAttribute('href') === id));
      });
    }, { threshold: 0.32, rootMargin: '-20% 0px -52% 0px' });
    sections.forEach((section) => navObserver.observe(section));
  }

  document.querySelectorAll('a[href]').forEach((link) => {
    const href = link.getAttribute('href') || '';
    const isInternalPage = href.endsWith('.html') || href.includes('.html#');
    if (!isInternalPage || href.startsWith('http')) return;
    link.addEventListener('click', (event) => {
      if (!transition || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      transition.classList.add('is-leaving');
      window.setTimeout(() => { window.location.href = href; }, 210);
    });
  });

  window.addEventListener('pageshow', () => transition?.classList.remove('is-leaving'));
})();


/* V50 hero refinement: keep top section focused and avoid duplicated hero noise */
(() => {
  const hero = document.querySelector('.v50-hero');
  if (!hero) return;

  const product = hero.querySelector('.v50-product-main');
  let ticking = false;

  const moveHero = () => {
    ticking = false;
    if (!product || window.matchMedia('(max-width: 1120px)').matches) return;
    const max = Math.max(1, window.innerHeight);
    const ratio = Math.min(1, Math.max(0, window.scrollY / max));
    product.style.setProperty('transform', `translate3d(${-ratio * 18}px, ${-ratio * 20}px, 0) scale(${1 + ratio * .018})`);
  };

  const requestMove = () => {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(moveHero);
  };

  window.addEventListener('scroll', requestMove, { passive: true });
  window.addEventListener('resize', requestMove);
})();


/* V73 · Editorial image reveal layer */
(() => {
  const editorialItems = [...document.querySelectorAll('.v73-editorial-image')];
  if (!editorialItems.length) return;
  if (!('IntersectionObserver' in window)) {
    editorialItems.forEach((el) => el.classList.add('is-visible-v73'));
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible-v73');
      observer.unobserve(entry.target);
    });
  }, { threshold:.18, rootMargin:'0px 0px -8% 0px' });
  editorialItems.forEach((el) => observer.observe(el));
})();
