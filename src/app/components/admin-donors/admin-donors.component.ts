import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminServiceService } from '../../services/admin-service.service';
import { ReportExportService, ReportFormat } from '../../services/report-export.service';
import { DownloadReportButtonComponent } from '../download-report-button/download-report-button.component';

@Component({
  selector: 'app-admin-donors',
  imports: [CommonModule, FormsModule, DownloadReportButtonComponent],
  templateUrl: './admin-donors.component.html',
  styleUrl: './admin-donors.component.css'
})
export class AdminDonorsComponent implements OnInit {

  donors:any[] = []
  filteredDonors: any[] = [];
  searchTerm: string = '';
  isExporting: boolean = false;
  exportErrorMessage: string = '';

  constructor(
    private adminService: AdminServiceService,
    private reportExportService: ReportExportService
  ) { }

  ngOnInit(): void {
    this.getDonors();
  }

  getDonors() {
    this.adminService.getDonors().subscribe({
      next: (response: any) => {
        this.donors = response || [];
        this.filteredDonors = this.donors;
      },
      error: (error) => console.error('Error fetching donors:', error)
    });
  }

  onSearch() {
    const term = this.searchTerm.toLowerCase();
    this.filteredDonors = this.donors.filter(donor => 
      (donor.name && donor.name.toLowerCase().includes(term)) ||
      (donor.city && donor.city.toLowerCase().includes(term)) ||
      (donor.bloodGroup && donor.bloodGroup.toLowerCase().includes(term))
    );
  }

  get hasFilter(): boolean {
    return this.searchTerm.trim().length > 0;
  }

  async exportDonors(format: ReportFormat): Promise<void> {
    if (this.isExporting) {
      return;
    }
    this.exportErrorMessage = '';
    const rows = this.filteredDonors;
    if (!rows || rows.length === 0) {
      this.exportErrorMessage = 'No matching donors found to export.';
      return;
    }

    this.isExporting = true;
    try {
      const search = this.searchTerm.trim();
      const bloodDonorCount = rows.filter(d => !!d.isBloodDonor).length;

      await this.reportExportService.export(format, {
        fileName: this.reportExportService.buildFileName('donors-report', this.hasFilter),
        sheetName: 'Donors',
        title: 'Donors List Report',
        subtitle: 'May I Help You Foundation - Admin Panel',
        filterSummary: search
          ? `Filter Applied: Search = "${search}"`
          : 'Filter Applied: None (all donors)',
        summaryLines: [
          `Total Donors: ${rows.length}`,
          `Blood Donors: ${bloodDonorCount}`
        ],
        accentColor: '#1b5e20',
        rows,
        columns: [
          { header: 'Name', value: d => d.name || '', width: 24 },
          { header: 'Phone', value: d => d.phone || '', width: 16 },
          { header: 'Email', value: d => d.email || '', width: 28 },
          { header: 'City', value: d => d.city || '', width: 18 },
          { header: 'Blood Donor', value: d => (d.isBloodDonor ? 'Yes' : 'No'), width: 14, align: 'center' },
          { header: 'Blood Group', value: d => d.bloodGroup || '-', width: 14, align: 'center' },
          { header: 'Registered Date', value: d => this.reportExportService.formatDateTime(d.createdAt), width: 24 }
        ],
        pdfColumns: [
          { header: 'Name', value: d => d.name || '-', width: 48 },
          {
            header: 'Contact Info',
            value: d => [d.phone, d.email].filter(Boolean).join('\n') || '-',
            width: 72
          },
          { header: 'City', value: d => d.city || '-', width: 38 },
          { header: 'Blood Donor', value: d => (d.isBloodDonor ? 'Yes' : 'No'), align: 'center', width: 28 },
          { header: 'Blood Group', value: d => d.bloodGroup || '-', align: 'center', width: 28 },
          { header: 'Registered Date', value: d => this.reportExportService.formatDateTime(d.createdAt) || '-', width: 59 }
        ]
      });
    } catch (error) {
      console.error('Error exporting donors report:', error);
      this.exportErrorMessage = 'Failed to download donors report. Please try again.';
    } finally {
      this.isExporting = false;
    }
  }
}
