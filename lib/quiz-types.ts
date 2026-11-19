export type QuizQuestion = {
  key: string
  sourceDocument: string
  number: number
  question: string
  options: Record<string, string>
}

export type ActiveQuiz = {
  startedAt: string
  questions: QuizQuestion[]
  answers: Record<string, string>
}

export type AttemptSummary = {
  id: string
  sourceDocument: string
  questionCount: number
  correctCount: number
  status: string
  startedAt: Date
  completedAt: Date | null
  elapsedSeconds: number | null
}

export type DashboardData = {
  sources: string[]
  attempts: AttemptSummary[]
  bookmarks: (QuizQuestion & { createdAt: string })[]
  activeQuiz: ActiveQuiz | null
  stats: {
    completedQuizzes: number
    accuracy: number
    savedQuestions: number
  }
}
