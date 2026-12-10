import { section } from "./define";

export const pricing = section(
  {
    errors: {
      need_self_serve: "لازم باقة 1 أو 2 تفضل شغالة، عشان الموقع يقدر يبيع.",
      steps_count: "لازم يبقى فيه 3 نقط بالظبط.",
      music_addon_price: "سعر إضافة تغيير الموسيقى لازم يبقى رقم صحيح.",
    } as Record<string, string>,
    pkgError: (n: string, what: "name" | "price" | "points" | "pointsEn") =>
      `باقة ${n}: ${
        what === "name"
          ? "الاسم فاضي أو طويل"
          : what === "price"
            ? "السعر لازم يبقى رقم صحيح"
            : what === "pointsEn"
              ? "المميزات بالإنجليزي كتير أو طويلة (8 نقط بحد أقصى)"
              : "النقط كتير أو طويلة (8 نقط بحد أقصى)"
      }.`,
    stepError: (n: string, lang: "ar" | "en", what: "title" | "body") =>
      `نقطة ${n} (${lang === "ar" ? "العربي" : "الإنجليزي"}): ${
        what === "title" ? "العنوان فاضي أو طويل (80 حرف)" : "الشرح فاضي أو طويل (240 حرف)"
      }.`,
    saveFailed: "ماتحفظش. جرب تاني.",
    includedAll: ["عربي أو إنجليزي", "اللوكيشن على جوجل ماب", "اللينك يوصلك على واتساب"],
    selfServe: "العميل بيعملها من الموقع",
    teamMade: "فريقنا بيعملها (طلب)",
    namedGuests: (who: string) => `${who} · فيها دعوة باسم كل ضيف`,
    saved: "اتحفظ. الأسعار الجديدة ظاهرة على الموقع دلوقتي.",
    title: "الباقات والأسعار",
    intro: (included: string) =>
      `التغيير بيطبق على الطلبات الجديدة بس. الطلبات القديمة بتفضل بسعرها. في كل الباقات ببلاش: ${included}.`,
    package: (n: number) => `باقة ${n}`,
    shown: "معروضة",
    hidden: "مخفية",
    name: "الاسم",
    priceEgp: "السعر (جنيه)",
    priceNote: 'كلمة قبل السعر (اختياري، زي "تبدأ من")',
    points: "المميزات (كل سطر نقطة، لحد 8)",
    pointsEn: "المميزات بالإنجليزي (للزوار اللي فاتحين الموقع إنجليزي، كل سطر نقطة)",
    pointsEnPlaceholder: "Leave empty to use the built-in English text",
    musicTitle: "إضافة مكتبة الألحان — للباقة الأولى",
    addonPrice: "سعر الإضافة (جنيه)",
    musicBehaviourTitle: "سلوك الباقات مع الموسيقى",
    musicBehaviour:
      "الباقة الأولى تشغّل موسيقى التصميم الافتراضية تلقائياً؛ وتفعيل هذه الإضافة يفتح للعميل اختيار أي مقطوعة من المكتبة أو الدخول الصامت (بينما تأتي المكتبة مشمولة مجاناً في الباقات ٢–٤).",
    stepsTitle: "النقط التلاتة تحت الباقات",
    stepsSub: " · ظاهرة في كارت الأسعار على الصفحة الرئيسية",
    step: (n: number) => `نقطة ${n}`,
    titleAr: "العنوان (عربي)",
    titleEn: "Title (English)",
    bodyAr: "الشرح (عربي)",
    bodyEn: "Description (English)",
    saving: "بيتحفظ...",
    saveChanges: "حفظ التغييرات",
    noChanges: "مافيش تغييرات",
    undo: "تراجع",
    confirmReset: "ترجّع الباقات والأسعار الأصلية؟ (لسه محتاجة حفظ)",
    resetPrices: "الأسعار الأصلية",
  },
  {
    errors: {
      need_self_serve: "Package 1 or 2 must stay on, so the site can sell.",
      steps_count: "There must be exactly 3 points.",
      music_addon_price: "The music-change add-on price must be a whole number.",
    } as Record<string, string>,
    pkgError: (n: string, what: "name" | "price" | "points" | "pointsEn") =>
      `Package ${n}: ${
        what === "name"
          ? "the name is empty or too long"
          : what === "price"
            ? "the price must be a whole number"
            : what === "pointsEn"
              ? "too many or too long English features (8 points max)"
              : "too many or too long points (8 points max)"
      }.`,
    stepError: (n: string, lang: "ar" | "en", what: "title" | "body") =>
      `Point ${n} (${lang === "ar" ? "Arabic" : "English"}): ${
        what === "title" ? "the title is empty or too long (80 characters)" : "the description is empty or too long (240 characters)"
      }.`,
    saveFailed: "Couldn't save. Try again.",
    includedAll: ["Arabic or English", "Location on Google Maps", "The link is delivered on WhatsApp"],
    selfServe: "The client makes it on the site",
    teamMade: "Our team makes it (request)",
    namedGuests: (who: string) => `${who} · includes a personal invitation for each guest`,
    saved: "Saved. The new prices are live on the site now.",
    title: "Packages & pricing",
    intro: (included: string) =>
      `Changes apply to new orders only. Existing orders keep their price. Included free in every package: ${included}.`,
    package: (n: number) => `Package ${n}`,
    shown: "Shown",
    hidden: "Hidden",
    name: "Name",
    priceEgp: "Price (EGP)",
    priceNote: 'Word before the price (optional, like "From")',
    points: "Features (one point per line, up to 8)",
    pointsEn: "English features (for visitors browsing the site in English, one point per line)",
    pointsEnPlaceholder: "Leave empty to use the built-in English text",
    musicTitle: "Music library add-on — for package 1",
    addonPrice: "Add-on price (EGP)",
    musicBehaviourTitle: "How packages handle music",
    musicBehaviour:
      "Package 1 plays the design's default music automatically. Turning this add-on on lets the client pick any track from the library or enter silently (the library is included free in packages 2–4).",
    stepsTitle: "The three points under the packages",
    stepsSub: " · shown in the pricing card on the home page",
    step: (n: number) => `Point ${n}`,
    titleAr: "Title (Arabic)",
    titleEn: "Title (English)",
    bodyAr: "Description (Arabic)",
    bodyEn: "Description (English)",
    saving: "Saving...",
    saveChanges: "Save changes",
    noChanges: "No changes",
    undo: "Undo",
    confirmReset: "Restore the original packages and prices? (Still needs saving)",
    resetPrices: "Original prices",
  },
);
