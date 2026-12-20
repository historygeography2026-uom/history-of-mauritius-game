/**
 * Shared unit-to-topic mapping across Practice Mode selector, quiz header, and review screen.
 * Safe for both client components and server route handlers (no UI/icon imports).
 */

export const PRACTICE_TOPIC_TITLES: Record<number, string> = {
  // Grade 5 History & Geography (unit_no 1..5)
  1: "Our Natural Environment",
  2: "Discovery of Mauritius & Rodrigues",
  3: "Settlement in Mauritius",
  4: "Weather and Climate",
  5: "Port Louis: the capital of Mauritius",
  // Grade 6 History & Geography (unit_no 6..10)
  6: "Land Use",
  7: "People in the island in the past",
  8: "Natural Hazards",
  9: "Celebrating Independence",
  10: "Our Heritage",
  // Grade 4 History & Geography (unit_no 11..16)
  11: "Working with Maps",
  12: "Our Natural Environment",
  13: "Weather",
  14: "Locality - Past and Present",
  15: "People Living in our Locality",
  16: "Voyages of Discovery",
  // Grade 4 Science (unit_no 17..24)
  17: "Living Things",
  18: "Air",
  19: "Plants",
  20: "Animals",
  21: "Water",
  22: "Materials",
  23: "Energy",
  24: "Pollution in our Environment",
}

export function getPracticeTopicTitle(unitNo?: number | null): string | null {
  if (!unitNo || !PRACTICE_TOPIC_TITLES[unitNo]) return null
  return PRACTICE_TOPIC_TITLES[unitNo]
}

/**
 * Formats a clear quiz header / review title such as:
 *   "Grade 5 Unit 1: Our Natural Environment"
 */
export function formatPracticeTopicLabel(unit?: {
  unit_no?: number | null
  unit_name?: string | null
} | null): string {
  if (!unit) return "Practice Quiz"
  const topic = getPracticeTopicTitle(unit.unit_no)
  const unitName = unit.unit_name?.trim()
  if (unitName && topic) {
    return unitName.toLowerCase().includes(topic.toLowerCase())
      ? unitName
      : `${unitName}: ${topic}`
  }
  return topic || unitName || "Practice Quiz"
}
