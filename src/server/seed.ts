// src/server/seed.ts
import { count, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  attendance,
  costEstimations,
  delayPredictions,
  imageAnalyses,
  materials,
  projectProgress,
  projects,
  uploadedDocuments,
  workers,
} from '../db/schema.ts';

/**
 * Seeds exactly 24 realistic Indian construction projects:
 * - 12 Ongoing, 8 Completed, 4 Delayed
 * - Total Budget = ₹55,000,000 (₹5.5 Crore)
 * - Spent Budget = ₹37,400,000 (₹3.74 Crore -> 68.0% utilization)
 * Idempotent: only runs when `projects` table is empty.
 */
export async function ensureDemoDataSeeded(): Promise<void> {
  const [{ value: existingCount }] = await db.select({ value: count() }).from(projects);
  if (existingCount > 0) return;

  console.log('Seeding academic demo dataset (24 projects, ₹5.5 Cr total budget, 68% utilization)...');

  const seedProjects = [
    // 12 Ongoing (total 31,500,000 | spent 20,200,000)
    { code: 'PRJ-101', name: 'Skyline Tech Tower A', loc: 'Hyderabad, TS', type: 'Commercial', floors: 14, area: 48000, start: '2026-01-15', end: '2027-06-30', total: 4200000, spent: 2800000, mgr: 'Rajesh Sharma', status: 'Ongoing', plan: 70, act: 68 },
    { code: 'PRJ-102', name: 'Greenfield Residency Block B', loc: 'Bengaluru, KA', type: 'Residential', floors: 9, area: 31500, start: '2026-02-01', end: '2027-04-15', total: 3100000, spent: 2100000, mgr: 'Ananya Nair', status: 'Ongoing', plan: 66, act: 64 },
    { code: 'PRJ-103', name: 'Metro Civic Center Annex', loc: 'Chennai, TN', type: 'Institutional', floors: 6, area: 24000, start: '2026-03-10', end: '2027-05-20', total: 2800000, spent: 1750000, mgr: 'Karthik Reddy', status: 'Ongoing', plan: 60, act: 58 },
    { code: 'PRJ-104', name: 'Harbor Logistics Park Phase 2', loc: 'Visakhapatnam, AP', type: 'Industrial', floors: 3, area: 54000, start: '2026-01-20', end: '2027-03-01', total: 2600000, spent: 1820000, mgr: 'Suresh Babu', status: 'Ongoing', plan: 72, act: 70 },
    { code: 'PRJ-105', name: 'Oakridge Medical Wing', loc: 'Pune, MH', type: 'Institutional', floors: 7, area: 27000, start: '2026-02-18', end: '2027-07-10', total: 3000000, spent: 1850000, mgr: 'Meera Kulkarni', status: 'Ongoing', plan: 59, act: 61 },
    { code: 'PRJ-106', name: 'Apex Business Boulevard', loc: 'Gurugram, HR', type: 'Commercial', floors: 11, area: 39000, start: '2026-04-01', end: '2027-09-30', total: 2900000, spent: 1700000, mgr: 'Vikram Malhotra', status: 'Ongoing', plan: 55, act: 53 },
    { code: 'PRJ-107', name: 'Riverfront Eco Villas', loc: 'Kochi, KL', type: 'Residential', floors: 4, area: 19500, start: '2026-03-25', end: '2027-02-28', total: 2100000, spent: 1380000, mgr: 'Divya Menon', status: 'Ongoing', plan: 64, act: 65 },
    { code: 'PRJ-108', name: 'Central University Science Lab', loc: 'Coimbatore, TN', type: 'Institutional', floors: 5, area: 21000, start: '2026-02-10', end: '2027-03-20', total: 2200000, spent: 1450000, mgr: 'Arjun Subramanian', status: 'Ongoing', plan: 67, act: 64 },
    { code: 'PRJ-109', name: 'Deccan Cold Storage Hub', loc: 'Nagpur, MH', type: 'Industrial', floors: 2, area: 32000, start: '2026-04-12', end: '2027-01-30', total: 2000000, spent: 1250000, mgr: 'Prakash Deshmukh', status: 'Ongoing', plan: 62, act: 60 },
    { code: 'PRJ-110', name: 'Crestview Retail Arcade', loc: 'Ahmedabad, GJ', type: 'Commercial', floors: 5, area: 26500, start: '2026-03-05', end: '2027-04-10', total: 2300000, spent: 1450000, mgr: 'Neha Patel', status: 'Ongoing', plan: 63, act: 61 },
    { code: 'PRJ-111', name: 'Sunrise Apartments North', loc: 'Vijayawada, AP', type: 'Residential', floors: 8, area: 28000, start: '2026-05-01', end: '2027-08-15', total: 2200000, spent: 1350000, mgr: 'Srinivas Rao', status: 'Ongoing', plan: 58, act: 56 },
    { code: 'PRJ-112', name: 'East Corridor Foot Overbridge', loc: 'Kolkata, WB', type: 'Infrastructure', floors: 2, area: 14500, start: '2026-04-20', end: '2027-02-15', total: 2100000, spent: 1300000, mgr: 'Subhash Ghosh', status: 'Ongoing', plan: 61, act: 59 },

    // 8 Completed (total 15,200,000 | spent 12,100,000)
    { code: 'PRJ-113', name: 'Horizon Corporate Plaza', loc: 'Hyderabad, TS', type: 'Commercial', floors: 8, area: 29000, start: '2024-06-01', end: '2026-01-15', total: 2400000, spent: 1920000, mgr: 'Rajesh Sharma', status: 'Completed', plan: 100, act: 100 },
    { code: 'PRJ-114', name: 'Lotus Community Library', loc: 'Mysuru, KA', type: 'Institutional', floors: 3, area: 12000, start: '2024-09-10', end: '2025-11-30', total: 1400000, spent: 1120000, mgr: 'Ananya Nair', status: 'Completed', plan: 100, act: 100 },
    { code: 'PRJ-115', name: 'Kaveri Diagnostic Clinic', loc: 'Tiruchirappalli, TN', type: 'Institutional', floors: 4, area: 15500, start: '2024-08-15', end: '2025-12-20', total: 1800000, spent: 1440000, mgr: 'Karthik Reddy', status: 'Completed', plan: 100, act: 100 },
    { code: 'PRJ-116', name: 'Vanguard Warehouse Unit 4', loc: 'Noida, UP', type: 'Industrial', floors: 2, area: 38000, start: '2024-05-01', end: '2025-10-15', total: 2100000, spent: 1680000, mgr: 'Vikram Malhotra', status: 'Completed', plan: 100, act: 100 },
    { code: 'PRJ-117', name: 'Palm Grove Townhomes', loc: 'Surat, GJ', type: 'Residential', floors: 4, area: 18500, start: '2024-07-01', end: '2026-02-01', total: 1900000, spent: 1520000, mgr: 'Neha Patel', status: 'Completed', plan: 100, act: 100 },
    { code: 'PRJ-118', name: 'Western Bypass Culvert Set', loc: 'Indore, MP', type: 'Infrastructure', floors: 1, area: 9500, start: '2025-01-10', end: '2026-03-05', total: 1600000, spent: 1280000, mgr: 'Prakash Deshmukh', status: 'Completed', plan: 100, act: 100 },
    { code: 'PRJ-119', name: 'Silver Oak Hostel Block', loc: 'Warangal, TS', type: 'Residential', floors: 5, area: 21000, start: '2024-10-01', end: '2026-04-20', total: 2000000, spent: 1580000, mgr: 'Srinivas Rao', status: 'Completed', plan: 100, act: 100 },
    { code: 'PRJ-120', name: 'TechPark Innovation Hub', loc: 'Jaipur, RJ', type: 'Commercial', floors: 6, area: 23000, start: '2024-11-12', end: '2026-05-10', total: 2000000, spent: 1560000, mgr: 'Meera Kulkarni', status: 'Completed', plan: 100, act: 100 },

    // 4 Delayed (total 8,300,000 | spent 5,100,000)
    { code: 'PRJ-121', name: 'Bayview Flyover Extension', loc: 'Mumbai, MH', type: 'Infrastructure', floors: 2, area: 41000, start: '2025-08-01', end: '2026-11-30', total: 2500000, spent: 1600000, mgr: 'Vikram Malhotra', status: 'Delayed', plan: 84, act: 56 },
    { code: 'PRJ-122', name: 'Heritage Convention Hall', loc: 'Lucknow, UP', type: 'Institutional', floors: 4, area: 26000, start: '2025-09-15', end: '2026-12-20', total: 2100000, spent: 1300000, mgr: 'Subhash Ghosh', status: 'Delayed', plan: 78, act: 51 },
    { code: 'PRJ-123', name: 'Emerald Heights Phase 3', loc: 'Kochi, KL', type: 'Residential', floors: 10, area: 33500, start: '2025-07-10', end: '2027-01-15', total: 1900000, spent: 1150000, mgr: 'Divya Menon', status: 'Delayed', plan: 80, act: 54 },
    { code: 'PRJ-124', name: 'Smart Grid Substation B', loc: 'Bhubaneswar, OD', type: 'Infrastructure', floors: 2, area: 16000, start: '2025-10-01', end: '2026-11-15', total: 1800000, spent: 1050000, mgr: 'Suresh Babu', status: 'Delayed', plan: 76, act: 49 },
  ];
  // Check sums:
  // Total = 31.5 + 15.2 + 8.3 = 55.0M = ₹5.5 Crore exact!
  // Spent = 20.2 + 12.1 + 5.1 = 37.4M = ₹3.74 Crore = 68.0% utilization exact!

  const insertedProjects = await db
    .insert(projects)
    .values(
      seedProjects.map((p) => ({
        projectCode: p.code,
        name: p.name,
        location: p.loc,
        buildingType: p.type,
        floors: p.floors,
        areaSqft: p.area,
        startDate: p.start,
        expectedCompletionDate: p.end,
        totalBudget: p.total,
        spentBudget: p.spent,
        managerName: p.mgr,
        status: p.status,
        plannedProgress: p.plan,
        actualProgress: p.act,
        description: `${p.type} construction project (${p.floors} floors, ${p.area.toLocaleString('en-IN')} sq.ft) located in ${p.loc}. Seeded academic demo record.`,
        isDemo: true,
      })),
    )
    .returning();

  const prj1 = insertedProjects[0];
  const prj2 = insertedProjects[1];
  const prj3 = insertedProjects[2];
  const prjDelayed = insertedProjects.find((p) => p.projectCode === 'PRJ-121') ?? insertedProjects[0];

  // Seed phase progress logs for first few projects
  const phaseTemplate = [
    { name: 'Site Excavation & Grading', plan: 100, act: 100, status: 'Completed' },
    { name: 'Foundation & Footings', plan: 100, act: 100, status: 'Completed' },
    { name: 'RCC Superstructure Columns', plan: 85, act: 80, status: 'In Progress' },
    { name: 'Slab Casting & Curing', plan: 65, act: 58, status: 'In Progress' },
    { name: 'Brickwork & Plastering', plan: 30, act: 18, status: 'Pending' },
    { name: 'MEP & Finishing Works', plan: 10, act: 0, status: 'Pending' },
  ];

  await db.insert(projectProgress).values([
    ...phaseTemplate.map((ph) => ({
      projectId: prj1.id,
      phaseName: ph.name,
      plannedPercent: ph.plan,
      actualPercent: ph.act,
      status: ph.status,
      remarks: 'Tracked during weekly site review (demo data).',
      updatedBy: 'Rajesh Sharma',
    })),
    ...phaseTemplate.slice(0, 4).map((ph, i) => ({
      projectId: prjDelayed.id,
      phaseName: ph.name,
      plannedPercent: ph.plan,
      actualPercent: i < 2 ? 100 : Math.max(25, ph.act - 28),
      status: i < 2 ? 'Completed' : 'Delayed',
      remarks: i >= 2 ? 'Monsoon waterlogging and rebar supply lag.' : 'Completed on schedule.',
      updatedBy: 'Vikram Malhotra',
    })),
  ]);

  // Seed Materials (7 core types required by prompt)
  await db.insert(materials).values([
    { projectId: prj1.id, name: 'Cement', category: 'Binding', unit: 'Bags', availableQuantity: 420, usedQuantity: 1180, reorderLevel: 500, unitPrice: 395, supplier: 'UltraTech Regional Depot', isDemo: true },
    { projectId: prj1.id, name: 'Steel', category: 'Reinforcement', unit: 'Tons', availableQuantity: 18, usedQuantity: 44, reorderLevel: 20, unitPrice: 64500, supplier: 'Tata Tiscon Steel Hub', isDemo: true },
    { projectId: prj2.id, name: 'Sand', category: 'Aggregate', unit: 'Cu.Ft', availableQuantity: 1850, usedQuantity: 3200, reorderLevel: 600, unitPrice: 58, supplier: 'Godavari M-Sand Co.', isDemo: true },
    { projectId: prj2.id, name: 'Bricks', category: 'Masonry', unit: 'Units', availableQuantity: 12400, usedQuantity: 28000, reorderLevel: 15000, unitPrice: 9.5, supplier: 'Deccan FlyAsh Bricks', isDemo: true },
    { projectId: prj3.id, name: 'Gravel', category: 'Aggregate', unit: 'Cu.Ft', availableQuantity: 2100, usedQuantity: 1950, reorderLevel: 700, unitPrice: 46, supplier: 'Southern Quarry Exports', isDemo: true },
    { projectId: prj3.id, name: 'Paint', category: 'Finishing', unit: 'Liters', availableQuantity: 640, usedQuantity: 280, reorderLevel: 200, unitPrice: 310, supplier: 'Asian Paints Industrial', isDemo: true },
    { projectId: prj1.id, name: 'Tiles', category: 'Finishing', unit: 'Sq.Ft', availableQuantity: 4800, usedQuantity: 1400, reorderLevel: 1200, unitPrice: 72, supplier: 'Kajaria Commercial Supply', isDemo: true },
  ]);

  // Seed Workers
  const seededWorkers = await db
    .insert(workers)
    .values([
      { workerCode: 'WRK-01', fullName: 'Ramesh Kumar', category: 'Mason', phone: '9848011201', dailyWage: 850, assignedProjectId: prj1.id, availabilityStatus: 'Assigned', isDemo: true },
      { workerCode: 'WRK-02', fullName: 'Venkatesh Rao', category: 'Bar Bender', phone: '9848011202', dailyWage: 900, assignedProjectId: prj1.id, availabilityStatus: 'Assigned', isDemo: true },
      { workerCode: 'WRK-03', fullName: 'Mahesh Yadav', category: 'Carpenter', phone: '9848011203', dailyWage: 880, assignedProjectId: prj2.id, availabilityStatus: 'Assigned', isDemo: true },
      { workerCode: 'WRK-04', fullName: 'Imran Khan', category: 'Electrician', phone: '9848011204', dailyWage: 950, assignedProjectId: prj2.id, availabilityStatus: 'Assigned', isDemo: true },
      { workerCode: 'WRK-05', fullName: 'Senthil Murugan', category: 'Plumber', phone: '9848011205', dailyWage: 870, assignedProjectId: prj3.id, availabilityStatus: 'Assigned', isDemo: true },
      { workerCode: 'WRK-06', fullName: 'Ganesh Patil', category: 'Operator', phone: '9848011206', dailyWage: 1100, assignedProjectId: prjDelayed.id, availabilityStatus: 'Assigned', isDemo: true },
      { workerCode: 'WRK-07', fullName: 'Lakshmi Devi', category: 'Helper', phone: '9848011207', dailyWage: 550, assignedProjectId: prj1.id, availabilityStatus: 'Assigned', isDemo: true },
      { workerCode: 'WRK-08', fullName: 'Deepak Verma', category: 'Mason', phone: '9848011208', dailyWage: 850, assignedProjectId: prj3.id, availabilityStatus: 'On Leave', isDemo: true },
      { workerCode: 'WRK-09', fullName: 'Kiran Naik', category: 'Helper', phone: '9848011209', dailyWage: 550, assignedProjectId: prj2.id, availabilityStatus: 'Assigned', isDemo: true },
      { workerCode: 'WRK-10', fullName: 'Abdul Rahman', category: 'Bar Bender', phone: '9848011210', dailyWage: 900, assignedProjectId: prjDelayed.id, availabilityStatus: 'Active', isDemo: true },
    ])
    .returning();

  const today = new Date().toISOString().slice(0, 10);
  await db.insert(attendance).values(
    seededWorkers.map((w, idx) => ({
      workerId: w.id,
      projectId: w.assignedProjectId,
      attendanceDate: today,
      status: idx === 7 ? 'Absent' : idx === 5 ? 'Half Day' : 'Present',
      hoursWorked: idx === 7 ? 0 : idx === 5 ? 4 : 8,
    })),
  );

  // Seed Cost Estimation sample
  await db.insert(costEstimations).values({
    projectId: prj1.id,
    estimationTitle: 'Skyline Tower Podium Estimate (Demo)',
    areaSqft: 12000,
    floors: 3,
    constructionType: 'Commercial',
    cementQty: 4800,
    steelQty: 42,
    sandQty: 14500,
    cementRate: 395,
    steelRate: 64500,
    sandRate: 58,
    labourCost: 3600000,
    cementCost: 1896000,
    steelCost: 2709000,
    sandCost: 841000,
    otherExpenses: 1356900,
    totalEstimatedCost: 10402900,
  });

  // Seed Delay Prediction sample
  await db.insert(delayPredictions).values([
    {
      projectId: prjDelayed.id,
      projectName: prjDelayed.name,
      plannedDurationDays: 480,
      elapsedDays: 390,
      currentProgress: 56,
      labourAvailability: 62,
      materialAvailability: 58,
      weatherCondition: 'Monsoon',
      complexity: 'High',
      riskLevel: 'High',
      riskScore: 78,
      factors: [
        'Progress lags elapsed timeline by 25+ percentage points',
        'Labour availability below 70% threshold',
        'Material stock constraints detected',
        'Monsoon weather disruption factor active',
      ],
      recommendations: [
        'Mobilize backup bar bending and masonry crew for double-shift recovery',
        'Expedite steel and cement replenishment orders with alternate vendors',
        'Install dewatering pumps and temporary tarpaulin curing covers',
      ],
      modelType: 'rule-based-demo',
    },
    {
      projectId: prj1.id,
      projectName: prj1.name,
      plannedDurationDays: 530,
      elapsedDays: 360,
      currentProgress: 68,
      labourAvailability: 88,
      materialAvailability: 82,
      weatherCondition: 'Clear',
      complexity: 'Medium',
      riskLevel: 'Low',
      riskScore: 22,
      factors: ['Schedule is tracking within 2 percentage points of plan'],
      recommendations: ['Maintain current material reorder cadence for Cement and Steel'],
      modelType: 'rule-based-demo',
    },
  ]);

  // Seed one sample uploaded document with chunks
  await db.insert(uploadedDocuments).values({
    projectId: prj1.id,
    fileName: 'Skyline_Tower_BoQ_Summary_Demo.pdf',
    docType: 'Report',
    fileSizeBytes: 184320,
    pageCount: 4,
    extractedText:
      'Project: Skyline Tech Tower A (PRJ-101), Hyderabad. Structural specification: M30 grade ready-mix concrete, Fe550D TMT reinforcement steel. Estimated cement requirement: 4,800 bags for superstructure podium. Current phase: RCC superstructure column casting at Floor 9. Safety compliance note: Ensure full perimeter guardrails and PPE harness checks prior to slab pours.',
    chunks: [
      {
        index: 0,
        text: 'Project: Skyline Tech Tower A (PRJ-101), Hyderabad. Structural specification: M30 grade ready-mix concrete, Fe550D TMT reinforcement steel.',
      },
      {
        index: 1,
        text: 'Estimated cement requirement: 4,800 bags for superstructure podium. Current phase: RCC superstructure column casting at Floor 9. Ensure full perimeter guardrails and PPE harness checks prior to slab pours.',
      },
    ],
    summary:
      'Demo sample BoQ report outlining structural concrete grades (M30), reinforcement specs (Fe550D), cement requirements (4,800 bags), and perimeter guardrail safety reminders for Skyline Tech Tower A.',
    keyDetails: {
      'Project / Site': 'Skyline Tech Tower A (PRJ-101)',
      'Document Date': today,
      'Value / Amount': 'INR 42,00,000',
      'Contractor / Party': 'Demo Structural Consultants',
      'Key Action Items': 'Maintain Fe550D steel inventory & perimeter safety rails',
    },
    analysisMode: 'demo',
  });

  // Seed one sample image analysis reference so history isn't empty
  await db.insert(imageAnalyses).values({
    projectId: prj1.id,
    title: 'Slab Deck Inspection Sample (Demo)',
    imagePreviewUrl: '/src/assets/images/site_safety_inspection_1798015618446.jpg',
    detectedObjects: ['Steel rebar grid', 'Engineers with hard hats', 'High-visibility vests', 'Perimeter guardrails', 'Structural blueprint table'],
    activities: ['Slab reinforcement layout inspection', 'Blueprint review on active deck'],
    safetyConcerns: ['Verify full-body harness tie-off points near elevated deck edge during formwork hoisting'],
    observations: ['Rebar mesh appears aligned with visible perimeter netting in place.'],
    summary: 'Seeded demo inspection snapshot illustrating an active high-rise concrete deck blueprint review. Upload any real site image to run live Gemini Vision analysis.',
    recommendations: ['Confirm rebar cover block spacing prior to concrete pour', 'Keep access walkways clear of loose tie wire'],
    analysisMode: 'demo',
  });

  console.log('Seed complete.');
}

export async function getProjectByCode(code: string) {
  const [p] = await db.select().from(projects).where(eq(projects.projectCode, code)).limit(1);
  return p;
}
