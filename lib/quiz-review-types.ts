export interface QuizReviewItem {
  questionNumber: number
  questionType: string
  questionText: string
  imageUrl?: string | null
  isCorrect: boolean | null
  studentAnswerText: string
  studentAnswerList?: string[]
  correctAnswerText: string
  correctAnswerList?: string[]
  note?: string
  starsEarned?: number
}
