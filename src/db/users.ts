import { db } from './index.ts';
import { users } from './schema.ts';
import { eq } from 'drizzle-orm';

export interface UserRecord {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  role: string;
  photoUrl: string | null;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string | null,
  photoUrl?: string | null
): Promise<UserRecord> {
  try {
    // If user table is empty, first user is automatically 'admin'
    const allUsers = await db.select().from(users).limit(1);
    const initialRole = allUsers.length === 0 ? 'admin' : 'user';

    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName || email.split('@')[0],
        photoUrl: photoUrl || null,
        role: initialRole,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName: displayName || undefined,
          photoUrl: photoUrl || undefined,
          updatedAt: new Date(),
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Error in getOrCreateUser:', error);
    // Fallback: query user
    const existing = await db.select().from(users).where(eq(users.uid, uid));
    if (existing.length > 0) return existing[0];
    throw new Error('Falha ao registrar ou buscar usuário no banco de dados', { cause: error });
  }
}

export async function getAllUsers() {
  try {
    return await db.select().from(users);
  } catch (error) {
    console.error('Database query failed for users:', error);
    throw new Error('Falha ao listar usuários', { cause: error });
  }
}

export async function updateUserRole(id: number, role: 'admin' | 'user') {
  try {
    return await db
      .update(users)
      .set({ role, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();
  } catch (error) {
    console.error('Database update failed for user role:', error);
    throw new Error('Falha ao atualizar permissões do usuário', { cause: error });
  }
}
