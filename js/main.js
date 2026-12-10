(() => {
  const levels = window.PIXEL_LEVELS;
  const { boardFor, solve, settle, laneCount, campaignDifficulty } = window.PixelEngine;
  const campaignLevels = window.PIXEL_CAMPAIGN.map((level, index) => ({ ...level, difficulty: campaignDifficulty(index + 1) }));
  const customStore = window.PixelCustomStore;
  const app = document.querySelector('#app');
  const dialog = document.querySelector('#dialog');
  const shapes = ['round', 'square', 'circle', 'star', 'jewel', 'hex'];
  const defaultSettings = {
    language: 'ar', theme: 'light', sound: true, music: false, volume: 65, vibration: false,
    shape: 'round', speed: 'normal', effects: !matchMedia('(prefers-reduced-motion: reduce)').matches,
  };
  const settings = { ...defaultSettings };
  const themeKey = 'pixel-eaters-theme';
  const shapeKey = 'pixel-eaters-shape';
  const ratingsKey = 'pixel-eaters-ratings';
  const campaignKey = 'pixel-eaters-campaign-stars';
  let customMap = false;
  let campaignMap = true;
  const ratings = new Map();
  const campaignRatings = [];
  try {
    settings.theme = document.documentElement.dataset.theme || 'light';
    const savedShape = localStorage.getItem(shapeKey);
    if (shapes.includes(savedShape)) settings.shape = savedShape;
    for (const [index, stars] of Object.entries(JSON.parse(localStorage.getItem(ratingsKey) || '{}'))) {
      const stage = Number(index);
      if (Number.isInteger(stage) && stage >= 0 && stage < levels.length &&
          Number.isInteger(stars) && stars >= 1 && stars <= 3) ratings.set(stage, stars);
    }
  } catch {
    // The game can run without access to storage.
  }

  function saveLocal(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // The current session still retains this state.
    }
  }
  const audio = new window.PixelAudio();
  const { panel, vividColor, colorFilterId, colorFilters, character } = window.PixelArtwork;
  audio.configure(settings);
  const progressKey = 'pixel-eaters-progress';
  const solved = new Set();
  try {
    const saved = JSON.parse(localStorage.getItem(progressKey) || '[]');
    if (Array.isArray(saved)) {
      for (const index of saved) {
        if (Number.isInteger(index) && index >= 0 && index < levels.length) solved.add(index);
      }
    }
  } catch {
    // Playing remains possible when the browser blocks storage.
  }
  let nextLevel = 0;
  while (solved.has(nextLevel)) nextLevel++;
  for (const index of solved) {
    if (index > nextLevel) solved.delete(index);
  }

  const canPlay = index => Number.isInteger(index) && index >= 0 && index < levels.length && index <= nextLevel;
  try {
    const saved = JSON.parse(localStorage.getItem(campaignKey) || '[]');
    if (Array.isArray(saved)) campaignLevels.forEach((_, index) => {
      const stars = saved[index];
      if (Number.isInteger(stars) && stars >= 1 && stars <= 3) campaignRatings[index] = stars;
    });
  } catch {
    // Keep progress in memory when storage is unavailable.
  }
  const nextCampaign = () => {
    const index = campaignLevels.findIndex((_, position) => !campaignRatings[position]);
    return index < 0 ? campaignLevels.length : index;
  };
  const words = {
    titleScreen: ['الرئيسية', 'Home'], startGame: ['ابدأ اللعب', 'Start playing'],
    community: ['المجتمع', 'Community'],
    home: ['خريطة الجزر', 'Island map'], levels: ['كل المراحل', 'All stages'], play: ['العب الآن', 'Play now'],
    customLevel: ['مرحلتك الخاصة', 'Custom level'],
    myLevels: ['مراحلي', 'My levels'],
    stageName: ['اسم المرحلة', 'Stage name'],
    originalIslands: ['الجزر الأساسية', 'Original islands'],
    myIslands: ['جزر مراحلي', 'My islands'],
    myGallery: ['معرض مراحلي', 'My gallery'],
    originalGallery: ['معرض المراحل الأساسية', 'Main stage gallery'],
    challengeGallery: ['معرض التحديات', 'Challenge gallery'],
    campaignIsland: ['الجزيرة البلّورية', 'Crystal Island'],
    auroraIsland: ['جزيرة الشفق', 'Aurora Island'],
    pearlIsland: ['جزيرة اللؤلؤ', 'Pearl Island'],
    amberIsland: ['جزيرة العنبر', 'Amber Island'],
    cloudIsland: ['جزيرة السحاب', 'Cloud Island'],
    lotusIsland: ['جزيرة اللوتس', 'Lotus Island'],
    cinderIsland: ['جزيرة الجمر', 'Cinder Island'],
    frostIsland: ['جزيرة الصقيع', 'Frost Island'],
    duskIsland: ['جزيرة الغسق', 'Dusk Island'],
    galaxyIsland: ['جزيرة المجرّة', 'Galaxy Island'],
    challenges: ['التحديات', 'Challenges'],
    challengeIsland: ['جزيرة التحديات', 'Challenge Island'],
    availableStages: ['مراحل متاحة', 'stages available'],
    islandTab: ['الجزيرة', 'Island'],
    galleryTab: ['المعرض', 'Gallery'],
    createRound: ['إنشاء جولة', 'Create round'],
    createStage: ['إنشاء مرحلة', 'Create stage'],
    boost: ['تسريع الافتراس', 'Boost eating speed'],
    seconds: ['ث', 's'],
    assignedOnly: ['على خريطتي', 'On my map'],
    unassigned: ['غير معيّنة', 'Unassigned'],
    placeLevel: ['تعيين الجولة', 'Assign round'],
    mapLevel: ['المستوى على الخريطة', 'Map level'],
    mapRound: ['الجولة', 'Round'],
    unplaceLevel: ['إزالة من الخريطة', 'Remove from map'],
    slotTaken: ['هذه الجولة فيها مرحلة أخرى. اختر جولة مختلفة.', 'Another stage occupies this round. Choose a different round.'],
    refreshPalette: ['تحسين الألوان', 'Improve colors'],
    saveCustomError: ['تعذّر الحفظ على هذا الجهاز.', 'Could not save on this device.'],
    searchCustom: ['ابحث بالاسم أو الرقم', 'Search by name or number'],
    noCustom: ['أنشئ مرحلة من صورة لتظهر هنا.', 'Create a stage from an image to see it here.'],
    selectImage: ['اختر صورة', 'Choose image'],
    pictureSize: ['المقاس المثالي {size} بكسل، ممتلئة حتى الحواف', 'Ideal size {size} pixels, filled edge to edge'],
    pixelDetail: ['دقة البكسلة', 'Pixel detail'],
    standardDetail: ['قياسية (مثل الأساسية)', 'Standard (like original stages)'],
    detailSize: ['{size} بكسل على الضلع الأطول', '{size} pixels on the longest side'],
    originalImage: ['الصورة الأصلية', 'Original image'],
    targetDifficulty: ['الصعوبة المطلوبة', 'Target difficulty'],
    difficultyEstimate: ['تُقدّر صعوبة المرحلة من الألوان والشكل وترتيب المفترسين.', 'The stage rating is estimated from its colors, shape and eater queues.'],
    creating: ['جارٍ تحويل الصورة…', 'Converting image…'],
    customImageError: ['تعذّر تحويل الصورة. اختر صورة مرئية بصيغة PNG أو JPG أو WebP.', 'Could not convert the image. Choose a visible PNG, JPG, or WebP.'],
    rating: ['النجوم', 'Stars'], aidRemaining: ['المتبقي', 'Remaining'],
    settings: ['الإعدادات', 'Settings'],
    island: ['المستوى', 'Level'], completed: ['المراحل المكتملة', 'Stages cleared'],
    previousIsland: ['الجزيرة السابقة', 'Previous island'], nextIsland: ['الجزيرة التالية', 'Next island'],
    lockedRound: ['مغلقة', 'Locked'], openRound: ['مفتوحة', 'Open'],
    mapArtwork: ['صورة الواجهة بعد إزالة الجولات', 'Home image without the round markers'],
    roundArtwork: ['لوحة مكونات الجولات', 'Round component sheet'],
    invalidArtwork: ['تعذّر فتح الصورة. اختر ملف PNG أو JPG أو WebP.', 'Could not open the image. Choose PNG, JPG, or WebP.'],
    islandNumber: ['رقم الجزيرة', 'Island number'], stages: ['المراحل', 'Stages'],
    pause: ['توقف مؤقت', 'Paused'], resume: ['استمرار', 'Resume'], exitMap: ['خريطة الجزر', 'Island map'],
    done: ['تم', 'Done'], save: ['حفظ', 'Save'], reset: ['إعادة الضبط', 'Reset'],
    vibration: ['الاهتزاز', 'Vibration'], soundEffects: ['مؤثرات الصوت', 'Sound effects'],
    advancedSettings: ['إعدادات إضافية', 'More settings'],
    random: ['مرحلة عشوائية', 'Random level'], search: ['ابحث برقم المرحلة', 'Search by level number'],
    category: ['كل الأنواع', 'All types'], noResults: ['لا توجد مراحل مطابقة.', 'No matching levels.'],
    nature: ['الحيوانات والنباتات', 'Animals & plants'], food: ['الأطعمة والمشروبات', 'Food & drinks'],
    places: ['الأماكن والمركبات والفضاء', 'Places, vehicles & space'], objects: ['الأدوات والأشياء', 'Objects & tools'],
    activities: ['الرياضة والفنون', 'Sports & arts'], faces: ['الوجوه', 'Faces'], fantasy: ['الشخصيات', 'Characters'], shapes: ['الأشكال', 'Shapes'],
    difficulty: ['الصعوبة', 'Difficulty'], allGrades: ['كل الدرجات', 'All difficulties'],
    bands: ['نطاق الصعوبة', 'Difficulty ranges'], exactGrades: ['درجة محددة', 'Exact grade'],
    numberUp: ['رقم المرحلة ↑', 'Level number ↑'], numberDown: ['رقم المرحلة ↓', 'Level number ↓'],
    gradeUp: ['الصعوبة ↑', 'Difficulty ↑'], gradeDown: ['الصعوبة ↓', 'Difficulty ↓'],
    order: ['الترتيب', 'Sort'], filters: ['الفلاتر', 'Filters'], page: ['الصفحة', 'Page'],
    previousPage: ['الصفحة السابقة', 'Previous page'], nextPage: ['الصفحة التالية', 'Next page'],
    helpers: ['المساعدات', 'Helpers'], waiting: ['ينتظر', 'Waiting'], eating: ['يأكل', 'Eating'],
    occupied: ['المنصات المشغولة', 'Occupied platforms'],
    remaining: ['البكسلات المتبقية', 'Pixels left'],
    lane: ['طابور', 'Lane'], audio: ['الصوت', 'Audio'], visuals: ['العرض والحركة', 'Display & motion'],
    music: ['موسيقى اللعب', 'Game music'], volume: ['مستوى الصوت', 'Volume'],
    muted: ['تشغيل المؤثرات الصوتية', 'Turn sound effects on'], unmuted: ['كتم المؤثرات الصوتية', 'Mute sound effects'],
    level: ['المرحلة', 'Level'], moves: ['الحركات', 'Moves'], close: ['إغلاق', 'Close'],
    guidance: ['يبدأ الافتراس من الأسفل ويتبع الخلايا المفتوحة حتى يصل إلى بكسل مطابق.', 'Eaters reach matching pixels through open cells connected to the bottom.'],
    strict: ['مسار حاسم', 'Sudden-death route'],
    strictRules: ['منصة واحدة بلا مساعدات. عند كل اختيار، لون واحد فقط يستطيع وحشه إكمال سعته.', 'One platform and no helpers. At each decision, only one color can finish its capacity.'],
    strictBlocked: ['توقّف الوحش قبل أن يكمل سعته. في المسار الحاسم، الاختيار الخاطئ ينهي المحاولة.', 'The monster stalled before it could finish. One wrong choice ends the sudden-death run.'],
    slot: ['منصة إضافية', 'Extra slot'], shuffle: ['خلط', 'Shuffle'],
    pick: ['اختيار حر', 'Deep pick'], hint: ['تلميح', 'Hint'],
    pickMode: ['اختر أي وحش من الطوابير.', 'Choose any monster in the queues.'],
    shuffled: ['تغيّر ترتيب الطوابير مع الحفاظ على حل صالح.', 'Queues shuffled with a verified solution.'],
    shuffleUnavailable: ['تعذّر العثور على ترتيب قابل للحل من الوضع الحالي. بقيت المساعدة متاحة.', 'A solvable rearrangement could not be found from this position. Your shuffle is still available.'],
    hintUnavailable: ['تعذّر العثور على حركة مؤكدة. جرّب مساعدة أخرى.', 'A safe move could not be confirmed. Try another helper.'],
    hinted: ['اختر الوحش المضيء.', 'Choose the highlighted monster.'],
    wait: ['الوحوش تأكل الآن. انتظر قليلًا.', 'The monsters are eating. Give them a moment.'],
    reserved: ['منصة محجوزة لمفترس في الطريق', 'Platform reserved for an approaching monster'],
    full: ['لا يوجد مكان الآن. انتظر حتى تفرغ منصة.', 'No space right now. Wait for a platform to free up.'],
    blocked: ['المنصات ممتلئة، وكل الوحوش تنتظر لونًا يمكنها أكله.', 'The platforms are full and every monster is waiting for a color it can eat.'],
    won: ['أكلت كل البكسلات!', 'Every pixel eaten!'], lost: ['علقت الوحوش!', 'The monsters are stuck!'],
    retry: ['أعد المحاولة', 'Try again'], replay: ['أعد اللعب', 'Play again'],
    next: ['المرحلة التالية', 'Next level'],
    theme: ['المظهر', 'Theme'], light: ['فاتح', 'Light'], dark: ['داكن', 'Dark'], lang: ['اللغة', 'Language'],
    ar: ['العربية', 'العربية'], en: ['English', 'English'], sound: ['الأصوات', 'Sounds'],
    shape: ['شكل البكسلات', 'Pixel shape'], square: ['مربع', 'Square'],
    circle: ['دائرة', 'Circle'], round: ['مربع مستدير', 'Rounded square'], star: ['نجمة', 'Star'],
    jewel: ['جوهرة', 'Jewel'], hex: ['سداسي', 'Hexagon'], speed: ['سرعة الحركة', 'Animation speed'],
    normal: ['عادية', 'Normal'], fast: ['سريعة', 'Fast'], effects: ['المؤثرات', 'Effects'],
    on: ['تشغيل', 'On'], off: ['إيقاف', 'Off'], restart: ['إعادة المرحلة', 'Restart level'],
    capacity: ['السعة', 'Capacity'], locked: ['المنصة السادسة مغلقة', 'Sixth platform locked'],
  };
  const t = key => words[key][settings.language === 'ar' ? 0 : 1];
  const icons = {
    house: '<path d="m3 11 9-8 9 8m-2-1v11h-5v-7h-4v7H5V10"/>',
    cup: '<path d="M7 3h10v5c0 4-2 7-5 7s-5-3-5-7zM7 5H3v3c0 3 2 4 5 4m9-7h4v3c0 3-2 4-5 4m-4 3v4m-4 2h8m-7-2h6"/>',
    people: '<rect x="3" y="3" width="9" height="9" rx="3"/><path d="M2 21v-2a5.5 5.5 0 0 1 11 0v2m3-15h2a3 3 0 0 1 3 3v1a3 3 0 0 1-3 3h-2m0 3h2a4 4 0 0 1 4 4v1"/>',
    gear: '<path d="M10 3h4l.6 2.3 1.8 1 2.2-.6 2 3.5-1.6 1.7v2.2l1.6 1.7-2 3.5-2.2-.6-1.8 1L14 21h-4l-.6-2.3-1.8-1-2.2.6-2-3.5L5 13.1v-2.2L3.4 9.2l2-3.5 2.2.6 1.8-1z"/><circle cx="12" cy="12" r="3"/>',
    pause: '<path d="M8 5v14m8-14v14" stroke-width="4"/>',
    island: '<path d="M2 12h20l-5 7H7zm5 0 3-7 3 7m-2-5 5-3 4 8"/>',
    star: '<path d="m12 2 2.8 6.6 7.2.6-5.5 4.7 1.7 7.1-6.2-3.8-6.2 3.8 1.7-7.1L2 9.2l7.2-.6z" fill="currentColor"/>',
    restart: '<path d="M4 10a8 8 0 1 1 .6 6M4 4v6h6"/>',
    play: '<path d="m8 5 12 7-12 7z" fill="currentColor" stroke="none"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8" cy="9" r="1"/><path d="m3 17 5-4 3 2 4-5 6 6"/>',
    globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18M5 7h14M5 17h14"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
    shapes: '<rect x="3" y="4" width="8" height="8" rx="2"/><circle cx="16" cy="15" r="5"/>',
    music: '<path d="M8 17V6l12-3v11M8 17a3 2 0 1 1-6 0 3 2 0 0 1 6 0Zm12-3a3 2 0 1 1-6 0 3 2 0 0 1 6 0Z"/>',
    vibration: '<rect x="8" y="3" width="8" height="18" rx="2"/><path d="M11 18h2M4 8l-1 4 1 4m16-8 1 4-1 4"/>',
    back: '<path d="m12 5-7 7 7 7M5 12h14"/>',
    lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/>',
    slot: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8 12h8m-4-4v8"/>',
    shuffle: '<path d="M3 6h3c5 0 7 12 12 12h3m-4-4 4 4-4 4M3 18h3c1 0 3-2 4-4m4-4c1-2 2-4 4-4h3m-4-4 4 4-4 4"/>',
    pick: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
    hint: '<path d="M9 18h6m-5 3h4m-5-6a6 6 0 1 1 6 0v1H9z"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    check: '<path d="m5 12 5 5L19 7"/>',
    filter: '<path d="M4 6h16M7 12h10m-7 6h4"/><circle cx="8" cy="6" r="2"/><circle cx="15" cy="12" r="2"/>',
    alert: '<path d="M12 3 2 20h20zM12 9v4m0 3h.01"/>',
    pixel: '<rect x="5" y="5" width="14" height="14" rx="3"/><path d="M9 9h6v6H9z"/>',
    speaker: '<path d="M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6m2-8a7 7 0 0 1 0 10"/>',
    mute: '<path d="M4 9h4l5-4v14l-5-4H4zM16 10l4 4m0-4-4 4"/>',
  };
  const icon = name => '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[name] + '</svg>';
  const brand = '<svg viewBox="0 0 28 28" aria-hidden="true"><path fill="currentColor" d="M5 4h4v4h10V4h4v5h3v13h-4v3H6v-3H2V9h3z"/><path fill="#dafa76" d="M7 12h4v4H7zm10 0h4v4h-4zm-6 7h6v2h-6z"/></svg>';
  const categories = ['nature', 'food', 'places', 'objects', 'activities', 'faces', 'fantasy', 'shapes'];
  const aidLimits = { slot: 1, shuffle: 1, pick: 2, hint: 3 };
  const boostDuration = 20_000;
  const image = level => 'data:image/png;base64,' + level.thumb;
  const grade = level => '<span class="grade" style="--grade:' + level.difficulty + '" aria-label="' +
    t('difficulty') + ' ' + level.difficulty + ' / 100"><i></i><b dir="ltr">' + level.difficulty + '</b></span>';
  const levelName = index => index === -1 ? t('customLevel') : t('level') + ' ' + (index + 1);
  const campaignIslandKeys = [
    'campaignIsland', 'auroraIsland', 'pearlIsland', 'amberIsland', 'cloudIsland',
    'lotusIsland', 'cinderIsland', 'frostIsland', 'duskIsland', 'galaxyIsland',
  ];
  const campaignIslandTitle = page => campaignIslandKeys[page] ? t(campaignIslandKeys[page]) : t('islandTab') + ' ' + (page + 1);
  const islandPlaces = [
    ['وادي','Valley'], ['مرسى','Harbor'], ['روضة','Grove'], ['كهف','Cavern'], ['برج','Tower'],
    ['خليج','Bay'], ['قمّة','Peak'], ['سهل','Meadow'], ['واحة','Oasis'], ['بوّابة','Gate'],
  ];
  const islandThemes = [
    ['النجوم','Star'], ['الياقوت','Ruby'], ['القمر','Moon'], ['العنبر','Amber'], ['اللؤلؤ','Pearl'],
    ['الزمرد','Emerald'], ['السحاب','Cloud'], ['الفجر','Dawn'], ['المرجان','Coral'], ['الشفق','Twilight'],
  ];
  function challengeIslandTitle(page) {
    const place = islandPlaces[page % islandPlaces.length];
    const theme = islandThemes[Math.floor(page / islandPlaces.length) % islandThemes.length];
    return (settings.language === 'ar' ? place[0] + ' ' + theme[0] : theme[1] + ' ' + place[1]) + ' · ' + (page + 1);
  }
  const challengeName = index => settings.language === 'ar' ? window.PIXEL_CHALLENGE_NAMES[levels[index].code] : levels[index].name;
  const campaignName = index => campaignLevels[index].name[settings.language === 'ar' ? 0 : 1];
  const html = (id, value) => { document.getElementById(id).innerHTML = value; };
  const click = (id, handler) => { document.getElementById(id).onclick = handler; };
  let screen = 'title';
  let allStages = false;
  const customLevels = new Map();
  let customIslandPage = 0;
  const myLibraryState = { query: '', category: '', difficulty: '', order: 'numberUp', page: 0, expanded: false };
  let current = null;
  let modal = '';
  let toastTimer;
  let islandPage = Math.floor(Math.min(nextLevel, levels.length - 1) / 10);
  let campaignIslandPage = Math.floor(Math.min(nextCampaign(), campaignLevels.length - 1) / 10);
  const mapArt = {
    backdrop: 'assets/interface/home-reference.png',
    campaign: 'assets/interface/challenge-island.webp',
  };
  const islandCount = Math.ceil(levels.length / 10);
  const lastPersonalPage = Math.floor(Number.MAX_SAFE_INTEGER / 10) - 1;
  const assignedRounds = () => new Map([...customLevels.values()].filter(entry => entry.slot !== undefined)
    .map(entry => [entry.slot, entry]));
  const mapPage = () => campaignMap ? campaignIslandPage : customMap ? customIslandPage : islandPage;
  const mapPageCount = () => campaignMap ? Math.ceil(campaignLevels.length / 10) : customMap ? lastPersonalPage + 1 : islandCount;
  const isOfficialGallery = target => target === 'levels' || target === 'campaign-gallery';
  const isLibrary = () => isOfficialGallery(screen) || screen === 'my-levels';
  const escapeHTML = value => String(value).replace(/[&<>"']/g, char =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const slotLabel = slot => t('island') + ' ' + (Math.floor(slot / 10) + 1) + ' · ' + t('mapRound') + ' ' + (slot % 10 + 1);
  const libraryState = { query: '', category: '', difficulty: '', order: 'numberUp', page: 0, expanded: false };
  const campaignLibraryState = { ...libraryState };

  function unlockAudio() {
    if (!audio.ready) void audio.unlock();
  }

  document.addEventListener('keydown', unlockAudio, { capture: true });
  document.addEventListener('click', event => {
    const button = event.target.closest('button:not(:disabled)');
    if (!button) return;
    if (audio.ready) {
      if (button.matches('.nav-tools button:not(#settings), #prev-page, #next-page, #filter-toggle')) audio.play('tap');
    } else {
      void audio.unlock().then(ready => { if (ready) audio.play('tap'); });
    }
  }, { capture: true });

  function announce(key) {
    const toast = document.getElementById('toast');
    toast.classList.toggle('warning', key === 'full');
    toast.replaceChildren();
    if (key === 'full') toast.insertAdjacentHTML('beforeend', icon('alert'));
    toast.append(t(key));
    if (key === 'full') audio.play('blocked');
    if (settings.effects) toast.animate([{ opacity: 0, translate: '0 7px' }, { opacity: 1, translate: '0' }],
      { duration: 180, easing: 'ease-out' });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.textContent = ''; }, 3100);
  }

  function monster(color, count) {
    const glow = 'rgba(' + vividColor(color).join(',') + ',.32)';
    return '<span class="monster" style="--coat:' + color + ';--character-tint:url(#' + colorFilterId(color) +
      ');--predator-glow:' + glow + '"><i class="character-frame" aria-hidden="true"></i><i class="fins"><i></i><i></i></i>' +
      '<span class="monster-face"><i class="eye"></i><i class="eye"></i></span><i class="mouth"></i>' +
      '<b class="monster-number">' + count + '</b></span>';
  }

  function header() {
    document.documentElement.dataset.screen = screen;
    document.documentElement.lang = settings.language;
    document.documentElement.dir = settings.language === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.dataset.theme = settings.theme;
    document.querySelector('meta[name="theme-color"]').content = screen === 'title'
      ? getComputedStyle(document.documentElement).getPropertyValue('--title-sky').trim()
      : settings.theme === 'dark' ? '#141a32' : '#195fa1';
    document.documentElement.classList.toggle('motion-off', !settings.effects);
    html('brand-mark', brand);
    html('nav-links', '<button id="nav-home">' + t('home') + '</button>');
    click('nav-home', () => navigate('home'));
    html('language', settings.language === 'ar' ? 'EN' : 'ع');
    document.getElementById('language').ariaLabel = t('lang');
    html('settings', icon('gear'));
    document.getElementById('settings').ariaLabel = t('settings');
  }

  function starRating(count, className) {
    return '<span class="star-rating ' + className + '" aria-label="' + t('rating') + ' ' + count + ' / 3">' +
      icon('star').repeat(count) +
      (count < 3 ? '<span class="empty-stars" aria-hidden="true">' + icon('star').repeat(3 - count) + '</span>' : '') +
      '</span>';
  }

  function bestStars(index) {
    return ratings.get(index) || (solved.has(index) ? 3 : 0);
  }

  function cards(entries, campaign) {
    return entries.map(index => {
      const level = (campaign ? campaignLevels : levels)[index];
      const stars = campaign ? campaignRatings[index] : bestStars(index);
      const locked = !allStages && (campaign ? index > nextCampaign() : !canPlay(index));
      const name = campaign ? campaignName(index) : challengeName(index);
      return '<button class="level-card' + (locked ? ' is-locked' : '') + '" data-' +
        (campaign ? 'campaign' : 'level') + '="' + index + '" title="' + escapeHTML(name) +
        '" aria-label="' + escapeHTML(levelName(index) + ' · ' + name + ' · ' + t(locked ? 'lockedRound' : 'openRound')) + '"' +
        (locked ? ' disabled' : '') + '>' +
        '<span class="level-art" style="--art-accent:' + level.colors[0] + '"><span class="art-grid"></span>' +
        '<img src="' + image(level) + '" loading="lazy" alt="">' +
        (locked ? '<span class="card-lock">' + icon('lock') + '</span>' : '') +
        (stars && !locked ? starRating(stars, 'card-stars') : '') +
        '</span><span class="card-meta"><span><strong>' + levelName(index) + '</strong><small>' +
        escapeHTML(name) +
        '</small></span>' + grade(level) + '</span></button>';
    }).join('');
  }

  const portraitRoute = [[44.6,79.15],[62.4,75.3],[37.4,72.08],[64.2,67.78],[37.1,64.55],
    [63.85,60.5],[39.6,58.04],[66.35,54.8],[32.3,53.05],[50.45,49.45]];
  const campaignRoute = [[44.7,79.25],[64.7,74.75],[75,71.2],[56.2,68.54],[27.84,66.63],
    [43.25,64.23],[70.03,60.77],[61.32,56.76],[30.71,57.84],[49.52,49.52]];
  // Source rectangles in the 1536 × 1024 component sheet.
  const roundSprite = { locked: [767,204,166,147], open: [390,204,174,147], cleared: [201,204,180,147] };

  function roundButton(level, index, position, state, entry = null) {
    const empty = state === 'empty';
    const number = !campaignMap && customMap ? index % 10 + 1 : index + 1;
    const name = campaignMap ? levelName(index) + ' · ' + campaignName(index) :
      customMap ? slotLabel(index) + (entry ? ' · ' + entry.name : '') : levelName(index);
    const difficulty = level ? ' · ' + t('difficulty') + ' ' + level.difficulty : '';
    const label = t(empty ? 'createRound' : state === 'locked' ? 'lockedRound' : state === 'cleared' ? 'completed' : 'openRound');
    const [x, y, width, height] = roundSprite[empty ? 'locked' : state];
    const sprite = '<i class="round-sprite" style="--sprite-size:' +
      (1536 / width * 100) + '% ' + (1024 / height * 100) + '%;--sprite-position:' +
      (x / (1536 - width) * 100) + '% ' + (y / (1024 - height) * 100) + '%"></i>';
    return '<button class="map-node ' + state + ' uses-sprite' + (state === 'open' ? ' current' : '') +
      '"' + (entry ? ' data-custom-id="' + entry.id + '" data-map-round' :
        campaignMap ? ' data-campaign="' + index + '"' :
        empty ? ' data-create-round="' + index + '"' : customMap ? '' : ' data-level="' + index + '"') +
      ' aria-label="' + escapeHTML(name + difficulty + ' · ' + label) + '"' + (state === 'locked' ? ' disabled' : '') +
      ' style="--x:' + position[0] + '%;--y:' + position[1] + '%;--number-scale:' + (number < 10 ? 1 : number < 100 ? .85 : .69) +
      '">' + sprite + '<span class="round-number" dir="ltr">' + number + '</span>' +
      (state === 'cleared' ? starRating(campaignMap ? campaignRatings[index] : entry?.stars || bestStars(index), 'round-symbol') : '') + '</button>';
  }

  function mapControl(id, label, symbol, active = null, showLabel = false) {
    const mark = symbol === 'trophy' ? '<img class="challenge-trophy" src="assets/interface/challenge-trophy.png" alt="">' : icon(symbol);
    return '<button id="' + id + '" type="button" aria-label="' + t(label) + '" title="' + t(label) + '"' +
      (active === null ? '' : ' aria-pressed="' + active + '"') + '>' + mark +
      (showLabel ? '<span>' + t(label) + '</span>' : '') + '</button>';
  }

  function myLevelTabs() {
    return '<nav class="my-level-tabs" aria-label="' + t('myLevels') + '">' +
      '<button id="my-island" type="button">' + icon('island') + t('islandTab') + '</button>' +
      '<button type="button" aria-current="page">' + icon('grid') + t('galleryTab') + '</button></nav>';
  }

  function titleScreen() {
    app.replaceChildren(document.getElementById('title-template').content.cloneNode(true));
    for (const control of app.querySelectorAll('[data-label]')) {
      const label = t(control.dataset.label);
      control.innerHTML = icon(control.dataset.icon) + '<span>' + label + '</span>';
      if (control.id === 'title-settings') control.title = label;
    }
    click('title-play', () => {
      campaignIslandPage = Math.floor(Math.min(nextCampaign(), campaignLevels.length - 1) / 10);
      showCustomMap(false);
    });
    click('title-settings', openSettings);
    click('title-community', () => showCustomMap(true));
    click('title-challenges', () => {
      campaignMap = false;
      customMap = false;
      navigate('home');
    });
    click('title-logo', tapHomeLogo);
  }

  function home(direction = 0) {
    const campaign = campaignMap;
    const backdrop = campaign ? mapArt.campaign : mapArt.backdrop;
    const page = mapPage();
    const pageCount = mapPageCount();
    const atEnd = page === pageCount - 1;
    const first = page * 10;
    const personal = customMap ? assignedRounds() : null;
    const rounds = campaign ? campaignLevels.slice(first, first + 10) : personal ?
      Array.from({ length: 10 }, (_, offset) => personal.get(first + offset)) : levels.slice(first, first + 10);
    const placed = personal ? rounds.filter(Boolean) : rounds;
    const available = campaign ? nextCampaign() : nextLevel;
    const completed = (stage, index) => campaign ? index < available && Boolean(campaignRatings[index]) :
      personal ? Boolean(stage?.stars) : solved.has(index);
    const cleared = rounds.reduce((sum, stage, offset) => sum + Number(completed(stage, first + offset)), 0);
    const route = [[47,72],[50,63],[34,57],[42,51],[61,49],[72,44],[58,41],[40,36],[53,31],[62,25]];
    const markerRoute = backdrop ? campaign ? campaignRoute : portraitRoute : route;
    const buttons = rounds.map((stage, offset) => {
      const index = first + offset;
      const state = completed(stage, index) ? 'cleared' :
        personal ? stage ? 'open' : 'empty' : index === available ? 'open' : 'locked';
      return roundButton(personal ? stage?.level : stage, index, markerRoute[offset], state, personal ? stage : null);
    }).join('');
    const dotCount = Math.min(4, pageCount);
    const dotStart = Math.min(Math.max(0, page - 1), pageCount - dotCount);
    const dots = Array.from({ length: dotCount }, (_, offset) => {
      const target = dotStart + offset;
      return '<button class="reference-dot" data-island="' + target + '" aria-label="' + t('island') + ' ' +
        (target + 1) + '"' + (target === page ? ' aria-current="page"' : '') + '></button>';
    }).join('');
    const switcher = '<nav class="home-map-switch" aria-label="' + t('home') + '">' +
      mapControl('home-map-toggle', personal ? 'originalIslands' : 'myIslands', 'island', Boolean(personal)) +
      mapControl('home-gallery', personal ? 'myGallery' : campaign ? 'originalGallery' : 'challengeGallery', 'grid') +
      mapControl('home-challenges', 'challenges', 'trophy', !campaign && !personal, true) + '</nav>' +
      '<button type="button" id="map-title" class="map-title-link" aria-label="' + t('titleScreen') + '" title="' +
      t('titleScreen') + '">' + icon('house') + '</button>';
    const title = personal ? t('islandTab') + ' ' + (page + 1) : campaign ? campaignIslandTitle(page) : challengeIslandTitle(page);
    document.documentElement.classList.toggle('reference-home', Boolean(backdrop));
    if (backdrop) app.innerHTML = '<section class="reference-map' + (campaign ? ' campaign-map' : '') +
      '" id="island-stage" aria-label="' + (campaign ? campaignIslandTitle(page) : t(personal ? 'myIslands' : 'challengeIsland')) + '">' +
      '<img class="reference-backdrop" src="' + backdrop + '" alt="" draggable="false">' +
      (backdrop.startsWith('blob:') ? '' :
        '<img class="reference-foreground" src="' + backdrop + '" alt="" draggable="false">') +
      '<button class="reference-hotspot reference-settings" id="home-art-settings" aria-label="' + t('settings') + '"></button>' +
      '<button class="reference-hotspot reference-logo" id="home-logo" aria-label="Pixel Eaters"></button>' +
      '<span class="reference-progress" aria-label="' + t('completed') + '"><b dir="ltr">' +
      cleared + '/' + placed.length + '</b></span><h1 class="reference-title">' + title + '</h1>' +
      switcher + buttons + '<button class="reference-hotspot reference-prev" id="island-prev" aria-label="' + t('previousIsland') + '"' +
      (page === 0 ? ' disabled' : '') + '></button><button class="reference-hotspot reference-next" id="island-next" aria-label="' +
      t('nextIsland') + '"' + (atEnd ? ' disabled' : '') + '></button>' +
      '<div class="reference-dots" dir="ltr">' + dots + '</div></section>';
    else app.innerHTML = '<section class="screen island-screen">' + switcher + '<div class="island-heading"><img src="assets/interface/island-mascot.webp" alt="">' +
      '<div class="island-title"><h1>' + title + '</h1><span dir="ltr">' +
      (first + 1) + '–' + (first + rounds.length) + '</span></div></div>' +
      '<div class="island-content"><div class="island-stage" id="island-stage"><div class="island-art" style="--enter:' + (direction * 32) +
      'px"><img src="assets/interface/home-island.png" alt="" draggable="false">' + buttons + '</div>' +
      '<div class="island-arrows" dir="ltr"><button id="island-prev" class="icon-button" aria-label="' + t('previousIsland') + '"' +
      (page === 0 ? ' disabled' : '') + '>' + icon('back') + '</button><button id="island-next" class="icon-button" aria-label="' +
      t('nextIsland') + '"' + (atEnd ? ' disabled' : '') + '>' + icon('back') + '</button></div></div>' +
      '<aside class="island-summary"><div class="island-progress">' + icon('star') + '<span>' + t('completed') + '</span><strong dir="ltr">' +
      cleared + ' / ' + placed.length + '</strong></div><button class="primary" id="play-now">' + icon('play') +
      t('play') + '</button></aside></div>' +
      '<div class="island-pagination"><label for="island-number">' + t('islandNumber') +
      '</label><input id="island-number" type="number" min="1" max="' + pageCount + '" value="' + (page + 1) + '">' +
      (customMap ? '' : '<span dir="ltr">/ ' + pageCount + '</span>') + '</div></section>';

    if (backdrop) {
      click('home-art-settings', openSettings);
      click('home-logo', tapHomeLogo);
      app.querySelectorAll('[data-island]').forEach(button => {
        button.onclick = () => {
          const target = Number(button.dataset.island);
          moveIsland(target);
          app.querySelector('.reference-dot[aria-current="page"]').focus({ preventScroll: true });
        };
      });
    }
    else {
      document.getElementById('play-now').disabled = personal ? !placed.length :
        available === (campaign ? campaignLevels.length : levels.length);
      click('play-now', () => personal ? start(-1, false, placed[0]?.id) : start(available, false, null, campaign));
    }
    click('map-title', () => {
      navigate('title');
      document.getElementById('title-play').focus({ preventScroll: true });
    });
    click('home-gallery', () => navigate(personal ? 'my-levels' : campaign ? 'campaign-gallery' : 'levels'));
    click('home-challenges', () => {
      campaignMap = !campaign && !customMap;
      customMap = false;
      home();
      document.getElementById('home-challenges').focus({ preventScroll: true });
    });
    click('home-map-toggle', () => {
      showCustomMap(!customMap);
      document.getElementById('home-map-toggle').focus({ preventScroll: true });
    });
    click('island-prev', () => moveIsland(page - 1, 'island-prev'));
    click('island-next', () => moveIsland(page + 1, 'island-next'));
    const pageNumber = document.getElementById('island-number');
    if (pageNumber) pageNumber.onchange = event => moveIsland(Number(event.target.value) - 1, 'island-number');
    const map = document.getElementById('island-stage');
    let touch;
    map.addEventListener('touchstart', event => { touch = event.changedTouches[0]; }, { passive: true });
    map.addEventListener('touchend', event => {
      const end = event.changedTouches[0];
      if (touch && Math.abs(end.clientX - touch.clientX) > 48 &&
          Math.abs(end.clientY - touch.clientY) < 42) moveIsland(page + Math.sign(touch.clientX - end.clientX));
      touch = null;
    }, { passive: true });
  }

  function moveIsland(offset, focus) {
    const lastPage = mapPageCount() - 1;
    const target = Math.max(0, Math.min(lastPage, Math.trunc(offset) || 0));
    const direction = Math.sign(target - mapPage());
    if (direction) audio.play('navigate');
    if (campaignMap) campaignIslandPage = target;
    else if (customMap) customIslandPage = target;
    else islandPage = target;
    home(direction);
    if (focus) {
      const control = document.getElementById(focus);
      (control.disabled ? document.getElementById('island-number') || document.getElementById('home-art-settings') :
        control).focus({ preventScroll: true });
    }
  }

  function customCards(entries) {
    return entries.map(entry => '<article class="custom-card"><button class="level-card" data-custom-id="' + entry.id +
      '"><span class="level-art" style="--art-accent:' + entry.level.colors[0] + '"><span class="art-grid"></span>' +
      '<img src="' + image(entry.level) + '" loading="lazy" alt="">' +
      (entry.stars ? starRating(entry.stars, 'card-stars') : '') + '</span><span class="card-meta"><span><strong>' +
      escapeHTML(entry.name) + '</strong><small>' + (entry.slot === undefined ? t('unassigned') : slotLabel(entry.slot)) +
      '</small></span>' + grade(entry.level) + '</span></button><div class="custom-card-actions"><button class="secondary" data-place-id="' +
      entry.id + '">' + t('placeLevel') + '</button>' +
      (entry.level.extractionVersion !== window.PixelCustomLevel.extractionVersion && entry.original ?
        '<button class="secondary" data-refresh-id="' + entry.id + '">' + t('refreshPalette') + '</button>' : '') +
      '</div></article>').join('');
  }

  function showCustomMap(enabled) {
    campaignMap = !enabled;
    customMap = enabled;
    navigate('home');
  }

  function openRoundPlacement(entry) {
    const assigned = entry.slot !== undefined;
    showDialog('placement', '<div class="dialog-head"><h2>' + t('placeLevel') +
      '</h2><button id="close-placement" class="icon-button" aria-label="' + t('close') + '">' + icon('close') +
      '</button></div><form class="custom-level-form"><strong>' + escapeHTML(entry.name) + '</strong><label>' + t('mapLevel') +
      '<input type="number" dir="ltr" name="mapLevel" min="1" max="' + (lastPersonalPage + 1) + '" step="1" value="' +
      (assigned ? Math.floor(entry.slot / 10) + 1 : 1) + '" required></label><label>' + t('mapRound') +
      '<input type="number" dir="ltr" name="mapRound" min="1" max="10" step="1" value="' +
      (assigned ? entry.slot % 10 + 1 : 1) + '" required></label><p class="custom-level-status" role="status"></p>' +
      '<button class="primary" type="submit">' + t('save') + '</button>' +
      (assigned ? '<button id="remove-placement" type="button" class="secondary">' + t('unplaceLevel') + '</button>' : '') + '</form>');
    click('close-placement', closeDialog);
    const form = dialog.querySelector('form');
    const status = form.querySelector('[role=status]');
    async function place(slot) {
      const buttons = [...form.querySelectorAll('button')];
      if (buttons[0].disabled) return;
      buttons.forEach(button => { button.disabled = true; });
      try {
        const updated = await customStore.place(entry.id, slot);
        customLevels.set(entry.id, updated);
        if (slot !== undefined) customIslandPage = Math.floor(slot / 10);
        if (!form.isConnected || modal !== 'placement') return;
        closeDialog();
        library();
      } catch (error) {
        status.textContent = t(error?.name === 'ConstraintError' ? 'slotTaken' : 'saveCustomError');
        buttons.forEach(button => { button.disabled = false; });
      }
    }
    form.onsubmit = event => {
      event.preventDefault();
      if (form.reportValidity()) void place((form.elements.mapLevel.valueAsNumber - 1) * 10 + form.elements.mapRound.valueAsNumber - 1);
    };
    if (assigned) click('remove-placement', () => place(undefined));
  }

  function library() {
    const personal = screen === 'my-levels';
    const campaign = screen === 'campaign-gallery';
    const state = personal ? myLibraryState : campaign ? campaignLibraryState : libraryState;
    const collection = () => personal ? [...customLevels.values()].sort((a, b) => a.createdAt - b.createdAt) :
      campaign ? campaignLevels : levels;
    const orders = ['numberUp', 'numberDown', 'gradeUp', 'gradeDown'];
    const ranges = Array.from({ length: 10 }, (_, i) => (i * 10 + 1) + '–' + (i * 10 + 10));
    app.innerHTML = '<section class="screen library"><div class="album-hero" aria-hidden="true"><img src="assets/interface/island-mascot.webp" alt=""></div><div class="library-top"><div class="library-title"><h1>' +
      t(personal ? 'myGallery' : campaign ? 'originalGallery' : 'challengeGallery') + '</h1><p id="results-count"></p></div><div class="gallery-actions">' +
      (personal ? '<button id="create-level" class="primary">' + icon('pixel') + '<span>' + t('createStage') + '</span></button>' : '') +
      '<button id="random" class="icon-button" aria-label="' + t('random') + '" title="' + t('random') + '">' + icon('shuffle') +
      '</button></div></div>' + (personal ? myLevelTabs() : '') + '<div class="filter-shell"><div class="search-row">' + icon('pick') +
      '<input id="level-search" type="search" placeholder="' + t('searchCustom') + '" aria-label="' + t('searchCustom') +
      '"><button id="filter-toggle" class="secondary" aria-controls="catalog-filters">' + icon('filter') + t('filters') +
      '</button></div><div class="filters" id="catalog-filters">' +
      '<select id="category" aria-label="' + t('category') + '"><option value="">' + t('category') + '</option>' +
      (personal ? ['assignedOnly', 'unassigned'] : categories).map(key => '<option value="' + key + '">' + t(key) + '</option>').join('') + '</select>' +
      '<select id="difficulty" aria-label="' + t('difficulty') + '"><option value="">' + t('allGrades') + '</option><optgroup label="' +
      t('bands') + '">' + ranges.map((range, i) => '<option value="range-' + i + '">' + range + '</option>').join('') +
      '</optgroup><optgroup label="' + t('exactGrades') + '">' + Array.from({ length: 100 }, (_, i) =>
        '<option value="' + (i + 1) + '">' + (i + 1) + '</option>').join('') + '</optgroup></select>' +
      '<select id="order" aria-label="' + t('order') + '">' + orders.map(key => '<option value="' + key + '">' + t(key) +
      '</option>').join('') + '</select></div></div><p class="spread-title" id="spread-title" hidden></p><div class="album-spread" tabindex="0" role="region" aria-label="' + t('stages') + '"><div class="cards catalog-cards" id="level-cards"></div></div>' +
      '<div class="pagination" id="pagination"><button id="prev-page" class="icon-button" aria-label="' + t('previousPage') + '">' +
      icon('back') + '</button><label><span>' + t('page') + '</span><input id="page-number" type="number" inputmode="numeric" min="1" aria-label="' +
      t('page') + '"><b id="page-total" dir="ltr"></b></label><button id="next-page" class="icon-button" aria-label="' +
      t('nextPage') + '">' + icon('back') + '</button></div></section>';
    const controls = { query: document.getElementById('level-search'), category: document.getElementById('category'),
      difficulty: document.getElementById('difficulty'), order: document.getElementById('order') };
    const filterToggle = document.getElementById('filter-toggle');
    const randomButton = document.getElementById('random');
    if (personal) {
      click('create-level', () => openCustomLevel());
      click('my-island', () => showCustomMap(true));
    }

    const playable = index => personal || allStages || (campaign ? index <= nextCampaign() : canPlay(index));

    function setExpanded() {
      filterToggle.setAttribute('aria-expanded', state.expanded);
      document.getElementById('catalog-filters').classList.toggle('expanded', state.expanded);
    }

    function matches(items) {
      const query = state.query.trim().replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) % 16))
        .replace(/^0+(?=\d)/, '');
      const filter = state.difficulty;
      const entries = items.flatMap((item, index) => {
        const level = personal ? item.level : item;
        const matchesGrade = !filter || (filter.startsWith('range-')
          ? Math.floor((level.difficulty - 1) / 10) === Number(filter.slice(6))
          : level.difficulty === Number(filter));
        const name = personal ? item.name : campaign ? campaignName(index) : challengeName(index);
        const matchesSearch = !query || String(index + 1) === query ||
          name.toLocaleLowerCase().includes(query.toLocaleLowerCase());
        const category = personal ? (item.slot === undefined ? 'unassigned' : 'assignedOnly') : level.category;
        return matchesSearch && matchesGrade && (!state.category || category === state.category) ? [index] : [];
      });
      if (state.order.startsWith('grade')) {
        const difficultyOf = index => personal ? items[index].level.difficulty : items[index].difficulty;
        entries.sort((a, b) => difficultyOf(a) - difficultyOf(b) || a - b);
      }
      if (state.order.endsWith('Down')) entries.reverse();
      return entries;
    }

    function update() {
      const items = collection();
      const entries = matches(items);
      const playableCount = entries.filter(playable).length;
      randomButton.disabled = !playableCount;
      const size = 5;
      const total = Math.max(1, Math.ceil(entries.length / size));
      state.page = Math.max(0, Math.min(total - 1, state.page));
      const offset = state.page * size;
      html('results-count', '<bdi>' + (personal ? entries.length + ' / ' + items.length : playableCount + ' / ' + entries.length) +
        '</bdi> ' + t(personal ? 'stages' : 'availableStages'));
      const visible = entries.slice(offset, offset + size);
      const spreadTitle = document.getElementById('spread-title');
      const island = Math.floor(visible[0] / 10);
      spreadTitle.hidden = personal || !visible.length || !visible.every(index => Math.floor(index / 10) === island);
      spreadTitle.textContent = spreadTitle.hidden ? '' : campaign ? campaignIslandTitle(island) : challengeIslandTitle(island);
      html('level-cards', entries.length ? (personal ? customCards(visible.map(index => items[index])) : cards(visible, campaign)) :
        '<p class="empty-results">' + t(personal && !items.length ? 'noCustom' : 'noResults') + '</p>');
      const pageInput = document.getElementById('page-number');
      pageInput.value = state.page + 1;
      pageInput.max = total;
      html('page-total', '/ ' + total);
      document.getElementById('pagination').hidden = total <= 1;
      document.getElementById('prev-page').disabled = state.page === 0;
      document.getElementById('next-page').disabled = state.page >= total - 1;
    }

    for (const [key, control] of Object.entries(controls)) {
      control.value = state[key];
      control[key === 'query' ? 'oninput' : 'onchange'] = () => {
        state[key] = control.value;
        state.page = 0;
        update();
      };
    }
    filterToggle.onclick = () => { state.expanded = !state.expanded; setExpanded(); update(); };
    const spread = app.querySelector('.album-spread');
    function turnPage(delta) {
      const max = Number(document.getElementById('page-number').max) - 1;
      const next = Math.max(0, Math.min(max, state.page + delta));
      if (next === state.page) return;
      state.page = next;
      update();
      if (settings.effects) spread.animate([{ opacity: .6, transform: 'translateX(' +
        (delta * (settings.language === 'ar' ? -12 : 12)) + 'px)' }, { opacity: 1, transform: 'none' }], { duration: 160 });
    }
    click('prev-page', () => turnPage(-1));
    click('next-page', () => turnPage(1));
    let startPoint;
    let suppressClick = false;
    spread.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      event.target.setPointerCapture(event.pointerId);
      startPoint = { id: event.pointerId, x: event.clientX, y: event.clientY };
      suppressClick = false;
    });
    spread.addEventListener('pointercancel', () => { startPoint = null; });
    spread.addEventListener('pointerup', event => {
      if (!startPoint || event.pointerId !== startPoint.id) return;
      const dx = event.clientX - startPoint.x;
      const dy = event.clientY - startPoint.y;
      startPoint = null;
      suppressClick = Math.max(Math.abs(dx), Math.abs(dy)) > 14;
      if (Math.abs(dx) < 42 || Math.abs(dx) < Math.abs(dy) * 1.35) return;
      turnPage(Math.sign(dx) * (settings.language === 'ar' ? 1 : -1));
    });
    spread.addEventListener('click', event => {
      if (suppressClick) { event.preventDefault(); event.stopPropagation(); suppressClick = false; }
    }, true);
    spread.addEventListener('keydown', event => {
      if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      turnPage((event.key === 'ArrowLeft' ? 1 : -1) * (settings.language === 'ar' ? 1 : -1));
      spread.focus({ preventScroll: true });
    });
    document.getElementById('page-number').onchange = event => {
      state.page = Math.trunc(Number(event.target.value) || 1) - 1;
      update();
    };
    click('random', () => {
      const items = collection();
      const pool = matches(items).filter(playable);
      if (!pool.length) return;
      const index = pool[Math.floor(Math.random() * pool.length)];
      if (personal) start(-1, true, items[index].id);
      else start(index);
    });
    libraryResize = update;
    setExpanded();
    update();
  }

  function openCustomLevel(slot) {
    const { imageSize: side, detailedSizes } = window.PixelCustomLevel;
    showDialog('custom-level', '<h2>' + t(slot === undefined ? 'createStage' : 'createRound') + '</h2>' +
      '<button id="close-custom" class="settings-hotspot home-settings-close" aria-label="' + t('close') + '"></button>' +
      '<form id="round-form" class="art-dialog-body round-form">' +
      (slot === undefined ? '' : '<strong class="round-destination">' + slotLabel(slot) + '</strong>') +
      '<div class="image-choice"><label class="image-picker" title="' + t('selectImage') + '">' + icon('image') +
      '<img id="image-preview" alt="" hidden><input type="file" name="picture" accept="image/png,image/jpeg,image/webp" required aria-label="' +
      t('selectImage') + '" aria-describedby="image-size"></label><span id="image-name">' + t('selectImage') + '</span>' +
      '<small id="image-size">' + t('pictureSize').replace('{size}', '<bdi>' + side + ' × ' + side + '</bdi>') + '</small></div>' +
      '<div class="round-fields"><label>' + t('stageName') + '<input type="text" name="stageName" maxlength="60"></label>' +
      '<label>' + t('targetDifficulty') + '<input type="number" dir="ltr" name="difficulty" min="1" max="100" step="1" value="25" required></label></div>' +
      '<label class="round-detail">' + t('pixelDetail') + '<select name="pixelDetail"><option value="standard">' + t('standardDetail') +
      '</option>' + detailedSizes.map(size =>
        '<option value="' + size + '">' + t('detailSize').replace('{size}', size) + '</option>').join('') + '</select></label>' +
      '<small>' + t('difficultyEstimate') + '</small><p class="custom-level-status" role="status"></p></form>' +
      '<button id="reset-custom" class="settings-hotspot home-settings-reset" type="reset" form="round-form" aria-label="' +
      t('reset') + '"></button><button id="save-custom" class="settings-hotspot home-settings-save" type="submit" form="round-form" aria-label="' +
      t('save') + '"></button>');
    click('close-custom', closeDialog);
    const form = dialog.querySelector('form');
    const status = form.querySelector('[role=status]');
    const submit = document.getElementById('save-custom');
    const reset = document.getElementById('reset-custom');
    const preview = document.getElementById('image-preview');
    const filename = document.getElementById('image-name');
    let previewURL;
    function showFile(file) {
      if (previewURL) URL.revokeObjectURL(previewURL);
      previewURL = file ? URL.createObjectURL(file) : null;
      if (previewURL) preview.src = previewURL;
      else preview.removeAttribute('src');
      preview.hidden = !previewURL;
      filename.textContent = file?.name || t('selectImage');
    }
    form.elements.picture.onchange = () => showFile(form.elements.picture.files[0]);
    form.onreset = () => {
      showFile();
      status.textContent = '';
    };
    dialog.addEventListener('close', () => {
      if (previewURL) URL.revokeObjectURL(previewURL);
    }, { once: true });
    form.onsubmit = async event => {
      event.preventDefault();
      if (submit.disabled || !form.reportValidity()) return;
      submit.disabled = reset.disabled = true;
      status.textContent = t('creating');
      const { picture, stageName, difficulty, pixelDetail } = form.elements;
      const file = picture.files[0];
      const name = stageName.value.trim() || file.name.replace(/\.[^.]+$/, '').slice(0, 60) || t('customLevel');
      try {
        const created = await window.PixelCustomLevel.create(file, difficulty.valueAsNumber, pixelDetail.value);
        if (!form.isConnected || !dialog.open || modal !== 'custom-level') return;
        const entry = {
          id: crypto.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2),
          createdAt: Date.now(),
          name,
          level: created, original: file, stars: 0, ...(slot === undefined ? {} : { slot }),
        };
        try {
          await customStore.add(entry);
        } catch (error) {
          status.textContent = t(error?.name === 'ConstraintError' ? 'slotTaken' : 'saveCustomError');
          submit.disabled = reset.disabled = false;
          return;
        }
        customLevels.set(entry.id, entry);
        if (!form.isConnected || !dialog.open || modal !== 'custom-level') return;
        if (slot === undefined) {
          Object.assign(myLibraryState, { query: '', category: '', difficulty: '', order: 'numberDown', page: 0 });
        }
        navigate(slot === undefined ? 'my-levels' : 'home');
      } catch {
        status.textContent = t('customImageError');
        submit.disabled = reset.disabled = false;
      }
    };
  }

  let libraryResize = null;
  window.addEventListener('resize', () => {
    if (isLibrary()) libraryResize?.();
  });

  function renderScreen() {
    libraryResize = null;
    if (screen === 'title') titleScreen();
    else if (screen === 'home') home();
    else library();
  }

  function navigate(target, unlocked = false) {
    closeDialog();
    audio.setPlaying(false);
    if (target !== screen) audio.play('navigate');
    document.getElementById('toast').textContent = '';
    current?.destroy();
    current = null;
    screen = target;
    allStages = isOfficialGallery(target) && unlocked;
    document.documentElement.classList.remove('reference-home');
    header();
    renderScreen();
    window.scrollTo(0, 0);
  }

  function start(index, gallery = (isOfficialGallery(screen) && allStages) || Boolean(current?.gallery),
    customId = current?.entry?.id, campaign = screen === 'campaign-gallery' || Boolean(current?.campaign)) {
    const entry = index === -1 ? customLevels.get(customId) : null;
    const catalog = campaign ? campaignLevels : levels;
    if (index === -1 ? !entry : !Number.isInteger(index) || !catalog[index] ||
        (!gallery && (campaign ? index > nextCampaign() : !canPlay(index)))) return;
    closeDialog();
    audio.setPlaying(true);
    audio.play('navigate');
    document.getElementById('toast').textContent = '';
    current?.destroy();
    screen = 'play';
    document.documentElement.classList.remove('reference-home');
    if (index >= 0 && !gallery) {
      if (campaign) campaignIslandPage = Math.floor(index / 10);
      else islandPage = Math.floor(index / 10);
    }
    header();
    current = new Game(index, gallery, entry, campaign);
    current.mount();
    window.scrollTo(0, 0);
  }

  async function refreshPalette(button) {
    const entry = customLevels.get(button.dataset.refreshId);
    if (!entry?.original || button.disabled) return;
    button.disabled = true;
    button.textContent = t('creating');
    try {
      const { w, h, pixelDetail, targetDifficulty, difficulty } = entry.level;
      const detail = pixelDetail ?? Math.max(w, h) - 4;
      const level = await window.PixelCustomLevel.create(entry.original, targetDifficulty ?? difficulty, detail);
      const updated = await customStore.replacePuzzle(entry.id, level);
      customLevels.set(entry.id, updated);
      if (screen === 'my-levels') libraryResize?.();
    } catch {
      announce('saveCustomError');
      button.disabled = false;
      button.textContent = t('refreshPalette');
    }
  }

  app.addEventListener('click', event => {
    const emptyRound = event.target.closest('[data-create-round]');
    if (emptyRound) {
      openCustomLevel(Number(emptyRound.dataset.createRound));
      return;
    }
    const refresh = event.target.closest('[data-refresh-id]');
    if (refresh) {
      void refreshPalette(refresh);
      return;
    }
    const placement = event.target.closest('[data-place-id]');
    if (placement) {
      const entry = customLevels.get(placement.dataset.placeId);
      if (entry) openRoundPlacement(entry);
      return;
    }
    const custom = event.target.closest('[data-custom-id]');
    if (custom) {
      start(-1, !custom.hasAttribute('data-map-round'), custom.dataset.customId);
      return;
    }
    const campaign = event.target.closest('[data-campaign]');
    if (campaign && !campaign.disabled) {
      start(Number(campaign.dataset.campaign), screen === 'campaign-gallery' && allStages, null, true);
      return;
    }
    const button = event.target.closest('[data-level]');
    if (button && !button.disabled) start(Number(button.dataset.level));
  });

  const gameDialogs = ['pause', 'settings', 'advanced-settings', 'loss', 'win'];

  function showDialog(kind, content) {
    modal = kind;
    dialog.dataset.kind = kind;
    if (gameDialogs.includes(kind)) current?.pause();
    dialog.innerHTML = content;
    dialog.querySelector('h2').id = 'dialog-title';
    dialog.setAttribute('aria-labelledby', 'dialog-title');
    if (!dialog.open) {
      dialog.showModal();
      if (kind === 'settings' || kind === 'pause') audio.play('open');
    }
    audio.setPlaying(false);
  }

  function closeDialog() {
    const titleSettings = dialog.open && screen === 'title' && (modal === 'settings' || modal === 'advanced-settings');
    const wasPaused = gameDialogs.includes(modal);
    modal = '';
    if (dialog.open) dialog.close();
    if (titleSettings) document.getElementById('title-settings')?.focus({ preventScroll: true });
    if (wasPaused) {
      current?.resume();
      audio.play('close');
    }
    if (current && !current.finished && !current.failed) audio.setPlaying(true);
  }

  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    if (modal === 'win') navigate('home');
    else if (modal === 'loss') return;
    else if (modal === 'advanced-settings') openArtworkSettings();
    else closeDialog();
  });

  const islandMascot = '<div class="dialog-mascot">' + panel('mascot') + '</div>';

  const hotspot = (id, label) => '<button id="' + id + '" class="settings-hotspot" aria-label="' + t(label) + '"></button>';

  function openPause() {
    if (!current || current.finished || current.failed) return;
    showDialog('pause', '<h2>' + t('pause') + '</h2>' +
      hotspot('close-pause', 'close') + hotspot('pause-map', 'exitMap') +
      hotspot('pause-restart', 'restart') + hotspot('resume', 'resume'));
    click('resume', closeDialog);
    click('close-pause', closeDialog);
    click('pause-restart', () => start(current.index));
    click('pause-map', () => navigate('home'));
  }

  function settingOptions(key, values) {
    return values.map(value => '<option value="' + value + '"' +
      (settings[key] === value ? ' selected' : '') + '>' + t(value) + '</option>').join('');
  }

  function settingsRow(label, symbol, control) {
    return '<label class="art-settings-row"><i class="art-setting-icon">' + icon(symbol) +
      '</i><span class="art-setting-name">' + t(label) + '</span>' + control + '</label>';
  }

  function openArtworkSettings() {
    const toggles = [['sound', 'soundEffects', 'speaker'], ['music', 'music', 'music'], ['vibration', 'vibration', 'vibration']];
    showDialog('settings', '<h2>' + t('settings') + '</h2>' +
      '<button id="close-settings" class="settings-hotspot home-settings-close" aria-label="' + t('close') + '"></button>' +
      '<button id="advanced-settings" class="settings-hotspot home-settings-advanced" aria-label="' + t('advancedSettings') + '"></button>' +
      '<div class="art-dialog-body settings-rows">' +
      settingsRow('lang', 'globe', '<select data-setting="language">' + settingOptions('language', ['ar', 'en']) + '</select>') +
      settingsRow('theme', 'sun', '<select data-setting="theme">' + settingOptions('theme', ['light','dark']) + '</select>') +
      settingsRow('shape', 'shapes', '<select data-setting="shape">' + settingOptions('shape', shapes) + '</select>') +
      toggles.map(([key, label, symbol]) => settingsRow(label, symbol,
        '<input class="option-toggle" type="checkbox" role="switch" data-setting="' + key +
        '"' + (settings[key] ? ' checked' : '') + '>')).join('') +
      settingsRow('volume', 'speaker', '<span class="setting-range"><input id="volume" type="range" min="0" max="100" value="' +
        settings.volume + '" style="--volume:' + settings.volume + '%" dir="ltr">' +
        '<output id="volume-value" for="volume" dir="ltr" aria-hidden="true">' + settings.volume + '%</output></span>') +
      '</div>' +
      '<button id="settings-done" class="settings-hotspot home-settings-save" aria-label="' + t('save') +
      '"></button><button id="settings-reset" class="settings-hotspot home-settings-reset" aria-label="' + t('reset') + '"></button>');
    click('close-settings', closeDialog);
    click('settings-done', closeDialog);
    click('advanced-settings', () => openAdvancedSettings());
    click('settings-reset', () => {
      Object.assign(settings, defaultSettings);
      saveLocal(themeKey, settings.theme);
      saveLocal(shapeKey, settings.shape);
      audio.configure(settings);
      header();
      if (current) {
        current.relabel();
        current.dirty = true;
      } else renderScreen();
      openArtworkSettings();
      document.getElementById('settings-reset').focus();
    });
    const volume = document.getElementById('volume');
    volume.oninput = () => {
      settings.volume = Number(volume.value);
      volume.style.setProperty('--volume', settings.volume + '%');
      audio.configure({ volume: settings.volume });
      html('volume-value', settings.volume + '%');
    };
    volume.onchange = () => { void audio.unlock().then(ready => { if (ready) audio.play('tap'); }); };
    dialog.querySelectorAll('[data-setting]').forEach(control => {
      control.onchange = () => {
        const key = control.dataset.setting;
        const value = control.type === 'checkbox' ? (control.checked ? 'on' : 'off') : control.value;
        updateSetting(key, value);
        if (key === 'vibration' && settings.vibration) navigator.vibrate?.(24);
        if (key === 'language') {
          openArtworkSettings();
          dialog.querySelector('[data-setting=language]').focus();
        }
      };
    });
  }

  function openSettings() {
    openArtworkSettings();
  }

  function openAdvancedSettings() {
    const options = (key, keys, label = key) => {
      const selected = settings[key];
      if (typeof selected === 'boolean') return '<label class="option"><span>' + t(label) +
        '</span><input class="option-toggle" type="checkbox" role="switch" data-setting="' + key + '"' +
        (selected ? ' checked' : '') + '></label>';
      return '<label class="option"><span>' + t(label) + '</span><select data-setting="' + key + '">' +
        keys.map(value => '<option value="' + value + '"' + (selected === value ? ' selected' : '') + '>' + t(value) + '</option>').join('') +
        '</select></label>';
    };
    showDialog('advanced-settings', '<h2>' + t('advancedSettings') + '</h2>' +
      '<button id="close-settings" class="settings-hotspot home-settings-close" aria-label="' + t('close') +
      '"></button><div class="advanced-options">' +
      options('speed', ['normal', 'fast']) + options('effects', ['on', 'off']) +
      (screen === 'home' ? '<div class="map-art-inputs">' + [['backdrop', 'mapArtwork'], ['sheet', 'roundArtwork']]
        .map(([key, label]) => '<label>' + t(label) + '<input type="file" accept="image/png,image/jpeg,image/webp" data-map-art="' +
          key + '"></label>').join('') + '</div>' : '') + '</div>' +
      '<button id="settings-done" class="settings-hotspot home-settings-save" aria-label="' + t('done') +
      '"></button><button id="settings-back" class="settings-hotspot home-settings-reset" aria-label="' + t('close') + '"></button>');
    dialog.querySelectorAll('[data-map-art]').forEach(control => {
      control.onchange = async () => {
        const file = control.files[0];
        if (!file) return;
        const url = URL.createObjectURL(file);
        const image = new Image();
        image.src = url;
        try {
          await image.decode();
        } catch {
          URL.revokeObjectURL(url);
          announce('invalidArtwork');
          return;
        }
        const key = control.dataset.mapArt;
        if (mapArt[key]?.startsWith('blob:')) URL.revokeObjectURL(mapArt[key]);
        mapArt[key] = url;
        if (screen === 'home') home();
      };
    });
    for (const id of ['close-settings', 'settings-done', 'settings-back']) click(id, openArtworkSettings);
    dialog.querySelectorAll('[data-setting]').forEach(control => {
      control.onchange = () => updateSetting(control.dataset.setting,
        control.type === 'checkbox' ? (control.checked ? 'on' : 'off') : control.value);
    });
  }

  function updateSetting(key, value) {
    settings[key] = value === 'on' ? true : value === 'off' ? false : value;
    if (key === 'theme') saveLocal(themeKey, settings.theme);
    if (key === 'shape') saveLocal(shapeKey, settings.shape);
    if (key === 'vibration') return;
    if (key === 'sound' || key === 'music') {
      audio.configure({ [key]: settings[key] });
      if (settings[key]) void audio.unlock().then(ready => { if (ready) audio.play('tap'); });
      current?.refreshSoundControl();
      return;
    }
    audio.play('tap');
    header();
    if (current) {
      if (key === 'language') current.relabel();
      if (key === 'shape' || key === 'theme') current.dirty = true;
      if (key === 'effects' && !settings.effects) current.renderer.clear();
    } else renderScreen();
  }

  let logoTaps = [];
  function tapHomeLogo() {
    const now = performance.now();
    logoTaps = logoTaps.filter(timestamp => now - timestamp <= 10000);
    logoTaps.push(now);
    if (logoTaps.length < 10) return;
    logoTaps = [];
    if (screen === 'title') {
      campaignMap = true;
      customMap = false;
    }
    navigate(campaignMap ? 'campaign-gallery' : 'levels', true);
  }

  document.addEventListener('click', event => {
    if (!event.target.closest('#title-logo, #home-logo, #brand')) logoTaps = [];
  }, { capture: true });
  click('brand', () => screen === 'home' ? tapHomeLogo() : navigate('title'));
  click('settings', openSettings);
  click('language', () => updateSetting('language', settings.language === 'ar' ? 'en' : 'ar'));
  document.addEventListener('keydown', event => {
    if (dialog.open || event.repeat || event.ctrlKey || event.metaKey || event.altKey ||
        event.target.matches?.('input, select, textarea')) return;
    if (screen === 'home' && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault();
      moveIsland(mapPage() + (event.key === 'ArrowRight' ? 1 : -1));
    }
    if (!current) return;
    if (event.key === 'Escape' || event.key.toLowerCase() === 'p') {
      event.preventDefault();
      openPause();
    } else if (/^[1-4]$/.test(event.key)) {
      const lane = Number(event.key) - 1;
      const eater = current.queues[lane][0];
      if (eater) current.launch(lane, eater.id);
    }
  });

  class Game {
    constructor(index, gallery, entry, campaign) {
      this.index = index;
      this.gallery = gallery;
      this.entry = entry;
      this.custom = Boolean(entry);
      this.campaign = campaign;
      if (entry) entry.level = window.PixelCustomLevel.playable(entry.level);
      this.level = entry?.level || (campaign ? campaignLevels : levels)[index];
      this.strict = Boolean(this.level.strict);
      this.board = boardFor(this.level);
      this.total = this.board.left;
      let id = 0;
      this.queues = this.level.queues.map(queue => queue.map(([c, n]) => ({ c, n, id: ++id })));
      const witnessQueues = this.queues.map(queue => queue.slice());
      this.witness = this.level.solution.map(lane => witnessQueues[lane].shift().id);
      this.slots = Array(6).fill(null);
      this.unlocked = false;
      this.aids = this.strict ? {} : { ...aidLimits };
      this.moves = 0;
      this.mode = '';
      this.highlighted = null;
      this.finished = false;
      this.failed = false;
      this.dirty = true;
      this.milestone = 0;
      this.feedTime = 0;
      this.feedUpdatedAt = performance.now();
      this.boost = 1;
      this.boostUntil = 0;
    }

    get shape() {
      return settings.shape;
    }

    get speed() { return settings.speed === 'fast' ? .42 : 1; }
    get active() { return this.slots.filter(Boolean); }
    get launching() { return this.slots.some(eater => eater?.arrival); }
    get capacity() { return this.strict ? 1 : this.unlocked ? 6 : 5; }
    get title() {
      return this.entry?.name || (this.campaign ? (this.index + 1) + ' · ' + campaignName(this.index) : levelName(this.index) + ' · ' + challengeName(this.index));
    }

    mount() {
      app.innerHTML = colorFilters(this.level.colors) + '<section class="screen play-screen sky-play' + (this.strict ? ' strict-mode' : '') + '"><div class="play-head"><button id="back" class="icon-button"></button>' +
        '<h1 id="stage-title"></h1><span id="stage-grade">' + grade(this.level) + '</span>' +
        '<div class="progress-box"><div class="progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100">' +
        '<div class="progress-fill"></div><span class="progress-ticks" aria-hidden="true"><i></i><i></i><i></i></span></div><span class="percent"></span></div>' +
        '<button id="game-sound" class="icon-button"></button><button id="play-pause" class="icon-button"></button><button id="play-settings" class="icon-button"></button></div>' +
        '<div class="play-layout"><div class="game" style="--scene-accent:' + this.level.colors[0] + '"><div class="game-stage">' +
        '<div class="board"><canvas id="board" role="img"></canvas></div>' +
        '<div class="platforms">' + this.slots.map((_, index) => '<div class="platform-space"' + (this.strict && index ? ' hidden' : '') + '><div class="platform"></div><i class="dock-anchor" aria-hidden="true"></i><span class="sleep" aria-hidden="true">z<i>z</i></span></div>').join('') + '</div>' +
        '<div class="road" aria-hidden="true"></div><div class="lanes">' +
        this.queues.map((_, index) => '<div class="lane">' +
          '<div class="line"></div><div class="lane-footer"><kbd>' + (index + 1) + '</kbd><small class="lane-count"></small></div></div>').join('') +
        '</div><canvas id="effects" class="fx" aria-hidden="true"></canvas></div></div>' +
        '<aside class="play-side"><div class="mission"><div class="mission-art" style="--art-accent:' + this.level.colors[0] +
        '"><img src="' + image(this.level) + '" alt=""><span class="mission-category">' + t(this.level.category) + '</span></div>' +
        '<dl><div>' + panel('shuffle') + '<dt id="move-label"></dt><dd id="move-count"></dd></div><div>' + panel('pixels') + '<dt id="remaining-label"></dt><dd id="remaining-count"></dd></div></dl>' +
        '<div class="slot-meter">' + panel('stack') + '<span id="occupied-label"></span><div id="slot-pips" aria-hidden="true"></div><strong id="occupied-count" dir="ltr"></strong></div></div>' +
        '<div class="aid-panel"><h2 id="aid-heading"></h2><div class="aids"><div class="aid-buttons"></div>' +
        '<button id="feed-boost" class="aid" type="button" dir="ltr"><b aria-hidden="true">&gt;&gt;</b><small aria-hidden="true"></small></button></div>' +
        '<p id="guidance"></p></div></aside></div></section>';
      this.stage = app.querySelector('.game-stage');
      this.platforms = [...this.stage.querySelectorAll('.platform-space')];
      this.lanes = [...this.stage.querySelectorAll('.lane')];
      this.renderer = new PixelRenderer(this.stage);
      this.boostButton = document.getElementById('feed-boost');
      const head = app.querySelector('.play-head');
      this.observer = new ResizeObserver(() => {
        this.stage.style.setProperty('--board-top', (head.offsetTop + head.offsetHeight + 5) + 'px');
        this.dirty = this.geometryDirty = true;
      });
      this.observer.observe(this.stage);
      this.observer.observe(head);
      this.relabel();
      this.refreshSlots();
      this.progress();
      click('back', () => navigate('home'));
      click('play-pause', openPause);
      click('play-settings', openSettings);
      click('game-sound', () => updateSetting('sound', settings.sound ? 'off' : 'on'));
      this.boostButton.onclick = () => this.extendBoost();
      this.stage.querySelector('.lanes').onclick = event => {
        const button = event.target.closest('[data-eater]');
        if (button) this.launch(Number(button.dataset.lane), Number(button.dataset.eater));
      };
      app.querySelector('.aids').onclick = event => {
        const button = event.target.closest('[data-aid]');
        if (button) this.use(button.dataset.aid);
      };
      this.frame(performance.now());
    }

    updateFeedClock(now) {
      now = Math.max(now, this.feedUpdatedAt);
      const boostedTime = Math.max(0, Math.min(now, this.boostUntil) - this.feedUpdatedAt);
      this.feedTime += now - this.feedUpdatedAt + boostedTime * (this.boost - 1);
      this.feedUpdatedAt = now;
      if (now >= this.boostUntil) this.boost = 1;
    }

    extendBoost() {
      if (this.finished || this.failed || this.pausedAt != null) return;
      const now = performance.now();
      this.updateFeedClock(now);
      this.boost++;
      this.boostUntil = now + boostDuration;
      this.refreshBoost(now);
      audio.play('tap');
    }

    refreshBoost(now) {
      const active = this.boost > 1;
      const remaining = Math.max(0, Math.ceil((this.boostUntil - now) / 1000));
      const button = this.boostButton;
      const multiplier = active ? this.boost + '×' : '>>';
      const timer = active ? remaining + t('seconds') : '';
      if (button.firstElementChild.textContent !== multiplier) button.firstElementChild.textContent = multiplier;
      if (button.lastElementChild.textContent !== timer) button.lastElementChild.textContent = timer;
      const label = t('boost') + (active ? ' · ' + multiplier + ' · ' + timer : '');
      if (button.ariaLabel !== label) {
        button.ariaLabel = label;
        button.title = label;
        button.classList.toggle('boosting', active);
      }
    }

    relabel() {
      this.refreshBoost(this.pausedAt ?? performance.now());
      const title = document.getElementById('stage-title');
      title.textContent = title.title = this.title;
      html('stage-grade', '<span>' + t('difficulty') + '</span>' + grade(this.level));
      html('aid-heading', t(this.strict ? 'strict' : 'helpers'));
      html('move-label', t('moves'));
      html('remaining-label', t('remaining'));
      this.refreshSoundControl();
      this.stage.closest('.play-layout').querySelector('.mission-category').textContent = t(this.level.category);
      html('occupied-label', t('occupied'));
      this.stage.querySelector('#board').ariaLabel = this.title + ' · ' + t(this.level.category) + ' · ' + t('guidance');
      const back = document.getElementById('back');
      back.innerHTML = '<span class="play-wordmark" dir="ltr">Pixel<span>Eaters</span></span>' + icon('back');
      back.ariaLabel = t('home');
      back.lastElementChild.style.transform = settings.language === 'ar' ? 'scaleX(-1)' : '';
      html('play-pause', panel('pause'));
      document.getElementById('play-pause').ariaLabel = t('pause');
      html('play-settings', panel('gear'));
      document.getElementById('play-settings').ariaLabel = t('settings');
      this.refreshQueues();
      this.refreshAids();
    }

    refreshSoundControl() {
      const button = document.getElementById('game-sound');
      button.innerHTML = panel('speaker') + (settings.sound ? '' : '<i class="sound-slash" aria-hidden="true"></i>');
      button.ariaLabel = t(settings.sound ? 'unmuted' : 'muted');
      button.setAttribute('aria-pressed', String(!settings.sound));
    }

    pause() {
      if (this.pausedAt != null) return;
      this.pausedAt = performance.now();
      this.updateFeedClock(this.pausedAt);
      this.refreshBoost(this.pausedAt);
      this.pausedAnimations = this.stage.getAnimations({ subtree: true }).filter(animation => animation.playState === 'running');
      for (const animation of this.pausedAnimations) animation.pause();
    }

    resume() {
      if (this.pausedAt == null) return;
      const elapsed = performance.now() - this.pausedAt;
      this.pausedAt = null;
      this.feedUpdatedAt += elapsed;
      if (this.boost > 1) this.boostUntil += elapsed;
      for (const eater of this.active) {
        if (eater.arrival) eater.arrival += elapsed;
        if (eater.napAt) eater.napAt += elapsed;
      }
      if (this.stalledAt != null) this.stalledAt += elapsed;
      this.renderer.delay(elapsed);
      for (const animation of this.pausedAnimations) {
        if (animation.playState === 'paused') animation.play();
      }
      this.pausedAnimations = [];
    }

    destroy() {
      if (this.originalURL) URL.revokeObjectURL(this.originalURL);
      cancelAnimationFrame(this.animation);
      this.observer?.disconnect();
      this.renderer?.clear();
    }

    refreshQueues(changedLane) {
      this.stage.classList.toggle('picking', this.mode === 'pick');
      for (const [lane, queue] of this.queues.entries()) {
        if (changedLane !== undefined && lane !== changedLane) continue;
        const line = this.lanes[lane].querySelector('.line');
        const scroll = line.scrollTop;
        const picking = this.mode === 'pick';
        const previousBurrow = line.querySelector('.in-burrow')?.dataset.eater;
        line.innerHTML = queue.slice(0, picking ? queue.length : 5).map((eater, position) => {
          const burrow = !picking && position === 4;
          const classes = (position === 0 ? ' front' : '') + (burrow ? ' in-burrow' : '') +
            (eater.id === this.highlighted ? ' hinted' : '');
          return '<button class="eater-button' + classes + '" style="--queue-coat:' + this.level.colors[eater.c - 1] +
            ';--queue-position:' + position + '" data-lane="' + lane + '"' +
            (position === 0 ? ' aria-keyshortcuts="' + (lane + 1) + '"' : '') + ' data-eater="' +
            eater.id + '" aria-label="' + t('capacity') + ' ' + eater.n + ' · ' + this.level.colors[eater.c - 1] +
            '"' + (position && !picking ? ' disabled' : '') + '>' + monster(this.level.colors[eater.c - 1], eater.n) + '</button>';
        }).join('');
        line.querySelectorAll('.eater-button').forEach(button => {
          const inBurrow = button.classList.contains('in-burrow');
          const sprite = button.querySelector('.monster');
          character(sprite, picking || inBurrow ? 'idle' : 'back');
          if (inBurrow && previousBurrow !== button.dataset.eater && settings.effects) {
            sprite.animate([{ translate: '0 28%', opacity: 0 }, { translate: '0 0', opacity: 1 }],
              { duration: 230, easing: 'ease-out' });
          }
        });
        line.scrollTop = scroll;
        this.lanes[lane].classList.toggle('empty', !queue.length);
        this.lanes[lane].ariaLabel = t('lane') + ' ' + (lane + 1);
        this.lanes[lane].querySelector('.lane-count').textContent = queue.length > 5 ? '+' + (queue.length - 5) : '';
      }
    }

    waiting(eater) {
      return Boolean(eater?.n && !eater.arrival && !this.board.accessible(eater.c));
    }

    refreshSlots() {
      this.platforms.forEach((element, index) => {
        const eater = this.slots[index];
        const locked = index === 5 && !this.unlocked;
        const occupied = Boolean(eater && !eater.arrival);
        const previousId = element.querySelector('.monster')?.dataset.id;
        element.classList.toggle('locked', locked);
        element.classList.toggle('occupied', occupied);
        element.classList.toggle('reserved', Boolean(eater?.arrival));
        const old = element.querySelector('.monster');
        if (element.dataset.land !== String(locked)) {
          element.dataset.land = locked;
          element.firstElementChild.innerHTML = panel(locked ? 'cracked' : 'platform') + (locked ? icon('lock') : '');
        }
        if (!occupied) {
          old?.remove();
        } else if (previousId !== String(eater.id)) {
          old?.remove();
          element.insertAdjacentHTML('beforeend', monster(this.level.colors[eater.c - 1], eater.n));
          element.lastElementChild.dataset.id = eater.id;
        }
        if (eater) element.style.setProperty('--dock-color', this.level.colors[eater.c - 1]);
        else element.style.removeProperty('--dock-color');
      });
      this.refreshWaiting();
      html('occupied-count', this.active.length + ' / ' + this.capacity);
    }

    refreshWaiting() {
      this.platforms.forEach((element, index) => {
        const eater = this.slots[index];
        const waiting = this.waiting(eater);
        element.classList.toggle('waiting', waiting);
        element.title = element.classList.contains('locked') ? t('locked') : waiting ? t('waiting') :
          eater?.arrival ? t('reserved') : eater?.n ? t('eating') : '';
      });
      const pips = this.slots.slice(0, this.capacity).map(eater => {
        const tint = eater ? this.level.colors[eater.c - 1] : 'transparent';
        return '<i class="' + (eater ? 'occupied' : '') + (this.waiting(eater) ? ' waiting' : '') +
          '" style="--pip:' + tint + '"></i>';
      }).join('');
      if (pips !== this.pips) {
        this.pips = pips;
        html('slot-pips', pips);
      }
    }

    refreshAids() {
      const actionsAvailable = this.queues.some(queue => queue.length);
      const busy = this.launching;
      const full = this.openSlot() < 0;
      for (const lane of this.lanes) {
        for (const button of lane.querySelectorAll('[data-eater]')) {
          button.disabled = full || (!button.classList.contains('front') && this.mode !== 'pick');
        }
      }
      app.querySelector('.aid-buttons').innerHTML = Object.keys(this.aids).map(key => {
        let disabled = !this.aids[key] || busy || this.finished;
        if (key === 'slot') disabled ||= this.unlocked;
        if (['pick', 'shuffle', 'hint'].includes(key)) disabled ||= !actionsAvailable || full;
        return '<button class="aid" data-aid="' + key + '" aria-label="' + t(key) + ' · ' + t('aidRemaining') + ' ' + this.aids[key] +
          '" aria-pressed="' + (this.mode === key) + '"' +
          (disabled ? ' disabled' : '') + '>' + panel(key === 'slot' ? 'cracked' : key) + '<span>' + t(key) + '</span><small class="aid-count">' + this.aids[key] + '</small></button>';
      }).join('');
      html('guidance', t(this.strict ? 'strictRules' : this.mode ? this.mode + 'Mode' : 'guidance'));
      html('move-count', this.moves);
      html('occupied-count', this.active.length + ' / ' + this.capacity);
    }

    progress() {
      const percent = Math.floor((this.total - this.board.left) * 100 / this.total);
      app.querySelector('.progress-fill').style.width = percent + '%';
      app.querySelector('.progress-track').setAttribute('aria-valuenow', percent);
      app.querySelector('.progress-track').ariaLabel = this.title;
      app.querySelector('.percent').textContent = percent + '%';
      html('remaining-count', this.board.left);
      const milestone = Math.floor(percent / 25);
      if (milestone > this.milestone && percent < 100) {
        this.milestone = milestone;
        if (settings.effects) app.querySelector('.progress-track').animate([
          { filter: 'brightness(2)', boxShadow: '0 0 15px #d8fa7799' }, { filter: 'brightness(1)', boxShadow: '0 0 0 transparent' },
        ], { duration: 540, easing: 'ease-out' });
      }
    }

    openSlot() {
      return this.slots.findIndex((slot, index) => index < this.capacity && !slot);
    }

    launch(lane, id) {
      if (this.finished || this.failed || dialog.open) return;
      const queue = this.queues[lane];
      if (!queue) return;
      const position = queue.findIndex(eater => eater.id === id);
      if (position < 0 || (position > 0 && (this.mode !== 'pick' || !this.aids.pick))) return;
      const slot = this.openSlot();
      if (slot < 0) {
        announce('full');
        return;
      }
      const wasPicking = this.mode === 'pick';
      const [eater] = queue.splice(position, 1);
      if (position > 0) this.aids.pick--;
      this.mode = '';
      this.highlighted = null;
      this.moves++;
      this.witness = this.witness?.filter(item => item !== id);
      const duration = settings.effects ? 720 * this.speed : 1;
      eater.arrival = performance.now() + duration;
      eater.dock = slot;
      this.slots[slot] = eater;
      this.refreshSlots();
      this.stage.classList.add('in-transit');
      this.stalledAt = null;
      if (settings.effects) {
        const template = document.createElement('template');
        template.innerHTML = monster(this.level.colors[eater.c - 1], eater.n);
        this.renderer.launch(template.content.firstElementChild, this.lanes[lane].querySelector('[data-eater="' + id + '"]'), this.platforms[slot], duration);
      }
      audio.play('launch');
      this.stage.querySelector('.eater-button.hinted')?.classList.remove('hinted');
      this.refreshQueues(wasPicking ? undefined : lane);
      if (settings.effects) {
        this.lanes[lane].querySelectorAll('.eater-button').forEach((button, index) => {
          button.animate([{ transform: 'translateY(8px)', opacity: .4 }, { transform: 'translateY(0)' }],
            { duration: 190, delay: index * 28, easing: 'ease-out' });
        });
      }
      this.refreshAids();
    }

    verifiedWitness() {
      if (!this.witness) return null;
      const board = this.board.clone();
      let parked = settle(board, this.active.map(eater => ({ ...eater })));
      const lookup = new Map(this.queues.flat().map(eater => [eater.id, eater]));
      for (const id of this.witness) {
        if (parked.length >= this.capacity || !lookup.has(id)) return null;
        const dock = board.origins.findIndex((_, index) => !parked.some(eater => eater.dock === index));
        parked = settle(board, [...parked, { ...lookup.get(id), dock }]);
      }
      return board.left ? null : this.witness;
    }

    use(key) {
      if (!this.aids[key] || this.launching || this.finished) return;
      if (key === 'pick') {
        if (this.openSlot() < 0 || !this.queues.some(queue => queue.length)) return;
        this.mode = this.mode === key ? '' : key;
        if (this.mode) announce(key + 'Mode');
      } else if (key === 'slot') {
        if (this.unlocked) return;
        this.unlocked = true;
        this.aids.slot--;
        this.refreshSlots();
        if (settings.effects) {
          this.renderer.burst(this.platforms[5], '#d8fa77', 10);
          this.platforms[5].querySelector('.platform').animate([
            { opacity: .3, filter: 'brightness(2.1)', scale: .8 }, { opacity: 1, filter: 'brightness(1)', scale: 1 },
          ], { duration: 420, easing: 'ease-out' });
        }
      } else {
        if (this.openSlot() < 0) return;
        const witness = this.verifiedWitness();
        if (key === 'shuffle') {
          const solution = witness || solve(this.board, this.queues, this.active, this.capacity, { unrestricted: true, budget: 850 });
          if (!solution?.length) return announce('shuffleUnavailable');
          const items = new Map(this.queues.flat().map(eater => [eater.id, eater]));
          const old = this.queues.map(queue => queue.map(eater => eater.id).join(',')).join('/');
          let offset = Math.floor(Math.random() * laneCount);
          do {
            this.queues = Array.from({ length: laneCount }, () => []);
            solution.forEach((id, index) => this.queues[(index + offset) % laneCount].push(items.get(id)));
            offset = (offset + 1) % laneCount;
          } while (old === this.queues.map(queue => queue.map(eater => eater.id).join(',')).join('/'));
          this.witness = solution;
          this.highlighted = null;
          announce('shuffled');
        } else {
          const heads = new Set(this.queues.map(queue => queue[0]?.id));
          const solution = witness?.length && heads.has(witness[0]) ? witness :
            solve(this.board, this.queues, this.active, this.capacity, { budget: 850 });
          if (!solution?.length) return announce(this.active.some(eater => this.board.accessible(eater.c)) ? 'wait' : 'hintUnavailable');
          this.highlighted = solution[0];
          announce('hinted');
        }
        this.mode = '';
        this.aids[key]--;
      }
      this.failed = false;
      this.stalledAt = null;
      audio.play(({ hint: 'hint', slot: 'slot', shuffle: 'shuffle' })[key] || 'help');
      this.refreshQueues();
      if (settings.effects && key === 'shuffle') {
        this.lanes.forEach((lane, index) => lane.querySelector('.line').animate([
          { translate: '0 -6px', opacity: .25 }, { translate: '0', opacity: 1 },
        ], { duration: 260, delay: 24 * index, easing: 'ease-out' }));
      }
      this.refreshAids();
    }

    frame(now) {
      if (this.geometryDirty || !this.board.origins) {
        this.renderer.board(this.level, this.board, this.shape, settings.theme);
        this.board.origins = this.platforms.map(platform => this.renderer.origin(platform.querySelector('.dock-anchor')));
        this.geometryDirty = this.dirty = false;
      }
      if (!dialog.open && !this.finished) this.advance(now);
      if (this.dirty) {
        this.renderer.board(this.level, this.board, this.shape, settings.theme);
        this.dirty = false;
      }
      if (this.pausedAt == null && (this.fxActive || this.renderer.particles.length || this.renderer.travelers.length)) {
        this.renderer.frame(now, this.feedTime);
        this.fxActive = Boolean(this.renderer.particles.length || this.renderer.travelers.length);
      }
      this.animation = requestAnimationFrame(time => this.frame(time));
    }

    advance(now) {
      this.updateFeedClock(now);
      this.refreshBoost(now);
      const time = this.feedTime;
      let redrawSlots = false;
      const ready = [];
      for (const [index, eater] of this.slots.entries()) {
        if (!eater) continue;
        if (eater.arrival) {
          if (now < eater.arrival) continue;
          eater.arrival = 0;
          this.stage.classList.toggle('in-transit', this.launching);
          audio.play('land');
          this.refreshSlots();
          this.refreshAids();
          eater.next = time + (settings.effects ? 135 * this.speed : 0);
        }
        const element = this.platforms[index].querySelector('.monster');
        if (!eater.n) {
          if (time < eater.exit) {
            if (time >= eater.exitStart) character(element, 'exit', (time - eater.exitStart) / (eater.exit - eater.exitStart));
            else character(element, 'bite', .48);
            continue;
          }
          if (settings.effects) this.renderer.burst(element, this.level.colors[eater.c - 1]);
          this.slots[index] = null;
          redrawSlots = true;
          audio.play('clear');
          continue;
        }
        const napping = this.waiting(eater);
        if (napping) eater.napAt ??= now;
        else eater.napAt = null;
        const biteProgress = (time - (eater.biteAt ?? -Infinity)) / (250 * this.speed);
        if (settings.effects && napping && (biteProgress >= 1)) {
          character(element, 'sleep', Math.min(1, (now - eater.napAt) / 520));
        } else if (settings.effects && biteProgress < 1) {
          character(element, 'bite', biteProgress);
        } else {
          character(element, napping ? 'sleep' : 'idle', napping ? 1 : 0);
        }
        ready.push({ eater, element });
      }
      const progress = this.feed(ready, time);
      if (redrawSlots) {
        this.refreshSlots();
        this.refreshAids();
      }
      if (progress) {
        this.progress();
        this.refreshWaiting();
      }
      if (!this.board.left && !this.active.length && !this.renderer.particles.length) this.win();
      const stalled = !this.failed && this.board.left && this.openSlot() < 0 && !this.launching &&
        this.active.every(eater => this.waiting(eater));
      if (stalled) {
        this.stalledAt ??= now;
        if (now - this.stalledAt > (settings.effects ? 700 : 100)) this.loss();
      } else {
        this.stalledAt = null;
      }
    }

    feed(ready, time) {
      const interval = (settings.effects ? 82 : 57) * this.speed;
      let progress = false;
      // Process due bites in time order, even when several fall in one display frame.
      for (let count = 0; count < 96; count++) {
        let next;
        for (const slot of ready) {
          const eater = slot.eater;
          if (eater.n && eater.next <= time && (!next || eater.next < next.eater.next)) next = slot;
        }
        if (!next) break;
        const { eater, element } = next;
        const at = eater.next;
        const ate = this.consume(eater, element, at);
        eater.next = (ate ? at : time) + interval;
        progress ||= ate;
      }
      return progress;
    }

    consume(eater, element, at) {
      const mouth = element.querySelector('.mouth');
      const path = this.board.accessible(eater.c) && this.board.biteWithPath(eater.c, this.board.origins[eater.dock]);
      element.classList.toggle('chomp', Boolean(path));
      if (!path) return false;
      const onImpact = () => audio.play('bite', eater.c);
      let impactAt = at;
      if (settings.effects) {
        if (at - (eater.biteAt ?? -Infinity) >= 250 * this.speed) eater.biteAt = at;
        const minDuration = eater.impactAt ? eater.impactAt - at + 35 * this.speed : 0;
        const duration = this.renderer.bite(path, this.level.w, this.level.colors[eater.c - 1], mouth,
          this.shape, at, this.speed, minDuration, onImpact);
        eater.impactAt = impactAt = at + duration;
      } else {
        onImpact();
      }
      eater.n--;
      element.querySelector('.monster-number').textContent = eater.n;
      if (!eater.n) {
        eater.exitStart = impactAt;
        eater.exit = impactAt + (settings.effects ? 310 * this.speed : 1);
        element.classList.add('exiting');
      }
      this.dirty = true;
      return true;
    }

    win() {
      this.finished = true;
      const used = Object.entries(this.aids).reduce((total, [aid, remaining]) => total + aidLimits[aid] - remaining, 0);
      const stars = Math.max(1, 3 - used);
      if (this.custom) {
        if (stars > this.entry.stars) {
          this.entry.stars = stars;
          void customStore.rate(this.entry.id, stars).catch(() => {});
        }
      } else if (this.campaign) {
        if (stars > (campaignRatings[this.index] || 0)) {
          campaignRatings[this.index] = stars;
          saveLocal(campaignKey, JSON.stringify(campaignRatings));
        }
      } else if (stars > (ratings.get(this.index) || 0)) {
        ratings.set(this.index, stars);
        saveLocal(ratingsKey, JSON.stringify(Object.fromEntries(ratings)));
      }
      if (!this.campaign && this.index === nextLevel) {
        solved.add(this.index);
        nextLevel++;
        saveLocal(progressKey, JSON.stringify([...solved]));
      }
      audio.play('win');
      if (settings.vibration) navigator.vibrate?.([32, 45, 45]);
      const confetti = settings.effects ? '<div class="confetti" aria-hidden="true">' +
        Array.from({ length: 26 }, (_, index) => '<i style="left:' + Math.random() * 100 +
          '%;--confetti:' + ['#dafa76', '#ff8bb3', '#b59aff', '#7ce5e5'][index % 4] +
          ';--delay:' + Math.random() * .7 + 's;--drift:' + (Math.random() - .5) * 130 + 'px"></i>').join('') + '</div>' : '';
      const nextCustom = this.custom && !this.gallery && this.entry.slot !== undefined
        ? [...assignedRounds().values()].filter(entry => entry.slot > this.entry.slot).sort((a, b) => a.slot - b.slot)[0]
        : null;
      const hasNext = !this.custom && this.index + 1 < (this.campaign ? campaignLevels : levels).length;
      showDialog('win', '<div class="outcome-dialog outcome-win">' + confetti +
        '<h2 class="visually-hidden">' + t('won') + '</h2>' +
        '<p class="visually-hidden">' + escapeHTML(this.title) + ' · ' + t('moves') + ' ' + this.moves + '</p>' +
        starRating(stars, 'outcome-stars') + hotspot('quit', 'home') +
        hotspot('next', hasNext || nextCustom ? 'next' : this.custom ? 'myLevels' : 'home') + '</div>' +
        '<figure class="win-preview"><a target="_blank" rel="noopener"><img id="win-image" alt="' + t('originalImage') +
        '"></a><figcaption>' + t('originalImage') + '</figcaption></figure>');
      const preview = document.getElementById('win-image');
      const original = this.custom ? (this.originalURL ??= URL.createObjectURL(this.entry.original)) : 'assets/' + this.level.source + '/' + this.level.code + '.png';
      preview.onerror = () => {
        preview.onerror = null;
        preview.src = preview.parentElement.href = image(this.level);
      };
      preview.src = preview.parentElement.href = original;
      click('next', () => {
        if (nextCustom) {
          customIslandPage = Math.floor(nextCustom.slot / 10);
          start(-1, false, nextCustom.id);
        } else if (hasNext) start(this.index + 1);
        else navigate(this.custom ? 'my-levels' : 'home');
      });
      click('quit', () => navigate('home'));
    }

    loss() {
      this.failed = true;
      audio.play('lose');
      if (settings.vibration) navigator.vibrate?.(60);
      const recover = this.aids.slot && !this.unlocked;
      showDialog('loss', '<div class="outcome-dialog ' + (recover ? 'outcome-rescue' : 'outcome-loss') +
        '"><h2 class="visually-hidden">' + t('lost') + '</h2><p class="visually-hidden">' +
        t(this.strict ? 'strictBlocked' : 'blocked') + '</p>' + hotspot('quit', 'home') +
        (recover ? hotspot('recover', 'slot') : '') + hotspot('retry', 'retry') + '</div>');
      click('retry', () => start(this.index));
      if (recover) click('recover', () => {
        closeDialog();
        this.use('slot');
        audio.setPlaying(true);
      });
      click('quit', () => navigate('home'));
    }
  }

  navigate('title');
  void customStore.all().then(entries => {
    for (const entry of entries) if (!customLevels.has(entry.id)) customLevels.set(entry.id, entry);
    const placed = assignedRounds();
    if (!customMap && placed.size) customIslandPage = Math.floor(Math.min(...placed.keys()) / 10);
    if (screen === 'my-levels') libraryResize?.();
    else if (screen === 'home' && customMap) home();
  }).catch(() => {});
})();
