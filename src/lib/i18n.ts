import type { Lang } from "./types";

const strings = {
  ar: {
    tapToOpen: "اضغط لفتح الدعوة",
    and: "و",
    countdown: "باقي على الفرح",
    days: "يوم",
    hours: "ساعة",
    minutes: "دقيقة",
    seconds: "ثانية",
    eventStarted: "اليوم هو اليوم",
    yourName: "اسمك",
    rsvpTitle: "هتشرفنا؟",
    attending: "أكيد جاي",
    maybe: "يمكن",
    declined: "معلش مش هقدر",
    partySize: "كام فرد جايين (وانت منهم)؟",
    rsvpNote: "كلمة لأصحاب الفرح (اختياري)",
    rsvpThanksAttending: "وصل ردك، مستنيينك",
    rsvpThanksMaybe: "وصل ردك، نتمنى نشوفك",
    rsvpThanksDeclined: "وصل ردك، هنفتقدك",
    change: "غيّر ردك",
    wishesTitle: "ابعت تهنئة",
    wishPlaceholder: "اكتب تهنئتك للعروسين…",
    send: "إرسال",
    wishThanks: "وصلت تهنئتك، شكراً ليك",
    location: "اللوكيشن",
    openMaps: "افتح على الخريطة",
    addToCalendar: "أضف للتقويم",
    mute: "كتم الصوت",
    unmute: "تشغيل الصوت",
    error: "حصلت مشكلة، جرب تاني",
    nameRequired: "اكتب اسمك الأول",
    wishRequired: "اكتب تهنئتك الأول",
    previewRibbon: "معاينة · الدعوة هتتفعّل بعد الدفع",
    previewNoReplies: "الردود هتشتغل بعد تفعيل الدعوة",
    closedTitle: "الدعوة دي مش متاحة",
    closedBody: "اللينك ده اتقفل. لو محتاج تتأكد من حاجة، كلم أصحاب الدعوة.",
    openTheDoors: "اضغط لفتح الأبواب",
    openTheCurtains: "اضغط لفتح الستائر",
    scrollDown: "اسحب لأعلى",
    theEvening: "برنامج الليلة",
    dressCode: "الدريس كود",
    goodToKnow: "معلومة تهمك",
    withLove: "بكل حب",
    at: "الساعة",
  },
  en: {
    tapToOpen: "Tap to open",
    and: "&",
    countdown: "Counting down",
    days: "Days",
    hours: "Hours",
    minutes: "Minutes",
    seconds: "Seconds",
    eventStarted: "Today is the day",
    yourName: "Your name",
    rsvpTitle: "Will you join us?",
    attending: "Yes, I'll be there",
    maybe: "Maybe",
    declined: "Sorry, I can't make it",
    partySize: "How many of you are coming (you included)?",
    rsvpNote: "A note for the hosts (optional)",
    rsvpThanksAttending: "Thank you, we can't wait to see you",
    rsvpThanksMaybe: "Thank you, we hope you can make it",
    rsvpThanksDeclined: "Thank you, you'll be missed",
    change: "Change my reply",
    wishesTitle: "Send your wishes",
    wishPlaceholder: "Write a message to the couple…",
    send: "Send",
    wishThanks: "Your wishes were sent. Thank you",
    location: "Location",
    openMaps: "Open in Maps",
    addToCalendar: "Add to calendar",
    mute: "Mute",
    unmute: "Unmute",
    error: "Something went wrong, please try again",
    nameRequired: "Please enter your name",
    wishRequired: "Please write your wish first",
    previewRibbon: "Preview · the invitation goes live after payment",
    previewNoReplies: "Replies open once the invitation is live",
    closedTitle: "This invitation is no longer available",
    closedBody: "This link has been closed. Please contact the hosts if you need anything.",
    openTheDoors: "Tap to open the doors",
    openTheCurtains: "Tap to draw the curtains",
    scrollDown: "Scroll",
    theEvening: "The evening",
    dressCode: "Dress code",
    goodToKnow: "Good to know",
    withLove: "With love",
    at: "at",
  },
} as const;

type ArKeys = keyof (typeof strings)["ar"];
type EnKeys = keyof (typeof strings)["en"];
type AssertExactKeys<A extends string, B extends string> = Exclude<A, B> extends never
  ? Exclude<B, A> extends never
    ? true
    : never
  : never;
const _assertBilingualKeyParity: AssertExactKeys<ArKeys, EnKeys> = true;
void _assertBilingualKeyParity;

export type Strings = { [K in ArKeys]: string };

export function t(lang: Lang): Strings {
  return strings[lang];
}
