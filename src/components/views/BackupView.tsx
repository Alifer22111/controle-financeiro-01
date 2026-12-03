import React, { useState, useEffect } from 'react';
import { SystemBackupItem } from '../../types/index.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useFinance } from '../../context/FinanceContext.tsx';
import {
  Database,
  Download,
  RotateCcw,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Plus,
  RefreshCw,
  Clock,
  FileCode,
} from 'lucide-react';

export const BackupView: React.FC = () => {
  const { token, isAdmin } = useAuth();
  const { reloadAll, transactions } = useFinance();
  const [backups, setBackups] = useState<SystemBackupItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [selectedBackupForRestore, setSelectedBackupForRestore] = useState<SystemBackupItem | null>(null);
  const [confirmText, setConfirmText] = useState('');
  const [restoring, setRestoring] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fetchBackups = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/backups', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setBackups(await res.json());
      }
    } catch (err) {
      console.error('Failed to load backups:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBackups();
  }, [token]);

  const handleCreateBackup = async () => {
    try {
      setCreating(true);
      setStatusMsg(null);
      const res = await fetch('/api/backups', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      });
      if (res.ok) {
        const created = await res.json();
        setStatusMsg({
          type: 'success',
          text: `Backup criado com sucesso: ${created.filename} (${created.recordCount} registros)`,
        });
        await fetchBackups();

        // Trigger automatic browser download of the backup file
        if (created.dataJson) {
          const blob = new Blob([created.dataJson], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = created.filename;
          a.click();
          URL.revokeObjectURL(url);
        }
      } else {
        const err = await res.json();
        setStatusMsg({ type: 'error', text: err.error || 'Erro ao gerar backup.' });
      }
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Erro de comunicação.' });
    } finally {
      setCreating(false);
    }
  };

  const handleDownloadBackup = async (b: SystemBackupItem) => {
    try {
      const res = await fetch(`/api/backups/${b.id}/download`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = b.filename;
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch {
      alert('Erro ao baixar arquivo de backup');
    }
  };

  const handleConfirmRestore = async () => {
    if (!selectedBackupForRestore || confirmText !== 'RESTAURAR') return;
    try {
      setRestoring(true);
      const res = await fetch('/api/backups/restore', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ backupId: selectedBackupForRestore.id }),
      });
      if (res.ok) {
        const data = await res.json();
        setStatusMsg({
          type: 'success',
          text: `Banco de dados restaurado com sucesso! (${data.restoredCount} registros recuperados)`,
        });
        setSelectedBackupForRestore(null);
        setConfirmText('');
        await reloadAll();
      } else {
        const err = await res.json();
        setStatusMsg({ type: 'error', text: err.error || 'Falha na restauração do backup' });
      }
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Erro ao restaurar backup' });
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Title & Action */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600">
            <Database className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Sistema de Backup e Integridade
            </h2>
            <p className="text-xs text-slate-500">
              Cópias de segurança instantâneas, integridade com hash criptográfico SHA-256 e restauração protegida
            </p>
          </div>
        </div>

        <button
          onClick={handleCreateBackup}
          disabled={creating || !isAdmin}
          title={!isAdmin ? 'Requer perfil de Administrador' : 'Gerar novo backup agora'}
          className="flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-xs transition disabled:opacity-50"
        >
          {creating ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>Gerando Backup...</span>
            </>
          ) : (
            <>
              <Plus className="w-4 h-4" />
              <span>Criar Novo Backup</span>
            </>
          )}
        </button>
      </div>

      {statusMsg && (
        <div
          className={`p-4 rounded-2xl border flex items-center gap-3 text-xs ${
            statusMsg.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'
          }`}
        >
          {statusMsg.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
          ) : (
            <AlertTriangle className="w-5 h-5 shrink-0 text-rose-600" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* Security notice */}
      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 space-y-1">
        <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-emerald-500" />
          <span>Políticas de Segurança e Retenção</span>
        </div>
        <p>
          Cada arquivo de backup armazena o estado completo de lançamentos, categorias, metas e configurações. A integridade de cada pacote é assegurada por um checksum SHA-256 verificado antes de qualquer procedimento de restauração.
        </p>
      </div>

      {/* Backup History Table */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Histórico de Backups Disponíveis
          </h3>
          <button
            onClick={fetchBackups}
            className="text-xs text-slate-500 hover:text-slate-800 flex items-center gap-1"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 uppercase text-[10px] text-slate-400">
              <tr>
                <th className="py-2.5 px-4">Arquivo</th>
                <th className="py-2.5 px-4">Tipo</th>
                <th className="py-2.5 px-4">Data e Horário</th>
                <th className="py-2.5 px-4">Autor</th>
                <th className="py-2.5 px-4">Registros</th>
                <th className="py-2.5 px-4">Checksum SHA-256</th>
                <th className="py-2.5 px-4 text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {backups.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Nenhum backup gerado ainda. Clique em "Criar Novo Backup" para salvar a primeira cópia.
                  </td>
                </tr>
              ) : (
                backups.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-mono text-[11px] font-semibold text-slate-900 dark:text-white">
                      {b.filename}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {b.type}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                      {new Date(b.createdAt).toLocaleString('pt-BR')}
                    </td>
                    <td className="py-3 px-4 text-slate-500">{b.createdBy || 'Sistema'}</td>
                    <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                      {b.recordCount} lançamentos
                    </td>
                    <td className="py-3 px-4 font-mono text-[10px] text-slate-400">
                      {b.checksum ? `${b.checksum.slice(0, 14)}...` : '—'}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => handleDownloadBackup(b)}
                          title="Baixar Arquivo JSON"
                          className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download</span>
                        </button>
                        {isAdmin && (
                          <button
                            onClick={() => {
                              setSelectedBackupForRestore(b);
                              setConfirmText('');
                            }}
                            title="Restaurar Banco de Dados a partir deste backup"
                            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 font-semibold hover:bg-rose-100"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Restaurar</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Restore Confirmation Modal */}
      {selectedBackupForRestore && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-2.5 rounded-xl bg-rose-100 dark:bg-rose-950">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Restaurar Banco de Dados
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedBackupForRestore.filename} ({selectedBackupForRestore.recordCount} registros)
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 space-y-1">
              <p className="font-bold">Atenção: Ação Crítica com Sobrescrita de Dados!</p>
              <p>
                A restauração substituirá os lançamentos financeiros atuais pelos registros contidos neste backup ({new Date(selectedBackupForRestore.createdAt).toLocaleString('pt-BR')}).
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Para confirmar a autorização administrativa, digite <strong>RESTAURAR</strong> abaixo:
              </label>
              <input
                type="text"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder="RESTAURAR"
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedBackupForRestore(null)}
                disabled={restoring}
                className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmRestore}
                disabled={confirmText !== 'RESTAURAR' || restoring}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-rose-600 hover:bg-rose-500 text-white shadow-xs disabled:opacity-50"
              >
                {restoring ? 'Restaurando...' : 'Confirmar Restauração'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
