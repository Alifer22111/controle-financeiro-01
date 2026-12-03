import React, { useState } from 'react';
import { useFinance } from '../../context/FinanceContext.tsx';
import { formatCurrencyBRL, parseCurrencyInput } from '../../utils/financialCalculations.ts';
import {
  UploadCloud,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ArrowRight,
  Database,
  RefreshCw,
  HelpCircle,
} from 'lucide-react';
import * as XLSX from 'xlsx';

export const SpreadsheetImportView: React.FC = () => {
  const { transactions, importTransactionsList } = useFinance();
  const [file, setFile] = useState<File | null>(null);
  const [rawRows, setRawRows] = useState<any[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [step, setStep] = useState<'upload' | 'mapping' | 'preview' | 'completed'>('upload');

  // Column Mappings
  const [mapping, setMapping] = useState<{
    dateCol: string;
    descCol: string;
    amountCol: string;
    typeCol: string;
    statusCol: string;
    categoryCol: string;
    clientCol: string;
    methodCol: string;
  }>({
    dateCol: '',
    descCol: '',
    amountCol: '',
    typeCol: '',
    statusCol: '',
    categoryCol: '',
    clientCol: '',
    methodCol: '',
  });

  const [processedItems, setProcessedItems] = useState<any[]>([]);
  const [duplicateCount, setDuplicateCount] = useState<number>(0);
  const [invalidCount, setInvalidCount] = useState<number>(0);
  const [importing, setImporting] = useState<boolean>(false);
  const [importedCount, setImportedCount] = useState<number>(0);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFile = e.target.files?.[0];
    if (!uploadedFile) return;
    setFile(uploadedFile);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary', cellDates: true });
        const wsName = wb.SheetNames[0];
        const ws = wb.Sheets[wsName];
        const data = XLSX.utils.sheet_to_json<any>(ws, { header: 1 });

        if (data.length > 1) {
          const headerRow = data[0] as string[];
          const bodyRows = data.slice(1).filter((r: any) => r && r.length > 0);
          setColumns(headerRow.map((c) => String(c || '').trim()));
          setRawRows(bodyRows);

          // Auto-detect columns intelligently
          const autoMap: any = { ...mapping };
          headerRow.forEach((colName) => {
            const lower = String(colName || '').toLowerCase();
            if (lower.includes('data') || lower.includes('date') || lower.includes('dia')) {
              if (!autoMap.dateCol) autoMap.dateCol = colName;
            } else if (lower.includes('descri') || lower.includes('lançamento') || lower.includes('histórico') || lower.includes('nome')) {
              if (!autoMap.descCol) autoMap.descCol = colName;
            } else if (lower.includes('valor') || lower.includes('amount') || lower.includes('preço') || lower.includes('total') || lower.includes('r$')) {
              if (!autoMap.amountCol) autoMap.amountCol = colName;
            } else if (lower.includes('tipo') || lower.includes('natureza') || lower.includes('movimento')) {
              if (!autoMap.typeCol) autoMap.typeCol = colName;
            } else if (lower.includes('status') || lower.includes('situação') || lower.includes('estado')) {
              if (!autoMap.statusCol) autoMap.statusCol = colName;
            } else if (lower.includes('categoria') || lower.includes('classificação') || lower.includes('grupo')) {
              if (!autoMap.categoryCol) autoMap.categoryCol = colName;
            } else if (lower.includes('cliente') || lower.includes('fornecedor') || lower.includes('favorecido') || lower.includes('responsável')) {
              if (!autoMap.clientCol) autoMap.clientCol = colName;
            } else if (lower.includes('forma') || lower.includes('pagamento') || lower.includes('meio')) {
              if (!autoMap.methodCol) autoMap.methodCol = colName;
            }
          });

          setMapping(autoMap);
          setStep('mapping');
        }
      } catch (err) {
        alert('Erro ao ler a planilha. Certifique-se de que é um arquivo Excel (.xlsx) ou CSV válido.');
      }
    };
    reader.readAsBinaryString(uploadedFile);
  };

  const handleValidateAndPreview = () => {
    let dupes = 0;
    let invalids = 0;
    const items: any[] = [];

    // Map each row
    const dateIdx = columns.indexOf(mapping.dateCol);
    const descIdx = columns.indexOf(mapping.descCol);
    const amountIdx = columns.indexOf(mapping.amountCol);
    const typeIdx = mapping.typeCol ? columns.indexOf(mapping.typeCol) : -1;
    const statusIdx = mapping.statusCol ? columns.indexOf(mapping.statusCol) : -1;
    const catIdx = mapping.categoryCol ? columns.indexOf(mapping.categoryCol) : -1;
    const clientIdx = mapping.clientCol ? columns.indexOf(mapping.clientCol) : -1;
    const methodIdx = mapping.methodCol ? columns.indexOf(mapping.methodCol) : -1;

    for (let i = 0; i < rawRows.length; i++) {
      const row = rawRows[i];
      const rawDate = dateIdx >= 0 ? row[dateIdx] : '';
      const rawDesc = descIdx >= 0 ? row[descIdx] : '';
      const rawAmount = amountIdx >= 0 ? row[amountIdx] : 0;
      const rawType = typeIdx >= 0 ? row[typeIdx] : 'receita';
      const rawStatus = statusIdx >= 0 ? row[statusIdx] : 'PAGO';
      const rawCat = catIdx >= 0 ? row[catIdx] : '';
      const rawClient = clientIdx >= 0 ? row[clientIdx] : '';
      const rawMethod = methodIdx >= 0 ? row[methodIdx] : 'PIX';

      // Parse date to YYYY-MM-DD
      let formattedDate = '';
      if (rawDate instanceof Date) {
        formattedDate = rawDate.toISOString().split('T')[0];
      } else if (typeof rawDate === 'string') {
        const trimmed = rawDate.trim();
        if (trimmed.includes('/')) {
          const parts = trimmed.split('/');
          if (parts.length === 3) {
            const day = parts[0].padStart(2, '0');
            const month = parts[1].padStart(2, '0');
            const year = parts[2].length === 2 ? `20${parts[2]}` : parts[2];
            formattedDate = `${year}-${month}-${day}`;
          }
        } else if (trimmed.includes('-')) {
          formattedDate = trimmed;
        }
      }
      if (!formattedDate) {
        formattedDate = new Date().toISOString().split('T')[0];
      }

      // Parse amount
      const numAmount = parseCurrencyInput(rawAmount);
      if (numAmount <= 0) {
        invalids++;
        continue;
      }

      // Parse type
      const typeStr = String(rawType || '').toLowerCase();
      const finalType = typeStr.includes('desp') || typeStr.includes('saida') || typeStr.includes('deb') ? 'despesa' : 'receita';

      // Parse status
      const statusStr = String(rawStatus || '').toUpperCase();
      let finalStatus = 'PAGO';
      if (statusStr.includes('PEND')) finalStatus = 'PENDENTE';
      else if (statusStr.includes('CANC')) finalStatus = 'CANCELADO';
      else if (statusStr.includes('ATEST')) finalStatus = 'ATESTADO';
      else if (statusStr.includes('PARC')) finalStatus = 'PARCIALMENTE_PAGO';

      const descStr = String(rawDesc || `Lançamento ${i + 1}`).trim();

      // Check duplicates against existing database records
      const isDuplicate = transactions.some(
        (t) => t.date === formattedDate && t.amount === numAmount && t.description.toLowerCase() === descStr.toLowerCase()
      );
      if (isDuplicate) dupes++;

      items.push({
        date: formattedDate,
        description: descStr,
        clientOrResponsible: rawClient ? String(rawClient).trim() : null,
        categoryName: rawCat ? String(rawCat).trim() : (finalType === 'receita' ? 'Outras Receitas' : 'Outras Despesas'),
        type: finalType,
        amount: numAmount,
        status: finalStatus,
        paymentDate: finalStatus === 'PAGO' ? formattedDate : null,
        paymentMethod: rawMethod ? String(rawMethod).toUpperCase() : 'PIX',
        isDuplicate,
      });
    }

    setDuplicateCount(dupes);
    setInvalidCount(invalids);
    setProcessedItems(items);
    setStep('preview');
  };

  const handleConfirmImport = async () => {
    try {
      setImporting(true);
      const count = await importTransactionsList(processedItems);
      setImportedCount(count);
      setStep('completed');
    } catch (err: any) {
      alert(`Falha na importação: ${err.message}`);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Title */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600">
            <UploadCloud className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Importação Inteligente de Planilhas
            </h2>
            <p className="text-xs text-slate-500">
              Substitua sua planilha antiga migrando dados de arquivos Excel (.xlsx) e CSV com validação
            </p>
          </div>
        </div>

        {step !== 'upload' && step !== 'completed' && (
          <button
            onClick={() => {
              setStep('upload');
              setFile(null);
            }}
            className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white"
          >
            ← Recomeçar
          </button>
        )}
      </div>

      {/* Step 1: Upload */}
      {step === 'upload' && (
        <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border-2 border-dashed border-slate-300 dark:border-slate-700 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <FileSpreadsheet className="w-8 h-8" />
          </div>
          <div className="max-w-md mx-auto space-y-1">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Selecione sua Planilha Financeira
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Formatos aceitos: Microsoft Excel (.xlsx, .xls) ou Texto Separado por Vírgulas (.csv).
            </p>
          </div>

          <label className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-sm cursor-pointer transition">
            <UploadCloud className="w-4 h-4" />
            <span>Escolher Arquivo do Computador</span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>

          <div className="pt-4 text-[11px] text-slate-400 max-w-sm mx-auto">
            Identificamos datas, descrições, status coloridos e valores automaticamente para você revisar antes de salvar.
          </div>
        </div>
      )}

      {/* Step 2: Column Mapping */}
      {step === 'mapping' && (
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Mapeamento de Colunas ({file?.name})
              </h3>
              <p className="text-xs text-slate-500">
                Identificamos {rawRows.length} linhas. Associe as colunas da sua planilha aos campos do sistema:
              </p>
            </div>
            <button
              onClick={handleValidateAndPreview}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-xs"
            >
              <span>Avançar para Prévia</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Coluna da Data *
              </label>
              <select
                value={mapping.dateCol}
                onChange={(e) => setMapping({ ...mapping, dateCol: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="">Selecione a coluna...</option>
                {columns.map((col) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Coluna da Descrição *
              </label>
              <select
                value={mapping.descCol}
                onChange={(e) => setMapping({ ...mapping, descCol: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="">Selecione a coluna...</option>
                {columns.map((col) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Coluna do Valor (R$) *
              </label>
              <select
                value={mapping.amountCol}
                onChange={(e) => setMapping({ ...mapping, amountCol: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="">Selecione a coluna...</option>
                {columns.map((col) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Coluna do Tipo (Receita/Despesa)
              </label>
              <select
                value={mapping.typeCol}
                onChange={(e) => setMapping({ ...mapping, typeCol: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="">(Padrão: Receita)</option>
                {columns.map((col) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Coluna do Status
              </label>
              <select
                value={mapping.statusCol}
                onChange={(e) => setMapping({ ...mapping, statusCol: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="">(Padrão: PAGO)</option>
                {columns.map((col) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Coluna da Categoria
              </label>
              <select
                value={mapping.categoryCol}
                onChange={(e) => setMapping({ ...mapping, categoryCol: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="">(Opcional)</option>
                {columns.map((col) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Coluna Cliente / Responsável
              </label>
              <select
                value={mapping.clientCol}
                onChange={(e) => setMapping({ ...mapping, clientCol: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="">(Opcional)</option>
                {columns.map((col) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Forma de Pagamento
              </label>
              <select
                value={mapping.methodCol}
                onChange={(e) => setMapping({ ...mapping, methodCol: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="">(Padrão: PIX)</option>
                {columns.map((col) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Step 3: Preview & Validation */}
      {step === 'preview' && (
        <div className="space-y-4">
          {/* Validation Summary Bar */}
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-4 text-xs">
              <div className="flex items-center gap-1.5 text-emerald-600 font-bold">
                <CheckCircle2 className="w-4 h-4" />
                <span>{processedItems.length} registros prontos</span>
              </div>
              {duplicateCount > 0 && (
                <div className="flex items-center gap-1.5 text-amber-600 font-bold">
                  <AlertTriangle className="w-4 h-4" />
                  <span>{duplicateCount} possível(is) duplicidade(s)</span>
                </div>
              )}
              {invalidCount > 0 && (
                <div className="flex items-center gap-1.5 text-rose-600 font-bold">
                  <XCircle className="w-4 h-4" />
                  <span>{invalidCount} linhas inválidas ignoradas</span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setStep('mapping')}
                className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium"
              >
                Ajustar Colunas
              </button>
              <button
                onClick={handleConfirmImport}
                disabled={importing || processedItems.length === 0}
                className="flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-sm transition disabled:opacity-50"
              >
                {importing ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Importando para o Banco...</span>
                  </>
                ) : (
                  <>
                    <Database className="w-4 h-4" />
                    <span>Confirmar e Salvar no Banco</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Table Preview */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/80 sticky top-0 text-[10px] text-slate-400 uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3">Data</th>
                    <th className="py-2.5 px-3">Descrição</th>
                    <th className="py-2.5 px-3">Cliente</th>
                    <th className="py-2.5 px-3">Categoria</th>
                    <th className="py-2.5 px-3">Tipo</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Valor</th>
                    <th className="py-2.5 px-3 text-center">Status Validação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {processedItems.slice(0, 50).map((item, idx) => (
                    <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2 px-3 text-slate-700 dark:text-slate-300">{item.date}</td>
                      <td className="py-2 px-3 font-medium text-slate-900 dark:text-white truncate max-w-xs">
                        {item.description}
                      </td>
                      <td className="py-2 px-3 text-slate-500 truncate max-w-xs">{item.clientOrResponsible || '—'}</td>
                      <td className="py-2 px-3 text-slate-500">{item.categoryName}</td>
                      <td className="py-2 px-3 font-semibold capitalize text-slate-700 dark:text-slate-300">{item.type}</td>
                      <td className="py-2 px-3">{item.status}</td>
                      <td className="py-2 px-3 text-right font-bold text-slate-900 dark:text-white">
                        {formatCurrencyBRL(item.amount)}
                      </td>
                      <td className="py-2 px-3 text-center">
                        {item.isDuplicate ? (
                          <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-600 text-[10px] font-semibold">
                            Possível duplicata
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 text-[10px] font-semibold">
                            Válido
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {processedItems.length > 50 && (
              <div className="p-2 text-center text-xs text-slate-400 bg-slate-50 dark:bg-slate-800/40">
                Mostrando os primeiros 50 registros de {processedItems.length}.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Step 4: Completed */}
      {step === 'completed' && (
        <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Importação Concluída com Sucesso!
            </h3>
            <p className="text-xs text-slate-500">
              Foram salvos <strong>{importedCount} lançamentos</strong> no banco de dados Cloud SQL. Todos os cálculos diários, semanais, mensais e anuais já foram atualizados.
            </p>
          </div>
          <button
            onClick={() => {
              setStep('upload');
              setFile(null);
            }}
            className="px-5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-xs"
          >
            Importar Outro Arquivo
          </button>
        </div>
      )}
    </div>
  );
};
