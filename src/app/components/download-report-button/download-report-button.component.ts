import { CommonModule } from '@angular/common';
import { Component, ElementRef, EventEmitter, HostListener, Input, Output } from '@angular/core';
import { ReportFormat } from '../../services/report-export.service';

@Component({
  selector: 'app-download-report-button',
  imports: [CommonModule],
  templateUrl: './download-report-button.component.html',
  styleUrl: './download-report-button.component.css'
})
export class DownloadReportButtonComponent {
  @Input() disabled: boolean = false;
  @Input() isLoading: boolean = false;
  @Input() recordCount: number = 0;
  @Input() recordLabel: string = 'records';
  @Input() isFiltered: boolean = false;
  @Input() buttonLabel: string = 'Download Report';
  @Input() variant: 'primary' | 'outline' = 'primary';
  @Input() align: 'start' | 'end' = 'end';

  @Output() download = new EventEmitter<ReportFormat>();

  isOpen: boolean = false;

  constructor(private elementRef: ElementRef<HTMLElement>) {}

  toggleMenu(event: MouseEvent): void {
    event.stopPropagation();
    if (this.disabled || this.isLoading) {
      return;
    }
    this.isOpen = !this.isOpen;
  }

  selectFormat(format: ReportFormat, event: MouseEvent): void {
    event.stopPropagation();
    this.isOpen = false;
    if (this.disabled || this.isLoading) {
      return;
    }
    this.download.emit(format);
  }

  get summaryText(): string {
    const noun = this.recordCount === 1 ? this.singularize(this.recordLabel) : this.recordLabel;
    if (this.isFiltered) {
      return `Export ${this.recordCount} filtered ${noun}`;
    }
    return `Export ${this.recordCount} ${noun}`;
  }

  private singularize(label: string): string {
    return label.endsWith('s') ? label.slice(0, -1) : label;
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (this.isOpen && !this.elementRef.nativeElement.contains(event.target as Node)) {
      this.isOpen = false;
    }
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.isOpen) {
      this.isOpen = false;
    }
  }
}
