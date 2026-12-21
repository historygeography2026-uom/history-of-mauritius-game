export const SITE_URL = "https://www.grade6hg.com"
export const SITE_NAME = "PSAC Learning Hub"
export const SITE_TITLE = "PSAC Learning Hub — Free Mauritius History & Geography Quizzes (Grades 4, 5 & 6)"
export const SITE_DESCRIPTION =
  "Free interactive History and Geography revision platform for Mauritius PSAC primary students (Grades 4, 5, and 6). Practise MIE textbook topics, gamified quizzes, and explore the interactive map of Mauritius and Rodrigues."

export const SITE_KEYWORDS = [
  "PSAC Mauritius",
  "PSAC History and Geography",
  "Grade 6 History and Geography Mauritius",
  "Grade 5 History and Geography Mauritius",
  "Grade 4 History and Geography Mauritius",
  "PSAC revision quiz Mauritius",
  "MIE History and Geography textbooks Mauritius",
  "Mauritius primary school quizzes",
  "History of Mauritius for kids",
  "Geography of Mauritius rivers mountains districts",
  "Rodrigues island geography Mauritius",
  "PSAC Learning Hub",
  "grade6hg",
  "University of Mauritius educational game",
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
        logo: `${SITE_URL}/icon.svg`,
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
