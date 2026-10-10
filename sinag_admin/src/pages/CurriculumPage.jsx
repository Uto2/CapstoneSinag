import { useState, useEffect, useRef } from 'react';
import Layout from '../components/Layout';
import api from '../api';
import toast from 'react-hot-toast';
import { Pencil, Trash2, FileText, UploadCloud, RefreshCw, X, Save } from 'lucide-react';
import ConfirmModal from '../components/ConfirmModal';

export default function CurriculumPage() {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [gradeLevel, setGradeLevel] = useState('7');
  const [domain, setDomain] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [uploadResult, setUploadResult] = useState(null);
  
  // Test RAG State
  const [testTopic, setTestTopic] = useState('');
  const [testResult, setTestResult] = useState(null);
  const [testing, setTesting] = useState(false);

  // Edit State
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editDoc, setEditDoc] = useState(null);
  const [editContent, setEditContent] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete Confirm State
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [documentToDelete, setDocumentToDelete] = useState(null);

  const fileRef = useRef();

  function loadDocs() {
    setLoading(true);
    api.get('/api/v1/admin/curriculum/')
      .then(r => setDocs(r.data))
      .catch(() => setDocs([]))
      .finally(() => setLoading(false));
  }
  useEffect(() => { loadDocs(); }, []);

  async function uploadFile(file) {
    if (!file) return;
    setUploading(true);
    setUploadProgress(0);
    setUploadResult(null);
    const form = new FormData();
    form.append('file', file);
    form.append('grade_level', gradeLevel);
    form.append('domain', domain.trim());
    try {
      const res = await api.post('/api/v1/admin/curriculum/upload/', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (progressEvent) => {
          const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          setUploadProgress(percentCompleted);
        }
      });
      setUploadResult({ ok: true, message: res.data.message, chunks: res.data.chunks });
      toast.success(res.data.message || 'File uploaded successfully!');
      loadDocs();
    } catch (e) {
      const errorMsg = e.response?.data?.error || 'Upload failed.';
      setUploadResult({ ok: false, message: errorMsg });
      toast.error(errorMsg);
    } finally {
      setUploading(false);
    }
  }

  async function testRAG() {
    if (!testTopic.trim()) return toast.error('Enter a topic to check');
    setTesting(true);
    setTestResult(null);
    try {
      const res = await api.post('/api/v1/rag/retrieval-preview/', { query: testTopic, grade_level: Number(gradeLevel), domain: domain.trim() });
      const sources = (res.data.sources || []).map(source => `${source.filename} · chunk ${source.chunk_index} · relevance ${source.score}`).join('\n');
      setTestResult({ ok: true, data: `Grade ${gradeLevel}${domain ? ` · ${domain}` : ' · domain unspecified'}\n${sources}\n\n${res.data.context}\n\nRead-only retrieval check; no lesson, assessment or mastery update was created.` });
    } catch (e) {
      setTestResult({ ok: false, data: e.response?.data?.error || 'RAG Engine test failed.' });
    } finally {
      setTesting(false);
    }
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) uploadFile(file);
  }

  function confirmDelete(filename) {
    setDocumentToDelete(filename);
    setDeleteConfirmOpen(true);
  }

  async function handleDelete() {
    if (!documentToDelete) return;
    try {
      await api.delete(`/api/v1/admin/curriculum/${documentToDelete}/`);
      toast.success('Document deleted successfully');
      setDeleteConfirmOpen(false);
      loadDocs();
    } catch (e) {
      toast.error(e.response?.data?.error || 'Failed to delete document');
      setDeleteConfirmOpen(false);
    }
  }

  async function openEditModal(doc) {
    setEditDoc(doc);
    setEditContent('Loading content...');
    setEditModalOpen(true);
    try {
      const res = await api.get(`/api/v1/admin/curriculum/${doc.filename}/`);
      setEditContent(res.data.content);
      setEditDoc({ ...doc, domain: res.data.domain || '' });
    } catch (e) {
      toast.error('Failed to load document content');
      setEditModalOpen(false);
    }
  }

  async function saveEdit() {
    if (!editDoc) return;
    setSavingEdit(true);
    try {
      const res = await api.put(`/api/v1/admin/curriculum/${editDoc.filename}/`, {
        content: editContent,
        grade_level: editDoc.grade_level,
        domain: editDoc.domain || ''
      });
      toast.success(res.data.message || 'Document updated successfully');
      setEditModalOpen(false);
      loadDocs();
    } catch (e) {
      toast.error(e.response?.data?.error || 'Failed to update document');
    } finally {
      setSavingEdit(false);
    }
  }

  return (
    <>
    <Layout>
      <div className="page-header">
        <h1 className="page-title">Curriculum Knowledge Base</h1>
        <p className="page-subtitle">Upload and manage curriculum documents for RAG-driven hint generation.</p>
      </div>

      {/* Stats Row */}
      <div className="cards-row" style={{ marginBottom: 24 }}>
        <div className="kpi-card">
          <div className="kpi-label">Total Documents</div>
          <div className="kpi-value">{loading ? '—' : docs.length}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Total Chunks</div>
          <div className="kpi-value">{loading ? '—' : docs.reduce((a,d) => a + d.chunks, 0).toLocaleString()}</div>
          <div className="kpi-trend info">RAG-indexed entries</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Grade Coverage</div>
          <div className="kpi-value">{loading ? '—' : [...new Set(docs.map(d => d.grade_level))].length}</div>
          <div className="kpi-trend info">Grade levels covered</div>
        </div>
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'1fr 1.6fr', gap:20 }}>
        {/* Upload Panel */}
        <div className="section-card" style={{ marginBottom:0 }}>
          <div className="section-title" style={{ marginBottom:18 }}>Upload Curriculum Document</div>

          <div className="form-group">
            <label className="form-label">Curriculum Grade</label>
            <select className="form-select" value={gradeLevel} onChange={e => setGradeLevel(e.target.value)}>{[7, 8, 9, 10].map(grade => <option key={grade} value={String(grade)}>Grade {grade}</option>)}</select>
          </div>
          <div className="form-group">
            <label className="form-label">Domain (optional, matches the skill domain)</label>
            <input className="form-input" maxLength={80} placeholder="For example: Algebra" value={domain} onChange={e => setDomain(e.target.value)} />
          </div>

          <div
            className={`dropzone ${dragOver ? 'drag-over' : ''}`}
            onDragOver={e => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            onClick={() => !uploading && fileRef.current?.click()}
            style={{ position: 'relative', overflow: 'hidden' }}
          >
            {uploading && (
              <div style={{ position: 'absolute', bottom: 0, left: 0, height: '4px', background: 'var(--primary)', width: `${uploadProgress}%`, transition: 'width 0.2s' }} />
            )}
            <input ref={fileRef} type="file" accept=".txt,.pdf,.md" style={{ display:'none' }}
              onChange={e => uploadFile(e.target.files[0])} disabled={uploading} />
            <div className="dropzone-icon" style={{ display: 'flex', justifyContent: 'center', marginBottom: 12, color: 'var(--blue)' }}><UploadCloud size={48} /></div>
            <div className="dropzone-text">
              {uploading ? (
                `Uploading... ${uploadProgress}%`
              ) : 'Drop file here or click to browse'}
            </div>
            <div className="dropzone-sub">Supports .txt, .pdf, .md</div>
          </div>

          {uploadResult && (
            <div style={{
              marginTop: 14, padding:'12px 14px',
              background: uploadResult.ok ? 'var(--green-glow)' : 'var(--red-glow)',
              border: `1px solid ${uploadResult.ok ? 'rgba(34,197,94,0.3)' : 'rgba(239,68,68,0.3)'}`,
              borderRadius: 8, fontSize: 13,
              color: uploadResult.ok ? 'var(--green)' : 'var(--red)'
            }}>
              {uploadResult.message}
              {uploadResult.chunks && <span style={{ marginLeft:8, opacity:0.7 }}>({uploadResult.chunks} chunks indexed)</span>}
            </div>
          )}
        </div>

        {/* Test RAG Panel */}
        <div className="section-card" style={{ marginTop: 20 }}>
          <div className="section-title" style={{ marginBottom: 18 }}>Check Curriculum Retrieval</div>
          <div className="form-group">
            <label className="form-label">Math Topic</label>
            <input className="form-input" placeholder="e.g. Linear Equations" value={testTopic} onChange={e => setTestTopic(e.target.value)} />
          </div>
          <p className="page-subtitle">Uses the selected grade and domain. Review the returned sources for relevance; this check does not create a lesson.</p>
          <button className="btn btn-primary" onClick={testRAG} disabled={testing} style={{ width: '100%' }}>
            {testing ? 'Checking relevant sources...' : 'Check relevant sources'}
          </button>
          
          {testResult && (
            <div style={{
              marginTop: 14, padding: '12px 14px',
              background: testResult.ok ? 'var(--bg-darker)' : 'var(--red-glow)',
              border: `1px solid ${testResult.ok ? 'var(--border)' : 'rgba(239,68,68,0.3)'}`,
              borderRadius: 8, fontSize: 13,
              color: testResult.ok ? 'var(--text-primary)' : 'var(--red)',
              maxHeight: '300px', overflowY: 'auto', whiteSpace: 'pre-wrap'
            }}>
              {testResult.data}
            </div>
          )}
        </div>
      </div>

      {/* Documents Table */}
      <div className="section-card" style={{ marginTop: 20 }}>
          <div className="section-header">
            <div className="section-title">Indexed Documents</div>
            <button className="btn btn-outline btn-sm" onClick={loadDocs}><RefreshCw size={14} /> Refresh</button>
          </div>
          <table className="data-table">
            <thead>
              <tr><th>Filename</th><th>Grade</th><th>Chunks</th><th>Uploaded</th><th style={{textAlign:'right'}}>Actions</th></tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={5} style={{ textAlign:'center', color:'var(--text-muted)', padding:32 }}>Loading...</td></tr>}
              {!loading && docs.length === 0 && (
                <tr><td colSpan={5}>
                  <div className="empty-state" style={{ padding:'40px 0' }}>
                    <div className="empty-state-icon" style={{ display: 'flex', justifyContent: 'center', color: 'var(--text-muted)' }}><FileText size={48} /></div>
                    <div style={{ marginTop: 16 }}>No documents uploaded yet.</div>
                  </div>
                </td></tr>
              )}
              {docs.map((d, i) => (
                <tr key={i}>
                  <td style={{ fontFamily:'monospace', fontSize:12, color:'var(--cyan)' }}>{d.filename}</td>
                  <td><span className="chip">Grade {d.grade_level}</span><div style={{ marginTop: 6, fontSize: 12 }}>{d.domain || 'Domain unspecified'}</div></td>
                  <td>{d.chunks}</td>
                  <td style={{ color:'var(--text-secondary)', fontSize:12 }}>
                    {d.uploaded_at ? new Date(d.uploaded_at).toLocaleDateString() : '—'}
                  </td>
                  <td style={{textAlign:'right', whiteSpace:'nowrap'}}>
                    <button className="btn btn-outline btn-sm" onClick={() => openEditModal(d)} style={{marginRight:8}}><Pencil size={14} /> Edit</button>
                    <button className="btn btn-outline btn-sm" onClick={() => confirmDelete(d.filename)} style={{color:'var(--red)', borderColor:'var(--red)'}}><Trash2 size={14} /> Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
    </Layout>
      
      {editModalOpen && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 999
        }}>
          <div className="section-card" style={{ width: '80%', maxWidth: 800, maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
            <div className="section-header">
              <div className="section-title">Edit Document: <span style={{color:'var(--cyan)', fontFamily:'monospace', fontSize:14}}>{editDoc?.filename}</span></div>
              <button className="btn btn-outline btn-sm" onClick={() => setEditModalOpen(false)} disabled={savingEdit}><X size={14} /> Close</button>
            </div>
            <div className="form-group"><label className="form-label">Domain (matches the skill domain)</label><input className="form-input" maxLength={80} value={editDoc?.domain || ''} onChange={e => setEditDoc({ ...editDoc, domain: e.target.value })} disabled={savingEdit} /></div>
            
            <textarea 
              className="form-input" 
              style={{ flex: 1, minHeight: 400, fontFamily: 'monospace', fontSize: 13, resize: 'vertical', marginTop: 10, padding: 15 }}
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              disabled={savingEdit || editContent === 'Loading content...'}
            />
            
            <div style={{ marginTop: 20, display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
              <button className="btn btn-outline" onClick={() => setEditModalOpen(false)} disabled={savingEdit}>Cancel</button>
              <button className="btn btn-primary" onClick={saveEdit} disabled={savingEdit || editContent === 'Loading content...'}>
                {savingEdit ? 'Re-indexing curriculum... Please wait' : <><Save size={16} /> Save & Re-index</>}
              </button>
            </div>
          </div>
        </div>
      )}
      
      <ConfirmModal 
        isOpen={deleteConfirmOpen}
        title="Delete Document"
        message={`Are you sure you want to delete ${documentToDelete}? This cannot be undone.`}
        confirmText="Delete Document"
        cancelText="Cancel"
        type="danger"
        onConfirm={handleDelete}
        onCancel={() => setDeleteConfirmOpen(false)}
      />
    </>
  );
}
