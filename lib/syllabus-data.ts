import { PRACTICE_TOPIC_TITLES } from "@/lib/practice-topics"

export interface SyllabusUnitGuide {
  slug: string
  unitNo: number
  grade: 4 | 5 | 6
  gradeUnitNo: number
  title: string
  practiceHref: "/g4" | "/practice"
  shortSummary: string
  keyTopics: string[]
  keyTerms: string[]
  keywords: string[]
}

export const SYLLABUS_UNITS: SyllabusUnitGuide[] = [
  // ── Grade 4 History & Geography (units 11..16) ──
  {
    slug: "grade-4-working-with-maps",
    unitNo: 11,
    grade: 4,
    gradeUnitNo: 1,
    title: PRACTICE_TOPIC_TITLES[11],
    practiceHref: "/g4",
    shortSummary:
      "Introduces Grade 4 pupils in Mauritius to reading maps, using the four cardinal and intermediate compass points, understanding map symbols, keys (legends), titles, and scale.",
    keyTopics: [
      "Identifying key elements of a map: title, key (legend), symbols, and scale",
      "Using the four cardinal directions (North, South, East, West) and intermediate points (NE, NW, SE, SW)",
      "Locating Mauritius, Rodrigues, and Agalega in the Indian Ocean",
      "Reading simple district and locality plans of Mauritius",
    ],
    keyTerms: ["Compass rose", "North, South, East, West", "Map key (legend)", "Map symbols", "Scale", "Indian Ocean", "Mauritius", "Rodrigues"],
    keywords: ["Grade 4 Working with Maps Mauritius", "MIE Grade 4 History Geography Unit 1", "compass directions map key primary Mauritius"],
  },
  {
    slug: "grade-4-our-natural-environment",
    unitNo: 12,
    grade: 4,
    gradeUnitNo: 2,
    title: PRACTICE_TOPIC_TITLES[12],
    practiceHref: "/g4",
    shortSummary:
      "Explores Mauritius and Rodrigues natural landforms including mountains, hills, plains, central plateau, rivers, waterfalls, beaches, lagoons, and coral reefs.",
    keyTopics: [
      "Distinguishing natural features from man-made features in Mauritius",
      "Identifying mountains, mountain ranges, plains, and the Central Plateau",
      "Understanding coastal features: sandy beaches, lagoons, coral reefs, and cliffs",
      "Caring for rivers, forests, and coastal ecosystems in Mauritius and Rodrigues",
    ],
    keyTerms: ["Mountain range", "Central Plateau", "Plains", "River", "Waterfall", "Lagoon", "Coral reef", "Nature reserve"],
    keywords: ["Grade 4 Our Natural Environment Mauritius", "MIE Grade 4 Unit 2 Geography", "landforms Mauritius lagoons coral reefs"],
  },
  {
    slug: "grade-4-weather",
    unitNo: 13,
    grade: 4,
    gradeUnitNo: 3,
    title: PRACTICE_TOPIC_TITLES[13],
    practiceHref: "/g4",
    shortSummary:
      "Helps Grade 4 learners observe daily weather conditions in Mauritius, recognize weather symbols, read weather charts, and distinguish summer and winter seasons.",
    keyTopics: [
      "Recognizing sunny, cloudy, rainy, and windy weather conditions",
      "Reading and drawing standard weather symbols and weekly weather charts",
      "Understanding temperature, rainfall, and wind direction in everyday life",
      "Comparing warm rainy summers and cool dry winters in Mauritius",
    ],
    keyTerms: ["Weather symbols", "Weather chart", "Thermometer", "Rain gauge", "Wind vane", "Summer", "Winter", "Rainfall"],
    keywords: ["Grade 4 Weather Mauritius", "MIE Grade 4 History Geography Unit 3", "weather symbols chart Mauritius primary"],
  },
  {
    slug: "grade-4-locality-past-and-present",
    unitNo: 14,
    grade: 4,
    gradeUnitNo: 4,
    title: PRACTICE_TOPIC_TITLES[14],
    practiceHref: "/g4",
    shortSummary:
      "Compares how Mauritian villages, towns, houses, transport, and daily life have changed from the past to the present day.",
    keyTopics: [
      "Comparing old and modern buildings, houses, and streets in Mauritian localities",
      "Tracing changes in transport from ox-carts and trains to buses and Metro Express",
      "Understanding how schools, markets, and communication evolved over time",
      "Using old photographs and stories from elders as historical sources",
    ],
    keyTerms: ["Locality", "Past and present", "Historical sources", "Village", "Town", "Old houses", "Transport in Mauritius"],
    keywords: ["Grade 4 Locality Past and Present Mauritius", "MIE Grade 4 Unit 4 History", "how Mauritius changed past and present"],
  },
  {
    slug: "grade-4-people-living-in-our-locality",
    unitNo: 15,
    grade: 4,
    gradeUnitNo: 5,
    title: PRACTICE_TOPIC_TITLES[15],
    practiceHref: "/g4",
    shortSummary:
      "Celebrates the communities, occupations, festivals, places of worship, and shared civic life found in localities across Mauritius and Rodrigues.",
    keyTopics: [
      "Identifying community helpers and services in a Mauritian locality",
      "Appreciating cultural diversity, languages, and festivals celebrated in Mauritius",
      "Recognizing public buildings: post offices, hospitals, markets, and community centres",
      "Practising respect, unity, and civic responsibility in the neighbourhood",
    ],
    keyTerms: ["Community", "Occupations", "Festivals in Mauritius", "Civic responsibility", "Services", "Multicultural heritage"],
    keywords: ["Grade 4 People Living in our Locality Mauritius", "MIE Grade 4 Unit 5 History Geography", "Mauritius communities festivals primary"],
  },
  {
    slug: "grade-4-voyages-of-discovery",
    unitNo: 16,
    grade: 4,
    gradeUnitNo: 6,
    title: PRACTICE_TOPIC_TITLES[16],
    practiceHref: "/g4",
    shortSummary:
      "Introduces early Indian Ocean navigation, Arab, Portuguese, and European sea voyages, and the early sighting of Mauritius and Rodrigues.",
    keyTopics: [
      "Early traders and sailors in the Indian Ocean and the spice trade",
      "Sailing ships, compasses, and sea routes around the Cape of Good Hope",
      "Arab and Portuguese sightings of the Mascarene Islands (Mauritius, Rodrigues, Réunion)",
      "Why early sailors stopped on the islands for fresh water, food, and repairs",
    ],
    keyTerms: ["Indian Ocean", "Mascarene Islands", "Spice trade", "Portuguese sailors", "Arab traders", "Cape of Good Hope", "Sailing ships"],
    keywords: ["Grade 4 Voyages of Discovery Mauritius", "MIE Grade 4 Unit 6 History", "Mascarene Islands discovery Indian Ocean"],
  },

  // ── Grade 5 History & Geography (units 1..5) ──
  {
    slug: "grade-5-our-natural-environment",
    unitNo: 1,
    grade: 5,
    gradeUnitNo: 1,
    title: PRACTICE_TOPIC_TITLES[1],
    practiceHref: "/practice",
    shortSummary:
      "Covers the volcanic origin of Mauritius and Rodrigues, major mountain ranges, volcanic craters, plains, rivers, waterfalls, and reservoirs.",
    keyTopics: [
      "Volcanic formation of Mauritius and Rodrigues in the Indian Ocean",
      "Major mountain peaks and ranges: Piton de la Petite Rivière Noire, Pieter Both, Le Pouce, Corps de Garde, Lion Mountain",
      "Dormant volcanic craters: Trou aux Cerfs, Bassin Blanc, Grand Bassin, Kanaka",
      "Major rivers and reservoirs: Grande Rivière Sud-Est, Mare aux Vacoas, Midlands Dam, La Nicolière, Bagatelle Dam",
    ],
    keyTerms: ["Volcanic island", "Piton de la Petite Rivière Noire", "Trou aux Cerfs", "Central Plateau", "Grande Rivière Sud-Est", "Mare aux Vacoas", "Midlands Dam", "Mont Limon"],
    keywords: ["Grade 5 Our Natural Environment Mauritius", "MIE Grade 5 Unit 1 Geography", "Mauritius mountains rivers craters reservoirs PSAC"],
  },
  {
    slug: "grade-5-discovery-of-mauritius-and-rodrigues",
    unitNo: 2,
    grade: 5,
    gradeUnitNo: 2,
    title: PRACTICE_TOPIC_TITLES[2],
    practiceHref: "/practice",
    shortSummary:
      "Traces the discovery of Mauritius and Rodrigues, the arrival of the Dutch in 1598, and the fauna and flora found on the uninhabited islands including the Dodo and ebony forests.",
    keyTopics: [
      "Arab and Portuguese names for the Mascarene Islands (Dina Arobi, Cirne)",
      "Landing of Dutch sailors under Wybrandt van Warwyck at Grand Port in 1598",
      "Endemic wildlife and plants: the Dodo, giant tortoises, Rodrigues Solitaire, and ebony trees",
      "Why the Dutch named the island Mauritius after Prince Maurits van Nassau",
    ],
    keyTerms: ["Wybrandt van Warwyck", "1598", "Grand Port", "Dodo", "Rodrigues Solitaire", "Ebony trees", "Mascarene Islands", "Prince Maurits"],
    keywords: ["Grade 5 Discovery of Mauritius and Rodrigues", "MIE Grade 5 Unit 2 History", "Dutch arrival 1598 Dodo Grand Port PSAC"],
  },
  {
    slug: "grade-5-settlement-in-mauritius",
    unitNo: 3,
    grade: 5,
    gradeUnitNo: 3,
    title: PRACTICE_TOPIC_TITLES[3],
    practiceHref: "/practice",
    shortSummary:
      "Examines the Dutch settlement (1638–1710), the French period (1715–1810) under Mahé de Labourdonnais and Pierre Poivre, and the British capture of Isle de France in 1810.",
    keyTopics: [
      "Dutch settlement at Fort Frederik Hendrik (1638), introduction of sugar cane and deer, and abandonment in 1710",
      "French possession (Isle de France) and the development of Port Louis by Governor Mahé de Labourdonnais",
      "Pierre Poivre and the Pamplemousses Botanical Garden (spices and agriculture)",
      "Battle of Grand Port (1810) and British takeover under Sir Robert Farquhar",
    ],
    keyTerms: ["Fort Frederik Hendrik", "Dutch settlement 1638", "Isle de France", "Mahé de Labourdonnais", "Pierre Poivre", "Pamplemousses Garden", "Battle of Grand Port 1810"],
    keywords: ["Grade 5 Settlement in Mauritius", "MIE Grade 5 Unit 3 History", "Dutch French British settlement Mauritius PSAC"],
  },
  {
    slug: "grade-5-weather-and-climate",
    unitNo: 4,
    grade: 5,
    gradeUnitNo: 4,
    title: PRACTICE_TOPIC_TITLES[4],
    practiceHref: "/practice",
    shortSummary:
      "Explains Mauritius's tropical maritime climate, South-East Trade Winds, relief and convectional rainfall, temperature differences between coast and plateau, and weather instruments.",
    keyTopics: [
      "Difference between weather and climate in Mauritius and Rodrigues",
      "Effect of altitude: why the Central Plateau (Curepipe) is cooler and wetter than coastal regions",
      "South-East Trade Winds, windward and leeward sides, and relief rainfall",
      "Measuring temperature (°C), rainfall (mm), wind direction, and wind speed",
    ],
    keyTerms: ["Tropical climate", "South-East Trade Winds", "Relief rainfall", "Windward and leeward", "Altitude", "Rain gauge", "Anemometer", "Thermometer"],
    keywords: ["Grade 5 Weather and Climate Mauritius", "MIE Grade 5 Unit 4 Geography", "South-East Trade Winds relief rainfall Mauritius PSAC"],
  },
  {
    slug: "grade-5-port-louis-capital-of-mauritius",
    unitNo: 5,
    grade: 5,
    gradeUnitNo: 5,
    title: PRACTICE_TOPIC_TITLES[5],
    practiceHref: "/practice",
    shortSummary:
      "Studies the history, strategic harbour, administrative functions, landmarks, and modern urban life of Port Louis, the capital city of Mauritius.",
    keyTopics: [
      "Why Mahé de Labourdonnais chose Port Louis over Grand Port for its sheltered harbour",
      "Historic buildings and sites: Government House, Place d'Armes, Caudan Waterfront, Fort Adelaide (La Citadelle), Central Market",
      "Role of Port Louis as the administrative, commercial, and port centre of Mauritius",
      "Port Mathurin as the administrative capital of Rodrigues",
    ],
    keyTerms: ["Port Louis", "Sheltered harbour", "Mahé de Labourdonnais", "Government House", "La Citadelle", "Place d'Armes", "Port Mathurin"],
    keywords: ["Grade 5 Port Louis capital of Mauritius", "MIE Grade 5 Unit 5 History Geography", "Port Louis landmarks harbour PSAC quiz"],
  },

  // ── Grade 6 History & Geography / PSAC (units 6..10) ──
  {
    slug: "grade-6-land-use",
    unitNo: 6,
    grade: 6,
    gradeUnitNo: 1,
    title: PRACTICE_TOPIC_TITLES[6],
    practiceHref: "/practice",
    shortSummary:
      "Examines how land is used across Mauritius and Rodrigues for agriculture, sugar cane, residential areas, industrial zones, smart cities, tourism, and forest conservation.",
    keyTopics: [
      "Categories of land use: agricultural, residential, commercial, industrial, recreational, and forests",
      "Changes in agricultural land use from sugar cane plantations to diversified crops and urban growth",
      "Land use for tourism (coastal resorts), ICT/cybercities (Ebène), and transport infrastructure",
      "Sustainable land management and protecting fertile soil and nature reserves",
    ],
    keyTerms: ["Land use", "Agriculture", "Sugar cane", "Residential zones", "Industrial zones", "Tourism", "Wasteland", "Sustainable development"],
    keywords: ["PSAC Grade 6 Land Use Mauritius", "MIE Grade 6 Unit 1 Geography", "land use changes Mauritius sugar cane PSAC revision"],
  },
  {
    slug: "grade-6-people-in-the-island-in-the-past",
    unitNo: 7,
    grade: 6,
    gradeUnitNo: 2,
    title: PRACTICE_TOPIC_TITLES[7],
    practiceHref: "/practice",
    shortSummary:
      "Covers the history of enslaved people, maroon resistance at Le Morne Brabant, the abolition of slavery on 1 February 1835, and the arrival of indentured labourers at Aapravasi Ghat.",
    keyTopics: [
      "Origins and harsh living and working conditions of enslaved people in Mauritius",
      "Maroons and Le Morne Brabant as a symbol of freedom and resistance",
      "Abolition of slavery on 1 February 1835 and the apprenticeship system",
      "Arrival of Indian indentured labourers (1834 onwards) through Aapravasi Ghat and Chinese traders",
    ],
    keyTerms: ["Slavery in Mauritius", "Maroons", "Le Morne Brabant", "1 February 1835", "Abolition of slavery", "Indentured labourers", "Aapravasi Ghat", "UNESCO World Heritage"],
    keywords: ["PSAC Grade 6 People in the island in the past", "MIE Grade 6 Unit 2 History", "abolition of slavery 1835 Aapravasi Ghat Le Morne PSAC"],
  },
  {
    slug: "grade-6-natural-hazards",
    unitNo: 8,
    grade: 6,
    gradeUnitNo: 3,
    title: PRACTICE_TOPIC_TITLES[8],
    practiceHref: "/practice",
    shortSummary:
      "Focuses on tropical cyclones, torrential rains, flash floods, droughts, and coastal erosion in Mauritius and Rodrigues, including cyclone warning classes and safety precautions.",
    keyTopics: [
      "Formation, structure (eye and eye wall), and season of tropical cyclones in the South-West Indian Ocean",
      "Mauritius cyclone warning system (Class I, II, III, IV) and safety measures before, during, and after a cyclone",
      "Causes and impacts of torrential rain, flash floods, landslides, and droughts",
      "Climate change, sea-level rise, coral bleaching, and disaster preparedness",
    ],
    keyTerms: ["Tropical cyclone", "Eye of the cyclone", "Cyclone warning classes", "Flash floods", "Torrential rain", "Drought", "Climate change", "Meteorological Services"],
    keywords: ["PSAC Grade 6 Natural Hazards Mauritius", "MIE Grade 6 Unit 3 Geography", "cyclones warning classes flash floods Mauritius PSAC"],
  },
  {
    slug: "grade-6-celebrating-independence",
    unitNo: 9,
    grade: 6,
    gradeUnitNo: 4,
    title: PRACTICE_TOPIC_TITLES[9],
    practiceHref: "/practice",
    shortSummary:
      "Explores Mauritius's journey to Independence on 12 March 1968, becoming a Republic on 12 March 1992, national symbols (Flag, Coat of Arms, National Anthem), and Rodrigues autonomy.",
    keyTopics: [
      "Path to Independence and key Mauritian leaders including Sir Seewoosagur Ramgoolam",
      "Independence Day (12 March 1968) and Republic Day (12 March 1992)",
      "Meaning of the four colours of the Mauritian National Flag (Red, Blue, Yellow, Green)",
      "Elements of the Coat of Arms (Dodo, Sambar deer, sugar cane, ship, key, star, Stella Clavisque Maris Indici) and the National Anthem",
    ],
    keyTerms: ["12 March 1968", "12 March 1992", "Sir Seewoosagur Ramgoolam", "National Flag", "Coat of Arms", "Stella Clavisque Maris Indici", "Motherland", "Rodrigues Regional Assembly"],
    keywords: ["PSAC Grade 6 Celebrating Independence Mauritius", "MIE Grade 6 Unit 4 History", "Mauritius Independence 1968 Republic 1992 Flag Coat of Arms PSAC"],
  },
  {
    slug: "grade-6-our-heritage",
    unitNo: 10,
    grade: 6,
    gradeUnitNo: 5,
    title: PRACTICE_TOPIC_TITLES[10],
    practiceHref: "/practice",
    shortSummary:
      "Highlights Mauritius and Rodrigues's natural, historical, and cultural heritage, UNESCO World Heritage sites, museums, traditional Sega music and dance, and heritage conservation.",
    keyTopics: [
      "Understanding historical heritage, cultural heritage, and natural heritage",
      "UNESCO World Heritage Sites in Mauritius: Aapravasi Ghat and Le Morne Cultural Landscape",
      "Intangible cultural heritage: Sega Tipik, Sega Tambour of Rodrigues, Bhojpuri Geet Gawai, traditional crafts, and cuisine",
      "Natural heritage sites and museums: Black River Gorges, Île aux Aigrettes, François Leguat Reserve, Natural History Museum, Blue Penny Museum",
    ],
    keyTerms: ["Cultural heritage", "Natural heritage", "Historical heritage", "Aapravasi Ghat", "Le Morne", "Sega Tipik", "Black River Gorges", "Blue Penny Museum"],
    keywords: ["PSAC Grade 6 Our Heritage Mauritius", "MIE Grade 6 Unit 5 History Geography", "UNESCO Mauritius heritage Sega museums PSAC quiz"],
  },
]

export function getSyllabusUnitBySlug(slug: string): SyllabusUnitGuide | undefined {
  return SYLLABUS_UNITS.find((u) => u.slug === slug)
}
