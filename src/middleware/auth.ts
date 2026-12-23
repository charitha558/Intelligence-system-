// src/middleware/auth.ts
import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

export interface DbUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: string;
  department: string;
  phone: string | null;
  avatarUrl: string | null;
  isActive: boolean;
}

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  dbUser?: DbUser;
}

export const INITIAL_ADMIN_EMAIL = 'mattacharitha926@gmail.com';

export async function upsertAuthUser(decoded: DecodedIdToken): Promise<DbUser> {
  const email = (decoded.email ?? '').toLowerCase();
  const displayName = decoded.name || email.split('@')[0] || 'Site Manager';
  const defaultRole = email === INITIAL_ADMIN_EMAIL.toLowerCase() ? 'admin' : 'project_manager';

  const existing = await db.select().from(users).where(eq(users.uid, decoded.uid)).limit(1);
  if (existing.length > 0) {
    const [updated] = await db
      .update(users)
      .set({
        email: email || existing[0].email,
        avatarUrl: decoded.picture || existing[0].avatarUrl,
        updatedAt: new Date(),
      })
      .where(eq(users.uid, decoded.uid))
      .returning();
    return updated;
  }

  const [created] = await db
    .insert(users)
    .values({
      uid: decoded.uid,
      email,
      fullName: displayName,
      role: defaultRole,
      department: defaultRole === 'admin' ? 'Executive Operations' : 'Civil Engineering',
      avatarUrl: decoded.picture || '',
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: {
        email,
        updatedAt: new Date(),
      },
    })
    .returning();

  return created;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    req.dbUser = await upsertAuthUser(decoded);
    next();
  } catch (error) {
    console.error('Auth verification failed:', error);
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
};

export const requireAdmin = (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): void => {
  if (!req.dbUser || req.dbUser.role !== 'admin') {
    res.status(403).json({ error: 'Administrator permission is required for this action.' });
    return;
  }
  next();
};
