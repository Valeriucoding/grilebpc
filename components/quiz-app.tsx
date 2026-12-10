'use client'

import Image from 'next/image'
import { finishQuiz, revealQuizAnswer, startQuiz, startRetryQuiz } from '@/app/actions'
import type { ActiveQuiz, QuizQuestion } from '@/lib/quiz-types'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Clock3,
  Copy,
  FileQuestion,
  Home,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

const DEFAULT_TIME_LIMIT_SECONDS = 15 * 60
const DEFAULT_QUESTION_COUNT = 10
const MAX_CUSTOM_MINUTES = 180

type TimeLimitMode = 'untimed' | 'preset' | 'custom'
type ReviewFilter = 'all' | 'incorrect' | 'correct' | 'unanswered'

type ReviewItem = {
  questionKey: string
  question: string
  options: Record<string, string>
  correctAnswer: string
  selectedAnswer: string | null
  isCorrect: boolean
  sourceDocument: string
  explanation: string
}

type QuizResult = {
  correctCount: number
  questionCount: number
  review: ReviewItem[]
}

type FeedbackTiming = 'immediate' | 'end'

type AnswerFeedback = {
  selectedAnswer: string
  correctAnswer: string
  isCorrect: boolean
  explanation: string
}

function formatSource(source: string) {
  return source.replace(/\.pdf$/i, '')
}

function formatQuestionClipboardText({
  question,
  sourceDocument,
  options,
  selectedAnswer,
  correctAnswer,
  explanation,
}: {
  question: string
  sourceDocument: string
  options: Record<string, string>
  selectedAnswer: string | null | undefined
  correctAnswer: string
  explanation?: string
}) {
  const correctAnswerText = options[correctAnswer]
  if (!correctAnswerText) throw new Error('The correct answer is unavailable')

  const selectedAnswerText =
    selectedAnswer && options[selectedAnswer]
      ? `${selectedAnswer.toUpperCase()}) ${options[selectedAnswer]}`
      : 'Niciun răspuns selectat'

  const lines = [
    `Întrebare: ${question}`,
    `Sursă: ${formatSource(sourceDocument)}`,
    '',
    'Variante de răspuns:',
    ...Object.entries(options).map(([key, text]) => `${key.toUpperCase()}) ${text}`),
    '',
    `Răspunsul meu: ${selectedAnswerText}`,
    `Răspunsul corect: ${correctAnswer.toUpperCase()}) ${correctAnswerText}`,
  ]

  if (explanation) {
    lines.push('', `Explicație: ${explanation}`)
  }

  return lines.join('\n')
}

export function QuizApp({ maxQuestionCount }: { maxQuestionCount: number }) {
  const [quiz, setQuiz] = useState<ActiveQuiz | null>(null)
  const [questionIndex, setQuestionIndex] = useState(0)
  const [remaining, setRemaining] = useState(DEFAULT_TIME_LIMIT_SECONDS)
  const [result, setResult] = useState<QuizResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [timeMode, setTimeMode] = useState<TimeLimitMode>('untimed')
  const [customMinutes, setCustomMinutes] = useState(30)
  const [questionCount, setQuestionCount] = useState(() => Math.min(DEFAULT_QUESTION_COUNT, maxQuestionCount))
  const [feedbackTiming, setFeedbackTiming] = useState<FeedbackTiming>('immediate')
  const [answerFeedback, setAnswerFeedback] = useState<Record<string, AnswerFeedback>>({})
  const [checkingAnswers, setCheckingAnswers] = useState<Record<string, string>>({})
  const answerCheckCounter = useRef(0)
  const answerCheckIds = useRef<Record<string, number>>({})
  const finishing = useRef(false)
  const timed = timeMode !== 'untimed'
  const timeLimitMinutes = timeMode === 'custom' ? customMinutes : 15
  const timeLimitSeconds = timed ? timeLimitMinutes * 60 : DEFAULT_TIME_LIMIT_SECONDS

  useEffect(() => {
    if (!quiz || result || !timed) return
    const updateTimer = () => {
      setRemaining(Math.max(0, timeLimitSeconds - Math.floor((Date.now() - new Date(quiz.startedAt).getTime()) / 1000)))
    }
    updateTimer()
    const interval = window.setInterval(updateTimer, 1000)
    return () => window.clearInterval(interval)
  }, [quiz, result, timed, timeLimitSeconds])

  useEffect(() => {
    if (quiz && timed && remaining === 0 && !finishing.current) void submitQuiz()
  }, [quiz, remaining, timed])

  function applyStartedQuiz(next: ActiveQuiz) {
    setQuiz(next)
    setQuestionIndex(0)
    setRemaining(timeLimitSeconds)
    setResult(null)
    setAnswerFeedback({})
    setCheckingAnswers({})
    answerCheckIds.current = {}
    finishing.current = false
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function submitQuiz() {
    if (!quiz || finishing.current) return
    finishing.current = true
    answerCheckIds.current = {}
    setCheckingAnswers({})
    setBusy(true)
    try {
      const finished = await finishQuiz(
        quiz.answers,
        quiz.questions.map(({ key, options }) => ({ key, options })),
      )
      setResult(finished)
      setQuiz(null)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch {
      setMessage('Nu am putut încheia testul. Încearcă din nou.')
      finishing.current = false
    } finally {
      setBusy(false)
    }
  }

  async function beginQuiz() {
    if (!Number.isSafeInteger(questionCount) || questionCount < 1 || questionCount > maxQuestionCount) {
      setMessage(`Alege între 1 și ${maxQuestionCount} întrebări.`)
      return
    }
    if (timeMode === 'custom' && (!Number.isSafeInteger(customMinutes) || customMinutes < 1 || customMinutes > MAX_CUSTOM_MINUTES)) {
      setMessage(`Alege o durată între 1 și ${MAX_CUSTOM_MINUTES} de minute.`)
      return
    }

    setBusy(true)
    setMessage('')
    try {
      const next = await startQuiz(questionCount)
      applyStartedQuiz(next)
    } catch {
      setMessage('Testul nu a putut fi pornit. Încearcă din nou.')
    } finally {
      setBusy(false)
    }
  }

  async function beginRetryQuiz(questionKeys: string[]) {
    if (questionKeys.length === 0 || busy) return
    setBusy(true)
    setMessage('')
    try {
      const next = await startRetryQuiz(questionKeys)
      applyStartedQuiz(next)
    } catch {
      setMessage('Nu am putut porni reluarea întrebărilor greșite. Încearcă din nou.')
    } finally {
      setBusy(false)
    }
  }

  function chooseAnswer(question: QuizQuestion, option: string) {
    if (!quiz || busy || (timed && remaining === 0) || Boolean(quiz.answers[question.key])) return
    setQuiz((current) => {
      if (!current || current.answers[question.key]) return current
      return { ...current, answers: { ...current.answers, [question.key]: option } }
    })
    setAnswerFeedback((current) => {
      const next = { ...current }
      delete next[question.key]
      return next
    })

    if (feedbackTiming === 'end') return

    const requestId = ++answerCheckCounter.current
    answerCheckIds.current = { ...answerCheckIds.current, [question.key]: requestId }
    setCheckingAnswers((current) => ({ ...current, [question.key]: option }))
    void revealQuizAnswer(question.key, question.options, option)
      .then((feedback) => {
        if (answerCheckIds.current[question.key] !== requestId) return
        setAnswerFeedback((current) => ({ ...current, [question.key]: { ...feedback, selectedAnswer: option } }))
      })
      .catch(() => {
        if (answerCheckIds.current[question.key] === requestId) setMessage('Nu am putut verifica răspunsul. Încearcă din nou.')
      })
      .finally(() => {
        if (answerCheckIds.current[question.key] !== requestId) return
        const nextIds = { ...answerCheckIds.current }
        delete nextIds[question.key]
        answerCheckIds.current = nextIds
        setCheckingAnswers((current) => {
          const next = { ...current }
          delete next[question.key]
          return next
        })
      })
  }

  const question = quiz?.questions[questionIndex]
  const minutes = Math.floor(remaining / 60)
  const seconds = remaining % 60
  const answered = quiz ? Object.keys(quiz.answers).length : 0

  return (
    <main className="app-shell">
      <section className="workspace">
        <header className="topbar">
          <a className="brand" href="/" aria-label="Grile BPC — pagina principală">
            <Image className="brand-mark" src="/ase-bucharest-fire.webp" alt="Sigla ASE București cu flăcări" width={512} height={512} preload />
            <span>GRILE BPC</span>
          </a>
          <div className="breadcrumbs">
            Spațiul de studiu <span>/</span>{' '}
            {quiz ? 'Test în desfășurare' : result ? 'Rezultat și revizuire' : 'Pagina principală'}
          </div>
        </header>

        <div className="page-content">
          {message && <div className="notice" role="alert"><span>{message}</span><button aria-label="Închide mesajul" onClick={() => setMessage('')}><X /></button></div>}
          {quiz && question ? (
            <QuizSession
              quiz={quiz}
              question={question}
              questionIndex={questionIndex}
              remaining={remaining}
              minutes={minutes}
              seconds={seconds}
              answered={answered}
              timed={timed}
              feedbackTiming={feedbackTiming}
              answerFeedback={answerFeedback}
              checkingAnswers={checkingAnswers}
              busy={busy}
              onQuestion={setQuestionIndex}
              onAnswer={chooseAnswer}
              onSubmit={submitQuiz}
            />
          ) : result ? (
            <QuizEndScreen
              result={result}
              busy={busy}
              onNewQuiz={beginQuiz}
              onRetryIncorrect={beginRetryQuiz}
              onHome={() => {
                setResult(null)
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
            />
          ) : (
            <Overview
              onStart={beginQuiz}
              busy={busy}
              timeMode={timeMode}
              onTimeModeChange={setTimeMode}
              customMinutes={customMinutes}
              onCustomMinutesChange={setCustomMinutes}
              questionCount={questionCount}
              maxQuestionCount={maxQuestionCount}
              onQuestionCountChange={setQuestionCount}
              feedbackTiming={feedbackTiming}
              onFeedbackTimingChange={setFeedbackTiming}
            />
          )}
        </div>
      </section>
    </main>
  )
}

function Overview({
  onStart,
  busy,
  timeMode,
  onTimeModeChange,
  customMinutes,
  onCustomMinutesChange,
  questionCount,
  maxQuestionCount,
  onQuestionCountChange,
  feedbackTiming,
  onFeedbackTimingChange,
}: {
  onStart: () => void
  busy: boolean
  timeMode: TimeLimitMode
  onTimeModeChange: (value: TimeLimitMode) => void
  customMinutes: number
  onCustomMinutesChange: (value: number) => void
  questionCount: number
  maxQuestionCount: number
  onQuestionCountChange: (value: number) => void
  feedbackTiming: FeedbackTiming
  onFeedbackTimingChange: (value: FeedbackTiming) => void
}) {
  const displayedMinutes = timeMode === 'custom' ? customMinutes : 15

  return (
    <>
      <div className="page-heading">
        <div className="page-heading-copy"><span className="eyebrow home-tagline">Pauzele lungi și dese, cheia marilor succese</span><h1>Bine ai venit, rău ai nimerit.</h1></div>
        <aside className="gina-ai-badge">
          <span className="gina-ai-badge-icon"><Sparkles aria-hidden="true" /></span>
          <span className="gina-ai-badge-copy"><span>POWERED BY</span><strong>GinaAI</strong></span>
        </aside>
      </div>
      <section className="start-card" aria-labelledby="start-title">
        <div className="start-card-copy">
          <span className="eyebrow">URMĂTOAREA TA SESIUNE</span>
          <h2 id="start-title">Ești gata?</h2>
          <p>{questionCount} întrebări. {timeMode === 'untimed' ? 'Fără limită de timp.' : `${displayedMinutes} ${displayedMinutes === 1 ? 'minut' : 'minute'}.`}</p>
          <div className="quiz-settings">
            <fieldset className="setting-group">
              <legend>Limită de timp</legend>
              <div className="setting-choices setting-choices-three">
                <label className={`setting-choice ${timeMode === 'preset' ? 'setting-choice-selected' : ''}`}>
                  <input className="sr-only" type="radio" name="time-limit" checked={timeMode === 'preset'} onChange={() => onTimeModeChange('preset')} />
                  <span>15 minute</span>
                </label>
                <label className={`setting-choice ${timeMode === 'untimed' ? 'setting-choice-selected' : ''}`}>
                  <input className="sr-only" type="radio" name="time-limit" checked={timeMode === 'untimed'} onChange={() => onTimeModeChange('untimed')} />
                  <span>Fără limită</span>
                </label>
                <label className={`setting-choice ${timeMode === 'custom' ? 'setting-choice-selected' : ''}`}>
                  <input className="sr-only" type="radio" name="time-limit" checked={timeMode === 'custom'} onChange={() => onTimeModeChange('custom')} />
                  <span>Personalizat</span>
                </label>
              </div>
              {timeMode === 'custom' && (
                <label className="setting-number-input">
                  <span>Durată în minute</span>
                  <input type="number" inputMode="numeric" min={1} max={MAX_CUSTOM_MINUTES} step={1} value={customMinutes} onChange={(event) => onCustomMinutesChange(Number(event.target.value))} />
                </label>
              )}
            </fieldset>
            <fieldset className="setting-group">
              <legend>Arată răspunsurile</legend>
              <div className="setting-choices setting-choices-two">
                <label className={`setting-choice ${feedbackTiming === 'immediate' ? 'setting-choice-selected' : ''}`}>
                  <input className="sr-only" type="radio" name="feedback-timing" checked={feedbackTiming === 'immediate'} onChange={() => onFeedbackTimingChange('immediate')} />
                  <span>Imediat</span>
                </label>
                <label className={`setting-choice ${feedbackTiming === 'end' ? 'setting-choice-selected' : ''}`}>
                  <input className="sr-only" type="radio" name="feedback-timing" checked={feedbackTiming === 'end'} onChange={() => onFeedbackTimingChange('end')} />
                  <span>La final</span>
                </label>
              </div>
            </fieldset>
            <fieldset className="setting-group">
              <legend>Număr de întrebări</legend>
              <label className="setting-number-input">
                <span>Întrebări (1–{maxQuestionCount})</span>
                <input type="number" inputMode="numeric" min={1} max={maxQuestionCount} step={1} value={questionCount} onChange={(event) => onQuestionCountChange(Number(event.target.value))} />
              </label>
            </fieldset>
          </div>
          <div className="start-controls">
            <button className="button button-primary" onClick={onStart} disabled={busy}><FileQuestion aria-hidden="true" /> {busy ? 'Se pregătește…' : 'Începe testul'} <ArrowRight aria-hidden="true" /></button>
          </div>
        </div>
        <div className="session-mark" aria-hidden="true"><div className="session-stat"><span>{questionCount}</span><small>ÎNTREBĂRI</small></div><i /><div className="session-stat"><span>{timeMode === 'untimed' ? '∞' : displayedMinutes}</span><small>{timeMode === 'untimed' ? 'FĂRĂ TIMP' : displayedMinutes === 1 ? 'MINUT' : 'MINUTE'}</small></div></div>
      </section>
    </>
  )
}

function QuizSession({
  quiz,
  question,
  questionIndex,
  remaining,
  minutes,
  seconds,
  answered,
  timed,
  feedbackTiming,
  answerFeedback,
  checkingAnswers,
  busy,
  onQuestion,
  onAnswer,
  onSubmit,
}: {
  quiz: ActiveQuiz
  question: QuizQuestion
  questionIndex: number
  remaining: number
  minutes: number
  seconds: number
  answered: number
  timed: boolean
  feedbackTiming: FeedbackTiming
  answerFeedback: Record<string, AnswerFeedback>
  checkingAnswers: Record<string, string>
  busy: boolean
  onQuestion: (index: number) => void
  onAnswer: (question: QuizQuestion, option: string) => void
  onSubmit: () => void
}) {
  const selectedAnswer = quiz.answers[question.key]
  const isAnswerLocked = Boolean(selectedAnswer) || busy || (timed && remaining === 0)
  const currentFeedback = feedbackTiming === 'end' || answerFeedback[question.key]?.selectedAnswer !== selectedAnswer ? null : answerFeedback[question.key]
  const isCheckingAnswer = Boolean(selectedAnswer && checkingAnswers[question.key] === selectedAnswer)
  const [copyNotice, setCopyNotice] = useState<{ questionKey: string; selectedAnswer: string | undefined; status: 'copied' | 'error' } | null>(null)
  const copyNoticeTimer = useRef<number | null>(null)
  const isCopyNoticeVisible = copyNotice?.questionKey === question.key && copyNotice.selectedAnswer === selectedAnswer

  useEffect(() => () => {
    if (copyNoticeTimer.current !== null) window.clearTimeout(copyNoticeTimer.current)
  }, [])

  function showCopyNotice(status: 'copied' | 'error') {
    if (copyNoticeTimer.current !== null) window.clearTimeout(copyNoticeTimer.current)
    setCopyNotice({ questionKey: question.key, selectedAnswer, status })
    copyNoticeTimer.current = window.setTimeout(() => {
      setCopyNotice(null)
      copyNoticeTimer.current = null
    }, 1500)
  }

  async function copyQuestionContext() {
    try {
      const answerToCheck = selectedAnswer ?? Object.keys(question.options)[0]
      if (!answerToCheck) throw new Error('No answer options are available')

      const feedback = currentFeedback ?? await revealQuizAnswer(question.key, question.options, answerToCheck)
      const context = formatQuestionClipboardText({
        question: question.question,
        sourceDocument: question.sourceDocument,
        options: question.options,
        selectedAnswer,
        correctAnswer: feedback.correctAnswer,
        explanation: feedback.explanation,
      })

      await navigator.clipboard.writeText(context)
      showCopyNotice('copied')
    } catch {
      showCopyNotice('error')
    }
  }

  return (
    <div className="quiz-page">
      <div className="quiz-heading"><div><span className="eyebrow">SESIUNE DE EXERSARE</span><h1>Răspunde în ritmul tău.</h1><p>{formatSource(question.sourceDocument)}</p></div>
        {timed ? <div className={`timer ${remaining < 60 ? 'timer-warning' : ''}`} aria-live="polite"><Clock3 aria-hidden="true" /><span>{String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}</span><small>rămase</small></div> : <div className="timer timer-unlimited" aria-label="Fără limită de timp"><Clock3 aria-hidden="true" /><span>∞</span><small>fără limită</small></div>}
      </div>
      <div className="quiz-progress"><div><span>Întrebarea {questionIndex + 1} <span className="of-total">din {quiz.questions.length}</span></span><span>{answered} cu răspuns</span></div><div className="progress-track"><i style={{ width: `${((questionIndex + 1) / quiz.questions.length) * 100}%` }} /></div></div>
      <div className="quiz-layout">
        <article className="question-card">
          <div className="question-card-top">
            <span className="question-number">ÎNTREBAREA {String(questionIndex + 1).padStart(2, '0')}</span>
            <button
              type="button"
              className="button button-outline button-copy"
              onClick={() => void copyQuestionContext()}
              aria-label="Copiază enunțul, variantele, răspunsul corect și explicația"
            >
              {isCopyNoticeVisible && copyNotice.status === 'copied' ? (
                <Check className="copy-success-icon" aria-hidden="true" />
              ) : (
                <Copy aria-hidden="true" />
              )}
            </button>
            {isCopyNoticeVisible && (
              <span className="sr-only" role="status">
                {copyNotice.status === 'copied' ? 'Copiat' : 'Nu s-a putut copia'}
              </span>
            )}
          </div>
          <h2>{question.question}</h2>
          <fieldset className="answer-options"><legend className="sr-only">Alege un răspuns</legend>
            {Object.entries(question.options).map(([key, text]) => {
              const feedbackClass = currentFeedback
                ? key === currentFeedback.correctAnswer ? ' answer-feedback-correct-option' : key === currentFeedback.selectedAnswer ? ' answer-feedback-wrong-option' : ''
                : ''
              return <label className={`answer-option ${selectedAnswer === key ? 'answer-selected' : ''}${isAnswerLocked ? ' answer-locked' : ''}${feedbackClass}`} key={key}>
                <input type="radio" name={question.key} value={key} checked={selectedAnswer === key} onChange={() => onAnswer(question, key)} disabled={isAnswerLocked} />
                <span className="option-letter">{key.toUpperCase()}</span><span className="option-text">{text}</span>
              </label>
            })}
          </fieldset>
          {isCheckingAnswer && <p className="answer-feedback answer-feedback-pending" role="status">Se verifică răspunsul…</p>}
          {currentFeedback && (
            <div
              className={`answer-feedback ${currentFeedback.isCorrect ? 'answer-feedback-correct' : 'answer-feedback-wrong'}`}
              role="status"
            >
              <p className="answer-feedback-verdict">
                {currentFeedback.isCorrect
                  ? 'Corect!'
                  : `Nu chiar. Răspunsul corect este: ${question.options[currentFeedback.correctAnswer]}`}
              </p>
              {currentFeedback.explanation && (
                <div className="answer-explanation">
                  <span className="answer-explanation-label">
                    <BookOpen aria-hidden="true" /> Explicație
                  </span>
                  <p>{currentFeedback.explanation}</p>
                </div>
              )}
            </div>
          )}
          <div className="question-controls"><button className="button button-quiet" onClick={() => onQuestion(Math.max(0, questionIndex - 1))} disabled={questionIndex === 0}><ArrowLeft aria-hidden="true" /> Înapoi</button>
            {questionIndex < quiz.questions.length - 1 ? <button className="button button-outline" onClick={() => onQuestion(questionIndex + 1)}>Întrebarea următoare <ArrowRight aria-hidden="true" /></button> : <button className="button button-primary" onClick={onSubmit} disabled={busy}>{busy ? 'Se verifică…' : 'Finalizează testul'} <Check aria-hidden="true" /></button>}
          </div>
        </article>
        <aside className="quiz-aside">
          <div className="question-map">
            <span className="eyebrow">ÎNTREBĂRILE TALE</span>
            <div className="question-map-grid">
              {quiz.questions.map((item, index) => {
                const isIncorrect = feedbackTiming === 'immediate' && answerFeedback[item.key]?.isCorrect === false
                return (
                  <button
                    aria-label={`Mergi la întrebarea ${index + 1}${quiz.answers[item.key] ? ', cu răspuns' : ''}${isIncorrect ? ', răspuns greșit' : ''}`}
                    aria-current={questionIndex === index ? 'step' : undefined}
                    className={`question-map-item ${questionIndex === index ? 'map-current' : ''} ${quiz.answers[item.key] ? 'map-answered' : ''} ${isIncorrect ? 'map-incorrect' : ''}`}
                    key={item.key}
                    onClick={() => onQuestion(index)}
                  >
                    {String(index + 1).padStart(2, '0')}
                  </button>
                )
              })}
            </div>
            <div className="map-legend"><span><i className="legend-current" />Curentă</span><span><i className="legend-answered" />Cu răspuns</span></div>
          </div>
          <div className="quiz-aside-note"><Clock3 aria-hidden="true" /><p>Dacă părăsești sau reîncarci pagina, sesiunea se încheie.</p></div>
        </aside>
      </div>
    </div>
  )
}

function QuizEndScreen({
  result,
  busy,
  onNewQuiz,
  onRetryIncorrect,
  onHome,
}: {
  result: QuizResult
  busy: boolean
  onNewQuiz: () => void
  onRetryIncorrect: (questionKeys: string[]) => void
  onHome: () => void
}) {
  const [filter, setFilter] = useState<ReviewFilter>('all')
  const [activeIndex, setActiveIndex] = useState<number>(0)
  const [pendingScrollIndex, setPendingScrollIndex] = useState<number | null>(null)
  const [showBackToTop, setShowBackToTop] = useState(false)
  const [mobileMapOpen, setMobileMapOpen] = useState(() => result.review.length <= 20)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const copyTimer = useRef<number | null>(null)

  const total = result.questionCount
  const correctCount = result.correctCount
  const wrongCount = result.review.filter((item) => !item.isCorrect && item.selectedAnswer !== null).length
  const unansweredCount = result.review.filter((item) => item.selectedAnswer === null).length
  const missedKeys = result.review.filter((item) => !item.isCorrect).map((item) => item.questionKey)
  const score = total ? Math.round((correctCount / total) * 100) : 0

  const headline =
    score >= 90 ? 'Excelent!' : score >= 70 ? 'Bravo!' : score >= 50 ? 'Pe drumul cel bun!' : 'Mai exersează puțin!'
  const subtitle =
    missedKeys.length === 0
      ? 'Ai răspuns corect la toate întrebările din această sesiune.'
      : 'Filtrează după status sau folosește harta întrebărilor pentru a sări direct la orice întrebare.'

  const retryLabel =
    wrongCount > 0 && unansweredCount > 0
      ? `Reia ratate (${missedKeys.length})`
      : unansweredCount > 0
        ? `Reia fără răspuns (${missedKeys.length})`
        : `Reia greșite (${missedKeys.length})`

  const indexedReview = result.review.map((item, index) => ({ item, index }))

  function matchesFilter(item: ReviewItem, targetFilter: ReviewFilter) {
    if (targetFilter === 'all') return true
    if (targetFilter === 'correct') return item.isCorrect
    if (targetFilter === 'incorrect') return !item.isCorrect && item.selectedAnswer !== null
    return item.selectedAnswer === null
  }

  const filteredReview = indexedReview.filter(({ item }) => matchesFilter(item, filter))

  useEffect(() => () => {
    if (copyTimer.current !== null) window.clearTimeout(copyTimer.current)
  }, [])

  useEffect(() => {
    const onScroll = () => setShowBackToTop(window.scrollY > 360)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    if (pendingScrollIndex === null) return
    const target = document.getElementById(`review-question-${pendingScrollIndex}`)
    if (!target) return
    target.scrollIntoView({ behavior: 'smooth', block: 'start' })
    setActiveIndex(pendingScrollIndex)
    setPendingScrollIndex(null)
  }, [pendingScrollIndex, filter])

  useEffect(() => {
    if (filteredReview.length === 0) return
    const cards = Array.from(document.querySelectorAll<HTMLElement>('.review-card[data-review-index]'))
    if (cards.length === 0) return

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        const first = visible[0]
        if (first) {
          const parsed = Number(first.target.getAttribute('data-review-index'))
          if (Number.isInteger(parsed)) setActiveIndex(parsed)
        }
      },
      { rootMargin: '-12% 0px -65% 0px', threshold: 0 },
    )

    cards.forEach((card) => observer.observe(card))
    return () => observer.disconnect()
  }, [filter, result])

  function jumpToQuestion(targetIndex: number) {
    const isVisible = filteredReview.some(({ index }) => index === targetIndex)
    if (isVisible) {
      const target = document.getElementById(`review-question-${targetIndex}`)
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      setActiveIndex(targetIndex)
    } else {
      setFilter('all')
      setPendingScrollIndex(targetIndex)
    }
  }

  function selectFilterAndScroll(nextFilter: ReviewFilter) {
    setFilter(nextFilter)
    const section = document.getElementById('review-section')
    section?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  async function copyReviewItem(item: ReviewItem) {
    try {
      const context = formatQuestionClipboardText({
        question: item.question,
        sourceDocument: item.sourceDocument,
        options: item.options,
        selectedAnswer: item.selectedAnswer,
        correctAnswer: item.correctAnswer,
        explanation: item.explanation,
      })
      await navigator.clipboard.writeText(context)
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current)
      setCopiedKey(item.questionKey)
      copyTimer.current = window.setTimeout(() => {
        setCopiedKey(null)
        copyTimer.current = null
      }, 1500)
    } catch {
      // Clipboard may be blocked by browser permissions
    }
  }

  return (
    <section className="end-screen" id="end-top">
      <div className="end-summary-card">
        <div className="end-summary-top">
          <div className="end-summary-intro">
            <span className="eyebrow">SESIUNE ÎNCHEIATĂ</span>
            <h1>{headline}</h1>
            <p>{subtitle}</p>
          </div>
          <div className="end-score-box" aria-label={`Scor: ${correctCount} din ${total}, ${score}%`}>
            <div className="end-score-numbers">
              <strong>
                {correctCount}
                <small>/{total}</small>
              </strong>
              <span className="end-score-percent">{score}%</span>
            </div>
            <div className="progress-track">
              <i style={{ width: `${score}%` }} />
            </div>
          </div>
        </div>

        <div className="end-summary-stats">
          <button
            type="button"
            className={`end-stat-chip end-stat-correct ${filter === 'correct' ? 'end-stat-active' : ''}`}
            onClick={() => selectFilterAndScroll('correct')}
          >
            <span className="end-stat-icon"><Check aria-hidden="true" /></span>
            <span className="end-stat-copy">
              <strong>{correctCount}</strong>
              <small>Corecte</small>
            </span>
          </button>
          <button
            type="button"
            className={`end-stat-chip end-stat-incorrect ${filter === 'incorrect' ? 'end-stat-active' : ''}`}
            onClick={() => selectFilterAndScroll('incorrect')}
          >
            <span className="end-stat-icon"><X aria-hidden="true" /></span>
            <span className="end-stat-copy">
              <strong>{wrongCount}</strong>
              <small>Greșite</small>
            </span>
          </button>
          <button
            type="button"
            className={`end-stat-chip end-stat-unanswered ${filter === 'unanswered' ? 'end-stat-active' : ''}`}
            onClick={() => selectFilterAndScroll('unanswered')}
          >
            <span className="end-stat-icon"><Clock3 aria-hidden="true" /></span>
            <span className="end-stat-copy">
              <strong>{unansweredCount}</strong>
              <small>Fără răspuns</small>
            </span>
          </button>
        </div>

        <div className="end-actions">
          <button type="button" className="button button-primary" onClick={onNewQuiz} disabled={busy}>
            <RotateCcw aria-hidden="true" /> {busy ? 'Se pregătește…' : 'Test nou'}
          </button>
          {missedKeys.length > 0 && (
            <button
              type="button"
              className="button button-accent"
              onClick={() => onRetryIncorrect(missedKeys)}
              disabled={busy}
            >
              <FileQuestion aria-hidden="true" /> {retryLabel}
            </button>
          )}
          <button type="button" className="button button-outline" onClick={onHome} disabled={busy}>
            <Home aria-hidden="true" /> Pagina principală
          </button>
        </div>
      </div>

      <div className="review-section" id="review-section">
        <div className="review-header">
          <div>
            <span className="eyebrow">REVIZUIEȘTE RĂSPUNSURILE</span>
            <h2>Întrebări, răspunsuri și explicații</h2>
          </div>
          <div className="review-filter-bar" role="group" aria-label="Filtrează întrebările revizuite">
            <button
              type="button"
              className={`review-filter-pill ${filter === 'all' ? 'review-filter-pill-active' : ''}`}
              aria-pressed={filter === 'all'}
              onClick={() => setFilter('all')}
            >
              Toate <span>{result.review.length}</span>
            </button>
            <button
              type="button"
              className={`review-filter-pill ${filter === 'incorrect' ? 'review-filter-pill-active' : ''}`}
              aria-pressed={filter === 'incorrect'}
              onClick={() => setFilter('incorrect')}
            >
              Greșite <span>{wrongCount}</span>
            </button>
            <button
              type="button"
              className={`review-filter-pill ${filter === 'correct' ? 'review-filter-pill-active' : ''}`}
              aria-pressed={filter === 'correct'}
              onClick={() => setFilter('correct')}
            >
              Corecte <span>{correctCount}</span>
            </button>
            {unansweredCount > 0 && (
              <button
                type="button"
                className={`review-filter-pill ${filter === 'unanswered' ? 'review-filter-pill-active' : ''}`}
                aria-pressed={filter === 'unanswered'}
                onClick={() => setFilter('unanswered')}
              >
                Fără răspuns <span>{unansweredCount}</span>
              </button>
            )}
          </div>
        </div>

        <div className="review-layout">
          <div className="review-list">
            {filteredReview.length === 0 ? (
              <div className="review-empty">
                <p>
                  {filter === 'incorrect'
                    ? 'Nicio întrebare greșită în această sesiune!'
                    : filter === 'unanswered'
                      ? 'Ai răspuns la toate întrebările.'
                      : 'Nu există întrebări în această categorie.'}
                </p>
                <button type="button" className="button button-outline" onClick={() => setFilter('all')}>
                  Arată toate întrebările
                </button>
              </div>
            ) : (
              filteredReview.map(({ item, index }) => {
                const statusClass = item.isCorrect
                  ? 'review-correct'
                  : item.selectedAnswer
                    ? 'review-incorrect'
                    : 'review-unanswered'
                const statusLabel = item.isCorrect ? 'Corect' : item.selectedAnswer ? 'Incorect' : 'Fără răspuns'
                const isCopied = copiedKey === item.questionKey

                return (
                  <article
                    className={`review-card ${activeIndex === index ? 'review-card-active' : ''}`}
                    id={`review-question-${index}`}
                    data-review-index={index}
                    key={item.questionKey}
                  >
                    <div className="review-card-head">
                      <div className="review-card-meta">
                        <span className="question-number">ÎNTREBAREA {String(index + 1).padStart(2, '0')}</span>
                        <span className={`review-result ${statusClass}`}>
                          {item.isCorrect ? <Check aria-hidden="true" /> : item.selectedAnswer ? <X aria-hidden="true" /> : <Clock3 aria-hidden="true" />}
                          {statusLabel}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="button button-outline button-copy-sm"
                        onClick={() => void copyReviewItem(item)}
                        aria-label={`Copiază întrebarea ${index + 1}, răspunsul corect și explicația`}
                      >
                        {isCopied ? <Check className="copy-success-icon" aria-hidden="true" /> : <Copy aria-hidden="true" />}
                      </button>
                    </div>

                    <h3>{item.question}</h3>

                    <div className="review-options">
                      {Object.entries(item.options).map(([key, text]) => (
                        <div
                          className={`review-option ${key === item.correctAnswer ? 'review-answer-correct' : key === item.selectedAnswer ? 'review-answer-wrong' : ''}`}
                          key={key}
                        >
                          <span className="option-letter">{key.toUpperCase()}</span>
                          <span>{text}</span>
                          {key === item.correctAnswer && <Check aria-label="Răspuns corect" />}
                          {key === item.selectedAnswer && key !== item.correctAnswer && <X aria-label="Răspunsul tău" />}
                        </div>
                      ))}
                    </div>

                    {item.explanation && (
                      <div className="review-explanation">
                        <span className="answer-explanation-label">
                          <BookOpen aria-hidden="true" /> Explicație
                        </span>
                        <p>{item.explanation}</p>
                      </div>
                    )}

                    <small className="review-source">{formatSource(item.sourceDocument)}</small>
                  </article>
                )
              })
            )}
          </div>

          <aside className="review-aside">
            <div className="question-map review-map">
              <div className="review-map-head">
                <span className="eyebrow">HARTA ÎNTREBĂRILOR</span>
                <button
                  type="button"
                  className="review-map-toggle"
                  aria-expanded={mobileMapOpen}
                  onClick={() => setMobileMapOpen((open) => !open)}
                >
                  {mobileMapOpen ? 'Ascunde' : `Arată (${result.review.length})`}
                  {mobileMapOpen ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
                </button>
              </div>

              <div className={`review-map-body ${mobileMapOpen ? 'review-map-body-open' : ''}`}>
                <div className="question-map-grid review-map-grid">
                  {indexedReview.map(({ item, index }) => {
                    const statusMod = item.isCorrect
                      ? 'review-map-correct'
                      : item.selectedAnswer
                        ? 'review-map-incorrect'
                        : 'review-map-unanswered'
                    const statusText = item.isCorrect ? 'corect' : item.selectedAnswer ? 'greșit' : 'fără răspuns'
                    const isDimmed = filter !== 'all' && !matchesFilter(item, filter)
                    return (
                      <button
                        type="button"
                        key={item.questionKey}
                        aria-label={`Sari la întrebarea ${index + 1}, ${statusText}`}
                        aria-current={activeIndex === index ? 'location' : undefined}
                        className={`question-map-item ${statusMod} ${activeIndex === index ? 'review-map-active' : ''} ${isDimmed ? 'review-map-dimmed' : ''}`}
                        onClick={() => jumpToQuestion(index)}
                      >
                        {String(index + 1).padStart(2, '0')}
                      </button>
                    )
                  })}
                </div>

                <div className="map-legend review-map-legend">
                  <span><i className="legend-review-correct" />Corect</span>
                  <span><i className="legend-review-incorrect" />Greșit</span>
                  {unansweredCount > 0 && <span><i className="legend-review-unanswered" />Fără răspuns</span>}
                </div>

                <button
                  type="button"
                  className="button button-outline review-aside-top"
                  onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                >
                  <ArrowUp aria-hidden="true" /> Înapoi sus
                </button>
              </div>
            </div>
          </aside>
        </div>
      </div>

      {showBackToTop && (
        <button
          type="button"
          className="button back-to-top-button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Înapoi sus la rezumat și acțiuni"
        >
          <ArrowUp aria-hidden="true" /> Sus
        </button>
      )}
    </section>
  )
}
