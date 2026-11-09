import fullLogoWhite from '@/assets/branding/full_logo-white.svg';
import visionLogo from '@/assets/branding/vision.png';
import aiYearLogo from '@/assets/branding/ai-year.svg';
import snapchatIcon from '@/assets/soical media/snapchat-stroke.svg?raw';
import facebookIcon from '@/assets/soical media/facebook-02-stroke.svg?raw';
import instagramIcon from '@/assets/soical media/instagram-stroke.svg?raw';
import linkedinIcon from '@/assets/soical media/linkedin-02-stroke.svg?raw';
import youtubeIcon from '@/assets/soical media/youtube-stroke.svg?raw';
import xIcon from '@/assets/soical media/new-twitter-stroke.svg?raw';
import type { Locale } from '@/types';
import type { FooterContent } from '@/shared/footer';
import { expertHubPaths } from '../../app/router/paths';
import { expertHubBranding } from './branding';

/**
 * Expert Hub footer content — the product's instance of the product-neutral
 * `FooterContent` contract (`@/shared/footer`), fed into the one shared
 * `AcademyFooter` composition (Expert Hub does **not** create its own Footer
 * component — see `DECISIONS.md` P-15). Owned by the Expert Hub boundary and
 * **Expert-Hub-neutral**: the copyright is the Expert Hub product line, never the
 * Hackathon "هاكاثون الابتكار" wording.
 *
 * Cross-boundary imports are all shared/neutral and allowed: the Footer contract
 * (`@/shared/footer`), brand/social assets (`@/assets`), and shared types
 * (`@/types`). Internal navigation targets come from the Expert Hub path registry
 * so every in-product link stays under `/expert-hub/*`; Academy corporate links
 * (about / support / policies / social) are real, external `fa.gov.sa` URLs,
 * taken from the Academy site's own footer (redesign 2026-10-28). Its RSS and
 * mobile-app entries are not carried: the site has no feed, and the app is two
 * store links, not one.
 *
 * Arabic is authoritative; English is a best-effort translation for the locale
 * toggle. Editing footer wording only ever touches this file.
 */

const socialLinks: FooterContent['socialLinks'] = [
  {
    id: 'snapchat',
    label: 'Snapchat',
    icon: snapchatIcon,
    href: 'https://www.snapchat.com/add/thefa_ksa',
  },
  {
    id: 'facebook',
    label: 'Facebook',
    icon: facebookIcon,
    href: 'https://www.facebook.com/thefaksa1/',
  },
  {
    id: 'instagram',
    label: 'Instagram',
    icon: instagramIcon,
    href: 'https://www.instagram.com/thefaksa',
  },
  {
    id: 'linkedin',
    label: 'LinkedIn',
    icon: linkedinIcon,
    href: 'https://www.linkedin.com/company/thefaksa',
  },
  { id: 'youtube', label: 'YouTube', icon: youtubeIcon, href: 'https://www.youtube.com/thefaksa' },
  { id: 'x', label: 'X', icon: xIcon, href: 'https://x.com/thefaksa' },
];

/** The Academy's own map link for its address (fa.gov.sa footer). */
const LOCATION_URL = 'https://maps.app.goo.gl/1atyBtS83gBtb6st7';

const ar: FooterContent = {
  groupsLabel: 'روابط التذييل',
  summaryLabel: 'ملخص',
  summaryLinks: [
    { id: 'home', label: 'الرئيسية', href: expertHubPaths.landing },
    { id: 'directory', label: 'دليل الخبراء والمدربين', href: expertHubPaths.directory },
    {
      id: 'about-academy',
      label: 'عن الأكاديمية',
      href: 'https://fa.gov.sa/Aboutus',
      external: true,
    },
    {
      id: 'programs',
      label: 'البرامج',
      href: 'https://fa.gov.sa/Services/ProgramsOverview',
      external: true,
    },
    {
      id: 'certificates',
      label: 'الشهادات',
      href: 'https://fa.gov.sa/Services/Exams/Overview',
      external: true,
    },
    {
      id: 'events',
      label: 'الفعاليات',
      href: 'https://fa.gov.sa/Services/Events/Overview',
      external: true,
    },
    {
      id: 'procurement',
      label: 'المشتريات والمنافسات',
      href: 'https://fa.gov.sa/announcement',
      external: true,
    },
  ],
  importantLinksLabel: 'روابط مهمة',
  importantLinks: [
    {
      id: 'skills-framework',
      label: 'إطار المهارات المالية',
      href: 'https://fa.gov.sa/FinancialSkills/FrameworkStructure',
      external: true,
    },
    {
      id: 'academy-login',
      label: 'تسجيل الدخول',
      href: 'https://fa.gov.sa/Account/Login',
      external: true,
    },
    {
      id: 'contact-academy',
      label: 'اتصل بنا',
      href: 'https://fa.gov.sa/ContactUs',
      external: true,
    },
    {
      id: 'user-guide',
      label: 'دليل المستخدم للخدمات الإلكترونية',
      href: 'https://cdn.fa.gov.sa/facdn-container/FAST/production/FA-Website-User-Guide-2025.pdf',
      external: true,
    },
    {
      id: 'testing-centers',
      label: 'مراكز الاختبارات',
      href: 'https://fa.gov.sa/Services/exams/TestingCenters',
      external: true,
    },
    {
      id: 'faq',
      label: 'الأسئلة الشائعة',
      href: 'https://fa.gov.sa/FAQ',
      external: true,
    },
  ],
  contactHeading: 'الاتصال والدعم',
  contactItems: [
    { label: 'هاتف', value: '+966 8001010015', href: 'tel:+9668001010015' },
    { label: 'البريد الإلكتروني', value: 'cs@fa.gov.sa', href: 'mailto:cs@fa.gov.sa' },
    { label: 'موقعنا', value: 'مركز الملك عبدالله المالي', href: LOCATION_URL },
  ],
  socialHeading: 'تابعنا على',
  socialLinks,
  policyLinksLabel: 'روابط نظامية',
  policyLinks: [
    {
      id: 'wallet-seats',
      label: 'سياسة المحفظة والمقاعد الإلكترونية',
      href: 'https://fa.gov.sa/wallet-seats-policy',
      external: true,
    },
    {
      id: 'data-sharing',
      label: 'سياسة مشاركة البيانات',
      href: 'https://fa.gov.sa/datasharing-policy',
      external: true,
    },
    {
      id: 'sla',
      label: 'اتفاقية مستوى الخدمة',
      href: 'https://fa.gov.sa/SLA',
      external: true,
    },
    {
      id: 'privacy',
      label: 'سياسة الخصوصية',
      href: 'https://fa.gov.sa/privacy-policy',
      external: true,
    },
    {
      id: 'training',
      label: 'سياسة التدريب والتطوير',
      href: 'https://fa.gov.sa/training-policies',
      external: true,
    },
    {
      id: 'exams',
      label: 'سياسات الاختبار',
      href: 'https://fa.gov.sa/exams-policies',
      external: true,
    },
  ],
  copyright: 'منصة إدارة الخبراء والمدربين المستقلين — الأكاديمية المالية',
  logos: [
    { src: fullLogoWhite, alt: expertHubBranding.organizationName },
    { src: visionLogo, alt: 'رؤية المملكة العربية السعودية 2030' },
    { src: aiYearLogo, alt: 'عام الذكاء الاصطناعي' },
  ],
};

const en: FooterContent = {
  groupsLabel: 'Footer links',
  summaryLabel: 'Overview',
  summaryLinks: [
    { id: 'home', label: 'Home', href: expertHubPaths.landing },
    { id: 'directory', label: 'Expert & Trainer Directory', href: expertHubPaths.directory },
    {
      id: 'about-academy',
      label: 'About the Academy',
      href: 'https://fa.gov.sa/Aboutus',
      external: true,
    },
    {
      id: 'programs',
      label: 'Programs',
      href: 'https://fa.gov.sa/Services/ProgramsOverview',
      external: true,
    },
    {
      id: 'certificates',
      label: 'Certificates',
      href: 'https://fa.gov.sa/Services/Exams/Overview',
      external: true,
    },
    {
      id: 'events',
      label: 'Events',
      href: 'https://fa.gov.sa/Services/Events/Overview',
      external: true,
    },
    {
      id: 'procurement',
      label: 'Procurement and tenders',
      href: 'https://fa.gov.sa/announcement',
      external: true,
    },
  ],
  importantLinksLabel: 'Important links',
  importantLinks: [
    {
      id: 'skills-framework',
      label: 'Financial Skills Framework',
      href: 'https://fa.gov.sa/FinancialSkills/FrameworkStructure',
      external: true,
    },
    {
      id: 'academy-login',
      label: 'Sign in',
      href: 'https://fa.gov.sa/Account/Login',
      external: true,
    },
    {
      id: 'contact-academy',
      label: 'Contact us',
      href: 'https://fa.gov.sa/ContactUs',
      external: true,
    },
    {
      id: 'user-guide',
      label: 'E-services user guide',
      href: 'https://cdn.fa.gov.sa/facdn-container/FAST/production/FA-Website-User-Guide-2025.pdf',
      external: true,
    },
    {
      id: 'testing-centers',
      label: 'Testing centres',
      href: 'https://fa.gov.sa/Services/exams/TestingCenters',
      external: true,
    },
    {
      id: 'faq',
      label: 'FAQ',
      href: 'https://fa.gov.sa/FAQ',
      external: true,
    },
  ],
  contactHeading: 'Contact & support',
  contactItems: [
    { label: 'Phone', value: '+966 8001010015', href: 'tel:+9668001010015' },
    { label: 'Email', value: 'cs@fa.gov.sa', href: 'mailto:cs@fa.gov.sa' },
    { label: 'Location', value: 'King Abdullah Financial District', href: LOCATION_URL },
  ],
  socialHeading: 'Follow us',
  socialLinks,
  policyLinksLabel: 'Legal',
  policyLinks: [
    {
      id: 'wallet-seats',
      label: 'Wallet and e-seats policy',
      href: 'https://fa.gov.sa/wallet-seats-policy',
      external: true,
    },
    {
      id: 'data-sharing',
      label: 'Data sharing policy',
      href: 'https://fa.gov.sa/datasharing-policy',
      external: true,
    },
    {
      id: 'sla',
      label: 'Service level agreement',
      href: 'https://fa.gov.sa/SLA',
      external: true,
    },
    {
      id: 'privacy',
      label: 'Privacy policy',
      href: 'https://fa.gov.sa/privacy-policy',
      external: true,
    },
    {
      id: 'training',
      label: 'Training and development policy',
      href: 'https://fa.gov.sa/training-policies',
      external: true,
    },
    {
      id: 'exams',
      label: 'Examination policies',
      href: 'https://fa.gov.sa/exams-policies',
      external: true,
    },
  ],
  copyright: 'Expert & Independent Trainer Management Platform — Financial Academy',
  logos: [
    { src: fullLogoWhite, alt: expertHubBranding.organizationName },
    { src: visionLogo, alt: 'Saudi Vision 2030' },
    { src: aiYearLogo, alt: 'Year of Artificial Intelligence' },
  ],
};

const FOOTER_CONTENT: Record<Locale, FooterContent> = { ar, en };

export function getExpertHubFooterContent(locale: Locale): FooterContent {
  return FOOTER_CONTENT[locale] ?? FOOTER_CONTENT.ar;
}
