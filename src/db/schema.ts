// src/db/schema.ts
import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

/**
 * 1. users — authenticated admins and project managers synced from Firebase Auth
 */
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  fullName: text('full_name').notNull().default('Site Manager'),
  role: text('role').notNull().default('project_manager'), // 'admin' | 'project_manager'
  department: text('department').notNull().default('Civil Engineering'),
  phone: text('phone').default(''),
  avatarUrl: text('avatar_url').default(''),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/**
 * 2. projects — construction projects portfolio
 */
export const projects = pgTable('projects', {
  id: serial('id').primaryKey(),
  projectCode: text('project_code').notNull().unique(),
  name: text('name').notNull(),
  location: text('location').notNull(),
  buildingType: text('building_type').notNull(), // Commercial | Residential | Institutional | Infrastructure | Industrial
  floors: integer('floors').notNull().default(1),
  areaSqft: doublePrecision('area_sqft').notNull().default(0),
  startDate: text('start_date').notNull(), // YYYY-MM-DD
  expectedCompletionDate: text('expected_completion_date').notNull(),
  totalBudget: doublePrecision('total_budget').notNull().default(0), // INR
  spentBudget: doublePrecision('spent_budget').notNull().default(0), // INR
  managerName: text('manager_name').notNull(),
  managerUserId: integer('manager_user_id').references(() => users.id, { onDelete: 'set null' }),
  status: text('status').notNull().default('Ongoing'), // Ongoing | Completed | Delayed
  plannedProgress: doublePrecision('planned_progress').notNull().default(0),
  actualProgress: doublePrecision('actual_progress').notNull().default(0),
  description: text('description').default(''),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/**
 * 3. project_progress — phase-by-phase construction progress tracking
 */
export const projectProgress = pgTable('project_progress', {
  id: serial('id').primaryKey(),
  projectId: integer('project_id')
    .references(() => projects.id, { onDelete: 'cascade' })
    .notNull(),
  phaseName: text('phase_name').notNull(),
  plannedPercent: doublePrecision('planned_percent').notNull().default(0),
  actualPercent: doublePrecision('actual_percent').notNull().default(0),
  status: text('status').notNull().default('Pending'), // Completed | In Progress | Pending | Delayed
  remarks: text('remarks').default(''),
  updatedBy: text('updated_by').default('System'),
  recordedAt: timestamp('recorded_at').defaultNow().notNull(),
});

/**
 * 4. materials — construction material inventory
 */
export const materials = pgTable('materials', {
  id: serial('id').primaryKey(),
  projectId: integer('project_id').references(() => projects.id, { onDelete: 'set null' }),
  name: text('name').notNull(), // Cement, Steel, Sand, Bricks, Gravel, Paint, Tiles
  category: text('category').notNull(),
  unit: text('unit').notNull(), // Bags, Tons, Cu.Ft, Units, Liters, Sq.Ft
  availableQuantity: doublePrecision('available_quantity').notNull().default(0),
  usedQuantity: doublePrecision('used_quantity').notNull().default(0),
  reorderLevel: doublePrecision('reorder_level').notNull().default(50),
  unitPrice: doublePrecision('unit_price').notNull().default(0), // INR
  supplier: text('supplier').default(''),
  isDemo: boolean('is_demo').notNull().default(false),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/**
 * 5. material_transactions — stock additions and consumption ledger
 */
export const materialTransactions = pgTable('material_transactions', {
  id: serial('id').primaryKey(),
  materialId: integer('material_id')
    .references(() => materials.id, { onDelete: 'cascade' })
    .notNull(),
  projectId: integer('project_id').references(() => projects.id, { onDelete: 'set null' }),
  transactionType: text('transaction_type').notNull(), // 'IN' | 'OUT'
  quantity: doublePrecision('quantity').notNull(),
  totalCost: doublePrecision('total_cost').notNull().default(0),
  notes: text('notes').default(''),
  createdBy: text('created_by').default('System'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

/**
 * 6. workers — labour directory and site allocation
 */
export const workers = pgTable('workers', {
  id: serial('id').primaryKey(),
  workerCode: text('worker_code').notNull().unique(),
  fullName: text('full_name').notNull(),
  category: text('category').notNull(), // Mason | Carpenter | Electrician | Plumber | Bar Bender | Helper | Operator
  phone: text('phone').default(''),
  dailyWage: doublePrecision('daily_wage').notNull().default(650), // INR
  assignedProjectId: integer('assigned_project_id').references(() => projects.id, { onDelete: 'set null' }),
  availabilityStatus: text('availability_status').notNull().default('Active'), // Active | On Leave | Assigned
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

/**
 * 7. attendance — daily labour attendance log
 */
export const attendance = pgTable(
  'attendance',
  {
    id: serial('id').primaryKey(),
    workerId: integer('worker_id')
      .references(() => workers.id, { onDelete: 'cascade' })
      .notNull(),
    projectId: integer('project_id').references(() => projects.id, { onDelete: 'set null' }),
    attendanceDate: text('attendance_date').notNull(), // YYYY-MM-DD
    status: text('status').notNull().default('Present'), // Present | Absent | Half Day
    hoursWorked: doublePrecision('hours_worked').notNull().default(8),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('attendance_worker_date_idx').on(table.workerId, table.attendanceDate)],
);

/**
 * 8. cost_estimations — deterministic construction cost calculation history
 */
export const costEstimations = pgTable('cost_estimations', {
  id: serial('id').primaryKey(),
  projectId: integer('project_id').references(() => projects.id, { onDelete: 'set null' }),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  estimationTitle: text('estimation_title').notNull(),
  areaSqft: doublePrecision('area_sqft').notNull(),
  floors: integer('floors').notNull(),
  constructionType: text('construction_type').notNull(), // Standard | Premium | Luxury | Commercial
  cementQty: doublePrecision('cement_qty').notNull(),
  steelQty: doublePrecision('steel_qty').notNull(),
  sandQty: doublePrecision('sand_qty').notNull(),
  cementRate: doublePrecision('cement_rate').notNull(),
  steelRate: doublePrecision('steel_rate').notNull(),
  sandRate: doublePrecision('sand_rate').notNull(),
  labourCost: doublePrecision('labour_cost').notNull(),
  cementCost: doublePrecision('cement_cost').notNull(),
  steelCost: doublePrecision('steel_cost').notNull(),
  sandCost: doublePrecision('sand_cost').notNull(),
  otherExpenses: doublePrecision('other_expenses').notNull(),
  totalEstimatedCost: doublePrecision('total_estimated_cost').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

/**
 * 9. delay_predictions — transparent rule-based demo delay risk evaluations
 */
export const delayPredictions = pgTable('delay_predictions', {
  id: serial('id').primaryKey(),
  projectId: integer('project_id').references(() => projects.id, { onDelete: 'set null' }),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  projectName: text('project_name').notNull(),
  plannedDurationDays: integer('planned_duration_days').notNull(),
  elapsedDays: integer('elapsed_days').notNull().default(0),
  currentProgress: doublePrecision('current_progress').notNull(),
  labourAvailability: doublePrecision('labour_availability').notNull(), // 0-100%
  materialAvailability: doublePrecision('material_availability').notNull(), // 0-100%
  weatherCondition: text('weather_condition').notNull(), // Clear | Rainy | Extreme Heat | Monsoon
  complexity: text('complexity').notNull(), // Low | Medium | High
  riskLevel: text('risk_level').notNull(), // Low | Medium | High
  riskScore: doublePrecision('risk_score').notNull(), // 0-100
  factors: jsonb('factors').$type<string[]>().notNull().default([]),
  recommendations: jsonb('recommendations').$type<string[]>().notNull().default([]),
  modelType: text('model_type').notNull().default('rule-based-demo'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

/**
 * 10. uploaded_documents — PDFs, reports, and bills with extracted chunks & embeddings
 */
export const uploadedDocuments = pgTable('uploaded_documents', {
  id: serial('id').primaryKey(),
  projectId: integer('project_id').references(() => projects.id, { onDelete: 'set null' }),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  fileName: text('file_name').notNull(),
  docType: text('doc_type').notNull().default('Report'), // Report | Bill | Contract | Drawing Spec | Inspection
  fileSizeBytes: integer('file_size_bytes').notNull().default(0),
  pageCount: integer('page_count').notNull().default(1),
  extractedText: text('extracted_text').notNull().default(''),
  chunks: jsonb('chunks')
    .$type<Array<{ index: number; text: string; embedding?: number[] }>>()
    .notNull()
    .default([]),
  summary: text('summary').default(''),
  keyDetails: jsonb('key_details').$type<Record<string, string>>().notNull().default({}),
  analysisMode: text('analysis_mode').notNull().default('pending'), // gemini | demo | pending
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

/**
 * 11. image_analyses — AI construction site image understanding history
 */
export const imageAnalyses = pgTable('image_analyses', {
  id: serial('id').primaryKey(),
  projectId: integer('project_id').references(() => projects.id, { onDelete: 'set null' }),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  imagePreviewUrl: text('image_preview_url').notNull(),
  detectedObjects: jsonb('detected_objects').$type<string[]>().notNull().default([]),
  activities: jsonb('activities').$type<string[]>().notNull().default([]),
  safetyConcerns: jsonb('safety_concerns').$type<string[]>().notNull().default([]),
  observations: jsonb('observations').$type<string[]>().notNull().default([]),
  summary: text('summary').notNull().default(''),
  recommendations: jsonb('recommendations').$type<string[]>().notNull().default([]),
  analysisMode: text('analysis_mode').notNull().default('gemini'), // gemini | error | demo
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

/**
 * 12. chat_history — Construction AI Assistant conversation log
 */
export const chatHistory = pgTable('chat_history', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  projectId: integer('project_id').references(() => projects.id, { onDelete: 'set null' }),
  role: text('role').notNull(), // 'user' | 'assistant'
  content: text('content').notNull(),
  responseMode: text('response_mode').notNull().default('gemini'), // gemini | demo | user
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

/**
 * 13. generated_reports — metadata archive for downloadable PDF reports
 */
export const generatedReports = pgTable('generated_reports', {
  id: serial('id').primaryKey(),
  projectId: integer('project_id')
    .references(() => projects.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  reportTitle: text('report_title').notNull(),
  reportType: text('report_type').notNull().default('Comprehensive Executive Report'),
  summarySnapshot: jsonb('summary_snapshot').$type<Record<string, unknown>>().notNull().default({}),
  generatedBy: text('generated_by').notNull().default('System'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  projects: many(projects),
  chatMessages: many(chatHistory),
  costEstimations: many(costEstimations),
  delayPredictions: many(delayPredictions),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  manager: one(users, {
    fields: [projects.managerUserId],
    references: [users.id],
  }),
  progressLogs: many(projectProgress),
  materials: many(materials),
  workers: many(workers),
  costEstimations: many(costEstimations),
  delayPredictions: many(delayPredictions),
  documents: many(uploadedDocuments),
  imageAnalyses: many(imageAnalyses),
  reports: many(generatedReports),
}));

export const materialsRelations = relations(materials, ({ one, many }) => ({
  project: one(projects, {
    fields: [materials.projectId],
    references: [projects.id],
  }),
  transactions: many(materialTransactions),
}));

export const workersRelations = relations(workers, ({ one, many }) => ({
  assignedProject: one(projects, {
    fields: [workers.assignedProjectId],
    references: [projects.id],
  }),
  attendanceRecords: many(attendance),
}));
