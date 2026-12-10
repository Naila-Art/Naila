import { section } from "./define";

export const login = section(
  {
    errors: {
      invalid_login: "الإيميل أو الباسورد غلط.",
      invalid_email: "الإيميل مش مظبوط.",
      name_required: "اكتب اسمك.",
      already_set_up: "فيه حساب متعمل خلاص. سجل دخول.",
    } as Record<string, string>,
    firstAccount: "أول حساب للداشبورد",
    signIn: "تسجيل الدخول",
    firstRunHint:
      "مافيش حسابات لسه. اعمل حسابك بكود الإعداد (ADMIN_TOKEN من ملف الإعدادات)، وبعدها تضيف باقي الفريق من صفحة الفريق.",
    subtitle: "داشبورد الإدارة",
    setupCode: "كود الإعداد",
    yourName: "اسمك",
    email: "الإيميل",
    password: "الباسورد",
    busy: "ثانية...",
    createAndEnter: "اعمل الحساب وادخل",
    enter: "دخول",
  },
  {
    errors: {
      invalid_login: "Wrong email or password.",
      invalid_email: "That email doesn't look right.",
      name_required: "Enter your name.",
      already_set_up: "An account already exists. Sign in instead.",
    } as Record<string, string>,
    firstAccount: "First dashboard account",
    signIn: "Sign in",
    firstRunHint:
      "No accounts yet. Create yours with the setup code (ADMIN_TOKEN from the settings file), then add the rest of the team from the Team page.",
    subtitle: "Admin dashboard",
    setupCode: "Setup code",
    yourName: "Your name",
    email: "Email",
    password: "Password",
    busy: "One moment...",
    createAndEnter: "Create account and sign in",
    enter: "Sign in",
  },
);
