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
    clearSearch: 'مسح البحث',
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
    frontPage: 'الصفحة الأولى',
    dailyBrief: 'موجز اليوم',
    spotlightKicker: 'تغطية متعددة المصادر',
    spotlightTitle: 'خبر واحد، لغات متعددة',
    latestDispatches: 'أحدث الأخبار',
    moreStories: 'مزيد من الأخبار',
    storyCountLabel: (n) => (n === 1 ? 'خبر واحد' : n === 2 ? 'خبران' : `${n} أخبار`),
    editionHome: 'الصفحة الأولى · تونس والعالم',
    openSearchLabel: 'بحث في الأخبار',
    closeSearchLabel: 'إغلاق البحث',
    perspectives: (n) => (n === 1 ? 'مصدر واحد' : n === 2 ? 'مصدران' : `${n} مصادر`),
    themeToggleLabel: 'تبديل الوضع الليلي والنهاري',
    copyLink: 'نسخ الرابط',
    linkCopied: 'تم النسخ',
    footerSections: 'الأقسام',
    footerInfo: 'معلومات',
    footerHow: 'كيف نعمل',
    footerAbout: 'عن NeoPress',
    footerPrivacy: 'الخصوصية',
    footerContact: 'اتصل بنا والتصحيحات',
    footerNote: 'يتم تجميع العناوين آلياً مع روابط مباشرة إلى المصادر الأصلية.',
    regionNames: {
      tunisia: 'تونس',
      world: 'العالم'
    },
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
    clearSearch: 'Effacer la recherche',
    noResults: 'Aucun résultat correspondant.',
    noStories: 'Aucune histoire publiée dans cette rubrique au cours des 5 derniers jours.',
    readAtSources: 'Lire chez les sources',
    headlineOnlyLabel: 'Titre et liens uniquement',
    headlineFrom: (outlet) => `Titre provenant de ${outlet}`,
    sourcesHeading: 'Sources originales',
    reportedBy: (n) => (n === 1 ? 'Relayé par 1 source' : `Relayé par ${n} sources`),
    backHome: 'Retour à l’accueil',
    updated: 'Dernière mise à jour',
    frontPage: 'À la une',
    dailyBrief: 'L’essentiel',
    spotlightKicker: 'Perspective multi-sources',
    spotlightTitle: 'Une info, plusieurs langues',
    latestDispatches: 'Dernières dépêches',
    moreStories: 'Autres dépêches',
    storyCountLabel: (n) => (n === 1 ? '1 article' : `${n} articles`),
    editionHome: 'À la une · Tunisie & Monde',
    openSearchLabel: 'Rechercher',
    closeSearchLabel: 'Fermer la recherche',
    perspectives: (n) => (n === 1 ? '1 perspective' : `${n} perspectives`),
    themeToggleLabel: 'Changer de thème clair ou sombre',
    copyLink: 'Copier le lien',
    linkCopied: 'Lien copié',
    footerSections: 'Rubriques',
    footerInfo: 'Informations',
    footerHow: 'Comment nous travaillons',
    footerAbout: 'À propos',
    footerPrivacy: 'Confidentialité',
    footerContact: 'Contact et corrections',
    footerNote: 'Les titres sont regroupés automatiquement avec des liens directs vers les sources originales.',
    regionNames: {
      tunisia: 'Tunisie',
      world: 'Monde'
    },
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

const LOW_QUALITY_IMG_RE =
  /(?:^|[/_.-])(favicon|apple-touch-icon|sprite|avatar|placeholder|no[-_]?image|default[-_]?(?:img|image|thumb|og|share)|spacer|blank|pixel|tracking|badge|logo[-_]?only)(?:$|[/_.-])|(?:\/logos?\/|\.(?:svg|ico)(?:$|[?#]))/i;
const SMALL_DIM_SUFFIX_RE = /[-_](\d{2,3})x(\d{2,3})(?=\.(?:jpe?g|png|webp|avif)(?:$|[?#]))/i;

const safeEditorialImageUrl = (raw) => {
  const safe = safeExternalUrl(raw);
  if (!safe) return null;
  try {
    const parsed = new URL(safe);
    if (LOW_QUALITY_IMG_RE.test(`${parsed.pathname}${parsed.search}`)) return null;
    const suffix = parsed.pathname.match(SMALL_DIM_SUFFIX_RE);
    if (suffix && (Number(suffix[1]) < 500 || Number(suffix[2]) < 280)) return null;
    for (const param of ['w', 'width', 'resize']) {
      const val = parsed.searchParams.get(param);
      const nums = val ? val.match(/\d+/g) : null;
      if (nums && nums.length && Number(nums[0]) > 0 && Number(nums[0]) < 500) return null;
    }
    for (const param of ['h', 'height']) {
      const val = parsed.searchParams.get(param);
      if (val && Number(val) > 0 && Number(val) < 280) return null;
    }
  } catch {
    return null;
  }
  return safe;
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

const NEOPRESS_MARK_SVG = `<svg class="plate-mark" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M5.5 5.5H10.5L23.25 22.8V7.2C23.25 6.35 22.65 6.05 21.6 5.95V5.5H26.5V5.95C25.45 6.05 24.85 6.35 24.85 7.2V26.5H23.15L8.95 7.2V24.8C8.95 25.65 9.55 25.95 10.65 26.05V26.5H5.5V26.05C6.65 25.95 7.25 25.65 7.25 24.8V7.2C7.25 6.35 6.65 6.05 5.5 5.95V5.5Z" fill="currentColor"/></svg>`;

const MOON_ICON_SVG = `<svg class="icon-moon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;

const SUN_ICON_SVG = `<svg class="icon-sun" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`;

const SEARCH_ICON_SVG = `<svg class="search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`;

const SEARCH_BTN_ICON_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`;

const CLEAR_ICON_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`;

const COPY_ICON_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`;

const WORDMARK_HTML = `<span class="brand-neo">Neo</span><span class="brand-press">Press</span>`;

const THEME_INIT_SCRIPT = `<script>(function(){try{if(localStorage.getItem('theme')==='dark'){document.documentElement.classList.add('dark');}}catch(e){}})();</script>`;

const THEME_TOGGLE_SCRIPT = `<script>
(function(){
  var btn = document.getElementById('np-theme-toggle');
  if (btn) {
    btn.addEventListener('click', function(){
      var root = document.documentElement;
      var isDark = root.classList.toggle('dark');
      try { localStorage.setItem('theme', isDark ? 'dark' : 'light'); } catch (e) {}
    });
  }
  function hideImg(img){
    var plate = img.closest('.editorial-plate');
    if (plate) {
      plate.classList.add('img-error');
      return;
    }
    var hero = img.closest('.story-hero-media');
    if (hero) {
      hero.hidden = true;
    }
  }
  function checkImgQuality(img){
    if (!img || !img.naturalWidth || !img.naturalHeight) {
      hideImg(img);
      return;
    }
    var w = img.naturalWidth;
    var h = img.naturalHeight;
    var ratio = w / h;
    var plate = img.closest('.editorial-plate');
    var isLead = plate && plate.classList.contains('plate-lead');
    var isHero = !!img.closest('.story-hero-media');
    var minW = isLead ? 640 : isHero ? 600 : 420;
    var minH = isLead ? 340 : isHero ? 320 : 220;
    var minR = isLead ? 0.95 : isHero ? 0.9 : 0.85;
    var maxR = isLead || isHero ? 2.5 : 2.6;
    if (w < minW || h < minH || ratio < minR || ratio > maxR) {
      hideImg(img);
    }
  }
  document.addEventListener('error', function(e){
    var target = e.target;
    if (!target || target.tagName !== 'IMG') return;
    hideImg(target);
  }, true);
  document.addEventListener('load', function(e){
    var target = e.target;
    if (!target || target.tagName !== 'IMG') return;
    if (target.classList.contains('plate-img') || target.closest('.story-hero-media')) {
      checkImgQuality(target);
    }
  }, true);
  var imgs = document.querySelectorAll('img.plate-img, .story-hero-media img');
  for (var i = 0; i < imgs.length; i += 1) {
    if (imgs[i].complete) checkImgQuality(imgs[i]);
  }
})();
</script>`;

const copyLinkInlineScript = (lang) => {
  const t = I18N[lang];
  return `<script>
(function(){
  var btn = document.getElementById('np-copy-link');
  var label = document.getElementById('np-copy-label');
  if (!btn || !label) return;
  var orig = ${JSON.stringify(t.copyLink)};
  var done = ${JSON.stringify(t.linkCopied)};
  btn.addEventListener('click', function(){
    var url = btn.getAttribute('data-url') || window.location.href;
    function finish(){
      label.textContent = done;
      setTimeout(function(){ label.textContent = orig; }, 1800);
    }
    if (navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(url).then(finish).catch(function(){});
    } else {
      var ta = document.createElement('textarea');
      ta.value = url;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); finish(); } catch (e) {}
      document.body.removeChild(ta);
    }
  });
})();
</script>`;
};

const searchInlineScript = (lang, basePath) => {
  const labels = I18N[lang];
  return `<script>
(function(){
  var toggleBtn = document.getElementById('np-search-toggle');
  var drawer = document.getElementById('np-search-drawer');
  var closeBtn = document.getElementById('np-search-close');
  var input = document.getElementById('np-search-input');
  var resultsWrap = document.getElementById('np-search-results-wrap');
  var results = document.getElementById('np-search-results');
  var clearBtn = document.getElementById('np-search-clear');
  if (!drawer || !input || !results || !resultsWrap) return;
  var index = null;
  var loading = false;
  var timer = null;
  function updateClear(){
    if (clearBtn) clearBtn.hidden = !input.value.trim();
  }
  function openDrawer(){
    drawer.hidden = false;
    setTimeout(function(){ input.focus(); }, 20);
  }
  function closeDrawer(){
    drawer.hidden = true;
    resultsWrap.hidden = true;
  }
  function render(items){
    results.textContent = '';
    if (!items.length){
      var li = document.createElement('li');
      var span = document.createElement('span');
      span.className = 'search-empty';
      span.textContent = ${JSON.stringify(labels.noResults)};
      li.appendChild(span);
      results.appendChild(li);
      resultsWrap.hidden = false;
      return;
    }
    items.slice(0, 8).forEach(function(item){
      var li = document.createElement('li');
      var a = document.createElement('a');
      a.href = ${JSON.stringify(`${basePath}${lang}/story/`)} + encodeURIComponent(item.id) + '/';
      var title = document.createElement('span');
      title.textContent = item.title;
      var cat = document.createElement('span');
      cat.className = 'search-result-cat';
      cat.textContent = (${JSON.stringify(labels.categories)})[item.category] || item.category || '';
      a.appendChild(title);
      a.appendChild(cat);
      li.appendChild(a);
      results.appendChild(li);
    });
    resultsWrap.hidden = false;
  }
  function filter(){
    var q = input.value.trim().toLowerCase();
    updateClear();
    if (!q || !index){ resultsWrap.hidden = true; return; }
    var matched = index.filter(function(item){
      return (item.title || '').toLowerCase().indexOf(q) !== -1 ||
             (item.category || '').toLowerCase().indexOf(q) !== -1;
    });
    render(matched);
  }
  function handleInput(){
    updateClear();
    if (!index && !loading){
      loading = true;
      fetch(${JSON.stringify(`${basePath}search-${lang}.json`)})
        .then(function(r){ return r.json(); })
        .then(function(data){ index = Array.isArray(data) ? data : []; filter(); })
        .catch(function(){ loading = false; });
      return;
    }
    filter();
  }
  if (toggleBtn){
    toggleBtn.addEventListener('click', function(){
      if (drawer.hidden) openDrawer();
      else closeDrawer();
    });
  }
  if (closeBtn){
    closeBtn.addEventListener('click', closeDrawer);
  }
  input.addEventListener('input', function(){
    clearTimeout(timer);
    timer = setTimeout(handleInput, 120);
  });
  if (clearBtn){
    clearBtn.addEventListener('click', function(){
      input.value = '';
      updateClear();
      resultsWrap.hidden = true;
      input.focus();
    });
  }
  document.addEventListener('keydown', function(e){
    var tag = (e.target && e.target.tagName) || '';
    var typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey){
      e.preventDefault();
      openDrawer();
    } else if (e.key === 'Escape' && !drawer.hidden){
      closeDrawer();
    }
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
  fullBleedMain = false,
  includeSearch = false,
  includeCopyLink = false,
  analytics,
  noindex = true,
  hasOgImage = false,
  hasFaviconSvg = false,
  hasAppleIcon = false
}) => {
  const t = I18N[lang];
  const fullTitle = title ? `${title} | ${SITE_NAME}` : `${SITE_NAME} — ${t.tagline}`;
  const canonicalUrl = `${siteUrl}${basePath}${canonicalPath.replace(/^\/+/, '')}`;
  const altLang = t.switchLang;
  const altUrl = `${basePath}${altPath.replace(/^\/+/, '')}`;
  const altHrefAbs = `${siteUrl}${altUrl}`;
  const rssAbs = `${siteUrl}${basePath}feed.xml`;
  const ogImageAbs = `${siteUrl}${basePath}og-image.jpg`;
  const navItems = [
    { key: 'home', label: t.navHome, href: `${basePath}${lang}/` },
    { key: 'tunisia', label: t.navTunisia, href: `${basePath}${lang}/tunisia/` },
    { key: 'tech', label: t.navTech, href: `${basePath}${lang}/tech/` },
    { key: 'world', label: t.navWorld, href: `${basePath}${lang}/world/` }
  ];
  const fontsHref =
    'https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,500;0,9..144,600;1,9..144,400&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap';
  const navLinksHtml = navItems
    .map(
      (item) =>
        `<a href="${escapeHtml(item.href)}"${
          currentNav === item.key ? ' aria-current="page"' : ''
        }>${escapeHtml(item.label)}</a>`
    )
    .join('\n        ');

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
  ${hasFaviconSvg ? `<link rel="icon" type="image/svg+xml" href="${escapeHtml(`${basePath}favicon.svg`)}">` : ''}
  ${hasAppleIcon ? `<link rel="apple-touch-icon" sizes="180x180" href="${escapeHtml(`${basePath}apple-touch-icon.png`)}">` : ''}
  <meta property="og:site_name" content="${escapeHtml(SITE_NAME)}">
  <meta property="og:title" content="${escapeHtml(fullTitle)}">
  <meta property="og:description" content="${escapeHtml(description || t.tagline)}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}">
  <meta property="og:locale" content="${escapeHtml(t.locale)}">
  ${hasOgImage ? `<meta property="og:image" content="${escapeHtml(ogImageAbs)}">` : ''}
  <meta name="twitter:card" content="${hasOgImage ? 'summary_large_image' : 'summary'}">
  <meta name="twitter:title" content="${escapeHtml(fullTitle)}">
  <meta name="twitter:description" content="${escapeHtml(description || t.tagline)}">
  ${hasOgImage ? `<meta name="twitter:image" content="${escapeHtml(ogImageAbs)}">` : ''}
  ${THEME_INIT_SCRIPT}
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
        <a class="brand" href="${escapeHtml(`${basePath}${lang}/`)}" aria-label="${escapeHtml(SITE_NAME)}">${WORDMARK_HTML}</a>
        <nav class="site-nav" aria-label="Primary">
          ${navLinksHtml}
        </nav>
        <div class="header-controls">
          ${
            includeSearch
              ? `<button id="np-search-toggle" class="icon-btn" type="button" aria-label="${escapeHtml(t.openSearchLabel)}" title="${escapeHtml(t.openSearchLabel)} (/)">${SEARCH_BTN_ICON_SVG}</button>`
              : ''
          }
          <a class="lang-switch" href="${escapeHtml(altUrl)}" hreflang="${altLang}" lang="${altLang}">${escapeHtml(t.switchLabel)}</a>
          <button id="np-theme-toggle" class="icon-btn theme-toggle" type="button" aria-label="${escapeHtml(t.themeToggleLabel)}" title="${escapeHtml(t.themeToggleLabel)}">
            ${MOON_ICON_SVG}
            ${SUN_ICON_SVG}
          </button>
        </div>
      </div>
    </div>
  </header>
  ${
    includeSearch
      ? `<section id="np-search-drawer" class="search-drawer" aria-label="${escapeHtml(t.searchLabel)}" hidden>
    <div class="container">
      <div class="search-drawer-inner">
        ${SEARCH_ICON_SVG}
        <label class="sr-only" for="np-search-input">${escapeHtml(t.searchLabel)}</label>
        <input id="np-search-input" type="search" placeholder="${escapeHtml(t.searchPlaceholder)}" autocomplete="off">
        <button id="np-search-clear" class="search-clear" type="button" hidden>${escapeHtml(t.clearSearch)}</button>
        <button id="np-search-close" class="icon-btn" type="button" aria-label="${escapeHtml(t.closeSearchLabel)}">${CLEAR_ICON_SVG}</button>
      </div>
    </div>
    <div id="np-search-results-wrap" class="search-results-wrap" hidden>
      <div class="container">
        <ul id="np-search-results" class="search-results"></ul>
      </div>
    </div>
  </section>`
      : ''
  }
  <nav class="mobile-nav" aria-label="Sections">
    <div class="container">
      <div class="mobile-nav-inner">
        ${navLinksHtml}
      </div>
    </div>
  </nav>
  <main id="main-content"${fullBleedMain ? '' : ' class="container"'}>
    ${bodyHtml}
  </main>
  <footer class="site-footer">
    <div class="container">
      <div class="footer-grid">
        <div>
          <a class="brand footer-brand" href="${escapeHtml(`${basePath}${lang}/`)}" aria-label="${escapeHtml(SITE_NAME)}">${WORDMARK_HTML}</a>
          <p class="footer-tagline">${escapeHtml(t.tagline)}</p>
        </div>
        <div>
          <h4 class="footer-heading">${escapeHtml(t.footerSections)}</h4>
          <ul class="footer-links">
            ${navItems
              .slice(1)
              .map(
                (item) =>
                  `<li><a href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a></li>`
              )
              .join('\n            ')}
            <li><a href="${escapeHtml(`${basePath}feed.xml`)}">RSS</a></li>
          </ul>
        </div>
        <div>
          <h4 class="footer-heading">${escapeHtml(t.footerInfo)}</h4>
          <ul class="footer-links">
            <li><a href="${escapeHtml(`${basePath}${lang}/how-we-work/`)}">${escapeHtml(t.footerHow)}</a></li>
            <li><a href="${escapeHtml(`${basePath}${lang}/about/`)}">${escapeHtml(t.footerAbout)}</a></li>
            <li><a href="${escapeHtml(`${basePath}${lang}/privacy/`)}">${escapeHtml(t.footerPrivacy)}</a></li>
            <li><a href="${escapeHtml(`${basePath}${lang}/contact/`)}">${escapeHtml(t.footerContact)}</a></li>
          </ul>
        </div>
      </div>
      <div class="footer-bottom">
        <p>${escapeHtml(t.footerNote)}</p>
        <p class="tabular-nums">© ${new Date().getUTCFullYear()} ${escapeHtml(SITE_NAME)}</p>
      </div>
    </div>
  </footer>
  ${THEME_TOGGLE_SCRIPT}
  ${includeSearch ? searchInlineScript(lang, basePath) : ''}
  ${includeCopyLink ? copyLinkInlineScript(lang) : ''}
</body>
</html>
`;
};

const categoryLabel = (story, lang) => {
  const t = I18N[lang];
  return t.categories[story.category] || t.categories[story.region] || story.category || '';
};

const regionLabel = (story, lang) => {
  const t = I18N[lang];
  return t.regionNames[story.region] || '';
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

const uniqueOutlets = (story) => {
  const seen = new Set();
  const names = [];
  for (const src of story.sources || []) {
    const name = String(src.outletName || '').trim();
    if (name && !seen.has(name.toLowerCase())) {
      seen.add(name.toLowerCase());
      names.push(name);
    }
  }
  return names;
};

const renderMetaLine = (story, lang, summary) => {
  const t = I18N[lang];
  const dateIso = new Date(story.lastUpdatedAt).toISOString();
  const dateText = formatDate(story.lastUpdatedAt, lang);
  const parts = [`<span class="meta-cat">${escapeHtml(categoryLabel(story, lang))}</span>`];
  if (dateText) {
    parts.push(`<time class="tabular-nums" datetime="${escapeHtml(dateIso)}">${escapeHtml(dateText)}</time>`);
  }
  if (!summary) {
    parts.push(`<span class="meta-note">${escapeHtml(t.headlineOnlyLabel)}</span>`);
  }
  return `<div class="meta">${parts.join('<span class="sep" aria-hidden="true">·</span>')}</div>`;
};

const renderStoryFoot = (story, lang) => {
  const t = I18N[lang];
  const sourceCount = story.sources.length || story.sourceCount || 0;
  const outlets = uniqueOutlets(story);
  const extraOutlets = outlets.length > 1 ? outlets.slice(0, 3).join(' · ') : '';
  return `<div class="story-foot">
    <span class="source-count tabular-nums">${escapeHtml(t.reportedBy(sourceCount))}</span>
    ${extraOutlets ? `<span class="sep" aria-hidden="true">·</span><span class="source-outlets-inline">${escapeHtml(extraOutlets)}</span>` : ''}
  </div>`;
};

const formatDatelineDate = (dateValue, lang) => {
  const date = new Date(dateValue || Date.now());
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-TN' : 'fr-FR', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone: 'Africa/Tunis'
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
};

const renderEditorialPlate = (story, lang, href, sizeClass) => {
  const cat = categoryLabel(story, lang);
  const reg = regionLabel(story, lang);
  const originOutlet = story.headlineOutlet || '';
  const safeImg = safeExternalUrl(story.imageUrl);
  const loadingAttr = sizeClass === 'plate-lead' ? 'eager' : 'lazy';
  const fallbackHtml = `<div class="plate-fallback">
      <div class="plate-top">
        ${NEOPRESS_MARK_SVG}
        ${reg ? `<span class="plate-region">${escapeHtml(reg)}</span>` : ''}
      </div>
      <div class="plate-bottom">
        <p class="plate-category">${escapeHtml(cat)}</p>
        ${originOutlet ? `<p class="plate-outlet">${escapeHtml(originOutlet)}</p>` : ''}
      </div>
    </div>`;

  if (safeImg) {
    return `<a class="editorial-plate ${sizeClass} has-photo" href="${escapeHtml(href)}" aria-label="${escapeHtml(story.title)}">
    <img class="plate-img" src="${escapeHtml(safeImg)}" alt="${escapeHtml(story.title)}" loading="${loadingAttr}" referrerpolicy="no-referrer">
    ${fallbackHtml}
  </a>`;
  }

  return `<a class="editorial-plate ${sizeClass}" href="${escapeHtml(href)}" aria-label="${escapeHtml(story.title)}">
    ${fallbackHtml}
  </a>`;
};

const renderLeadStory = (story, lang, basePath) => {
  const t = I18N[lang];
  const href = `${basePath}${lang}/story/${story.publicId}/`;
  const summary = verifiedSummaryText(story, lang);
  const originOutlet = story.headlineOutlet || '';

  return `<article class="lead-story group">
  ${renderEditorialPlate(story, lang, href, 'plate-lead')}
  ${renderMetaLine(story, lang, summary)}
  <h2><a class="editorial-link" href="${escapeHtml(href)}">${escapeHtml(story.title)}</a></h2>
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
  ${renderStoryFoot(story, lang)}
</article>`;
};

const renderDailyBrief = (stories, lang, basePath) => {
  if (!stories.length) return '';
  const t = I18N[lang];
  const itemsHtml = stories
    .map((story, idx) => {
      const href = `${basePath}${lang}/story/${story.publicId}/`;
      const dateText = formatDate(story.lastUpdatedAt, lang);
      const sourceCount = story.sources.length || story.sourceCount || 0;
      const origin = story.headlineOutlet || categoryLabel(story, lang);
      return `<li>
        <a class="brief-item group" href="${escapeHtml(href)}">
          <span class="brief-num tabular-nums" aria-hidden="true">0${idx + 1}</span>
          <div class="brief-body">
            <h3><span class="editorial-link">${escapeHtml(story.title)}</span></h3>
            <div class="meta tabular-nums">
              <span>${escapeHtml(origin)}</span>
              ${dateText ? `<span class="sep" aria-hidden="true">·</span><span>${escapeHtml(dateText)}</span>` : ''}
              <span class="sep" aria-hidden="true">·</span>
              <span class="source-count">${escapeHtml(t.reportedBy(sourceCount))}</span>
            </div>
          </div>
        </a>
      </li>`;
    })
    .join('\n      ');

  return `<aside class="daily-brief" aria-label="${escapeHtml(t.dailyBrief)}">
  <div class="brief-header">
    <h2>${escapeHtml(t.dailyBrief)}</h2>
    <span class="brief-range tabular-nums">01–0${stories.length}</span>
  </div>
  <ol class="brief-list">
    ${itemsHtml}
  </ol>
</aside>`;
};

const renderSpotlightBand = (stories, lang, basePath) => {
  const candidates = stories.filter((s) => (s.sources?.length || s.sourceCount || 0) > 1);
  if (!candidates.length) return '';
  const t = I18N[lang];
  const spotlight = candidates.slice(0, 3);
  const colsHtml = spotlight
    .map((story) => {
      const href = `${basePath}${lang}/story/${story.publicId}/`;
      const sourceCount = story.sources.length || story.sourceCount || 0;
      const reg = regionLabel(story, lang);
      const dateText = formatDate(story.lastUpdatedAt, lang);
      const sourcesHtml = (story.sources || [])
        .slice(0, 3)
        .map((src) => {
          const langCode = String(src.language || '').trim().toUpperCase();
          return `<li>
            <a href="${escapeHtml(href)}">
              <div class="spotlight-src-meta">
                <strong>${escapeHtml(src.outletName)}</strong>
                ${langCode ? `<span class="sep" aria-hidden="true">·</span><span class="tabular-nums">${escapeHtml(langCode)}</span>` : ''}
              </div>
              <p class="spotlight-src-title">${escapeHtml(src.title)}</p>
            </a>
          </li>`;
        })
        .join('\n        ');

      return `<article class="spotlight-col">
        <div class="meta tabular-nums">
          <span class="meta-cat">${escapeHtml(t.perspectives(sourceCount))}</span>
          ${reg ? `<span class="sep" aria-hidden="true">·</span><span>${escapeHtml(reg)}</span>` : ''}
          ${dateText ? `<span class="sep" aria-hidden="true">·</span><span>${escapeHtml(dateText)}</span>` : ''}
        </div>
        <h3><a class="editorial-link" href="${escapeHtml(href)}">${escapeHtml(story.title)}</a></h3>
        ${sourcesHtml ? `<ul class="spotlight-sources">\n        ${sourcesHtml}\n      </ul>` : ''}
      </article>`;
    })
    .join('\n      ');

  return `<section class="spotlight-band" aria-label="${escapeHtml(t.spotlightTitle)}">
  <div class="container">
    <div class="spotlight-head">
      <div>
        <p class="spotlight-kicker">${escapeHtml(t.spotlightKicker)}</p>
        <h2>${escapeHtml(t.spotlightTitle)}</h2>
      </div>
    </div>
    <div class="spotlight-grid">
      ${colsHtml}
    </div>
  </div>
</section>`;
};

const renderStoryCard = (story, lang, basePath) => {
  const t = I18N[lang];
  const href = `${basePath}${lang}/story/${story.publicId}/`;
  const summary = verifiedSummaryText(story, lang);
  const originOutlet = story.headlineOutlet || '';

  return `<article class="story-card group">
  ${renderEditorialPlate(story, lang, href, 'plate-feature')}
  ${renderMetaLine(story, lang, summary)}
  <h3><a class="editorial-link" href="${escapeHtml(href)}">${escapeHtml(story.title)}</a></h3>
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
  ${renderStoryFoot(story, lang)}
</article>`;
};

const renderDispatchRow = (story, lang, basePath) => {
  const t = I18N[lang];
  const href = `${basePath}${lang}/story/${story.publicId}/`;
  const summary = verifiedSummaryText(story, lang);
  const originOutlet = story.headlineOutlet || '';
  const sourceCount = story.sources.length || story.sourceCount || 0;

  return `<article class="dispatch-row group">
  <div class="dispatch-main">
    ${renderMetaLine(story, lang, summary)}
    <h3><a class="editorial-link" href="${escapeHtml(href)}">${escapeHtml(story.title)}</a></h3>
    ${
      !summary && originOutlet
        ? `<p class="headline-origin">${escapeHtml(t.headlineFrom(originOutlet))}</p>`
        : ''
    }
  </div>
  <div class="dispatch-aside">
    <span class="source-count tabular-nums">${escapeHtml(t.reportedBy(sourceCount))}</span>
  </div>
</article>`;
};

const renderListingBody = (stories, lang, basePath, heading = null, updatedAt = null) => {
  const t = I18N[lang];
  const editionDate = formatDatelineDate(updatedAt, lang);
  const updatedTime = updatedAt ? formatDate(updatedAt, lang) : '';
  const datelineHtml = heading
    ? `<div class="dateline">
    <div class="dateline-left">
      <h1 class="section-heading">${escapeHtml(heading)}</h1>
    </div>
    <div class="dateline-right tabular-nums">
      ${updatedTime ? `<span>${escapeHtml(t.updated)}: ${escapeHtml(updatedTime)}</span><span class="sep" aria-hidden="true">·</span>` : ''}
      <span>${escapeHtml(t.storyCountLabel(stories.length))}</span>
    </div>
  </div>`
    : `<div class="dateline">
    <div class="dateline-left tabular-nums">
      <span class="dateline-date">${escapeHtml(editionDate)}</span>
      <span class="sep" aria-hidden="true">·</span>
      <span>${escapeHtml(t.editionHome)}</span>
    </div>
    <div class="dateline-right tabular-nums">
      <span>${escapeHtml(t.storyCountLabel(stories.length))}</span>
    </div>
  </div>`;

  if (stories.length === 0) {
    return `<div class="container">
  ${datelineHtml}
  <p class="empty-state">${escapeHtml(t.noStories)}</p>
</div>`;
  }

  const [lead, ...rest] = stories;
  const briefStories = rest.slice(0, 5);
  const featurePair = rest.length > 5 ? rest.slice(5, 7) : rest.slice(0, 2);
  const wireStories = rest.length > 5 ? rest.slice(7) : rest.slice(2);
  const spotlightHtml = renderSpotlightBand(stories, lang, basePath);

  const lowerParts = [];
  if (featurePair.length > 0 || wireStories.length > 0) {
    lowerParts.push(
      `<div class="section-bar"><h2>${escapeHtml(t.latestDispatches)}</h2></div>`
    );
  }
  if (featurePair.length > 0) {
    lowerParts.push(
      `<section class="feature-pair">\n${featurePair
        .map((story) => renderStoryCard(story, lang, basePath))
        .join('\n')}\n</section>`
    );
  }
  if (wireStories.length > 0) {
    lowerParts.push(
      `<section class="dispatch-list">\n${wireStories
        .map((story) => renderDispatchRow(story, lang, basePath))
        .join('\n')}\n</section>`
    );
  }

  return `<div class="container">
  ${datelineHtml}
  <div class="front-spread">
    ${renderLeadStory(lead, lang, basePath)}
    ${renderDailyBrief(briefStories, lang, basePath)}
  </div>
</div>
${spotlightHtml}
${lowerParts.length > 0 ? `<div class="container">\n${lowerParts.join('\n')}\n</div>` : ''}`;
};

const renderStoryDetailBody = (story, lang, basePath, canonicalUrl) => {
  const t = I18N[lang];
  const summary = verifiedSummaryText(story, lang);
  const dateIso = new Date(story.lastUpdatedAt).toISOString();
  const dateText = formatDate(story.lastUpdatedAt, lang);
  const originOutlet = story.headlineOutlet || '';
  const sectionKey = story.category === 'tech' ? 'tech' : story.region;
  const sectionLabel =
    sectionKey === 'tunisia'
      ? t.navTunisia
      : sectionKey === 'tech'
        ? t.navTech
        : sectionKey === 'world'
          ? t.navWorld
          : '';
  const sectionHref = sectionLabel ? `${basePath}${lang}/${sectionKey}/` : '';
  const sourceItemsHtml = story.sources
    .map((src) => {
      const safeUrl = safeExternalUrl(src.url);
      const langCode = String(src.language || '').trim().toUpperCase();
      const linkHtml = safeUrl
        ? `<a class="source-link" href="${escapeHtml(safeUrl)}" rel="noopener noreferrer" target="_blank"><span>${escapeHtml(src.title)}</span><span class="source-arrow" aria-hidden="true">↗</span></a>`
        : `<span>${escapeHtml(src.title)}</span>`;
      return `<li class="source-item">
        <div class="source-item-head">
          <span class="source-outlet">${escapeHtml(src.outletName)}</span>
          ${langCode ? `<span class="sep" aria-hidden="true">·</span><span>${escapeHtml(langCode)}</span>` : ''}
        </div>
        <div>${linkHtml}</div>
      </li>`;
    })
    .join('\n');

  const heroImg = safeExternalUrl(story.imageUrl);
  return `<nav class="breadcrumb" aria-label="Breadcrumb">
  <a href="${escapeHtml(`${basePath}${lang}/`)}">${escapeHtml(t.navHome)}</a>
  ${sectionLabel ? `<span class="sep" aria-hidden="true">/</span><a href="${escapeHtml(sectionHref)}">${escapeHtml(sectionLabel)}</a>` : ''}
</nav>
<article class="story-detail">
  <div class="meta">
    <span class="meta-cat">${escapeHtml(categoryLabel(story, lang))}</span>
    ${!summary ? `<span class="sep" aria-hidden="true">·</span><span class="meta-note">${escapeHtml(t.headlineOnlyLabel)}</span>` : ''}
    <span class="sep" aria-hidden="true">·</span>
    <span>${escapeHtml(t.updated)}: <time class="tabular-nums" datetime="${escapeHtml(dateIso)}">${escapeHtml(dateText)}</time></span>
    <span class="sep" aria-hidden="true">·</span>
    <span class="source-count tabular-nums">${escapeHtml(t.reportedBy(story.sources.length || story.sourceCount || 0))}</span>
  </div>
  <h1>${escapeHtml(story.title)}</h1>
  ${
    !summary && originOutlet
      ? `<p class="headline-origin">${escapeHtml(t.headlineFrom(originOutlet))}</p>`
      : ''
  }
  ${
    heroImg
      ? `<div class="story-hero-media"><img src="${escapeHtml(heroImg)}" alt="${escapeHtml(story.title)}" loading="eager" referrerpolicy="no-referrer"></div>`
      : ''
  }
  <div class="story-actions">
    <button id="np-copy-link" class="copy-link-btn" type="button" data-url="${escapeHtml(canonicalUrl)}">
      ${COPY_ICON_SVG}
      <span id="np-copy-label">${escapeHtml(t.copyLink)}</span>
    </button>
  </div>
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

const build404Html = (basePath, noindex, { hasFaviconSvg = false } = {}) => `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  ${noindex ? '<meta name="robots" content="noindex">' : ''}
  <title>404 | ${escapeHtml(SITE_NAME)}</title>
  ${hasFaviconSvg ? `<link rel="icon" type="image/svg+xml" href="${escapeHtml(`${basePath}favicon.svg`)}">` : ''}
  ${THEME_INIT_SCRIPT}
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,500;0,9..144,600;1,9..144,400&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap">
  <link rel="stylesheet" href="${escapeHtml(`${basePath}styles.css`)}">
</head>
<body>
  <main class="container">
    <div class="not-found">
      <a class="brand" href="${escapeHtml(`${basePath}ar/`)}" aria-label="${escapeHtml(SITE_NAME)}" style="margin-block-end: 1.5rem;">${WORDMARK_HTML}</a>
      <h1>404</h1>
      <p>الصفحة غير موجودة.</p>
      <p lang="fr" dir="ltr">Cette page n’existe pas.</p>
      <p style="margin-block-start: 1.5rem;">
        <a href="${escapeHtml(`${basePath}ar/`)}">العودة إلى الرئيسية</a>
        <span class="sep" aria-hidden="true"> · </span>
        <a href="${escapeHtml(`${basePath}fr/`)}" lang="fr">Retour à l’accueil</a>
      </p>
    </div>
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
      imageUrl: safeEditorialImageUrl(story.imageUrl),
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

  // Copy brand icons & social share image from client/public when present
  const copyAsset = (filename) => {
    const src = path.join(repoRoot, 'client', 'public', filename);
    if (!fs.existsSync(src)) return false;
    fs.copyFileSync(src, path.join(outDir, filename));
    return true;
  };
  const assetFlags = {
    hasFaviconSvg: copyAsset('favicon.svg'),
    hasAppleIcon: copyAsset('apple-touch-icon.png'),
    hasOgImage: copyAsset('og-image.jpg')
  };

  const stories = normalizeStories(rawStories, now);
  const latestUpdate = stories.length ? stories[0].lastUpdatedAt : null;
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
      bodyHtml: renderListingBody(stories, lang, basePath, null, latestUpdate),
      fullBleedMain: true,
      includeSearch: true,
      analytics,
      noindex,
      ...assetFlags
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
      const sectionUpdated = sectionStories.length ? sectionStories[0].lastUpdatedAt : latestUpdate;
      const html = renderLayout({
        lang,
        title: sectionLabel,
        description: `${sectionLabel} — ${t.tagline}`,
        canonicalPath: `/${lang}/${section}/`,
        altPath: `/${altLang}/${section}/`,
        currentNav: section,
        siteUrl,
        basePath,
        bodyHtml: renderListingBody(sectionStories, lang, basePath, sectionLabel, sectionUpdated),
        fullBleedMain: true,
        includeSearch: true,
        analytics,
        noindex,
        ...assetFlags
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
        noindex,
        ...assetFlags
      });
      writeFile(outDir, `${lang}/${pageKey}/index.html`, html);
      sitemapRoutes.push(`/${lang}/${pageKey}/`);
      pageCount += 1;
    }

    // Story pages
    for (const story of stories) {
      const summary = verifiedSummaryText(story, lang);
      const canonicalPath = `/${lang}/story/${story.publicId}/`;
      const canonicalUrl = `${siteUrl}${basePath}${canonicalPath.replace(/^\/+/, '')}`;
      const html = renderLayout({
        lang,
        title: story.title,
        description: summary || t.readAtSources,
        canonicalPath,
        altPath: `/${altLang}/story/${story.publicId}/`,
        currentNav: story.category === 'tech' ? 'tech' : story.region,
        siteUrl,
        basePath,
        bodyHtml: renderStoryDetailBody(story, lang, basePath, canonicalUrl),
        includeSearch: false,
        includeCopyLink: true,
        analytics,
        noindex,
        ...assetFlags
      });
      writeFile(outDir, `${lang}/story/${story.publicId}/index.html`, html);
      sitemapRoutes.push(canonicalPath);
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
  writeFile(outDir, '404.html', build404Html(basePath, noindex, assetFlags));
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
    const stories = await Story.find({
      lastUpdatedAt: { $gte: cutoff },
      hidden: { $ne: true }
    })
      .select('title region category imageUrl lastUpdatedAt sourceCount')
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
        imageUrl: story.imageUrl || null,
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
