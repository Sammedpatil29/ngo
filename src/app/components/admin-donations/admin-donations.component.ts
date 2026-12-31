import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AdminServiceService } from '../../services/admin-service.service';
import { ReportExportService, ReportFormat } from '../../services/report-export.service';
import { LoaderComponent } from "../loader/loader.component";
import { DownloadReportButtonComponent } from '../download-report-button/download-report-button.component';

@Component({
  selector: 'app-admin-donations',
  imports: [CommonModule, FormsModule, LoaderComponent, DownloadReportButtonComponent],
  templateUrl: './admin-donations.component.html',
  styleUrl: './admin-donations.component.css'
})
export class AdminDonationsComponent implements OnInit {

  donations: any[] = [];
  donationsRes: any;
  filteredDonations: any[] = [];
  searchTerm: string = '';
  activeSubscriptionsCount: any = { count: 0, total: 0 };
  metrics = {
    today: { amount: 0, count: 0 },
    week: { amount: 0, count: 0 },
    month: { amount: 0, count: 0 },
    year: { amount: 0, count: 0 }
  };

  // Table Pagination State
  currentPage: number = 1;
  pageSize: number = 10;
  pageSizeOptions: number[] = [10, 20, 50, 100];
  totalDonations: number = 0;
  totalPages: number = 1;
  isTableLoading: boolean = false;
  private searchDebounceTimer: any = null;
  lastAppliedSearchTerm: string = '';

  // Export State
  isExportingDonations: boolean = false;
  isExportingSubscriptions: boolean = false;
  exportErrorMessage: string = '';
  subscriptionExportErrorMessage: string = '';

  // Subscriptions Modal State
  showSubscriptionsModal: boolean = false;
  isLoadingSubscriptions: boolean = false;
  subscriptions: any[] = [];
  filteredSubscriptions: any[] = [];
  subscriptionSearchTerm: string = '';
  subscriptionStatusFilter: string = 'all';

  isLoading: boolean = false;

  constructor(
    private adminService: AdminServiceService,
    private reportExportService: ReportExportService
  ) { }

  ngOnInit(): void {
    this.getDonations(true);
  }

  openSubscriptionsModal() {
    this.showSubscriptionsModal = true;
    document.body.style.overflow = 'hidden';
    this.fetchSubscriptions();
  }

  closeSubscriptionsModal() {
    this.showSubscriptionsModal = false;
    document.body.style.overflow = '';
  }

  fetchSubscriptions() {
    this.isLoadingSubscriptions = true;
    this.adminService.getSubscriptions().subscribe({
      next: (res: any) => {
        this.isLoadingSubscriptions = false;
        this.subscriptions = (res && res.subscriptions) || [];
        this.applySubscriptionFilters();
      },
      error: (err) => {
        this.isLoadingSubscriptions = false;
        console.error('Error fetching subscriptions:', err);
      }
    });
  }

  applySubscriptionFilters() {
    let list = this.subscriptions;

    // Filter by status dropdown
    if (this.subscriptionStatusFilter !== 'all') {
      list = list.filter(sub => sub.status === this.subscriptionStatusFilter);
    }

    // Filter by search query
    const term = this.subscriptionSearchTerm.toLowerCase().trim();
    if (term) {
      list = list.filter(sub =>
        (sub.id && sub.id.toLowerCase().includes(term)) ||
        (sub.donorName && sub.donorName.toLowerCase().includes(term)) ||
        (sub.email && sub.email.toLowerCase().includes(term)) ||
        (sub.phone && sub.phone.toLowerCase().includes(term)) ||
        (sub.city && sub.city.toLowerCase().includes(term)) ||
        (sub.status && sub.status.toLowerCase().includes(term)) ||
        (sub.planName && sub.planName.toLowerCase().includes(term)) ||
        (sub.amount && sub.amount.toString().includes(term))
      );
    }

    this.filteredSubscriptions = list;
  }

  getStatusBadgeClass(status: string): string {
    switch ((status || '').toLowerCase()) {
      case 'active':
        return 'badge-status-active';
      case 'created':
        return 'badge-status-created';
      case 'authenticated':
        return 'badge-status-authenticated';
      case 'completed':
        return 'badge-status-completed';
      case 'paused':
        return 'badge-status-paused';
      case 'cancelled':
        return 'badge-status-cancelled';
      case 'halted':
        return 'badge-status-halted';
      case 'expired':
        return 'badge-status-expired';
      default:
        return 'badge-status-paused';
    }
  }

  getDonations(includeStats: boolean = true) {
    if (includeStats) {
      this.isLoading = true;
    } else {
      this.isTableLoading = true;
    }
    const requestedSearch = this.searchTerm.trim();

    this.adminService.getDonations(this.currentPage, this.pageSize, requestedSearch, includeStats).subscribe({
      next: (response: any) => {
        this.isLoading = false;
        this.isTableLoading = false;
        this.lastAppliedSearchTerm = requestedSearch;
        this.donations = response.donations || [];
        this.filteredDonations = this.donations;

        if (response.pagination) {
          this.totalDonations = response.pagination.total || 0;
          this.currentPage = response.pagination.page || 1;
          this.pageSize = response.pagination.limit || this.pageSize;
          this.totalPages = response.pagination.totalPages || 1;
        } else {
          this.totalDonations = this.donations.length;
          this.totalPages = Math.ceil(this.totalDonations / this.pageSize) || 1;
        }

        if (response.razorpayStats) {
          this.donationsRes = response;
          this.activeSubscriptionsCount = response.razorpayStats.activeSubscriptions;
          this.metrics.today.amount = response.razorpayStats.today.total;
          this.metrics.today.count = response.razorpayStats.today.count;
          this.metrics.week.amount = response.razorpayStats.lastWeek.total;
          this.metrics.week.count = response.razorpayStats.lastWeek.count;
          this.metrics.month.amount = response.razorpayStats.thisMonth.total;
          this.metrics.month.count = response.razorpayStats.thisMonth.count;
          this.metrics.year.amount = response.razorpayStats.thisYear.total;
          this.metrics.year.count = response.razorpayStats.thisYear.count;
        }
      },
      error: (error) => {
        this.isLoading = false;
        this.isTableLoading = false;
        console.error('Error fetching donations:', error);
      }
    });
  }

  onPageSizeChange() {
    this.currentPage = 1;
    this.getDonations(false);
  }

  goToPage(page: number) {
    if (page < 1 || page > this.totalPages || page === this.currentPage) {
      return;
    }
    this.currentPage = page;
    this.getDonations(false);
  }

  get startRecord(): number {
    if (this.totalDonations === 0) return 0;
    return (this.currentPage - 1) * this.pageSize + 1;
  }

  get endRecord(): number {
    return Math.min(this.currentPage * this.pageSize, this.totalDonations);
  }

  get visiblePages(): number[] {
    const pages: number[] = [];
    const maxVisible = 5;
    let start = Math.max(1, this.currentPage - Math.floor(maxVisible / 2));
    let end = start + maxVisible - 1;

    if (end > this.totalPages) {
      end = this.totalPages;
      start = Math.max(1, end - maxVisible + 1);
    }

    for (let i = start; i <= end; i++) {
      pages.push(i);
    }
    return pages;
  }

  isAutoPay(donation: any): boolean {
    if (!donation) return false;
    // 1. If mode is present in API data, use it directly
    if (donation.mode) {
      return donation.mode === 'auto';
    }
    // 2. Fallback to old method if mode is not present (legacy records)
    if (donation.transactionId && (donation.transactionId.startsWith('sub_') || donation.transactionId.startsWith('sub-') || donation.transactionId.startsWith('sub'))) {
      return true;
    }
    if (donation.subscriptionId && donation.subscriptionId.trim() !== '') {
      return true;
    }
    if (donation.message && donation.message.toLowerCase().includes('subscription')) {
      return true;
    }
    return false;
  }

  onSearch() {
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
    }
    this.searchDebounceTimer = setTimeout(() => {
      this.currentPage = 1;
      this.getDonations(false);
    }, 300);
  }

  get hasSubscriptionFilter(): boolean {
    return this.subscriptionStatusFilter !== 'all' || this.subscriptionSearchTerm.trim().length > 0;
  }

  get hasDonationFilter(): boolean {
    return this.searchTerm.trim().length > 0;
  }

  async exportDonations(format: ReportFormat): Promise<void> {
    if (this.isExportingDonations) {
      return;
    }
    this.exportErrorMessage = '';
    this.isExportingDonations = true;

    try {
      const currentSearch = this.searchTerm.trim();
      let rows: any[];

      if (
        currentSearch === this.lastAppliedSearchTerm &&
        this.donations.length >= this.totalDonations
      ) {
        rows = this.filteredDonations;
      } else {
        const initialLimit =
          currentSearch === this.lastAppliedSearchTerm && this.totalDonations > 0
            ? this.totalDonations
            : 10000;
        const response: any = await firstValueFrom(
          this.adminService.getDonations(1, initialLimit, currentSearch, false)
        );
        rows = response?.donations || [];
        const actualTotal = response?.pagination?.total || rows.length;
        if (actualTotal > rows.length) {
          const fullResponse: any = await firstValueFrom(
            this.adminService.getDonations(1, actualTotal, currentSearch, false)
          );
          rows = fullResponse?.donations || rows;
        }
      }

      if (rows.length === 0) {
        this.exportErrorMessage = 'No matching donations found to export.';
        return;
      }

      const completedRows = rows.filter(d => (d.paymentStatus || '').toLowerCase() === 'completed');
      const totalListedText = this.reportExportService.formatCurrencyTotals(
        rows,
        d => d.currency,
        d => d.amount
      );
      const summaryLines = [
        `Total Amount (All Listed): ${totalListedText}`
      ];
      if (completedRows.length !== rows.length) {
        const completedTotalText = this.reportExportService.formatCurrencyTotals(
          completedRows,
          d => d.currency,
          d => d.amount
        );
        summaryLines.unshift(`Completed (${completedRows.length}): ${completedTotalText}`);
      }

      await this.reportExportService.export(format, {
        fileName: this.reportExportService.buildFileName('donations-report', currentSearch.length > 0),
        sheetName: 'Donations',
        title: 'Donations Report',
        subtitle: 'May I Help You Foundation - Admin Panel',
        filterSummary: currentSearch
          ? `Filter Applied: Search = "${currentSearch}"`
          : 'Filter Applied: None (all donations)',
        summaryLines,
        accentColor: '#1b5e20',
        rows,
        columns: [
          { header: 'Donor Name', value: d => d.donorName || '', width: 22 },
          { header: 'Phone', value: d => d.phone || '', width: 16 },
          { header: 'Email', value: d => d.email || '', width: 26 },
          { header: 'City', value: d => d.city || '', width: 16 },
          { header: 'Currency', value: d => d.currency || 'INR', width: 10, align: 'center' },
          { header: 'Amount', value: d => Number(d.amount), width: 14, type: 'number', format: '#,##0.00', align: 'right' },
          { header: 'Mode', value: d => (this.isAutoPay(d) ? 'Monthly Auto-Pay' : 'One-Time'), width: 18, align: 'center' },
          { header: 'Status', value: d => this.reportExportService.titleCase(d.paymentStatus), width: 14, align: 'center' },
          { header: 'Transaction ID', value: d => d.transactionId || '', width: 24 },
          { header: 'Date', value: d => this.reportExportService.formatDateTime(d.createdAt), width: 22 },
          { header: 'Message', value: d => d.message || '', width: 28 }
        ],
        pdfColumns: [
          { header: 'Donor Name', value: d => d.donorName || '-', width: 32 },
          {
            header: 'Contact',
            value: d => [d.phone, d.email].filter(Boolean).join('\n') || '-',
            width: 44
          },
          { header: 'City', value: d => d.city || '-', width: 22 },
          {
            header: 'Amount',
            value: d => `${d.currency || 'INR'} ${Number(d.amount || 0).toFixed(2)}`,
            align: 'right',
            width: 24
          },
          { header: 'Mode', value: d => (this.isAutoPay(d) ? 'Monthly Auto-Pay' : 'One-Time'), align: 'center', width: 24 },
          { header: 'Status', value: d => this.reportExportService.titleCase(d.paymentStatus) || '-', align: 'center', width: 20 },
          { header: 'Transaction ID', value: d => d.transactionId || '-', width: 38 },
          { header: 'Date', value: d => this.reportExportService.formatDateTime(d.createdAt) || '-', width: 32 },
          { header: 'Message', value: d => d.message || '-', width: 37 }
        ]
      });
    } catch (error) {
      console.error('Error exporting donations report:', error);
      this.exportErrorMessage = 'Failed to download donations report. Please try again.';
    } finally {
      this.isExportingDonations = false;
    }
  }

  async exportSubscriptions(format: ReportFormat): Promise<void> {
    if (this.isExportingSubscriptions) {
      return;
    }
    this.subscriptionExportErrorMessage = '';
    const rows = this.filteredSubscriptions;
    if (!rows || rows.length === 0) {
      this.subscriptionExportErrorMessage = 'No matching subscriptions found to export.';
      return;
    }

    this.isExportingSubscriptions = true;
    try {
      const filters: string[] = [];
      if (this.subscriptionStatusFilter !== 'all') {
        filters.push(`Status = "${this.reportExportService.titleCase(this.subscriptionStatusFilter)}"`);
      }
      const search = this.subscriptionSearchTerm.trim();
      if (search) {
        filters.push(`Search = "${search}"`);
      }

      const totalAmountText = this.reportExportService.formatCurrencyTotals(
        rows,
        s => s.currency,
        s => s.amount
      );
      const summaryLines = [`Total Plan Amount (Listed): ${totalAmountText}`];
      const activeRows = rows.filter(s => (s.status || '').toLowerCase() === 'active');
      if (this.subscriptionStatusFilter === 'all' && activeRows.length > 0) {
        const activeAmountText = this.reportExportService.formatCurrencyTotals(
          activeRows,
          s => s.currency,
          s => s.amount
        );
        summaryLines.unshift(`Active (${activeRows.length}): ${activeAmountText}`);
      }

      await this.reportExportService.export(format, {
        fileName: this.reportExportService.buildFileName('razorpay-subscriptions-report', this.hasSubscriptionFilter),
        sheetName: 'Subscriptions',
        title: 'Razorpay Subscriptions Report',
        subtitle: 'May I Help You Foundation - Admin Panel',
        filterSummary: filters.length > 0
          ? `Filters Applied: ${filters.join(', ')}`
          : 'Filters Applied: None (all subscriptions)',
        summaryLines,
        accentColor: '#574385',
        rows,
        columns: [
          { header: 'Subscription ID', value: s => s.id || '', width: 22 },
          { header: 'Plan ID', value: s => s.plan_id || '', width: 20 },
          { header: 'Created Date', value: s => this.reportExportService.formatShortDate(s.created_at), width: 15 },
          { header: 'Donor Name', value: s => s.donorName || '', width: 20 },
          { header: 'Phone', value: s => s.phone || '', width: 15 },
          { header: 'Email', value: s => s.email || '', width: 25 },
          { header: 'City', value: s => s.city || '', width: 15 },
          { header: 'Plan Name', value: s => s.planName || this.reportExportService.titleCase(s.period), width: 24 },
          { header: 'Currency', value: s => s.currency || 'INR', width: 10, align: 'center' },
          { header: 'Amount', value: s => Number(s.amount), width: 14, type: 'number', format: '#,##0.00', align: 'right' },
          { header: 'Status', value: s => this.reportExportService.titleCase(s.status), width: 15, align: 'center' },
          { header: 'Paid Cycles', value: s => Number(s.paid_count || 0), width: 13, type: 'number', format: '#,##0', align: 'center' },
          { header: 'Total Cycles', value: s => Number(s.total_count || 0), width: 13, type: 'number', format: '#,##0', align: 'center' },
          { header: 'Next Charge', value: s => this.reportExportService.formatDateTime(s.charge_at), width: 22 }
        ],
        pdfColumns: [
          {
            header: 'Subscription ID',
            value: s => [
              s.id || '-',
              s.plan_id ? `Plan: ${s.plan_id}` : '',
              s.created_at ? `Created: ${this.reportExportService.formatShortDate(s.created_at)}` : ''
            ].filter(Boolean).join('\n'),
            width: 56
          },
          {
            header: 'Donor Details',
            value: s => [s.donorName, s.phone, s.email, s.city].filter(Boolean).join('\n') || '-',
            width: 62
          },
          {
            header: 'Plan & Amount',
            value: s => `${s.currency || 'INR'} ${Number(s.amount || 0).toFixed(2)}\n${s.planName || this.reportExportService.titleCase(s.period) || '-'}`,
            width: 54
          },
          {
            header: 'Status',
            value: s => this.reportExportService.titleCase(s.status) || '-',
            align: 'center',
            width: 28
          },
          {
            header: 'Cycles (Paid)',
            value: s => `${s.paid_count || 0} / ${s.total_count || 0}`,
            align: 'center',
            width: 29
          },
          {
            header: 'Next Charge',
            value: s => s.charge_at
              ? `${this.reportExportService.formatShortDate(s.charge_at)}\n${this.reportExportService.formatTime(s.charge_at)}`
              : '-',
            width: 44
          }
        ]
      });
    } catch (error) {
      console.error('Error exporting subscriptions report:', error);
      this.subscriptionExportErrorMessage = 'Failed to download subscriptions report. Please try again.';
    } finally {
      this.isExportingSubscriptions = false;
    }
  }
}
