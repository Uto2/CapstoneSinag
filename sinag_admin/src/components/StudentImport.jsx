import { useState } from 'react';
import api from '../api';
function downloadCsv(filename, rows) {
  const quote = value => {
    let text = String(value ?? '');
    if (/^[=+@\-\t\r]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  const blob = new Blob(['\ufeff' + rows.map(row => row.map(quote).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = filename; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export default function StudentImport({ onCreated }) {
  const [file, setFile] = useState(null), [preview, setPreview] = useState(null), [created, setCreated] = useState(null);
  const [errors, setErrors] = useState([]), [busy, setBusy] = useState(false);
  async function upload(previewOnly) {
    setBusy(true); setErrors([]);
    const form = new FormData(); form.append('file', file); form.append('preview', String(previewOnly));
    try {
      const { data } = await api.post('/api/v1/admin/users/bulk-create/', form);
      if (previewOnly) setPreview(data.students);
      else { setCreated(data.created_users); setPreview(null); setFile(null); onCreated(); }
    } catch (error) {
      setPreview(null); const data = error.response?.data;
      setErrors(data?.errors?.map(row => `Row ${row.row}: ${row.error}`) || [data?.error || 'Import failed. Try again.']);
    } finally { setBusy(false); }
  }
  return <div className="section-card">
    <h2>Import Student Accounts</h2>
    <p>Use CSV UTF-8 with all four required columns. Maximum 1,000 students / 2 MB. Format LRN cells as Text in Excel before entering the 12 digits.</p>
    <code>lrn,first_name,last_name,email</code><p>No credentials are emailed. Students must change their temporary password on first login.</p>
    <button className="btn btn-outline" onClick={() => downloadCsv('sinag_student_template.csv', [['lrn','first_name','last_name','email']])}>Download Blank Template</button>
    <div className="form-group" style={{ marginTop: 20 }}><label className="form-label" htmlFor="students-csv">Student CSV file</label>
      <input id="students-csv" type="file" accept=".csv" disabled={busy} onChange={e => { setFile(e.target.files[0]); setPreview(null); setErrors([]); }} /></div>
    <button className="btn btn-primary" disabled={!file || busy} onClick={() => upload(true)}>{busy ? 'Processing...' : 'Preview File'}</button>
    {errors.length > 0 && <div role="alert"><ul>{errors.map((error, i) => <li key={i}>{error}</li>)}</ul><p>No accounts were created.</p></div>}
    {preview && <><h3>{preview.length} students ready to create</h3>
      <div style={{ overflow: 'auto', maxHeight: 350 }}><table className="data-table"><thead><tr><th>Row</th><th>LRN</th><th>Name</th><th>Email</th></tr></thead>
        <tbody>{preview.map(row => <tr key={row.row}><td>{row.row}</td><td>{row.lrn}</td><td>{row.first_name} {row.last_name}</td><td>{row.email}</td></tr>)}</tbody></table></div>
      <button className="btn btn-primary" disabled={busy} onClick={() => upload(false)}>Create {preview.length} Accounts</button></>}
    {created && <div role="status"><h3>Created {created.length} student accounts</h3><p>Download credentials before leaving this page and give them to students.</p>
      <button className="btn btn-primary" onClick={() => downloadCsv('sinag_student_credentials.csv', [
        ['lrn','first_name','last_name','email','username','temporary_password'],
        ...created.map(row => [row.lrn,row.first_name,row.last_name,row.email,row.username,row.temporary_password])
      ])}>Download Credentials CSV</button></div>}
  </div>;
}
