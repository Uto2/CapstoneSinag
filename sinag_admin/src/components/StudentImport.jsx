import { useState, useRef } from 'react';
import { Download, UploadCloud, CheckCircle2, AlertCircle, FileSpreadsheet } from 'lucide-react';
import api from '../api';

function downloadCsv(filename, rows) {
  const quote = (value) => {
    let text = String(value ?? '');
    if (/^[=+@\-\t\r]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  const blob = new Blob(['\ufeff' + rows.map((row) => row.map(quote).join(',')).join('\r\n')], {
    type: 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function StudentImport({ onCreated }) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [created, setCreated] = useState(null);
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef(null);

  async function downloadWorkbook() {
    setErrors([]);
    try {
      const response = await api.get('/api/v1/admin/users/bulk-create/', { responseType: 'blob' });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'sinag_student_template.xlsx';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setErrors(['Unable to download the Excel template. Check your connection and try again.']);
    }
  }

  async function upload(previewOnly) {
    setBusy(true);
    setErrors([]);
    const form = new FormData();
    form.append('file', file);
    form.append('preview', String(previewOnly));
    try {
      const { data } = await api.post('/api/v1/admin/users/bulk-create/', form);
      if (previewOnly) {
        setPreview(data.students);
      } else {
        setCreated(data.created_users);
        setPreview(null);
        setFile(null);
        if (onCreated) onCreated();
      }
    } catch (error) {
      setPreview(null);
      const data = error.response?.data;
      setErrors(
        data?.errors?.map((row) => `Row ${row.row}: ${row.error}`) || [
          data?.error || 'Import failed. Please verify the CSV format and try again.',
        ]
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="school-import-layout">
      {/* Step 1: Template & Requirements */}
      <div className="section-card" style={{ marginBottom: 0 }}>
        <div className="section-header" style={{ marginBottom: 14 }}>
          <div>
            <div className="section-title">1. Prepare Student Roster</div>
            <div className="section-subtitle">Required columns and formatting rules</div>
          </div>
          <span className="chip">Max 1,000 rows · 2 MB</span>
        </div>

        <div
          style={{
            background: 'var(--bg-darker)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius)',
            padding: '12px 14px',
            marginBottom: 14,
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 6 }}>
            Required CSV Header
          </div>
          <code style={{ fontSize: 12.5, color: 'var(--cyan)', fontWeight: 600 }}>
            lrn,first_name,last_name,email
          </code>
        </div>

        <ul
          style={{
            paddingLeft: 18,
            fontSize: 12.5,
            color: 'var(--text-secondary)',
            lineHeight: 1.65,
            marginBottom: 18,
          }}
        >
          <li>
            <strong>LRN</strong> must be exactly 12 digits (format the column as <em>Text</em> in Excel to preserve leading zeros).
          </li>
          <li>Each student receives a temporary password required to be changed on first sign-in.</li>
          <li>Credentials are provided as a downloadable CSV after creation (no emails are sent to students).</li>
        </ul>

        <button type="button" className="btn btn-primary btn-full" onClick={downloadWorkbook} style={{ marginBottom: 10 }}>
          <Download size={15} /> Download Excel Template
        </button>
        <button
          type="button"
          className="btn btn-outline btn-full"
          onClick={() =>
            downloadCsv('sinag_student_template.csv', [['lrn', 'first_name', 'last_name', 'email']])
          }
        >
          <Download size={15} /> Download Blank CSV Template
        </button>
      </div>

      {/* Step 2: Upload, Validate & Provision */}
      <div className="section-card" style={{ marginBottom: 0 }}>
        <div className="section-header" style={{ marginBottom: 14 }}>
          <div>
            <div className="section-title">2. Validate &amp; Create Accounts</div>
            <div className="section-subtitle">Preview your roster before committing changes</div>
          </div>
        </div>

        <div
          className="dropzone"
          onClick={() => !busy && fileInputRef.current?.click()}
          style={{ padding: '28px 20px', marginBottom: 16 }}
        >
          <input
            ref={fileInputRef}
            id="students-csv"
            type="file"
            accept=".csv,.xlsx"
            disabled={busy}
            style={{ display: 'none' }}
            onChange={(e) => {
              const selected = e.target.files?.[0] || null;
              setFile(selected);
              setPreview(null);
              setCreated(null);
              setErrors([]);
            }}
          />
          <div className="dropzone-icon">
            {file ? <FileSpreadsheet size={32} /> : <UploadCloud size={32} />}
          </div>
          <div className="dropzone-text">
            {file ? file.name : 'Select an Excel workbook or UTF-8 CSV'}
          </div>
          <div className="dropzone-sub">
            {file ? `${(file.size / 1024).toFixed(1)} KB selected` : 'Supports .xlsx and .csv files up to 2 MB'}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!file || busy}
            onClick={() => upload(true)}
          >
            {busy ? 'Validating roster...' : 'Validate & Preview Roster'}
          </button>
          {file && (
            <button
              type="button"
              className="btn btn-outline"
              disabled={busy}
              onClick={() => {
                setFile(null);
                setPreview(null);
                setErrors([]);
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
            >
              Clear
            </button>
          )}
        </div>

        {errors.length > 0 && (
          <div className="alert-banner error" role="alert" style={{ marginTop: 16, marginBottom: 0 }}>
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700, marginBottom: 4 }}>
                Validation failed — no accounts were created
              </div>
              <ul style={{ paddingLeft: 18, fontSize: 12.5 }}>
                {errors.map((error, i) => (
                  <li key={i}>{error}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {preview && (
          <div style={{ marginTop: 18 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 10,
              }}
            >
              <span className="badge badge-green">
                <CheckCircle2 size={13} /> {preview.length} students validated &amp; ready
              </span>
              <button
                type="button"
                className="btn btn-success btn-sm"
                disabled={busy}
                onClick={() => upload(false)}
              >
                Create {preview.length} Accounts
              </button>
            </div>
            <div className="table-wrap" style={{ maxHeight: 300, overflowY: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Row</th>
                    <th>LRN</th>
                    <th>Student Name</th>
                    <th>Email</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.map((row) => (
                    <tr key={row.row}>
                      <td style={{ color: 'var(--text-muted)' }}>#{row.row}</td>
                      <td className="mono" style={{ fontSize: 12.5 }}>{row.lrn}</td>
                      <td style={{ fontWeight: 600 }}>
                        {row.first_name} {row.last_name}
                      </td>
                      <td style={{ color: 'var(--text-secondary)' }}>{row.email}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {created && (
          <div className="alert-banner success" role="status" style={{ marginTop: 18, marginBottom: 0 }}>
            <CheckCircle2 size={20} style={{ flexShrink: 0, marginTop: 2 }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4 }}>
                Created {created.length} student account{created.length === 1 ? '' : 's'}
              </div>
              <p style={{ color: 'var(--text-secondary)', fontSize: 12.5, marginBottom: 12 }}>
                Download the generated credentials CSV now and distribute the temporary passwords to your students.
              </p>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() =>
                  downloadCsv('sinag_student_credentials.csv', [
                    ['lrn', 'first_name', 'last_name', 'email', 'username', 'temporary_password'],
                    ...created.map((row) => [
                      row.lrn,
                      row.first_name,
                      row.last_name,
                      row.email,
                      row.username,
                      row.temporary_password,
                    ]),
                  ])
                }
              >
                <Download size={14} /> Download Credentials CSV
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
