import { ALLOWED_CATEGORIES } from '../config/categories.js';

const TOPIC_RULES = [
  {
    category: 'sport',
    weight: 1.3,
    patterns: [
      // Arabic
      /كرة\s+(القدم|اليد|السلة|الطائرة|المضرب)/,
      /(البطولة|الدوري|الرابطة|الكأس|مونديال|أولمبي|مباراة|مباريات|مواجهة|ملعب|مدرب|لاعب|هداف|المنتخب)/,
      /(النادي\s+(الإفريقي|البنزرتي|الصفاقسي)|الترجي|النجم\s+(الساحلي|المتلوي)|اتحاد\s+(المنستير|بنقردان)|شبيبة|مولودية|الأولمبي)/,
      /(وزارة\s+الشباب\s+والرياضة|الجامعة\s+التونسية\s+لكرة|رياضة|رياضي|فوز|خسارة|تعادل|انتصار|إقصاء|تأهل)/,
      // French
      /\b(football|foot|ligue\s*\d?|championnat|coupe|match|matchs|stade|entraîneur|entra[îi]neur|coach|joueur|buteur|équipe\s+nationale|uefa|fifa|caf|tennis|open\s+d['’]australie|roland[- ]garros|olympique|marseille|psg|club\s+africain|espérance|étoile|ess|css|mc\s+alger|forfait|sanctionné|sport|sportif|athlète|basket|handball|volley)\b/i,
      // English
      /\b(football|soccer|basketball|tennis|cricket|rugby|olympic|olympics|championship|tournament|league|fifa|uefa|nba|nfl|match|stadium|coach|player|goal|athlete|grand\s+slam|australian\s+open|world\s+cup)\b/i,
    ],
  },
  {
    category: 'health',
    weight: 1.3,
    patterns: [
      // Arabic
      /(مستشفى|مستشفيات|مصحة|صحة|صحي|طبي|طبيب|أطباء|جراحة|عملية\s+جراحية|علاج|دواء|أدوية|صيدلية|صيدليات|لقاح|تطعيم|وباء|فيروس|سرطان|السكري|مرض|أمراض|سكانير|إسعاف|وقاية|تغذية|نفسية|أزمات\s+صحية|رعاية\s+صحية|وزارة\s+الصحة)/,
      // French
      /\b(santé|hôpital|hôpitaux|clinique|médical|médecin|chirurgie|traitement|médicament|pharmacie|vaccin|vaccination|épidémie|virus|covid|cancer|diabète|maladie|scanner|urgence|patient|patients|thérapie|soin|soins|oms)\b/i,
      // English
      /\b(health|healthy|hospital|clinic|medical|medicine|doctor|doctors|surgery|treatment|drug|drugs|pharmacy|vaccine|vaccination|pandemic|virus|cancer|diabetes|disease|patient|patients|wellness|mental\s+health|nutrition|therapy|who)\b/i,
    ],
  },
  {
    category: 'tech',
    weight: 1.2,
    patterns: [
      // Arabic
      /(تطبيقة|تطبيق|تطبيقات|الذكاء\s+الاصطناعي|ذكاء\s+اصطناعي|برمجيات|أمن\s+سيبراني|هاتف\s+ذكي|حاسوب|خوارزمية|إنترنت|تقنية|تكنولوجيا|رقمنة|رقمي|منصة\s+رقمية|شريحة|رقاقة|اتصالات|الجيل\s+الخامس|5g|روبوت)/i,
      // French
      /\b(intelligence\s+artificielle|ia\b|application|logiciel|cybersécurité|smartphone|iphone|ipad|android|apple|google|microsoft|nvidia|openai|anthropic|chatgpt|gpu|processeur|startup|numérique|technologie|algorithme|données|cloud|robot|5g)\b/i,
      // English
      /\b(ai\b|artificial\s+intelligence|openai|anthropic|gemini|chatgpt|gpu|graphics\s+card|iphone|ipad|macbook|android|apple|google|microsoft|nvidia|meta|amazon|software|hardware|app\b|cybersecurity|chip|semiconductor|ssd|drive|pc\b|laptop|smartphone|startup|algorithm|cloud|robot|crypto|blockchain|tech\b|technology)\b/i,
    ],
  },
  {
    category: 'economy',
    weight: 1.15,
    patterns: [
      // Arabic
      /(اقتصاد|اقتصادي|اقتصادية|الاقتصاد|التجارة|تجاري|تجارية|مالية|مالي|ميزانية|قانون\s+المالية|ضرائب|ضريبة|بنك|بنوك|البنك\s+المركزي|استثمار|استثمارات|تصدير|واردات|صادرات|دينار|تضخم|بورصة|أسهم|سوق|أسواق|الذهب|النفط|بترول|غاز|دولار|أورو|يورو|عملة|فائدة|قرض|قروض|ديون|شركة|شركات|صناعة|سياحة|فلاحة|زيت\s+الزيتون|تمويل|نمو|بطالة|أجور|أسعار|غلاء|مشاريع\s+اقتصادية|وظائف)/,
      // French
      /\b(économie|économique|finance|financier|budget|loi\s+de\s+finances|impôt|taxe|banque|bct|investissement|export|exportation|import|importation|dinar|dinars|euro|euros|dollar|inflation|bourse|marché|marchés|pétrole|gaz|énergie|prix|tarif|billet|tunisair|tourisme|industrie|usine|agricole|huile\s+d['’]olive|crédit|dette|croissance|chômage|entreprise|commerce|commercial|ferraille|douane|salaire|salaires|emploi)\b/i,
      // English
      /\b(economy|economic|finance|financial|budget|tax|taxes|bank|banks|central\s+bank|investment|investor|export|import|trade|tariff|inflation|stock|stocks|market|markets|gold|oil|gas|energy|dollar|euro|currency|interest\s+rate|loan|debt|gdp|growth|unemployment|industry|company|companies|revenue|profit|price|prices|tourism|crypto|bitcoin|jobs)\b/i,
    ],
  },
  {
    category: 'politics',
    weight: 1.15,
    patterns: [
      // Arabic
      /(رئيس\s+الجمهورية|الرئيس|رئاسة|برلمان|مجلس\s+نواب|مجلس\s+النواب|مجلس\s+الجهات|وزير|وزيرة|وزارة|حكومة|الحكومة|انتخابات|حزب|أحزاب|سياسة|سياسي|سياسية|دبلوماسي|دبلوماسية|سفير|سفارة|مفاوضات|اتفاقية|معاهدة|قيس\s+سعيد|مرسوم|قرار\s+رئاسي|قانون|دستور|الاتحاد\s+الأوروبي|الأمم\s+المتحدة|مجلس\s+الأمن|عقوبات|حصار|أمريكا|واشنطن|روسيا|أوكرانيا|إيران|غزة|فلسطين|إسرائيل|كوبا|ليبيا|الجزائر|المغرب|بريطانيا|فرنسا|برلماني|نواب|احتجاج|إضراب|مهاجرين|هجرة|محكمة|قضاء|قاضي|قضية|حكم|سجن|هيئة\s+المحامين|الشرطة|أمن)/,
      // French
      /\b(présiden|république|kaïs\s+saïed|parlement|député|eurodéputé|ministre|ministère|gouvernement|élection|élections|parti|politique|diplomati|ambassadeur|sénat|décret|loi\b|constitution|union\s+européenne|bruxelles|onu|otan|sanctions|washington|russie|ukraine|moldavie|iran|gaza|palestine|israël|migrants|immigration|grève\s+générale|tribunal|justice|juge|procès|avocat|police|sécurité|géopolitique|conseillers)\b/i,
      // English
      /\b(president|presidential|republic|parliament|congress|senate|minister|ministry|government|election|elections|party|political|politics|diplomat|diplomacy|ambassador|treaty|law\b|constitution|european\s+union|eu\b|un\b|united\s+nations|nato|sanctions|washington|trump|biden|russia|ukraine|iran|gaza|israel|cuba|monroe|china|court|conviction|prosecutors|lawsuit|police|security|migrants|strike|geopolitic)\b/i,
    ],
  },
];

const stripRssBoilerplate = (text) =>
  String(text || '')
    .replace(/L[’']article\s+.*?est\s+apparu\s+en\s+premier\s+sur\s+[^.]+\.?/gi, ' ')
    .replace(/The\s+post\s+.*?appeared\s+first\s+on\s+[^.]+\.?/gi, ' ')
    .trim();

export const classifyStoryCategory = (story = {}, extraText = '') => {
  const rawCategory = String(story.category || '').toLowerCase();
  const explicitTopic = String(story.topic || '').toLowerCase();

  if (explicitTopic && ALLOWED_CATEGORIES.includes(explicitTopic) && explicitTopic !== 'news') {
    return explicitTopic;
  }

  // Trust explicit non-generic category already assigned by the pipeline (e.g. tech)
  if (rawCategory && rawCategory !== 'news' && ALLOWED_CATEGORIES.includes(rawCategory)) {
    return rawCategory;
  }

  const titleText = stripRssBoilerplate(story.title || '');
  const bodyText = stripRssBoilerplate(extraText || '');
  if (!titleText && !bodyText) return 'news';

  let bestCategory = 'news';
  let bestScore = 0;

  for (const rule of TOPIC_RULES) {
    let matches = 0;
    for (const pattern of rule.patterns) {
      if (pattern.test(titleText)) {
        matches += 2;
      } else if (pattern.test(bodyText)) {
        matches += 1;
      }
    }
    const score = matches * rule.weight;
    if (score > bestScore) {
      bestScore = score;
      bestCategory = rule.category;
    }
  }

  return bestScore > 0 ? bestCategory : 'news';
};

export const REGION_SEARCH_ALIASES = {
  tunisia: ['tunisia', 'tunisian', 'tunisie', 'tunisienne', 'tunis', 'تونس', 'التونسي', 'التونسية'],
  world: ['world', 'international', 'global', 'monde', 'العالم', 'دولي', 'عالمي'],
};

export const resolveRegionAliasFromQuery = (query) => {
  const normalized = String(query || '').trim().toLowerCase();
  if (!normalized) return null;
  for (const [region, aliases] of Object.entries(REGION_SEARCH_ALIASES)) {
    if (aliases.includes(normalized)) {
      return region;
    }
  }
  return null;
};
