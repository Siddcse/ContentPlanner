'use client';

import { useRef, useState } from 'react';
import { Download, FileSpreadsheet, Loader2, Upload, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export interface CsvImportResult {
  createdCount?: number;
  updatedCount?: number;
  skippedCount?: number;
  skippedItems?: Array<{ row?: number; name?: string; reason?: string }>;
}

interface CsvImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  sampleFileName: string;
  sampleHeaders: string[];
  sampleRows: string[][];
  onImport: (rows: Array<Record<string, string>>) => Promise<CsvImportResult>;
  onSuccess?: () => void;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function normalizeHeader(h: string, hasPluralTasks = false): string {
  if (h.trim() === '#') return 'rowOrder';
  const clean = h.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  if (clean === 'tasks') return 'title';
  if (clean === 'task') return hasPluralTasks ? 'workStatus' : 'title';

  const map: Record<string, string> = {
    customers: 'name',
    customer: 'name',
    clientname: 'name',
    employee: 'name',
    employeename: 'name',
    companyname: 'companyName',
    company: 'companyName',
    email: 'email',
    emailaddress: 'email',
    mobile: 'phone',
    phone: 'phone',
    phonenumber: 'phone',
    designation: 'profession',
    profession: 'profession',
    department: 'department',
    userrole: 'role',
    role: 'role',
    employeeid: 'employeeNumber',
    employeenumber: 'employeeNumber',
    hourlyrate: 'hourlyRate',
    hr: 'hourlyRate',
    id: 'externalId',
    tasktitle: 'title',
    taskwork: 'taskTitle',
    title: 'title',
    client: 'clientName',
    project: 'projectName',
    projectname: 'projectName',
    assigned: 'assignee',
    assignee: 'assignee',
    assigneeemail: 'assigneeEmail',
    assigneename: 'assigneeName',
    priority: 'priority',
    status: 'status',
    workstatus: 'workStatus',
    taskstatus: 'workStatus',
    taskcategory: 'category',
    hourslogged: 'hoursLogged',
    completedon: 'completedOn',
    scheduleddate: 'scheduledDate',
    startdate: 'startDate',
    duedate: 'dueDate',
    deadline: 'dueDate',
    date: 'date',
    created: 'created',
    addedby: 'addedBy',
    code: 'code',
    progress: 'progress',
    description: 'description',
    startedat: 'startedAt',
    starttime: 'startedAt',
    endedat: 'endedAt',
    endtime: 'endedAt',
    duration: 'duration',
    totallogged: 'totalLogged',
    totalworkhour: 'totalWorkHour',
    totalminutes: 'durationMinutes',
    durationseconds: 'durationSeconds',
    durationminutes: 'durationMinutes',
    work: 'taskTitle',
  };
  return map[clean] || h.trim();
}

function parseCsvText(text: string): {
  headers: string[];
  rows: Array<Record<string, string>>;
} {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) return { headers: [], rows: [] };

  const rawHeaders = parseCsvLine(lines[0]);
  const hasPluralTasks = rawHeaders.some(
    (h) => h.trim().toLowerCase().replace(/[^a-z0-9]/g, '') === 'tasks'
  );
  const normalizedHeaders = rawHeaders.map((h) => normalizeHeader(h, hasPluralTasks));

  const rows: Array<Record<string, string>> = [];
  for (let i = 1; i < lines.length; i += 1) {
    const values = parseCsvLine(lines[i]);
    const obj: Record<string, string> = {};
    let hasValue = false;
    normalizedHeaders.forEach((key, idx) => {
      const val = values[idx] ?? '';
      if (val) hasValue = true;
      obj[key] = val;
    });
    if (hasValue) rows.push(obj);
  }

  return { headers: rawHeaders, rows };
}

export function CsvImportDialog({
  open,
  onOpenChange,
  title,
  description,
  sampleFileName,
  sampleHeaders,
  sampleRows,
  onImport,
  onSuccess,
}: CsvImportDialogProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [rawHeaders, setRawHeaders] = useState<string[]>([]);
  const [parsedRows, setParsedRows] = useState<Array<Record<string, string>>>([]);
  const [submitting, setSubmitting] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [result, setResult] = useState<CsvImportResult | null>(null);

  const resetState = () => {
    setFileName('');
    setRawHeaders([]);
    setParsedRows([]);
    setProgressText('');
    setResult(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) resetState();
    onOpenChange(nextOpen);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) {
      toast.error('Please upload a .csv file');
      return;
    }
    const text = await file.text();
    const { headers, rows } = parseCsvText(text);
    if (rows.length === 0) {
      toast.error('No valid rows found in CSV');
      return;
    }
    setFileName(file.name);
    setRawHeaders(headers);
    setParsedRows(rows);
    setResult(null);
  };

  const handleDownloadSample = () => {
    const escape = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
    const csv = [
      sampleHeaders.map(escape).join(','),
      ...sampleRows.map((r) => r.map(escape).join(',')),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = sampleFileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSubmit = async () => {
    if (parsedRows.length === 0) return;
    setSubmitting(true);
    setProgressText('');
    try {
      const CHUNK_SIZE = 500;
      const total = parsedRows.length;
      const agg: CsvImportResult = {
        createdCount: 0,
        updatedCount: 0,
        skippedCount: 0,
        skippedItems: [],
      };

      for (let i = 0; i < total; i += CHUNK_SIZE) {
        const chunk = parsedRows.slice(i, i + CHUNK_SIZE);
        if (total > CHUNK_SIZE) {
          setProgressText(`Importing ${Math.min(i + chunk.length, total)} / ${total}...`);
        }
        const res = await onImport(chunk);
        agg.createdCount = (agg.createdCount ?? 0) + (res.createdCount ?? 0);
        agg.updatedCount = (agg.updatedCount ?? 0) + (res.updatedCount ?? 0);
        agg.skippedCount = (agg.skippedCount ?? 0) + (res.skippedCount ?? 0);
        if (Array.isArray(res.skippedItems) && (agg.skippedItems?.length ?? 0) < 100) {
          agg.skippedItems?.push(...res.skippedItems.slice(0, 100 - (agg.skippedItems?.length ?? 0)));
        }
      }

      setResult(agg);
      toast.success(
        `Imported: ${agg.createdCount ?? 0} created${agg.updatedCount ? `, ${agg.updatedCount} updated` : ''}${agg.skippedCount ? `, ${agg.skippedCount} skipped` : ''}`
      );
      onSuccess?.();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string; message?: string } } })
          ?.response?.data?.error ||
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message ||
        'Failed to import CSV';
      toast.error(msg);
    } finally {
      setSubmitting(false);
      setProgressText('');
    }
  };

  const previewKeys = parsedRows[0] ? Object.keys(parsedRows[0]).slice(0, 5) : [];

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="w-[calc(100%-2rem)] overflow-hidden border-[#e1e6dc] bg-[#fefffb] sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[#1d2d22]">
            <FileSpreadsheet className="h-5 w-5 text-[#244530]" />
            <span>{title}</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-[#546359]">
            {description}
          </DialogDescription>
        </DialogHeader>

        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[#d5ded1] bg-[#f7f9f3] p-4">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#1d2d22]">
                {fileName ? `${fileName} (${parsedRows.length} rows)` : 'Choose a .csv file to upload'}
              </p>
              <p className="mt-0.5 text-[11px] text-[#546359]">
                Supported columns: {sampleHeaders.join(', ')}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDownloadSample}
                className="h-8 gap-1.5 border-[#e1e6dc] bg-[#fefffb] text-xs"
              >
                <Download className="h-3.5 w-3.5" />
                Sample CSV
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                className="h-8 gap-1.5 bg-[#244530] text-xs text-white hover:bg-[#1d2d22]"
              >
                <Upload className="h-3.5 w-3.5" />
                Select CSV
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          </div>

          {parsedRows.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-[#e1e6dc]">
              <div className="border-b border-[#e1e6dc] bg-[#f7f9f3] px-3 py-2 text-[11px] font-semibold text-[#546359]">
                Preview ({Math.min(5, parsedRows.length)} of {parsedRows.length} rows • {rawHeaders.length} columns)
              </div>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-[#f7f9f3]/50">
                      {previewKeys.map((k) => (
                        <TableHead key={k} className="whitespace-nowrap px-3 py-2 text-[11px] font-semibold text-[#546359]">
                          {k}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {parsedRows.slice(0, 5).map((row, idx) => (
                      <TableRow key={idx} className="border-[#e1e6dc]">
                        {previewKeys.map((k) => (
                          <TableCell key={k} className="max-w-[140px] truncate px-3 py-2 text-xs text-[#1d2d22]">
                            {row[k] || '—'}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          {result && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Import complete: {result.createdCount ?? 0} created
                {result.updatedCount ? `, ${result.updatedCount} updated` : ''}
                {result.skippedCount ? `, ${result.skippedCount} skipped` : ''}.
              </span>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => handleClose(false)}
            className="border-[#e1e6dc]"
          >
            {result ? 'Close' : 'Cancel'}
          </Button>
          {!result && (
            <Button
              type="button"
              disabled={parsedRows.length === 0 || submitting}
              onClick={handleSubmit}
              className="gap-1.5 bg-[#ddf78c] font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              {progressText || `Import ${parsedRows.length > 0 ? `${parsedRows.length} Rows` : ''}`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
