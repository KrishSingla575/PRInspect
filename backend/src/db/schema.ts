import { boolean, doublePrecision, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core'

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  passwordHash: text('password_hash').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

export const githubConnections = pgTable('github_connections', {
  recordId: text('record_id').primaryKey(),
  createdBy: text('created_by').notNull(),
  installationId: text('installation_id').notNull(),
  accountLogin: text('account_login').notNull(),
  accountType: text('account_type').notNull(),
  status: text('status').notNull(),
  connectedAt: text('connected_at').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

export const repositories = pgTable('repositories', {
  recordId: text('record_id').primaryKey(),
  createdBy: text('created_by').notNull(),
  githubRepositoryId: text('github_repository_id').notNull(),
  owner: text('owner').notNull(),
  name: text('name').notNull(),
  fullName: text('full_name').notNull(),
  htmlUrl: text('html_url').notNull(),
  description: text('description'),
  defaultBranch: text('default_branch').notNull(),
  selected: boolean('selected').default(true).notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

export const pullRequests = pgTable('pull_requests', {
  recordId: text('record_id').primaryKey(),
  createdBy: text('created_by').notNull(),
  repositoryId: text('repository_id').notNull(),
  githubPullRequestId: text('github_pull_request_id').notNull(),
  number: integer('number').notNull(),
  title: text('title').notNull(),
  description: text('description'),
  author: text('author').notNull(),
  state: text('state').notNull(),
  sourceBranch: text('source_branch').notNull(),
  targetBranch: text('target_branch').notNull(),
  htmlUrl: text('html_url').notNull(),
  updatedAt: text('updated_at'),
})

export const reviews = pgTable('reviews', {
  recordId: text('record_id').primaryKey(),
  createdBy: text('created_by').notNull(),
  repositoryId: text('repository_id').notNull(),
  pullRequestId: text('pull_request_id').notNull(),
  status: text('status').notNull().default('queued'),
  summary: text('summary'),
  totalFindings: integer('total_findings').notNull().default(0),
  criticalCount: integer('critical_count').notNull().default(0),
  highCount: integer('high_count').notNull().default(0),
  mediumCount: integer('medium_count').notNull().default(0),
  lowCount: integer('low_count').notNull().default(0),
  aiProvider: text('ai_provider'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

export const findings = pgTable('findings', {
  recordId: text('record_id').primaryKey(),
  createdBy: text('created_by').notNull(),
  reviewId: text('review_id').notNull(),
  category: text('category').notNull(),
  severity: text('severity').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  filePath: text('file_path').notNull(),
  lineNumber: integer('line_number'),
  suggestion: text('suggestion'),
  confidence: doublePrecision('confidence'),
})

export const oauthStates = pgTable('oauth_states', {
  state: text('state').primaryKey(),
  userId: text('user_id').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
})

export const webhookDeliveries = pgTable('webhook_deliveries', {
  deliveryId: text('delivery_id').primaryKey(),
  status: text('status').notNull(),
  leaseId: text('lease_id'),
  expiresAt: timestamp('expires_at').notNull(),
})
