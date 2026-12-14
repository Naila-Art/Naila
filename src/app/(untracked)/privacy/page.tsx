import Link from "next/link";
import MetaConsent from "@/components/store/MetaConsent";
import { langPath } from "@/lib/locale";
import { getMetaConsent } from "@/lib/meta-consent";
import { requestLang, storefrontMetadata } from "@/lib/seo";
import styles from "@/components/store/meta-consent.module.css";

const title = { en: "Privacy and cookie settings | Naila", ar: "الخصوصية وإعدادات ملفات الارتباط | نايلة" };
const description = { en: "How Naila uses information and how to manage Meta advertising measurement.", ar: "تعرّف على كيفية استخدام نايلة للبيانات وإدارة قياس إعلانات Meta." };

export const generateMetadata = () => storefrontMetadata("/privacy", title, description);

const content = {
  en: [
    ["Invitations and orders", "We use the contact and invitation details you provide to prepare your invitation, manage replies, support your order, and confirm payment. We use Paymob for card payments and review transfer proofs for manual payments. Please share guest information only with their permission."],
    ["Advertising measurement", "Meta tracking is on by default. Our public storefront pages tell Meta when you visit, view a design, or start an order. When an order is confirmed paid, we may send the payment amount and currency, a pseudonymous event ID, your browser type, IP address, approximate country, Meta ad or browser identifiers, and a hashed customer phone number. We do not include invitation or order links, guest details, or payment credentials."],
    ["Your choices", "You can turn Meta tracking off for this browser below. Turning it off stops future Meta events from this browser and cancels any purchase event from it that Meta has not received yet. It does not affect events Meta has already received."],
    ["Other site measurement", "We use Google Tag Manager with analytics and advertising storage denied by default, and Microsoft Clarity with advertising and analytics storage denied. To ask about your information, contact info@naila.cc."],
  ],
  ar: [
    ["الدعوات والطلبات", "نستخدم بيانات التواصل والدعوة التي تقدمها لإعداد دعوتك وإدارة الردود ودعم طلبك وتأكيد الدفع. نستخدم Paymob للدفع بالبطاقة ونراجع إثباتات التحويل للمدفوعات اليدوية. يرجى مشاركة بيانات الضيوف بعد إذنهم فقط."],
    ["قياس الإعلانات", "تتبع Meta يعمل افتراضيًا. تُبلغ صفحات المتجر العامة ميتا عند زيارتك أو مشاهدتك لتصميم أو بدء طلب. عند تأكيد الدفع، قد نرسل قيمة المبلغ وعملته ومعرّفًا مستعارًا للحدث. قد نرسل أيضًا نوع المتصفح وعنوان IP والدولة التقريبية ومعرّفات الإعلان أو المتصفح ورقم هاتف العميل بصيغة مجزأة. لا نرسل روابط الدعوات أو الطلبات أو بيانات الضيوف أو بيانات الدفع."],
    ["اختياراتك", "يمكنك إيقاف تتبع Meta لهذا المتصفح من الأسفل. يؤدي إيقافه إلى منع إرسال أي أحداث مستقبلية من هذا المتصفح، وإلغاء أي حدث شراء منه لم يصل إلى ميتا بعد. لا يغيّر ذلك الأحداث التي استلمتها Meta سابقًا."],
    ["قياس أداء الموقع", "نستخدم Google Tag Manager مع رفض التخزين الإعلاني والتحليلي افتراضيًا، وMicrosoft Clarity مع رفض التخزين الإعلاني والتحليلي. للاستفسار عن بياناتك، تواصل معنا عبر info@naila.cc."],
  ],
};

export default async function PrivacyPage() {
  const [lang, consent] = await Promise.all([requestLang(), getMetaConsent()]);

  return (
    <main dir={lang === "ar" ? "rtl" : "ltr"} className={styles.policy}>
      <Link href={langPath(lang, "/")}>{lang === "ar" ? "العودة إلى نايلة" : "Back to Naila"}</Link>
      <h1>{title[lang].replace(/ \| .*$/, "")}</h1>
      {content[lang].map(([heading, detail]) => (
        <section key={heading}>
          <h2>{heading}</h2>
          <p>{detail}</p>
        </section>
      ))}
      <MetaConsent initial={consent.choice} />
    </main>
  );
}
