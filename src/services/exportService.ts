import ExcelJS from 'exceljs';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import type { AppLanguage, FinanceDataset, FinancialSummary, Transaction } from '@/types/finance';
import { formatLKR, fromMinorUnits, sanitizeSpreadsheetCell } from '@/utils/money';
import { formatDisplayDate } from '@/utils/date';
import { countsAsExpense, countsAsIncome, getActiveTransactions } from '@/lib/financeEngine';

export interface ReportFilter {
  fromDate: string;
  toDate: string;
  label: string;
}

export function filterTransactionsByDateRange(
  transactions: Transaction[],
  fromDate: string,
  toDate: string,
): Transaction[] {
  return getActiveTransactions(transactions)
    .filter((tx) => tx.transactionDate >= fromDate && tx.transactionDate <= toDate)
    .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate));
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Generates a formula-injection-safe Excel (.xlsx) workbook with Summary & Transactions sheets.
 */
export async function exportReportToExcel(
  dataset: FinanceDataset,
  summary: FinancialSummary,
  filter: ReportFilter,
  language: AppLanguage,
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'My Finance';
  wb.created = new Date();

  const summarySheet = wb.addWorksheet('Summary');
  summarySheet.columns = [
    { header: 'Metric', key: 'metric', width: 32 },
    { header: 'Amount (LKR)', key: 'amount', width: 22 },
  ];
  summarySheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  summarySheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF247F66' } };

  const rows: Array<[string, number]> = [
    ['Cash in Hand', summary.cashBalanceMinor],
    ['Savings Balance', summary.savingsBalanceMinor],
    ['Total Liquid Assets', summary.totalLiquidAssetsMinor],
    ['Credit Card Outstanding', summary.totalCardOutstandingMinor],
    ['Money Owed (Loans Payable)', summary.totalMoneyOwedMinor],
    ['Money Receivable (Lent)', summary.totalMoneyReceivableMinor],
    ['Net Worth', summary.netWorthMinor],
    ['Monthly Income', summary.monthlyIncomeMinor],
    ['Monthly Expenses', summary.monthlyExpenseMinor],
    ['Net Monthly Cash Flow', summary.netMonthlyCashFlowMinor],
    ['Allocated Savings Goals', summary.totalAllocatedSavingsMinor],
  ];

  for (const [metric, minor] of rows) {
    const r = summarySheet.addRow({ metric: sanitizeSpreadsheetCell(metric), amount: fromMinorUnits(minor) });
    r.getCell('amount').numFmt = '#,##0.00';
  }

  summarySheet.addRow({});
  summarySheet.addRow({
    metric: sanitizeSpreadsheetCell(`Report Range: ${filter.fromDate} to ${filter.toDate}`),
    amount: sanitizeSpreadsheetCell(`Language: ${language.toUpperCase()}`),
  });

  // Transactions Sheet
  const txSheet = wb.addWorksheet('Transactions');
  txSheet.columns = [
    { header: 'Date', key: 'date', width: 14 },
    { header: 'Type', key: 'type', width: 22 },
    { header: 'Category', key: 'category', width: 22 },
    { header: 'Wallet / Card', key: 'account', width: 22 },
    { header: 'Description', key: 'description', width: 34 },
    { header: 'Amount (LKR)', key: 'amount', width: 18 },
    { header: 'Sync Status', key: 'sync', width: 14 },
  ];
  txSheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  txSheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF247F66' } };

  const catMap = new Map(dataset.categories.map((c) => [c.id, language === 'si' && c.nameSi ? c.nameSi : c.name]));
  const walletMap = new Map(dataset.wallets.map((w) => [w.id, w.name]));
  const cardMap = new Map(dataset.creditCards.map((c) => [c.id, c.nickname]));
  const filtered = filterTransactionsByDateRange(dataset.transactions, filter.fromDate, filter.toDate);

  let incomeTotalMinor = 0;
  let expenseTotalMinor = 0;

  for (const tx of filtered) {
    if (countsAsIncome(tx)) incomeTotalMinor += tx.amountMinor;
    if (countsAsExpense(tx)) expenseTotalMinor += tx.amountMinor;

    const accountName = tx.creditCardId
      ? cardMap.get(tx.creditCardId) ?? 'Credit Card'
      : tx.walletId
        ? walletMap.get(tx.walletId) ?? 'Wallet'
        : '';

    const r = txSheet.addRow({
      date: sanitizeSpreadsheetCell(tx.transactionDate),
      type: sanitizeSpreadsheetCell(tx.type),
      category: sanitizeSpreadsheetCell(tx.categoryId ? catMap.get(tx.categoryId) ?? '' : ''),
      account: sanitizeSpreadsheetCell(accountName),
      description: sanitizeSpreadsheetCell(tx.description),
      amount: fromMinorUnits(tx.amountMinor),
      sync: sanitizeSpreadsheetCell(tx.syncStatus),
    });
    r.getCell('amount').numFmt = '#,##0.00';
  }

  txSheet.addRow({});
  const inRow = txSheet.addRow({ description: 'Total Period Income', amount: fromMinorUnits(incomeTotalMinor) });
  inRow.font = { bold: true };
  inRow.getCell('amount').numFmt = '#,##0.00';

  const exRow = txSheet.addRow({ description: 'Total Period Expenses', amount: fromMinorUnits(expenseTotalMinor) });
  exRow.font = { bold: true };
  exRow.getCell('amount').numFmt = '#,##0.00';

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, `my-finance-report-${filter.fromDate}-to-${filter.toDate}.xlsx`);
}

/**
 * Exports a styled HTML report element to a multi-page PDF via browser-native shaping + html2canvas.
 * Ensures accurate Sinhala Unicode ligatures (kombuwa, hal kirima, yansaya, rakaransaya) without
 * requiring a server-side PDF generator.
 */
export async function exportReportElementToPdf(
  element: HTMLElement,
  filename: string,
): Promise<void> {
  // Ensure bundled fonts (including Noto Sans Sinhala) are fully loaded before capture
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    backgroundColor: '#FFFFFF',
    logging: false,
  });

  const imgData = canvas.toDataURL('image/png');
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const imgWidth = pageWidth - 16; // 8mm margins
  const imgHeight = (canvas.height * imgWidth) / canvas.width;

  let heightLeft = imgHeight;
  let position = 8;

  pdf.addImage(imgData, 'PNG', 8, position, imgWidth, imgHeight);
  heightLeft -= pageHeight - 16;

  while (heightLeft > 0) {
    position = heightLeft - imgHeight + 8;
    pdf.addPage();
    pdf.addImage(imgData, 'PNG', 8, position, imgWidth, imgHeight);
    heightLeft -= pageHeight - 16;
  }

  pdf.save(filename);
}

export function formatReportLineAmount(tx: Transaction, language: AppLanguage): string {
  const prefix = countsAsIncome(tx) ? '+' : countsAsExpense(tx) ? '-' : '';
  return `${prefix}${formatLKR(tx.amountMinor, language)}`;
}

export function formatReportDate(dateStr: string, language: AppLanguage): string {
  return formatDisplayDate(dateStr, language);
}
