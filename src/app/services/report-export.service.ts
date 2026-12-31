import { Injectable } from '@angular/core';

export type ReportFormat = 'excel' | 'csv' | 'pdf';

export interface ReportExcelColumn {
  header: string;
  value: (row: any) => string | number | boolean | null | undefined;
  width?: number;
  type?: 'string' | 'number';
  format?: string;
  align?: 'left' | 'center' | 'right';
}

export interface ReportPdfColumn {
  header: string;
  value: (row: any) => string;
  align?: 'left' | 'center' | 'right';
  width?: number;
}

export interface ReportExportConfig {
  fileName: string;
  sheetName: string;
  title: string;
  subtitle?: string;
  filterSummary?: string;
  summaryLines?: string[];
  accentColor?: string;
  columns: ReportExcelColumn[];
  pdfColumns?: ReportPdfColumn[];
  rows: any[];
}

@Injectable({
  providedIn: 'root'
})
export class ReportExportService {
  private readonly defaultAccentColor = '#1b5e20';

  async export(format: ReportFormat, config: ReportExportConfig): Promise<void> {
    if (format === 'excel') {
      await this.exportToExcel(config);
      return;
    }
    if (format === 'csv') {
      this.exportToCsv(config);
      return;
    }
    await this.exportToPdf(config);
  }

  async exportToExcel(config: ReportExportConfig): Promise<void> {
    const { default: writeXlsxFile } = await import('write-excel-file/browser');

    const accentColor = config.accentColor || this.defaultAccentColor;
    const headerRow = config.columns.map(col => ({
      value: col.header,
      type: String as StringConstructor,
      fontWeight: 'bold' as const,
      textColor: '#FFFFFF',
      backgroundColor: accentColor,
      align: col.align || 'left',
      alignVertical: 'center' as const,
      height: 26,
      borderColor: accentColor,
      borderStyle: 'thin' as const,
      wrap: true
    }));

    const dataRows = config.rows.map((row, rowIndex) => {
      const rowBg = rowIndex % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
      return config.columns.map(col => {
        const raw = col.value(row);
        const baseStyle = {
          backgroundColor: rowBg,
          alignVertical: 'center' as const,
          borderColor: '#E2E8F0',
          borderStyle: 'thin' as const,
          wrap: true
        };

        if (col.type === 'number') {
          const num = typeof raw === 'number' ? raw : Number(raw);
          if (raw !== null && raw !== undefined && raw !== '' && Number.isFinite(num)) {
            return {
              ...baseStyle,
              value: num,
              type: Number as NumberConstructor,
              format: col.format || '#,##0.00',
              align: col.align || 'right'
            };
          }
          return {
            ...baseStyle,
            value: '',
            type: String as StringConstructor,
            align: col.align || 'right'
          };
        }

        const text = raw === null || raw === undefined ? '' : String(raw);
        return {
          ...baseStyle,
          value: this.sanitizeFormulaText(text),
          type: String as StringConstructor,
          align: col.align || 'left'
        };
      });
    });

    const columns = config.columns.map(col => ({
      width: col.width || Math.max(14, Math.min(36, col.header.length + 6))
    }));

    const safeSheetName = this.sanitizeSheetName(config.sheetName);
    const fileName = config.fileName.endsWith('.xlsx') ? config.fileName : `${config.fileName}.xlsx`;

    await writeXlsxFile([headerRow, ...dataRows], {
      sheet: safeSheetName,
      columns,
      orientation: 'landscape',
      stickyRowsCount: 1,
      autoFilter: {
        from: { row: 1, column: 1 },
        to: {
          row: Math.max(1, dataRows.length + 1),
          column: Math.max(1, config.columns.length)
        }
      }
    }).toFile(fileName);
  }

  exportToCsv(config: ReportExportConfig): void {
    const headerLine = config.columns.map(col => this.escapeCsvField(col.header)).join(',');
    const bodyLines = config.rows.map(row =>
      config.columns
        .map(col => {
          const raw = col.value(row);
          if (raw === null || raw === undefined) {
            return '';
          }
          if (col.type === 'number') {
            const num = typeof raw === 'number' ? raw : Number(raw);
            return Number.isFinite(num) ? String(num) : '';
          }
          return this.escapeCsvField(this.sanitizeFormulaText(String(raw)));
        })
        .join(',')
    );

    // UTF-8 BOM ensures Excel properly decodes Rupee symbol and non-ASCII characters
    const csvContent = '\uFEFF' + [headerLine, ...bodyLines].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const fileName = config.fileName.endsWith('.csv') ? config.fileName : `${config.fileName}.csv`;

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async exportToPdf(config: ReportExportConfig): Promise<void> {
    const [{ jsPDF }, { default: autoTable }] = await Promise.all([
      import('jspdf'),
      import('jspdf-autotable')
    ]);

    const doc = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4'
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const marginX = 12;
    const accentHex = config.accentColor || this.defaultAccentColor;
    const accentRgb = this.hexToRgb(accentHex);

    // Header band
    doc.setFillColor(accentRgb[0], accentRgb[1], accentRgb[2]);
    doc.rect(0, 0, pageWidth, 22, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text(this.sanitizePdfText(config.title), marginX, 10);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(
      this.sanitizePdfText(config.subtitle || 'May I Help You Foundation'),
      marginX,
      16.5
    );

    const generatedText = `Generated: ${this.formatDateTime(new Date())}`;
    doc.setFontSize(8.5);
    doc.text(generatedText, pageWidth - marginX, 10, { align: 'right' });
    doc.text(`Total Records: ${config.rows.length}`, pageWidth - marginX, 16.5, { align: 'right' });

    // Metadata strip below header
    let currentY = 28;
    doc.setTextColor(51, 65, 85);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);

    if (config.filterSummary) {
      const wrappedFilter = doc.splitTextToSize(
        this.sanitizePdfText(config.filterSummary),
        pageWidth - marginX * 2
      );
      doc.text(wrappedFilter, marginX, currentY);
      currentY += wrappedFilter.length * 4;
    }

    if (config.summaryLines && config.summaryLines.length > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      const summaryText = config.summaryLines.map(line => this.sanitizePdfText(line)).join('   |   ');
      const wrappedSummary = doc.splitTextToSize(summaryText, pageWidth - marginX * 2);
      doc.text(wrappedSummary, marginX, currentY + 1);
      currentY += wrappedSummary.length * 4 + 1;
    }

    const pdfColumns: ReportPdfColumn[] =
      config.pdfColumns ||
      config.columns.map(col => ({
        header: col.header,
        value: (row: any) => {
          const val = col.value(row);
          return val === null || val === undefined ? '' : String(val);
        },
        align: col.align
      }));

    const head = [pdfColumns.map(col => this.sanitizePdfText(col.header))];
    const body = config.rows.map(row =>
      pdfColumns.map(col => this.sanitizePdfText(col.value(row)))
    );

    const columnStyles: Record<number, { halign?: 'left' | 'center' | 'right'; cellWidth?: number }> = {};
    pdfColumns.forEach((col, index) => {
      const style: { halign?: 'left' | 'center' | 'right'; cellWidth?: number } = {};
      if (col.align) {
        style.halign = col.align;
      }
      if (col.width) {
        style.cellWidth = col.width;
      }
      if (Object.keys(style).length > 0) {
        columnStyles[index] = style;
      }
    });

    autoTable(doc, {
      head,
      body,
      startY: currentY + 2,
      margin: { left: marginX, right: marginX, top: 14, bottom: 14 },
      theme: 'striped',
      styles: {
        font: 'helvetica',
        fontSize: 7.5,
        cellPadding: 2.5,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.1,
        overflow: 'linebreak',
        valign: 'middle'
      },
      headStyles: {
        fillColor: accentRgb,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.5,
        cellPadding: 2.8
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252]
      },
      columnStyles
    });

    // Add footer with accurate page numbers across all pages
    const pageCount = doc.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.2);
      doc.line(marginX, pageHeight - 9, pageWidth - marginX, pageHeight - 9);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text('May I Help You Foundation - Admin Report', marginX, pageHeight - 5);
      doc.text(`Page ${i} of ${pageCount}`, pageWidth - marginX, pageHeight - 5, { align: 'right' });
    }

    const fileName = config.fileName.endsWith('.pdf') ? config.fileName : `${config.fileName}.pdf`;
    doc.save(fileName);
  }

  buildFileName(baseName: string, isFiltered: boolean): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const suffix = isFiltered ? '-filtered' : '';
    return `${baseName}${suffix}-${year}-${month}-${day}`;
  }

  formatDateTime(value: string | number | Date | null | undefined): string {
    if (!value) return '';
    const date = value instanceof Date ? value : new Date(value);
    if (isNaN(date.getTime())) return '';

    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    const rawHours = date.getHours();
    const ampm = rawHours >= 12 ? 'PM' : 'AM';
    const hours = String(rawHours % 12 || 12).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${day}/${month}/${year}, ${hours}:${minutes} ${ampm}`;
  }

  formatShortDate(value: string | number | Date | null | undefined): string {
    if (!value) return '';
    const date = value instanceof Date ? value : new Date(value);
    if (isNaN(date.getTime())) return '';

    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const day = String(date.getDate()).padStart(2, '0');
    const month = months[date.getMonth()];
    const year = date.getFullYear();
    return `${day} ${month} ${year}`;
  }

  formatTime(value: string | number | Date | null | undefined): string {
    if (!value) return '';
    const date = value instanceof Date ? value : new Date(value);
    if (isNaN(date.getTime())) return '';

    const rawHours = date.getHours();
    const ampm = rawHours >= 12 ? 'PM' : 'AM';
    const hours = String(rawHours % 12 || 12).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes} ${ampm}`;
  }

  formatCurrencyTotals(
    rows: any[],
    getCurrency: (row: any) => string,
    getAmount: (row: any) => number
  ): string {
    const totals = new Map<string, number>();
    for (const row of rows) {
      const currency = (getCurrency(row) || 'INR').toUpperCase();
      const amount = Number(getAmount(row));
      if (Number.isFinite(amount)) {
        totals.set(currency, (totals.get(currency) || 0) + amount);
      }
    }
    if (totals.size === 0) {
      return 'INR 0.00';
    }
    return Array.from(totals.entries())
      .map(([currency, total]) =>
        `${currency} ${total.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      )
      .join(', ');
  }

  titleCase(value: string | null | undefined): string {
    if (!value) return '';
    return value
      .toLowerCase()
      .split(/\s+/)
      .map(word => (word ? word[0].toUpperCase() + word.slice(1) : ''))
      .join(' ');
  }

  private escapeCsvField(field: string): string {
    if (/[",\r\n]/.test(field)) {
      return `"${field.replace(/"/g, '""')}"`;
    }
    return field;
  }

  private sanitizeFormulaText(text: string): string {
    if (!text) return '';
    // Keep pure negative/decimal numbers and standard international phone numbers untouched
    if (/^-?\d+(\.\d+)?$/.test(text) || /^\+\d[\d\s\-()]{6,}$/.test(text)) {
      return text;
    }
    if (/^[=+\-@\t\r]/.test(text)) {
      return `'${text}`;
    }
    return text;
  }

  private sanitizeSheetName(name: string): string {
    const cleaned = (name || 'Report').replace(/[\\/?*[\]:]/g, ' ').trim();
    return (cleaned || 'Report').slice(0, 31);
  }

  private sanitizePdfText(text: string | null | undefined): string {
    if (!text) return '';
    // Built-in jsPDF Helvetica lacks the Indian Rupee glyph (₹) and renders it garbled
    return String(text)
      .replace(/₹/g, 'Rs. ')
      .replace(/\u2014/g, '-')
      .replace(/\u2013/g, '-')
      .replace(/\u00A0/g, ' ')
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"');
  }

  private hexToRgb(hex: string): [number, number, number] {
    const cleaned = hex.replace('#', '').trim();
    if (cleaned.length !== 6) {
      return [27, 94, 32];
    }
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    if ([r, g, b].some(n => isNaN(n))) {
      return [27, 94, 32];
    }
    return [r, g, b];
  }
}
