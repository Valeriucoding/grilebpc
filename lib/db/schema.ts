import {
  boolean,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core'

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('emailVerified').notNull().default(false),
  image: text('image'),
  createdAt: timestamp('createdAt', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updatedAt', { withTimezone: true }).notNull().defaultNow(),
})

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expiresAt', { withTimezone: true }).notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('createdAt', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updatedAt', { withTimezone: true }).notNull().defaultNow(),
  ipAddress: text('ipAddress'),
  userAgent: text('userAgent'),
  userId: text('userId').notNull().references(() => user.id, { onDelete: 'cascade' }),
})

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('accountId').notNull(),
  providerId: text('providerId').notNull(),
  userId: text('userId').notNull().references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('accessToken'),
  refreshToken: text('refreshToken'),
  idToken: text('idToken'),
  accessTokenExpiresAt: timestamp('accessTokenExpiresAt', { withTimezone: true }),
  refreshTokenExpiresAt: timestamp('refreshTokenExpiresAt', { withTimezone: true }),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('createdAt', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updatedAt', { withTimezone: true }).notNull().defaultNow(),
})

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expiresAt', { withTimezone: true }).notNull(),
  createdAt: timestamp('createdAt', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updatedAt', { withTimezone: true }).defaultNow(),
})

export const quizAttempts = pgTable('quiz_attempt', {
  id: text('id').primaryKey(),
  userId: text('userId').notNull(),
  sourceDocument: text('sourceDocument').notNull(),
  questionCount: integer('questionCount').notNull().default(7),
  questionKeys: jsonb('questionKeys').$type<string[]>().notNull(),
  correctCount: integer('correctCount').notNull().default(0),
  status: text('status').notNull().default('in_progress'),
  startedAt: timestamp('startedAt', { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp('completedAt', { withTimezone: true }),
  elapsedSeconds: integer('elapsedSeconds'),
})

export const quizAnswers = pgTable('quiz_answer', {
  id: text('id').primaryKey(),
  attemptId: text('attemptId').notNull(),
  userId: text('userId').notNull(),
  questionKey: text('questionKey').notNull(),
  question: text('question').notNull(),
  options: jsonb('options').$type<Record<string, string>>().notNull(),
  correctAnswer: text('correctAnswer').notNull(),
  selectedAnswer: text('selectedAnswer'),
  isCorrect: boolean('isCorrect'),
  answeredAt: timestamp('answeredAt', { withTimezone: true }),
})

export const questionBookmarks = pgTable(
  'question_bookmark',
  {
    id: text('id').primaryKey(),
    userId: text('userId').notNull(),
    questionKey: text('questionKey').notNull(),
    createdAt: timestamp('createdAt', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique().on(table.userId, table.questionKey)],
)
