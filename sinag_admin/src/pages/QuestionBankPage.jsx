import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, Pencil, Trash2 } from 'lucide-react';
import Layout from '../components/Layout';
import api from '../api';
import toast from 'react-hot-toast';

export default function QuestionBankPage() {
  const navigate = useNavigate();
  const [problems, setProblems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [skills, setSkills] = useState([]);

  // Add form state
  const [skillId, setSkillId] = useState('');
  const [questName, setQuestName] = useState('');
  const [problemText, setProblemText] = useState('');
  const [steps, setSteps] = useState([{ expected_regex: '', xp_reward: 10 }]);
  const [adding, setAdding] = useState(false);

  function loadProblems() {
    setLoading(true);
    api.get('/api/v1/admin/problems/')
      .then(r => setProblems(r.data))
      .catch(() => setProblems([]))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadProblems();
    // Fetch skills for the add form
    api.get('/api/v1/quests/').then(r => {
      // Extract unique skills from quests
      const skillsMap = {};
      r.data.forEach(q => { if (q.skill_id) skillsMap[q.skill_id] = q.skill_name; });
      setSkills(Object.entries(skillsMap).map(([id, name]) => ({ id, name })));
    }).catch(() => {});
  }, []);

  const filtered = problems.filter(p =>
    p.text.toLowerCase().includes(search.toLowerCase()) ||
    p.skill_name?.toLowerCase().includes(search.toLowerCase())
  );

  function addStep() { setSteps(prev => [...prev, { expected_regex: '', xp_reward: 10 }]); }
  function updateStep(i, field, val) {
    setSteps(prev => prev.map((s, idx) => idx === i ? { ...s, [field]: val } : s));
  }

  async function handleAdd(e) {
    e.preventDefault();
    setAdding(true);
    try {
      await api.post('/api/v1/admin/problems/create/', {
        skill_id: skillId, quest_name: questName,
        problem_text: problemText, steps
      });
      setProblemText(''); setQuestName(''); setSkillId('');
      setSteps([{ expected_regex: '', xp_reward: 10 }]);
      setShowAddForm(false);
      toast.success('Problem added successfully!');
      loadProblems();
    } catch { toast.error('Failed to add problem.'); }
    finally { setAdding(false); }
  }

  return (
    <Layout>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1 className="page-title">PostgreSQL Question Bank</h1>
          <p className="page-subtitle">Manage raw math curriculum problems and scaffolding logic.</p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowAddForm(v => !v)}>
          + Add New Problem Manually
        </button>
      </div>

      {/* Add Form */}
      {showAddForm && (
        <div className="section-card" style={{ borderColor: 'var(--blue)', marginBottom: 20 }}>
          <div className="section-title" style={{ marginBottom: 18 }}>+ New Problem</div>
          <form onSubmit={handleAdd}>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Skill</label>
                <select className="form-select" value={skillId} onChange={e => setSkillId(e.target.value)} required>
                  <option value="">Select skill...</option>
                  {skills.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Quest Name (optional)</label>
                <input className="form-input" placeholder="e.g. Factoring Practice" value={questName} onChange={e => setQuestName(e.target.value)} />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Problem Text</label>
              <textarea className="form-textarea" placeholder="Enter the math problem..." value={problemText} onChange={e => setProblemText(e.target.value)} required />
            </div>
            <div className="form-group">
              <label className="form-label" style={{ marginBottom:10 }}>Scaffolded Steps</label>
              {steps.map((s, i) => (
                <div key={i} className="step-item" style={{ marginBottom:8 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:8 }}>
                    <span className="step-num">{i+1}</span>
                    <span style={{ fontSize:13, color:'var(--text-secondary)' }}>Step {i+1}</span>
                  </div>
                  <div className="form-row">
                    <div>
                      <label className="form-label">Expected Answer Pattern (regex)</label>
                      <input className="form-input" placeholder="e.g. x=3" value={s.expected_regex} onChange={e => updateStep(i, 'expected_regex', e.target.value)} />
                    </div>
                    <div>
                      <label className="form-label">XP Reward</label>
                      <input className="form-input" type="number" value={s.xp_reward} onChange={e => updateStep(i, 'xp_reward', parseInt(e.target.value))} />
                    </div>
                  </div>
                </div>
              ))}
              <button type="button" className="btn btn-outline btn-sm" onClick={addStep}>+ Add Step</button>
            </div>
            <div style={{ display:'flex', gap:10 }}>
              <button type="submit" className="btn btn-primary" disabled={adding}>
                {adding ? 'Saving...' : 'Save to Question Bank'}
              </button>
              <button type="button" className="btn btn-danger" onClick={() => setShowAddForm(false)}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      {/* Table */}
      <div className="section-card">
        <div className="section-header">
          <div className="section-title">All Problems ({filtered.length})</div>
          <input className="form-input" placeholder="Search by topic or content..." style={{ width:280 }}
            value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <table className="data-table">
          <thead>
            <tr><th>Grade Level</th><th>Topic</th><th>Question Text</th><th>Correct Answer</th><th>Scaffolding</th><th>Source</th><th>Actions</th></tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={8} style={{ textAlign:'center', color:'var(--text-muted)', padding:32 }}>Loading...</td></tr>}
            {!loading && filtered.length === 0 && <tr><td colSpan={8} style={{ textAlign:'center', color:'var(--text-muted)', padding:32 }}>No problems found.</td></tr>}
            {filtered.map(p => (
              <tr key={p.id}>
                <td><span className="chip">Grade {p.grade_level}</span></td>
                <td><span className="chip chip-amber">{p.skill_name?.split(':')[0] || '—'}</span></td>
                <td style={{ maxWidth:220, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{p.text}</td>
                <td style={{ fontFamily:'monospace', fontSize:12 }}>
                  {p.steps[p.steps.length - 1]?.expected_regex || '—'}
                </td>
                <td>
                  <span style={{ display:'flex', alignItems:'center', gap:4, fontSize:13 }}>
                    🔢 {p.steps.length} steps
                  </span>
                </td>
                <td><span className={`badge ${p.is_generated ? 'badge-blue' : 'badge-green'}`}>{p.is_generated ? 'AI' : 'Manual'}</span></td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <button className="btn btn-outline btn-sm" style={{ padding: '4px 10px', display: 'flex', alignItems: 'center', gap: 6 }} title="View" onClick={() => navigate(`/questions/${p.id}/view`)}><Eye size={14} /> View</button>
                      <button className="btn btn-outline btn-sm" style={{ padding: '4px 10px', display: 'flex', alignItems: 'center', gap: 6, color: 'var(--blue)', borderColor: 'var(--blue)' }} title="Edit" onClick={() => navigate(`/questions/${p.id}/edit`)}><Pencil size={14} /> Edit</button>
                      <button className="btn btn-outline btn-sm" style={{ padding: '4px 10px', display: 'flex', alignItems: 'center', gap: 6, color: 'var(--red)', borderColor: 'var(--red)' }} title="Delete" onClick={() => navigate(`/questions/${p.id}/delete`)}><Trash2 size={14} /> Delete</button>
                    </div>
                  </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="pagination">
          <span>Showing {filtered.length} of {problems.length} records</span>
        </div>
      </div>
    </Layout>
  );
}
