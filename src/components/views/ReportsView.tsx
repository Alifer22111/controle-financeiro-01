import React, { useState, useMemo } from 'react';
import { useFinance } from '../../context/FinanceContext.tsx';
import { formatCurrencyBRL } from '../../utils/financialCalculations.ts';
import {
  FileSpreadsheet,
  Download,
  Printer,
  Calendar,
  Filter,
  FileText,
  TrendingUp,
  TrendingDown,
  DollarSign,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export const ReportsView: React.FC = () => {
  const { transactions, categories, settings } = useFinance();

  // Report Period Filter
  const [periodType, setPeriodType] = useState<
    'custom' | 'today' | 'this_week' | 'this_month' | 'this_quarter' | 'this_year'
  >('this_month');
  const [startDate, setStartDate] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  });
  const [endDate, setEndDate] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-31`;
  });

  const [filterType, setFilterType] = useState<'all' | 'receita' | 'despesa'>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');

  // Handle preset selection
  const handlePresetSelect = (preset: typeof periodType) => {
    setPeriodType(preset);
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');

    if (preset === 'today') {
      setStartDate(`${y}-${m}-${d}`);
      setEndDate(`${y}-${m}-${d}`);
    } else if (preset === 'this_week') {
      const day = now.getDay();
      const diff = now.getDate() - day + (day === 0 ? -6 : 1);
      const monday = new Date(now.setDate(diff));
      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);
      setStartDate(monday.toISOString().split('T')[0]);
      setEndDate(sunday.toISOString().split('T')[0]);
    } else if (preset === 'this_month') {
      setStartDate(`${y}-${m}-01`);
      setEndDate(`${y}-${m}-31`);
    } else if (preset === 'this_quarter') {
      const currentQ = Math.floor(now.getMonth() / 3) + 1;
      const startM = String((currentQ - 1) * 3 + 1).padStart(2, '0');
      const endM = String(currentQ * 3).padStart(2, '0');
      setStartDate(`${y}-${startM}-01`);
      setEndDate(`${y}-${endM}-31`);
    } else if (preset === 'this_year') {
      setStartDate(`${y}-01-01`);
      setEndDate(`${y}-12-31`);
    }
  };

  // Filtered dataset
  const reportTransactions = useMemo(() => {
    return transactions.filter((t) => {
      if (startDate && t.date < startDate) return false;
      if (endDate && t.date > endDate) return false;
      if (filterType !== 'all' && t.type !== filterType) return false;
      if (filterStatus !== 'all' && t.status !== filterStatus) return false;
      if (filterCategory !== 'all' && t.categoryName !== filterCategory) return false;
      return true;
    });
  }, [transactions, startDate, endDate, filterType, filterStatus, filterCategory]);

  // Consolidated Totals
  const reportTotals = useMemo(() => {
    let receita = 0;
    let despesa = 0;
    let pendente = 0;
    let cancelado = 0;

    for (const t of reportTransactions) {
      if (t.status === 'CANCELADO') {
        cancelado += t.amount;
        continue;
      }
      if (t.status === 'PENDENTE') {
        pendente += t.amount;
      }
      if (t.status === 'PAGO') {
        if (t.type === 'receita') receita += t.amount;
        if (t.type === 'despesa') despesa += t.amount;
      }
    }

    return {
      receita,
      despesa,
      saldo: receita - despesa,
      pendente,
      cancelado,
      count: reportTransactions.length,
    };
  }, [reportTransactions]);

  // Export to Excel (.xlsx)
  const handleExportXLSX = () => {
    const data = reportTransactions.map((t) => ({
      Código: t.uniqueCode,
      Data: t.date,
      Descrição: t.description,
      'Cliente / Fornecedor': t.clientOrResponsible || '—',
      Categoria: t.categoryName,
      Tipo: t.type === 'receita' ? 'Receita' : 'Despesa',
      'Valor (R$)': t.amount,
      Status: t.status,
      'Forma Pagamento': t.paymentMethod || '—',
      'Data Liquidação': t.paymentDate || '—',
      Observações: t.notes || '',
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Relatório');
    XLSX.writeFile(wb, `relatorio_financeiro_${startDate}_a_${endDate}.xlsx`);
  };

  // Export to CSV
  const handleExportCSV = () => {
    const data = reportTransactions.map((t) => ({
      Código: t.uniqueCode,
      Data: t.date,
      Descrição: t.description,
      Cliente: t.clientOrResponsible || '',
      Categoria: t.categoryName,
      Tipo: t.type,
      Valor: t.amount,
      Status: t.status,
      Pagamento: t.paymentMethod || '',
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const csv = XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', `relatorio_${startDate}_${endDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Export to PDF with professional header & styling
  const handleExportPDF = () => {
    const doc = new jsPDF();

    // Header Branding
    doc.setFillColor(15, 23, 42); // Navy 900
    doc.rect(0, 0, 210, 24, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text(settings.company_name || 'RELATÓRIO FINANCEIRO', 14, 15);

    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.text(`Gerado em: ${new Date().toLocaleString('pt-BR')}`, 140, 15);

    // Summary Section
    doc.setTextColor(30, 41, 59);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text(`Período: ${startDate} a ${endDate} | Total Registros: ${reportTotals.count}`, 14, 32);

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(
      `Receita Realizada: ${formatCurrencyBRL(reportTotals.receita)}  |  Despesas Pagas: ${formatCurrencyBRL(reportTotals.despesa)}  |  Resultado Líquido: ${formatCurrencyBRL(reportTotals.saldo)}`,
      14,
      38
    );

    // Table
    const tableData = reportTransactions.map((t) => [
      t.uniqueCode,
      t.date,
      t.description.length > 25 ? `${t.description.slice(0, 23)}...` : t.description,
      t.categoryName,
      t.type === 'receita' ? 'Receita' : 'Despesa',
      t.status,
      formatCurrencyBRL(t.amount),
    ]);

    autoTable(doc, {
      startY: 44,
      head: [['Código', 'Data', 'Descrição', 'Categoria', 'Tipo', 'Status', 'Valor (R$)']],
      body: tableData,
      theme: 'striped',
      headStyles: { fillColor: [15, 23, 42], fontSize: 8 },
      bodyStyles: { fontSize: 7 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
    });

    doc.save(`relatorio_${startDate}_${endDate}.pdf`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-purple-500/10 text-purple-600">
            <FileSpreadsheet className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Central de Relatórios & Exportação
            </h2>
            <p className="text-xs text-slate-500">
              Gere demonstrativos contábeis customizados e exporte em PDF, Excel ou CSV
            </p>
          </div>
        </div>

        {/* Action Export Buttons */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleExportPDF}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold shadow-xs hover:opacity-90"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Exportar PDF</span>
          </button>
          <button
            onClick={handleExportXLSX}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Excel (XLSX)</span>
          </button>
          <button
            onClick={handleExportCSV}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* Filter Matrix */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        {/* Preset Period Buttons */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-semibold text-slate-400 mr-1">Período Rápido:</span>
          {[
            { id: 'today', label: 'Hoje' },
            { id: 'this_week', label: 'Esta Semana' },
            { id: 'this_month', label: 'Este Mês' },
            { id: 'this_quarter', label: 'Este Trimestre' },
            { id: 'this_year', label: 'Este Ano' },
            { id: 'custom', label: 'Personalizado' },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => handlePresetSelect(item.id as any)}
              className={`px-3 py-1 rounded-lg font-medium transition ${
                periodType === item.id
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Date Inputs & Dropdown Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
              Data Inicial:
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPeriodType('custom');
              }}
              className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
              Data Final:
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPeriodType('custom');
              }}
              className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
              Tipo:
            </label>
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as any)}
              className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option value="all">Todas as Operações</option>
              <option value="receita">Apenas Receitas</option>
              <option value="despesa">Apenas Despesas</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
              Status:
            </label>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option value="all">Todos os Status</option>
              <option value="PAGO">PAGO</option>
              <option value="PENDENTE">PENDENTE</option>
              <option value="ATESTADO">ATESTADO</option>
              <option value="PARCIALMENTE_PAGO">PARCIALMENTE PAGO</option>
              <option value="CANCELADO">CANCELADO</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
              Categoria:
            </label>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option value="all">Todas as Categorias</option>
              {categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Report Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/40">
          <div className="text-[10px] font-bold text-emerald-800 dark:text-emerald-400 uppercase">
            Receita Realizada
          </div>
          <div className="text-lg font-bold text-emerald-700 dark:text-emerald-300 mt-1">
            {formatCurrencyBRL(reportTotals.receita)}
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-800/40">
          <div className="text-[10px] font-bold text-rose-800 dark:text-rose-400 uppercase">
            Despesas Pagas
          </div>
          <div className="text-lg font-bold text-rose-700 dark:text-rose-300 mt-1">
            {formatCurrencyBRL(reportTotals.despesa)}
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
          <div className="text-[10px] font-bold text-slate-500 uppercase">
            Resultado Líquido
          </div>
          <div
            className={`text-lg font-bold mt-1 ${
              reportTotals.saldo >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatCurrencyBRL(reportTotals.saldo)}
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/40">
          <div className="text-[10px] font-bold text-amber-800 dark:text-amber-400 uppercase">
            Total Pendente
          </div>
          <div className="text-lg font-bold text-amber-700 dark:text-amber-300 mt-1">
            {formatCurrencyBRL(reportTotals.pendente)}
          </div>
        </div>
      </div>

      {/* Detailed Report Table */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0b1329] text-slate-200 uppercase text-[10px] tracking-wider">
              <tr>
                <th className="py-3 px-3">Código</th>
                <th className="py-3 px-3">Data</th>
                <th className="py-3 px-3">Descrição</th>
                <th className="py-3 px-3">Cliente / Fornecedor</th>
                <th className="py-3 px-3">Categoria</th>
                <th className="py-3 px-3">Tipo</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right">Valor (R$)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {reportTransactions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    Nenhum lançamento no filtro do relatório.
                  </td>
                </tr>
              ) : (
                reportTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">{tx.uniqueCode}</td>
                    <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">{tx.date}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">{tx.description}</td>
                    <td className="py-2.5 px-3 text-slate-500">{tx.clientOrResponsible || '—'}</td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{tx.categoryName}</td>
                    <td className="py-2.5 px-3 font-semibold capitalize">{tx.type}</td>
                    <td className="py-2.5 px-3">{tx.status}</td>
                    <td
                      className={`py-2.5 px-3 text-right font-bold ${
                        tx.type === 'receita' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {tx.type === 'despesa' ? '- ' : '+ '}
                      {formatCurrencyBRL(tx.amount)}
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
