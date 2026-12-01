import { useState, useRef } from 'react';
import {
  Download,
  UploadCloud,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  Printer,
  Copy,
  Check,
  GraduationCap,
  Users,
  Mail,
  RotateCcw,
  KeyRound,
} from 'lucide-react';
import api from '../api';

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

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

function printCredentialHandout(rows, role, schoolName) {
  if (!rows?.length) return;
  const w = window.open('', '_blank', 'width=900,height=920');
  if (!w) {
    window.print();
    return;
  }
  const isTeacher = role === 'teacher';
  const dateStr = new Date().toLocaleDateString('en-PH', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const displaySchool = schoolName || rows[0]?.school || 'SINAG School Workspace';

  const bodyContent = isTeacher
    ? `
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Teacher Name</th>
            <th>Teacher ID</th>
            <th>Username</th>
            <th>Email</th>
            <th>Onboarding</th>
          </tr>
        </thead>
        <tbody>
          ${rows
            .map(
              (r, i) => `
            <tr>
              <td>${i + 1}</td>
              <td><strong>${esc(r.full_name || `${r.first_name} ${r.last_name}`)}</strong></td>
              <td class="mono">${esc(r.teacher_id_number || '—')}</td>
              <td class="mono">${esc(r.username)}</td>
              <td>${esc(r.email)}</td>
              <td><span class="pill-green">Welcome email sent</span></td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>`
    : `
      <div class="slip-grid">
        ${rows
          .map(
            (r) => `
          <div class="slip">
            <div class="slip-accent"></div>
            <div class="slip-inner">
              <div class="slip-top">
                <span class="slip-brand">SINAG · STUDENT LOGIN SLIP</span>
                <span class="slip-lrn mono">LRN ${esc(r.lrn)}</span>
              </div>
              <div class="slip-name">${esc(r.full_name || `${r.first_name} ${r.last_name}`)}</div>
              <div class="slip-school">${esc(displaySchool)}</div>
              <div class="cred-box">
                <div class="cred-row">
                  <span>Username</span>
                  <strong class="mono">${esc(r.username)}</strong>
                </div>
                <div class="cred-row">
                  <span>Temporary Password</span>
                  <strong class="mono pwd">${esc(r.temporary_password)}</strong>
                </div>
              </div>
              <div class="slip-note">Sign in on the SINAG Student App and create your private password on first login.</div>
            </div>
          </div>`
          )
          .join('')}
      </div>`;

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>SINAG ${isTeacher ? 'Teacher Roster' : 'Student Login Slips'} · ${esc(displaySchool)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      color: #0f172a;
      background: #f8fafc;
      margin: 0;
      padding: 24px;
      line-height: 1.45;
    }
    .page { max-width: 820px; margin: 0 auto; }
    .header {
      background: #0f172a;
      color: #ffffff;
      border-radius: 16px;
      padding: 20px 24px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 4px solid #f59e0b;
      margin-bottom: 20px;
    }
    .h-title { font-size: 18px; font-weight: 800; letter-spacing: -0.01em; }
    .h-sub { font-size: 12.5px; color: #cbd5e1; margin-top: 2px; }
    .h-badge {
      background: rgba(245, 158, 11, 0.18);
      color: #fbbf24;
      border: 1px solid rgba(251, 191, 36, 0.45);
      padding: 5px 12px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 700;
      white-space: nowrap;
    }
    .mono { font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; }
    .slip-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
    }
    .slip {
      background: #ffffff;
      border: 1.5px dashed #cbd5e1;
      border-radius: 14px;
      overflow: hidden;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .slip-accent {
      height: 4px;
      background: linear-gradient(90deg, #0f172a 0%, #2563eb 50%, #f59e0b 100%);
    }
    .slip-inner { padding: 14px 16px; }
    .slip-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      margin-bottom: 8px;
    }
    .slip-brand {
      font-size: 9.5px;
      font-weight: 800;
      letter-spacing: 0.08em;
      color: #d97706;
    }
    .slip-lrn { font-size: 10.5px; color: #64748b; font-weight: 600; }
    .slip-name { font-size: 15px; font-weight: 800; color: #0f172a; }
    .slip-school { font-size: 11.5px; color: #64748b; margin-top: 1px; margin-bottom: 10px; }
    .cred-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 8px 11px;
    }
    .cred-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      padding: 4px 0;
      font-size: 12px;
    }
    .cred-row + .cred-row { border-top: 1px solid #e2e8f0; margin-top: 3px; padding-top: 6px; }
    .cred-row span { color: #64748b; }
    .cred-row strong { color: #0f172a; font-size: 12.5px; }
    .cred-row strong.pwd {
      background: #fef3c7;
      color: #92400e;
      padding: 2px 7px;
      border-radius: 6px;
    }
    .slip-note { font-size: 10.5px; color: #64748b; margin-top: 9px; }
    table {
      width: 100%;
      border-collapse: collapse;
      background: #ffffff;
      border-radius: 12px;
      overflow: hidden;
      border: 1px solid #e2e8f0;
    }
    th {
      text-align: left;
      background: #f1f5f9;
      color: #475569;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      padding: 10px 12px;
      border-bottom: 1px solid #cbd5e1;
    }
    td { padding: 10px 12px; font-size: 12.5px; border-bottom: 1px solid #f1f5f9; }
    .pill-green {
      display: inline-block;
      background: #ecfdf5;
      color: #047857;
      border: 1px solid #a7f3d0;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      padding: 2px 8px;
    }
    @media print {
      body { background: #ffffff; padding: 8px; }
      .header { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .slip-accent, .cred-row strong.pwd, .pill-green { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
  <div class="page">
    <div class="header">
      <div>
        <div class="h-title">SINAG · ${isTeacher ? 'Provisioned Teacher Accounts' : 'Student Login Credential Slips'}</div>
        <div class="h-sub">${esc(displaySchool)} &middot; Generated ${esc(dateStr)}</div>
      </div>
      <span class="h-badge">${rows.length} ${isTeacher ? (rows.length === 1 ? 'Teacher' : 'Teachers') : rows.length === 1 ? 'Student' : 'Students'}</span>
    </div>
    ${bodyContent}
  </div>
  <script>window.onload = function () { setTimeout(function () { window.print(); }, 180); };</script>
</body>
</html>`;
  w.document.open();
  w.document.write(html);
  w.document.close();
}

export default function StudentImport({ onCreated, schoolName = '' }) {
  const [role, setRole] = useState('student');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [created, setCreated] = useState(null);
  const [createdRole, setCreatedRole] = useState('student');
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const fileInputRef = useRef(null);

  const isTeacher = role === 'teacher';

  function switchRole(nextRole) {
    if (nextRole === role || busy) return;
    setRole(nextRole);
    setFile(null);
    setPreview(null);
    setCreated(null);
    setErrors([]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function resetBatch() {
    setFile(null);
    setPreview(null);
    setCreated(null);
    setErrors([]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function copyCredentials(row, key) {
    const text = `Name: ${row.full_name || `${row.first_name} ${row.last_name}`}\nUsername: ${row.username}${
      row.temporary_password ? `\nTemporary Password: ${row.temporary_password}` : ''
    }`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? '' : prev)), 1800);
    } catch {
      /* Ignore clipboard errors */
    }
  }

  async function downloadWorkbook() {
    setErrors([]);
    try {
      const response = await api.get(`/api/v1/admin/users/bulk-create/?role=${role}`, {
        responseType: 'blob',
      });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = isTeacher ? 'sinag_teacher_template.xlsx' : 'sinag_student_template.xlsx';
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
    form.append('role', role);
    form.append('preview', String(previewOnly));
    try {
      const { data } = await api.post('/api/v1/admin/users/bulk-create/', form);
      if (previewOnly) {
        setPreview(data.users || data.students || []);
      } else {
        setCreated(data.created_users || []);
        setCreatedRole(data.role || role);
        setPreview(null);
        setFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
        if (onCreated) onCreated();
      }
    } catch (error) {
      setPreview(null);
      const data = error.response?.data;
      setErrors(
        data?.errors?.map((row) => `Row ${row.row}: ${row.error}`) || [
          data?.error || 'Import failed. Please verify the file format and try again.',
        ]
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      {/* ── ROLE SWITCHER BAR ── */}
      <div className="bulk-role-bar">
        <div className="segmented-tabs">
          <button
            type="button"
            className={`segmented-tab${!isTeacher ? ' active' : ''}`}
            onClick={() => switchRole('student')}
            disabled={busy}
          >
            <GraduationCap size={15} /> Bulk Students (LRN)
          </button>
          <button
            type="button"
            className={`segmented-tab${isTeacher ? ' active' : ''}`}
            onClick={() => switchRole('teacher')}
            disabled={busy}
          >
            <Users size={15} /> Bulk Teachers (Unlimited)
          </button>
        </div>
        <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
          {isTeacher
            ? 'Teachers never count against student seats · Welcome emails sent automatically'
            : 'Students count toward your active plan seat cap · Printable login slips included'}
        </span>
      </div>

      {/* ── DESIGNED POST-IMPORT CREDENTIALS RESULT CARD ── */}
      {created && (
        <div className="bulk-result-card" role="status">
          <div className="bulk-result-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div className="bulk-result-icon">
                <CheckCircle2 size={24} />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <h3 className="bulk-result-title">
                    {created.length} {createdRole === 'teacher' ? 'Teacher' : 'Student'} Account
                    {created.length === 1 ? '' : 's'} Ready
                  </h3>
                  <span className="clean-receipt-paid">Provisioned</span>
                </div>
                <p className="bulk-result-sub">
                  {createdRole === 'teacher'
                    ? 'Official welcome emails with Teacher IDs and temporary passwords are on their way to each teacher.'
                    : 'Print cut-out student login slips or export the CSV below. Temporary passwords are shown once.'}
                </p>
              </div>
            </div>

            <button type="button" className="btn btn-outline btn-sm" onClick={resetBatch}>
              <RotateCcw size={14} /> Import Another Batch
            </button>
          </div>

          <div className="bulk-result-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => printCredentialHandout(created, createdRole, schoolName)}
            >
              <Printer size={15} />{' '}
              {createdRole === 'teacher'
                ? 'Print / Save Teacher Roster (PDF)'
                : 'Print / Save Student Login Slips (PDF)'}
            </button>

            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                if (createdRole === 'teacher') {
                  downloadCsv('sinag_teacher_roster.csv', [
                    ['teacher_id', 'first_name', 'last_name', 'email', 'username', 'welcome_email'],
                    ...created.map((row) => [
                      row.teacher_id_number || '',
                      row.first_name,
                      row.last_name,
                      row.email,
                      row.username,
                      row.credentials_delivered ? 'Queued' : 'Not sent',
                    ]),
                  ]);
                } else {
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
                  ]);
                }
              }}
            >
              <Download size={15} />{' '}
              {createdRole === 'teacher' ? 'Download Roster CSV' : 'Download Credentials CSV'}
            </button>
          </div>

          <div className="table-wrap" style={{ maxHeight: 360, overflowY: 'auto', marginTop: 16 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>{createdRole === 'teacher' ? 'Teacher' : 'Student'}</th>
                  <th>{createdRole === 'teacher' ? 'Teacher ID' : 'LRN'}</th>
                  <th>Username</th>
                  {createdRole === 'teacher' ? <th>Email &amp; Delivery</th> : <th>Temporary Password</th>}
                  <th style={{ width: 96, textAlign: 'right' }}>Copy</th>
                </tr>
              </thead>
              <tbody>
                {created.map((row, idx) => {
                  const key = row.username || String(idx);
                  const isCopied = copiedKey === key;
                  return (
                    <tr key={key}>
                      <td>
                        <div style={{ fontWeight: 700 }}>
                          {row.full_name || `${row.first_name} ${row.last_name}`}
                        </div>
                        {createdRole !== 'teacher' && (
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{row.email}</div>
                        )}
                      </td>
                      <td className="mono" style={{ fontSize: 12.5 }}>
                        {createdRole === 'teacher' ? row.teacher_id_number || '—' : row.lrn}
                      </td>
                      <td className="mono" style={{ fontSize: 12.5, fontWeight: 600 }}>
                        {row.username}
                      </td>
                      {createdRole === 'teacher' ? (
                        <td>
                          <div style={{ fontSize: 12.5 }}>{row.email}</div>
                          <div
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              fontSize: 11,
                              color: row.credentials_delivered ? 'var(--green)' : 'var(--text-muted)',
                              marginTop: 2,
                            }}
                          >
                            <Mail size={11} />
                            <span>{row.credentials_delivered ? 'Welcome email queued' : 'Portal account active'}</span>
                          </div>
                        </td>
                      ) : (
                        <td>
                          <span className="cred-pill mono">
                            <KeyRound size={12} /> {row.temporary_password}
                          </span>
                        </td>
                      )}
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="cred-copy-btn"
                          onClick={() => copyCredentials(row, key)}
                        >
                          {isCopied ? <Check size={13} /> : <Copy size={13} />}
                          <span>{isCopied ? 'Copied' : 'Copy'}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── UPLOAD & VALIDATION WORKSPACE ── */}
      {!created && (
        <div className="school-import-layout">
          {/* Step 1: Template & Requirements */}
          <div className="section-card" style={{ marginBottom: 0 }}>
            <div className="section-header" style={{ marginBottom: 14 }}>
              <div>
                <div className="section-title">
                  1. Prepare {isTeacher ? 'Teacher' : 'Student'} Roster
                </div>
                <div className="section-subtitle">Required columns and formatting rules</div>
              </div>
              <span className="chip">{isTeacher ? 'Max 500 rows · 2 MB' : 'Max 1,000 rows · 2 MB'}</span>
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
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  color: 'var(--text-muted)',
                  textTransform: 'uppercase',
                  marginBottom: 6,
                }}
              >
                Required Excel Columns
              </div>
              <code style={{ fontSize: 12.5, color: 'var(--cyan)', fontWeight: 600 }}>
                {isTeacher ? 'first_name · last_name · email' : 'lrn · first_name · last_name · email'}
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
              {isTeacher ? (
                <>
                  <li>
                    <strong>Teachers are unlimited</strong> on every SINAG school subscription tier.
                  </li>
                  <li>Each teacher receives an automatic Teacher ID and welcome email with a temporary password.</li>
                  <li>Fill in the <strong>Roster</strong> sheet of the Excel template with unique valid emails.</li>
                </>
              ) : (
                <>
                  <li>
                    <strong>LRN</strong> must be exactly 12 digits (the Excel template pre-formats the LRN column as Text to preserve leading zeros).
                  </li>
                  <li>Each student receives a temporary password required to be changed on first sign-in.</li>
                  <li>Print cut-out student login slips (PDF) or export a roster right after import.</li>
                </>
              )}
            </ul>

            <button
              type="button"
              className="btn btn-primary btn-full"
              onClick={downloadWorkbook}
            >
              <Download size={15} /> Download {isTeacher ? 'Teacher' : 'Student'} Excel Template (.xlsx)
            </button>
          </div>

          {/* Step 2: Upload, Validate & Provision */}
          <div className="section-card" style={{ marginBottom: 0 }}>
            <div className="section-header" style={{ marginBottom: 14 }}>
              <div>
                <div className="section-title">
                  2. Validate &amp; Create {isTeacher ? 'Teacher' : 'Student'} Accounts
                </div>
                <div className="section-subtitle">Preview your Excel roster before committing changes</div>
              </div>
            </div>

            <div
              className="dropzone"
              onClick={() => !busy && fileInputRef.current?.click()}
              style={{ padding: '28px 20px', marginBottom: 16 }}
            >
              <input
                ref={fileInputRef}
                id="roster-csv"
                type="file"
                accept=".xlsx,.csv"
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
                {file
                  ? file.name
                  : `Select a ${isTeacher ? 'teacher' : 'student'} Excel workbook (.xlsx)`}
              </div>
              <div className="dropzone-sub">
                {file ? `${(file.size / 1024).toFixed(1)} KB selected` : 'Supports Excel .xlsx workbooks up to 2 MB'}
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
                  onClick={resetBatch}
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
                    gap: 10,
                    flexWrap: 'wrap',
                  }}
                >
                  <span className="badge badge-green">
                    <CheckCircle2 size={13} /> {preview.length} {isTeacher ? 'teachers' : 'students'} validated &amp; ready
                  </span>
                  <button
                    type="button"
                    className="btn btn-success btn-sm"
                    disabled={busy}
                    onClick={() => upload(false)}
                  >
                    {busy ? 'Creating...' : `Create ${preview.length} ${isTeacher ? 'Teacher' : 'Student'} Accounts`}
                  </button>
                </div>
                <div className="table-wrap" style={{ maxHeight: 300, overflowY: 'auto' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Row</th>
                        {!isTeacher && <th>LRN</th>}
                        <th>{isTeacher ? 'Teacher Name' : 'Student Name'}</th>
                        <th>Email</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.map((row) => (
                        <tr key={row.row}>
                          <td style={{ color: 'var(--text-muted)' }}>#{row.row}</td>
                          {!isTeacher && <td className="mono" style={{ fontSize: 12.5 }}>{row.lrn}</td>}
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
          </div>
        </div>
      )}
    </div>
  );
}
