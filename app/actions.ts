'use server'

import questionBank from '@/data/question-bank.json'

const QUIZ_LENGTH = 10
type BankQuestion = {
  number: number
  question: string
  options: Record<string, string>
  marked_answer: string
  open_answer: string | null
}

type QuizSource = {
  file_name: string
  questions: BankQuestion[]
}

const sources = questionBank.documents as QuizSource[]

function isPlayableQuestion(question: BankQuestion) {
  const options = question?.options
  return Boolean(
    question &&
    typeof question.question === 'string' &&
    question.question.trim() &&
    options &&
    typeof options === 'object' &&
    !Array.isArray(options) &&
    Object.keys(options).length >= 2 &&
    Object.values(options).every((option) => typeof option === 'string') &&
    typeof question.marked_answer === 'string' &&
    Object.hasOwn(options, question.marked_answer),
  )
}

const allQuestions = sources.flatMap((source) =>
  source.questions.filter(isPlayableQuestion).map((question) => ({
    ...question,
    sourceDocument: source.file_name,
    key: `${source.file_name}::${question.number}`,
  })),
)
const questionByKey = new Map(allQuestions.map((question) => [question.key, question]))

function shuffle<T>(items: T[]) {
  const shuffled = [...items]
  for (let index = shuffled.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(Math.random() * (index + 1))
    ;[shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]]
  }
  return shuffled
}

function publicQuestion(question: (typeof allQuestions)[number], options: Record<string, string>) {
  return {
    key: question.key,
    sourceDocument: question.sourceDocument,
    number: question.number,
    question: question.question,
    options,
  }
}

export async function getAvailableQuestionCount() {
  return allQuestions.length
}

export async function startQuiz(questionCount: number = QUIZ_LENGTH) {
  if (!Number.isSafeInteger(questionCount) || questionCount < 1 || questionCount > allQuestions.length) {
    throw new Error('Invalid quiz question count')
  }

  const questions = shuffle(allQuestions)
    .slice(0, questionCount)
    .map((question) => {
      const shuffledOptions = shuffle(Object.entries(question.options))
      const options = Object.fromEntries(
        shuffledOptions.map(([, text], index) => [String.fromCharCode(97 + index), text]),
      )
      return { question, options }
    })

  return {
    startedAt: new Date().toISOString(),
    questions: questions.map(({ question, options }) => publicQuestion(question, options)),
    answers: {} as Record<string, string>,
  }
}

export async function revealQuizAnswer(
  questionKey: string,
  options: Record<string, string>,
  selectedAnswer: string,
) {
  const question = questionByKey.get(questionKey)
  if (!question || !options || typeof options !== 'object' || !Object.hasOwn(options, selectedAnswer)) {
    throw new Error('Invalid quiz answer')
  }

  const correctText = question.options[question.marked_answer]
  const correctAnswer = Object.entries(options).find(([, text]) => text === correctText)?.[0]
  if (!correctAnswer) throw new Error('Correct answer is unavailable')

  return {
    correctAnswer,
    isCorrect: options[selectedAnswer] === correctText,
  }
}

export async function finishQuiz(
  answers: Record<string, string>,
  questionOptions: Array<{ key: string; options: Record<string, string> }>,
) {
  const review = questionOptions.flatMap(({ key, options }) => {
    const question = questionByKey.get(key)
    if (!question) return []
    const correctText = question.options[question.marked_answer]
    const correctAnswer = Object.entries(options).find(([, text]) => text === correctText)?.[0] ?? ''
    const selectedAnswer = answers[key] ?? null
    return [{
      questionKey: key,
      question: question.question,
      options,
      correctAnswer,
      selectedAnswer,
      isCorrect: Boolean(selectedAnswer && options[selectedAnswer] === correctText),
      sourceDocument: question.sourceDocument,
    }]
  })
  const correctCount = review.filter((item) => item.isCorrect).length

  return { correctCount, questionCount: questionOptions.length, review }
}

