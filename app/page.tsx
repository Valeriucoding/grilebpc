import { getAvailableQuestionCount } from '@/app/actions'
import { QuizApp } from '@/components/quiz-app'

export default async function HomePage() {
  const maxQuestionCount = await getAvailableQuestionCount()
  return <QuizApp maxQuestionCount={maxQuestionCount} />
}
