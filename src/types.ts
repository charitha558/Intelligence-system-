// src/types.ts
export type ModuleId =
  | 'dashboard'
  | 'projects'
  | 'progress'
  | 'vision'
  | 'cost'
  | 'delay'
  | 'materials'
  | 'labour'
  | 'documents'
  | 'chatbot'
  | 'reports'
  | 'team';

export interface AppUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: 'admin' | 'project_manager';
  department: string;
  phone?: string | null;
  avatarUrl?: string | null;
}

export interface ProjectRecord {
  id: number;
  projectCode: string;
  name: string;
  location: string;
  buildingType: 'Commercial' | 'Residential' | 'Institutional' | 'Infrastructure' | 'Industrial';
  floors: number;
  areaSqft: number;
  startDate: string;
  expectedCompletionDate: string;
  totalBudget: number;
  spentBudget: number;
  managerName: string;
  status: 'Ongoing' | 'Completed' | 'Delayed';
  plannedProgress: number;
  actualProgress: number;
  description?: string | null;
  isDemo: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface PhaseProgress {
  id: number;
  projectId: number;
  phaseName: string;
  plannedPercent: number;
  actualPercent: number;
  status: 'Completed' | 'In Progress' | 'Pending' | 'Delayed';
  remarks?: string | null;
  updatedBy?: string | null;
  recordedAt?: string;
}

export interface MaterialRecord {
  id: number;
  projectId: number | null;
  name: string;
  category: string;
  unit: string;
  availableQuantity: number;
  usedQuantity: number;
  reorderLevel: number;
  unitPrice: number;
  supplier?: string | null;
  isDemo: boolean;
  updatedAt?: string;
}

export interface MaterialTransaction {
  id: number;
  materialId: number;
  transactionType: 'IN' | 'OUT';
  quantity: number;
  totalCost: number;
  notes?: string | null;
  createdBy?: string | null;
  createdAt: string;
}

export interface WorkerRecord {
  id: number;
  workerCode: string;
  fullName: string;
  category: string;
  phone?: string | null;
  dailyWage: number;
  assignedProjectId: number | null;
  availabilityStatus: 'Active' | 'On Leave' | 'Assigned';
  isDemo: boolean;
}

export interface AttendanceRecord {
  id: number;
  workerId: number;
  projectId: number | null;
  attendanceDate: string;
  status: 'Present' | 'Absent' | 'Half Day';
  hoursWorked: number;
}

export interface CostEstimationRecord {
  id: number;
  projectId: number | null;
  estimationTitle: string;
  areaSqft: number;
  floors: number;
  constructionType: string;
  cementQty: number;
  steelQty: number;
  sandQty: number;
  cementRate: number;
  steelRate: number;
  sandRate: number;
  labourCost: number;
  cementCost: number;
  steelCost: number;
  sandCost: number;
  otherExpenses: number;
  totalEstimatedCost: number;
  createdAt: string;
}

export interface DelayPredictionRecord {
  id: number;
  projectId: number | null;
  projectName: string;
  plannedDurationDays: number;
  elapsedDays: number;
  currentProgress: number;
  labourAvailability: number;
  materialAvailability: number;
  weatherCondition: string;
  complexity: string;
  riskLevel: 'Low' | 'Medium' | 'High';
  riskScore: number;
  factors: string[];
  recommendations: string[];
  modelType: string;
  createdAt: string;
}

export interface DocumentRecord {
  id: number;
  projectId: number | null;
  fileName: string;
  docType: string;
  fileSizeBytes: number;
  pageCount: number;
  summary: string;
  keyDetails: Record<string, string>;
  analysisMode: string;
  chunkCount: number;
  createdAt: string;
}

export interface ImageAnalysisRecord {
  id: number;
  projectId: number | null;
  title: string;
  imagePreviewUrl: string;
  detectedObjects: string[];
  activities: string[];
  safetyConcerns: string[];
  observations: string[];
  summary: string;
  recommendations: string[];
  analysisMode: string;
  createdAt: string;
}

export interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  responseMode: string;
  createdAt: string;
}

export interface ReportRecord {
  id: number;
  projectId: number;
  reportTitle: string;
  reportType: string;
  generatedBy: string;
  createdAt: string;
}

export interface DashboardPayload {
  stats: {
    totalProjects: number;
    ongoingProjects: number;
    completedProjects: number;
    delayedProjects: number;
    totalBudget: number;
    spentBudget: number;
    budgetUtilization: number;
    activeWorkers: number;
    totalWorkers: number;
    lowStockCount: number;
    hasDemoData: boolean;
  };
  statusDistribution: Array<{ name: string; value: number; color: string }>;
  budgetByType: Array<{ type: string; allocated: number; utilized: number; count: number }>;
  progressComparison: Array<{ code: string; name: string; planned: number; actual: number }>;
  recentProjects: ProjectRecord[];
  notifications: Array<{ id: string; title: string; detail: string; severity: 'warning' | 'info' | 'critical' }>;
  activities: Array<{ id: string; category: string; title: string; timestamp: string }>;
  lowStockMaterials: MaterialRecord[];
  aiConfigured: boolean;
}
