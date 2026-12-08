const fs = require('fs');
const path = require('path');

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
    let blockMode = null; // '|' or '>' or null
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
        // Indented continuation line (YAML folded plain scalar or block scalar)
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

const TR_MONTHS = {
    'ocak': 0, 'şubat': 1, 'subat': 1, 'mart': 2, 'nisan': 3,
    'mayıs': 4, 'mayis': 4, 'haziran': 5, 'temmuz': 6, 'ağustos': 7, 'agustos': 7,
    'eylül': 8, 'eylul': 8, 'ekim': 9, 'kasım': 10, 'kasim': 10, 'aralık': 11, 'aralik': 11
};

function parseArticleDateScore(dateStr) {
    if (!dateStr) return 0;
    const s = String(dateStr).trim().toLowerCase();
    // DD.MM.YYYY
    const dotMatch = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    if (dotMatch) {
        return new Date(Number(dotMatch[3]), Number(dotMatch[2]) - 1, Number(dotMatch[1])).getTime();
    }
    // DD Month YYYY (Turkish)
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

// 1. Articles
const articlesDir = 'content/articles';
const articles = [];
if (fs.existsSync(articlesDir)) {
    const files = fs.readdirSync(articlesDir).sort();
    files.forEach(f => {
        if (f.endsWith('.md')) {
            const raw = fs.readFileSync(path.join(articlesDir, f), 'utf8');
            const { meta, body } = parseMarkdownFrontmatter(raw);
            articles.push({
                slug: f.replace(/\.md$/, ''),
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

// 2. Practices
const practicesDir = 'content/practices';
const practices = [];
if (fs.existsSync(practicesDir)) {
    const files = fs.readdirSync(practicesDir).sort();
    files.forEach(f => {
        if (f.endsWith('.json')) {
            const raw = fs.readFileSync(path.join(practicesDir, f), 'utf8');
            try {
                practices.push({
                    slug: f.replace(/\.json$/, ''),
                    ...JSON.parse(raw)
                });
            } catch (e) {
                console.error('Error parsing', f, e);
            }
        }
    });
}
practices.sort((a, b) => (a.order || 99) - (b.order || 99));

// 3. Settings & Sections
let settings = {};
if (fs.existsSync('content/settings.json')) {
    settings = JSON.parse(fs.readFileSync('content/settings.json', 'utf8'));
}

let sections = {};
if (fs.existsSync('content/sections.json')) {
    sections = JSON.parse(fs.readFileSync('content/sections.json', 'utf8'));
}

const storeContent = `// Otomatik oluşturulmuş içerik deposu (Hem yerel hem Netlify için)
window.SITE_CONTENT = {
  settings: ${JSON.stringify(settings, null, 2)},
  sections: ${JSON.stringify(sections, null, 2)},
  practices: ${JSON.stringify(practices, null, 2)},
  articles: ${JSON.stringify(articles, null, 2)}
};
`;

fs.writeFileSync('js/content-store.js', storeContent, 'utf8');
console.log('js/content-store.js generated successfully! Articles:', articles.length, 'Practices:', practices.length);

// 4. COPY TO DIST FOR COMPATIBILITY WITH NETLIFY 'dist' SETTINGS
function copyRecursiveSync(src, dest) {
    const exists = fs.existsSync(src);
    const stats = exists && fs.statSync(src);
    const isDirectory = exists && stats.isDirectory();
    if (isDirectory) {
        if (!fs.existsSync(dest)) {
            fs.mkdirSync(dest, { recursive: true });
        }
        fs.readdirSync(src).forEach(childItemName => {
            copyRecursiveSync(path.join(src, childItemName), path.join(dest, childItemName));
        });
    } else {
        const destDir = path.dirname(dest);
        if (!fs.existsSync(destDir)) {
            fs.mkdirSync(destDir, { recursive: true });
        }
        fs.copyFileSync(src, dest);
    }
}

const distDir = path.resolve('dist');
if (!fs.existsSync(distDir)) {
    fs.mkdirSync(distDir, { recursive: true });
}

// Copy website assets and pages to dist
const itemsToCopy = ['index.html', 'admin', 'assets', 'content', 'css', 'js'];
itemsToCopy.forEach(item => {
    if (fs.existsSync(item)) {
        copyRecursiveSync(item, path.join(distDir, item));
    }
});

// Decap CMS Netlify redirects for dist
fs.writeFileSync(path.join(distDir, '_redirects'), '/admin/* /admin/index.html 200\n', 'utf8');
console.log('Successfully prepared dist/ directory for Netlify deployment.');
