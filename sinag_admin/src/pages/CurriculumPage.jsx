import { useState, useEffect, useRef } from 'react';
import Layout from '../components/Layout';
import api from '../api';
import toast from 'react-hot-toast';
import {
  Pencil,
  Trash2,
  FileText,
  UploadCloud,
  RefreshCw,
  X,
  Save,
  Search,
  Database,
  Layers,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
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
    api
      .get('/api/v1/admin/curriculum/')
      .then((r) => setDocs(r.data))
      .catch(() => setDocs([]))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadDocs();
  }, []);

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
          if (progressEvent.total) {
            const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total);
            setUploadProgress(percentCompleted);
          }
        },
      });
      setUploadResult({ ok: true, message: res.data.message, chunks: res.data.chunks });
      toast.success(res.data.message || 'Document indexed successfully');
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
    if (!testTopic.trim()) return toast.error('Enter a math topic to test retrieval');
    setTesting(true);
    setTestResult(null);
    try {
      const res = await api.post('/api/v1/rag/retrieval-preview/', {
        query: testTopic,
        grade_level: Number(gradeLevel),
        domain: domain.trim(),
      });
      setTestResult({
        ok: true,
        sources: res.data.sources || [],
        context: res.data.context || '',
        grade: gradeLevel,
        domain: domain.trim(),
      });
    } catch (e) {
      setTestResult({
        ok: false,
        error: e.response?.data?.error || 'Retrieval preview failed.',
      });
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
      toast.success('Document removed from knowledge base');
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
    } catch {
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
        domain: editDoc.domain || '',
      });
      toast.success(res.data.message || 'Document updated and re-indexed');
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
          <div>
            <h1 className="page-title">RAG Knowledge Base</h1>
            <p className="page-subtitle">
              Index DepEd MATATAG curriculum guides for grounded AI hints and lesson generation
            </p>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={loadDocs}>
            <RefreshCw size={14} /> Refresh Corpus
          </button>
        </div>

        {/* KPI Row */}
        <div className="cards-row">
          <div className="kpi-card">
            <div className="kpi-label">
              <span>Indexed Documents</span>
              <span className="kpi-icon">
                <FileText size={15} />
              </span>
            </div>
            <div className="kpi-value">{loading ? '—' : docs.length}</div>
            <div className="kpi-trend info">Active source files in vector store</div>
          </div>

          <div className="kpi-card">
            <div className="kpi-label">
              <span>Knowledge Chunks</span>
              <span
                className="kpi-icon"
                style={{ background: 'var(--purple-glow)', color: 'var(--purple)' }}
              >
                <Database size={15} />
              </span>
            </div>
            <div className="kpi-value">
              {loading ? '—' : docs.reduce((a, d) => a + d.chunks, 0).toLocaleString()}
            </div>
            <div className="kpi-trend info">Embedded vector passages</div>
          </div>

          <div className="kpi-card">
            <div className="kpi-label">
              <span>Grade Coverage</span>
              <span
                className="kpi-icon"
                style={{ background: 'var(--green-glow)', color: 'var(--green)' }}
              >
                <Layers size={15} />
              </span>
            </div>
            <div className="kpi-value">
              {loading ? '—' : [...new Set(docs.map((d) => d.grade_level))].length} / 4
            </div>
            <div className="kpi-trend info">Grades 7–10 represented</div>
          </div>
        </div>

        {/* Aligned 2-Column Workspace */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1.35fr',
            gap: 20,
            marginBottom: 20,
            alignItems: 'stretch',
          }}
        >
          {/* Left: Upload Panel */}
          <div className="section-card" style={{ marginBottom: 0 }}>
            <div className="section-header" style={{ marginBottom: 16 }}>
              <div>
                <div className="section-title">Upload Curriculum Document</div>
                <div className="section-subtitle">Chunk and embed a PDF, Markdown, or text guide</div>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Target Grade Level</label>
                <select
                  className="form-select"
                  value={gradeLevel}
                  onChange={(e) => setGradeLevel(e.target.value)}
                >
                  {[7, 8, 9, 10].map((grade) => (
                    <option key={grade} value={String(grade)}>
                      Grade {grade}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Domain Filter (Optional)</label>
                <input
                  className="form-input"
                  maxLength={80}
                  placeholder="e.g. Algebra, Geometry"
                  value={domain}
                  onChange={(e) => setDomain(e.target.value)}
                />
              </div>
            </div>

            <div
              className={`dropzone ${dragOver ? 'drag-over' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              onClick={() => !uploading && fileRef.current?.click()}
              style={{ position: 'relative', overflow: 'hidden', padding: '32px 20px' }}
            >
              {uploading && (
                <div
                  style={{
                    position: 'absolute',
                    bottom: 0,
                    left: 0,
                    height: 4,
                    background: 'var(--blue)',
                    width: `${uploadProgress}%`,
                    transition: 'width 0.2s',
                  }}
                />
              )}
              <input
                ref={fileRef}
                type="file"
                accept=".txt,.pdf,.md"
                style={{ display: 'none' }}
                onChange={(e) => uploadFile(e.target.files[0])}
                disabled={uploading}
              />
              <div className="dropzone-icon">
                <UploadCloud size={36} />
              </div>
              <div className="dropzone-text">
                {uploading ? `Indexing document... ${uploadProgress}%` : 'Drop file here or click to browse'}
              </div>
              <div className="dropzone-sub">Supported formats: .pdf, .md, .txt</div>
            </div>

            {uploadResult && (
              <div
                className={`alert-banner ${uploadResult.ok ? 'success' : 'error'}`}
                style={{ marginTop: 14, marginBottom: 0 }}
              >
                {uploadResult.ok ? (
                  <CheckCircle2 size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                ) : (
                  <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                )}
                <div>
                  <span>{uploadResult.message}</span>
                  {uploadResult.chunks && (
                    <span style={{ marginLeft: 6, opacity: 0.85 }}>
                      ({uploadResult.chunks} chunks indexed)
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right: Retrieval Tester */}
          <div className="section-card" style={{ marginBottom: 0, display: 'flex', flexDirection: 'column' }}>
            <div className="section-header" style={{ marginBottom: 16 }}>
              <div>
                <div className="section-title">Test RAG Retrieval</div>
                <div className="section-subtitle">
                  Preview which curriculum chunks match a topic for Grade {gradeLevel}
                  {domain ? ` · ${domain}` : ''}
                </div>
              </div>
              <span className="badge badge-blue">Read-Only Check</span>
            </div>

            <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <Search
                  size={15}
                  style={{
                    position: 'absolute',
                    left: 12,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-muted)',
                  }}
                />
                <input
                  className="form-input"
                  placeholder="Enter a math topic (e.g. Factoring Polynomials)..."
                  value={testTopic}
                  onChange={(e) => setTestTopic(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && testRAG()}
                  style={{ paddingLeft: 35 }}
                />
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={testRAG}
                disabled={testing}
              >
                {testing ? 'Searching...' : 'Test Retrieval'}
              </button>
            </div>

            {!testResult && (
              <div
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '28px 20px',
                  background: 'var(--bg-darker)',
                  border: '1px dashed var(--border)',
                  borderRadius: 'var(--radius)',
                  color: 'var(--text-muted)',
                  fontSize: 13,
                  textAlign: 'center',
                }}
              >
                Enter a topic above to inspect matched curriculum passages and relevance scores.
              </div>
            )}

            {testResult && !testResult.ok && (
              <div className="alert-banner error" style={{ marginBottom: 0 }}>
                <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{testResult.error}</span>
              </div>
            )}

            {testResult && testResult.ok && (
              <div
                style={{
                  flex: 1,
                  background: 'var(--bg-darker)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius)',
                  padding: '14px',
                  maxHeight: 290,
                  overflowY: 'auto',
                }}
              >
                {testResult.sources.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                    {testResult.sources.map((src, idx) => (
                      <span key={idx} className="chip">
                        {src.filename} #{src.chunk_index} ({src.score})
                      </span>
                    ))}
                  </div>
                )}
                <div
                  style={{
                    fontSize: 12.5,
                    color: 'var(--text-primary)',
                    whiteSpace: 'pre-wrap',
                    lineHeight: 1.6,
                  }}
                >
                  {testResult.context || 'No matching chunks found for this query.'}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Indexed Documents Table */}
        <div className="section-card">
          <div className="section-header">
            <div>
              <div className="section-title">Indexed Curriculum Files</div>
              <div className="section-subtitle">
                Source documents currently active in the vector store
              </div>
            </div>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Filename</th>
                  <th>Grade Level</th>
                  <th>Domain</th>
                  <th>Indexed Chunks</th>
                  <th>Uploaded</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: 40 }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                        <span className="spinner" />
                        <span>Loading indexed documents...</span>
                      </div>
                    </td>
                  </tr>
                )}
                {!loading && docs.length === 0 && (
                  <tr>
                    <td colSpan={6}>
                      <div className="empty-state">
                        <div className="empty-state-icon">
                          <FileText size={38} />
                        </div>
                        <div className="empty-state-title">No curriculum documents uploaded yet</div>
                        <p style={{ fontSize: 13 }}>
                          Upload a PDF, Markdown, or text file above to populate the RAG knowledge base.
                        </p>
                      </div>
                    </td>
                  </tr>
                )}
                {docs.map((d, i) => (
                  <tr key={i}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                        <FileText size={15} style={{ color: 'var(--cyan)', flexShrink: 0 }} />
                        <code style={{ fontSize: 12.5, color: 'var(--cyan)', fontWeight: 600 }}>
                          {d.filename}
                        </code>
                      </div>
                    </td>
                    <td>
                      <span className="chip">Grade {d.grade_level}</span>
                    </td>
                    <td>
                      {d.domain ? (
                        <span className="chip chip-purple">{d.domain}</span>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>All Domains</span>
                      )}
                    </td>
                    <td style={{ fontWeight: 600 }}>{d.chunks} chunks</td>
                    <td style={{ color: 'var(--text-secondary)', fontSize: 12.5 }}>
                      {d.uploaded_at ? new Date(d.uploaded_at).toLocaleDateString() : '—'}
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => openEditModal(d)}
                        >
                          <Pencil size={13} /> Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => confirmDelete(d.filename)}
                        >
                          <Trash2 size={13} /> Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Layout>

      {/* Edit Document Modal */}
      {editModalOpen && (
        <div className="modal-overlay">
          <div className="modal" style={{ width: 780, maxWidth: '94vw' }}>
            <div className="modal-header">
              <div>
                <h2>Edit Curriculum Document</h2>
                <div className="mono" style={{ fontSize: 12, color: 'var(--cyan)', marginTop: 2 }}>
                  {editDoc?.filename} · Grade {editDoc?.grade_level}
                </div>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() => setEditModalOpen(false)}
                disabled={savingEdit}
              >
                <X size={18} />
              </button>
            </div>

            <div className="form-group">
              <label className="form-label">Domain (Matches Curriculum Skill Domain)</label>
              <input
                className="form-input"
                maxLength={80}
                placeholder="e.g. Algebra, Geometry"
                value={editDoc?.domain || ''}
                onChange={(e) => setEditDoc({ ...editDoc, domain: e.target.value })}
                disabled={savingEdit}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Document Content</label>
              <textarea
                className="form-textarea mono"
                style={{ minHeight: 340, fontSize: 12.5 }}
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                disabled={savingEdit || editContent === 'Loading content...'}
              />
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 10,
                paddingTop: 14,
                borderTop: '1px solid var(--border)',
              }}
            >
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setEditModalOpen(false)}
                disabled={savingEdit}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={saveEdit}
                disabled={savingEdit || editContent === 'Loading content...'}
              >
                <Save size={15} />{' '}
                {savingEdit ? 'Re-indexing Document...' : 'Save & Re-index'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={deleteConfirmOpen}
        title="Delete Curriculum Document"
        message={`Are you sure you want to remove "${documentToDelete}" and all its indexed vector chunks? This cannot be undone.`}
        confirmText="Delete Document"
        cancelText="Cancel"
        type="danger"
        onConfirm={handleDelete}
        onCancel={() => setDeleteConfirmOpen(false)}
      />
    </>
  );
}
