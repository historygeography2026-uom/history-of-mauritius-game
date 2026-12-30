export const SITE_URL = "https://www.grade6hg.com"
export const SITE_NAME = "PSAC Learning Hub"
export const SITE_TITLE = "PSAC Learning Hub - Mauritius History & Geography (Grades 4-6)"
export const INDEXNOW_KEY = "7c3aed66a8b24f1e9d04c1b7e5f29a31"
export const SITE_DESCRIPTION =
  "Free interactive History and Geography revision portal for Mauritius PSAC primary students (Grades 4, 5 & 6). Practise MIE textbook units, Live Quizzes, and explore Mauritius & Rodrigues maps."

export const SITE_KEYWORDS = [
  "PSAC Mauritius",
  "Primary School Achievement Certificate Mauritius",
  "PSAC History and Geography",
  "PSAC Modular Assessment History and Geography",
  "Grade 6 History and Geography Mauritius",
  "Grade 5 History and Geography Mauritius",
  "Grade 4 History and Geography Mauritius",
  "PSAC revision quiz Mauritius",
  "PSAC History Geography past papers practice",
  "Mauritius Examinations Syndicate MES History Geography",
  "Mauritius Institute of Education MIE textbooks Grades 4 5 6",
  "Nine-Year Continuous Basic Education Mauritius",
  "Gamification platform primary education Mauritius",
  "Game-based learning Mauritius primary school",
  "Adaptive practice quizzes Mauritius",
  "History of Mauritius Dutch French British period",
  "Abolition of slavery 1835 Mauritius",
  "Indentured labourers Aapravasi Ghat Le Morne Brabant",
  "Mauritius Independence 12 March 1968 Republic 1992",
  "Mauritius Flag Coat of Arms national symbols",
  "Geography of Mauritius districts rivers mountains reservoirs",
  "Mauritius cyclones natural hazards weather climate",
  "Mauritius land use sugar cane tourism heritage",
  "Port Louis capital of Mauritius",
  "Rodrigues island Port Mathurin Mont Limon",
  "PSAC Learning Hub",
  "grade6hg",
  "Live Quiz PSAC Mauritius",
  "University of Mauritius educational portal",
]

export const PSAC_FAQ_ITEMS = [
  {
    question: "Is PSAC Learning Hub free for students in Mauritius?",
    answer:
      "Yes. PSAC Learning Hub (grade6hg.com) is completely free to use for students, teachers, and parents preparing for Mauritius primary school History and Geography.",
  },
  {
    question: "Which primary grades and subjects are covered?",
    answer:
      "The portal covers History and Geography for Grades 4, 5, and 6 following the Mauritius Institute of Education (MIE) primary curriculum, including interactive Game Mode levels, topic-by-topic Practice Mode units, and an interactive map of Mauritius and Rodrigues.",
  },
  {
    question: "What types of questions can students practise?",
    answer:
      "Students practise five interactive formats: Multiple Choice (MCQ), True or False, Fill-in-the-Blank, Matching Pairs, and Chronological Ordering/Reordering, with answer review at the end of every quiz.",
  },
  {
    question: "How does level unlocking and passing work?",
    answer:
      "Every Game Mode level (Easy, Medium, and Hard) and Practice module uses a 70% pass mark so students build genuine mastery before moving to the next level.",
  },
  {
    question: "How does Live Quiz work?",
    answer:
      "Registered students can join scheduled public or classroom Live Quiz competitions with 1 click or a 6-digit PIN, answer questions simultaneously, see the live moving leaderboard, and review all correct answers at the end.",
  },
  {
    question: "Who developed PSAC Learning Hub?",
    answer:
      "PSAC Learning Hub was developed at the University of Mauritius by Abdallah Peerally and Sameerchand Pudaruth, supported by the Higher Education Commission (HEC) of Mauritius (award INT-2025-00135), with permission from the Mauritius Institute of Education (MIE) to use its Grades 4, 5, and 6 History and Geography textbooks.",
  },
] as const

export function buildHomeStructuredData() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        url: SITE_URL,
        name: SITE_NAME,
        alternateName: ["grade6hg", "Mauritius PSAC History and Geography Hub"],
        description: SITE_DESCRIPTION,
        inLanguage: "en-MU",
        publisher: {
          "@id": `${SITE_URL}/#organization`,
        },
      },
      {
        "@type": "EducationalOrganization",
        "@id": `${SITE_URL}/#organization`,
        name: SITE_NAME,
        url: SITE_URL,
        logo: {
          "@type": "ImageObject",
          url: `${SITE_URL}/icon-192x192.png`,
          width: 192,
          height: 192,
        },
        sameAs: ["https://www.facebook.com/hgmauritius/"],
        areaServed: {
          "@type": "Country",
          name: "Mauritius",
        },
      },
      {
        "@type": "LearningResource",
        "@id": `${SITE_URL}/#learning-resource`,
        name: SITE_TITLE,
        description: SITE_DESCRIPTION,
        url: SITE_URL,
        inLanguage: "en",
        isAccessibleForFree: true,
        learningResourceType: ["Quiz", "Interactive Resource", "Practice Exercise"],
        educationalLevel: ["Grade 4", "Grade 5", "Grade 6", "Primary School (PSAC Mauritius)"],
        about: [
          "History of Mauritius",
          "Geography of Mauritius",
          "Rodrigues Island",
          "Primary School Achievement Certificate (PSAC)",
        ],
        audience: {
          "@type": "EducationalAudience",
          educationalRole: "student",
        },
        provider: {
          "@id": `${SITE_URL}/#organization`,
        },
      },
      {
        "@type": "WebApplication",
        "@id": `${SITE_URL}/#webapp`,
        name: SITE_NAME,
        url: SITE_URL,
        applicationCategory: "EducationalApplication",
        operatingSystem: "Any (Web Browser)",
        browserRequirements: "Requires modern web browser",
        inLanguage: "en-MU",
        isAccessibleForFree: true,
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "MUR",
        },
        description: SITE_DESCRIPTION,
        publisher: {
          "@id": `${SITE_URL}/#organization`,
        },
      },
    ],
  }
}

export function buildFaqStructuredData() {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: PSAC_FAQ_ITEMS.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  }
}
