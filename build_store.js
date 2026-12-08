const fs = require('fs');
const path = require('path');

let sharp = null;
try {
    sharp = require('sharp');
} catch (e) {
    console.warn('sharp modülü yüklenemedi, mevcut WebP görseller doğrudan kopyalanacak.');
}

// ============================================================================
// HELPERS
// ============================================================================
function unquoteYamlString(val) {
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        const inner = val.slice(1, -1);
        if (val.startsWith('"')) {
            return inner.replace(/\\"/g, '"').replace(/\\n/g, '\n').replace(/\\\\/g, '\\');
        }
        return inner.replace(/''/g, "'");
    }
    return val;
}

function parseYamlValue(raw) {
    const trimmed = raw.trim();
    if (trimmed === 'true') return true;
    if (trimmed === 'false') return false;
    if (trimmed === 'null' || trimmed === '~') return null;
    if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
    return unquoteYamlString(trimmed);
}

function parseMarkdownFrontmatter(content) {
    const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
    if (!match) return { meta: {}, body: content };
    const rawMeta = match[1];
    const body = match[2];
    const meta = {};
    const lines = rawMeta.split(/\r?\n/);

    let currentKey = null;
    let blockMode = null;
    let multilineBuffer = [];

    function flushCurrent() {
        if (!currentKey) return;
        if (blockMode === '|') {
            meta[currentKey] = multilineBuffer.join('\n').trim();
        } else if (blockMode === '>') {
            meta[currentKey] = multilineBuffer.join(' ').trim();
        } else if (multilineBuffer.length > 0) {
            const combined = multilineBuffer.join(' ').trim();
            meta[currentKey] = parseYamlValue(combined);
        }
        currentKey = null;
        blockMode = null;
        multilineBuffer = [];
    }

    for (const line of lines) {
        if (/^[ \t]+/.test(line) && currentKey) {
            multilineBuffer.push(line.trim());
            continue;
        }
        if (line.trim() === '' && currentKey && blockMode) {
            multilineBuffer.push('');
            continue;
        }
        const keyMatch = line.match(/^([A-Za-z0-9_-]+):(.*)$/);
        if (keyMatch) {
            flushCurrent();
            currentKey = keyMatch[1].trim();
            const rest = keyMatch[2].trim();
            if (rest === '|' || rest === '|-') {
                blockMode = '|';
            } else if (rest === '>' || rest === '>-') {
                blockMode = '>';
            } else if (rest === '') {
                multilineBuffer = [];
            } else {
                multilineBuffer = [rest];
            }
        }
    }
    flushCurrent();

    return { meta, body };
}

function slugifyTr(str) {
    if (!str) return 'sayfa';
    const trMap = {
        'ç': 'c', 'Ç': 'c', 'ğ': 'g', 'Ğ': 'g', 'ı': 'i', 'İ': 'i',
        'ö': 'o', 'Ö': 'o', 'ş': 's', 'Ş': 's', 'ü': 'u', 'Ü': 'u',
        'î': 'i', 'Î': 'i', 'â': 'a', 'Â': 'a', 'û': 'u', 'Û': 'u'
    };
    return String(str)
        .split('')
        .map(ch => trMap[ch] || ch)
        .join('')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'sayfa';
}

const TR_MONTHS = {
    'ocak': 0, 'şubat': 1, 'subat': 1, 'mart': 2, 'nisan': 3,
    'mayıs': 4, 'mayis': 4, 'haziran': 5, 'temmuz': 6, 'ağustos': 7, 'agustos': 7,
    'eylül': 8, 'eylul': 8, 'ekim': 9, 'kasım': 10, 'kasim': 10, 'aralık': 11, 'aralik': 11
};

function parseArticleDateScore(dateStr) {
    if (!dateStr) return 0;
    const s = String(dateStr).trim().toLowerCase();
    const dotMatch = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    if (dotMatch) {
        return new Date(Number(dotMatch[3]), Number(dotMatch[2]) - 1, Number(dotMatch[1])).getTime();
    }
    const words = s.split(/\s+/);
    if (words.length >= 3) {
        const day = parseInt(words[0], 10);
        const month = TR_MONTHS[words[1]];
        const year = parseInt(words[2], 10);
        if (!isNaN(day) && month !== undefined && !isNaN(year)) {
            return new Date(year, month, day).getTime();
        }
    }
    const parsed = Date.parse(dateStr);
    return isNaN(parsed) ? 0 : parsed;
}

function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function normalizeUrl(url) {
    if (!url) return '';
    const trimmed = String(url).trim();
    if (!trimmed) return '';
    if (/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(trimmed)) return trimmed;
    return `https://${trimmed}`;
}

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

    html = html.replace(/(<li>.*<\/li>)/gim, '<ul>$1</ul>');
    html = html.replace(/<\/ul>\s*<ul>/gim, '');
    return `<p>${html}</p>`;
}

function copyRecursiveSync(src, dest, skipDirNames = new Set()) {
    const exists = fs.existsSync(src);
    if (!exists) return;
    const stats = fs.statSync(src);
    if (stats.isDirectory()) {
        const baseName = path.basename(src);
        if (skipDirNames.has(baseName)) return;
        if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
        fs.readdirSync(src).forEach(child => {
            copyRecursiveSync(path.join(src, child), path.join(dest, child), skipDirNames);
        });
    } else {
        const destDir = path.dirname(dest);
        if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });
        fs.copyFileSync(src, dest);
    }
}

function cleanDirSync(dirPath) {
    if (fs.existsSync(dirPath)) {
        fs.rmSync(dirPath, { recursive: true, force: true });
    }
}

function rewriteImageRefs(text, convertedMap) {
    if (!text || !convertedMap || convertedMap.size === 0) return text;
    return String(text).replace(/(\/?assets\/images\/)([^"'\s)]+?)\.(jpg|jpeg|png)/gi, (full, prefix, name, ext) => {
        const origKey = `${name}.${ext}`.toLowerCase();
        const webpName = convertedMap.get(origKey);
        if (webpName) return `${prefix}${webpName}`;
        return full;
    });
}

function rewriteObjectImageRefs(obj, convertedMap) {
    if (!obj || convertedMap.size === 0) return obj;
    if (typeof obj === 'string') return rewriteImageRefs(obj, convertedMap);
    if (Array.isArray(obj)) return obj.map(item => rewriteObjectImageRefs(item, convertedMap));
    if (typeof obj === 'object') {
        const out = {};
        for (const [k, v] of Object.entries(obj)) {
            out[k] = rewriteObjectImageRefs(v, convertedMap);
        }
        return out;
    }
    return obj;
}

// ============================================================================
// MAIN BUILD PIPELINE
// ============================================================================
async function main() {
    // 1. Load Articles
    const articlesDir = 'content/articles';
    const articles = [];
    const usedArticleSlugs = new Set();
    if (fs.existsSync(articlesDir)) {
        const files = fs.readdirSync(articlesDir).sort();
        files.forEach(f => {
            if (f.endsWith('.md')) {
                const raw = fs.readFileSync(path.join(articlesDir, f), 'utf8');
                const { meta, body } = parseMarkdownFrontmatter(raw);
                const rawSlug = f.replace(/\.md$/, '');
                let urlSlug = slugifyTr(rawSlug);
                if (usedArticleSlugs.has(urlSlug)) urlSlug += '-' + usedArticleSlugs.size;
                usedArticleSlugs.add(urlSlug);
                articles.push({
                    slug: rawSlug,
                    urlSlug,
                    ...meta,
                    body: body.trim()
                });
            }
        });
    }
    articles.sort((a, b) => {
        const hasOrderA = typeof a.order === 'number' && !isNaN(a.order);
        const hasOrderB = typeof b.order === 'number' && !isNaN(b.order);
        if (hasOrderA && hasOrderB) return a.order - b.order;
        if (hasOrderA) return -1;
        if (hasOrderB) return 1;
        return parseArticleDateScore(b.date) - parseArticleDateScore(a.date);
    });

    // 2. Load Practices
    const practicesDir = 'content/practices';
    const practices = [];
    const usedPracticeSlugs = new Set();
    if (fs.existsSync(practicesDir)) {
        const files = fs.readdirSync(practicesDir).sort();
        files.forEach(f => {
            if (f.endsWith('.json')) {
                const raw = fs.readFileSync(path.join(practicesDir, f), 'utf8');
                try {
                    const data = JSON.parse(raw);
                    const rawSlug = f.replace(/\.json$/, '');
                    const labelSlug = slugifyTr(`${data.title || rawSlug}-${data.subtitle || ''}`);
                    let urlSlug = labelSlug || slugifyTr(rawSlug);
                    if (usedPracticeSlugs.has(urlSlug)) urlSlug += '-' + usedPracticeSlugs.size;
                    usedPracticeSlugs.add(urlSlug);
                    practices.push({
                        slug: rawSlug,
                        urlSlug,
                        ...data
                    });
                } catch (e) {
                    console.error('Error parsing', f, e);
                }
            }
        });
    }
    practices.sort((a, b) => (a.order || 99) - (b.order || 99));

    // 3. Load Settings & Sections
    let settings = {};
    if (fs.existsSync('content/settings.json')) {
        settings = JSON.parse(fs.readFileSync('content/settings.json', 'utf8'));
    }
    let sections = {};
    if (fs.existsSync('content/sections.json')) {
        sections = JSON.parse(fs.readFileSync('content/sections.json', 'utf8'));
    }

    const siteUrl = (settings.site_url || 'https://sumeyraculfa.av.tr').replace(/\/+$/, '');

    // 4. Write local js/content-store.js
    const localStoreContent = `// Otomatik oluşturulmuş içerik deposu (Hem yerel hem Netlify için)
window.SITE_CONTENT = {
  settings: ${JSON.stringify(settings, null, 2)},
  sections: ${JSON.stringify(sections, null, 2)},
  practices: ${JSON.stringify(practices, null, 2)},
  articles: ${JSON.stringify(articles, null, 2)}
};
`;
    fs.writeFileSync('js/content-store.js', localStoreContent, 'utf8');
    console.log('js/content-store.js generated successfully! Articles:', articles.length, 'Practices:', practices.length);

    // 5. Prepare clean dist/ directory
    const distDir = path.resolve('dist');
    if (!fs.existsSync(distDir)) fs.mkdirSync(distDir, { recursive: true });

    // Clean stale asset images and generated SEO subpages in dist
    cleanDirSync(path.join(distDir, 'assets', 'images'));
    cleanDirSync(path.join(distDir, 'makaleler'));
    cleanDirSync(path.join(distDir, 'calisma-alanlari'));

    // Copy non-image folders (admin, content, css, js) & assets/files if any
    ['admin', 'content', 'css', 'js'].forEach(item => {
        if (fs.existsSync(item)) copyRecursiveSync(item, path.join(distDir, item));
    });
    fs.readdirSync('.').forEach(fn => {
        if (/^google[a-z0-9]+\.html$/i.test(fn)) {
            fs.copyFileSync(fn, path.join(distDir, fn));
        }
    });
    if (fs.existsSync('assets')) {
        fs.readdirSync('assets').forEach(sub => {
            if (sub !== 'images') {
                copyRecursiveSync(path.join('assets', sub), path.join(distDir, 'assets', sub));
            }
        });
    }

    // 6. Optimize & Resize Images into dist/assets/images/ (Auto WebP for Admin uploads!)
    const srcImgDir = path.resolve('assets', 'images');
    const distImgDir = path.join(distDir, 'assets', 'images');
    fs.mkdirSync(distImgDir, { recursive: true });

    const convertedMap = new Map(); // lowercase original filename -> webp filename
    let optimizedCount = 0;

    if (fs.existsSync(srcImgDir)) {
        const imgEntries = fs.readdirSync(srcImgDir);
        for (const fn of imgEntries) {
            const srcPath = path.join(srcImgDir, fn);
            if (!fs.statSync(srcPath).isFile()) continue; // skip yazısız/ directory!

            const ext = path.extname(fn).toLowerCase();
            const base = path.basename(fn, path.extname(fn));

            // Keep og-cover.jpg and favicon.svg as-is for universal social/browser compatibility
            if (fn === 'og-cover.jpg' || ext === '.svg' || ext === '.ico') {
                fs.copyFileSync(srcPath, path.join(distImgDir, fn));
                continue;
            }

            if (sharp && ['.jpg', '.jpeg', '.png'].includes(ext)) {
                const maxDim = base === 'hero-bg' ? 1400 : 1000;
                const webpName = `${base}.webp`;
                const destPath = path.join(distImgDir, webpName);
                try {
                    await sharp(srcPath)
                        .rotate()
                        .resize({ width: maxDim, height: maxDim, fit: 'inside', withoutEnlargement: true })
                        .webp({ quality: 83 })
                        .toFile(destPath);
                    convertedMap.set(fn.toLowerCase(), webpName);
                    optimizedCount++;
                } catch (err) {
                    console.warn('Görsel dönüştürme hatası:', fn, err.message);
                    fs.copyFileSync(srcPath, path.join(distImgDir, fn));
                }
            } else if (sharp && ext === '.webp') {
                const destPath = path.join(distImgDir, fn);
                try {
                    const meta = await sharp(srcPath).metadata();
                    const maxDim = base === 'hero-bg' ? 1400 : 1000;
                    if ((meta.width && meta.width > maxDim) || (meta.height && meta.height > maxDim)) {
                        await sharp(srcPath)
                            .rotate()
                            .resize({ width: maxDim, height: maxDim, fit: 'inside', withoutEnlargement: true })
                            .webp({ quality: 83 })
                            .toFile(destPath);
                        optimizedCount++;
                    } else {
                        fs.copyFileSync(srcPath, destPath);
                    }
                } catch (err) {
                    fs.copyFileSync(srcPath, destPath);
                }
            } else {
                fs.copyFileSync(srcPath, path.join(distImgDir, fn));
            }
        }
    }
    if (optimizedCount > 0) {
        console.log(`Otomatik görsel boyutlandırma/WebP dönüşümü tamamlandı: ${optimizedCount} görsel.`);
    }

    // Apply convertedMap to dist data so any newly uploaded JPG/PNG in Admin serves .webp in production
    const distSettings = rewriteObjectImageRefs(settings, convertedMap);
    const distSections = rewriteObjectImageRefs(sections, convertedMap);
    const distPractices = rewriteObjectImageRefs(practices, convertedMap);
    const distArticles = rewriteObjectImageRefs(articles, convertedMap);

    const distStoreContent = `// Otomatik oluşturulmuş içerik deposu (Production WebP optimize edilmiş)
window.SITE_CONTENT = {
  settings: ${JSON.stringify(distSettings, null, 2)},
  sections: ${JSON.stringify(distSections, null, 2)},
  practices: ${JSON.stringify(distPractices, null, 2)},
  articles: ${JSON.stringify(distArticles, null, 2)}
};
`;
    fs.writeFileSync(path.join(distDir, 'js', 'content-store.js'), distStoreContent, 'utf8');

    // Also rewrite css/style.css in dist if needed
    const distCssPath = path.join(distDir, 'css', 'style.css');
    if (fs.existsSync(distCssPath)) {
        fs.writeFileSync(distCssPath, rewriteImageRefs(fs.readFileSync(distCssPath, 'utf8'), convertedMap), 'utf8');
    }

    // 7. Build SEO JSON-LD & Prerendered HTML for dist/index.html
    const sameAs = [
        normalizeUrl(distSettings.social_linkedin),
        normalizeUrl(distSettings.social_instagram)
    ].filter(Boolean);

    const jsonLdGraph = {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'WebSite',
                '@id': `${siteUrl}/#website`,
                'url': `${siteUrl}/`,
                'name': `${distSettings.lawyer_name || 'Av. Sümeyra Culfa'} | ${distSettings.lawyer_title || 'Hukuk & Danışmanlık'}`,
                'inLanguage': 'tr-TR'
            },
            {
                '@type': ['LegalService', 'Attorney'],
                '@id': `${siteUrl}/#legalservice`,
                'name': `${distSettings.lawyer_name || 'Av. Sümeyra Culfa'} | ${distSettings.lawyer_title || 'Hukuk & Danışmanlık'}`,
                'url': `${siteUrl}/`,
                'image': `${siteUrl}/assets/images/og-cover.jpg`,
                'telephone': (distSettings.phone || '+905550371847').replace(/\s+/g, ''),
                'email': distSettings.email || 'av.sumeyraculfa@gmail.com',
                'description': distSettings.seo_description || distSettings.about_text || '',
                'address': {
                    '@type': 'PostalAddress',
                    'streetAddress': distSettings.address || 'MERKEZ MAH. SİLAHŞÖR CAD. NO :42 / 1 Plaza Cubes',
                    'addressLocality': 'Şişli',
                    'addressRegion': 'İstanbul',
                    'addressCountry': 'TR'
                },
                'areaServed': ['Şişli', 'İstanbul', 'Türkiye'],
                'knowsAbout': distPractices.map(p => `${(p.title || '').trim()} ${(p.subtitle || 'Hukuku').trim()}`.trim()),
                'sameAs': sameAs
            },
            {
                '@type': 'Book',
                'name': distSettings.publication_title || 'Aile Hukuku Bibliyografyası',
                'author': { '@type': 'Person', 'name': distSettings.publication_author || 'Av. Sümeyra Culfa' },
                'publisher': { '@type': 'Organization', 'name': distSettings.publication_publisher || 'Aristo Yayınları' },
                'url': normalizeUrl(distSettings.publication_link)
            }
        ]
    };

    const prerenderPractices = distPractices.map(p => {
        const imgSrc = p.image || '/assets/images/ticaret-hukuku.webp';
        return `<a class="practice-card" href="/calisma-alanlari/${p.urlSlug}.html">
          <img class="practice-card-blur" src="${escapeHtml(imgSrc)}" alt="" aria-hidden="true" loading="lazy">
          <img class="practice-card-img" src="${escapeHtml(imgSrc)}" alt="${escapeHtml(p.title)} ${escapeHtml(p.subtitle || 'Hukuku')} — Av. Sümeyra Culfa" loading="lazy">
          <span>${escapeHtml((p.title || '').trim())}<small>${escapeHtml(p.subtitle || 'Hukuku')}</small></span>
        </a>`;
    }).join('\n');

    const prerenderArticles = distArticles.slice(0, 3).map(art => {
        const imgSrc = art.coverImage || '/assets/images/makale-ticaret.webp';
        const pdfUrl = normalizeUrl(art.pdfLink || art.pdfFile || '');
        const targetHref = (pdfUrl && art.directPdf !== false) ? pdfUrl : `/makaleler/${art.urlSlug}.html`;
        const hintText = pdfUrl ? "Orijinal PDF'i Aç →" : 'Makaleyi Oku →';
        return `<a class="article" href="${escapeHtml(targetHref)}">
        <div class="article-img-wrap">
          <img class="article-img-blur" src="${escapeHtml(imgSrc)}" alt="" aria-hidden="true" loading="lazy">
          <img class="article-img-main" src="${escapeHtml(imgSrc)}" alt="${escapeHtml(art.title)}" loading="lazy">
          ${pdfUrl ? '<span class="article-pdf-pill">PDF</span>' : ''}
        </div>
        <div class="article-body">
          <div>
            <div class="date">${escapeHtml(art.date || '')}</div>
            <h3>${escapeHtml(art.title)}</h3>
          </div>
          <div class="article-link-hint">${hintText}</div>
        </div>
      </a>`;
    }).join('\n');

    let indexHtml = fs.readFileSync('index.html', 'utf8');
    indexHtml = rewriteImageRefs(indexHtml, convertedMap);

    // Update dynamic SEO tags in dist/index.html
    const seoTitle = distSettings.seo_title || `${distSettings.lawyer_name} | ${distSettings.lawyer_title}`;
    const seoDesc = distSettings.seo_description || '';
    indexHtml = indexHtml
        .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(seoTitle)}</title>`)
        .replace(/<meta name="description" content="[^"]*">/i, `<meta name="description" content="${escapeHtml(seoDesc)}">`)
        .replace(/<link rel="canonical" href="[^"]*">/i, `<link rel="canonical" href="${siteUrl}/">`)
        .replace(/<meta property="og:title" content="[^"]*">/i, `<meta property="og:title" content="${escapeHtml(seoTitle)}">`)
        .replace(/<meta property="og:description" content="[^"]*">/i, `<meta property="og:description" content="${escapeHtml(seoDesc)}">`)
        .replace(/<meta property="og:url" content="[^"]*">/i, `<meta property="og:url" content="${siteUrl}/">`)
        .replace(/<meta property="og:image" content="[^"]*">/i, `<meta property="og:image" content="${siteUrl}/assets/images/og-cover.jpg">`)
        .replace(/<meta name="twitter:image" content="[^"]*">/i, `<meta name="twitter:image" content="${siteUrl}/assets/images/og-cover.jpg">`)
        .replace(/<!-- SEO_JSONLD_START -->[\s\S]*?<!-- SEO_JSONLD_END -->/, `<!-- SEO_JSONLD_START -->\n  <script type="application/ld+json">\n${JSON.stringify(jsonLdGraph, null, 2)}\n  </script>\n  <!-- SEO_JSONLD_END -->`)
        .replace('<!-- PRERENDER_PRACTICES -->', prerenderPractices)
        .replace('<!-- PRERENDER_ARTICLES -->', prerenderArticles);

    fs.writeFileSync(path.join(distDir, 'index.html'), indexHtml, 'utf8');

    // 8. Generate Static SEO Pages for Practice Areas & Articles
    const practiceOutDir = path.join(distDir, 'calisma-alanlari');
    const articleOutDir = path.join(distDir, 'makaleler');
    fs.mkdirSync(practiceOutDir, { recursive: true });
    fs.mkdirSync(articleOutDir, { recursive: true });

    const commonSubpageFooter = `
  <footer class="footer">
    <div id="footer-text">${escapeHtml(distSettings.footer_text || 'Av. Sümeyra Culfa | Hukuk & Danışmanlık')}</div>
    <div class="footer-links">
      <a href="/#hakkimizda">Hakkımızda</a>
      <a href="/#calisma-alanlari">Çalışma Alanlarımız</a>
      <a href="/#makaleler">Makaleler</a>
      <a href="/#iletisim">İletişim</a>
      <a href="/sitemap.xml">Site Haritası</a>
    </div>
    <div class="socials">
      ${normalizeUrl(distSettings.social_linkedin) ? `<a class="data-linkedin" href="${escapeHtml(normalizeUrl(distSettings.social_linkedin))}" target="_blank" rel="noopener noreferrer" aria-label="LinkedIn">in</a>` : ''}
      ${normalizeUrl(distSettings.social_instagram) ? `<a class="data-instagram" href="${escapeHtml(normalizeUrl(distSettings.social_instagram))}" target="_blank" rel="noopener noreferrer" aria-label="Instagram">◎</a>` : ''}
    </div>
  </footer>`;

    const commonTopbar = `
    <div class="topbar">
      <a class="brand" href="/">
        <span class="monogram">S<span style="font-size: 0.8em">C</span></span>
        <span class="brand-divider"></span>
        <span class="brand-text">${escapeHtml((distSettings.lawyer_name || 'AV. SÜMEYRA CULFA').toUpperCase())}<small>${escapeHtml((distSettings.lawyer_title || 'HUKUK & DANIŞMANLIK').toUpperCase())}</small></span>
      </a>
      <nav class="nav" aria-label="Sayfa Menüsü">
        <a href="/">Ana Sayfa</a>
        <a href="/#hakkimizda">Hakkımızda</a>
        <a href="/#calisma-alanlari">Çalışma Alanlarımız</a>
        <a href="/#yayinlarimiz">Yayınlarımız</a>
        <a href="/#makaleler">Makaleler</a>
        <a href="/#iletisim">İletişim</a>
      </nav>
      <a class="btn" href="/">Ana Sayfa →</a>
    </div>`;

    // Practice Pages
    distPractices.forEach(p => {
        const fullTitle = `${(p.title || '').trim()} ${(p.subtitle || 'Hukuku').trim()}`.trim();
        const pageTitle = p.seoTitle || `${fullTitle} | ${distSettings.lawyer_name || 'Av. Sümeyra Culfa'} — Şişli, İstanbul`;
        const pageDesc = p.seoDescription || p.description || `${fullTitle} alanında hukuki danışmanlık ve avukatlık hizmetleri.`;
        const canonical = `${siteUrl}/calisma-alanlari/${p.urlSlug}.html`;
        const imgPath = p.image || '/assets/images/ticaret-hukuku.webp';
        const absImg = imgPath.startsWith('http') ? imgPath : `${siteUrl}${imgPath}`;

        const schema = {
            '@context': 'https://schema.org',
            '@graph': [
                {
                    '@type': 'LegalService',
                    'name': `${fullTitle} — ${distSettings.lawyer_name || 'Av. Sümeyra Culfa'}`,
                    'description': pageDesc,
                    'url': canonical,
                    'image': absImg,
                    'areaServed': ['Şişli', 'İstanbul', 'Türkiye'],
                    'provider': {
                        '@type': 'Attorney',
                        'name': distSettings.lawyer_name || 'Av. Sümeyra Culfa',
                        'telephone': distSettings.phone || '',
                        'email': distSettings.email || ''
                    }
                },
                {
                    '@type': 'BreadcrumbList',
                    'itemListElement': [
                        { '@type': 'ListItem', 'position': 1, 'name': 'Ana Sayfa', 'item': `${siteUrl}/` },
                        { '@type': 'ListItem', 'position': 2, 'name': 'Çalışma Alanlarımız', 'item': `${siteUrl}/#calisma-alanlari` },
                        { '@type': 'ListItem', 'position': 3, 'name': fullTitle, 'item': canonical }
                    ]
                }
            ]
        };

        const servicesHtml = (p.services && p.services.length)
            ? `<h3>Başlıca Çalışma ve Hizmet Başlıkları</h3><ul>${p.services.map(s => `<li>${escapeHtml(s)}</li>`).join('')}</ul>`
            : '';

        const relatedHtml = distPractices
            .filter(other => other.urlSlug !== p.urlSlug)
            .map(other => `<a class="subpage-chip" href="/calisma-alanlari/${other.urlSlug}.html">${escapeHtml((other.title || '').trim())} ${escapeHtml(other.subtitle || 'Hukuku')}</a>`)
            .join('\n');

        const html = `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(pageTitle)}</title>
  <meta name="description" content="${escapeHtml(pageDesc)}">
  <meta name="robots" content="index, follow">
  <link rel="canonical" href="${canonical}">
  <link rel="icon" type="image/svg+xml" href="/assets/images/favicon.svg">
  <meta property="og:locale" content="tr_TR">
  <meta property="og:type" content="website">
  <meta property="og:title" content="${escapeHtml(pageTitle)}">
  <meta property="og:description" content="${escapeHtml(pageDesc)}">
  <meta property="og:url" content="${canonical}">
  <meta property="og:image" content="${absImg}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400&family=DM+Sans:wght@300;400;500&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/css/style.css">
  <script type="application/ld+json">${JSON.stringify(schema)}</script>
</head>
<body class="is-subpage">
<div class="page">
  <header class="subpage-header">
    ${commonTopbar}
    <div class="subpage-hero">
      <div class="subpage-breadcrumb">
        <a href="/">Ana Sayfa</a> <span>/</span> <a href="/#calisma-alanlari">Çalışma Alanlarımız</a> <span>/</span> <span>${escapeHtml(fullTitle)}</span>
      </div>
      <h1>${escapeHtml(fullTitle)}</h1>
      <div class="subpage-meta">
        <span>${escapeHtml(distSettings.lawyer_name || 'Av. Sümeyra Culfa')} &nbsp;|&nbsp; Şişli, İstanbul</span>
      </div>
    </div>
  </header>

  <main class="subpage-main">
    <img class="subpage-cover" src="${escapeHtml(imgPath)}" alt="${escapeHtml(fullTitle)} — Av. Sümeyra Culfa">
    <article class="subpage-article-body">
      <p><strong>Genel Çerçeve:</strong> ${escapeHtml(p.description || '')}</p>
      ${servicesHtml}
    </article>

    <div class="subpage-actions">
      <a class="btn dark-btn" href="/#calisma-alanlari">← Tüm Çalışma Alanları</a>
      <a class="btn dark-btn" href="/#iletisim">İletişim Bilgileri →</a>
    </div>

    <div class="subpage-related">
      <h3>Diğer Çalışma Alanlarımız</h3>
      <div class="subpage-related-links">
        ${relatedHtml}
      </div>
    </div>
  </main>

  ${commonSubpageFooter}
</div>
<script src="/js/content-store.js"></script>
<script src="/js/main.js"></script>
</body>
</html>`;
        fs.writeFileSync(path.join(practiceOutDir, `${p.urlSlug}.html`), html, 'utf8');
    });

    // Article Pages
    distArticles.forEach(art => {
        const pageTitle = art.seoTitle || `${art.title} | ${distSettings.lawyer_name || 'Av. Sümeyra Culfa'}`;
        const pageDesc = art.seoDescription || art.summary || `${art.title} — Hukuki değerlendirme ve mevzuat analizi.`;
        const canonical = `${siteUrl}/makaleler/${art.urlSlug}.html`;
        const imgPath = art.coverImage || '/assets/images/makale-ticaret.webp';
        const absImg = imgPath.startsWith('http') ? imgPath : `${siteUrl}${imgPath}`;
        const pdfUrl = normalizeUrl(art.pdfLink || art.pdfFile || '');

        const schema = {
            '@context': 'https://schema.org',
            '@graph': [
                {
                    '@type': 'Article',
                    'headline': art.title,
                    'description': pageDesc,
                    'image': absImg,
                    'url': canonical,
                    'inLanguage': 'tr-TR',
                    'author': { '@type': 'Person', 'name': distSettings.lawyer_name || 'Av. Sümeyra Culfa' },
                    'publisher': {
                        '@type': 'Organization',
                        'name': `${distSettings.lawyer_name || 'Av. Sümeyra Culfa'} | ${distSettings.lawyer_title || 'Hukuk & Danışmanlık'}`
                    },
                    'articleSection': art.category || 'Hukuk'
                },
                {
                    '@type': 'BreadcrumbList',
                    'itemListElement': [
                        { '@type': 'ListItem', 'position': 1, 'name': 'Ana Sayfa', 'item': `${siteUrl}/` },
                        { '@type': 'ListItem', 'position': 2, 'name': 'Makaleler', 'item': `${siteUrl}/#makaleler` },
                        { '@type': 'ListItem', 'position': 3, 'name': art.title, 'item': canonical }
                    ]
                }
            ]
        };

        const relatedHtml = distArticles
            .filter(other => other.urlSlug !== art.urlSlug)
            .map(other => `<a class="subpage-chip" href="/makaleler/${other.urlSlug}.html">${escapeHtml(other.title)}</a>`)
            .join('\n');

        const html = `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(pageTitle)}</title>
  <meta name="description" content="${escapeHtml(pageDesc)}">
  <meta name="robots" content="index, follow">
  <link rel="canonical" href="${canonical}">
  <link rel="icon" type="image/svg+xml" href="/assets/images/favicon.svg">
  <meta property="og:locale" content="tr_TR">
  <meta property="og:type" content="article">
  <meta property="og:title" content="${escapeHtml(pageTitle)}">
  <meta property="og:description" content="${escapeHtml(pageDesc)}">
  <meta property="og:url" content="${canonical}">
  <meta property="og:image" content="${absImg}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(pageTitle)}">
  <meta name="twitter:description" content="${escapeHtml(pageDesc)}">
  <meta name="twitter:image" content="${absImg}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400&family=DM+Sans:wght@300;400;500&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/css/style.css">
  <script type="application/ld+json">${JSON.stringify(schema)}</script>
</head>
<body class="is-subpage">
<div class="page">
  <header class="subpage-header">
    ${commonTopbar}
    <div class="subpage-hero">
      <div class="subpage-breadcrumb">
        <a href="/">Ana Sayfa</a> <span>/</span> <a href="/#makaleler">Makaleler</a> <span>/</span> <span>${escapeHtml(art.category || 'Hukuk')}</span>
      </div>
      <h1>${escapeHtml(art.title)}</h1>
      <div class="subpage-meta">
        <span><strong>Tarih:</strong> ${escapeHtml(art.date || '')}</span>
        <span><strong>Yazar:</strong> ${escapeHtml(distSettings.lawyer_name || 'Av. Sümeyra Culfa')}</span>
        <span><strong>Kategori:</strong> ${escapeHtml(art.category || 'Hukuk')}</span>
      </div>
    </div>
  </header>

  <main class="subpage-main">
    <img class="subpage-cover" src="${escapeHtml(imgPath)}" alt="${escapeHtml(art.title)}">
    <article class="subpage-article-body">
      ${parseSimpleMarkdown(art.body || art.summary || '')}
    </article>

    <div class="subpage-actions">
      <a class="btn dark-btn" href="/#makaleler">← Tüm Makaleler</a>
      ${pdfUrl ? `<a class="btn dark-btn" href="${escapeHtml(pdfUrl)}" target="_blank" rel="noopener noreferrer">Orijinal PDF'i Görüntüle / İndir →</a>` : '<a class="btn dark-btn" href="/#iletisim">İletişim Bilgileri →</a>'}
    </div>

    <div class="subpage-related">
      <h3>Diğer Makalelerimiz</h3>
      <div class="subpage-related-links">
        ${relatedHtml}
      </div>
    </div>
  </main>

  ${commonSubpageFooter}
</div>
<script src="/js/content-store.js"></script>
<script src="/js/main.js"></script>
</body>
</html>`;
        fs.writeFileSync(path.join(articleOutDir, `${art.urlSlug}.html`), html, 'utf8');
    });

    // 9. Generate robots.txt & sitemap.xml (in both root and dist/)
    const todayIso = new Date().toISOString().split('T')[0];
    const robotsTxt = `User-agent: *
Allow: /
Disallow: /admin/

Sitemap: ${siteUrl}/sitemap.xml
`;
    fs.writeFileSync('robots.txt', robotsTxt, 'utf8');
    fs.writeFileSync(path.join(distDir, 'robots.txt'), robotsTxt, 'utf8');

    const sitemapEntries = [
        { loc: `${siteUrl}/`, priority: '1.0', changefreq: 'weekly' },
        ...distPractices.map(p => ({ loc: `${siteUrl}/calisma-alanlari/${p.urlSlug}.html`, priority: '0.85', changefreq: 'monthly' })),
        ...distArticles.map(a => ({ loc: `${siteUrl}/makaleler/${a.urlSlug}.html`, priority: '0.80', changefreq: 'monthly' }))
    ];

    const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapEntries.map(u => `  <url>
    <loc>${escapeHtml(u.loc)}</loc>
    <lastmod>${todayIso}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`).join('\n')}
</urlset>
`;
    fs.writeFileSync('sitemap.xml', sitemapXml, 'utf8');
    fs.writeFileSync(path.join(distDir, 'sitemap.xml'), sitemapXml, 'utf8');

    // 10. Decap CMS Netlify redirects for dist
    fs.writeFileSync(path.join(distDir, '_redirects'), '/admin/* /admin/index.html 200\n', 'utf8');
    console.log(`SEO sayfaları üretildi: ${distPractices.length} çalışma alanı, ${distArticles.length} makale, sitemap.xml (${sitemapEntries.length} URL) ve robots.txt hazır.`);
    console.log('Successfully prepared dist/ directory for Netlify deployment.');
}

main().catch(err => {
    console.error('Build error:', err);
    process.exit(1);
});
