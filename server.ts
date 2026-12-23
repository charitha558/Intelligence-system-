// server.ts
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import multer from 'multer';
import { z } from 'zod';
import { desc, eq, and } from 'drizzle-orm';
import { createServer as createViteServer } from 'vite';

import { db } from './src/db/index.ts';
import {
  attendance,
  chatHistory,
  costEstimations,
  delayPredictions,
  generatedReports,
  imageAnalyses,
  materialTransactions,
  materials,
  projectProgress,
  projects,
  uploadedDocuments,
  users,
  workers,
} from './src/db/schema.ts';
import { requireAdmin, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { ensureDemoDataSeeded } from './src/server/seed.ts';
import {
  analyzeConstructionImageWithGemini,
  answerDocumentQuestion,
  chunkDocumentText,
  generateTextEmbedding,
  hasGeminiKey,
  runConstructionChatbot,
  summarizeConstructionDocument,
} from './src/server/gemini.ts';
import { buildProjectReportPdfBuffer } from './src/server/pdf.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env['PORT'] ?? 3000);

app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

// Lazy one-time demo seed guard (never runs eagerly at module load)
let seedPromise: Promise<void> | null = null;
async function ensureSeededOnce(): Promise<void> {
  if (!seedPromise) {
    seedPromise = ensureDemoDataSeeded().catch((err) => {
      console.error('Seed check error:', err);
      seedPromise = null;
    });
  }
  await seedPromise;
}

const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    cb(null, allowed.includes(file.mimetype));
  },
});

const uploadPdf = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['application/pdf', 'text/plain'];
    cb(null, allowed.includes(file.mimetype) || file.originalname.toLowerCase().endsWith('.pdf'));
  },
});

const SAMPLE_IMAGES_ALLOWLIST: Record<string, string> = {
  'site_safety_inspection_1798015618446.jpg': 'image/jpeg',
  'site_foundation_work_1798015618191.jpg': 'image/jpeg',
  'site_finishing_phase_1798015620181.jpg': 'image/jpeg',
  'hero_construction_site_1798015619612.jpg': 'image/jpeg',
};

function parsePositiveId(raw: string): number | null {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

// ---------------------------------------------------------------------------
// AUTH & PROFILE
// ---------------------------------------------------------------------------
app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  await ensureSeededOnce();
  res.json({
    user: req.dbUser,
    aiConfigured: hasGeminiKey(),
  });
});

const profileSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  department: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(30).optional().default(''),
});

app.put('/api/auth/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = profileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide valid name and department details.' });
      return;
    }
    const [updated] = await db
      .update(users)
      .set({
        fullName: parsed.data.fullName,
        department: parsed.data.department,
        phone: parsed.data.phone,
        updatedAt: new Date(),
      })
      .where(eq(users.id, req.dbUser!.id))
      .returning();
    res.json({ user: updated });
  } catch (err) {
    console.error('Profile update failed:', err);
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

app.get('/api/users', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        department: users.department,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt));
    res.json({ users: rows });
  } catch (err) {
    console.error('Fetch users failed:', err);
    res.status(500).json({ error: 'Failed to load team directory.' });
  }
});

const roleSchema = z.object({ role: z.enum(['admin', 'project_manager']) });
app.put('/api/users/:id/role', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const userId = parsePositiveId(req.params.id);
    const parsed = roleSchema.safeParse(req.body);
    if (!userId || !parsed.success) {
      res.status(400).json({ error: 'Invalid user ID or role.' });
      return;
    }
    const [updated] = await db
      .update(users)
      .set({ role: parsed.data.role, updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        department: users.department,
      });
    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: updated });
  } catch (err) {
    console.error('Role update failed:', err);
    res.status(500).json({ error: 'Failed to update user role.' });
  }
});

// ---------------------------------------------------------------------------
// DASHBOARD OVERVIEW
// ---------------------------------------------------------------------------
app.get('/api/dashboard', requireAuth, async (_req: AuthRequest, res) => {
  try {
    await ensureSeededOnce();
    const allProjects = await db.select().from(projects).orderBy(desc(projects.updatedAt));
    const allMaterials = await db.select().from(materials);
    const allWorkers = await db.select().from(workers);
    const recentDelays = await db
      .select()
      .from(delayPredictions)
      .orderBy(desc(delayPredictions.createdAt))
      .limit(5);
    const recentReports = await db
      .select()
      .from(generatedReports)
      .orderBy(desc(generatedReports.createdAt))
      .limit(5);
    const recentDocs = await db
      .select({
        id: uploadedDocuments.id,
        fileName: uploadedDocuments.fileName,
        docType: uploadedDocuments.docType,
        createdAt: uploadedDocuments.createdAt,
      })
      .from(uploadedDocuments)
      .orderBy(desc(uploadedDocuments.createdAt))
      .limit(4);

    const totalProjects = allProjects.length;
    const ongoingProjects = allProjects.filter((p) => p.status === 'Ongoing').length;
    const completedProjects = allProjects.filter((p) => p.status === 'Completed').length;
    const delayedProjects = allProjects.filter((p) => p.status === 'Delayed').length;

    const totalBudget = allProjects.reduce((sum, p) => sum + Number(p.totalBudget || 0), 0);
    const spentBudget = allProjects.reduce((sum, p) => sum + Number(p.spentBudget || 0), 0);
    const budgetUtilization = totalBudget > 0 ? Math.round((spentBudget / totalBudget) * 1000) / 10 : 0;

    const hasDemoData = allProjects.some((p) => p.isDemo);

    // Budget analytics by building type
    const byTypeMap = new Map<string, { type: string; allocated: number; utilized: number; count: number }>();
    for (const p of allProjects) {
      const existing = byTypeMap.get(p.buildingType) ?? {
        type: p.buildingType,
        allocated: 0,
        utilized: 0,
        count: 0,
      };
      existing.allocated += Number(p.totalBudget || 0);
      existing.utilized += Number(p.spentBudget || 0);
      existing.count += 1;
      byTypeMap.set(p.buildingType, existing);
    }

    const lowStockMaterials = allMaterials.filter((m) => m.availableQuantity <= m.reorderLevel);

    // Build real notifications from live database signals
    const notifications: Array<{ id: string; title: string; detail: string; severity: 'warning' | 'info' | 'critical' }> = [];
    for (const m of lowStockMaterials.slice(0, 3)) {
      notifications.push({
        id: `low-${m.id}`,
        title: `Low stock: ${m.name}`,
        detail: `${m.availableQuantity} ${m.unit} remaining (reorder level ${m.reorderLevel} ${m.unit})`,
        severity: 'warning',
      });
    }
    for (const p of allProjects.filter((x) => x.status === 'Delayed').slice(0, 3)) {
      notifications.push({
        id: `delay-${p.id}`,
        title: `Schedule variance: ${p.name}`,
        detail: `Actual ${p.actualProgress}% vs planned ${p.plannedProgress}%`,
        severity: 'critical',
      });
    }
    for (const r of recentReports.slice(0, 2)) {
      notifications.push({
        id: `rep-${r.id}`,
        title: `Report ready: ${r.reportTitle}`,
        detail: `Generated by ${r.generatedBy}`,
        severity: 'info',
      });
    }

    // Recent activity feed
    const activities = [
      ...recentDelays.slice(0, 2).map((d) => ({
        id: `act-d-${d.id}`,
        category: 'Delay Check',
        title: `${d.projectName} evaluated as ${d.riskLevel} risk`,
        timestamp: d.createdAt,
      })),
      ...recentDocs.slice(0, 2).map((doc) => ({
        id: `act-doc-${doc.id}`,
        category: 'Document',
        title: `Indexed ${doc.fileName} (${doc.docType})`,
        timestamp: doc.createdAt,
      })),
      ...allProjects.slice(0, 3).map((p) => ({
        id: `act-p-${p.id}`,
        category: 'Project',
        title: `${p.projectCode} ${p.name} — ${p.actualProgress}% complete`,
        timestamp: p.updatedAt,
      })),
    ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()).slice(0, 6);

    res.json({
      stats: {
        totalProjects,
        ongoingProjects,
        completedProjects,
        delayedProjects,
        totalBudget,
        spentBudget,
        budgetUtilization,
        activeWorkers: allWorkers.filter((w) => w.availabilityStatus !== 'On Leave').length,
        totalWorkers: allWorkers.length,
        lowStockCount: lowStockMaterials.length,
        hasDemoData,
      },
      statusDistribution: [
        { name: 'Ongoing', value: ongoingProjects, color: '#2563EB' },
        { name: 'Completed', value: completedProjects, color: '#16A34A' },
        { name: 'Delayed', value: delayedProjects, color: '#DC2626' },
      ],
      budgetByType: Array.from(byTypeMap.values()),
      progressComparison: allProjects.slice(0, 8).map((p) => ({
        code: p.projectCode,
        name: p.name.length > 18 ? `${p.name.slice(0, 18)}…` : p.name,
        planned: p.plannedProgress,
        actual: p.actualProgress,
      })),
      recentProjects: allProjects.slice(0, 6),
      notifications,
      activities,
      lowStockMaterials,
      aiConfigured: hasGeminiKey(),
    });
  } catch (err) {
    console.error('Dashboard fetch failed:', err);
    res.status(500).json({ error: 'Unable to load dashboard analytics.' });
  }
});

// ---------------------------------------------------------------------------
// PROJECTS CRUD
// ---------------------------------------------------------------------------
const projectSchema = z.object({
  projectCode: z.string().trim().min(2).max(32),
  name: z.string().trim().min(2).max(160),
  location: z.string().trim().min(2).max(140),
  buildingType: z.enum(['Commercial', 'Residential', 'Institutional', 'Infrastructure', 'Industrial']),
  floors: z.coerce.number().int().min(1).max(120),
  areaSqft: z.coerce.number().min(0).max(50000000).optional().default(0),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  expectedCompletionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  totalBudget: z.coerce.number().min(1000).max(100000000000),
  spentBudget: z.coerce.number().min(0).max(100000000000).optional().default(0),
  managerName: z.string().trim().min(2).max(120),
  status: z.enum(['Ongoing', 'Completed', 'Delayed']).optional().default('Ongoing'),
  plannedProgress: z.coerce.number().min(0).max(100).optional().default(0),
  actualProgress: z.coerce.number().min(0).max(100).optional().default(0),
  description: z.string().max(1500).optional().default(''),
});

app.get('/api/projects', requireAuth, async (_req, res) => {
  try {
    await ensureSeededOnce();
    const rows = await db.select().from(projects).orderBy(desc(projects.createdAt));
    res.json({ projects: rows });
  } catch (err) {
    console.error('GET /api/projects failed:', err);
    res.status(500).json({ error: 'Failed to load projects.' });
  }
});

app.post('/api/projects', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = projectSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please check all required project fields.', details: parsed.error.flatten() });
      return;
    }
    const [created] = await db
      .insert(projects)
      .values({
        ...parsed.data,
        managerUserId: req.dbUser!.id,
        isDemo: false,
      })
      .returning();

    // Initialize default milestone phases for the new project
    await db.insert(projectProgress).values([
      { projectId: created.id, phaseName: 'Site Excavation & Grading', plannedPercent: 100, actualPercent: created.actualProgress >= 20 ? 100 : created.actualProgress * 5, status: created.actualProgress >= 20 ? 'Completed' : 'In Progress', updatedBy: req.dbUser!.fullName },
      { projectId: created.id, phaseName: 'Foundation & Footings', plannedPercent: 50, actualPercent: 0, status: 'Pending', updatedBy: req.dbUser!.fullName },
      { projectId: created.id, phaseName: 'RCC Superstructure', plannedPercent: 0, actualPercent: 0, status: 'Pending', updatedBy: req.dbUser!.fullName },
      { projectId: created.id, phaseName: 'Finishing & MEP', plannedPercent: 0, actualPercent: 0, status: 'Pending', updatedBy: req.dbUser!.fullName },
    ]);

    res.status(201).json({ project: created });
  } catch (err: unknown) {
    console.error('POST /api/projects failed:', err);
    const pgCode = (err as { code?: string; cause?: { code?: string } })?.code ?? (err as { cause?: { code?: string } })?.cause?.code;
    if (pgCode === '23505') {
      res.status(409).json({ error: 'A project with this Project ID already exists.' });
      return;
    }
    res.status(500).json({ error: 'Failed to create project.' });
  }
});

app.put('/api/projects/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid project ID.' });
      return;
    }
    const parsed = projectSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid project update fields.' });
      return;
    }
    const [updated] = await db
      .update(projects)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(projects.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    res.json({ project: updated });
  } catch (err) {
    console.error('PUT /api/projects/:id failed:', err);
    res.status(500).json({ error: 'Failed to update project.' });
  }
});

app.delete('/api/projects/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid project ID.' });
      return;
    }
    const [deleted] = await db.delete(projects).where(eq(projects.id, id)).returning();
    if (!deleted) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    res.json({ deletedId: deleted.id });
  } catch (err) {
    console.error('DELETE /api/projects/:id failed:', err);
    res.status(500).json({ error: 'Failed to delete project.' });
  }
});

// ---------------------------------------------------------------------------
// CONSTRUCTION PROGRESS MONITORING
// ---------------------------------------------------------------------------
app.get('/api/projects/:id/progress', requireAuth, async (req, res) => {
  try {
    const projectId = parsePositiveId(req.params.id);
    if (!projectId) {
      res.status(400).json({ error: 'Invalid project ID.' });
      return;
    }
    const phases = await db
      .select()
      .from(projectProgress)
      .where(eq(projectProgress.projectId, projectId))
      .orderBy(projectProgress.id);
    res.json({ phases });
  } catch (err) {
    console.error('GET progress failed:', err);
    res.status(500).json({ error: 'Failed to load phase progress.' });
  }
});

const phaseSchema = z.object({
  phaseName: z.string().trim().min(2).max(120),
  plannedPercent: z.coerce.number().min(0).max(100),
  actualPercent: z.coerce.number().min(0).max(100),
  status: z.enum(['Completed', 'In Progress', 'Pending', 'Delayed']),
  remarks: z.string().max(400).optional().default(''),
});

app.post('/api/projects/:id/progress', requireAuth, async (req: AuthRequest, res) => {
  try {
    const projectId = parsePositiveId(req.params.id);
    const parsed = phaseSchema.safeParse(req.body);
    if (!projectId || !parsed.success) {
      res.status(400).json({ error: 'Invalid progress milestone data.' });
      return;
    }
    const [created] = await db
      .insert(projectProgress)
      .values({
        projectId,
        ...parsed.data,
        updatedBy: req.dbUser!.fullName,
      })
      .returning();

    // Sync overall project averages
    const allPhases = await db.select().from(projectProgress).where(eq(projectProgress.projectId, projectId));
    if (allPhases.length > 0) {
      const avgPlan = Math.round(allPhases.reduce((s, p) => s + p.plannedPercent, 0) / allPhases.length);
      const avgAct = Math.round(allPhases.reduce((s, p) => s + p.actualPercent, 0) / allPhases.length);
      await db
        .update(projects)
        .set({ plannedProgress: avgPlan, actualProgress: avgAct, updatedAt: new Date() })
        .where(eq(projects.id, projectId));
    }

    res.status(201).json({ phase: created });
  } catch (err) {
    console.error('POST progress failed:', err);
    res.status(500).json({ error: 'Failed to add phase milestone.' });
  }
});

app.put('/api/progress/:phaseId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const phaseId = parsePositiveId(req.params.phaseId);
    const parsed = phaseSchema.partial().safeParse(req.body);
    if (!phaseId || !parsed.success) {
      res.status(400).json({ error: 'Invalid progress update.' });
      return;
    }
    const [updated] = await db
      .update(projectProgress)
      .set({ ...parsed.data, updatedBy: req.dbUser!.fullName, recordedAt: new Date() })
      .where(eq(projectProgress.id, phaseId))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Phase not found.' });
      return;
    }

    const allPhases = await db.select().from(projectProgress).where(eq(projectProgress.projectId, updated.projectId));
    if (allPhases.length > 0) {
      const avgPlan = Math.round(allPhases.reduce((s, p) => s + p.plannedPercent, 0) / allPhases.length);
      const avgAct = Math.round(allPhases.reduce((s, p) => s + p.actualPercent, 0) / allPhases.length);
      await db
        .update(projects)
        .set({ plannedProgress: avgPlan, actualProgress: avgAct, updatedAt: new Date() })
        .where(eq(projects.id, updated.projectId));
    }

    res.json({ phase: updated });
  } catch (err) {
    console.error('PUT progress failed:', err);
    res.status(500).json({ error: 'Failed to update phase.' });
  }
});

// ---------------------------------------------------------------------------
// MATERIALS INVENTORY & TRANSACTIONS
// ---------------------------------------------------------------------------
const materialSchema = z.object({
  projectId: z.coerce.number().int().positive().nullable().optional(),
  name: z.string().trim().min(2).max(80),
  category: z.string().trim().min(2).max(60),
  unit: z.string().trim().min(1).max(30),
  availableQuantity: z.coerce.number().min(0),
  usedQuantity: z.coerce.number().min(0).optional().default(0),
  reorderLevel: z.coerce.number().min(0),
  unitPrice: z.coerce.number().min(0),
  supplier: z.string().max(120).optional().default(''),
});

app.get('/api/materials', requireAuth, async (_req, res) => {
  try {
    await ensureSeededOnce();
    const rows = await db.select().from(materials).orderBy(materials.name);
    const txns = await db
      .select()
      .from(materialTransactions)
      .orderBy(desc(materialTransactions.createdAt))
      .limit(20);
    res.json({ materials: rows, transactions: txns });
  } catch (err) {
    console.error('GET materials failed:', err);
    res.status(500).json({ error: 'Failed to load materials.' });
  }
});

app.post('/api/materials', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = materialSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please check all required material fields.' });
      return;
    }
    const [created] = await db
      .insert(materials)
      .values({ ...parsed.data, projectId: parsed.data.projectId ?? null, isDemo: false })
      .returning();

    await db.insert(materialTransactions).values({
      materialId: created.id,
      projectId: created.projectId,
      transactionType: 'IN',
      quantity: created.availableQuantity,
      totalCost: created.availableQuantity * created.unitPrice,
      notes: 'Initial stock entry',
      createdBy: req.dbUser!.fullName,
    });

    res.status(201).json({ material: created });
  } catch (err) {
    console.error('POST materials failed:', err);
    res.status(500).json({ error: 'Failed to add material.' });
  }
});

app.put('/api/materials/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid material ID.' });
      return;
    }
    const parsed = materialSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid material update values.' });
      return;
    }
    const [existing] = await db.select().from(materials).where(eq(materials.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Material not found.' });
      return;
    }
    const [updated] = await db
      .update(materials)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(materials.id, id))
      .returning();

    if (parsed.data.availableQuantity !== undefined && parsed.data.availableQuantity !== existing.availableQuantity) {
      const delta = parsed.data.availableQuantity - existing.availableQuantity;
      await db.insert(materialTransactions).values({
        materialId: updated.id,
        projectId: updated.projectId,
        transactionType: delta >= 0 ? 'IN' : 'OUT',
        quantity: Math.abs(delta),
        totalCost: Math.abs(delta) * updated.unitPrice,
        notes: delta >= 0 ? 'Stock replenishment' : 'Stock consumption',
        createdBy: req.dbUser!.fullName,
      });
    }

    res.json({ material: updated });
  } catch (err) {
    console.error('PUT materials failed:', err);
    res.status(500).json({ error: 'Failed to update material.' });
  }
});

app.delete('/api/materials/:id', requireAuth, async (req, res) => {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid material ID.' });
      return;
    }
    const [deleted] = await db.delete(materials).where(eq(materials.id, id)).returning();
    if (!deleted) {
      res.status(404).json({ error: 'Material not found.' });
      return;
    }
    res.json({ deletedId: deleted.id });
  } catch (err) {
    console.error('DELETE materials failed:', err);
    res.status(500).json({ error: 'Failed to delete material.' });
  }
});

// ---------------------------------------------------------------------------
// LABOUR & ATTENDANCE
// ---------------------------------------------------------------------------
const workerSchema = z.object({
  workerCode: z.string().trim().min(2).max(24),
  fullName: z.string().trim().min(2).max(120),
  category: z.enum(['Mason', 'Carpenter', 'Electrician', 'Plumber', 'Bar Bender', 'Helper', 'Operator']),
  phone: z.string().max(24).optional().default(''),
  dailyWage: z.coerce.number().min(100).max(50000),
  assignedProjectId: z.coerce.number().int().positive().nullable().optional(),
  availabilityStatus: z.enum(['Active', 'On Leave', 'Assigned']).optional().default('Active'),
});

app.get('/api/workers', requireAuth, async (req, res) => {
  try {
    await ensureSeededOnce();
    const dateParam = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
      ? req.query.date
      : new Date().toISOString().slice(0, 10);

    const workerRows = await db.select().from(workers).orderBy(workers.fullName);
    const attendanceRows = await db
      .select()
      .from(attendance)
      .where(eq(attendance.attendanceDate, dateParam));

    res.json({ workers: workerRows, attendance: attendanceRows, date: dateParam });
  } catch (err) {
    console.error('GET workers failed:', err);
    res.status(500).json({ error: 'Failed to load workers.' });
  }
});

app.post('/api/workers', requireAuth, async (req, res) => {
  try {
    const parsed = workerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please check worker details.' });
      return;
    }
    const [created] = await db
      .insert(workers)
      .values({ ...parsed.data, assignedProjectId: parsed.data.assignedProjectId ?? null, isDemo: false })
      .returning();
    res.status(201).json({ worker: created });
  } catch (err: unknown) {
    console.error('POST worker failed:', err);
    const pgCode = (err as { code?: string; cause?: { code?: string } })?.code ?? (err as { cause?: { code?: string } })?.cause?.code;
    if (pgCode === '23505') {
      res.status(409).json({ error: 'A worker with this Worker ID already exists.' });
      return;
    }
    res.status(500).json({ error: 'Failed to add worker.' });
  }
});

app.delete('/api/workers/:id', requireAuth, async (req, res) => {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid worker ID.' });
      return;
    }
    const [deleted] = await db.delete(workers).where(eq(workers.id, id)).returning();
    if (!deleted) {
      res.status(404).json({ error: 'Worker not found.' });
      return;
    }
    res.json({ deletedId: deleted.id });
  } catch (err) {
    console.error('DELETE worker failed:', err);
    res.status(500).json({ error: 'Failed to remove worker.' });
  }
});

const attendanceSchema = z.object({
  workerId: z.coerce.number().int().positive(),
  projectId: z.coerce.number().int().positive().nullable().optional(),
  attendanceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.enum(['Present', 'Absent', 'Half Day']),
});

app.post('/api/attendance', requireAuth, async (req, res) => {
  try {
    const parsed = attendanceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid attendance payload.' });
      return;
    }
    const hoursWorked = parsed.data.status === 'Present' ? 8 : parsed.data.status === 'Half Day' ? 4 : 0;
    const [record] = await db
      .insert(attendance)
      .values({
        workerId: parsed.data.workerId,
        projectId: parsed.data.projectId ?? null,
        attendanceDate: parsed.data.attendanceDate,
        status: parsed.data.status,
        hoursWorked,
      })
      .onConflictDoUpdate({
        target: [attendance.workerId, attendance.attendanceDate],
        set: { status: parsed.data.status, hoursWorked },
      })
      .returning();
    res.json({ record });
  } catch (err) {
    console.error('POST attendance failed:', err);
    res.status(500).json({ error: 'Failed to record attendance.' });
  }
});

// ---------------------------------------------------------------------------
// COST ESTIMATION (Deterministic exact formula from user inputs)
// ---------------------------------------------------------------------------
const costSchema = z.object({
  estimationTitle: z.string().trim().min(2).max(160).optional().default('Custom Construction Estimate'),
  projectId: z.coerce.number().int().positive().nullable().optional(),
  areaSqft: z.coerce.number().min(100),
  floors: z.coerce.number().int().min(1).max(100),
  constructionType: z.enum(['Standard', 'Premium', 'Luxury', 'Commercial']),
  cementQty: z.coerce.number().min(0),
  steelQty: z.coerce.number().min(0),
  sandQty: z.coerce.number().min(0),
  cementRate: z.coerce.number().min(0),
  steelRate: z.coerce.number().min(0),
  sandRate: z.coerce.number().min(0),
  labourCost: z.coerce.number().min(0),
  otherExpensesPercent: z.coerce.number().min(0).max(60).optional().default(12),
});

app.get('/api/ai/cost-estimations', requireAuth, async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(costEstimations)
      .orderBy(desc(costEstimations.createdAt))
      .limit(20);
    res.json({ estimations: rows });
  } catch (err) {
    console.error('GET cost estimations failed:', err);
    res.status(500).json({ error: 'Failed to load saved cost estimates.' });
  }
});

app.post('/api/ai/cost-estimation', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = costSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide valid numeric estimation inputs.' });
      return;
    }
    const d = parsed.data;
    const cementCost = Math.round(d.cementQty * d.cementRate);
    const steelCost = Math.round(d.steelQty * d.steelRate);
    const sandCost = Math.round(d.sandQty * d.sandRate);
    const labourCost = Math.round(d.labourCost);
    const subtotal = cementCost + steelCost + sandCost + labourCost;
    const otherExpenses = Math.round(subtotal * (d.otherExpensesPercent / 100));
    const totalEstimatedCost = subtotal + otherExpenses;

    const [saved] = await db
      .insert(costEstimations)
      .values({
        projectId: d.projectId ?? null,
        userId: req.dbUser!.id,
        estimationTitle: d.estimationTitle,
        areaSqft: d.areaSqft,
        floors: d.floors,
        constructionType: d.constructionType,
        cementQty: d.cementQty,
        steelQty: d.steelQty,
        sandQty: d.sandQty,
        cementRate: d.cementRate,
        steelRate: d.steelRate,
        sandRate: d.sandRate,
        labourCost,
        cementCost,
        steelCost,
        sandCost,
        otherExpenses,
        totalEstimatedCost,
      })
      .returning();

    res.status(201).json({
      estimation: saved,
      costPerSqft: Math.round(totalEstimatedCost / (d.areaSqft * d.floors)),
    });
  } catch (err) {
    console.error('POST cost estimation failed:', err);
    res.status(500).json({ error: 'Failed to calculate and save estimate.' });
  }
});

// ---------------------------------------------------------------------------
// DELAY PREDICTION (Transparent rule-based demo model)
// ---------------------------------------------------------------------------
const delaySchema = z.object({
  projectId: z.coerce.number().int().positive().nullable().optional(),
  projectName: z.string().trim().min(2).max(160),
  plannedDurationDays: z.coerce.number().int().min(10).max(5000),
  elapsedDays: z.coerce.number().int().min(0).max(5000).optional().default(0),
  currentProgress: z.coerce.number().min(0).max(100),
  labourAvailability: z.coerce.number().min(0).max(100),
  materialAvailability: z.coerce.number().min(0).max(100),
  weatherCondition: z.enum(['Clear', 'Rainy', 'Extreme Heat', 'Monsoon']),
  complexity: z.enum(['Low', 'Medium', 'High']),
});

app.get('/api/ai/delay-predictions', requireAuth, async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(delayPredictions)
      .orderBy(desc(delayPredictions.createdAt))
      .limit(20);
    res.json({ predictions: rows });
  } catch (err) {
    console.error('GET delay predictions failed:', err);
    res.status(500).json({ error: 'Failed to load delay evaluations.' });
  }
});

app.post('/api/ai/delay-prediction', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = delaySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please check delay prediction input values.' });
      return;
    }
    const d = parsed.data;
    const factors: string[] = [];
    const recommendations: string[] = [];
    let score = 0;

    // Expected progress ratio from elapsed timeline
    const expectedProgress = Math.min(100, (d.elapsedDays / d.plannedDurationDays) * 100);
    const gap = expectedProgress - d.currentProgress;

    if (gap > 20) {
      score += 34;
      factors.push(`Actual progress trails elapsed schedule by ${gap.toFixed(1)} percentage points`);
      recommendations.push('Fast-track critical path tasks and consider temporary overtime shifts');
    } else if (gap > 8) {
      score += 18;
      factors.push(`Moderate schedule lag of ${gap.toFixed(1)} percentage points behind expected pace`);
      recommendations.push('Re-sequence non-critical interior tasks to protect milestone dates');
    }

    if (d.labourAvailability < 65) {
      score += 24;
      factors.push(`Low labour availability (${d.labourAvailability}%)`);
      recommendations.push('Mobilize additional subcontracted masons and bar benders');
    } else if (d.labourAvailability < 80) {
      score += 12;
      factors.push(`Constrained labour coverage (${d.labourAvailability}%)`);
      recommendations.push('Track daily attendance closely and maintain a standby crew list');
    }

    if (d.materialAvailability < 65) {
      score += 24;
      factors.push(`Critical material availability shortfall (${d.materialAvailability}%)`);
      recommendations.push('Issue expedited purchase orders to secondary verified suppliers');
    } else if (d.materialAvailability < 80) {
      score += 12;
      factors.push(`Tight material buffer (${d.materialAvailability}%)`);
      recommendations.push('Increase reorder thresholds ahead of major concrete pours');
    }

    if (d.weatherCondition === 'Monsoon') {
      score += 18;
      factors.push('Monsoon conditions impacting outdoor concreting and excavation');
      recommendations.push('Deploy site dewatering pumps and waterproof curing protection');
    } else if (d.weatherCondition === 'Rainy' || d.weatherCondition === 'Extreme Heat') {
      score += 10;
      factors.push(`Weather advisory active (${d.weatherCondition})`);
      recommendations.push('Shift peak manual tasks to cooler morning/evening windows and protect fresh RCC');
    }

    if (d.complexity === 'High') {
      score += 12;
      factors.push('High structural/MEP project complexity');
      recommendations.push('Hold twice-weekly coordination reviews across civil, MEP, and structural teams');
    } else if (d.complexity === 'Medium') {
      score += 6;
    }

    const riskScore = Math.max(5, Math.min(98, Math.round(score)));
    const riskLevel = riskScore >= 60 ? 'High' : riskScore >= 32 ? 'Medium' : 'Low';

    if (factors.length === 0) {
      factors.push('Current schedule, crew, and materials are aligned within nominal thresholds');
    }
    if (recommendations.length === 0) {
      recommendations.push('Continue weekly milestone audits and standard material reorder monitoring');
    }

    const [saved] = await db
      .insert(delayPredictions)
      .values({
        projectId: d.projectId ?? null,
        userId: req.dbUser!.id,
        projectName: d.projectName,
        plannedDurationDays: d.plannedDurationDays,
        elapsedDays: d.elapsedDays,
        currentProgress: d.currentProgress,
        labourAvailability: d.labourAvailability,
        materialAvailability: d.materialAvailability,
        weatherCondition: d.weatherCondition,
        complexity: d.complexity,
        riskLevel,
        riskScore,
        factors,
        recommendations,
        modelType: 'rule-based-demo',
      })
      .returning();

    res.status(201).json({ prediction: saved });
  } catch (err) {
    console.error('POST delay prediction failed:', err);
    res.status(500).json({ error: 'Failed to evaluate delay risk.' });
  }
});

// ---------------------------------------------------------------------------
// AI CONSTRUCTION IMAGE ANALYSIS (Gemini Vision)
// ---------------------------------------------------------------------------
app.get('/api/ai/image-analyses', requireAuth, async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(imageAnalyses)
      .orderBy(desc(imageAnalyses.createdAt))
      .limit(12);
    res.json({ analyses: rows });
  } catch (err) {
    console.error('GET image analyses failed:', err);
    res.status(500).json({ error: 'Failed to load image analysis history.' });
  }
});

app.post(
  '/api/ai/analyze-image',
  requireAuth,
  uploadImage.single('image'),
  async (req: AuthRequest, res) => {
    try {
      const sampleFileName =
        typeof req.body?.sampleImage === 'string' ? req.body.sampleImage.trim() : '';
      const title =
        typeof req.body?.title === 'string' && req.body.title.trim()
          ? req.body.title.trim().slice(0, 120)
          : 'Site Inspection Photo';
      const contextNote =
        typeof req.body?.contextNote === 'string' ? req.body.contextNote.trim().slice(0, 400) : '';
      const projectId = req.body?.projectId ? parsePositiveId(String(req.body.projectId)) : null;

      let base64Data = '';
      let mimeType = 'image/jpeg';
      let previewUrl = '';

      if (req.file) {
        base64Data = req.file.buffer.toString('base64');
        mimeType = req.file.mimetype;
        // Keep a compact data URL only for small files so DB records remain responsive
        if (req.file.size <= 1_800_000) {
          previewUrl = `data:${mimeType};base64,${base64Data}`;
        } else {
          previewUrl = '/src/assets/images/site_safety_inspection_1798015618446.jpg';
        }
      } else if (sampleFileName && Object.hasOwn(SAMPLE_IMAGES_ALLOWLIST, sampleFileName)) {
        const baseDir = path.resolve(__dirname, 'src', 'assets', 'images');
        const resolved = path.resolve(baseDir, sampleFileName);
        if (!resolved.startsWith(baseDir + path.sep) || !fs.existsSync(resolved)) {
          res.status(400).json({ error: 'Selected sample image is unavailable.' });
          return;
        }
        const buf = await fs.promises.readFile(resolved);
        base64Data = buf.toString('base64');
        mimeType = SAMPLE_IMAGES_ALLOWLIST[sampleFileName];
        previewUrl = `/src/assets/images/${sampleFileName}`;
      } else {
        res.status(400).json({ error: 'Please upload a JPEG, PNG, or WebP site photo (max 8 MB).' });
        return;
      }

      if (!hasGeminiKey()) {
        res.status(503).json({
          error:
            'GEMINI_API_KEY is not configured in server secrets. Add it in Settings > Secrets to run real AI image analysis.',
        });
        return;
      }

      const result = await analyzeConstructionImageWithGemini(base64Data, mimeType, contextNote);

      const [saved] = await db
        .insert(imageAnalyses)
        .values({
          projectId,
          userId: req.dbUser!.id,
          title,
          imagePreviewUrl: previewUrl,
          detectedObjects: result.detectedObjects,
          activities: result.activities,
          safetyConcerns: result.safetyConcerns,
          observations: result.observations,
          summary: result.summary,
          recommendations: result.recommendations,
          analysisMode: result.analysisMode,
        })
        .returning();

      res.status(201).json({ analysis: saved });
    } catch (err) {
      console.error('Image analysis failed:', err);
      const message = err instanceof Error ? err.message : 'Unable to analyze construction image.';
      res.status(500).json({ error: message });
    }
  },
);

// ---------------------------------------------------------------------------
// DOCUMENT INTELLIGENCE (PDF upload, extraction, chunking, embeddings, Q&A)
// ---------------------------------------------------------------------------
app.get('/api/documents', requireAuth, async (_req, res) => {
  try {
    await ensureSeededOnce();
    const rows = await db
      .select({
        id: uploadedDocuments.id,
        projectId: uploadedDocuments.projectId,
        fileName: uploadedDocuments.fileName,
        docType: uploadedDocuments.docType,
        fileSizeBytes: uploadedDocuments.fileSizeBytes,
        pageCount: uploadedDocuments.pageCount,
        summary: uploadedDocuments.summary,
        keyDetails: uploadedDocuments.keyDetails,
        analysisMode: uploadedDocuments.analysisMode,
        chunks: uploadedDocuments.chunks,
        createdAt: uploadedDocuments.createdAt,
      })
      .from(uploadedDocuments)
      .orderBy(desc(uploadedDocuments.createdAt))
      .limit(25);
    res.json({
      documents: rows.map((d) => ({
        ...d,
        chunkCount: Array.isArray(d.chunks) ? d.chunks.length : 0,
        chunks: undefined,
      })),
    });
  } catch (err) {
    console.error('GET documents failed:', err);
    res.status(500).json({ error: 'Failed to load documents.' });
  }
});

app.post(
  '/api/documents/upload',
  requireAuth,
  uploadPdf.single('file'),
  async (req: AuthRequest, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Please attach a PDF or plain text construction document.' });
        return;
      }

      const docType =
        typeof req.body?.docType === 'string' && req.body.docType.trim()
          ? req.body.docType.trim().slice(0, 40)
          : 'Report';
      const projectId = req.body?.projectId ? parsePositiveId(String(req.body.projectId)) : null;
      const fileName = req.file.originalname.replace(/[^\w.\- ]+/g, '_').slice(0, 140);

      let extractedText = '';
      let pageCount = 1;
      let pdfBase64: string | undefined;

      if (req.file.mimetype === 'application/pdf' || fileName.toLowerCase().endsWith('.pdf')) {
        pdfBase64 = req.file.buffer.toString('base64');
        try {
          const { extractText, getDocumentProxy } = await import('unpdf');
          const pdfProxy = await getDocumentProxy(new Uint8Array(req.file.buffer));
          pageCount = pdfProxy.numPages || 1;
          const result = await extractText(pdfProxy, { mergePages: true });
          extractedText = typeof result.text === 'string' ? result.text : String(result.text ?? '');
        } catch (pdfErr) {
          console.error('PDF text extraction warning (continuing with Gemini PDF input):', pdfErr);
          extractedText = '';
        }
      } else {
        extractedText = req.file.buffer.toString('utf-8');
      }

      const rawChunks = chunkDocumentText(extractedText);
      const chunksWithEmbeddings: Array<{ index: number; text: string; embedding?: number[] }> = [];
      for (let i = 0; i < rawChunks.length; i++) {
        // Compute embeddings for top 6 chunks to keep latency crisp
        const embedding = i < 6 ? await generateTextEmbedding(rawChunks[i]) : undefined;
        chunksWithEmbeddings.push({ index: i, text: rawChunks[i], embedding });
      }

      const summaryResult = await summarizeConstructionDocument(fileName, extractedText, pdfBase64);

      const [saved] = await db
        .insert(uploadedDocuments)
        .values({
          projectId,
          userId: req.dbUser!.id,
          fileName,
          docType,
          fileSizeBytes: req.file.size,
          pageCount,
          extractedText: extractedText.slice(0, 60000),
          chunks: chunksWithEmbeddings,
          summary: summaryResult.summary,
          keyDetails: summaryResult.keyDetails,
          analysisMode: summaryResult.analysisMode,
        })
        .returning();

      res.status(201).json({
        document: {
          ...saved,
          chunkCount: chunksWithEmbeddings.length,
          chunks: undefined,
        },
      });
    } catch (err) {
      console.error('Document upload failed:', err);
      const message = err instanceof Error ? err.message : 'Failed to process document.';
      res.status(500).json({ error: message });
    }
  },
);

app.post('/api/documents/analyze', requireAuth, async (req, res) => {
  try {
    const schema = z.object({
      documentId: z.coerce.number().int().positive(),
      question: z.string().trim().min(2).max(600),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please select a document and enter a question.' });
      return;
    }

    const [doc] = await db
      .select()
      .from(uploadedDocuments)
      .where(eq(uploadedDocuments.id, parsed.data.documentId))
      .limit(1);

    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    const result = await answerDocumentQuestion(doc.fileName, doc.chunks ?? [], parsed.data.question);
    res.json(result);
  } catch (err) {
    console.error('Document Q&A failed:', err);
    res.status(500).json({ error: 'Failed to query the selected document.' });
  }
});

// ---------------------------------------------------------------------------
// CONSTRUCTION AI ASSISTANT (CHATBOT)
// ---------------------------------------------------------------------------
app.get('/api/ai/chat/history', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(chatHistory)
      .where(eq(chatHistory.userId, req.dbUser!.id))
      .orderBy(chatHistory.createdAt)
      .limit(50);
    res.json({ messages: rows });
  } catch (err) {
    console.error('GET chat history failed:', err);
    res.status(500).json({ error: 'Failed to load chat history.' });
  }
});

app.post('/api/ai/chat', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({ message: z.string().trim().min(1).max(1200) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a question.' });
      return;
    }
    const question = parsed.data.message;

    await db.insert(chatHistory).values({
      userId: req.dbUser!.id,
      role: 'user',
      content: question,
      responseMode: 'user',
    });

    // Gather live workspace context for grounded answers
    const allProjects = await db.select().from(projects);
    const allMaterials = await db.select().from(materials);
    const allWorkers = await db.select().from(workers);
    const recentDocs = await db
      .select({ fileName: uploadedDocuments.fileName, summary: uploadedDocuments.summary })
      .from(uploadedDocuments)
      .orderBy(desc(uploadedDocuments.createdAt))
      .limit(3);

    const totalBudget = allProjects.reduce((s, p) => s + Number(p.totalBudget || 0), 0);
    const spentBudget = allProjects.reduce((s, p) => s + Number(p.spentBudget || 0), 0);
    const lowStock = allMaterials.filter((m) => m.availableQuantity <= m.reorderLevel);
    const delayed = allProjects.filter((p) => p.status === 'Delayed');

    const context = [
      `Portfolio Summary: ${allProjects.length} total projects (${allProjects.filter((p) => p.status === 'Ongoing').length} Ongoing, ${allProjects.filter((p) => p.status === 'Completed').length} Completed, ${delayed.length} Delayed).`,
      `Budget: Total ₹${totalBudget.toLocaleString('en-IN')} | Spent ₹${spentBudget.toLocaleString('en-IN')} (${totalBudget > 0 ? ((spentBudget / totalBudget) * 100).toFixed(1) : 0}% utilized) | Remaining ₹${(totalBudget - spentBudget).toLocaleString('en-IN')}.`,
      `Delayed Projects: ${delayed.map((p) => `${p.name} (${p.actualProgress}% vs ${p.plannedProgress}% plan)`).join('; ') || 'None'}.`,
      `Low-Stock Materials: ${lowStock.map((m) => `${m.name}: ${m.availableQuantity} ${m.unit} left (reorder ${m.reorderLevel})`).join('; ') || 'All materials healthy'}.`,
      `Labour Pool: ${allWorkers.length} workers total (${allWorkers.filter((w) => w.availabilityStatus !== 'On Leave').length} active/assigned).`,
      recentDocs.length > 0
        ? `Uploaded Docs: ${recentDocs.map((d) => `${d.fileName} — ${d.summary?.slice(0, 140)}`).join(' | ')}`
        : 'Uploaded Docs: None yet.',
    ].join('\n');

    const recentHistory = await db
      .select({ role: chatHistory.role, content: chatHistory.content })
      .from(chatHistory)
      .where(eq(chatHistory.userId, req.dbUser!.id))
      .orderBy(desc(chatHistory.createdAt))
      .limit(8);

    const aiReply = await runConstructionChatbot(question, context, recentHistory.reverse());

    const [savedReply] = await db
      .insert(chatHistory)
      .values({
        userId: req.dbUser!.id,
        role: 'assistant',
        content: aiReply.reply,
        responseMode: aiReply.mode,
      })
      .returning();

    res.json({ message: savedReply, mode: aiReply.mode });
  } catch (err) {
    console.error('Chat API failed:', err);
    const message = err instanceof Error ? err.message : 'Unable to reach Construction AI Assistant.';
    res.status(500).json({ error: message });
  }
});

app.delete('/api/ai/chat/history', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db.delete(chatHistory).where(eq(chatHistory.userId, req.dbUser!.id));
    res.json({ cleared: true });
  } catch (err) {
    console.error('Clear chat history failed:', err);
    res.status(500).json({ error: 'Failed to clear chat history.' });
  }
});

// ---------------------------------------------------------------------------
// PDF REPORT GENERATION
// ---------------------------------------------------------------------------
app.get('/api/reports', requireAuth, async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(generatedReports)
      .orderBy(desc(generatedReports.createdAt))
      .limit(20);
    res.json({ reports: rows });
  } catch (err) {
    console.error('GET reports failed:', err);
    res.status(500).json({ error: 'Failed to load report archive.' });
  }
});

app.post('/api/reports/generate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      projectId: z.coerce.number().int().positive(),
      reportTitle: z.string().trim().min(2).max(160).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please select a valid project for the report.' });
      return;
    }

    const [project] = await db
      .select()
      .from(projects)
      .where(eq(projects.id, parsed.data.projectId))
      .limit(1);

    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }

    const phases = await db
      .select()
      .from(projectProgress)
      .where(eq(projectProgress.projectId, project.id))
      .orderBy(projectProgress.id);
    const projMaterials = await db.select().from(materials).where(eq(materials.projectId, project.id));
    const fallbackMaterials =
      projMaterials.length > 0 ? projMaterials : await db.select().from(materials).limit(7);
    const projWorkers = await db
      .select()
      .from(workers)
      .where(eq(workers.assignedProjectId, project.id));
    const [latestDelay] = await db
      .select()
      .from(delayPredictions)
      .where(eq(delayPredictions.projectId, project.id))
      .orderBy(desc(delayPredictions.createdAt))
      .limit(1);

    const reportTitle = parsed.data.reportTitle || `${project.name} — Project Intelligence Report`;

    const aiRecs = [
      ...(latestDelay?.recommendations ?? []),
      ...fallbackMaterials
        .filter((m) => m.availableQuantity <= m.reorderLevel)
        .map((m) => `Reorder ${m.name}: currently ${m.availableQuantity} ${m.unit} (below threshold of ${m.reorderLevel}).`),
    ];

    const pdfBuffer = await buildProjectReportPdfBuffer({
      reportTitle,
      generatedBy: req.dbUser!.fullName,
      generatedAt: new Date(),
      project,
      progressLogs: phases,
      materials: fallbackMaterials,
      workers: projWorkers,
      latestDelay: latestDelay ?? null,
      aiRecommendations: aiRecs,
    });

    await db.insert(generatedReports).values({
      projectId: project.id,
      userId: req.dbUser!.id,
      reportTitle,
      reportType: 'Comprehensive Executive Report',
      summarySnapshot: {
        projectCode: project.projectCode,
        status: project.status,
        actualProgress: project.actualProgress,
        totalBudget: project.totalBudget,
      },
      generatedBy: req.dbUser!.fullName,
    });

    const safeFileName = `${project.projectCode.replace(/[^\w\-]+/g, '_')}_Report.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
    res.setHeader('Content-Length', String(pdfBuffer.length));
    res.send(pdfBuffer);
  } catch (err) {
    console.error('Report generation failed:', err);
    res.status(500).json({ error: 'Failed to generate PDF report.' });
  }
});

// Download a previously generated report by re-rendering latest snapshot
app.get('/api/reports/:id/download', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid report ID.' });
      return;
    }
    const [report] = await db
      .select()
      .from(generatedReports)
      .where(and(eq(generatedReports.id, id)))
      .limit(1);
    if (!report) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    const [project] = await db
      .select()
      .from(projects)
      .where(eq(projects.id, report.projectId))
      .limit(1);
    if (!project) {
      res.status(404).json({ error: 'Associated project no longer exists.' });
      return;
    }
    const phases = await db.select().from(projectProgress).where(eq(projectProgress.projectId, project.id));
    const mats = await db.select().from(materials).where(eq(materials.projectId, project.id));
    const wList = await db.select().from(workers).where(eq(workers.assignedProjectId, project.id));
    const [latestDelay] = await db
      .select()
      .from(delayPredictions)
      .where(eq(delayPredictions.projectId, project.id))
      .orderBy(desc(delayPredictions.createdAt))
      .limit(1);

    const pdfBuffer = await buildProjectReportPdfBuffer({
      reportTitle: report.reportTitle,
      generatedBy: report.generatedBy,
      generatedAt: report.createdAt,
      project,
      progressLogs: phases,
      materials: mats,
      workers: wList,
      latestDelay: latestDelay ?? null,
      aiRecommendations: latestDelay?.recommendations ?? [],
    });

    const safeFileName = `${project.projectCode.replace(/[^\w\-]+/g, '_')}_Report.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
    res.send(pdfBuffer);
  } catch (err) {
    console.error('Report re-download failed:', err);
    res.status(500).json({ error: 'Failed to download report.' });
  }
});

// ---------------------------------------------------------------------------
// VITE DEV MIDDLEWARE / STATIC PROD SERVING
// ---------------------------------------------------------------------------
async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Construction AI System server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
