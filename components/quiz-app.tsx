'use client'

import { finishQuiz, startQuiz } from '@/app/actions'
import type { ActiveQuiz, QuizQuestion } from '@/lib/quiz-types'
import { ArrowLeft, ArrowRight, BookOpen, Check, Clock3, FileQuestion, Menu, Sparkles, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

const QUIZ_SECONDS = 15 * 60

type ReviewItem = {
  questionKey: string
  question: string
  options: Record<string, string>
  correctAnswer: string
  selectedAnswer: string | null
  isCorrect: boolean
  sourceDocument: string
}

type QuizResult = {
  correctCount: number
  questionCount: number
  review: ReviewItem[]
}

function formatSource(source: string) {
  return source.replace(/\.pdf$/i, '')
}

export function QuizApp() {
  const [quiz, setQuiz] = useState<ActiveQuiz | null>(null)
  const [questionIndex, setQuestionIndex] = useState(0)
  const [remaining, setRemaining] = useState(QUIZ_SECONDS)
  const [result, setResult] = useState<QuizResult | null>(null)
  const [showReview, setShowReview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [mobileMenu, setMobileMenu] = useState(false)
  const finishing = useRef(false)

  useEffect(() => {
    if (!quiz || result) return
    const updateTimer = () => {
      setRemaining(Math.max(0, QUIZ_SECONDS - Math.floor((Date.now() - new Date(quiz.startedAt).getTime()) / 1000)))
    }
    updateTimer()
    const interval = window.setInterval(updateTimer, 1000)
    return () => window.clearInterval(interval)
  }, [quiz, result])

  useEffect(() => {
    if (quiz && remaining === 0 && !finishing.current) void submitQuiz()
  }, [quiz, remaining])

  async function submitQuiz() {
    if (!quiz || finishing.current) return
    finishing.current = true
    setBusy(true)
    try {
      const finished = await finishQuiz(
        quiz.answers,
        quiz.questions.map(({ key, options }) => ({ key, options })),
      )
      setResult(finished)
      setShowReview(false)
      setQuiz(null)
    } catch {
      setMessage('Nu am putut încheia testul. Încearcă din nou.')
      finishing.current = false
    } finally {
      setBusy(false)
    }
  }

  async function beginQuiz() {
    setBusy(true)
    setMessage('')
    try {
      const next = await startQuiz()
      setQuiz(next)
      setQuestionIndex(0)
      setRemaining(QUIZ_SECONDS)
      setResult(null)
      setShowReview(false)
      finishing.current = false
    } catch {
      setMessage('Testul nu a putut fi pornit. Încearcă din nou.')
    } finally {
      setBusy(false)
    }
  }

  function chooseAnswer(question: QuizQuestion, option: string) {
    if (!quiz || busy || remaining === 0) return
    setQuiz({ ...quiz, answers: { ...quiz.answers, [question.key]: option } })
  }

  const question = quiz?.questions[questionIndex]
  const minutes = Math.floor(remaining / 60)
  const seconds = remaining % 60
  const answered = quiz ? Object.keys(quiz.answers).length : 0

  return (
    <main className="app-shell">
      <aside className={`sidebar ${mobileMenu ? 'sidebar-open' : ''}`}>
        <a className="brand" href="/" aria-label="Grile BPC — pagina principală">
          <span className="brand-mark">B</span>
          <span>GRILE BPC</span>
        </a>
        <span className="sidebar-caption">SPAȚIUL TĂU DE STUDIU</span>
        <nav className="main-nav" aria-label="Navigare principală">
          <button className="nav-link nav-link-active" onClick={() => setMobileMenu(false)}>
            <BookOpen aria-hidden="true" /> Pagina principală
          </button>
        </nav>

      </aside>

      {mobileMenu && <button aria-label="Închide meniul" className="mobile-scrim" onClick={() => setMobileMenu(false)} />}
      <section className="workspace">
        <header className="topbar">
          <button className="mobile-menu-button" aria-label="Deschide meniul" onClick={() => setMobileMenu(true)}><Menu /></button>
          <div className="breadcrumbs">Spațiul de studiu <span>/</span> {quiz ? 'Test în desfășurare' : result ? (showReview ? 'Răspunsuri' : 'Rezultatul testului') : 'Pagina principală'}</div>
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
              busy={busy}
              onQuestion={setQuestionIndex}
              onAnswer={chooseAnswer}
              onSubmit={submitQuiz}
            />
          ) : result ? (
            showReview
              ? <ReviewPanel review={result.review} onBack={() => setShowReview(false)} />
              : <ResultPanel result={result} onReview={() => setShowReview(true)} onHome={() => setResult(null)} />
          ) : (
            <Overview onStart={beginQuiz} busy={busy} />
          )}
        </div>
      </section>
    </main>
  )
}

function Overview({ onStart, busy }: { onStart: () => void; busy: boolean }) {
  return (
    <>
      <div className="page-heading">
        <div><span className="eyebrow home-tagline">Pauzele lungi si dese cheia marilor succese</span><h1>Bine ai venit.</h1><p>Bine ai venit rau ai nimerit</p></div>
      </div>
      <section className="start-card" aria-labelledby="start-title">
        <div className="start-card-copy">
          <span className="start-icon"><Sparkles aria-hidden="true" /></span>
          <span className="eyebrow">URMĂTOAREA TA SESIUNE</span>
          <h2 id="start-title">Ești gata?</h2>
          <p>10 întrebări. 15 minute.</p>
          <div className="start-controls">
            <button className="button button-primary" onClick={onStart} disabled={busy}><FileQuestion aria-hidden="true" /> {busy ? 'Se pregătește…' : 'Începe testul'} <ArrowRight aria-hidden="true" /></button>
          </div>
        </div>
        <div className="session-mark" aria-hidden="true"><span>10</span><span>ÎNTREBĂRI</span><i /><span>15</span><span>MINUTE</span></div>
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
  busy: boolean
  onQuestion: (index: number) => void
  onAnswer: (question: QuizQuestion, option: string) => void
  onSubmit: () => void
}) {
  return (
    <div className="quiz-page">
      <div className="quiz-heading"><div><span className="eyebrow">SESIUNE DE EXERSARE</span><h1>Răspunde în ritmul tău.</h1><p>{formatSource(question.sourceDocument)}</p></div>
        <div className={`timer ${remaining < 60 ? 'timer-warning' : ''}`} aria-live="polite"><Clock3 aria-hidden="true" /><span>{String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}</span><small>rămase</small></div>
      </div>
      <div className="quiz-progress"><div><span>Întrebarea {questionIndex + 1} <span className="of-total">din {quiz.questions.length}</span></span><span>{answered} cu răspuns</span></div><div className="progress-track"><i style={{ width: `${((questionIndex + 1) / quiz.questions.length) * 100}%` }} /></div></div>
      <div className="quiz-layout">
        <article className="question-card">
          <div className="question-card-top"><span className="question-number">ÎNTREBAREA {String(questionIndex + 1).padStart(2, '0')}</span></div>
          <h2>{question.question}</h2>
          <fieldset className="answer-options"><legend className="sr-only">Alege un răspuns</legend>
            {Object.entries(question.options).map(([key, text]) => <label className={`answer-option ${quiz.answers[question.key] === key ? 'answer-selected' : ''}`} key={key}>
              <input type="radio" name={question.key} value={key} checked={quiz.answers[question.key] === key} onChange={() => onAnswer(question, key)} disabled={busy || remaining === 0} />
              <span className="option-letter">{key.toUpperCase()}</span><span className="option-text">{text}</span>
            </label>)}
          </fieldset>
          <div className="question-controls"><button className="button button-quiet" onClick={() => onQuestion(Math.max(0, questionIndex - 1))} disabled={questionIndex === 0}><ArrowLeft aria-hidden="true" /> Înapoi</button>
            {questionIndex < quiz.questions.length - 1 ? <button className="button button-outline" onClick={() => onQuestion(questionIndex + 1)}>Întrebarea următoare <ArrowRight aria-hidden="true" /></button> : <button className="button button-primary" onClick={onSubmit} disabled={busy}>{busy ? 'Se verifică…' : 'Finalizează testul'} <Check aria-hidden="true" /></button>}
          </div>
        </article>
        <aside className="quiz-aside"><div className="question-map"><span className="eyebrow">ÎNTREBĂRILE TALE</span><div className="question-map-grid">{quiz.questions.map((item, index) => <button aria-label={`Mergi la întrebarea ${index + 1}${quiz.answers[item.key] ? ', cu răspuns' : ''}`} aria-current={questionIndex === index ? 'step' : undefined} className={`question-map-item ${questionIndex === index ? 'map-current' : ''} ${quiz.answers[item.key] ? 'map-answered' : ''}`} key={item.key} onClick={() => onQuestion(index)}>{String(index + 1).padStart(2, '0')}</button>)}</div><div className="map-legend"><span><i className="legend-current" />Curentă</span><span><i className="legend-answered" />Cu răspuns</span></div></div>
          <div className="quiz-aside-note"><Clock3 aria-hidden="true" /><p>Dacă părăsești sau reîncarci pagina, sesiunea se încheie.</p></div>
        </aside>
      </div>
    </div>
  )
}

function ResultPanel({ result, onReview, onHome }: { result: QuizResult; onReview: () => void; onHome: () => void }) {
  const score = result.questionCount ? Math.round((result.correctCount / result.questionCount) * 100) : 0
  return <section className="result-wrap"><div className="result-card"><span className="result-check"><Check aria-hidden="true" /></span><span className="eyebrow">SESIUNE ÎNCHEIATĂ</span><h1>Bravo!</h1><p>Ai încheiat testul. Iată cum te-ai descurcat.</p><div className="result-score"><strong>{result.correctCount}<small>/{result.questionCount}</small></strong><span>răspunsuri corecte</span></div><div className="result-meter"><div className="progress-track"><i style={{ width: `${score}%` }} /></div><span>{score}%</span></div><div className="result-actions"><button className="button button-outline" onClick={onReview}>Vezi întrebările și răspunsurile</button><button className="button button-primary" onClick={onHome}>Înapoi la pagina principală <ArrowRight aria-hidden="true" /></button></div></div><p className="result-footnote">Un pas mic în plus spre stăpânirea materiei.</p></section>
}

function ReviewPanel({ review, onBack }: { review: ReviewItem[]; onBack: () => void }) {
  return <section className="review-page"><button className="text-back" onClick={onBack}><ArrowLeft aria-hidden="true" /> Înapoi la rezultat</button><div className="page-heading"><div><span className="eyebrow">REVIZUIEȘTE RĂSPUNSURILE</span><h1>Întrebări și răspunsuri</h1><p>Răspunsul corect este evidențiat pentru fiecare întrebare.</p></div></div><div className="review-list">{review.map((item, index) => <article className="review-card" key={item.questionKey}><div className="review-card-head"><span className="question-number">ÎNTREBAREA {String(index + 1).padStart(2, '0')}</span><span className={`review-result ${item.isCorrect ? 'review-correct' : 'review-incorrect'}`}>{item.isCorrect ? <Check aria-hidden="true" /> : <X aria-hidden="true" />}{item.isCorrect ? 'Corect' : item.selectedAnswer ? 'Incorect' : 'Fără răspuns'}</span></div><h2>{item.question}</h2><div className="review-options">{Object.entries(item.options).map(([key, text]) => <div className={`review-option ${key === item.correctAnswer ? 'review-answer-correct' : key === item.selectedAnswer ? 'review-answer-wrong' : ''}`} key={key}><span className="option-letter">{key.toUpperCase()}</span><span>{text}</span>{key === item.correctAnswer && <Check aria-label="Răspuns corect" />}{key === item.selectedAnswer && key !== item.correctAnswer && <X aria-label="Răspunsul tău" />}</div>)}</div><small className="review-source">{formatSource(item.sourceDocument)}</small></article>)}</div></section>
}
