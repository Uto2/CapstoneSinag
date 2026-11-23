import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import Layout from '../components/Layout';
import WebPaginationBar from '../../../sinag_shared/WebPaginationBar';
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
  ShieldCheck,
} from 'lucide-react';
import ConfirmModal from '../components/ConfirmModal';

export default function CurriculumPage() {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState({ total_docs: 0, total_chunks: 0, grade_count: 0, domains: [] });
  const [docSearch, setDocSearch] = useState('');
  const [debouncedDocSearch, setDebouncedDocSearch] = useState('');
  const [docGradeFilter, setDocGradeFilter] = useState('ALL');
  const [docDomainFilter, setDocDomainFilter] = useState('ALL');
  const [docSort, setDocSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalDocsFiltered, setTotalDocsFiltered] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [gradeLevel, setGradeLevel] = useState('7');
  const [domain, setDomain] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [uploadResult, setUploadResult] = useState(null);

  // Verify Skill Grounding State (DepEd MATATAG competencies only — no free-text queries)
  const [previewGrade, setPreviewGrade] = useState('7');
  const [previewDomain, setPreviewDomain] = useState('ALL');
  const [previewSkillsCache, setPreviewSkillsCache] = useState({ grade: null, items: [] });
  const [selectedSkillId, setSelectedSkillId] = useState('');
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

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedDocSearch(docSearch.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [docSearch]);

  const loadDocs = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      page_size: String(pageSize),
      sort: docSort,
    });
    if (debouncedDocSearch) params.set('search', debouncedDocSearch);
    if (docGradeFilter !== 'ALL') params.set('grade', docGradeFilter);
    if (docDomainFilter !== 'ALL') params.set('domain', docDomainFilter);

    api
      .get(`/api/v1/admin/curriculum/?${params.toString()}`)
      .then((r) => {
        if (Array.isArray(r.data)) {
          setDocs(r.data);
          setTotalDocsFiltered(r.data.length);
          setTotalPages(1);
          setSummary({
            total_docs: r.data.length,
            total_chunks: r.data.reduce((a, d) => a + d.chunks, 0),
            grade_count: [...new Set(r.data.map((d) => d.grade_level))].length,
            domains: [...new Set(r.data.map((d) => d.domain).filter(Boolean))].sort(),
          });
        } else {
          setDocs(r.data.results || []);
          setTotalDocsFiltered(r.data.total ?? 0);
          setTotalPages(r.data.total_pages ?? 1);
          if (r.data.summary) setSummary(r.data.summary);
          if (r.data.page && r.data.page !== page) setPage(r.data.page);
        }
      })
      .catch(() => {
        setDocs([]);
        setTotalDocsFiltered(0);
        setTotalPages(1);
      })
      .finally(() => setLoading(false));
  }, [page, pageSize, debouncedDocSearch, docGradeFilter, docDomainFilter, docSort]);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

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

  useEffect(() => {
    let active = true;
    api
      .get(`/api/v1/admin/skills/?grade_level=${previewGrade}`)
      .then((r) => {
        if (!active) return;
        setPreviewSkillsCache({
          grade: previewGrade,
          items: Array.isArray(r.data) ? r.data : [],
        });
      })
      .catch(() => {
        if (!active) return;
        setPreviewSkillsCache({ grade: previewGrade, items: [] });
      });
    return () => {
      active = false;
    };
  }, [previewGrade]);

  const loadingPreviewSkills = previewSkillsCache.grade !== previewGrade;
  const previewSkills = useMemo(
    () => (previewSkillsCache.grade === previewGrade ? previewSkillsCache.items : []),
    [previewSkillsCache, previewGrade]
  );

  const previewDomainOptions = useMemo(() => {
    const seen = new Set();
    const list = [];
    for (const s of previewSkills) {
      const dom = (s.domain || '').trim();
      if (dom && !seen.has(dom.toLowerCase())) {
        seen.add(dom.toLowerCase());
        list.push(dom);
      }
    }
    return list;
  }, [previewSkills]);

  const filteredPreviewSkills = useMemo(() => {
    if (previewDomain === 'ALL') return previewSkills;
    const target = previewDomain.toLowerCase();
    return previewSkills.filter((s) => (s.domain || '').trim().toLowerCase() === target);
  }, [previewSkills, previewDomain]);

  const effectiveSkillId = useMemo(
    () =>
      filteredPreviewSkills.some((s) => s.id === selectedSkillId)
        ? selectedSkillId
        : filteredPreviewSkills[0]?.id || '',
    [filteredPreviewSkills, selectedSkillId]
  );

  const groupedPreviewSkills = useMemo(() => {
    const buckets = new Map();
    for (const skill of filteredPreviewSkills) {
      const label = skill.term_number ? `Term ${skill.term_number}` : 'Other Competencies';
      if (!buckets.has(label)) buckets.set(label, []);
      buckets.get(label).push(skill);
    }
    return Array.from(buckets.entries()).map(([label, items]) => ({ label, items }));
  }, [filteredPreviewSkills]);

  const selectedSkill = useMemo(
    () => filteredPreviewSkills.find((s) => s.id === effectiveSkillId) || null,
    [filteredPreviewSkills, effectiveSkillId]
  );

  async function verifySkillGrounding() {
    if (!selectedSkill) return toast.error('Select a DepEd curriculum competency first');
    setTesting(true);
    setTestResult(null);
    try {
      const queryText = [selectedSkill.deped_code, selectedSkill.name].filter(Boolean).join(' ');
      const res = await api.post('/api/v1/rag/retrieval-preview/', {
        skill_id: selectedSkill.id,
        query: queryText,
        grade_level: Number(selectedSkill.grade_level || previewGrade),
        domain: selectedSkill.domain || '',
      });
      setTestResult({
        ok: true,
        sources: res.data.sources || [],
        context: res.data.context || '',
        skill: res.data.skill || selectedSkill,
      });
    } catch (e) {
      setTestResult({
        ok: false,
        error: e.response?.data?.error || 'Curriculum grounding preview failed.',
        skill: selectedSkill,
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
            <div className="kpi-value">{loading && summary.total_docs === 0 ? '—' : summary.total_docs}</div>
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
              {loading && summary.total_chunks === 0 ? '—' : summary.total_chunks.toLocaleString()}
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
              {loading && summary.grade_count === 0 ? '—' : `${summary.grade_count} / 4`}
            </div>
            <div className="kpi-trend info">Grades 7–10 represented</div>
          </div>
        </div>

        {/* Aligned 2-Column Workspace */}
        <div className="curriculum-workspace-grid">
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
                    background: 'var(--accent)',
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

          {/* Right: DepEd Competency Grounding Verifier */}
          <div className="section-card" style={{ marginBottom: 0, display: 'flex', flexDirection: 'column' }}>
            <div className="section-header" style={{ marginBottom: 16 }}>
              <div>
                <div className="section-title">Verify Skill Grounding</div>
                <div className="section-subtitle">
                  Preview the DepEd passages that ground AI drafts for Grade {previewGrade}
                  {previewDomain !== 'ALL' ? ` · ${previewDomain}` : ''}
                </div>
              </div>
              <span className="badge badge-blue">DepEd Skills Only</span>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Grade Level</label>
                <select
                  className="form-select"
                  value={previewGrade}
                  onChange={(e) => {
                    setPreviewGrade(e.target.value);
                    setPreviewDomain('ALL');
                    setTestResult(null);
                  }}
                >
                  {[7, 8, 9, 10].map((grade) => (
                    <option key={grade} value={String(grade)}>
                      Grade {grade}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Domain</label>
                <select
                  className="form-select"
                  value={previewDomain}
                  onChange={(e) => {
                    setPreviewDomain(e.target.value);
                    setTestResult(null);
                  }}
                  disabled={loadingPreviewSkills}
                >
                  <option value="ALL">All Domains</option>
                  {previewDomainOptions.map((dom) => (
                    <option key={dom} value={dom}>
                      {dom}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="rag-test-bar">
              <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                <select
                  className="form-select"
                  aria-label="Select DepEd curriculum competency"
                  value={effectiveSkillId}
                  onChange={(e) => {
                    setSelectedSkillId(e.target.value);
                    setTestResult(null);
                  }}
                  disabled={loadingPreviewSkills || filteredPreviewSkills.length === 0}
                >
                  {loadingPreviewSkills && (
                    <option value="">Loading Grade {previewGrade} competencies...</option>
                  )}
                  {!loadingPreviewSkills && filteredPreviewSkills.length === 0 && (
                    <option value="">No DepEd competencies found for this filter</option>
                  )}
                  {!loadingPreviewSkills &&
                    groupedPreviewSkills.map((group) => (
                      <optgroup key={group.label} label={group.label}>
                        {group.items.map((skill) => (
                          <option key={skill.id} value={skill.id}>
                            {skill.deped_code ? `${skill.deped_code} — ` : ''}
                            {skill.display_name || skill.name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                </select>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={verifySkillGrounding}
                disabled={testing || loadingPreviewSkills || !selectedSkill}
              >
                <ShieldCheck size={15} />
                {testing ? 'Verifying...' : 'Verify Grounding'}
              </button>
            </div>

            {selectedSkill && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                {selectedSkill.deped_code && (
                  <span className="chip">{selectedSkill.deped_code}</span>
                )}
                {selectedSkill.term_number && (
                  <span className="chip">Term {selectedSkill.term_number}</span>
                )}
                {selectedSkill.domain && (
                  <span className="chip chip-purple">{selectedSkill.domain}</span>
                )}
              </div>
            )}

            {!testResult && (
              <div
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '24px 20px',
                  background: 'var(--bg-darker)',
                  border: '1px dashed var(--border)',
                  borderRadius: 'var(--radius)',
                  color: 'var(--text-muted)',
                  fontSize: 13,
                  textAlign: 'center',
                }}
              >
                Select an official DepEd MATATAG competency above and click Verify Grounding to inspect matched curriculum passages and relevance scores.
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
                  maxHeight: 240,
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
                  {testResult.context || 'No matching chunks found for this competency.'}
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

          <div className="toolbar">
            <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: 360 }}>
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
                placeholder="Search filename or domain..."
                style={{ paddingLeft: 34, background: 'var(--bg-card)' }}
                value={docSearch}
                onChange={(e) => setDocSearch(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <div className="segmented-tabs" style={{ background: 'var(--bg-card)' }}>
                {[
                  { key: 'ALL', label: 'All Grades' },
                  { key: '7', label: 'G7' },
                  { key: '8', label: 'G8' },
                  { key: '9', label: 'G9' },
                  { key: '10', label: 'G10' },
                ].map((g) => (
                  <button
                    key={g.key}
                    type="button"
                    className={`segmented-tab${docGradeFilter === g.key ? ' active' : ''}`}
                    onClick={() => {
                      setDocGradeFilter(g.key);
                      setPage(1);
                    }}
                  >
                    {g.label}
                  </button>
                ))}
              </div>

              <select
                className="form-select toolbar-select"
                value={docDomainFilter}
                onChange={(e) => {
                  setDocDomainFilter(e.target.value);
                  setPage(1);
                }}
                style={{ width: 200, background: 'var(--bg-card)', padding: '7px 12px' }}
                aria-label="Filter indexed files by domain"
              >
                <option value="ALL">All Domains</option>
                {summary.domains.map((dom) => (
                  <option key={dom} value={dom}>
                    {dom}
                  </option>
                ))}
              </select>

              <select
                className="form-select toolbar-select"
                value={docSort}
                onChange={(e) => {
                  setDocSort(e.target.value);
                  setPage(1);
                }}
                style={{ width: 175, background: 'var(--bg-card)', padding: '7px 12px' }}
                aria-label="Sort indexed curriculum files"
              >
                <option value="newest">Newest Uploaded</option>
                <option value="oldest">Oldest Uploaded</option>
                <option value="grade">Grade &amp; Domain</option>
                <option value="filename">Filename (A–Z)</option>
                <option value="chunks">Most Chunks</option>
              </select>
            </div>
          </div>

          <div className="table-wrap">
            <table className="data-table responsive-table">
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
                    <td colSpan={6} className="mobile-empty-cell" style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: 40 }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                        <span className="spinner" />
                        <span>Loading indexed documents...</span>
                      </div>
                    </td>
                  </tr>
                )}
                {!loading && docs.length === 0 && (
                  <tr>
                    <td colSpan={6} className="mobile-empty-cell">
                      <div className="empty-state">
                        <div className="empty-state-icon">
                          <FileText size={38} />
                        </div>
                        <div className="empty-state-title">
                          {summary.total_docs > 0 ? 'No files match your filters' : 'No curriculum documents uploaded yet'}
                        </div>
                        <p style={{ fontSize: 13 }}>
                          {summary.total_docs > 0
                            ? 'Try clearing your search, grade, or domain filter.'
                            : 'Upload a PDF, Markdown, or text file above to populate the RAG knowledge base.'}
                        </p>
                      </div>
                    </td>
                  </tr>
                )}
                {!loading && docs.map((d) => (
                  <tr key={d.filename}>
                    <td data-label="Filename" className="mobile-primary-cell">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                        <FileText size={15} style={{ color: 'var(--cyan)', flexShrink: 0 }} />
                        <code style={{ fontSize: 12.5, color: 'var(--cyan)', fontWeight: 600, overflowWrap: 'anywhere' }}>
                          {d.filename}
                        </code>
                      </div>
                    </td>
                    <td data-label="Grade Level">
                      <span className="chip">Grade {d.grade_level}</span>
                    </td>
                    <td data-label="Domain">
                      {d.domain ? (
                        <span className="chip chip-purple">{d.domain}</span>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>All Domains</span>
                      )}
                    </td>
                    <td data-label="Indexed Chunks" style={{ fontWeight: 600 }}>{d.chunks} chunks</td>
                    <td data-label="Uploaded" style={{ color: 'var(--text-secondary)', fontSize: 12.5, whiteSpace: 'nowrap' }}>
                      {d.uploaded_at
                        ? new Date(d.uploaded_at).toLocaleString('en-PH', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                            hour: 'numeric',
                            minute: '2-digit',
                          })
                        : '—'}
                    </td>
                    <td data-label="Actions" className="mobile-actions-cell" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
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

          <WebPaginationBar
            page={page}
            pageSize={pageSize}
            total={totalDocsFiltered}
            totalPages={totalPages}
            loading={loading}
            pageSizeOptions={[10, 20, 50]}
            itemLabel="documents"
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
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
