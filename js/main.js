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
  const { vividColor, colorFilterId, colorFilters, character } = window.PixelArtwork;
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
  // The first campaign round still without stars.
  const campaignFrontier = () => {
    const index = campaignLevels.findIndex((_, position) => !campaignRatings[position]);
    return index < 0 ? campaignLevels.length : index;
  };
  // Star gate: rounds 11, 21, 31… open once the ten rounds before them hold at least 25 of their 30 stars.
  // It is checked only at the frontier, so rounds a player has already cleared always stay open.
  const gateSize = 10, gateNeed = 25;
  const blockStars = from => campaignRatings.slice(from, from + gateSize).reduce((sum, stars) => sum + (stars || 0), 0);
  const starGate = () => {
    const at = campaignFrontier();
    if (at === 0 || at >= campaignLevels.length || at % gateSize) return null;
    const have = blockStars(at - gateSize);
    return have < gateNeed ? { at, from: at - gateSize, have, need: gateNeed } : null;
  };
  // The highest campaign round the player may start.
  const nextCampaign = () => campaignFrontier() - (starGate() ? 1 : 0);
  // Behind a gate the play key replays the weakest round of the block, the quickest way to more stars. Among equals it
  // takes the latest, which sits on screen right below the gate.
  const weakestRound = from => {
    let best = from;
    for (let i = from; i < from + gateSize; i++) if ((campaignRatings[i] || 0) <= (campaignRatings[best] || 0)) best = i;
    return best;
  };

  // Coins, the helper bag, the store log and the profile name each live under a key of their own.
  const coinsKey = 'pixel-eaters-coins';
  const bagKey = 'pixel-eaters-aid-bag';
  const purchasesKey = 'pixel-eaters-purchases';
  const profileKey = 'pixel-eaters-profile';
  let coins = 0;
  const bag = { hint: 0, pick: 0, shuffle: 0 };
  const purchases = {};
  const profile = { name: '' };
  try {
    const savedCoins = Number(localStorage.getItem(coinsKey));
    if (Number.isSafeInteger(savedCoins) && savedCoins > 0) coins = savedCoins;
    const savedBag = JSON.parse(localStorage.getItem(bagKey) || '{}');
    for (const key of Object.keys(bag)) if (Number.isSafeInteger(savedBag?.[key]) && savedBag[key] > 0) bag[key] = savedBag[key];
    const savedPurchases = JSON.parse(localStorage.getItem(purchasesKey) || '{}');
    for (const [id, count] of Object.entries(savedPurchases || {})) if (Number.isSafeInteger(count) && count > 0) purchases[id] = count;
    const savedProfile = JSON.parse(localStorage.getItem(profileKey) || '{}');
    if (typeof savedProfile?.name === 'string') profile.name = savedProfile.name.trim().slice(0, 24);
  } catch {
    // Without storage the coins and the bag last for this visit.
  }
  const saveBag = () => saveLocal(bagKey, JSON.stringify(bag));
  const words = {
    campaignTrail: ['المراحل','Stages'], editRound: ['تعديل','Edit'], savedRound: ['تم حفظ الجولة','Round saved'],
    stageGallery: ['معرض المراحل', 'Stage gallery'], communityGallery: ['معرض المجتمع', 'Community gallery'],
    studio: ['استوديو المراحل', 'Stage studio'], studioNote: ['حوّل صورك إلى مراحل تلعبها', 'Turn your pictures into stages'],
    coins: ['العملات', 'Coins'], store: ['المتجر', 'Store'], openStore: ['افتح المتجر', 'Open the store'],
    profile: ['الملف الشخصي', 'Profile'], playerName: ['اسم اللاعب', 'Player name'], defaultPlayer: ['لاعب', 'Player'],
    coinPacks: ['العملات', 'Coins'], aidPacks: ['المساعدات', 'Helpers'], bundles: ['الباقات', 'Bundles'],
    buy: ['شراء', 'Buy'], bought: ['تمت الإضافة إلى حسابك', 'Added to your account'], notEnoughCoins: ['العملات لا تكفي. خذ المزيد من المتجر.', 'Not enough coins. Get more in the store.'],
    coinAmount: ['{n} عملة', '{n} coins'], aidAmount: ['{n} مساعدات متنوعة', '{n} mixed helpers'],
    basicPack: ['الباقة الأساسية', 'Starter bundle'], plusPack: ['باقة التقدم', 'Progress bundle'], topPack: ['الباقة المميزة', 'Premium bundle'],
    stageReward: ['مكافأة المرحلة', 'Stage reward'], storeFree: ['الشراء مفتوح في هذه النسخة: يُضاف ما تختاره فورًا.', 'Purchases are open in this version: items are added at once.'],
    noAidsLeft: ['لا توجد مساعدات متبقية', 'No helpers left'], getOneAid: ['احصل على مساعدة واحدة', 'Get one more'],
    buyFor: ['اشترِ بـ {n} عملة', 'Buy for {n} coins'], inBag: ['في حقيبتك {n}', '{n} in your bag'], bag: ['الحقيبة', 'Bag'],
    starGate: ['اجمع {need} نجمة من المراحل {from}–{to} لفتح المرحلة {next}', 'Collect {need} stars in stages {from}–{to} to open stage {next}'],
    improveStars: ['حسّن نجومك', 'Earn more stars'], totalStars: ['النجوم', 'Stars'], stagesCleared: ['المراحل المكتملة', 'Stages cleared'],
    createdStages: ['مراحل المجتمع', 'Community stages'], blockStars: ['نجوم المراحل {from}–{to}', 'Stars in stages {from}–{to}'],
    allCleared: ['أنهيت كل المراحل', 'Every stage cleared'], stageDone: ['اكتملت المرحلة {n}', 'Stage {n} complete'],
    imageStep: ['1 · الصورة','1 · Artwork'], setupStep: ['2 · إعداد الجولة','2 · Round settings'],
    titleScreen: ['الرئيسية', 'Home'], startGame: ['العب الآن', 'Play now'], playStage: ['العب المرحلة {n}', 'Play stage {n}'],
    currentStage: ['المرحلة الحالية', 'Current stage'],
    community: ['المجتمع', 'Community'],
    home: ['خريطة المراحل', 'Stage map'], levels: ['كل المراحل', 'All stages'], play: ['العب الآن', 'Play now'],
    customLevel: ['مرحلتك الخاصة', 'Custom level'],
    myLevels: ['مراحلي', 'My levels'],
    stageName: ['اسم المرحلة', 'Stage name'],
    myGallery: ['معرض مراحلي', 'My levels gallery'],
    originalGallery: ['معرض الحملة', 'Campaign gallery'],
    challengeGallery: ['معرض التحديات', 'Challenge gallery'],
    challenges: ['التحديات', 'Challenges'],
    availableStages: ['مراحل متاحة', 'stages available'],
    createRound: ['إنشاء جولة', 'Create round'],
    createStage: ['جولة جديدة', 'New round'],
    boost: ['تسريع الافتراس', 'Boost eating speed'],
    seconds: ['ث', 's'],
    assignedOnly: ['على خريطتي', 'On my map'],
    unassigned: ['خارج الخريطة', 'Not on the map'],
    placeLevel: ['ضعها على الخريطة', 'Place on the map'],
    roundNumber: ['رقم الجولة على الخريطة', 'Round number on the map'],
    mapRound: ['المرحلة', 'Stage'],
    unplaceLevel: ['إزالة من الخريطة', 'Remove from the map'],
    slotTaken: ['هذه الجولة فيها مرحلة أخرى. اختر جولة مختلفة.', 'Another stage occupies this round. Choose a different round.'],
    refreshPalette: ['تحسين الألوان', 'Improve colors'],
    saveCustomError: ['تعذّر الحفظ على هذا الجهاز.', 'Could not save on this device.'],
    searchCustom: ['ابحث بالاسم أو الرقم', 'Name or number'], searchLabel: ['ابحث في الجولات بالاسم أو الرقم', 'Search rounds by name or number'],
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
    completed: ['مكتملة', 'Cleared'],
    lockedRound: ['مغلقة', 'Locked'], openRound: ['مفتوحة', 'Open'], stages: ['المراحل', 'Stages'],
    pause: ['توقف مؤقت', 'Paused'], resume: ['متابعة اللعب', 'Keep playing'],
    done: ['تم', 'Done'], save: ['حفظ', 'Save'], reset: ['إعادة الضبط', 'Reset'],
    vibration: ['الاهتزاز', 'Vibration'], soundEffects: ['مؤثرات الصوت', 'Sound effects'],
    advancedSettings: ['إعدادات إضافية', 'More settings'],
    random: ['جولة عشوائية', 'Random round'],
    category: ['كل الأنواع', 'All types'], noResults: ['لا توجد مراحل مطابقة.', 'No matching levels.'],
    nature: ['الحيوانات والنباتات', 'Animals & plants'], food: ['الأطعمة والمشروبات', 'Food & drinks'],
    places: ['الأماكن والمركبات والفضاء', 'Places, vehicles & space'], objects: ['الأدوات والأشياء', 'Objects & tools'],
    activities: ['الرياضة والفنون', 'Sports & arts'], faces: ['الوجوه', 'Faces'], fantasy: ['الشخصيات', 'Characters'], shapes: ['الأشكال', 'Shapes'],
    difficulty: ['الصعوبة', 'Difficulty'], allGrades: ['كل الدرجات', 'All difficulties'],
    bands: ['نطاق الصعوبة', 'Difficulty ranges'], exactGrades: ['درجة محددة', 'Exact grade'],
    numberUp: ['رقم المرحلة ↑', 'Level number ↑'], numberDown: ['رقم المرحلة ↓', 'Level number ↓'],
    gradeUp: ['الصعوبة ↑', 'Difficulty ↑'], gradeDown: ['الصعوبة ↓', 'Difficulty ↓'],
    order: ['الترتيب', 'Sort'], filters: ['الفلاتر', 'Filters'],
    helpers: ['المساعدات', 'Helpers'], waiting: ['ينتظر', 'Waiting'], eating: ['يأكل', 'Eating'],
    occupied: ['المنصات المشغولة', 'Occupied platforms'],
    remaining: ['البكسلات المتبقية', 'Pixels left'],
    lane: ['طابور', 'Lane'],
    music: ['موسيقى اللعب', 'Game music'], volume: ['مستوى الصوت', 'Volume'],
    muted: ['تشغيل المؤثرات الصوتية', 'Turn sound effects on'], unmuted: ['كتم المؤثرات الصوتية', 'Mute sound effects'],
    level: ['المرحلة', 'Stage'], moves: ['الحركات', 'Moves'], progressLabel: ['التقدم', 'Progress'], close: ['إغلاق', 'Close'],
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
    blocked: ['امتلأت منصات الانتظار، ولا يجد أي مفترس لونًا يأكله.', 'The docks are full and no predator can find a color to eat.'],
    won: ['أحسنت!', 'Well done!'], lost: ['حاول مجددًا', 'Try again'],
    retry: ['إعادة المحاولة', 'Retry'], replay: ['أعد اللعب', 'Play again'],
    next: ['المرحلة التالية', 'Next level'],
    theme: ['المظهر', 'Theme'], light: ['فاتح', 'Light'], dark: ['داكن', 'Dark'], lang: ['اللغة', 'Language'],
    ar: ['العربية', 'العربية'], en: ['English', 'English'], sound: ['الأصوات', 'Sounds'],
    shape: ['شكل البكسلات', 'Pixel shape'], square: ['مربع', 'Square'],
    circle: ['دائرة', 'Circle'], round: ['مربع مستدير', 'Rounded square'], star: ['نجمة', 'Star'],
    jewel: ['جوهرة', 'Jewel'], hex: ['سداسي', 'Hexagon'], speed: ['سرعة الحركة', 'Animation speed'],
    normal: ['عادية', 'Normal'], fast: ['سريعة', 'Fast'], effects: ['المؤثرات', 'Effects'],
    on: ['تشغيل', 'On'], off: ['إيقاف', 'Off'], restart: ['إعادة المرحلة', 'Restart level'],
    capacity: ['السعة', 'Capacity'], locked: ['المنصة السادسة مغلقة', 'Sixth platform locked'],
    aidSpent: ['نفدت', 'used up'],
    pauseAction: ['إيقاف مؤقت', 'Pause'], backToMap: ['الخريطة', 'Map'], backToGallery: ['المعرض', 'Gallery'],
    returnMap: ['خريطة المراحل', 'Stage map'], returnGallery: ['معرض المراحل', 'Stage gallery'],
    pausedNote: ['توقّف كل شيء: الوحوش والتسريع والمؤقتات.', 'Everything is frozen: monsters, boost and timers.'],
    practiceNote: ['جولة تجريبية من المعرض الكامل. لا تُحفظ النجوم.', 'Practice round from the full gallery. Stars are not saved.'],
    rescueAction: ['أضف المنصة السادسة', 'Add the sixth dock'],
    rescueNote: ['المنصة الإضافية ما زالت متاحة. أضفها وأكمل من الموضع نفسه.', 'Your extra dock is still available. Add it and continue from here.'],
    actPlay: ['العب', 'Play'], actReplay: ['أعد اللعب', 'Replay'], actPractice: ['جرّب', 'Try it'],
    lockedHint: ['تُفتح بعد {n}', 'Opens after {n}'], moveRound: ['انقلها على الخريطة', 'Move on the map'],
    clearFilters: ['مسح البحث والفلاتر', 'Clear search & filters'],
    savedCount: ['المراحل: {n}', 'Stages: {n}'], savedCountOf: ['المراحل: {n} من {total}', 'Stages: {n} of {total}'],
    placement: ['الموضع', 'Placement'], typeLabel: ['النوع', 'Type'], allPlacements: ['كل المواضع', 'All placements'],
    trailComplete: ['اكتمل الطريق!', 'Trail complete!'],
    roadAhead: ['انكشف جزء جديد من الطريق', 'More of the road has appeared'],
    fullGalleryNote: ['معرض التجربة الكامل: كل الجولات مفتوحة للتجربة، والفوز هنا لا يغيّر نجومك أو جولتك المتاحة.', 'Full practice gallery: every round is open to try. Wins here never change your stars or next round.'],
  };
  const t = key => words[key][settings.language === 'ar' ? 0 : 1];
  // In Arabic a middle dot beside a digit reads like an Arabic-Indic zero, so visible text uses a dash there.
  const sep = () => settings.language === 'ar' ? ' – ' : ' · ';
  // Bold game glyphs on a 24-unit grid. Plain paths are strokes, .s parts are solid, .k/.kf are ink details.
  // icon() draws each glyph twice: an ink outline layer under a face layer in currentColor.
  const icons = {
    house: '<path class="s" d="M12 3.4 3 11.3h2.6V20h4.9v-5.1h3V20h4.9v-8.7H21z"/>',
    back: '<path d="M14.8 4.8 7.6 12l7.2 7.2"/>',
    // The top bars follow the owner's references in both languages: back sits on the left and points left.
    left: '<path d="M14.8 4.8 7.6 12l7.2 7.2"/>',
    next: '<path class="s" d="M5.2 4.9v14.2L15.4 12z"/><path class="s" d="M16.4 5h3.4v14h-3.4z"/>',
    cart: '<path d="M2.8 4.2h2.6l2.3 10.3h10.1l2-7.4H6.6"/><circle class="s" cx="9.4" cy="18.7" r="1.8"/><circle class="s" cx="16.6" cy="18.7" r="1.8"/>',
    bag: '<path class="s" d="M5 8.4h14l-1 11.4H6z"/><path d="M8.6 8.4V7a3.4 3.4 0 0 1 6.8 0v1.4"/>',
    user: '<circle class="s" cx="12" cy="8.4" r="4.1"/><path class="s" d="M4.3 20.4c0-4.3 3.4-7 7.7-7s7.7 2.7 7.7 7z"/>',
    gear: '<path class="s" d="M19 13.3 21.3 14.5 20.3 16.8 17.8 16 16 17.8 16.8 20.3 14.5 21.3 13.3 19 10.7 19 9.5 21.3 7.2 20.3 8 17.8 6.2 16 3.7 16.8 2.7 14.5 5 13.3 5 10.7 2.7 9.5 3.7 7.2 6.2 8 8 6.2 7.2 3.7 9.5 2.7 10.7 5 13.3 5 14.5 2.7 16.8 3.7 16 6.2 17.8 8 20.3 7.2 21.3 9.5 19 10.7z"/><circle class="kf" cx="12" cy="12" r="2.6"/>',
    play: '<path class="s" d="M7.8 4.9v14.2L19.3 12z"/>',
    pause: '<path class="s" d="M6.3 4.9h3.9v14.2H6.3zm7.5 0h3.9v14.2h-3.9z"/>',
    restart: '<path d="M19.3 12A7.3 7.3 0 1 1 16.9 6.6l2.9 2.8M20.1 3.9v5.5h-5.5"/>',
    close: '<path d="M6.7 6.7l10.6 10.6M17.3 6.7 6.7 17.3"/>',
    check: '<path d="M4.9 12.8l4.6 4.5L19.1 7.3"/>',
    plus: '<path d="M12 5.3v13.4M5.3 12h13.4"/>',
    search: '<circle cx="10.4" cy="10.4" r="5.8"/><path d="m14.8 14.8 4.9 4.9"/>',
    filter: '<path d="M4 7.5h16M4 16.5h16"/><circle class="s" cx="9" cy="7.5" r="2.5"/><circle class="s" cx="15" cy="16.5" r="2.5"/>',
    sort: '<path d="M8 19V5M4.8 8.2 8 5l3.2 3.2M16 5v14m-3.2-3.2L16 19l3.2-3.2"/>',
    dice: '<rect class="s" x="4" y="4" width="16" height="16" rx="4"/><circle class="kf" cx="8.6" cy="8.6" r="1.7"/><circle class="kf" cx="12" cy="12" r="1.7"/><circle class="kf" cx="15.4" cy="15.4" r="1.7"/>',
    grid: '<rect class="s" x="4" y="4" width="6.4" height="6.4" rx="1.4"/><rect class="s" x="13.6" y="4" width="6.4" height="6.4" rx="1.4"/><rect class="s" x="4" y="13.6" width="6.4" height="6.4" rx="1.4"/><rect class="s" x="13.6" y="13.6" width="6.4" height="6.4" rx="1.4"/>',
    map: '<path class="s" d="M3.6 6.4 8.8 4.2l6.4 2.2 5.2-2.2v13.4l-5.2 2.2-6.4-2.2-5.2 2.2z"/><path class="k" d="M8.8 4.8v12.8M15.2 7v12.6"/>',
    cup: '<path class="s" d="M7.2 4h9.6v4.6a4.8 4.8 0 0 1-9.6 0z"/><path d="M7.2 6.4H4.7v1.1a3.4 3.4 0 0 0 3 3.4m9.1-4.5h2.5v1.1a3.4 3.4 0 0 1-3 3.4M12 13.6v3.4"/><path class="s" d="M8.2 18.2h7.6v2.2H8.2z"/>',
    people: '<circle class="s" cx="9" cy="8" r="3.2"/><path class="s" d="M3.3 19.6c0-3.5 2.6-5.8 5.7-5.8s5.7 2.3 5.7 5.8z"/><circle class="s" cx="16.8" cy="9.1" r="2.4"/><path class="s" d="M16.5 13.5c2.6 0 4.5 1.9 4.5 4.9h-4.3"/>',
    star: '<path class="s" d="m12 3.4 2.6 5.5 6 .7-4.4 4.1 1.2 6L12 16.7l-5.4 3 1.2-6-4.4-4.1 6-.7z"/>',
    lock: '<path d="M8.3 10.7V8.3a3.7 3.7 0 0 1 7.4 0v2.4"/><rect class="s" x="5.3" y="10.7" width="13.4" height="9.5" rx="2.3"/><path class="k" d="M12 14.2v2.4"/>',
    pencil: '<path class="s" d="M4.3 19.7l1-4.3L15.6 5.1a2 2 0 0 1 2.8 0l.5.5a2 2 0 0 1 0 2.8L8.6 18.7z"/><path class="k" d="M14 6.7l3.3 3.3"/>',
    pin: '<path class="s" d="M12 21s-6.3-6-6.3-11.1a6.3 6.3 0 0 1 12.6 0C18.3 15 12 21 12 21z"/><circle class="kf" cx="12" cy="9.8" r="2.3"/>',
    unpin: '<path class="s" d="M12 21s-6.3-6-6.3-11.1a6.3 6.3 0 0 1 12.6 0C18.3 15 12 21 12 21z"/><circle class="kf" cx="12" cy="9.8" r="2.3"/><path d="M4.4 4.4l15.2 15.2"/>',
    speaker: '<path class="s" d="M3.9 9.4h3.3L12 5.3v13.4l-4.8-4.1H3.9z"/><path d="M15.4 9.3a4 4 0 0 1 0 5.4m2.3-8a7.4 7.4 0 0 1 0 10.6"/>',
    mute: '<path class="s" d="M3.9 9.4h3.3L12 5.3v13.4l-4.8-4.1H3.9z"/><path d="m15.6 9.6 4.6 4.6m0-4.6-4.6 4.6"/>',
    music: '<path d="M9 17.4V6.2L19 4v11"/><circle class="s" cx="6.6" cy="17.5" r="2.5"/><circle class="s" cx="16.5" cy="15" r="2.5"/>',
    vibration: '<rect class="s" x="7.9" y="3.9" width="8.2" height="16.2" rx="2.2"/><path d="M4.3 8.7v6.6m15.4-6.6v6.6"/>',
    globe: '<circle cx="12" cy="12" r="8.1"/><path d="M3.9 12h16.2M12 3.9c-2.3 2.3-3.3 5-3.3 8.1s1 5.8 3.3 8.1c2.3-2.3 3.3-5 3.3-8.1s-1-5.8-3.3-8.1z"/>',
    sun: '<circle class="s" cx="12" cy="12" r="4.1"/><path d="M12 2.9v2.2M12 18.9v2.2M2.9 12h2.2m13.8 0h2.2M5.6 5.6l1.5 1.5m9.8 9.8 1.5 1.5M5.6 18.4l1.5-1.5m9.8-9.8 1.5-1.5"/>',
    moon: '<path class="s" d="M19.1 14.9A7.7 7.7 0 0 1 9.1 4.9a7.7 7.7 0 1 0 10 10z"/>',
    shapes: '<rect class="s" x="3.9" y="3.9" width="7.7" height="7.7" rx="2"/><circle class="s" cx="16.4" cy="16.4" r="3.9"/>',
    speed: '<path d="M4.7 16.8a7.7 7.7 0 1 1 14.6 0"/><path d="m12 13.2 3.7-3.9"/><circle class="s" cx="12" cy="13.4" r="1.7"/>',
    sparkle: '<path class="s" d="M11 3.6c.8 4.3 2.1 5.6 6.4 6.4-4.3.8-5.6 2.1-6.4 6.4-.8-4.3-2.1-5.6-6.4-6.4 4.3-.8 5.6-2.1 6.4-6.4z"/><path class="s" d="M18.3 14.9c.3 1.6.9 2.2 2.5 2.5-1.6.3-2.2.9-2.5 2.5-.3-1.6-.9-2.2-2.5-2.5 1.6-.3 2.2-.9 2.5-2.5z"/>',
    chevron: '<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>',
    slot: '<path class="s" d="M3.7 15.6h16.6v3.9H3.7z"/><path d="M12 3.8v8.2M7.9 7.9h8.2"/>',
    shuffle: '<path d="M3.9 7.4h2.9c4.6 0 5.6 9.2 10.2 9.2h2.5M3.9 16.6h2.9c1.4 0 2.4-.8 3.2-2m3.8-5.2c.8-1.2 1.8-2 3.2-2h2.5"/><path d="m17.2 4.9 2.5 2.5-2.5 2.5m0 4.2 2.5 2.5-2.5 2.5"/>',
    pick: '<circle cx="12" cy="12" r="6.3"/><circle class="s" cx="12" cy="12" r="2"/><path d="M12 3.1v2.4m0 13v2.4M3.1 12h2.4m13 0h2.4"/>',
    hint: '<path class="s" d="M12 3.4a6.2 6.2 0 0 0-3.6 11.2c.8.6 1.1 1.4 1.1 2.4h5c0-1 .3-1.8 1.1-2.4A6.2 6.2 0 0 0 12 3.4z"/><path d="M9.8 20.3h4.4"/>',
    boost: '<path class="s" d="M13.4 3.1 5.7 13.4h5.1l-1.4 7.5 7.9-10.5h-5.3z"/>',
    moves: '<path class="s" d="M9.4 4.1a1.7 1.7 0 0 1 3.4 0v5.9l4.2.9a2.1 2.1 0 0 1 1.7 2.4l-.7 4.8a2.8 2.8 0 0 1-2.8 2.4h-3.6a2.8 2.8 0 0 1-2.2-1.1L5.3 15.5a1.5 1.5 0 0 1 2.3-1.9l1.8 1.6z"/>',
    pixel: '<rect class="s" x="4.1" y="4.1" width="6.8" height="6.8" rx="1.2"/><rect class="s" x="13.1" y="13.1" width="6.8" height="6.8" rx="1.2"/><rect x="13.1" y="4.1" width="6.8" height="6.8" rx="1.2"/><rect x="4.1" y="13.1" width="6.8" height="6.8" rx="1.2"/>',
    image: '<rect x="3.9" y="4.9" width="16.2" height="14.2" rx="2.6"/><circle class="s" cx="9" cy="9.8" r="1.7"/><path d="m4.9 17.1 4.3-3.9 2.9 2.5 3.9-4.1 3.5 3.7"/>',
    alert: '<path class="s" d="M12 3.7 2.9 19.7h18.2z"/><path class="k" d="M12 9.6v4.5m0 2.6v.2"/>',
  };
  const icon = (name, extra = '') => {
    const glyph = icons[name];
    return '<svg class="icon' + (extra ? ' ' + extra : '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g class="ie">' + glyph +
      '</g><g class="if">' + glyph + '</g></svg>';
  };
  // Icon-only buttons: the label lives in aria-label and the tooltip, never in visible text.
  const btn = (id, label, glyph, tone = 'cream', size = 'm', extra = '') =>
    '<button type="button"' + (id ? ' id="' + id + '"' : '') + ' class="btn b-' + tone + ' btn-' + size + '" aria-label="' +
    escapeHTML(label) + '" title="' + escapeHTML(label) + '"' + extra + '>' + icon(glyph, glyph === 'back' ? 'flip' : '') + '</button>';
  const art = (file, extra = '') => '<img src="assets/interface/ui/' + file + '" alt="" draggable="false"' + extra + '>';
  // Every action is an icon-only key, set side by side. In a dialog the gold main action sits in the middle and is the largest;
  // a key can carry a 3D picture instead of a glyph (the extra-dock rescue shows the dock itself).
  const act = (id, label, glyph, main = false, extra = '') =>
    '<button type="button" id="' + id + '" class="btn act ' + (main ? 'b-gold btn-xl act-main' : 'btn-l') + '" aria-label="' +
    escapeHTML(label) + '" title="' + escapeHTML(label) + '"' + extra + '>' + (glyph.includes('.') ? art(glyph) : icon(glyph, glyph === 'back' ? 'flip' : '')) + '</button>';
  // The wide gold play key of the title and the stage map: one big triangle, no words.
  const playKey = (id, label) => '<button type="button" id="' + id + '" class="pill pill-gold play-key" aria-label="' + escapeHTML(label) +
    '" title="' + escapeHTML(label) + '">' + icon('play') + '</button>';
  const formatCoins = value => new Intl.NumberFormat('en-US').format(value);
  const coinLabel = () => t('coins') + ' ' + formatCoins(coins) + sep() + t('openStore');
  // The coin counter opens the store; inside the store it is a plain counter.
  const coinPill = (id, button = true) => (button ? '<button type="button" id="' + id + '" class="coins" aria-label="' + escapeHTML(coinLabel()) +
    '" title="' + escapeHTML(t('store')) + '">' : '<span class="coins" id="' + id + '">') + art('coin.webp', ' class="coin-img"') +
    '<b class="coins-num" dir="ltr">' + formatCoins(coins) + '</b>' + (button ? '<i class="coins-plus" aria-hidden="true">' + icon('plus') + '</i></button>' : '</span>');
  function refreshCoins() {
    for (const number of document.querySelectorAll('.coins-num')) number.textContent = formatCoins(coins);
    for (const pill of document.querySelectorAll('button.coins')) pill.ariaLabel = coinLabel();
  }
  function addCoins(amount) {
    coins = Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, coins + amount));
    saveLocal(coinsKey, String(coins));
    refreshCoins();
    if (settings.effects && amount > 0) {
      for (const pill of document.querySelectorAll('.coins')) pill.animate([{ scale: 1 }, { scale: 1.12 }, { scale: 1 }], { duration: 380, easing: 'ease-out' });
    }
  }
  const categories = ['nature', 'food', 'places', 'objects', 'activities', 'faces', 'fantasy', 'shapes'];
  const aidLimits = { slot: 1, shuffle: 1, pick: 2, hint: 3 };
  // Every aid has its own 3D picture; the pick shows the mascot inside gold corner marks.
  const aidPictures = { slot: 'aid-slot.webp', shuffle: 'aid-shuffle.svg', hint: 'aid-hint.webp', boost: 'aid-boost.svg' };
  const aidArt = key => key === 'pick' ? '<span class="pick-art"><img src="assets/interface/ui/mascot-happy.webp" alt="" draggable="false"></span>' :
    '<img src="assets/interface/ui/' + aidPictures[key] + '" alt="" draggable="false">';
  // Helpers a player may buy once a round's own supply runs out. The sixth dock is one per round, so it is never sold.
  const aidPrice = 100;
  const stageReward = 50;
  const bagAids = ['hint', 'pick', 'shuffle'];
  const boostDuration = 20_000;
  const image = level => 'data:image/png;base64,' + level.thumb;
  const grade = level => '<span class="grade" style="--grade:' + level.difficulty + '" aria-label="' +
    t('difficulty') + ' ' + level.difficulty + ' / 100"><i></i><b dir="ltr">' + level.difficulty + '</b></span>';
  const levelName = index => index === -1 ? t('customLevel') : t('level') + ' ' + (index + 1);
  const challengeName = index => settings.language === 'ar' ? window.PIXEL_CHALLENGE_NAMES[levels[index].code] : levels[index].name;
  const campaignName = index => campaignLevels[index].name[settings.language === 'ar' ? 0 : 1];
  const html = (id, value) => { document.getElementById(id).innerHTML = value; };
  const click = (id, handler) => { document.getElementById(id).onclick = handler; };
  let screen = 'title';
  let allStages = false;
  const customLevels = new Map();
  let personalStart = 0;
  const myLibraryState = { query: '', category: '', difficulty: '', order: 'numberUp', page: 0, expanded: false };
  let current = null;
  let modal = '';
  let toastTimer;
  // Personal rounds can sit on any slot a safe integer can number.
  const personalLimit = Math.floor(Number.MAX_SAFE_INTEGER / 10) * 10 - 1;
  const assignedRounds = () => new Map([...customLevels.values()].filter(entry => entry.slot !== undefined)
    .map(entry => [entry.slot, entry]));
  const isOfficialGallery = target => target === 'levels' || target === 'campaign-gallery';
  const isLibrary = () => isOfficialGallery(screen) || screen === 'my-levels';
  const escapeHTML = value => String(value).replace(/[&<>"']/g, char =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const slotLabel = slot => t('mapRound') + ' ' + (slot + 1);
  const libraryState = { query: '', category: '', difficulty: '', order: 'numberUp', page: 0, expanded: false };
  const campaignLibraryState = { ...libraryState };

  function unlockAudio() {
    if (!audio.ready) void audio.unlock();
  }

  document.addEventListener('keydown', unlockAudio, { capture: true });
  // The scenery drifts a little against a mouse pointer, so the sky, sun and hills read as separate depths.
  let parallaxFrame = 0;
  addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || parallaxFrame || !settings.effects || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    parallaxFrame = requestAnimationFrame(() => {
      parallaxFrame = 0;
      const root = document.documentElement.style;
      root.setProperty('--px', (event.clientX / innerWidth * 2 - 1).toFixed(3));
      root.setProperty('--py', (event.clientY / innerHeight * 2 - 1).toFixed(3));
    });
  }, { passive: true });
  document.addEventListener('click', event => {
    const button = event.target.closest('button:not(:disabled)');
    if (!button) return;
    if (audio.ready) {
      if (button.matches('#filter-toggle, #clear-filters, [data-edit-id], [data-place-id]')) audio.play('tap');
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
    // The notice is centred with translate, so its rise keeps the -50% while it lifts.
    if (settings.effects) toast.animate([{ opacity: 0, translate: '-50% 7px' }, { opacity: 1, translate: '-50% 0' }],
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
    const root = document.documentElement;
    root.dataset.screen = screen;
    root.lang = settings.language;
    root.dir = settings.language === 'ar' ? 'rtl' : 'ltr';
    root.dataset.theme = settings.theme;
    document.querySelector('meta[name="theme-color"]').content = settings.theme === 'dark' ? '#0c0930' : '#1f9dff';
    root.classList.toggle('motion-off', !settings.effects);
  }

  function starRating(count, className) {
    return '<span class="star-rating ' + className + '" role="img" aria-label="' + t('rating') + ' ' + count + ' / 3">' +
      icon('star').repeat(count) +
      (count < 3 ? '<span class="empty-stars" aria-hidden="true">' + icon('star').repeat(3 - count) + '</span>' : '') +
      '</span>';
  }

  function bestStars(index) {
    return ratings.get(index) || (solved.has(index) ? 3 : 0);
  }

  const gateText = gate => t('starGate').replace('{need}', gate.need).replace('{from}', gate.from + 1)
    .replace('{to}', gate.from + gateSize).replace('{next}', gate.at + 1);

  function cardState(index, campaign) {
    const stars = campaign ? campaignRatings[index] : bestStars(index);
    const gated = campaign ? index > nextCampaign() : !canPlay(index);
    return { stars, gated, locked: !allStages && gated, state: gated ? (allStages ? 'practice' : 'locked') : stars ? 'cleared' : 'open' };
  }

  const cardAction = { open: ['play', 'actPlay'], cleared: ['restart', 'actReplay'], locked: ['lock', 'lockedRound'], practice: ['play', 'actPractice'] };

  // Gallery card: the artwork first, then number, name, difficulty and outcome; the corner coin says what a tap does.
  function cards(entries, campaign) {
    return entries.map(index => {
      const level = (campaign ? campaignLevels : levels)[index];
      const { stars, locked, state } = cardState(index, campaign);
      const name = campaign ? campaignName(index) : challengeName(index);
      const [symbol, action] = cardAction[state];
      const gate = campaign && state === 'locked' ? starGate() : null;
      const hint = state === 'locked' ? gate?.at === index ? gateText(gate) : t('lockedHint').replace('{n}', index) : t(action);
      return '<button type="button" class="level-card card is-' + state + '" data-' + (campaign ? 'campaign' : 'level') + '="' + index +
        '" title="' + escapeHTML(name) + '" aria-label="' + escapeHTML(t('mapRound') + ' ' + (index + 1) + sep() + name + sep() +
        (stars ? t('rating') + ' ' + stars + ' / 3' + sep() : '') + hint) + '"' + (locked ? ' disabled' : '') + '>' +
        '<span class="card-art"><img src="' + image(level) + '" loading="lazy" decoding="async" alt="" draggable="false"></span>' +
        '<span class="card-head"><b class="card-num num" dir="ltr">' + (index + 1) + '</b><span class="card-name">' + escapeHTML(name) + '</span></span>' +
        '<span class="card-foot">' + grade(level) + (stars && !locked ? starRating(stars, 'card-stars') :
          state === 'locked' ? '<span class="card-lock">' + escapeHTML(hint) + '</span>' : '') + '</span>' +
        '<span class="card-act" aria-hidden="true">' + icon(symbol) + '</span></button>';
    }).join('');
  }

  // Campaign totals shown on the profile card and in the profile sheet.
  const campaignTotals = () => ({
    cleared: campaignRatings.filter(Boolean).length,
    stars: campaignRatings.reduce((sum, stars) => sum + (stars || 0), 0),
  });
  const playerName = () => profile.name || t('defaultPlayer');

  function profileCard() {
    const { cleared, stars } = campaignTotals();
    return art('avatar.webp', ' class="profile-avatar"') + '<span class="profile-text"><b class="profile-name" dir="auto">' +
      escapeHTML(playerName()) + '</b><span class="profile-line"><span class="profile-stars">' + icon('star') + '<b dir="ltr">' + stars +
      '</b></span><span class="profile-bar" aria-hidden="true"><i style="width:' + cleared + '%"></i><b dir="ltr">' + cleared + ' / ' +
      campaignLevels.length + '</b></span></span></span>';
  }

  function titleScreen() {
    app.replaceChildren(document.getElementById('title-template').content.cloneNode(true));
    // Every control is icon-only: a glyph or a 3D picture, named for assistive technology and in the tooltip.
    for (const control of app.querySelectorAll('[data-label]')) {
      const label = t(control.dataset.label);
      control.innerHTML = control.dataset.art ? art(control.dataset.art) : icon(control.dataset.icon);
      control.setAttribute('aria-label', label);
      control.title = label;
    }
    const card = document.getElementById('title-profile');
    card.innerHTML = profileCard();
    card.ariaLabel = card.title = t('profile') + sep() + playerName();
    document.getElementById('title-coins').outerHTML = coinPill('title-coins');
    click('title-play', () => showCustomMap(false));
    click('title-settings', openSettings);
    click('title-community', () => showCustomMap(true));
    click('title-store', () => openStore());
    click('title-profile', openProfile);
    click('title-logo', tapHomeLogo);
  }

  let personalAnchor = null;
  let personalFocus = null;
  try {
    const saved = JSON.parse(sessionStorage.getItem('pixel-eaters-trail-position'));
    if (saved && Number.isFinite(saved.anchor) && saved.anchor >= 0 && saved.anchor <= personalLimit) {
      personalAnchor = saved.anchor;
      personalFocus = Number.isSafeInteger(saved.slot) ? saved.slot : null;
    }
  } catch {
    // Without session storage the map simply opens at its first round.
  }
  function rememberPersonal(anchor, slot) {
    personalAnchor = anchor;
    personalFocus = Number(slot);
    try {
      sessionStorage.setItem('pixel-eaters-trail-position', JSON.stringify({ anchor, slot: personalFocus }));
    } catch {
      // The position is still kept for this visit.
    }
  }
  let returnRoute = null;
  const allStagesReturn = () => Boolean(returnRoute?.unlocked);
  const returnLabel = () => returnRoute && returnRoute.screen !== 'home' ? 'backToGallery' : 'backToMap';
  const returnGlyph = () => returnRoute && returnRoute.screen !== 'home' ? 'grid' : 'map';

  // A seeded generator keeps every map's fog identical from visit to visit.
  function seeded(seed) {
    return () => {
      seed = seed + 0x6D2B79F5 | 0;
      let value = Math.imul(seed ^ seed >>> 15, 1 | seed);
      value = value + Math.imul(value ^ value >>> 7, 61 | value) ^ value;
      return ((value ^ value >>> 14) >>> 0) / 4294967296;
    };
  }

  // The pixel band over the unexplored road: soft squares of several sizes and tints. It is solid from the top of the
  // screen, behind the header and the title plaque, and thins out along a ragged lower edge. A veil of the page
  // background behind the squares hides the far end of the road.
  function pixelFog(width, band, seed, head) {
    const rand = seeded(seed);
    const cell = width < 520 ? 12 : 14;
    const lip = Math.max(cell * 2, band - head);
    const phases = [rand() * 6.3, rand() * 6.3, rand() * 6.3];
    const edge = x => head + lip * (.54 + .16 * Math.sin(x / cell * .23 + phases[0]) + .1 * Math.sin(x / cell * .61 + phases[1]) +
      .06 * Math.sin(x / cell * 1.37 + phases[2]));
    const squares = [];
    for (let n = Math.round(width * band / (cell * cell) * 1.6); n > 0; n--) {
      const x = rand() * width, y = rand() * band, depth = (y - edge(x)) / cell;
      if (rand() > (depth < 0 ? .95 : .78 * Math.exp(-depth * .7))) continue;
      const size = cell * (depth < -1.2 ? .45 + rand() * .85 : .26 + rand() * .55);
      squares.push([size, x - size / 2, y - size / 2, 'abcde'[Math.floor(rand() * 5)], depth < -1.2 ? .7 + rand() * .3 : .35 + rand() * .5, rand() < .05]);
    }
    // Larger squares sit behind the small ones, which keeps the band deep rather than flat.
    squares.sort((a, b) => b[0] - a[0]);
    return '<svg width="' + Math.ceil(width) + '" height="' + band + '" viewBox="0 0 ' + Math.ceil(width) + ' ' + band + '">' +
      squares.map(([size, x, y, tone, alpha, twinkle]) => '<rect class="f-' + tone + (twinkle ? ' tw' : '') + '" x="' + x.toFixed(1) +
        '" y="' + y.toFixed(1) + '" width="' + size.toFixed(1) + '" height="' + size.toFixed(1) + '" rx="' + (size * .24).toFixed(1) +
        '" opacity="' + alpha.toFixed(2) + '"/>').join('') + '</svg>';
  }

  const revealedRounds = {};
  const lastPlayed = {};
  const trailOffset = {};
  const fogSeeds = { campaign: 11, challenge: 29, personal: 47 };
  let mapResize = null;

  function home() {
    const personal = customMap, campaign = campaignMap;
    const kind = personal ? 'personal' : campaign ? 'campaign' : 'challenge';
    const entries = assignedRounds();
    const total = campaign ? campaignLevels.length : levels.length;
    const available = campaign ? nextCampaign() : nextLevel;
    const gate = campaign ? starGate() : null;
    const target = personal ? Math.max(0, Math.floor(personalAnchor ?? personalStart)) :
      gate ? weakestRound(gate.from) : Math.min(available, total - 1);
    const title = t(personal ? 'community' : campaign ? 'stages' : 'challenges');
    app.innerHTML =
      '<section class="map map-' + kind + '" id="map-screen" aria-labelledby="map-heading">' +
      '<div class="map-stage"><div class="map-view"><div class="trail-scroll" tabindex="0" role="region" aria-label="' + title + '">' +
      '<div class="trail-road"></div></div></div><div class="trail-mist map-fog" aria-hidden="true"></div></div>' +
      '<header class="map-head"><div class="top-bar">' + btn('map-title', t('titleScreen'), 'left') + '<span class="bar-gap"></span>' +
      coinPill('map-coins') + btn('map-settings', t('settings'), 'gear') + '</div>' +
      '<div class="plaque map-plaque"><button type="button" id="home-logo" class="map-logo" aria-label="Pixel Eaters">' +
      '<img src="assets/interface/ui/peek.webp" alt="" width="243" height="168" draggable="false"></button><h1 id="map-heading">' + title + '</h1></div></header>' +
      '<footer class="map-foot">' + (personal ? btn('home-gallery', t('communityGallery'), 'grid', 'cream', 'l') +
        btn('create-here', t('createRound'), 'plus', 'gold', 'xl') : playKey('play-now', t('playStage').replace('{n}', target + 1))) +
      '</footer></section>';
    const map = app.querySelector('.map'), head = map.querySelector('.map-head'), foot = map.querySelector('.map-foot');
    const view = map.querySelector('.map-view'), mist = map.querySelector('.map-fog');
    const scroller = map.querySelector('.trail-scroll'), road = scroller.firstElementChild;
    const limit = personalLimit;
    let low = personal ? Math.max(0, target - 36) : 0;
    let high = personal ? Math.min(limit, target + 36) : Math.min(total - 1, available + 5);
    const fog = !personal && high < total - 1, finished = !personal && !fog;
    // The road zig-zags: every round sits on the other side of the one before it, a little further in or out.
    const zig = [-15, 17, -18, 14, -13, 18, -17, 15];
    const x = i => 50 + zig[i % zig.length];
    let step = 80, sky = 0, pad = 0, floor = 0, fogKey = '';

    // The road fills the screen. The header floats inside the pixel band and the footer over the foot of the road,
    // so spacing follows the room left between them: six rounds always fit under the band whatever the screen.
    function geometry() {
      const height = scroller.clientHeight;
      const short = height < 460;
      const top = map.getBoundingClientRect().top;
      const headBottom = Math.round(head.getBoundingClientRect().bottom - top);
      // Notices on the map appear under the plaque, never over the coins or the settings key.
      document.documentElement.style.setProperty('--map-head', Math.round(top + headBottom) + 'px');
      // On short landscape screens the footer becomes a rail at the side and leaves the whole height to the road.
      const rail = getComputedStyle(foot).flexDirection === 'column';
      floor = rail ? height : Math.round(foot.getBoundingClientRect().top - top);
      // The band runs from the top of the screen to well below the title plaque, so it reads as one whole cloud of pixels.
      const band = headBottom + Math.round(Math.min(132, Math.max(short ? 26 : 66, height * .1)));
      // The highest visible round must clear the band completely, so the band never covers a number.
      const puck = short ? 42 : innerWidth >= 1000 && innerHeight >= 760 ? 68 : Math.min(66, Math.max(54, innerWidth * .146));
      const finish = finished ? 78 : 0;
      step = personal ? Math.min(112, Math.max(short ? 50 : 62, Math.floor((floor - headBottom) / 6.6))) :
        Math.min(120, Math.max(short ? 40 : 50, Math.floor((floor - band - 6 - finish) / 6.55)));
      sky = Math.round(band + Math.max(6, puck * .62 - step / 2)) + finish;
      pad = Math.round(height - floor + step * .55);
      view.classList.toggle('is-short', short);
      mist.style.height = band + 'px';
      // The veil behind the squares is solid down past the plaque, then fades, so the road sinks into the pixels.
      mist.style.setProperty('--veil-solid', Math.round(headBottom + (band - headBottom) * .42) + 'px');
      const width = Math.ceil(mist.clientWidth);
      if (fogKey !== width + ':' + band) {
        fogKey = width + ':' + band;
        mist.innerHTML = pixelFog(width, band, fogSeeds[kind], headBottom);
      }
    }

    function draw() {
      const ghost = Number(fog);
      const height = (high - low + 1) * step + sky + pad;
      let rows = '', path = '';
      for (let i = low; i <= high + ghost; i++) {
        const pos = x(i), y = height - pad - (i - low + .5) * step;
        path += i === low ? 'M' + pos + ' ' + (low ? height : y + pad) + ' L' + pos + ' ' + y : ' L' + pos + ' ' + y;
        // Past the last visible round the road keeps climbing into the band.
        if (i > high) {
          path += ' L' + pos + ' 0';
          break;
        }
        const entry = personal && entries.get(i);
        const stars = personal ? entry?.stars : campaign ? campaignRatings[i] : bestStars(i);
        const state = personal ? entry ? stars ? 'cleared' : 'open' : 'empty' : i > available ? 'locked' : stars ? 'cleared' : 'open';
        const here = !personal && i === target;
        const gated = gate?.at === i;
        const attr = personal ? entry ? 'data-map-round data-custom-id="' + escapeHTML(entry.id) + '"' : 'data-create-round="' + i + '"' :
          (campaign ? 'data-campaign' : 'data-level') + '="' + i + '"';
        const status = gated ? gateText(gate) : t(state === 'empty' ? 'createRound' : state === 'locked' ? 'lockedRound' : state === 'cleared' ? 'completed' : 'openRound');
        const name = personal ? entry?.name || '' : campaign ? campaignName(i) : challengeName(i);
        const side = pos > 50 ? 'on-left' : 'on-right';
        rows += '<div class="trail-stop is-' + state + (here ? ' is-here' : '') + (gated ? ' is-gate' : '') + '" style="left:' + pos + '%;top:' + y + 'px">' +
          '<button type="button" class="stop-token" ' + attr + ' data-slot="' + i + '" aria-label="' +
          escapeHTML(t('mapRound') + ' ' + (i + 1) + (name ? sep() + name : '') + sep() + status) + '"' +
          (name ? ' title="' + escapeHTML(name) + '"' : '') + (state === 'locked' ? ' disabled' : '') +
          '><b class="stop-num" dir="ltr">' + (i + 1) + '</b>' +
          (state === 'open' ? '' : '<i class="stop-badge">' + icon({ locked: 'lock', empty: 'plus', cleared: 'check' }[state]) + '</i>') +
          '</button>' + (stars ? starRating(stars, 'trail-stars') : '') +
          (gated ? '<span class="stop-gate" aria-hidden="true">' + icon('star') + '<b dir="ltr">' + gate.have + ' / ' + gate.need + '</b></span>' : '') +
          (here ? '<span class="stop-here" aria-hidden="true">' + t(gate ? 'improveStars' : 'currentStage') + '</span>' : '') +
          (name ? '<span class="stop-name ' + side + '" aria-hidden="true">' + escapeHTML(name) + '</span>' : '') +
          (entry ? '<button type="button" class="trail-edit ' + (side === 'on-left' ? 'on-right' : 'on-left') + '" data-edit-id="' +
            escapeHTML(entry.id) + '" aria-label="' + escapeHTML(t('editRound') + sep() + entry.name) + '" title="' +
            escapeHTML(t('editRound')) + '">' + icon('pencil') + '</button>' : '') + '</div>';
      }
      if (personal && high < limit) path += ' L' + x(high) + ' 0';
      const line = name => '<path class="' + name + '" d="' + path + '"/>';
      road.style.height = height + 'px';
      road.innerHTML = '<svg class="trail-line" aria-hidden="true" viewBox="0 0 100 ' + height + '" preserveAspectRatio="none">' +
        line('road-shadow') + line('road-rim') + line('road-side') + line('road-edge') + line('road-face') + line('road-line') + '</svg>' +
        (finished ? '<p class="trail-finish" style="top:' + Math.round(sky - 46) + 'px">' + icon('cup') + '<span>' + t('trailComplete') + '</span></p>' : '') + rows;
    }

    geometry();
    draw();
    const bottomOffset = () => (road.offsetHeight - scroller.clientHeight - scroller.scrollTop) / step + low;
    const position = n => { scroller.scrollTop = road.offsetHeight - scroller.clientHeight - (n - low) * step; };
    const yOf = i => road.offsetHeight - pad - (i - low + .5) * step;
    // The first view shows the band and the rounds below it, with the frontier round low on the board above the footer.
    const focus = personal ? target : Math.min(available, total - 1);
    const frontier = () => Math.max(0, yOf(focus) + step * .85 - floor);
    const previous = revealedRounds[kind], previousView = trailOffset[kind];
    const revealing = !personal && previous !== undefined && available > previous;
    if (personal) position(personalAnchor ?? target);
    else if (!revealing && previousView !== undefined) position(previousView);
    else scroller.scrollTop = frontier();
    mapResize = () => {
      const anchor = bottomOffset();
      geometry();
      draw();
      position(anchor);
    };
    if (!personal) {
      revealedRounds[kind] = available;
      if (revealing) {
        const fresh = [];
        for (let i = Math.max(previous + 6, low); i <= high; i++) {
          const stop = road.querySelector('[data-slot="' + i + '"]')?.parentElement;
          if (stop) {
            stop.classList.add('revealed');
            fresh.push(stop);
          }
        }
        announce('roadAhead');
        if (settings.effects && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
          // The road rolls toward the player by the rounds just won, and the next stretch leaves the band.
          const same = road.offsetHeight - scroller.clientHeight - (previousView - low) * step;
          const shift = Math.max(0, same - scroller.scrollTop);
          if (shift) road.animate([{ transform: 'translateY(' + -shift + 'px)' }, { transform: 'none' }],
            { duration: 1100, easing: 'cubic-bezier(.3,.7,.2,1)' });
          fresh.forEach((stop, n) => stop.animate([{ opacity: 0, scale: .35 }, { opacity: 1, scale: 1 }],
            { duration: 560, delay: 560 + n * 120, easing: 'cubic-bezier(.2,1.4,.4,1)', fill: 'backwards' }));
          road.querySelector('[data-slot="' + available + '"]')?.animate([{ scale: 1 }, { scale: 1.18 }, { scale: 1 }],
            { duration: 560, delay: 1150 });
        }
      }
      trailOffset[kind] = bottomOffset();
      map.addEventListener('click', () => { trailOffset[kind] = bottomOffset(); }, true);
      // Back from a round, focus the stop just played; if it is out of view, focus the open round instead.
      if (lastPlayed[kind] !== undefined) {
        const box = scroller.getBoundingClientRect(), shown = element => {
          const rect = element?.getBoundingClientRect();
          return rect && rect.top >= box.top && rect.bottom <= box.bottom;
        };
        const played = road.querySelector('[data-slot="' + Math.min(lastPlayed[kind], high) + '"]');
        (shown(played) ? played : road.querySelector('[data-slot="' + target + '"]'))?.focus({ preventScroll: true });
      }
      click('play-now', () => start(target, false, null, campaign));
    } else {
      scroller.onscroll = () => {
        const anchor = bottomOffset();
        if ((scroller.scrollTop < step * 3 && high < limit) ||
            (scroller.scrollTop + scroller.clientHeight > road.offsetHeight - step * 3 && low > 0)) {
          low = Math.max(0, Math.floor(anchor) - 36);
          high = Math.min(limit, Math.ceil(anchor) + 36);
          draw();
          position(anchor);
        }
        personalAnchor = bottomOffset();
      };
      bindTrailGestures(scroller, element => {
        rememberPersonal(bottomOffset(), element.dataset.slot);
        const entry = customLevels.get(element.dataset.customId);
        if (entry) openCustomLevel(entry.slot, entry);
      });
      scroller.addEventListener('click', event => {
        const stop = event.target.closest('.trail-stop');
        if (stop) rememberPersonal(bottomOffset(), stop.querySelector('[data-slot]').dataset.slot);
      }, true);
      if (personalFocus !== null) road.querySelector('[data-slot="' + personalFocus + '"]')?.focus({ preventScroll: true });
      click('home-gallery', () => navigate('my-levels'));
      // The footer key creates a round in the lowest free slot on screen.
      click('create-here', () => {
        let slot = Math.max(0, Math.ceil(bottomOffset() - .3));
        while (entries.has(slot) && slot < limit) slot++;
        rememberPersonal(bottomOffset(), slot);
        openCustomLevel(slot);
      });
    }
    click('map-title', () => navigate('title'));
    click('map-settings', openSettings);
    click('home-logo', tapHomeLogo);
  }

  // The lift that ends a long press must not land on the editor it has just opened. Only the one click that the lift
  // itself produces is dropped: a fresh press, or a moment without a click, stands the guard down.
  function swallowLift() {
    const disarm = () => {
      document.removeEventListener('click', swallow, true);
      document.removeEventListener('pointerdown', disarm, true);
    };
    const swallow = event => {
      if (!event.detail) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      disarm();
    };
    const later = () => setTimeout(disarm, 350);
    document.addEventListener('click', swallow, true);
    document.addEventListener('pointerdown', disarm, true);
    document.addEventListener('pointerup', later, { capture: true, once: true });
    document.addEventListener('pointercancel', later, { capture: true, once: true });
  }

  function bindTrailGestures(scroller, edit) {
    let press, timer, suppress=false;
    const clear=()=>{ clearTimeout(timer); press=null; };
    scroller.addEventListener('pointerdown',e=>{
      clear(); suppress=false;
      if(!e.isPrimary || e.button!==0)return;
      const node=e.target.closest('[data-map-round]');
      press={id:e.pointerId,x:e.clientX,y:e.clientY,top:scroller.scrollTop};
      if(node) timer=setTimeout(()=>{suppress=true;clear();edit(node);swallowLift();},550);
    });
    scroller.addEventListener('pointermove',e=>{
      if(!press || e.pointerId!==press.id)return;
      if(Math.hypot(e.clientX-press.x,e.clientY-press.y)>8) {
        clearTimeout(timer);suppress=true;
        if(e.pointerType==='mouse') { scroller.setPointerCapture(e.pointerId);scroller.scrollTop=press.top+press.y-e.clientY; }
      }
    });
    scroller.addEventListener('pointerleave',()=>{if(!suppress)clear();});
    scroller.addEventListener('pointerup',clear);
    scroller.addEventListener('pointercancel',()=>{suppress=true;clear();});
    scroller.addEventListener('contextmenu',e=>{if(e.target.closest('[data-map-round]'))e.preventDefault();});
    scroller.addEventListener('click',e=>{if(suppress && e.detail){e.preventDefault();e.stopImmediatePropagation();}suppress=false;},true);
  }

  function customCards(entries) {
    return entries.map(entry => {
      const placed = entry.slot !== undefined;
      const id = escapeHTML(entry.id);
      const stale = entry.level.extractionVersion !== window.PixelCustomLevel.extractionVersion && entry.original;
      return '<article class="level-card card custom-card is-' + (entry.stars ? 'cleared' : 'open') + '">' +
        '<button type="button" class="card-hit" data-custom-id="' + id + '" title="' + escapeHTML(entry.name) + '" aria-label="' +
        escapeHTML(entry.name + sep() + (placed ? slotLabel(entry.slot) : t('unassigned')) + sep() + t(entry.stars ? 'actReplay' : 'actPlay')) + '">' +
        '<span class="card-art"><img src="' + image(entry.level) + '" loading="lazy" decoding="async" alt="" draggable="false"></span>' +
        '<span class="card-head"><b class="card-num num' + (placed ? '' : ' is-loose') + '" dir="ltr">' + (placed ? entry.slot + 1 : '—') +
        '</b><span class="card-name">' + escapeHTML(entry.name) + '</span></span><span class="card-foot">' + grade(entry.level) +
        (entry.stars ? starRating(entry.stars, 'card-stars') : '') + '</span><span class="card-act" aria-hidden="true">' +
        icon(entry.stars ? 'restart' : 'play') + '</span></button><div class="card-tools">' +
        btn('', t('editRound') + sep() + entry.name, 'pencil', 'violet', 's', ' data-edit-id="' + id + '"') +
        btn('', t(placed ? 'moveRound' : 'placeLevel') + sep() + entry.name, 'pin', 'teal', 's', ' data-place-id="' + id + '"') +
        (stale ? btn('', t('refreshPalette') + sep() + entry.name, 'sparkle', 'gold', 's', ' data-refresh-id="' + id + '"') : '') +
        '</div></article>';
    }).join('');
  }

  function showCustomMap(enabled) {
    campaignMap = !enabled;
    customMap = enabled;
    navigate('home');
  }

  // Sheets share one frame: a ribbon title over a raised panel, an optional peeking predator and a red close button.
  function sheetTitle(title, art) {
    return '<h2 class="plaque sheet-title">' + (art ? '<img class="sheet-art" src="assets/interface/ui/' + art + '" alt="" draggable="false">' : '') +
      '<span>' + title + '</span></h2>';
  }
  function closeButton(id) {
    return '<span class="sheet-close">' + btn(id, t('close'), 'close', 'red', 's') + '</span>';
  }
  function submitButton(id, label) {
    return '<button' + (id ? ' id="' + id + '"' : '') + ' type="submit" class="btn act b-gold btn-xl act-main" aria-label="' + escapeHTML(label) +
      '" title="' + escapeHTML(label) + '">' + icon('check') + '</button>';
  }

  function openRoundPlacement(entry) {
    const assigned = entry.slot !== undefined;
    showDialog('placement', '<div class="sheet panel">' + sheetTitle(t('placeLevel')) + closeButton('close-placement') +
      '<form class="sheet-form"><p class="sheet-round">' + escapeHTML(entry.name) + '</p><label class="field">' + t('roundNumber') +
      '<input type="number" dir="ltr" name="mapRound" inputmode="numeric" min="1" max="' + (personalLimit + 1) + '" step="1" value="' +
      (assigned ? entry.slot + 1 : 1) + '" required></label><p class="status-line" role="status"></p><div class="sheet-actions">' +
      (assigned ? act('remove-placement', t('unplaceLevel'), 'unpin') : '') + submitButton('save-placement', t('save')) + '</div></form></div>');
    click('close-placement', closeDialog);
    const form = dialog.querySelector('form');
    const status = form.querySelector('[role=status]');
    async function place(slot) {
      const buttons = [...form.querySelectorAll('button')];
      if (buttons.some(button => button.disabled)) return;
      buttons.forEach(button => { button.disabled = true; });
      try {
        const updated = await customStore.place(entry.id, slot);
        customLevels.set(entry.id, updated);
        if (slot !== undefined) {
          personalStart = Math.max(0, slot - 2);
          personalAnchor = Math.max(0, slot - 2);
          personalFocus = slot;
        }
        if (!form.isConnected || modal !== 'placement') return;
        closeDialog();
        libraryResize?.();
      } catch (error) {
        status.textContent = t(error?.name === 'ConstraintError' ? 'slotTaken' : 'saveCustomError');
        buttons.forEach(button => { button.disabled = false; });
      }
    }
    form.onsubmit = event => {
      event.preventDefault();
      if (form.reportValidity()) void place(form.elements.mapRound.valueAsNumber - 1);
    };
    if (assigned) click('remove-placement', () => place(undefined));
  }

  let libraryCleanup = null;
  function library() {
    const personal = screen === 'my-levels';
    const campaign = screen === 'campaign-gallery';
    const kind = personal ? 'mine' : campaign ? 'campaign' : 'challenge';
    const state = personal ? myLibraryState : campaign ? campaignLibraryState : libraryState;
    const collection = () => personal ? [...customLevels.values()].sort((a, b) => a.createdAt - b.createdAt) :
      campaign ? campaignLevels : levels;
    const orders = ['numberUp', 'numberDown', 'gradeUp', 'gradeDown'];
    const ranges = Array.from({ length: 10 }, (_, i) => (i * 10 + 1) + '–' + (i * 10 + 10));
    const title = t(personal ? 'community' : campaign ? 'stageGallery' : 'challengeGallery');
    const select = (id, label, options) => '<label class="field"><span>' + t(label) + '</span><select id="' + id +
      '" class="field-select">' + options + '</select></label>';
    const pressed = value => ' aria-pressed="' + value + '"';
    app.innerHTML = '<section class="gallery gallery-' + kind + (allStages ? ' is-full' : '') + '" aria-labelledby="gallery-title">' +
      '<header class="gal-head"><div class="top-bar">' + btn('gallery-home', t('titleScreen'), 'left') + '<span class="bar-gap"></span>' +
      btn('gallery-settings', t('settings'), 'gear') + '</div>' +
      '<div class="gal-title"><h1 id="gallery-title" class="plaque"><span>' + title + '</span></h1>' +
      // The hidden gallery holds the stages and the challenges side by side; two icon keys switch between them.
      (allStages ? '<div class="gal-tabs" role="group" aria-label="' + t('stageGallery') + '">' +
        btn('tab-campaign', t('stages'), 'map', 'cream', 'm', pressed(campaign)) +
        btn('tab-challenges', t('challenges'), 'cup', 'cream', 'm', pressed(!campaign)) + '</div>' : '') +
      '<p id="results-count" class="gal-count" aria-live="polite"></p></div></header>' +
      (allStages ? '<p class="gal-note" role="note">' + icon('sparkle') + '<span>' + t('fullGalleryNote') + '</span></p>' : '') +
      // Community: the studio card leads to the editor.
      (personal ? '<div class="studio panel">' + art('pencil.webp', ' class="studio-art"') + '<p class="studio-text"><b>' + t('studio') +
        '</b><span>' + t('studioNote') + '</span></p>' + btn('create-level', t('createStage'), 'plus', 'gold', 'l') + '</div>' : '') +
      '<div class="gal-dock"><div class="gal-filters panel" id="catalog-filters">' +
      select('category', personal ? 'placement' : 'typeLabel', '<option value="">' + t(personal ? 'allPlacements' : 'category') + '</option>' +
        (personal ? ['assignedOnly', 'unassigned'] : categories).map(key => '<option value="' + key + '">' + t(key) + '</option>').join('')) +
      select('difficulty', 'difficulty', '<option value="">' + t('allGrades') + '</option><optgroup label="' + t('bands') + '">' +
        ranges.map((range, i) => '<option value="range-' + i + '">' + range + '</option>').join('') + '</optgroup><optgroup label="' +
        t('exactGrades') + '">' + Array.from({ length: 100 }, (_, i) => '<option value="' + (i + 1) + '">' + (i + 1) + '</option>').join('') +
        '</optgroup>') +
      select('order', 'order', orders.map(key => '<option value="' + key + '">' + t(key) + '</option>').join('')) +
      '<div class="gal-filter-actions">' + btn('random', t('random'), 'dice', 'gold') + btn('clear-filters', t('clearFilters'), 'close', 'red') +
      '</div></div><div class="gal-tools" role="search"><label class="gal-search">' + icon('search') +
      '<input id="level-search" type="search" enterkeyhint="search" autocomplete="off" placeholder="' + t('searchCustom') +
      '" aria-label="' + t('searchLabel') + '"></label>' +
      btn('filter-toggle', t('filters'), 'filter', 'cream', 'm', ' aria-controls="catalog-filters" aria-expanded="false"')
        .replace('</button>', '<b id="filter-dot" class="gal-dot" hidden></b></button>') + '</div></div>' +
      '<div class="gal-grid" id="level-cards"></div><div class="gal-more" aria-hidden="true"></div></section>';
    const controls = { query: document.getElementById('level-search'), category: document.getElementById('category'),
      difficulty: document.getElementById('difficulty'), order: document.getElementById('order') };
    const filterToggle = document.getElementById('filter-toggle');
    const randomButton = document.getElementById('random');
    const grid = document.getElementById('level-cards');
    const more = app.querySelector('.gal-more');
    click('gallery-home', () => navigate('title'));
    click('gallery-settings', openSettings);
    if (personal) click('create-level', () => openCustomLevel());
    if (allStages) {
      click('tab-campaign', () => { if (!campaign) navigate('campaign-gallery', true); });
      click('tab-challenges', () => { if (campaign) navigate('levels', true); });
    }

    const playable = index => personal || allStages || (campaign ? index <= nextCampaign() : canPlay(index));

    function setExpanded() {
      filterToggle.setAttribute('aria-expanded', state.expanded);
      filterToggle.setAttribute('aria-pressed', state.expanded);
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
        const number = personal ? (item.slot === undefined ? '' : String(item.slot + 1)) : String(index + 1);
        const matchesSearch = !query || number === query ||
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

    // One continuous grid: cards are added a few rows at a time as the player nears the end.
    let entries = [], items = [], rendered = 0;
    const batch = () => {
      const width = grid.clientWidth || innerWidth;
      return Math.max(24, Math.floor((width + 14) / (width < 560 ? 150 : 200)) * 6);
    };
    function renderMore(count) {
      const next = entries.slice(rendered, rendered + count);
      if (!next.length) return;
      grid.insertAdjacentHTML('beforeend', personal ? customCards(next.map(index => items[index])) : cards(next, campaign));
      rendered += next.length;
      state.rendered = rendered;
      more.hidden = rendered >= entries.length;
    }
    function fill() {
      let guard = 0;
      while (rendered < entries.length && more.getBoundingClientRect().top < innerHeight + 900 && guard++ < 40) renderMore(batch());
    }

    function update(keep = false) {
      items = collection();
      entries = matches(items);
      const playableCount = entries.filter(playable).length;
      randomButton.disabled = !playableCount;
      const filtered = Boolean(state.query.trim() || state.category || state.difficulty);
      html('results-count', personal
        ? t(filtered ? 'savedCountOf' : 'savedCount').replace('{n}', '<bdi dir="ltr">' + entries.length + '</bdi>').replace('{total}', items.length)
        : '<bdi dir="ltr">' + playableCount + ' / ' + entries.length + '</bdi> ' + t('availableStages'));
      document.getElementById('filter-dot').hidden = !(state.category || state.difficulty || state.order !== 'numberUp');
      document.getElementById('clear-filters').disabled = !(filtered || state.order !== 'numberUp');
      grid.innerHTML = '';
      rendered = 0;
      more.hidden = true;
      if (!entries.length) {
        const none = personal && !items.length;
        grid.innerHTML = '<div class="gal-empty panel">' + icon(none ? 'image' : 'search', 'gal-empty-icon') + '<p>' +
          t(none ? 'noCustom' : 'noResults') + '</p>' + (none ? btn('create-empty', t('createStage'), 'plus', 'green', 'l')
            : btn('clear-empty', t('clearFilters'), 'close', 'red', 'l')) + '</div>';
        document.getElementById('create-empty')?.addEventListener('click', () => openCustomLevel());
        document.getElementById('clear-empty')?.addEventListener('click', clearFilters);
        return;
      }
      renderMore(keep ? Math.max(batch(), state.rendered || 0) : batch());
      fill();
    }

    function clearFilters() {
      Object.assign(state, { query: '', category: '', difficulty: '', order: 'numberUp', rendered: 0, scroll: 0, focus: null });
      for (const [key, control] of Object.entries(controls)) control.value = state[key];
      update();
      controls.query.focus();
    }

    for (const [key, control] of Object.entries(controls)) {
      control.value = state[key];
      control[key === 'query' ? 'oninput' : 'onchange'] = () => {
        state[key] = control.value;
        state.rendered = 0;
        state.focus = null;
        update();
        if (scrollY > grid.offsetTop) scrollTo(0, Math.max(0, grid.offsetTop - 140));
      };
    }
    click('clear-filters', clearFilters);
    filterToggle.onclick = () => {
      state.expanded = !state.expanded;
      setExpanded();
    };
    click('random', () => {
      const pool = matches(collection()).filter(playable);
      if (!pool.length) return;
      const index = pool[Math.floor(Math.random() * pool.length)];
      rememberGallery();
      if (personal) start(-1, true, collection()[index].id);
      else start(index, allStages, null, campaign);
    });
    grid.addEventListener('click', event => {
      const card = event.target.closest('[data-campaign],[data-level],[data-custom-id],[data-edit-id],[data-place-id]');
      if (card) state.focus = card.dataset.campaign ?? card.dataset.level ?? card.dataset.customId ?? card.dataset.editId ?? card.dataset.placeId;
      rememberGallery();
    }, true);
    // On a mouse, a card leans toward the pointer like a picked-up tile.
    grid.addEventListener('pointermove', event => {
      if (event.pointerType !== 'mouse' || !settings.effects) return;
      const card = event.target.closest('.card');
      if (!card || card.matches(':disabled')) return;
      const box = card.getBoundingClientRect();
      card.style.setProperty('--rx', ((.5 - (event.clientY - box.top) / box.height) * 9).toFixed(2) + 'deg');
      card.style.setProperty('--ry', (((event.clientX - box.left) / box.width - .5) * 11).toFixed(2) + 'deg');
    });
    grid.addEventListener('pointerout', event => {
      const card = event.target.closest('.card');
      if (card && !card.contains(event.relatedTarget)) card.style.removeProperty('--rx'), card.style.removeProperty('--ry');
    });
    function rememberGallery() { state.scroll = scrollY; }
    const onScroll = () => fill();
    addEventListener('scroll', onScroll, { passive: true });
    libraryCleanup = () => removeEventListener('scroll', onScroll);
    libraryResize = () => update(true);
    libraryFill = fill;
    setExpanded();
    update(true);
    if (state.focus != null) {
      const target = grid.querySelector('[data-campaign="' + state.focus + '"],[data-level="' + state.focus + '"],[data-custom-id="' +
        CSS.escape(String(state.focus)) + '"]');
      target?.closest('.card')?.classList.add('is-recent');
      requestAnimationFrame(() => {
        if (state.scroll) scrollTo(0, state.scroll);
        target?.focus({ preventScroll: true });
      });
    }
  }

  function openCustomLevel(slot, existing=null) {
    const {detailedSizes,imageSize} = window.PixelCustomLevel;
    const origin=screen;
    const difficulty=existing?.level.targetDifficulty ?? existing?.level.difficulty ?? 25;
    const detail=String(existing?.level.pixelDetail ?? 'standard');
    showDialog('round-editor', '<div class="sheet panel editor-sheet">' + sheetTitle(t(existing ? 'editRound' : 'createRound')) +
      closeButton('close-custom') + '<p class="sheet-note">' + escapeHTML(slot === undefined ? t('myGallery') : slotLabel(slot)) + '</p>' +
      '<form id="round-form" class="sheet-form"><p class="sheet-step">' + t('imageStep') + '</p><label class="picker">' +
      '<img id="image-preview" alt="" hidden><span class="picker-empty">' + icon('image') + '<b>' + t('selectImage') + '</b></span>' +
      '<span class="picker-swap" aria-hidden="true">' + icon('image') + '</span>' +
      '<input name="picture" type="file" accept="image/png,image/jpeg,image/webp"' + (existing ? '' : ' required') + '></label>' +
      '<small class="field-hint">' + t('pictureSize').replace('{size}', imageSize + ' × ' + imageSize) + '</small>' +
      '<p class="sheet-step">' + t('setupStep') + '</p><label class="field">' + t('stageName') + '<input name="stageName" maxlength="60" value="' +
      escapeHTML(existing?.name || '') + '"></label><div class="field-pair"><label class="field">' + t('pixelDetail') +
      '<select name="pixelDetail" class="field-select">' + [...new Set(['standard', ...detailedSizes.map(String), detail])].map(n =>
        '<option value="' + escapeHTML(n) + '"' + (n === detail ? ' selected' : '') + '>' +
        (n === 'standard' ? t('standardDetail') : t('detailSize').replace('{size}', escapeHTML(n))) + '</option>').join('') +
      '</select></label><label class="field">' + t('targetDifficulty') + '<input name="difficulty" type="number" inputmode="numeric" min="1" max="100" value="' +
      difficulty + '" required></label></div><small class="field-hint">' + t('difficultyEstimate') + '</small>' +
      '<p class="status-line" role="status"></p><div class="sheet-actions">' + submitButton('save-custom', t('save')) + '</div></form></div>');
    const form=dialog.querySelector('form'), {picture,stageName,pixelDetail}=form.elements;
    const preview=form.querySelector('img'), status=form.querySelector('[role=status]'), save=form.querySelector('#save-custom');
    let url;
    function previewFile(file) {
      if(url) URL.revokeObjectURL(url);
      url=file?URL.createObjectURL(file):null;
      preview.hidden=!url&&!existing;
      preview.parentElement.classList.toggle('has-image', !preview.hidden);
      if(!preview.hidden) preview.src=url||image(existing.level);
    }
    previewFile(existing?.original);
    picture.onchange=()=>previewFile(picture.files[0]||existing?.original);
    dialog.addEventListener('close',()=>{if(url)URL.revokeObjectURL(url);},{once:true});
    let committing=false;
    const cancelCommit=e=>{if(committing)e.stopImmediatePropagation();if(committing)e.preventDefault();};
    dialog.addEventListener('cancel',cancelCommit,{capture:true});
    dialog.addEventListener('close',()=>dialog.removeEventListener('cancel',cancelCommit,true),{once:true});
    click('close-custom',()=>{if(!committing)closeDialog();});
    form.onsubmit=async e=>{
      e.preventDefault(); if(save.disabled||!form.reportValidity())return;
      save.disabled=true; status.textContent=t('creating');
      const file=picture.files[0]||existing?.original;
      const changed=!existing||picture.files.length||form.elements.difficulty.valueAsNumber!==difficulty||pixelDetail.value!==detail;
      const name=stageName.value.trim()||file?.name?.replace(/\.[^.]+$/,'').slice(0,60)||t('customLevel');
      try {
        const level=changed?await window.PixelCustomLevel.create(file,form.elements.difficulty.valueAsNumber,pixelDetail.value):existing.level;
        if(!form.isConnected||!dialog.open)return;
        const entry={...existing,id:existing?.id||crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2),
          createdAt:existing?.createdAt??Date.now(),name,original:file,level,stars:existing?.stars||0,...(slot===undefined?{}:{slot})};
        try {
          committing=true;
          const saved=existing?await customStore.edit(entry.id,{name,level,original:file}):(await customStore.add(entry),entry);
          customLevels.set(saved.id,saved);
        } catch(error) {
          committing=false;status.textContent=t(error?.name==='ConstraintError'?'slotTaken':'saveCustomError');save.disabled=false;return;
        }
        if(!form.isConnected||!dialog.open)return;
        if(!existing && origin==='my-levels') Object.assign(myLibraryState,{query:'',category:'',difficulty:'',order:'numberDown',rendered:0,focus:null,scroll:0});
        navigate(origin);announce('savedRound');
      } catch {status.textContent=t('customImageError');save.disabled=false;}
    };
  }

  let libraryResize = null;
  let libraryFill = null;
  let resizeFrame = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      if (isLibrary()) libraryFill?.();
      else if (screen === 'home') mapResize?.();
    });
  });

  function resetScreenHooks() {
    libraryCleanup?.();
    libraryCleanup = libraryResize = libraryFill = mapResize = null;
  }

  function renderScreen() {
    resetScreenHooks();
    if (screen === 'title') titleScreen();
    else if (screen === 'home') home();
    else library();
  }

  function navigate(target, unlocked = false) {
    if (screen === 'play' && target === 'home' && returnRoute) { target = returnRoute.screen; unlocked = returnRoute.unlocked; }
    closeDialog();
    audio.setPlaying(false);
    if (target !== screen) audio.play('navigate');
    document.getElementById('toast').textContent = '';
    current?.destroy();
    current = null;
    screen = target;
    allStages = isOfficialGallery(target) && unlocked;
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
    if (screen !== 'play') returnRoute = {screen, unlocked:allStages};
    resetScreenHooks();
    screen = 'play';
    header();
    if (index >= 0) lastPlayed[campaign ? 'campaign' : 'challenge'] = index;
    current = new Game(index, gallery, entry, campaign);
    current.mount();
    window.scrollTo(0, 0);
  }

  async function refreshPalette(button) {
    const entry = customLevels.get(button.dataset.refreshId);
    if (!entry?.original || button.disabled) return;
    button.disabled = true;
    button.classList.add('is-busy');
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
      button.classList.remove('is-busy');
    }
  }

  app.addEventListener('click', event => {
    const edit = event.target.closest('[data-edit-id]');
    if (edit) { const entry=customLevels.get(edit.dataset.editId); if(entry)openCustomLevel(entry.slot,entry); return; }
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

  const gameDialogs = ['pause', 'settings', 'advanced-settings', 'loss', 'win', 'store', 'profile', 'aid-offer'];
  let dialogReturnFocus = null;
  let settingsFromPause = false;

  function showDialog(kind, content) {
    if (!dialog.open) {
      const active = document.activeElement;
      dialogReturnFocus = active && active !== document.body && !dialog.contains(active) ? active : null;
    }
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
    (dialog.querySelector('[data-autofocus]') || dialog.querySelector('.sheet-actions .btn-xl'))?.focus();
    audio.setPlaying(false);
  }

  function restoreFocus() {
    const target = dialogReturnFocus?.isConnected ? dialogReturnFocus :
      screen === 'play' ? document.getElementById('play-pause') : screen === 'title' ? document.getElementById('title-settings') : null;
    dialogReturnFocus = null;
    target?.focus({ preventScroll: true });
  }

  function closeDialog() {
    const wasOpen = dialog.open;
    const wasPaused = gameDialogs.includes(modal);
    modal = '';
    settingsFromPause = false;
    if (dialog.open) dialog.close();
    if (wasOpen) restoreFocus();
    if (wasPaused) {
      current?.resume();
      audio.play('close');
    }
    if (current && !current.finished && !current.failed) audio.setPlaying(true);
  }

  dialog.addEventListener('cancel', event => {
    // A file picker inside the editor fires its own cancel event, which bubbles here; only the dialog's own Escape counts.
    if (event.target !== dialog) return;
    event.preventDefault();
    if (modal === 'win') navigate('home');
    else if (modal === 'loss') return;
    else if (modal === 'advanced-settings') openArtworkSettings();
    else if (modal === 'settings' && settingsFromPause) openPause();
    else closeDialog();
  });

  // The mascot leans over the top of every dialog; it cheers on a win.
  function mascot(pose = 'happy') {
    return '<span class="sheet-mascot" aria-hidden="true"><img src="assets/interface/ui/mascot-' + (pose === 'cheer' ? 'cheer' : 'happy') +
      '.webp" alt="" draggable="false"></span>';
  }

  function openPause() {
    if (!current || current.finished || current.failed) return;
    showDialog('pause', '<div class="sheet panel sheet-pause">' + mascot() + sheetTitle(t('pause')) + closeButton('close-pause') +
      '<span class="sheet-corner">' + btn('pause-settings', t('settings'), 'gear', 'cream', 's') + '</span>' +
      '<p class="sheet-round">' + escapeHTML(current.title) + '</p>' +
      '<div class="sheet-actions">' + act('pause-restart', t('restart'), 'restart') + act('resume', t('resume'), 'play', true, ' data-autofocus') +
      act('pause-map', t(returnLabel() === 'backToGallery' ? 'returnGallery' : 'returnMap'), returnGlyph()) + '</div></div>');
    click('resume', closeDialog);
    click('close-pause', closeDialog);
    click('pause-restart', () => start(current.index));
    click('pause-settings', () => { settingsFromPause = true; openArtworkSettings(); });
    click('pause-map', () => navigate('home'));
  }

  // A spent helper: one more for coins, as in the owner's reference. The round stays frozen while the sheet is open.
  function openAidOffer(key) {
    if (!current || current.finished || current.failed) return;
    const affordable = coins >= aidPrice;
    const price = t('buyFor').replace('{n}', aidPrice);
    showDialog('aid-offer', '<div class="sheet panel sheet-offer">' + mascot() + sheetTitle(t(key)) + closeButton('close-offer') +
      '<span class="offer-art">' + aidArt(key) + '</span><p class="sheet-round">' + t('noAidsLeft') + '</p>' +
      '<p class="sheet-note">' + t('getOneAid') + '</p><div class="sheet-actions">' +
      act('offer-store', t('openStore'), 'cart', false, affordable ? '' : ' data-autofocus') +
      '<button type="button" id="offer-buy" class="btn act b-gold btn-xl act-main act-price" aria-label="' + escapeHTML(price) + '" title="' +
      escapeHTML(price) + '"' + (affordable ? ' data-autofocus' : ' disabled') + '>' + art('coin.webp') + '<b dir="ltr">' + aidPrice + '</b></button></div>' +
      (affordable ? '' : '<p class="sheet-tip">' + t('notEnoughCoins') + '</p>') + '</div>');
    click('close-offer', closeDialog);
    click('offer-store', () => openStore());
    click('offer-buy', () => {
      const game = current;
      if (coins < aidPrice || !game) return;
      addCoins(-aidPrice);
      game.aids[key]++;
      game.bought[key] = (game.bought[key] || 0) + 1;
      audio.play('help');
      closeDialog();
      game.use(key);
    });
  }

  // The store. Coin packs and bundles are open in this build: a tap adds them at once and nothing is charged.
  // Helper packs cost coins and go to the bag, which refills a helper once a round's own supply is spent.
  const storeCatalog = {
    coins: [
      { id: 'coins-10k', coins: 10000, art: 'coins-s.webp' },
      { id: 'coins-50k', coins: 50000, art: 'coins-m.webp' },
      { id: 'coins-100k', coins: 100000, art: 'coins-pot.webp' },
    ],
    aids: [
      { id: 'aid-pick', aid: 'pick', count: 3, price: 300 },
      { id: 'aid-hint', aid: 'hint', count: 5, price: 400 },
      { id: 'aid-shuffle', aid: 'shuffle', count: 3, price: 300 },
    ],
    bundles: [
      { id: 'pack-basic', name: 'basicPack', coins: 20000, aids: { hint: 1, pick: 1, shuffle: 1 }, art: 'coins-l.webp' },
      { id: 'pack-plus', name: 'plusPack', coins: 50000, aids: { hint: 2, pick: 2, shuffle: 1 }, art: 'chest-violet.webp' },
      { id: 'pack-top', name: 'topPack', coins: 100000, aids: { hint: 4, pick: 3, shuffle: 3 }, art: 'chest-gold.webp' },
    ],
  };

  function buyItem(id) {
    const item = Object.values(storeCatalog).flat().find(entry => entry.id === id);
    if (!item) return false;
    if (item.price) {
      if (coins < item.price) {
        announce('notEnoughCoins');
        return false;
      }
      addCoins(-item.price);
    }
    if (item.coins) addCoins(item.coins);
    for (const [key, count] of Object.entries(item.aid ? { [item.aid]: item.count } : item.aids || {})) bag[key] += count;
    saveBag();
    purchases[id] = (purchases[id] || 0) + 1;
    saveLocal(purchasesKey, JSON.stringify(purchases));
    audio.play('help');
    announce('bought');
    current?.refreshAids();
    return true;
  }

  const bagStrip = () => '<div class="bag-strip" role="group" aria-label="' + t('bag') + '">' + icon('bag', 'bag-glyph') +
    bagAids.map(key => '<span class="bag-item" title="' + t(key) + '" aria-label="' + escapeHTML(t(key) + ' ' + bag[key]) + '">' + aidArt(key) +
      '<b dir="ltr">' + bag[key] + '</b></span>').join('') + '</div>';

  function openStore() {
    const section = (key, picture, cards) => '<section class="shop-section"><h3 class="shop-head">' + picture + '<span>' + t(key) +
      '</span></h3><div class="shop-row">' + cards + '</div></section>';
    const free = (id, label) => '<button type="button" class="btn act b-green shop-buy" data-buy="' + id + '" aria-label="' +
      escapeHTML(t('buy') + sep() + label) + '" title="' + escapeHTML(t('buy')) + '">' + icon('cart') + '</button>';
    const priced = (item, label) => '<button type="button" class="btn act b-gold shop-buy act-price" data-buy="' + item.id + '" aria-label="' +
      escapeHTML(t('buyFor').replace('{n}', formatCoins(item.price)) + sep() + label) + '" title="' + escapeHTML(t('buy')) + '"' +
      (coins < item.price ? ' disabled' : '') + '>' + art('coin.webp') + '<b dir="ltr">' + formatCoins(item.price) + '</b></button>';
    const coinCards = storeCatalog.coins.map(item => '<div class="shop-card">' + art(item.art, ' class="shop-art"') +
      '<b class="shop-amount" dir="ltr">' + formatCoins(item.coins) + '</b>' + free(item.id, t('coinAmount').replace('{n}', formatCoins(item.coins))) + '</div>').join('');
    const aidCards = storeCatalog.aids.map(item => '<div class="shop-card"><span class="shop-art aid-art">' + aidArt(item.aid) +
      '<b class="shop-times" dir="ltr">×' + item.count + '</b></span><span class="shop-name">' + t(item.aid) + '</span>' +
      priced(item, t(item.aid) + ' ×' + item.count) + '</div>').join('');
    // A bundle lists its coins and each helper it holds as pictures and numbers.
    const bundleCards = storeCatalog.bundles.map(item => '<div class="shop-card shop-bundle">' + art(item.art, ' class="shop-art"') +
      '<span class="shop-name">' + t(item.name) + '</span><span class="shop-lines"><span class="shop-line" title="' +
      escapeHTML(t('coinAmount').replace('{n}', formatCoins(item.coins))) + '">' + art('coin.webp') + '<b dir="ltr">' + formatCoins(item.coins) +
      '</b></span><span class="shop-line shop-aids" title="' + escapeHTML(t('aidAmount').replace('{n}', Object.values(item.aids).reduce((sum, count) => sum + count, 0))) +
      '">' + bagAids.map(key => '<span>' + aidArt(key) + '<b dir="ltr">' + item.aids[key] + '</b></span>').join('') + '</span></span>' +
      free(item.id, t(item.name) + sep() + t('coinAmount').replace('{n}', formatCoins(item.coins)) + sep() +
        bagAids.map(key => t(key) + ' ' + item.aids[key]).join(sep())) + '</div>').join('');
    showDialog('store', '<div class="sheet panel sheet-store">' + closeButton('close-store') + '<span class="store-coins">' +
      coinPill('store-coins', false) + '</span><div class="store-hero">' + art('store.webp', ' class="store-art"') + sheetTitle(t('store')) +
      '</div><p class="store-note">' + t('storeFree') + '</p>' + bagStrip() +
      section('coinPacks', art('coin.webp'), coinCards) + section('aidPacks', art('aid-hint.webp'), aidCards) +
      section('bundles', art('chest-gold.webp'), bundleCards) + '</div>');
    click('close-store', closeDialog);
    dialog.querySelector('.sheet-store').addEventListener('click', event => {
      const key = event.target.closest('[data-buy]');
      if (!key || key.disabled || !buyItem(key.dataset.buy)) return;
      const top = dialog.scrollTop;
      openStore();
      dialog.scrollTop = top;
      dialog.querySelector('[data-buy="' + key.dataset.buy + '"]')?.focus({ preventScroll: true });
    });
  }

  // The player's profile: an editable name and the numbers that matter, from the campaign to the bag.
  function openProfile() {
    const { cleared, stars } = campaignTotals();
    const total = campaignLevels.length, frontier = campaignFrontier();
    const block = Math.min(Math.floor(frontier / gateSize), total / gateSize - 1) * gateSize;
    const tile = (picture, value, label) => '<div class="stat-tile">' + picture + '<b dir="ltr">' + value + '</b><span>' + label + '</span></div>';
    showDialog('profile', '<div class="sheet panel sheet-profile">' + sheetTitle(t('profile')) + closeButton('close-profile') +
      '<div class="profile-head">' + art('avatar.webp', ' class="profile-photo"') + '<label class="field profile-field"><span>' + t('playerName') +
      '</span><input id="profile-name" maxlength="24" autocomplete="nickname" dir="auto" value="' + escapeHTML(profile.name) + '" placeholder="' +
      escapeHTML(t('defaultPlayer')) + '"></label></div><div class="stat-tiles">' +
      tile(icon('star'), stars + ' / ' + total * 3, t('totalStars')) +
      tile(icon('check'), cleared + ' / ' + total, t('stagesCleared')) +
      tile(icon('play'), frontier >= total ? total : frontier + 1, t(frontier >= total ? 'allCleared' : 'currentStage')) +
      tile(icon('star'), blockStars(block) + ' / ' + gateSize * 3, t('blockStars').replace('{from}', block + 1).replace('{to}', block + gateSize)) +
      tile(art('coin.webp'), formatCoins(coins), t('coins')) +
      tile(art('community.webp'), customLevels.size, t('createdStages')) + '</div>' + bagStrip() +
      '<div class="sheet-actions">' + act('profile-done', t('done'), 'check', true, ' data-autofocus') + '</div></div>');
    const name = document.getElementById('profile-name');
    name.oninput = () => {
      profile.name = name.value.trim().slice(0, 24);
      saveLocal(profileKey, JSON.stringify(profile));
      const card = document.getElementById('title-profile');
      if (card) {
        card.innerHTML = profileCard();
        card.ariaLabel = card.title = t('profile') + sep() + playerName();
      }
    };
    click('profile-done', closeDialog);
    click('close-profile', closeDialog);
  }

  function settingOptions(key, values) {
    return values.map(value => '<option value="' + value + '"' +
      (settings[key] === value ? ' selected' : '') + '>' + t(value) + '</option>').join('');
  }

  // Each row opens with a picture: a 3D icon where the project has one, otherwise a glyph on a soft tile.
  const setArt = art => art.endsWith('.webp') ? '<i class="set-tile"><img src="assets/interface/ui/' + art + '" alt="" draggable="false"></i>' :
    '<i class="set-tile glyph">' + icon(art) + '</i>';
  function settingsRow(label, art, control) {
    return '<label class="set-row">' + setArt(art) + '<span class="set-name">' + t(label) + '</span>' + control + '</label>';
  }
  // Choices the player sees all at once: picture tiles for the theme, a segmented pill for the language.
  function choiceRow(key, label, art, values, pictures) {
    const id = 'set-' + key;
    return '<div class="set-row set-choice' + (pictures ? ' has-tiles' : '') + '" role="radiogroup" aria-labelledby="' + id + '">' + setArt(art) +
      '<span class="set-name" id="' + id + '">' + t(label) + '</span><span class="' + (pictures ? 'choice-tiles' : 'segments') + '">' +
      values.map(value => '<label class="' + (pictures ? 'choice-tile' : 'segment') + '"><input type="radio" name="' + key + '" data-setting="' +
        key + '" value="' + value + '"' + (settings[key] === value ? ' checked' : '') + '>' +
        (pictures ? '<img src="assets/interface/ui/' + pictures[value] + '" alt="" draggable="false">' : '') +
        '<span' + (value === 'en' ? ' lang="en" dir="ltr"' : value === 'ar' ? ' lang="ar" dir="rtl"' : '') + '>' + t(value) + '</span></label>').join('') +
      '</span></div>';
  }
  const switchControl = key => '<input class="switch" type="checkbox" role="switch" data-setting="' + key + '"' + (settings[key] ? ' checked' : '') + '>';

  function openArtworkSettings() {
    const back = settingsFromPause;
    const toggles = [['music', 'music', 'music.webp'], ['sound', 'soundEffects', 'speaker.webp'], ['vibration', 'vibration', 'vibrate.webp']];
    showDialog('settings', '<div class="sheet panel sheet-settings">' + sheetTitle(t('settings'), 'gear.webp') + closeButton('close-settings') +
      '<div class="set-rows">' +
      choiceRow('theme', 'theme', 'palette.webp', ['light', 'dark'], { light: 'theme-light.webp', dark: 'theme-dark.webp' }) +
      choiceRow('language', 'lang', 'globe.webp', ['ar', 'en']) +
      toggles.map(([key, label, art]) => settingsRow(label, art, switchControl(key))).join('') +
      settingsRow('volume', 'speaker', '<span class="range"><input id="volume" type="range" min="0" max="100" value="' +
        settings.volume + '" style="--volume:' + settings.volume + '%" dir="ltr">' +
        '<output id="volume-value" for="volume" dir="ltr" aria-hidden="true">' + settings.volume + '%</output></span>') +
      settingsRow('shape', 'shapes', '<select data-setting="shape">' + settingOptions('shape', shapes) + '</select>') +
      '<button id="advanced-settings" type="button" class="set-row">' + setArt('speed') +
      '<span class="set-name">' + t('advancedSettings') + '</span>' + icon('chevron', 'flip set-go') + '</button></div>' +
      '<div class="sheet-actions">' + act('settings-reset', t('reset'), 'restart') + act('settings-done', t(back ? 'done' : 'save'), 'check', true) +
      '</div></div>');
    settingsFromPause = back;
    const leave = () => back ? openPause() : closeDialog();
    click('close-settings', leave);
    click('settings-done', leave);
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
        if (key === 'language' || key === 'theme') {
          openArtworkSettings();
          dialog.querySelector('[data-setting=' + key + ']:checked').focus();
        }
      };
    });
  }

  function openSettings() {
    openArtworkSettings();
  }

  function openAdvancedSettings() {
    const back = settingsFromPause;
    showDialog('advanced-settings', '<div class="sheet panel">' + sheetTitle(t('advancedSettings')) + closeButton('close-settings') +
      '<div class="set-rows">' + settingsRow('speed', 'speed', '<select data-setting="speed">' + settingOptions('speed', ['normal', 'fast']) + '</select>') +
      settingsRow('effects', 'sparkle', switchControl('effects')) + '</div>' +
      '<div class="sheet-actions">' + act('settings-back', t('settings'), 'back') + act('settings-done', t('done'), 'check', true) + '</div></div>');
    for (const id of ['close-settings', 'settings-done', 'settings-back']) click(id, () => { settingsFromPause = back; openArtworkSettings(); });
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
    // The hidden gallery opens on its stages; the challenges sit beside them.
    navigate('campaign-gallery', true);
  }

  document.addEventListener('click', event => {
    if (!event.target.closest('#title-logo, #home-logo')) logoTaps = [];
  }, { capture: true });
  // Every coin counter opens the store.
  document.addEventListener('click', event => {
    if (event.target.closest('button.coins')) openStore();
  });
  document.addEventListener('keydown', event => {
    if (dialog.open || event.repeat || event.ctrlKey || event.metaKey || event.altKey ||
        event.target.matches?.('input, select, textarea')) return;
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
      this.bought = {};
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
      return this.entry?.name || (this.campaign ? (this.index + 1) + sep() + campaignName(this.index) : levelName(this.index) + sep() + challengeName(this.index));
    }

    mount() {
      const lanesMarkup = this.queues.map((_, index) => '<div class="lane"><span class="lane-gate" aria-hidden="true"></span>' +
        '<div class="line"></div><div class="lane-footer"><kbd>' + (index + 1) + '</kbd><small class="lane-count"></small></div></div>').join('');
      app.innerHTML = colorFilters(this.level.colors) + '<section class="arena' + (this.strict ? ' strict-mode' : '') +
        '" style="--scene-accent:' + this.level.colors[0] + '"><header class="arena-hud"><div class="top-bar hud-bar">' +
        '<button id="back" type="button" class="btn btn-m"></button>' +
        '<button id="play-pause" type="button" class="btn btn-m" aria-keyshortcuts="P Escape"></button>' +
        '<div class="hud-title"><span class="hud-art" aria-hidden="true"><img src="' + image(this.level) + '" alt=""></span>' +
        '<h1 id="stage-title"></h1><span id="stage-grade"></span></div>' + coinPill('hud-coins') + '</div>' +
        '<div class="progress-box"><span class="percent" dir="ltr"></span><div class="progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100">' +
        '<div class="progress-fill"></div></div><div class="arena-stats">' +
        '<div class="stat stat-docks"><span id="occupied-label" class="stat-label"></span><span id="slot-pips" aria-hidden="true"></span><strong id="occupied-count" dir="ltr"></strong></div>' +
        '<div class="stat">' + icon('pixel') + '<span id="remaining-label" class="stat-label"></span><strong id="remaining-count" dir="ltr"></strong></div>' +
        '<div class="stat">' + icon('moves') + '<span id="move-label" class="stat-label"></span><strong id="move-count" dir="ltr"></strong></div></div></div></header>' +
        '<div class="arena-field"><div class="game"><div class="game-stage">' +
        '<div class="board"><canvas id="board" role="img"></canvas></div>' +
        '<div class="platforms">' + this.slots.map((_, index) => '<div class="platform-space"' + (this.strict && index ? ' hidden' : '') +
          '><div class="platform"></div><i class="dock-anchor" aria-hidden="true"></i><span class="sleep" aria-hidden="true">z<i>z</i></span></div>').join('') + '</div>' +
        '<div class="road" aria-hidden="true"></div><div class="lanes">' + lanesMarkup + '</div>' +
        '<canvas id="effects" class="fx" aria-hidden="true"></canvas></div></div></div>' +
        '<aside class="arena-side">' +
        '<section class="aid-panel" aria-labelledby="aid-heading"><h2 id="aid-heading"></h2><div class="aids"><div class="aid-buttons"></div>' +
        '<button id="feed-boost" class="aid boost" type="button"><span class="aid-icon">' + aidArt('boost') + '</span>' +
        '<b class="boost-rate" dir="ltr" aria-hidden="true"></b><small class="boost-time" dir="ltr" aria-hidden="true"></small></button></div>' +
        '<p id="guidance"></p></section></aside></section>';
      this.stage = app.querySelector('.game-stage');
      this.platforms = [...this.stage.querySelectorAll('.platform-space')];
      this.lanes = [...this.stage.querySelectorAll('.lane')];
      this.renderer = new PixelRenderer(this.stage);
      this.boostButton = document.getElementById('feed-boost');
      this.observer = new ResizeObserver(() => {
        this.dirty = this.geometryDirty = true;
      });
      this.observer.observe(this.stage);
      this.relabel();
      this.refreshSlots();
      this.progress();
      click('back', () => navigate('home'));
      click('play-pause', openPause);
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
      const multiplier = active ? this.boost + '×' : '';
      const timer = active ? remaining + t('seconds') : '';
      const rate = button.querySelector('.boost-rate'), time = button.querySelector('.boost-time');
      if (rate.textContent !== multiplier) rate.textContent = multiplier;
      if (time.textContent !== timer) time.textContent = timer;
      const label = t('boost') + (active ? sep() + multiplier + sep() + timer : '');
      if (button.ariaLabel !== label) {
        button.ariaLabel = label;
        button.title = label;
        button.classList.toggle('boosting', active);
      }
    }

    relabel() {
      this.boostButton.ariaLabel = null;
      this.refreshBoost(this.pausedAt ?? performance.now());
      const title = document.getElementById('stage-title');
      const round = this.custom ? (this.entry.slot === undefined ? '★' : this.entry.slot + 1) : this.index + 1;
      const name = this.custom ? this.entry.name : this.campaign ? campaignName(this.index) : challengeName(this.index);
      const kind = this.custom ? t('myLevels') : this.campaign ? t('campaignTrail') : t('challenges');
      title.innerHTML = '<b class="round-chip coin" dir="ltr"><span class="visually-hidden">' + escapeHTML(kind + sep() + t('mapRound')) +
        ' </span>' + round + '</b><span class="round-name">' + escapeHTML(name) + '</span>';
      title.title = this.title;
      html('stage-grade', grade(this.level));
      html('aid-heading', t(this.strict ? 'strict' : 'helpers'));
      html('move-label', t('moves'));
      html('remaining-label', t('remaining'));
      html('occupied-label', t('occupied'));
      this.refreshSoundControl();
      this.stage.querySelector('#board').ariaLabel = this.title + ' · ' + t(this.level.category) + ' · ' + t('guidance');
      const back = document.getElementById('back');
      back.innerHTML = icon('left');
      back.ariaLabel = t(returnLabel());
      back.title = t(returnLabel());
      html('play-pause', icon('pause'));
      const pause = document.getElementById('play-pause');
      pause.ariaLabel = pause.title = t('pauseAction') + ' (P)';
      this.refreshQueues();
      this.refreshAids();
    }

    refreshSoundControl() {
      const button = document.getElementById('game-sound');
      if (!button) return;
      button.innerHTML = icon(settings.sound ? 'speaker' : 'mute');
      button.ariaLabel = button.title = t(settings.sound ? 'unmuted' : 'muted');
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
      // Helpers taken from the bag or bought during the round but never spent go back to the bag.
      for (const key of bagAids) {
        const spare = Math.min(this.bought[key] || 0, this.aids[key] || 0);
        if (spare > 0) bag[key] += spare;
      }
      this.bought = {};
      saveBag();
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
            eater.id + '" aria-label="' + t('capacity') + ' ' + eater.n + sep() + this.level.colors[eater.c - 1] +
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
          element.firstElementChild.innerHTML = locked ? icon('lock') : '';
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
      // A helper shows what is left this round. Once that runs out it offers the player's bag (a green count) or,
      // with an empty bag, a green plus that sells one more for coins. The sixth dock is one per round and is never sold.
      app.querySelector('.aid-buttons').innerHTML = Object.keys(this.aids).map(key => {
        const left = this.aids[key];
        const sold = bagAids.includes(key);
        const spare = !left && sold ? bag[key] : 0;
        let disabled = busy || this.finished;
        if (key === 'slot') disabled ||= this.unlocked || !left;
        if (sold) disabled ||= !actionsAvailable || full;
        const spent = !left && !spare;
        const badge = left ? '<b class="aid-count" dir="ltr" aria-hidden="true">' + left + '</b>' :
          spare ? '<b class="aid-count is-bag" dir="ltr" aria-hidden="true">' + spare + '</b>' :
          sold ? '<b class="aid-count is-buy" aria-hidden="true">' + icon('plus') + '</b>' : '<b class="aid-count" dir="ltr" aria-hidden="true">0</b>';
        const status = left ? t('aidRemaining') + ' ' + left : spare ? t('inBag').replace('{n}', spare) :
          sold ? t('noAidsLeft') + sep() + t('buyFor').replace('{n}', aidPrice) : t('aidSpent');
        return '<button class="aid' + (spent ? ' is-empty' : '') + (spare ? ' from-bag' : '') + '" type="button" data-aid="' + key +
          '" data-count="' + left + '" aria-label="' + t(key) + sep() + status + '" title="' + t(key) +
          '" aria-pressed="' + (this.mode === key) + '"' + (disabled ? ' disabled' : '') + '><span class="aid-icon">' + aidArt(key) +
          '</span>' + badge + '</button>';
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
      if (this.launching || this.finished || !(key in this.aids)) return;
      if (!this.aids[key]) {
        if (!bagAids.includes(key)) return;
        // A spent helper first draws on the bag, then offers one more for coins.
        if (!bag[key]) return openAidOffer(key);
        bag[key]--;
        saveBag();
        this.aids[key]++;
        this.bought[key] = (this.bought[key] || 0) + 1;
      }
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
      // Bought helpers count like the round's own: every helper used costs a star, down to one.
      const used = Object.entries(this.aids).reduce((total, [aid, remaining]) => total + aidLimits[aid] + (this.bought[aid] || 0) - remaining, 0);
      const stars = Math.max(1, 3 - used);
      if (this.custom) {
        if (stars > this.entry.stars) {
          this.entry.stars = stars;
          void customStore.rate(this.entry.id, stars).catch(() => {});
        }
      } else if (this.campaign) {
        if (!this.gallery && stars > (campaignRatings[this.index] || 0)) {
          campaignRatings[this.index] = stars;
          saveLocal(campaignKey, JSON.stringify(campaignRatings));
        }
      } else if (!this.gallery && stars > (ratings.get(this.index) || 0)) {
        ratings.set(this.index, stars);
        saveLocal(ratingsKey, JSON.stringify(Object.fromEntries(ratings)));
      }
      if (!this.gallery && !this.campaign && this.index === nextLevel) {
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
      const nextAllowed = hasNext && (this.gallery || (this.campaign ? this.index + 1 <= nextCampaign() : canPlay(this.index + 1)));
      const back = returnLabel() === 'backToGallery' ? 'returnGallery' : 'returnMap';
      const practice = this.gallery && !this.custom && allStagesReturn();
      const onward = nextAllowed || nextCustom;
      // Every real win pays the stage reward; practice rounds from the hidden gallery change nothing.
      const reward = practice ? 0 : stageReward;
      if (reward) addCoins(reward);
      // Winning the tenth round of a block without enough stars explains the gate in front of the next one.
      const gate = this.campaign && !this.gallery ? starGate() : null;
      showDialog('win', '<div class="sheet panel sheet-win">' + confetti + mascot('cheer') + sheetTitle(t('won')) +
        '<p class="sheet-round">' + escapeHTML(this.title) + '</p>' + starRating(stars, 'outcome-stars') +
        (reward ? '<p class="win-reward"><span class="chip chip-coins">' + art('coin.webp') + '<b dir="ltr">+' + reward + '</b></span><small>' +
          t('stageReward') + '</small></p>' : '') +
        '<p class="sheet-meta"><span class="chip">' + icon('moves') + t('moves') + ' <b dir="ltr">' + this.moves + '</b></span>' +
        (practice ? '<span class="chip chip-practice">' + icon('sparkle') + t('practiceNote') + '</span>' : '') + '</p>' +
        (gate?.at === this.index + 1 ? '<p class="sheet-tip gate-tip">' + icon('star') + '<span>' + gateText(gate) + ' <b dir="ltr">' +
          gate.have + ' / ' + gate.need + '</b></span></p>' : '') +
        '<figure class="win-preview"><a target="_blank" rel="noopener"><img id="win-image" alt="' + t('originalImage') +
        '"></a><figcaption>' + t('originalImage') + '</figcaption></figure><div class="sheet-actions">' +
        act('replay', t('replay'), 'restart') + (onward ? act('next', t('next'), 'next', true, ' data-autofocus') + act('quit', t(back), returnGlyph()) :
          act('quit', t(back), returnGlyph(), true, ' data-autofocus')) + '</div></div>');
      const preview = document.getElementById('win-image');
      const original = this.custom ? (this.originalURL ??= URL.createObjectURL(this.entry.original)) : 'assets/' + this.level.source + '/' + this.level.code + '.png';
      preview.onerror = () => {
        preview.onerror = null;
        preview.src = preview.parentElement.href = image(this.level);
      };
      preview.src = preview.parentElement.href = original;
      if (onward) click('next', () => {
        if (nextCustom) {
          rememberPersonal(Math.max(0,nextCustom.slot-2),nextCustom.slot);
          start(-1, false, nextCustom.id);
        } else start(this.index + 1);
      });
      click('replay', () => start(this.index));
      click('quit', () => navigate('home'));
    }

    loss() {
      this.failed = true;
      audio.play('lose');
      if (settings.vibration) navigator.vibrate?.(60);
      const recover = this.aids.slot && !this.unlocked;
      const back = returnLabel() === 'backToGallery' ? 'returnGallery' : 'returnMap';
      const percent = Math.floor((this.total - this.board.left) * 100 / this.total);
      showDialog('loss', '<div class="sheet panel sheet-loss' + (recover ? ' sheet-rescue' : '') + '">' + mascot() +
        sheetTitle(t('lost')) + '<p class="sheet-round">' + escapeHTML(this.title) + '</p><p class="sheet-note">' +
        t(this.strict ? 'strictBlocked' : 'blocked') + '</p><p class="sheet-meta"><span class="chip chip-progress">' + t('progressLabel') +
        ' <b dir="ltr">' + percent + '%</b></span></p>' + (recover ? '<p class="sheet-tip rescue-tip">' + aidArt('slot') + '<span>' +
        t('rescueNote') + '</span></p>' : '') + '<div class="sheet-actions">' +
        (recover ? act('retry', t('retry'), 'restart') + act('recover', t('rescueAction'), 'aid-slot.webp', true, ' data-autofocus') :
          act('retry', t('retry'), 'restart', true, ' data-autofocus')) + act('quit', t(back), returnGlyph()) + '</div></div>');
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
    if (!customMap && placed.size) personalStart = Math.max(0, Math.min(...placed.keys()) - 2);
    if (screen === 'my-levels') libraryResize?.();
    else if (screen === 'home' && customMap) home();
  }).catch(() => {});
})();
