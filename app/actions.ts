'use server'

import questionBank from '@/data/question-bank.json'

const QUIZ_LENGTH = 10
type BankQuestion = {
  number: number
  question: string
  options: Record<string, string>
  marked_answer: string
  open_answer: string | null
  explanation: string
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

const LETTER_OPTION_REF_PATTERN =
  /(?:^|[\s,(])\([a-e]\)|\b(?:varianta|variantele|răspunsul|raspunsul|răspunsurile|raspunsurile|regulile|regula)\s+\(?[a-e]\)?(?:\b|$)/i

function normalizeQuestionText(text: string) {
  return text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\b(\d+)\s*[.)]+/g, '$1)')
    .replace(/[:;.\s]+$/g, '')
    .replace(/\s*([;,:()[\]{}=+\-*/<>!&|]+)\s*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

function hasOptionLetterReference(options: Record<string, string>) {
  return Object.values(options).some((text) => LETTER_OPTION_REF_PATTERN.test(text))
}

const allQuestions = sources.flatMap((source) =>
  source.questions.filter(isPlayableQuestion).map((question) => ({
    ...question,
    sourceDocument: source.file_name,
    key: `${source.file_name}::${question.number}`,
  })),
)
const questionByKey = new Map(allQuestions.map((question) => [question.key, question]))
const uniqueQuestions = Array.from(
  allQuestions
    .reduce((map, question) => {
      const normalized = normalizeQuestionText(question.question)
      if (!map.has(normalized)) map.set(normalized, question)
      return map
    }, new Map<string, (typeof allQuestions)[number]>())
    .values(),
)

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

function prepareQuizQuestions(selectedQuestions: Array<(typeof allQuestions)[number]>) {
  return selectedQuestions.map((question) => {
    const options = hasOptionLetterReference(question.options)
      ? { ...question.options }
      : Object.fromEntries(
          shuffle(Object.entries(question.options)).map(([, text], index) => [
            String.fromCharCode(97 + index),
            text,
          ]),
        )
    return publicQuestion(question, options)
  })
}

export async function getAvailableQuestionCount() {
  return uniqueQuestions.length
}

export async function startQuiz(questionCount: number = QUIZ_LENGTH) {
  if (!Number.isSafeInteger(questionCount) || questionCount < 1 || questionCount > uniqueQuestions.length) {
    throw new Error('Invalid quiz question count')
  }

  const questions = prepareQuizQuestions(shuffle(uniqueQuestions).slice(0, questionCount))

  return {
    startedAt: new Date().toISOString(),
    questions,
    answers: {} as Record<string, string>,
  }
}

export async function startRetryQuiz(questionKeys: string[]) {
  if (!Array.isArray(questionKeys)) {
    throw new Error('Invalid retry question keys')
  }

  const selected = Array.from(new Set(questionKeys))
    .map((key) => questionByKey.get(key))
    .filter((question): question is (typeof allQuestions)[number] => Boolean(question))

  if (selected.length === 0) {
    throw new Error('No valid questions to retry')
  }

  const questions = prepareQuizQuestions(shuffle(selected))

  return {
    startedAt: new Date().toISOString(),
    questions,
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
    explanation: question.explanation ?? '',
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
      explanation: question.explanation ?? '',
    }]
  })
  const correctCount = review.filter((item) => item.isCorrect).length

  return { correctCount, questionCount: questionOptions.length, review }
}

