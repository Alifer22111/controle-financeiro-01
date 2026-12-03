import React, { useState, useEffect } from 'react';
import { AuditLogItem } from '../../types/index.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import {
  Users as UsersIcon,
  Shield,
  ShieldAlert,
  Clock,
  History,
  CheckCircle,
  RefreshCw,
  UserCheck,
} from 'lucide-react';

export const UsersView: React.FC = () => {
  const { token, isAdmin, user: currentUser } = useAuth();
  const [usersList, setUsersList] = useState<any[]>([]);
  const [auditList, setAuditList] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      const headers = { Authorization: `Bearer ${token}` };
      const [uRes, aRes] = await Promise.all([
        fetch('/api/users', { headers }),
        fetch('/api/audit-logs', { headers }),
      ]);
      if (uRes.ok) setUsersList(await uRes.json());
      if (aRes.ok) setAuditList(await aRes.json());
    } catch (err) {
      console.error('Failed to load users/audit:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [token]);

  const handleToggleRole = async (userId: number, currentRole: string) => {
    if (!isAdmin) return;
    const newRole = currentRole === 'admin' ? 'user' : 'admin';
    try {
      setUpdatingId(userId);
      const res = await fetch(`/api/users/${userId}/role`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: newRole }),
      });
      if (res.ok) {
        await fetchData();
      }
    } catch (err) {
      alert('Erro ao atualizar papel do usuário.');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Title */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-sky-500/10 text-sky-600">
            <UsersIcon className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Gestão de Usuários & Histórico de Auditoria
            </h2>
            <p className="text-xs text-slate-500">
              Controle de perfis (Administrador / Usuário) e registro completo de alterações
            </p>
          </div>
        </div>

        <button
          onClick={fetchData}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Atualizar</span>
        </button>
      </div>

      {/* Users List Table */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Usuários Cadastrados no Sistema
          </h3>
          <p className="text-xs text-slate-500">
            Administradores possuem permissão irrestrita para gerenciar lançamentos, backups e configurações.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 uppercase text-[10px] text-slate-400">
              <tr>
                <th className="py-2.5 px-4">Usuário</th>
                <th className="py-2.5 px-4">E-mail</th>
                <th className="py-2.5 px-4">Perfil Atual</th>
                <th className="py-2.5 px-4">Data de Cadastro</th>
                <th className="py-2.5 px-4 text-center">Permissões</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {usersList.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-400">
                    Nenhum usuário listado.
                  </td>
                </tr>
              ) : (
                usersList.map((u) => {
                  const isCurrent = currentUser?.uid === u.uid;
                  return (
                    <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center font-bold text-[11px]">
                            {u.displayName?.[0]?.toUpperCase() || u.email?.[0]?.toUpperCase()}
                          </div>
                          <span>{u.displayName || u.email.split('@')[0]}</span>
                          {isCurrent && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-bold">
                              Você
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{u.email}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            u.role === 'admin'
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 border border-emerald-500/30'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <Shield className="w-3 h-3" />
                          <span>{u.role === 'admin' ? 'Administrador' : 'Usuário Padrão'}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-500">
                        {u.createdAt ? new Date(u.createdAt).toLocaleDateString('pt-BR') : '—'}
                      </td>
                      <td className="py-3 px-4 text-center">
                        {isAdmin && !isCurrent ? (
                          <button
                            onClick={() => handleToggleRole(u.id, u.role)}
                            disabled={updatingId === u.id}
                            className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                          >
                            {u.role === 'admin' ? 'Mudar para Usuário' : 'Promover a Administrador'}
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-slate-500" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Histórico de Alterações & Auditoria (Últimos 100 Registros)
            </h3>
          </div>
        </div>

        <div className="overflow-x-auto max-h-80">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 sticky top-0 uppercase text-[10px] text-slate-400">
              <tr>
                <th className="py-2.5 px-4">Data e Hora</th>
                <th className="py-2.5 px-4">Ação</th>
                <th className="py-2.5 px-4">Usuário Responsável</th>
                <th className="py-2.5 px-4">Detalhes da Alteração</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {auditList.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-slate-400">
                    Nenhum log registrado até o momento.
                  </td>
                </tr>
              ) : (
                auditList.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString('pt-BR')}
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="px-2 py-0.5 rounded-md font-mono text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {log.action}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {log.userEmail || 'Sistema'}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white">
                      {log.details}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
