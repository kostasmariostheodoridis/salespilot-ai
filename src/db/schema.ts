import { sql } from 'drizzle-orm';
import {
  boolean, check, date, index, integer, jsonb, numeric, pgEnum, pgTable,
  text, timestamp, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core';

const id = () => uuid('id').defaultRandom().primaryKey();
const instant = (name: string) => timestamp(name, { withTimezone: true });
const created = () => instant('created_at').defaultNow().notNull();

export const roles = pgEnum('user_role', ['administrator', 'representative']);
export const stages = pgEnum('lead_stage', [
  'new', 'contacted', 'qualified', 'proposal_sent', 'negotiation', 'won', 'lost',
]);
export const priorities = pgEnum('priority', ['low', 'medium', 'high', 'hot']);
export const taskStatuses = pgEnum('follow_up_status', ['pending', 'completed', 'cancelled']);
export const providers = pgEnum('ai_provider', ['mock', 'openai']);

export const users = pgTable('users', {
  id: id(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull(),
  passwordHash: text('password_hash').notNull(),
  role: roles('role').notNull(),
  createdAt: created(),
}, (table) => [uniqueIndex('users_email_key').on(sql`lower(${table.email})`)]);

export const sessions = pgTable('sessions', {
  tokenHash: text('token_hash').primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: instant('expires_at').notNull(),
  createdAt: created(),
}, (table) => [index('sessions_user_idx').on(table.userId), index('sessions_expiry_idx').on(table.expiresAt)]);

export const leads = pgTable('leads', {
  id: id(),
  firstName: text('first_name').notNull(),
  lastName: text('last_name').notNull(),
  company: text('company'),
  email: text('email').notNull(),
  phone: text('phone'),
  source: text('source').notNull(),
  assignedTo: uuid('assigned_to').references(() => users.id, { onDelete: 'set null' }),
  stage: stages('stage').default('new').notNull(),
  priority: priorities('priority').default('medium').notNull(),
  estimatedValue: numeric('estimated_value', { precision: 12, scale: 2 }).default('0').notNull(),
  wonValue: numeric('won_value', { precision: 12, scale: 2 }),
  closedAt: instant('closed_at'),
  lostReason: text('lost_reason'),
  energyProvider: text('energy_provider'),
  contractExpiresOn: date('contract_expires_on'),
  monthlyEnergyCost: numeric('monthly_energy_cost', { precision: 12, scale: 2 }),
  contactAllowed: boolean('contact_allowed').default(false).notNull(),
  lastContactedAt: instant('last_contacted_at'),
  createdAt: created(),
  updatedAt: instant('updated_at').defaultNow().notNull(),
}, (table) => [
  uniqueIndex('leads_email_key').on(sql`lower(${table.email})`),
  index('leads_assignment_stage_idx').on(table.assignedTo, table.stage),
  index('leads_created_idx').on(table.createdAt),
  index('leads_closed_idx').on(table.closedAt),
  check('leads_positive_values', sql`${table.estimatedValue} >= 0 AND ${table.wonValue} >= 0 AND ${table.monthlyEnergyCost} >= 0`),
  check('leads_closed_state', sql`
    (${table.stage} IN ('won', 'lost')) = (${table.closedAt} IS NOT NULL)
    AND (${table.stage} = 'won') = (${table.wonValue} IS NOT NULL)
    AND (${table.lostReason} IS NULL OR ${table.stage} = 'lost')
  `),
]);

export const leadNotes = pgTable('lead_notes', {
  id: id(),
  leadId: uuid('lead_id').notNull().references(() => leads.id, { onDelete: 'cascade' }),
  authorId: uuid('author_id').references(() => users.id, { onDelete: 'set null' }),
  body: text('body').notNull(),
  createdAt: created(),
}, (table) => [index('lead_notes_timeline_idx').on(table.leadId, table.createdAt)]);

export const leadActivities = pgTable('lead_activities', {
  id: id(),
  leadId: uuid('lead_id').notNull().references(() => leads.id, { onDelete: 'cascade' }),
  actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
  kind: text('kind').notNull(),
  details: jsonb('details').$type<Record<string, unknown>>().default({}).notNull(),
  createdAt: created(),
}, (table) => [index('lead_activities_timeline_idx').on(table.leadId, table.createdAt)]);

export const aiAnalyses = pgTable('ai_analyses', {
  id: id(),
  leadId: uuid('lead_id').notNull().references(() => leads.id, { onDelete: 'cascade' }),
  requestedBy: uuid('requested_by').references(() => users.id, { onDelete: 'set null' }),
  provider: providers('provider').notNull(),
  score: integer('score').notNull(),
  priority: priorities('priority').notNull(),
  result: jsonb('result').notNull(),
  inputTokens: integer('input_tokens'),
  outputTokens: integer('output_tokens'),
  createdAt: created(),
}, (table) => [
  index('ai_analyses_latest_idx').on(table.leadId, table.createdAt),
  check('ai_analyses_score_range', sql`${table.score} BETWEEN 0 AND 100`),
]);

export const aiConversations = pgTable('ai_conversations', {
  id: id(),
  leadId: uuid('lead_id').notNull().references(() => leads.id, { onDelete: 'cascade' }),
  ownerId: uuid('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  createdAt: created(),
}, (table) => [index('ai_conversations_owner_lead_idx').on(table.ownerId, table.leadId)]);

export const aiMessageRoles = pgEnum('ai_message_role', ['user', 'assistant']);
export const aiMessages = pgTable('ai_messages', {
  id: id(),
  conversationId: uuid('conversation_id').notNull().references(() => aiConversations.id, { onDelete: 'cascade' }),
  role: aiMessageRoles('role').notNull(),
  body: text('body').notNull(),
  provider: providers('provider'),
  inputTokens: integer('input_tokens'),
  outputTokens: integer('output_tokens'),
  createdAt: created(),
}, (table) => [index('ai_messages_conversation_idx').on(table.conversationId, table.createdAt)]);

export const messageDrafts = pgTable('message_drafts', {
  id: id(),
  leadId: uuid('lead_id').notNull().references(() => leads.id, { onDelete: 'cascade' }),
  authorId: uuid('author_id').references(() => users.id, { onDelete: 'set null' }),
  subject: text('subject'),
  body: text('body').notNull(),
  provider: providers('provider'),
  createdAt: created(),
}, (table) => [index('message_drafts_lead_idx').on(table.leadId, table.createdAt)]);

export const automationRules = pgTable('automation_rules', {
  key: text('key').primaryKey(),
  enabled: boolean('enabled').default(true).notNull(),
  thresholdDays: integer('threshold_days').notNull(),
}, (table) => [check('automation_rules_positive_threshold', sql`${table.thresholdDays} > 0`)]);

export const followUps = pgTable('follow_ups', {
  id: id(),
  leadId: uuid('lead_id').notNull().references(() => leads.id, { onDelete: 'cascade' }),
  assignedTo: uuid('assigned_to').references(() => users.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  dueAt: instant('due_at').notNull(),
  priority: priorities('priority').default('medium').notNull(),
  status: taskStatuses('status').default('pending').notNull(),
  completedAt: instant('completed_at'),
  deduplicationKey: text('deduplication_key').unique(),
  createdAt: created(),
}, (table) => [
  index('follow_ups_lead_idx').on(table.leadId, table.dueAt),
  index('follow_ups_assignee_queue_idx').on(table.assignedTo, table.status, table.dueAt),
  check('follow_ups_completion_state', sql`(${table.status} = 'completed') = (${table.completedAt} IS NOT NULL)`),
]);

export const notifications = pgTable('notifications', {
  id: id(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  followUpId: uuid('follow_up_id').references(() => followUps.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(),
  readAt: instant('read_at'),
  createdAt: created(),
}, (table) => [
  index('notifications_inbox_idx').on(table.userId, table.readAt, table.createdAt),
  uniqueIndex('notifications_follow_up_key').on(table.userId, table.followUpId, table.kind),
]);

export const auditLogs = pgTable('audit_logs', {
  id: id(),
  actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: uuid('entity_id'),
  createdAt: created(),
}, (table) => [index('audit_logs_timeline_idx').on(table.createdAt)]);

export const requestLimits = pgTable('request_limits', {
  key: text('key').primaryKey(),
  count: integer('count').notNull(),
  expiresAt: instant('expires_at').notNull(),
}, (table) => [
  index('request_limits_expiry_idx').on(table.expiresAt),
  check('request_limits_positive', sql`${table.count} > 0`),
]);
