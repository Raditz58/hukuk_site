document.addEventListener('DOMContentLoaded', () => {
  const content = window.SITE_CONTENT || {};
  const settings = content.settings || {};
  const sections = content.sections || {};
  const practices = content.practices || [];
  const articles = content.articles || [];

  // 1. COPY PROTECTION
  setupCopyProtection();

  // 2. DYNAMICALLY BIND SETTINGS
  bindSettings(settings);

  // 3. RENDER QUICK STRIP & VALUES (ADMIN EDITABLE)
  renderQuickStrip(sections.strip_items, practices);
  renderValuesStrip(sections.values_items, sections.values_quote);

  // 4. RENDER PRACTICES CAROUSEL
  renderPractices(practices);

  // 5. RENDER ARTICLES
  renderArticles(articles);

  // 6. SETUP MODALS, DRAWER & NAVIGATION
  setupModals(settings, articles);
  setupMobileDrawer();
  setupSmoothScroll();
});

// Prevent text copying, selection, drag, and right-click
function setupCopyProtection() {
  const blockEvent = (e) => {
    e.preventDefault();
    return false;
  };

  document.addEventListener('copy', blockEvent);
  document.addEventListener('cut', blockEvent);
  document.addEventListener('selectstart', blockEvent);
  document.addEventListener('dragstart', blockEvent);
  document.addEventListener('contextmenu', blockEvent);

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && ['c', 'x', 'a', 'u', 's', 'p'].includes(String(e.key).toLowerCase())) {
      e.preventDefault();
      return false;
    }
  });
}

// Normalize external URLs (e.g. "www.linkedin.com/..." -> "https://www.linkedin.com/...")
function normalizeUrl(url) {
  if (!url) return '';
  const trimmed = String(url).trim();
  if (!trimmed) return '';
  if (/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

// SVG Icon Registry for Admin-configurable Strips & Values
const ICON_PATHS = {
  scale: '<path d="M16 4v24M6 9h20M9 9 4 19h10L9 9Zm14 0-5 10h10L23 9ZM12 28h8"/>',
  building: '<path d="M5 28h22M8 28V8h16v20M12 13h3m3 0h3m-9 5h3m3 0h3m-9 5h3m3 0h3M12 8V4h8v4"/>',
  shield: '<path d="m16 3 10 4v8c0 7-4 11-10 14C10 26 6 22 6 15V7l10-4Z M11 16l3 3 7-8"/>',
  document: '<path d="M8 4h12l5 5v19H8zM20 4v6h5M12 15h9m-9 5h9m-9 5h6"/>',
  bag: '<path d="M7 11h18l-1.5 16h-15L7 11Zm4 0V8a5 5 0 0 1 10 0v3"/>',
  users: '<path d="M12 14a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm10 1a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM5 26c0-4 3-7 7-7s7 3 7 7m2-6c3 0 6 2 6 6"/>',
  scroll: '<path d="M8 5h14a3 3 0 0 1 0 6H8v13a3 3 0 0 0 6 0v-2h8V11"/>',
  handshake: '<path d="m4 14 5-5 5 3 4-3 6 5-4 5-4-2-4 3-4-2-4-4Z"/>',
  landmark: '<path d="m4 12 12-7 12 7M6 13h20M8 13v12m5-12v12m6-12v12m5-12v12M5 27h22"/>',
  car: '<path d="M4 19h24l-2-8H8l-4 8Zm3 0v5h4v-5m10 0v5h4v-5M9 11l2-4h10l3 4"/>',
  briefcase: '<path d="M5 10h22v16H5zM11 10V6h10v4M5 16h22"/>',
  gem: '<path d="m16 3 12 7-12 19L4 10l12-7ZM4 10h24M10 10l6 19 6-19"/>',
  crown: '<path d="m4 11 5-4 7 5 7-5 5 4-8 10-5-3-5 3-6-10Z"/>',
  check_circle: '<path d="M16 4a11 11 0 1 0 0 22 11 11 0 0 0 0-22ZM11 15l3 3 7-8"/>'
};

function getSvgIcon(name) {
  const path = ICON_PATHS[name] || ICON_PATHS.scale;
  return `<svg viewBox="0 0 32 32">${path}</svg>`;
}

// Update DOM elements based on settings
function bindSettings(settings) {
  if (!settings) return;

  // Brand / Page Title / Meta Description / Footer
  if (settings.lawyer_name) {
    const brandText = document.getElementById('brand-text');
    if (brandText) {
      const subText = settings.lawyer_title || 'HUKUK & DANIŞMANLIK';
      brandText.innerHTML = `${escapeHtml(settings.lawyer_name.toUpperCase())}<small id="brand-subtitle">${escapeHtml(subText.toUpperCase())}</small>`;
    }
  }
  if (!document.body.classList.contains('is-subpage')) {
    if (settings.seo_title) {
      document.title = settings.seo_title;
    } else if (settings.lawyer_name) {
      document.title = `${settings.lawyer_name} | ${settings.lawyer_title || 'Hukuk & Danışmanlık'}`;
    }
    if (settings.seo_description) {
      const metaDesc = document.querySelector('meta[name="description"]');
      if (metaDesc) metaDesc.setAttribute('content', settings.seo_description);
    }
  }

  const footerText = document.getElementById('footer-text');
  if (footerText && settings.footer_text) {
    footerText.textContent = settings.footer_text;
  }

  // Phone, Email, Address
  const phoneEls = document.querySelectorAll('.data-phone');
  phoneEls.forEach(el => {
    const phone = settings.phone || '+90 555 037 18 47';
    el.textContent = phone;
    if (el.tagName === 'A') el.href = `tel:${phone.replace(/\s+/g, '')}`;
  });

  const emailEls = document.querySelectorAll('.data-email');
  emailEls.forEach(el => {
    const email = settings.email || 'av.sumeyraculfa@gmail.com';
    el.textContent = email;
    if (el.tagName === 'A') el.href = `mailto:${email}`;
  });

  const addressText = settings.address || 'MERKEZ MAH. SİLAHŞÖR CAD. NO :42 / 1 Plaza Cubes ŞİŞLİ / İSTANBUL';
  const mapUrl = normalizeUrl(settings.address_map_url) || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressText)}`;
  document.querySelectorAll('.data-address').forEach(el => {
    el.textContent = addressText;
    if (el.tagName === 'A') el.href = mapUrl;
  });

  // Social Media (LinkedIn & Instagram in both Contact section & Footer)
  const linkedinUrl = normalizeUrl(settings.social_linkedin);
  document.querySelectorAll('.data-linkedin').forEach(el => {
    if (linkedinUrl) {
      el.href = linkedinUrl;
      el.style.display = '';
    } else {
      el.style.display = 'none';
    }
  });

  const instagramUrl = normalizeUrl(settings.social_instagram);
  document.querySelectorAll('.data-instagram').forEach(el => {
    if (instagramUrl) {
      el.href = instagramUrl;
      el.style.display = '';
    } else {
      el.style.display = 'none';
    }
  });

  // Hero
  if (settings.hero_headline) {
    const heroH1 = document.querySelector('.hero h1');
    if (heroH1) {
      const srSpan = `<span class="sr-only"> — ${escapeHtml(settings.lawyer_name || 'Av. Sümeyra Culfa')} Hukuk &amp; Danışmanlık, Şişli, İstanbul</span>`;
      heroH1.innerHTML = `${escapeHtml(settings.hero_headline)}<em>${escapeHtml(settings.hero_subheadline || '')}</em>${srSpan}`;
    }
  }
  if (settings.hero_image) {
    const heroEl = document.querySelector('.hero');
    if (heroEl) {
      heroEl.style.background = `linear-gradient(90deg, #101b2b 0%, rgba(16, 27, 43, 0.98) 35%, rgba(16, 27, 43, 0.25) 62%, rgba(16, 27, 43, 0) 100%), url('${settings.hero_image}') right center / contain no-repeat, #101b2b`;
    }
  }

  // About Section
  if (settings.about_kicker) {
    const el = document.getElementById('about-kicker');
    if (el) el.textContent = settings.about_kicker;
  }
  if (settings.about_title || settings.about_subtitle) {
    const el = document.getElementById('about-heading');
    if (el) {
      el.innerHTML = `${escapeHtml(settings.about_title || settings.lawyer_name || 'Av. Sümeyra Culfa')}<em>${escapeHtml(settings.about_subtitle || 'Hukuk & Danışmanlık')}</em>`;
    }
  }
  if (settings.about_text) {
    const aboutP = document.getElementById('about-text');
    if (aboutP) aboutP.textContent = settings.about_text;
  }
  if (settings.about_button_text) {
    const btn = document.getElementById('about-btn');
    if (btn) btn.innerHTML = `${escapeHtml(settings.about_button_text)}&nbsp; →`;
  }
  if (settings.about_image) {
    const imgMain = document.getElementById('about-image');
    const imgBlur = document.getElementById('about-image-blur');
    if (imgMain) imgMain.src = settings.about_image;
    if (imgBlur) imgBlur.src = settings.about_image;
  }

  // Section titles
  if (settings.practices_section_title) {
    const el = document.getElementById('practices-section-title');
    if (el) el.textContent = settings.practices_section_title;
  }
  if (settings.articles_kicker) {
    const el = document.getElementById('articles-kicker');
    if (el) el.textContent = settings.articles_kicker;
  }
  if (settings.articles_title) {
    const el = document.getElementById('articles-title');
    if (el) el.innerHTML = escapeHtml(settings.articles_title).replace(/\n/g, '<br>');
  }
  if (settings.articles_subtitle) {
    const el = document.getElementById('articles-subtitle');
    if (el) el.textContent = settings.articles_subtitle;
  }
  if (settings.articles_all_link_text) {
    const el = document.getElementById('articles-all-link');
    if (el) el.innerHTML = `${escapeHtml(settings.articles_all_link_text)}&nbsp; →`;
  }
  if (settings.contact_kicker) {
    const el = document.getElementById('contact-kicker');
    if (el) el.textContent = settings.contact_kicker;
  }
  if (settings.contact_title) {
    const el = document.getElementById('contact-title');
    if (el) el.textContent = settings.contact_title;
  }

  // Publication / Book Bindings
  if (settings.publication_title) {
    const el = document.getElementById('pub-title');
    if (el) el.textContent = settings.publication_title;
    const coverTitle = document.getElementById('pub-cover-title');
    if (coverTitle) coverTitle.textContent = settings.publication_title;
  }
  if (settings.publication_badge) {
    const el = document.getElementById('pub-badge');
    if (el) el.textContent = settings.publication_badge;
  }
  if (settings.publication_publisher) {
    const el = document.getElementById('pub-cover-publisher');
    if (el) el.textContent = settings.publication_publisher;
  }
  if (settings.publication_author) {
    const el = document.getElementById('pub-cover-author');
    if (el) el.textContent = settings.publication_author;
  }
  if (settings.publication_meta) {
    const el = document.getElementById('pub-meta');
    if (el) el.textContent = settings.publication_meta;
  }
  if (settings.publication_description) {
    const el = document.getElementById('pub-description');
    if (el) el.textContent = settings.publication_description;
  }
  if (settings.publication_link) {
    const el = document.getElementById('pub-link');
    if (el) el.href = normalizeUrl(settings.publication_link);
  }
  if (settings.publication_button_text) {
    const el = document.getElementById('pub-link');
    if (el) el.innerHTML = `${escapeHtml(settings.publication_button_text)}&nbsp; →`;
  }
  if (settings.publication_image) {
    const coverImg = document.getElementById('pub-cover-img');
    const coverBox = document.getElementById('pub-cover-typographic');
    if (coverImg && coverBox) {
      coverImg.src = settings.publication_image;
      coverImg.style.display = 'block';
      coverBox.style.display = 'none';
    }
  }
}

// Render Header Bottom Quick Strip (from Admin sections.json, fallback to practices)
function renderQuickStrip(stripItems, practices) {
  const container = document.getElementById('quick-strip');
  if (!container) return;

  let items = Array.isArray(stripItems) && stripItems.length ? stripItems : null;
  if (!items && practices && practices.length) {
    items = practices.map(p => ({
      title: p.title,
      subtitle: p.subtitle || 'Hukuku',
      icon: 'scale',
      target: p.title
    }));
  }
  if (!items || !items.length) return;

  container.innerHTML = '';
  items.forEach(item => {
    const el = document.createElement('div');
    el.className = 'strip-item';
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    el.innerHTML = `
      <span class="line-icon">${getSvgIcon(item.icon || 'scale')}</span>
      <span>${escapeHtml(item.title || '')}${item.subtitle ? `<br>${escapeHtml(item.subtitle)}` : ''}</span>
    `;
    const handleSelect = () => selectServiceAndScroll(item.target || item.title || '');
    el.addEventListener('click', handleSelect);
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleSelect();
      }
    });
    container.appendChild(el);
  });
}

// Render Values Strip (from Admin sections.json)
function renderValuesStrip(valuesItems, valuesQuote) {
  const container = document.getElementById('values-strip');
  if (!container) return;

  const items = (Array.isArray(valuesItems) && valuesItems.length) ? valuesItems : [
    { line1: 'Profesyonel', line2: 'Yaklaşım', icon: 'gem' },
    { line1: 'Stratejik', line2: 'Danışmanlık', icon: 'scale' },
    { line1: 'Güvenilir', line2: 'İş Ortağı', icon: 'crown' },
    { line1: 'Uluslararası', line2: 'Deneyim', icon: 'check_circle' }
  ];

  container.innerHTML = '';
  items.forEach(v => {
    const div = document.createElement('div');
    div.className = 'value';
    div.innerHTML = `
      <span class="line-icon">${getSvgIcon(v.icon || 'gem')}</span>
      <span>${escapeHtml(v.line1 || '')}${v.line2 ? `<br>${escapeHtml(v.line2)}` : ''}</span>
    `;
    container.appendChild(div);
  });

  const quoteText = valuesQuote || '“Hukuki meselelerde doğru yol,\ndaima güçlü bir danışmanlıkla başlar.”';
  const quoteDiv = document.createElement('div');
  quoteDiv.className = 'value quote';
  quoteDiv.innerHTML = escapeHtml(quoteText).replace(/\n/g, '<br>');
  container.appendChild(quoteDiv);
}

// Render Practice Area Carousel (shows ALL practices with smooth sliding & SEO links)
let practiceCarouselState = { index: 0, timer: null };

function renderPractices(practices) {
  const track = document.getElementById('practice-grid');
  const viewport = document.getElementById('practice-viewport');
  const prevBtn = document.getElementById('practice-prev');
  const nextBtn = document.getElementById('practice-next');
  const dotsWrap = document.getElementById('practice-dots');
  const carousel = document.getElementById('practice-carousel');

  if (!track || !viewport || !practices.length) return;

  track.innerHTML = '';
  practices.forEach((p) => {
    const card = document.createElement('a');
    card.className = 'practice-card';
    const pageUrl = `/calisma-alanlari/${p.urlSlug || p.slug}.html`;
    card.href = pageUrl;
    card.setAttribute('aria-label', `${p.title} ${p.subtitle || 'Hukuku'}`);

    const imgSrc = p.image || '/assets/images/ticaret-hukuku.webp';
    card.innerHTML = `
      <img class="practice-card-blur" src="${imgSrc}" alt="" aria-hidden="true" loading="lazy">
      <img class="practice-card-img" src="${imgSrc}" alt="${escapeHtml(p.title)} ${escapeHtml(p.subtitle || 'Hukuku')} — Av. Sümeyra Culfa" loading="lazy">
      <span>${escapeHtml(p.title)}<small>${escapeHtml(p.subtitle || 'Hukuku')}</small></span>
    `;

    card.addEventListener('click', (e) => {
      if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
        e.preventDefault();
        openPracticeModal(p);
      }
    });

    track.appendChild(card);
  });

  function getVisibleCount() {
    const w = window.innerWidth;
    if (w <= 650) return 1;
    if (w <= 850) return 2;
    if (w <= 1100) return 3;
    return 4;
  }

  function updateCarousel() {
    const visible = getVisibleCount();
    const maxIndex = Math.max(0, practices.length - visible);
    if (practiceCarouselState.index > maxIndex) practiceCarouselState.index = 0;
    if (practiceCarouselState.index < 0) practiceCarouselState.index = maxIndex;

    const firstCard = track.querySelector('.practice-card');
    const gap = 16;
    const stepPx = firstCard ? (firstCard.getBoundingClientRect().width + gap) : 0;
    track.style.transform = `translateX(-${practiceCarouselState.index * stepPx}px)`;

    const showControls = practices.length > visible;
    if (prevBtn) prevBtn.style.display = showControls ? 'flex' : 'none';
    if (nextBtn) nextBtn.style.display = showControls ? 'flex' : 'none';

    if (dotsWrap) {
      dotsWrap.innerHTML = '';
      if (showControls) {
        const totalSteps = maxIndex + 1;
        for (let i = 0; i < totalSteps; i++) {
          const dot = document.createElement('button');
          dot.type = 'button';
          dot.className = `carousel-dot${i === practiceCarouselState.index ? ' active' : ''}`;
          dot.setAttribute('aria-label', `Sayfa ${i + 1}`);
          dot.addEventListener('click', () => {
            practiceCarouselState.index = i;
            updateCarousel();
            restartAutoSlide();
          });
          dotsWrap.appendChild(dot);
        }
      }
    }
  }

  function slideNext() {
    const visible = getVisibleCount();
    const maxIndex = Math.max(0, practices.length - visible);
    practiceCarouselState.index = practiceCarouselState.index >= maxIndex ? 0 : practiceCarouselState.index + 1;
    updateCarousel();
  }

  function slidePrev() {
    const visible = getVisibleCount();
    const maxIndex = Math.max(0, practices.length - visible);
    practiceCarouselState.index = practiceCarouselState.index <= 0 ? maxIndex : practiceCarouselState.index - 1;
    updateCarousel();
  }

  function stopAutoSlide() {
    if (practiceCarouselState.timer) {
      clearInterval(practiceCarouselState.timer);
      practiceCarouselState.timer = null;
    }
  }

  function restartAutoSlide() {
    stopAutoSlide();
    if (practices.length > getVisibleCount()) {
      practiceCarouselState.timer = setInterval(() => {
        const overlay = document.getElementById('modal-overlay');
        if (!overlay || !overlay.classList.contains('active')) {
          slideNext();
        }
      }, 4500);
    }
  }

  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      slidePrev();
      restartAutoSlide();
    });
  }
  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      slideNext();
      restartAutoSlide();
    });
  }

  if (carousel) {
    carousel.addEventListener('mouseenter', stopAutoSlide);
    carousel.addEventListener('mouseleave', restartAutoSlide);

    let touchStartX = 0;
    carousel.addEventListener('touchstart', (e) => {
      touchStartX = e.changedTouches[0].screenX;
      stopAutoSlide();
    }, { passive: true });
    carousel.addEventListener('touchend', (e) => {
      const diff = touchStartX - e.changedTouches[0].screenX;
      if (Math.abs(diff) > 40) {
        if (diff > 0) slideNext();
        else slidePrev();
      }
      restartAutoSlide();
    }, { passive: true });
  }

  window.addEventListener('resize', updateCarousel);
  updateCarousel();
  restartAutoSlide();
}

// Helper for article PDF URL
function getArticlePdfUrl(article) {
  if (!article) return '';
  return normalizeUrl(article.pdfLink || article.pdfFile || '');
}

function handleArticleClick(article) {
  const pdfUrl = getArticlePdfUrl(article);
  if (pdfUrl && article.directPdf !== false) {
    window.open(pdfUrl, '_blank', 'noopener,noreferrer');
  } else {
    openArticleModal(article);
  }
}

// Render Articles Grid (with paging if > 3 articles + SEO links)
let articlesPageOffset = 0;

function renderArticles(articles) {
  const container = document.getElementById('articles-cards-container');
  const pager = document.getElementById('articles-pager');
  const prevBtn = document.getElementById('articles-prev');
  const nextBtn = document.getElementById('articles-next');
  if (!container || !articles.length) return;

  function drawPage() {
    container.innerHTML = '';
    const pageSize = 3;
    const total = articles.length;
    const items = [];
    for (let i = 0; i < Math.min(pageSize, total); i++) {
      items.push(articles[(articlesPageOffset + i) % total]);
    }

    items.forEach((art) => {
      const card = document.createElement('a');
      card.className = 'article';
      const pdfUrl = getArticlePdfUrl(art);
      const articleUrl = `/makaleler/${art.urlSlug || art.slug}.html`;
      card.href = (pdfUrl && art.directPdf !== false) ? pdfUrl : articleUrl;
      if (pdfUrl && art.directPdf !== false) {
        card.target = '_blank';
        card.rel = 'noopener noreferrer';
      }
      card.setAttribute('aria-label', art.title);

      const imgSrc = art.coverImage || '/assets/images/makale-ticaret.webp';
      const pdfBadge = pdfUrl ? `<span class="article-pdf-pill">PDF</span>` : '';
      const hintText = pdfUrl ? 'Orijinal PDF\'i Aç →' : 'Makaleyi Oku →';

      card.innerHTML = `
        <div class="article-img-wrap">
          <img class="article-img-blur" src="${imgSrc}" alt="" aria-hidden="true" loading="lazy">
          <img class="article-img-main" src="${imgSrc}" alt="${escapeHtml(art.title)} — Av. Sümeyra Culfa" loading="lazy">
          ${pdfBadge}
        </div>
        <div class="article-body">
          <div>
            <div class="date">${escapeHtml(art.date || '')}</div>
            <h3>${escapeHtml(art.title)}</h3>
          </div>
          <div class="article-link-hint">${hintText}</div>
        </div>
      `;

      card.addEventListener('click', (e) => {
        if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
          e.preventDefault();
          handleArticleClick(art);
        }
      });

      container.appendChild(card);
    });
  }

  if (pager && articles.length > 3) {
    pager.style.display = 'flex';
    if (prevBtn) {
      prevBtn.onclick = () => {
        articlesPageOffset = (articlesPageOffset - 1 + articles.length) % articles.length;
        drawPage();
      };
    }
    if (nextBtn) {
      nextBtn.onclick = () => {
        articlesPageOffset = (articlesPageOffset + 1) % articles.length;
        drawPage();
      };
    }
  }

  drawPage();
}

// Modals Handling
function setupModals(settings, articles) {
  const overlay = document.getElementById('modal-overlay');
  const closeBtn = document.getElementById('modal-close');

  if (!overlay || !closeBtn) return;

  closeBtn.addEventListener('click', closeModal);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && overlay.classList.contains('active')) {
      closeModal();
    }
  });

  const allArticlesLink = document.getElementById('articles-all-link');
  if (allArticlesLink) {
    allArticlesLink.addEventListener('click', (e) => {
      e.preventDefault();
      openAllArticlesModal(articles);
    });
  }

  const privacyLink = document.getElementById('footer-privacy-link');
  if (privacyLink) {
    privacyLink.addEventListener('click', (e) => {
      e.preventDefault();
      openLegalModal(
        settings.privacy_title || 'Gizlilik Politikası',
        settings.privacy_text || 'Bu web sitesi Av. Sümeyra Culfa Hukuk & Danışmanlık tarafından yalnızca bilgilendirme amacıyla hazırlanmıştır.'
      );
    });
  }

  const kvkkLink = document.getElementById('footer-kvkk-link');
  if (kvkkLink) {
    kvkkLink.addEventListener('click', (e) => {
      e.preventDefault();
      openLegalModal(
        settings.kvkk_title || 'KVKK Aydınlatma Metni',
        settings.kvkk_text || '6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) kapsamında kişisel verileriniz ilgili mevzuata uygun şekilde korunmaktadır.'
      );
    });
  }
}

function openAllArticlesModal(articles) {
  const overlay = document.getElementById('modal-overlay');
  const modalContent = document.getElementById('modal-body-dynamic');
  if (!overlay || !modalContent) return;

  const list = Array.isArray(articles) ? articles : [];
  const rowsHtml = list.map((art, idx) => {
    const imgSrc = art.coverImage || '/assets/images/makale-ticaret.webp';
    const pdfUrl = getArticlePdfUrl(art);
    const badge = pdfUrl ? '<span style="color:var(--gold-dark); font-weight:600;"> • Orijinal PDF</span>' : '';
    return `
      <div class="all-article-row" data-article-idx="${idx}" role="button" tabindex="0">
        <div class="all-article-thumb">
          <img src="${imgSrc}" alt="${escapeHtml(art.title)}" loading="lazy">
        </div>
        <div class="all-article-info">
          <div class="date">${escapeHtml(art.date || '')}${badge}</div>
          <h4>${escapeHtml(art.title)}</h4>
          <p>${escapeHtml(art.summary || '')}</p>
        </div>
      </div>
    `;
  }).join('');

  modalContent.innerHTML = `
    <div class="modal-tag">Makale Arşivi (${list.length})</div>
    <h2 class="modal-title">Tüm Makaleler</h2>
    <div class="all-articles-list">
      ${rowsHtml || '<p>Henüz makale eklenmemiş.</p>'}
    </div>
    <div class="modal-footer">
      <div style="font-size:14px; color:#555;">Okumak veya PDF\'ini açmak istediğiniz makaleye tıklayın.</div>
      <button class="btn dark-btn" onclick="closeModal();">Kapat</button>
    </div>
  `;

  modalContent.querySelectorAll('.all-article-row').forEach(row => {
    const idx = Number(row.getAttribute('data-article-idx'));
    const art = list[idx];
    row.addEventListener('click', () => handleArticleClick(art));
    row.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleArticleClick(art);
      }
    });
  });

  overlay.classList.add('active');
  document.body.style.overflow = 'hidden';
}

function openLegalModal(title, bodyMarkdown) {
  const overlay = document.getElementById('modal-overlay');
  const modalContent = document.getElementById('modal-body-dynamic');
  if (!overlay || !modalContent) return;

  modalContent.innerHTML = `
    <div class="modal-tag">Hukuki Bilgilendirme</div>
    <h2 class="modal-title">${escapeHtml(title)}</h2>
    <div class="modal-content">
      ${parseSimpleMarkdown(bodyMarkdown)}
    </div>
    <div class="modal-footer">
      <div style="font-size:14px; color:#555;">Sorularınız için iletişim bölümünden bize ulaşabilirsiniz.</div>
      <button class="btn dark-btn" onclick="closeModal();">Kapat</button>
    </div>
  `;

  overlay.classList.add('active');
  document.body.style.overflow = 'hidden';
}

function openArticleModal(article) {
  const overlay = document.getElementById('modal-overlay');
  const modalContent = document.getElementById('modal-body-dynamic');
  if (!overlay || !modalContent || !article) return;

  const imgSrc = article.coverImage || '/assets/images/makale-ticaret.webp';
  const pdfUrl = getArticlePdfUrl(article);
  const articlePageUrl = `/makaleler/${article.urlSlug || article.slug}.html`;
  const formattedHtml = parseSimpleMarkdown(article.body || article.summary || '');
  const pdfButtonHtml = pdfUrl
    ? `<a class="btn dark-btn" href="${escapeHtml(pdfUrl)}" target="_blank" rel="noopener noreferrer">Orijinal PDF'e Git&nbsp; →</a>`
    : '';

  modalContent.innerHTML = `
    <div class="modal-tag">${escapeHtml(article.category || 'Hukuki Değerlendirme')}</div>
    <h2 class="modal-title">${escapeHtml(article.title)}</h2>
    <div class="modal-meta">
      <span><strong>Tarih:</strong> ${escapeHtml(article.date || '')}</span>
      <span><strong>Yazar:</strong> Av. Sümeyra Culfa</span>
    </div>
    <img class="modal-cover" src="${imgSrc}" alt="${escapeHtml(article.title)}">
    <div class="modal-content">
      ${formattedHtml}
    </div>
    <div class="modal-footer">
      <div style="font-size:14px; color:#555;"><a href="${escapeHtml(articlePageUrl)}" style="text-decoration:underline; color:var(--gold-dark);">Makale Sayfasına Git ↗</a></div>
      <div class="modal-footer-actions">
        ${pdfButtonHtml}
        <button class="btn dark-btn" onclick="closeModal();">Kapat</button>
      </div>
    </div>
  `;

  overlay.classList.add('active');
  document.body.style.overflow = 'hidden';
}

function openPracticeModal(practice) {
  const overlay = document.getElementById('modal-overlay');
  const modalContent = document.getElementById('modal-body-dynamic');
  if (!overlay || !modalContent || !practice) return;

  const imgSrc = practice.image || '/assets/images/ticaret-hukuku.webp';
  const practicePageUrl = `/calisma-alanlari/${practice.urlSlug || practice.slug}.html`;
  const servicesHtml = (practice.services && practice.services.length)
    ? `<ul>${practice.services.map(s => `<li>${escapeHtml(s)}</li>`).join('')}</ul>`
    : '';

  modalContent.innerHTML = `
    <div class="modal-tag">Çalışma Alanımız</div>
    <h2 class="modal-title">${escapeHtml(practice.title)} ${escapeHtml(practice.subtitle || 'Hukuku')}</h2>
    <img class="modal-cover" src="${imgSrc}" alt="${escapeHtml(practice.title)}">
    <div class="modal-content">
      <p><strong>Genel Bakış:</strong> ${escapeHtml(practice.description || '')}</p>
      ${servicesHtml ? `<h4>Başlıca Hizmet Kalemlerimiz:</h4>${servicesHtml}` : ''}
    </div>
    <div class="modal-footer">
      <div style="font-size:14px; color:#555;"><a href="${escapeHtml(practicePageUrl)}" style="text-decoration:underline; color:var(--gold-dark);">Detay Sayfasını Aç ↗</a></div>
      <button class="btn dark-btn" onclick="closeModal();">Kapat</button>
    </div>
  `;

  overlay.classList.add('active');
  document.body.style.overflow = 'hidden';
}

window.selectServiceAndScroll = function(serviceName) {
  closeModal();
  const content = window.SITE_CONTENT || {};
  const practices = content.practices || [];
  const query = String(serviceName || '').trim().toLowerCase();
  const found = practices.find(p => {
    const full = `${p.title || ''} ${p.subtitle || ''}`.trim().toLowerCase();
    return full.includes(query) || (p.title || '').trim().toLowerCase().includes(query);
  });
  if (found) {
    openPracticeModal(found);
  } else {
    const target = document.getElementById('calisma-alanlari') || document.getElementById('uzmanlik');
    if (target) target.scrollIntoView({ behavior: 'smooth' });
  }
};

window.closeModal = function() {
  const overlay = document.getElementById('modal-overlay');
  if (overlay) {
    overlay.classList.remove('active');
    document.body.style.overflow = '';
  }
};

// Mobile Drawer
function setupMobileDrawer() {
  const openBtn = document.getElementById('mobile-menu-toggle');
  const closeBtn = document.getElementById('mobile-menu-close');
  const drawer = document.getElementById('mobile-drawer');

  if (!openBtn || !closeBtn || !drawer) return;

  openBtn.addEventListener('click', () => {
    drawer.classList.add('active');
    document.body.style.overflow = 'hidden';
  });

  closeBtn.addEventListener('click', () => {
    drawer.classList.remove('active');
    document.body.style.overflow = '';
  });

  drawer.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', () => {
      drawer.classList.remove('active');
      document.body.style.overflow = '';
    });
  });
}

// Smooth scroll
function setupSmoothScroll() {
  document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function(e) {
      let targetId = this.getAttribute('href').slice(1);
      if (!targetId) return;
      if (targetId === 'uzmanlik') targetId = 'calisma-alanlari';
      const targetEl = document.getElementById(targetId);
      if (targetEl) {
        e.preventDefault();
        targetEl.scrollIntoView({ behavior: 'smooth' });
      }
    });
  });
}

// Simple Markdown Parser (Headers, bold, italics, images, links, lists, blockquotes)
function parseSimpleMarkdown(md) {
  if (!md) return '';
  let html = String(md)
    .replace(/!\[(.*?)\]\((.*?)\)/gim, '<img src="$2" alt="$1" loading="lazy">')
    .replace(/\[(.*?)\]\((.*?)\)/gim, '<a href="$2" target="_blank" rel="noopener noreferrer" style="color:var(--gold-dark); text-decoration:underline;">$1</a>')
    .replace(/^### (.*$)/gim, '<h3>$1</h3>')
    .replace(/^## (.*$)/gim, '<h2>$1</h2>')
    .replace(/^# (.*$)/gim, '<h1>$1</h1>')
    .replace(/^\> (.*$)/gim, '<blockquote>$1</blockquote>')
    .replace(/\*\*(.*?)\*\*/gim, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/gim, '<em>$1</em>')
    .replace(/^\s*\*\s+(.*$)/gim, '<li>$1</li>')
    .replace(/^\s*\d+\.\s+(.*$)/gim, '<li>$1</li>')
    .replace(/\n\s*\n/gim, '</p><p>');

  // Wrap lists
  html = html.replace(/(<li>.*<\/li>)/gim, '<ul>$1</ul>');
  // Clean adjacent uls
  html = html.replace(/<\/ul>\s*<ul>/gim, '');

  return `<p>${html}</p>`;
}

// HTML Escape helper
function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
