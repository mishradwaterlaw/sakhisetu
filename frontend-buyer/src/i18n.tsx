import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Language = "en" | "kn" | "hi";

export const LANGUAGES: { code: Language; nativeLabel: string }[] = [
  { code: "en", nativeLabel: "English" },
  { code: "kn", nativeLabel: "ಕನ್ನಡ" },
  { code: "hi", nativeLabel: "हिन्दी" },
];

const STORAGE_KEY = "sakhi.buyer.lang";

const en = {
  tagline: "Women · Work · Enterprise",
  buyerPortal: "Buyer portal",
  buyerWorkspace: "Buyer workspace",
  orders: "Orders",
  orderProgress: "Order progress",
  orderProgressDesc: "Track your orders, delivery dates, and group quality checks.",
  searchOrdersPlaceholder: "Find an order or group…",
  searchOrdersAria: "Search orders",
  loadingOrders: "Loading your orders…",
  retry: "Retry",
  totalOrders: "Total orders",
  unitsOrdered: "Units ordered",
  unitsPassedQc: "Units passed QC",
  yourOrders: "Your orders",
  noMatchingOrders: "No matching orders",
  noOrdersYet: "No orders yet",
  tryAnotherOrder: "Try another order code or group name.",
  ordersAppearHere: "Orders placed with a group will appear here.",
  quantity: "Quantity",
  unitsLabel: "{count} units",
  agreedUnitPrice: "Agreed unit price",
  pending: "Pending",
  dueDate: "Due date",
  buyerToken: "Buyer access token",
  viewOrders: "View orders",
  signOut: "Sign out",
  extensionTitle: "Delivery date change requested",
  extensionDates: "The group asks to move delivery from {current} to {proposed}.",
  approveDate: "Approve new date",
  keepDate: "Keep current date",
  extensionApproved: "New delivery date approved.",
  extensionDeclined: "Request declined. The delivery date is unchanged.",
  unscheduled: "Unscheduled",
  milestoneProgress: "Milestone progress",
  stagesProgress: "{done} of {total} stages",
  unitsPassed: "{count} units passed",
  unitsFlagged: "{count} units flagged",
  qualityCriteriaReview: "Quality criteria under review",
  transparentBreakdown: "Transparent Cost Breakdown (MVP ₹{mvp}/unit):",
  material: "Material",
  labour: "Labour",
  overhead: "Overhead",
  shgMargin: "SHG Margin",
  revisedOfferPlaceholder: "Revised offer (₹/unit)",
  submitRevisedOffer: "Submit revised offer",
  revisedOfferSubmitted: "Revised offer submitted.",
  revisedOfferFailed: "Failed to submit offer.",
  languageLabel: "Language",
  statusDRAFT: "Draft review",
  statusCONFIRMED: "Confirmed",
  statusCOUNTER_OFFER_SENT: "Counter-offer sent",
  statusNEGOTIATING: "Negotiating",
  statusPRICING_APPROVED: "Price approved",
  statusALLOCATION_PROPOSED: "Plan proposed",
  statusALLOCATION_APPROVED: "Plan approved",
  statusIN_PRODUCTION: "In production",
  statusQC_PENDING: "Quality review",
  statusQC_CLEARED: "QC cleared",
  statusPAYOUT_PENDING: "Group review",
  statusPAYOUT_APPROVED: "Contest window",
  statusDISPUTED: "Disputed",
  statusDECLINED: "Declined",
  statusDISBURSED: "Disbursed",
};

export type BuyerTranslationKey = keyof typeof en;

const kn: Record<BuyerTranslationKey, string> = {
  tagline: "ಮಹಿಳೆಯರು · ಕೆಲಸ · ಉದ್ಯಮ",
  buyerPortal: "ಖರೀದಿದಾರರ ಪೋರ್ಟಲ್",
  buyerWorkspace: "ಖರೀದಿದಾರರ ಕಾರ್ಯಕ್ಷೇತ್ರ",
  orders: "ಆರ್ಡರ್‌ಗಳು",
  orderProgress: "ಆರ್ಡರ್ ಪ್ರಗತಿ",
  orderProgressDesc: "ನಿಮ್ಮ ಆರ್ಡರ್‌ಗಳು, ವಿತರಣಾ ದಿನಾಂಕಗಳು ಮತ್ತು ಗುಂಪಿನ ಗುಣಮಟ್ಟ ತಪಾಸಣೆಯನ್ನು ಟ್ರ್ಯಾಕ್ ಮಾಡಿ.",
  searchOrdersPlaceholder: "ಆರ್ಡರ್ ಅಥವಾ ಗುಂಪನ್ನು ಹುಡುಕಿ…",
  searchOrdersAria: "ಆರ್ಡರ್‌ಗಳನ್ನು ಹುಡುಕಿ",
  loadingOrders: "ನಿಮ್ಮ ಆರ್ಡರ್‌ಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ…",
  retry: "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ",
  totalOrders: "ಒಟ್ಟು ಆರ್ಡರ್‌ಗಳು",
  unitsOrdered: "ಆರ್ಡರ್ ಮಾಡಿದ ಘಟಕಗಳು",
  unitsPassedQc: "QC ತೇರ್ಗಡೆಯಾದ ಘಟಕಗಳು",
  yourOrders: "ನಿಮ್ಮ ಆರ್ಡರ್‌ಗಳು",
  noMatchingOrders: "ಹೊಂದಿಕೆಯಾಗುವ ಆರ್ಡರ್‌ಗಳಿಲ್ಲ",
  noOrdersYet: "ಇನ್ನೂ ಯಾವುದೇ ಆರ್ಡರ್‌ಗಳಿಲ್ಲ",
  tryAnotherOrder: "ಬೇರೆ ಆರ್ಡರ್ ಕೋಡ್ ಅಥವಾ ಗುಂಪಿನ ಹೆಸರನ್ನು ಪ್ರಯತ್ನಿಸಿ.",
  ordersAppearHere: "ಗುಂಪಿನೊಂದಿಗೆ ನೀಡಿದ ಆರ್ಡರ್‌ಗಳು ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತವೆ.",
  quantity: "ಪ್ರಮಾಣ",
  unitsLabel: "{count} ಘಟಕಗಳು",
  agreedUnitPrice: "ಒಪ್ಪಿದ ಘಟಕ ಬೆಲೆ",
  pending: "ಬಾಕಿ ಇದೆ",
  dueDate: "ಅಂತಿಮ ದಿನಾಂಕ",
  buyerToken: "ಖರೀದಿದಾರರ ಪ್ರವೇಶ ಟೋಕನ್",
  viewOrders: "ಆರ್ಡರ್‌ಗಳನ್ನು ನೋಡಿ",
  signOut: "ಸೈನ್ ಔಟ್",
  extensionTitle: "ವಿತರಣಾ ದಿನಾಂಕ ಬದಲಾವಣೆಯ ವಿನಂತಿ",
  extensionDates: "ವಿತರಣೆಯನ್ನು {current} ರಿಂದ {proposed} ಗೆ ಮುಂದೂಡಲು ಗುಂಪು ವಿನಂತಿಸಿದೆ.",
  approveDate: "ಹೊಸ ದಿನಾಂಕ ಅನುಮೋದಿಸಿ",
  keepDate: "ಈಗಿನ ದಿನಾಂಕ ಉಳಿಸಿ",
  extensionApproved: "ಹೊಸ ವಿತರಣಾ ದಿನಾಂಕ ಅನುಮೋದಿಸಲಾಗಿದೆ.",
  extensionDeclined: "ವಿನಂತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ. ವಿತರಣಾ ದಿನಾಂಕ ಬದಲಾಗಿಲ್ಲ.",
  unscheduled: "ನಿಗದಿಯಾಗಿಲ್ಲ",
  milestoneProgress: "ಹಂತದ ಪ್ರಗತಿ",
  stagesProgress: "{total} ರಲ್ಲಿ {done} ಹಂತಗಳು",
  unitsPassed: "{count} ಘಟಕಗಳು ತೇರ್ಗಡೆ",
  unitsFlagged: "{count} ಘಟಕಗಳು ಗುರುತಿಸಲ್ಪಟ್ಟಿವೆ",
  qualityCriteriaReview: "ಗುಣಮಟ್ಟದ ಮಾನದಂಡ ಪರಿಶೀಲನೆಯಲ್ಲಿದೆ",
  transparentBreakdown: "ಪಾರದರ್ಶಕ ವೆಚ್ಚದ ವಿವರ (ಕನಿಷ್ಠ ಬೆಲೆ ₹{mvp}/ಘಟಕ):",
  material: "ಸಾಮಗ್ರಿ",
  labour: "ಶ್ರಮ",
  overhead: "ಮೇಲ್ವೆಚ್ಚ",
  shgMargin: "SHG ಲಾಭಾಂಶ",
  revisedOfferPlaceholder: "ಪರಿಷ್ಕೃತ ದರ (₹/ಘಟಕ)",
  submitRevisedOffer: "ಪರಿಷ್ಕೃತ ದರ ಸಲ್ಲಿಸಿ",
  revisedOfferSubmitted: "ಪರಿಷ್ಕೃತ ದರ ಸಲ್ಲಿಸಲಾಗಿದೆ.",
  revisedOfferFailed: "ದರ ಸಲ್ಲಿಸಲು ವಿಫಲವಾಗಿದೆ.",
  languageLabel: "ಭಾಷೆ",
  statusDRAFT: "ಕರಡು ಪರಿಶೀಲನೆ",
  statusCONFIRMED: "ದೃಢೀಕರಿಸಲಾಗಿದೆ",
  statusCOUNTER_OFFER_SENT: "ಪ್ರತಿ-ಪ್ರಸ್ತಾವನೆ ಕಳುಹಿಸಲಾಗಿದೆ",
  statusNEGOTIATING: "ಮಾತುಕತೆ ನಡೆಯುತ್ತಿದೆ",
  statusPRICING_APPROVED: "ಬೆಲೆ ಅನುಮೋದಿತ",
  statusALLOCATION_PROPOSED: "ಯೋಜನೆ ಪ್ರಸ್ತಾವಿತ",
  statusALLOCATION_APPROVED: "ಯೋಜನೆ ಅನುಮೋದಿತ",
  statusIN_PRODUCTION: "ಉತ್ಪಾದನೆಯಲ್ಲಿ",
  statusQC_PENDING: "ಗುಣಮಟ್ಟ ಪರಿಶೀಲನೆ",
  statusQC_CLEARED: "QC ಪೂರ್ಣಗೊಂಡಿದೆ",
  statusPAYOUT_PENDING: "ಗುಂಪಿನ ಪರಿಶೀಲನೆ",
  statusPAYOUT_APPROVED: "ಆಕ್ಷೇಪಣೆ ಅವಧಿ",
  statusDISPUTED: "ವಿವಾದಿತ",
  statusDECLINED: "ನಿರಾಕರಿಸಲಾಗಿದೆ",
  statusDISBURSED: "ಪಾವತಿಸಲಾಗಿದೆ",
};

const hi: Record<BuyerTranslationKey, string> = {
  tagline: "महिलाएं · कार्य · उद्यम",
  buyerPortal: "खरीदार पोर्टल",
  buyerWorkspace: "खरीदार कार्यक्षेत्र",
  orders: "ऑर्डर",
  orderProgress: "ऑर्डर प्रगति",
  orderProgressDesc: "अपने ऑर्डर, डिलीवरी तिथियां और समूह गुणवत्ता जांच ट्रैक करें।",
  searchOrdersPlaceholder: "ऑर्डर या समूह खोजें…",
  searchOrdersAria: "ऑर्डर खोजें",
  loadingOrders: "आपके ऑर्डर लोड हो रहे हैं…",
  retry: "पुनः प्रयास करें",
  totalOrders: "कुल ऑर्डर",
  unitsOrdered: "ऑर्डर की गई इकाइयां",
  unitsPassedQc: "QC पास इकाइयां",
  yourOrders: "आपके ऑर्डर",
  noMatchingOrders: "कोई मेल खाने वाला ऑर्डर नहीं",
  noOrdersYet: "अभी तक कोई ऑर्डर नहीं",
  tryAnotherOrder: "दूसरा ऑर्डर कोड या समूह नाम आज़माएं।",
  ordersAppearHere: "समूह के साथ दिए गए ऑर्डर यहां दिखाई देंगे।",
  quantity: "मात्रा",
  unitsLabel: "{count} इकाइयां",
  agreedUnitPrice: "स्वीकृत इकाई मूल्य",
  pending: "लंबित",
  dueDate: "नियत तिथि",
  buyerToken: "खरीदार का एक्सेस टोकन",
  viewOrders: "ऑर्डर देखें",
  signOut: "साइन आउट करें",
  extensionTitle: "डिलीवरी की तारीख बदलने का अनुरोध",
  extensionDates: "समूह ने डिलीवरी {current} से बढ़ाकर {proposed} करने का अनुरोध किया है।",
  approveDate: "नई तारीख मंज़ूर करें",
  keepDate: "मौजूदा तारीख रखें",
  extensionApproved: "नई डिलीवरी तारीख मंज़ूर हो गई।",
  extensionDeclined: "अनुरोध अस्वीकार हुआ। डिलीवरी की तारीख वही है।",
  unscheduled: "अनिर्धारित",
  milestoneProgress: "चरण प्रगति",
  stagesProgress: "{total} में से {done} चरण",
  unitsPassed: "{count} इकाइयां पास",
  unitsFlagged: "{count} इकाइयां फ्लैग की गईं",
  qualityCriteriaReview: "गुणवत्ता मानदंड समीक्षाधीन",
  transparentBreakdown: "पारदर्शी लागत विवरण (न्यूनतम मूल्य ₹{mvp}/इकाई):",
  material: "सामग्री",
  labour: "श्रम",
  overhead: "ऊपरी व्यय",
  shgMargin: "SHG मार्जिन",
  revisedOfferPlaceholder: "संशोधित प्रस्ताव (₹/इकाई)",
  submitRevisedOffer: "संशोधित प्रस्ताव भेजें",
  revisedOfferSubmitted: "संशोधित प्रस्ताव भेजा गया।",
  revisedOfferFailed: "प्रस्ताव भेजने में विफल।",
  languageLabel: "भाषा",
  statusDRAFT: "ड्राफ्ट समीक्षा",
  statusCONFIRMED: "पुष्ट",
  statusCOUNTER_OFFER_SENT: "जवाबी प्रस्ताव भेजा गया",
  statusNEGOTIATING: "बातचीत जारी",
  statusPRICING_APPROVED: "मूल्य स्वीकृत",
  statusALLOCATION_PROPOSED: "योजना प्रस्तावित",
  statusALLOCATION_APPROVED: "योजना स्वीकृत",
  statusIN_PRODUCTION: "उत्पादन में",
  statusQC_PENDING: "गुणवत्ता समीक्षा",
  statusQC_CLEARED: "QC पूर्ण",
  statusPAYOUT_PENDING: "समूह समीक्षा",
  statusPAYOUT_APPROVED: "आपत्ति अवधि",
  statusDISPUTED: "विवादित",
  statusDECLINED: "अस्वीकृत",
  statusDISBURSED: "भुगतान किया गया",
};

const dictionaries: Record<Language, Record<BuyerTranslationKey, string>> = { en, kn, hi };

const dataTranslations: Record<string, { kn: string; hi: string }> = {
  "Kaveri Mahila Sangha": { kn: "ಕಾವೇರಿ ಮಹಿಳಾ ಸಂಘ", hi: "कावेरी महिला संघ" },
  "Cauvery Mahila Sangha": { kn: "ಕಾವೇರಿ ಮಹಿಳಾ ಸಂಘ", hi: "कावेरी महिला संघ" },
  "Cotton Tote Bag": { kn: "ಹತ್ತಿ ಟೋಟ್ ಬ್ಯಾಗ್", hi: "कॉटन टोट बैग" },
};

export function localeTag(lang: Language): string {
  return lang === "kn" ? "kn-IN" : lang === "hi" ? "hi-IN" : "en-IN";
}

interface I18nContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (key: BuyerTranslationKey, vars?: Record<string, string | number>) => string;
  tData: (text: string | null | undefined) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function readStoredLang(): Language {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "en" || saved === "kn" || saved === "hi") return saved;
  } catch {
    // ignore
  }
  return "en";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(readStoredLang);

  function setLang(next: Language) {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  function t(key: BuyerTranslationKey, vars?: Record<string, string | number>): string {
    let text = dictionaries[lang][key] ?? en[key];
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        text = text.replaceAll(`{${k}}`, String(v));
      }
    }
    return text;
  }

  function tData(text: string | null | undefined): string {
    if (!text) return "";
    if (lang === "en") return text;
    return dataTranslations[text]?.[lang] ?? text;
  }

  return <I18nContext.Provider value={{ lang, setLang, t, tData }}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used within I18nProvider");
  return ctx;
}
