/**
 * Every English word on the bilingual customer pages (เว็บ 2 ภาษา, ธ.ค. 2569): the home page (/en),
 * the resource library (/en/resources), a resource's page (/en/resources/<key>) and the parts they
 * share (cards, labels, filters, buttons, messages). One place, so a word is changed once.
 *
 * The Thai pages keep the Thai wording they already had. Titles, descriptions, categories and tags
 * of resources are teachers' own content and are not here: the English pages show them as written,
 * marked "Content in Thai" (see resourceContentLanguage.ts).
 *
 * "Teacher Games" (เกมจากเพื่อนครู) and the sign-in pages have their own text files (libraryText.ts,
 * authText.ts). The library's English name is kept here and libraryText.ts uses it, so it is written once.
 * (This file imports nothing, so client pages that use it stay small.)
 */

export const SITE_EN = {
  common: {
    logIn: "Log in",
    signUp: "Sign up",
    signUpFree: "Sign up free",
    myGames: "My games",
    language: "Language",
    contentInThai: "Content in Thai",
    isNew: "New",
    tryIt: "Try it",
    viewDetails: "View details",
    library: "Library",
    backToLibrary: "Back to the library",
    tryAgain: "Try again",
    loadFailed: "The data can't be loaded right now. Please try again.",
    teacherGames: "Teacher Games",
    teacherGamesLink: "🤝 Teacher Games · pick a game and play right away",
    terms: "Terms of use",
    privacy: "Privacy policy",
  },

  /** Who can open a resource. */
  access: {
    label: { free: "Free", member: "Free account", pro: "Teacher Pro", unavailable: "Not available yet" },
    description: { free: "Open right away, no sign-up", member: "Sign up free to use", pro: "For Teacher Pro members" },
    note: {
      free: "Open right away, no sign-up",
      member: "Sign up free to use",
      pro: "For Teacher Pro members",
      unavailable: "This resource is not available yet",
    },
  },

  /** How a resource is delivered. */
  delivery: {
    web_app: "Online game or resource",
    google_template: "Google template",
    google_form: "Google Form",
    file_download: "Download",
  },

  grades: {
    kindergarten: "Kindergarten",
    grade: (n: number) => `Grade ${n}`,
    range: (first: number, last: number) => `Grade ${first}–${last}`,
    fromKindergarten: (last: number) => `Kindergarten–Grade ${last}`,
    all: "All grades",
    vocational: "Vocational",
    everyGrade: "For every grade",
  },

  home: {
    title: "KruAorry — teaching resources, classroom games and tools for teachers",
    description: "Find teaching resources, classroom games and teacher tools. Many are free; more come with Teacher Pro.",
    checking: "Checking your account",
    heading: "How can Kru Aorry help today?",
    tagline: "KruAorry.com: a digital helper for teachers and parents",
    lead: "Find teaching resources, games and classroom tools. Many are free, more come with Teacher Pro",
    searchLabel: "Search resources and tools",
    searchPlaceholder: "Search a subject, grade or topic",
    search: "Search",
    tryFree: "Try free resources",
    legend: "What the labels mean",
    resultsEyebrow: "Results from the published library",
    resultsTitle: "Kru Aorry picked these for you",
    resultsQuery: (query: string) => `Search: “${query}”`,
    seeAll: "See all resources",
    searching: "Finding the right resources...",
    noMatch: "Nothing matches that search yet",
    noMatchHint: "Try a subject, a grade or a shorter word, then search again.",
    openAll: "Browse all resources",
    freeEyebrow: "Start without paying",
    freeTitle: "Try the free resources",
    freeLead: "Some open right away, and some only need a free account.",
    freeAll: "See all free resources",
    freeLoading: "Loading free resources",
    freeLoadingNote: "Kru Aorry is picking resources you can really use.",
    freeEmpty: "A new set of free resources is on its way",
    freeEmptyNote: "There are no free resources published right now. Browse the whole library or sign up for now.",
    entry: "Start from what you need",
    go: "Open",
    entryCards: {
      games: { title: "Classroom games", desc: "Fun games for the whole class: vocabulary, maths and more" },
      ready: { title: "Ready-to-teach resources", desc: "Open or download and teach straight away, nothing to make" },
      tools: { title: "Teacher tools", desc: "Timers, name pickers, groups and ready-made Google templates" },
      teacherGames: { title: "Teacher Games", desc: "Ready-to-play quiz games, on the board in seconds" },
    },
    footer: "KruAorry: teaching resources and tools for teachers",
  },

  card: {
    blurbFallback: "See the details and who can use this resource.",
    unsave: "Remove from favourites",
    save: "Add to favourites",
    forPlans: (names: string) => ` (for ${names} members)`,
    hearts: (n: number) => `${n.toLocaleString("en-US")} teachers liked this`,
  },

  carousel: {
    loading: "Picking featured resources for you",
    loadingNote: "Published resources will appear here in a moment.",
    empty: "A new set of featured resources is on its way",
    emptyNote: "Meanwhile, have a look at the whole library.",
    library: "Go to the library",
    slide: (n: number, of: number, title: string) => `${n} of ${of}: ${title}`,
    fallback: "A ready-to-use classroom resource",
    rating: (avg: string, n: number) => `Rated ${avg} out of 5, ${n} reviews`,
    eyebrow: "Hand-picked from the library",
    title: "Resources and games for teachers",
    arrows: "Scroll the featured resources",
    prev: "Previous resource",
    next: "Next resource",
    track: "Featured resources, scrolling by themselves. Tap or hover to pause; swipe or use the arrow keys.",
  },

  rankings: {
    label: "Resource rankings",
    newest: "🆕 Newest",
    popular: "🔥 Most popular",
  },

  freeSamples: {
    title: "Free resources, ready to use",
    scroll: "Scroll the free resources",
    prev: "Previous free resource",
    next: "Next free resource",
  },

  filterSheet: {
    title: "Filters",
    on: (n: number) => `${n} ${n === 1 ? "filter" : "filters"} on`,
    close: "Close filters",
  },

  library: {
    metaTitle: "Teaching resource library",
    metaDescription: "Find classroom games, teaching resources and tools. Filter by grade, subject, type and access: free, free account or Teacher Pro.",
    eyebrow: "Teaching resource library",
    title: "Find resources for your class before you open them or sign up",
    lead: "See the cover, details and subject of every published resource for free. “Free” opens right away, “Free account” needs a free account, and “Teacher Pro” is for Teacher Pro members. Titles and descriptions are written in Thai.",
    counts: (all: number, free: number) => `${all} resources to browse · ${free} free right away`,
    formLabel: "Search and filter the library",
    search: "Search resources",
    placeholder: "Search a subject, grade or topic",
    grade: "Grade",
    allGrades: "All grades",
    subject: "Subject",
    allSubjects: "All subjects",
    type: "Type",
    allTypes: "All types",
    access: "Access",
    allAccess: "All",
    apply: "Show results",
    submit: "Search",
    unavailable: "The library could not be loaded",
    empty: "A new set of resources is on its way",
    emptyNote: "There are no resources open yet. Sign up free for now and come back soon.",
    noMatch: "Nothing matches your search yet",
    noMatchNote: "Try a shorter word or a subject, choose all grades and all types, or start from one of these.",
    freeChip: "Free resources",
    clearAll: "Clear all filters",
    found: (n: number) => `${n} ${n === 1 ? "resource" : "resources"} found`,
    clear: "Clear filters",
  },

  detail: {
    notFoundTitle: "Resource not found",
    metaFallback: "A classroom resource from KruAorry.",
    coverAlt: (title: string) => `Cover of ${title}`,
    loadFailed: "This resource could not be loaded",
    minutes: "About",
    minutesValue: (minutes: number) => `${minutes} minutes`,
    players: "How to play",
    audience: "Good for",
    audienceValue: (parts: string) => `Teachers of ${parts}`,
    objectives: "Learning goals",
    insideGame: "What's in the game",
    inside: "What's inside",
    classroomUse: "In the classroom",
    howToPlay: "How to play",
    pictures: "Pictures",
    picture: (title: string) => `A picture from ${title}`,
    details: "Details",
    topics: "Related topics",
    faq: "Frequently asked questions",
    related: "Related resources",
    grade: "Grade",
    subject: "Subject",
    type: "Type",
  },

  /** The resource page's main button. What it does is decided as on the Thai page; only its words change. */
  actions: {
    playFree: "Play free",
    play: "Play",
    openFree: "Open free",
    open: "Open",
    copy: "Make a copy in my Drive",
    form: "Open the form",
    download: "Download the file",
    notAvailable: "Not available yet",
    signUpToUse: "Sign up free to use",
    followUpgrade: "My upgrade request (in Thai)",
    checkPlan: "Check my plan (in Thai)",
    logInToCheck: "Log in to check my plan",
    getPro: "Get Teacher Pro (in Thai)",
  },

  /** The box beside the resource page's main button. */
  accessCopy: {
    caption: {
      free: "Cover and details of this resource · Opens right away, no sign-up",
      member: "Cover and details of this resource · Sign up free to use",
      unavailable: "Cover and details of this resource · Not available yet",
      plans: (plan: string) => `Cover and details of this resource · For ${plan} members`,
    },
    heading: {
      canUseMember: "Your account can open this resource",
      canUseGuest: "You can open this resource right away",
      pending: "Your upgrade request is being processed",
      unavailable: "This resource is not available yet",
      member: "Start using this resource with a free account",
      plans: (plan: string) => `This resource is for ${plan} members`,
    },
    description: {
      canUseFree: "We check that the resource is still published before opening it. No account needed.",
      canUseAccount: "We check your account's access again before opening or downloading the resource.",
      pending: "Follow the reference number, payment status and review on the member page (in Thai). Access is always checked again before a resource opens.",
      unavailable: "The team has not opened this resource yet, so it can't be unlocked by signing up or upgrading.",
      member: "Sign up free to use it. No paid plan needed.",
      plansMember: "This account has no plan that includes this resource yet.",
      plansGuest: "Log in if you have a plan that includes this resource.",
    },
    /** How membership is paid today (ครูเลือก 6 ธ.ค.: say how to pay, no prices on English pages yet). */
    payment: "Membership is paid by bank transfer in Thai baht; cards from abroad aren't accepted yet. The membership page is in Thai.",
  },

  media: {
    videoHeading: "How to play (video)",
    videoTitle: (title: string) => `How to play ${title} (video)`,
    playVideo: (title: string) => `Play the video: ${title}`,
    preview: "Preview",
    previewNote: "The preview pictures carry a “KruAorry.com – ตัวอย่าง” watermark. The full resource is for Teacher Pro members.",
    previewAlt: (n: number, title: string) => `Preview ${n} of ${title} (watermarked)`,
    fullVersion: "Full version: Teacher Pro (in Thai)",
    coverAlt: (title: string) => `Cover of ${title}`,
    pictureFor: (title: string) => `Picture for ${title}`,
    mascot: "Kru Aorry mascot",
  },

  download: {
    working: "Downloading the file...",
    done: "The file has been sent to your browser to download.",
    invalid: "This file can't be found, or the resource code isn't valid.",
    needLogin: "Please log in before downloading the file.",
    notFound: "This file can't be found, or you don't have access to it.",
    failed: "The download didn't work. Please try again.",
    logIn: "Log in to download",
    retry: "Try again",
    closeTab: "Close this tab",
    back: "Back to the home page",
  },

  notFound: {
    title: "Page not found",
    text: "The page you are looking for may have moved or does not exist.",
    home: "Back to the home page",
  },

  /** Shown on the English home page when the language switch came from a Thai page with no English copy. */
  noEnglishCopy: {
    text: "That page is only in Thai for now, so here is the English home page.",
    dismiss: "Close",
  },
} as const;
