import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const siteDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(siteDir, '..');
const defaultOutDir = path.join(siteDir, 'dist');
const defaultCssPath = path.join(siteDir, 'styles.css');

const SITE_NAME = 'NeoPress';
const DEFAULT_SITE_URL = 'https://neopress.example';
const FIVE_DAYS_MS = 5 * 24 * 60 * 60 * 1000;
const SECTIONS = ['tunisia', 'tech', 'world'];
const SITE_LANGS = ['ar', 'fr'];

const I18N = {
  ar: {
    dir: 'rtl',
    locale: 'ar_TN',
    tagline: 'متابعة محايدة للأخبار من مصادر متعددة مع روابط مباشرة للأصل',
    skip: 'انتقل إلى المحتوى',
    navHome: 'الرئيسية',
    navTunisia: 'تونس',
    navTech: 'تكنولوجيا',
    navWorld: 'العالم',
    switchLabel: 'Français',
    switchLang: 'fr',
    searchLabel: 'ابحث في العناوين',
    searchPlaceholder: 'اكتب كلمة للبحث…',
    noResults: 'لا توجد نتائج مطابقة.',
    noStories: 'لا توجد قصص منشورة في هذا القسم خلال الأيام الخمسة الماضية.',
    readAtSources: 'اقرأ الخبر من مصادره',
    headlineOnlyLabel: 'عنوان وروابط فقط',
    headlineFrom: (outlet) => `العنوان من ${outlet}`,
    sourcesHeading: 'المصادر الأصلية',
    reportedBy: (n) =>
      n === 1 ? 'بحسب مصدر واحد' : n === 2 ? 'بحسب مصدرين' : `بحسب ${n} مصادر`,
    backHome: 'العودة إلى الرئيسية',
    updated: 'آخر تحديث',
    footerHow: 'كيف نعمل',
    footerAbout: 'عن NeoPress',
    footerPrivacy: 'الخصوصية',
    footerContact: 'اتصل بنا والتصحيحات',
    footerNote: 'يتم تجميع العناوين آلياً مع روابط مباشرة إلى المصادر الأصلية.',
    categories: {
      news: 'أخبار',
      tech: 'تكنولوجيا',
      politics: 'سياسة',
      sport: 'رياضة',
      health: 'صحة',
      economy: 'اقتصاد',
      tunisia: 'تونس',
      world: 'العالم'
    },
    pages: {
      'how-we-work': {
        title: 'كيف نعمل',
        body: [
          'يتم تجميع الأخبار في قصص مترابطة آلياً انطلاقاً من خلاصات RSS عامة لمؤسسات إعلامية تونسية ودولية.',
          'تظهر الملخصات الآلية فقط للمصادر التي تسمح شروطها بذلك وبعد تحقق آلي صارم من مطابقتها لنصوص المصدر. أما بقية القصص فتعرض العناوين وروابط مباشرة إلى المصادر الأصلية فقط دون إعادة نشر أي مقتطفات.',
          'لا يتضمن الموقع أي مقالات رأي أو تعليق تحريري؛ كل المحتوى وصفي ومحايد ومرتبط مباشرة بالمصدر الأصلي.',
          'للإبلاغ عن أي خطأ في عنوان أو تصنيف أو رابط مصدر، يرجى استخدام صفحة «اتصل بنا والتصحيحات».',
          'يمكن للناشرين والمؤسسات الإعلامية طلب إزالة أو تعديل عرض روابطهم في أي وقت عبر مراسلتنا.'
        ]
      },
      about: {
        title: 'عن NeoPress',
        body: [
          'NeoPress منصة إخبارية مستقلة تركز على تونس والتكنولوجيا وأبرز أخبار العالم، بهدف تسهيل مقارنة التغطيات الصحفية من مصادر متعددة.',
          'هدفنا هو الحياد والشفافية: كل قصة توضح عدد المصادر التي أوردتها وتوفر روابط مباشرة إلى المقالات الأصلية دون تدخل تحريري منحاز.'
        ]
      },
      privacy: {
        title: 'سياسة الخصوصية',
        body: [
          'لا ينشئ الموقع العام حسابات مستخدمين ولا يجمع بيانات شخصية للزوار ولا يستخدم ملفات تعريف الارتباط الإعلانية.',
          'عند تفعيل أداة تحليلات الزيارات (إن وُجدت)، فهي أداة إحصاءات تحترم الخصوصية ولا تستخدم ملفات تعريف ارتباط (cookieless) أو تتبّعاً فردياً عبر المواقع.',
          'عند مراسلتنا عبر البريد الإلكتروني لطلب تصحيح أو إزالة أو استفسار، نستخدم رسالتك للغرض الذي أرسلتها من أجله فقط.'
        ]
      },
      contact: {
        title: 'اتصل بنا والتصحيحات',
        body: [
          'إذا لاحظت خطأً في عنوان أو تصنيف أو رابط مصدر، أو كنت ممثلاً لمؤسسة إعلامية ترغب في تحديث طريقة عرض خلاصة RSS الخاصة بك، يرجى مراسلتنا.'
        ],
        emailLabel: 'البريد الإلكتروني:'
      }
    }
  },
  fr: {
    dir: 'ltr',
    locale: 'fr_TN',
    tagline: 'Suivi neutre de l’actualité multi-sources avec liens directs vers les originaux',
    skip: 'Aller au contenu',
    navHome: 'Accueil',
    navTunisia: 'Tunisie',
    navTech: 'Tech',
    navWorld: 'Monde',
    switchLabel: 'العربية',
    switchLang: 'ar',
    searchLabel: 'Rechercher un titre',
    searchPlaceholder: 'Saisir un mot-clé…',
    noResults: 'Aucun résultat correspondant.',
    noStories: 'Aucune histoire publiée dans cette rubrique au cours des 5 derniers jours.',
    readAtSources: 'Lire chez les sources',
    headlineOnlyLabel: 'Titre et liens uniquement',
    headlineFrom: (outlet) => `Titre provenant de ${outlet}`,
    sourcesHeading: 'Sources originales',
    reportedBy: (n) => (n === 1 ? 'Relayé par 1 source' : `Relayé par ${n} sources`),
    backHome: 'Retour à l’accueil',
    updated: 'Dernière mise à jour',
    footerHow: 'Comment nous travaillons',
    footerAbout: 'À propos',
    footerPrivacy: 'Confidentialité',
    footerContact: 'Contact et corrections',
    footerNote: 'Les titres sont regroupés automatiquement avec des liens directs vers les sources originales.',
    categories: {
      news: 'Actualités',
      tech: 'Tech',
      politics: 'Politique',
      sport: 'Sport',
      health: 'Santé',
      economy: 'Économie',
      tunisia: 'Tunisie',
      world: 'Monde'
    },
    pages: {
      'how-we-work': {
        title: 'Comment nous travaillons',
        body: [
          'Les articles issus de flux RSS publics de médias tunisiens et internationaux sont regroupés automatiquement en histoires thématiques.',
          'Les résumés automatisés n’apparaissent que pour les sources qui l’autorisent et après vérification stricte. Les autres histoires affichent uniquement les titres et des liens directs vers les originaux, sans republier d’extraits.',
          'Rien sur NeoPress n’est de l’opinion : aucun éditorial, aucun commentaire, uniquement des liens et des faits attribués aux sources.',
          'Pour signaler une erreur de titre, de rubrique ou de lien, passez par la page « Contact et corrections ».',
          'Tout éditeur ou média peut demander le retrait ou l’ajustement de ses liens à tout moment en nous écrivant.'
        ]
      },
      about: {
        title: 'À propos de NeoPress',
        body: [
          'NeoPress est une plateforme d’information indépendante dédiée à la Tunisie, à la tech et à l’actualité internationale, conçue pour comparer facilement les couvertures multi-sources.',
          'Notre priorité est la neutralité et la transparence : chaque histoire indique le nombre de sources et donne un accès direct aux articles originaux.'
        ]
      },
      privacy: {
        title: 'Politique de confidentialité',
        body: [
          'Le site public ne propose aucun compte utilisateur, ne collecte aucune donnée personnelle et n’utilise aucun cookie publicitaire.',
          'Lorsqu’un outil de mesure d’audience est configuré, il s’agit d’une solution respectueuse de la vie privée fonctionnant sans cookies (cookieless) et sans suivi inter-sites.',
          'Les messages envoyés par e-mail pour une correction, une demande de retrait ou une question sont utilisés uniquement pour y répondre.'
        ]
      },
      contact: {
        title: 'Contact et corrections',
        body: [
          'Pour signaler une erreur de titre, de rubrique ou de lien source, ou si vous représentez un média souhaitant ajuster la reprise de votre flux RSS, écrivez-nous.'
        ],
        emailLabel: 'E-mail :'
      }
    }
  }
};

export const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const escapeXml = escapeHtml;

export const safeExternalUrl = (raw) => {
  const value = String(raw ?? '').trim();
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
};

export const publicStoryId = (rawId) =>
  `s-${createHash('sha256').update(String(rawId)).digest('hex').slice(0, 12)}`;

const normalizeBaseUrl = (raw) => {
  const trimmed = String(raw || DEFAULT_SITE_URL).trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString().replace(/\/+$/, '');
    }
  } catch {
    // fallback
  }
  return DEFAULT_SITE_URL;
};

const formatDate = (dateValue, lang) => {
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-TN' : 'fr-FR', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Africa/Tunis'
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 16).replace('T', ' ');
  }
};

const analyticsTag = ({ analyticsSnippetUrl, analyticsDomain }) => {
  const url = safeExternalUrl(analyticsSnippetUrl);
  const domain = String(analyticsDomain ?? '').trim();
  if (!url || !domain) return '';
  return `<script defer data-domain="${escapeHtml(domain)}" src="${escapeHtml(url)}"></script>`;
};

const searchInlineScript = (lang, basePath) => {
  const labels = I18N[lang];
  return `<script>
(function(){
  var input = document.getElementById('np-search-input');
  var results = document.getElementById('np-search-results');
  if (!input || !results) return;
  var index = null;
  var loading = false;
  function render(items){
    results.textContent = '';
    if (!items.length){
      var li = document.createElement('li');
      var span = document.createElement('span');
      span.style.display = 'block';
      span.style.padding = '0.6rem 0.75rem';
      span.textContent = ${JSON.stringify(labels.noResults)};
      li.appendChild(span);
      results.appendChild(li);
      results.hidden = false;
      return;
    }
    items.slice(0, 8).forEach(function(item){
      var li = document.createElement('li');
      var a = document.createElement('a');
      a.href = ${JSON.stringify(`${basePath}${lang}/story/`)} + encodeURIComponent(item.id) + '/';
      var title = document.createElement('span');
      title.textContent = item.title;
      var cat = document.createElement('span');
      cat.className = 'badge';
      cat.textContent = item.category;
      a.appendChild(title);
      a.appendChild(cat);
      li.appendChild(a);
      results.appendChild(li);
    });
    results.hidden = false;
  }
  function filter(){
    var q = input.value.trim().toLowerCase();
    if (!q || !index){ results.hidden = true; return; }
    var matched = index.filter(function(item){
      return (item.title || '').toLowerCase().indexOf(q) !== -1 ||
             (item.category || '').toLowerCase().indexOf(q) !== -1;
    });
    render(matched);
  }
  input.addEventListener('input', function(){
    if (!index && !loading){
      loading = true;
      fetch(${JSON.stringify(`${basePath}search-${lang}.json`)})
        .then(function(r){ return r.json(); })
        .then(function(data){ index = Array.isArray(data) ? data : []; filter(); })
        .catch(function(){ loading = false; });
      return;
    }
    filter();
  });
})();
</script>`;
};

const renderLayout = ({
  lang,
  title,
  description,
  canonicalPath,
  altPath,
  currentNav,
  siteUrl,
  basePath,
  bodyHtml,
  includeSearch = false,
  analytics,
  noindex = true
}) => {
  const t = I18N[lang];
  const fullTitle = title ? `${title} | ${SITE_NAME}` : `${SITE_NAME} — ${t.tagline}`;
  const canonicalUrl = `${siteUrl}${basePath}${canonicalPath.replace(/^\/+/, '')}`;
  const altLang = t.switchLang;
  const altUrl = `${basePath}${altPath.replace(/^\/+/, '')}`;
  const altHrefAbs = `${siteUrl}${altUrl}`;
  const rssAbs = `${siteUrl}${basePath}feed.xml`;
  const navItems = [
    { key: 'home', label: t.navHome, href: `${basePath}${lang}/` },
    { key: 'tunisia', label: t.navTunisia, href: `${basePath}${lang}/tunisia/` },
    { key: 'tech', label: t.navTech, href: `${basePath}${lang}/tech/` },
    { key: 'world', label: t.navWorld, href: `${basePath}${lang}/world/` }
  ];
  const fontsHref =
    'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Inter:wght@400;500;600;700&display=swap';

  return `<!doctype html>
<html lang="${lang}" dir="${t.dir}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  ${noindex ? '<meta name="robots" content="noindex">' : ''}
  <title>${escapeHtml(fullTitle)}</title>
  <meta name="description" content="${escapeHtml(description || t.tagline)}">
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}">
  <link rel="alternate" hreflang="${altLang}" href="${escapeHtml(altHrefAbs)}">
  <link rel="alternate" type="application/rss+xml" title="${escapeHtml(SITE_NAME)} RSS" href="${escapeHtml(rssAbs)}">
  <meta property="og:site_name" content="${escapeHtml(SITE_NAME)}">
  <meta property="og:title" content="${escapeHtml(fullTitle)}">
  <meta property="og:description" content="${escapeHtml(description || t.tagline)}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}">
  <meta property="og:locale" content="${escapeHtml(t.locale)}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="${escapeHtml(fontsHref)}">
  <link rel="stylesheet" href="${escapeHtml(`${basePath}styles.css`)}">
  ${analyticsTag(analytics)}
</head>
<body>
  <a class="skip-link" href="#main-content">${escapeHtml(t.skip)}</a>
  <header class="site-header">
    <div class="container">
      <div class="header-inner">
        <a class="brand" href="${escapeHtml(`${basePath}${lang}/`)}">${escapeHtml(SITE_NAME)}</a>
        <a class="lang-switch" href="${escapeHtml(altUrl)}" hreflang="${altLang}" lang="${altLang}">${escapeHtml(t.switchLabel)}</a>
      </div>
      <nav class="site-nav" aria-label="Primary">
        ${navItems
          .map(
            (item) =>
              `<a href="${escapeHtml(item.href)}"${
                currentNav === item.key ? ' aria-current="page"' : ''
              }>${escapeHtml(item.label)}</a>`
          )
          .join('\n        ')}
      </nav>
    </div>
  </header>
  <main id="main-content" class="container">
    ${bodyHtml}
  </main>
  <footer class="site-footer">
    <div class="container">
      <div class="footer-links">
        <a href="${escapeHtml(`${basePath}${lang}/how-we-work/`)}">${escapeHtml(t.footerHow)}</a>
        <a href="${escapeHtml(`${basePath}${lang}/about/`)}">${escapeHtml(t.footerAbout)}</a>
        <a href="${escapeHtml(`${basePath}${lang}/privacy/`)}">${escapeHtml(t.footerPrivacy)}</a>
        <a href="${escapeHtml(`${basePath}${lang}/contact/`)}">${escapeHtml(t.footerContact)}</a>
        <a href="${escapeHtml(`${basePath}feed.xml`)}">RSS</a>
      </div>
      <p>${escapeHtml(t.footerNote)}</p>
    </div>
  </footer>
  ${includeSearch ? searchInlineScript(lang, basePath) : ''}
</body>
</html>
`;
};

const categoryLabel = (story, lang) => {
  const t = I18N[lang];
  return t.categories[story.category] || t.categories[story.region] || story.category || '';
};

const verifiedSummaryText = (story, lang) => {
  const summary = story.summaries?.[lang];
  if (
    summary &&
    summary.status === 'ok' &&
    summary.verified === true &&
    typeof summary.text === 'string' &&
    summary.text.trim().length > 0
  ) {
    return summary.text.trim();
  }
  return null;
};

const renderStoryCard = (story, lang, basePath, { lead = false } = {}) => {
  const t = I18N[lang];
  const href = `${basePath}${lang}/story/${story.publicId}/`;
  const summary = verifiedSummaryText(story, lang);
  const dateIso = new Date(story.lastUpdatedAt).toISOString();
  const dateText = formatDate(story.lastUpdatedAt, lang);
  const sourceCount = story.sources.length || story.sourceCount || 0;
  const headingTag = lead ? 'h2' : 'h3';
  const originOutlet = story.headlineOutlet || '';

  return `<article class="${lead ? 'lead-card' : 'story-card'}">
  <div class="meta">
    <span class="badge">${escapeHtml(categoryLabel(story, lang))}</span>
    ${!summary ? `<span class="headline-only-badge">${escapeHtml(t.headlineOnlyLabel)}</span>` : ''}
    <time datetime="${escapeHtml(dateIso)}">${escapeHtml(dateText)}</time>
  </div>
  <${headingTag}><a href="${escapeHtml(href)}">${escapeHtml(story.title)}</a></${headingTag}>
  ${
    !summary && originOutlet
      ? `<p class="headline-origin">${escapeHtml(t.headlineFrom(originOutlet))}</p>`
      : ''
  }
  ${
    summary
      ? `<p class="summary-text">${escapeHtml(summary)}</p>`
      : `<p class="headline-only-note">${escapeHtml(t.readAtSources)}</p>`
  }
  <div class="source-count">${escapeHtml(t.reportedBy(sourceCount))}</div>
</article>`;
};

const renderSearchBox = (lang) => {
  const t = I18N[lang];
  return `<section class="search-box" aria-label="${escapeHtml(t.searchLabel)}">
  <label for="np-search-input">${escapeHtml(t.searchLabel)}</label>
  <input id="np-search-input" type="search" placeholder="${escapeHtml(t.searchPlaceholder)}" autocomplete="off">
  <ul id="np-search-results" class="search-results" hidden></ul>
</section>`;
};

const renderListingBody = (stories, lang, basePath, heading = null) => {
  const t = I18N[lang];
  const parts = [];
  if (heading) parts.push(`<h1 class="page-title">${escapeHtml(heading)}</h1>`);
  parts.push(renderSearchBox(lang));
  if (stories.length === 0) {
    parts.push(`<p class="empty-state">${escapeHtml(t.noStories)}</p>`);
    return parts.join('\n');
  }
  const [lead, ...rest] = stories;
  parts.push(renderStoryCard(lead, lang, basePath, { lead: true }));
  if (rest.length > 0) {
    parts.push(
      `<section class="story-grid">\n${rest
        .map((story) => renderStoryCard(story, lang, basePath))
        .join('\n')}\n</section>`
    );
  }
  return parts.join('\n');
};

const renderStoryDetailBody = (story, lang, basePath) => {
  const t = I18N[lang];
  const summary = verifiedSummaryText(story, lang);
  const dateIso = new Date(story.lastUpdatedAt).toISOString();
  const dateText = formatDate(story.lastUpdatedAt, lang);
  const originOutlet = story.headlineOutlet || '';
  const sourceItemsHtml = story.sources
    .map((src) => {
      const safeUrl = safeExternalUrl(src.url);
      const linkHtml = safeUrl
        ? `<a href="${escapeHtml(safeUrl)}" rel="noopener noreferrer" target="_blank">${escapeHtml(src.title)}</a>`
        : `<span>${escapeHtml(src.title)}</span>`;
      return `<li class="source-item">
        <div class="source-item-head">
          <span class="source-outlet">${escapeHtml(src.outletName)}</span>
          <span class="lang-tag">${escapeHtml(String(src.language || '').toUpperCase())}</span>
        </div>
        <div>${linkHtml}</div>
      </li>`;
    })
    .join('\n');

  return `<p><a href="${escapeHtml(`${basePath}${lang}/`)}">${escapeHtml(t.backHome)}</a></p>
<article class="story-detail">
  <div class="meta">
    <span class="badge">${escapeHtml(categoryLabel(story, lang))}</span>
    ${!summary ? `<span class="headline-only-badge">${escapeHtml(t.headlineOnlyLabel)}</span>` : ''}
    <span>${escapeHtml(t.updated)}: <time datetime="${escapeHtml(dateIso)}">${escapeHtml(dateText)}</time></span>
    <span class="source-count">${escapeHtml(t.reportedBy(story.sources.length || story.sourceCount || 0))}</span>
  </div>
  <h1>${escapeHtml(story.title)}</h1>
  ${
    !summary && originOutlet
      ? `<p class="headline-origin">${escapeHtml(t.headlineFrom(originOutlet))}</p>`
      : ''
  }
  <div class="summary-box">
    ${
      summary
        ? `<p class="summary-text">${escapeHtml(summary)}</p>`
        : `<p class="headline-only-note">${escapeHtml(t.readAtSources)}</p>`
    }
  </div>
  <section class="sources-section">
    <h2>${escapeHtml(t.sourcesHeading)}</h2>
    <ul class="source-list">
      ${sourceItemsHtml}
    </ul>
  </section>
</article>`;
};

const renderStaticPageBody = (pageKey, lang, contactEmail) => {
  const page = I18N[lang].pages[pageKey];
  const paragraphs = page.body.map((p) => `<p>${escapeHtml(p)}</p>`).join('\n');
  let extra = '';
  if (pageKey === 'contact') {
    const email = String(contactEmail || '').trim();
    if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      extra = `<p><strong>${escapeHtml(page.emailLabel)}</strong> <a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a></p>`;
    }
  }
  return `<article class="prose">
  <h1>${escapeHtml(page.title)}</h1>
  ${paragraphs}
  ${extra}
</article>`;
};

const filterSection = (stories, section) => {
  if (section === 'tunisia') return stories.filter((s) => s.region === 'tunisia');
  if (section === 'tech') return stories.filter((s) => s.category === 'tech');
  if (section === 'world') return stories.filter((s) => s.region === 'world');
  return stories;
};

const writeFile = (outDir, relPath, content) => {
  const fullPath = path.join(outDir, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, 'utf8');
  return fullPath;
};

const buildSitemap = (siteUrl, basePath, routes) => {
  const urls = routes
    .map(
      (route) =>
        `  <url><loc>${escapeXml(`${siteUrl}${basePath}${route.replace(/^\/+/, '')}`)}</loc></url>`
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
};

const buildRss = (siteUrl, basePath, stories) => {
  const items = stories
    .slice(0, 50)
    .map((story) => {
      const link = `${siteUrl}${basePath}ar/story/${story.publicId}/`;
      const pubDate = new Date(story.lastUpdatedAt).toUTCString();
      return `    <item>
      <title>${escapeXml(story.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <pubDate>${escapeXml(pubDate)}</pubDate>
      <category>${escapeXml(story.category || story.region || '')}</category>
    </item>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${escapeXml(SITE_NAME)}</title>
    <link>${escapeXml(`${siteUrl}${basePath}ar/`)}</link>
    <description>${escapeXml(I18N.ar.tagline)}</description>
    <language>ar</language>
${items}
  </channel>
</rss>
`;
};

const buildRobotsTxt = (siteUrl, basePath, noindex) =>
  noindex
    ? `User-agent: *\nDisallow: /\n`
    : `User-agent: *\nAllow: /\nSitemap: ${siteUrl}${basePath}sitemap.xml\n`;

const build404Html = (basePath, noindex) => `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  ${noindex ? '<meta name="robots" content="noindex">' : ''}
  <title>404 | ${escapeHtml(SITE_NAME)}</title>
  <link rel="stylesheet" href="${escapeHtml(`${basePath}styles.css`)}">
</head>
<body>
  <main class="container" style="padding-block: 4rem; text-align: center;">
    <article class="prose" style="margin-inline: auto;">
      <h1>404</h1>
      <p>الصفحة غير موجودة.</p>
      <p lang="fr" dir="ltr">Cette page n’existe pas.</p>
      <p>
        <a href="${escapeHtml(`${basePath}ar/`)}">العودة إلى الرئيسية</a>
        &nbsp;·&nbsp;
        <a href="${escapeHtml(`${basePath}fr/`)}" lang="fr">Retour à l’accueil</a>
      </p>
    </article>
  </main>
</body>
</html>
`;

const findHeadlineOutlet = (sources) => {
  if (!Array.isArray(sources) || sources.length === 0) return '';
  const withDates = sources
    .map((src, idx) => {
      const ts = src.publishedAt ? new Date(src.publishedAt).getTime() : Number.NaN;
      return {
        outletName: String(src.outletName || '').trim(),
        ts: Number.isFinite(ts) ? ts : Number.POSITIVE_INFINITY,
        idx
      };
    })
    .filter((entry) => entry.outletName);
  if (withDates.length === 0) return '';
  withDates.sort((a, b) => a.ts - b.ts || a.idx - b.idx);
  return withDates[0].outletName;
};

export const normalizeStories = (rawStories, now = Date.now()) => {
  const cutoff = now - FIVE_DAYS_MS;
  return rawStories
    .filter((story) => {
      const ts = new Date(story.lastUpdatedAt).getTime();
      return Number.isFinite(ts) && ts >= cutoff;
    })
    .sort(
      (a, b) =>
        new Date(b.lastUpdatedAt).getTime() - new Date(a.lastUpdatedAt).getTime()
    )
    .map((story) => ({
      publicId: publicStoryId(story.publicId || story._id),
      title: String(story.title || '').trim(),
      region: String(story.region || '').trim(),
      category: String(story.category || '').trim(),
      lastUpdatedAt: new Date(story.lastUpdatedAt).toISOString(),
      sourceCount: Array.isArray(story.sources)
        ? story.sources.length
        : Number(story.sourceCount || 0),
      sources: (story.sources || []).map((src) => ({
        outletName: String(src.outletName || '').trim() || 'Source',
        title: String(src.title || '').trim(),
        language: String(src.language || '').trim(),
        url: safeExternalUrl(src.url),
        publishedAt: src.publishedAt ? new Date(src.publishedAt).toISOString() : null
      })),
      headlineOutlet: findHeadlineOutlet(story.sources),
      summaries: {
        ar:
          story.summaries?.ar &&
          story.summaries.ar.status === 'ok' &&
          story.summaries.ar.verified === true
            ? {
                status: 'ok',
                verified: true,
                text: String(story.summaries.ar.text || '').trim()
              }
            : null,
        fr:
          story.summaries?.fr &&
          story.summaries.fr.status === 'ok' &&
          story.summaries.fr.verified === true
            ? {
                status: 'ok',
                verified: true,
                text: String(story.summaries.fr.text || '').trim()
              }
            : null
      }
    }));
};

export const buildSite = (rawStories, options = {}) => {
  const outDir = options.outDir || defaultOutDir;
  const siteUrl = normalizeBaseUrl(options.siteUrl || process.env.SITE_URL);
  const rawBasePath = options.basePath ?? process.env.SITE_BASE_PATH ?? '';
  const cleanBasePath = String(rawBasePath).trim().replace(/^\/+|\/+$/g, '');
  const basePath = cleanBasePath ? `/${cleanBasePath}/` : '/';
  const rawNoindex = options.noindex ?? process.env.SITE_NOINDEX;
  const noindex =
    rawNoindex === undefined || rawNoindex === ''
      ? true
      : String(rawNoindex).toLowerCase() !== 'false';
  const cname = String(options.cname ?? process.env.SITE_CNAME ?? '').trim();
  const contactEmail = options.contactEmail ?? process.env.CONTACT_EMAIL ?? '';
  const analytics = {
    analyticsSnippetUrl:
      options.analyticsSnippetUrl ?? process.env.ANALYTICS_SNIPPET_URL ?? '',
    analyticsDomain:
      options.analyticsDomain ?? process.env.ANALYTICS_DOMAIN ?? ''
  };
  const now = options.now ?? Date.now();
  const cssPath = options.cssPath || defaultCssPath;

  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  const css = fs.readFileSync(cssPath, 'utf8');
  writeFile(outDir, 'styles.css', css);

  const stories = normalizeStories(rawStories, now);
  const sitemapRoutes = [];
  let pageCount = 0;

  for (const lang of SITE_LANGS) {
    const t = I18N[lang];
    const altLang = t.switchLang;

    // Home page
    const homeHtml = renderLayout({
      lang,
      title: '',
      description: t.tagline,
      canonicalPath: `/${lang}/`,
      altPath: `/${altLang}/`,
      currentNav: 'home',
      siteUrl,
      basePath,
      bodyHtml: renderListingBody(stories, lang, basePath),
      includeSearch: true,
      analytics,
      noindex
    });
    writeFile(outDir, `${lang}/index.html`, homeHtml);
    sitemapRoutes.push(`/${lang}/`);
    pageCount += 1;

    if (lang === 'ar') {
      // Root defaults to Arabic (RTL)
      writeFile(outDir, 'index.html', homeHtml);
      pageCount += 1;
    }

    // Section pages
    for (const section of SECTIONS) {
      const sectionStories = filterSection(stories, section);
      const sectionLabel =
        section === 'tunisia'
          ? t.navTunisia
          : section === 'tech'
            ? t.navTech
            : t.navWorld;
      const html = renderLayout({
        lang,
        title: sectionLabel,
        description: `${sectionLabel} — ${t.tagline}`,
        canonicalPath: `/${lang}/${section}/`,
        altPath: `/${altLang}/${section}/`,
        currentNav: section,
        siteUrl,
        basePath,
        bodyHtml: renderListingBody(sectionStories, lang, basePath, sectionLabel),
        includeSearch: true,
        analytics,
        noindex
      });
      writeFile(outDir, `${lang}/${section}/index.html`, html);
      sitemapRoutes.push(`/${lang}/${section}/`);
      pageCount += 1;
    }

    // Static info pages
    for (const pageKey of ['how-we-work', 'about', 'privacy', 'contact']) {
      const pageTitle = t.pages[pageKey].title;
      const html = renderLayout({
        lang,
        title: pageTitle,
        description: pageTitle,
        canonicalPath: `/${lang}/${pageKey}/`,
        altPath: `/${altLang}/${pageKey}/`,
        currentNav: '',
        siteUrl,
        basePath,
        bodyHtml: renderStaticPageBody(pageKey, lang, contactEmail),
        includeSearch: false,
        analytics,
        noindex
      });
      writeFile(outDir, `${lang}/${pageKey}/index.html`, html);
      sitemapRoutes.push(`/${lang}/${pageKey}/`);
      pageCount += 1;
    }

    // Story pages
    for (const story of stories) {
      const summary = verifiedSummaryText(story, lang);
      const html = renderLayout({
        lang,
        title: story.title,
        description: summary || t.readAtSources,
        canonicalPath: `/${lang}/story/${story.publicId}/`,
        altPath: `/${altLang}/story/${story.publicId}/`,
        currentNav: story.category === 'tech' ? 'tech' : story.region,
        siteUrl,
        basePath,
        bodyHtml: renderStoryDetailBody(story, lang, basePath),
        includeSearch: false,
        analytics,
        noindex
      });
      writeFile(outDir, `${lang}/story/${story.publicId}/index.html`, html);
      sitemapRoutes.push(`/${lang}/story/${story.publicId}/`);
      pageCount += 1;
    }

    // Search JSON index (headline + category + public id only)
    const searchIndex = stories.map((story) => ({
      id: story.publicId,
      title: story.title,
      category: story.category || story.region
    }));
    writeFile(outDir, `search-${lang}.json`, JSON.stringify(searchIndex));
  }

  writeFile(outDir, 'sitemap.xml', buildSitemap(siteUrl, basePath, sitemapRoutes));
  writeFile(outDir, 'robots.txt', buildRobotsTxt(siteUrl, basePath, noindex));
  writeFile(outDir, 'feed.xml', buildRss(siteUrl, basePath, stories));
  writeFile(outDir, '404.html', build404Html(basePath, noindex));
  if (cname) {
    writeFile(outDir, 'CNAME', `${cname}\n`);
  }

  return { outDir, pageCount, storyCount: stories.length, basePath, noindex };
};

const directorySizeBytes = (dir) => {
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) total += directorySizeBytes(full);
    else total += fs.statSync(full).size;
  }
  return total;
};

const loadFromMongo = async () => {
  const { createRequire } = await import('node:module');
  const serverRequire = createRequire(path.join(repoRoot, 'server', 'package.json'));
  const dotenv = serverRequire('dotenv');
  const mongoose = serverRequire('mongoose');
  dotenv.config({ path: path.join(repoRoot, 'server', '.env') });

  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is required to build the public site.');
  }

  const Story = (await import('../server/models/Story.js')).default;
  const FeedItem = (await import('../server/models/FeedItem.js')).default;
  const Source = (await import('../server/models/Source.js')).default;
  const Summary = (await import('../server/models/Summary.js')).default;

  const cutoff = new Date(Date.now() - FIVE_DAYS_MS);
  await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false });
  try {
    const stories = await Story.find({ lastUpdatedAt: { $gte: cutoff } })
      .select('title region category lastUpdatedAt sourceCount')
      .sort({ lastUpdatedAt: -1 })
      .lean();

    const storyIds = stories.map((s) => s._id);
    const [items, summaries] = await Promise.all([
      storyIds.length
        ? FeedItem.find({ storyId: { $in: storyIds } })
            .select('storyId title url language sourceId publishedAt')
            .sort({ publishedAt: -1 })
            .lean()
        : [],
      storyIds.length
        ? Summary.find({
            storyId: { $in: storyIds },
            language: { $in: SITE_LANGS },
            status: 'ok',
            verified: true
          })
            .select('storyId language status verified text')
            .lean()
        : []
    ]);

    const sourceIds = [...new Set(items.map((i) => String(i.sourceId)))];
    const sources = sourceIds.length
      ? await Source.find({ _id: { $in: sourceIds } })
          .select('name')
          .lean()
      : [];
    const sourceNames = new Map(sources.map((s) => [String(s._id), s.name]));

    const itemsByStory = new Map();
    for (const item of items) {
      const key = String(item.storyId);
      const list = itemsByStory.get(key) || [];
      list.push({
        outletName: sourceNames.get(String(item.sourceId)) || 'Source',
        title: item.title,
        language: item.language,
        url: item.url,
        publishedAt: item.publishedAt || null
      });
      itemsByStory.set(key, list);
    }

    const summariesByStory = new Map();
    for (const summary of summaries) {
      const key = String(summary.storyId);
      const map = summariesByStory.get(key) || {};
      map[summary.language] = {
        status: summary.status,
        verified: summary.verified,
        text: summary.text
      };
      summariesByStory.set(key, map);
    }

    return stories.map((story) => {
      const key = String(story._id);
      return {
        _id: key,
        title: story.title,
        region: story.region,
        category: story.category,
        lastUpdatedAt: story.lastUpdatedAt,
        sourceCount: story.sourceCount,
        sources: itemsByStory.get(key) || [],
        summaries: summariesByStory.get(key) || {}
      };
    });
  } finally {
    await mongoose.disconnect();
  }
};

const isDirectRun =
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isDirectRun) {
  const rawStories = await loadFromMongo();
  const result = buildSite(rawStories, {
    outDir: process.env.SITE_OUT_DIR || defaultOutDir,
    siteUrl: process.env.SITE_URL,
    basePath: process.env.SITE_BASE_PATH,
    noindex: process.env.SITE_NOINDEX,
    cname: process.env.SITE_CNAME,
    contactEmail: process.env.CONTACT_EMAIL,
    analyticsSnippetUrl: process.env.ANALYTICS_SNIPPET_URL,
    analyticsDomain: process.env.ANALYTICS_DOMAIN
  });
  const bytes = directorySizeBytes(result.outDir);
  console.log(
    `Site build complete: stories=${result.storyCount}, pages=${result.pageCount}, sizeBytes=${bytes}, outDir=${path.relative(repoRoot, result.outDir)}`
  );
}
