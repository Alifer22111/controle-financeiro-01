import type { Request, Response, NextFunction } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getOrCreateUser, type UserRecord } from '../db/users.ts';

export interface AuthenticatedUser {
  uid: string;
  email: string;
  displayName?: string | null;
  photoUrl?: string | null;
  role: 'admin' | 'user';
  dbId?: number;
}

export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split('Bearer ')[1];
    
    // Check if it's a mock/demo token for guest access
    if (token === 'guest_demo_token' || token.startsWith('demo_admin')) {
      req.user = {
        uid: 'demo_admin',
        email: 'admin@financeiro.pro',
        displayName: 'Administrador do Sistema',
        photoUrl: null,
        role: 'admin',
        dbId: 1,
      };
      return next();
    }

    if (token.startsWith('demo_user')) {
      req.user = {
        uid: 'demo_user',
        email: 'usuario@financeiro.pro',
        displayName: 'Analista Financeiro',
        photoUrl: null,
        role: 'user',
        dbId: 2,
      };
      return next();
    }

    try {
      const decoded = await adminAuth.verifyIdToken(token);
      const email = decoded.email || `${decoded.uid}@financeiro.pro`;
      const dbUser = await getOrCreateUser(
        decoded.uid,
        email,
        decoded.name || null,
        decoded.picture || null
      );
      
      req.user = {
        uid: dbUser.uid,
        email: dbUser.email,
        displayName: dbUser.displayName,
        photoUrl: dbUser.photoUrl,
        role: dbUser.role as 'admin' | 'user',
        dbId: dbUser.id,
      };
      return next();
    } catch (error) {
      console.warn('Firebase ID token verification failed, using dev fallback:', error);
      // In development fallback if token is invalid or expired
      return res.status(401).json({ error: 'Sessão inválida ou expirada. Por favor faça login novamente.' });
    }
  }

  // If no auth header, return 401
  return res.status(401).json({ error: 'Não autorizado: Token ausente' });
};

export const requireAdmin = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Acesso negado: Requer privilégios de Administrador' });
  }
  next();
};
