import { useState, useEffect } from 'react';

import toast from 'react-hot-toast';

import Layout from '../components/Layout';

import api from '../api';



export default function AnalyticsPage() {

  const [data, setData] = useState({ skills: [], students: [] });

  const [loading, setLoading] = useState(true);

  const [range, setRange] = useState('ALL');

  const [error, setError] = useState('');

  const [selected, setSelected] = useState(null);

  const [dates, setDates] = useState({ start: '', end: '' });

  const [custom, setCustom] = useState(null);

  const params = custom || { range };

  const [refresh, setRefresh] = useState(0);



  useEffect(() => {

    let disposed = false;

    setLoading(true); setError(''); setSelected(null); setData({ skills: [], students: [] });

    api.get('/api/v1/admin/analytics/mastery/', { params: custom || { range } })

      .then(r => { if (!disposed) setData(r.data); })

      .catch(() => { if (!disposed) setError('Analytics unavailable. Check your access, connection and date range.'); })

      .finally(() => { if (!disposed) setLoading(false); });

    return () => { disposed = true; };

  }, [range, custom, refresh]);

  const loadAnalytics = () => setRefresh(value => value + 1);

  async function exportAnalytics() {

    try {

      const r = await api.get('/api/v1/admin/analytics/mastery/', { params: { ...params, export: 'csv' }, responseType: 'blob' });

      const url = URL.createObjectURL(r.data); const link = document.createElement('a'); link.href = url; link.download = 'sinag-mastery-insights.csv'; document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);

    } catch { toast.error('Could not export scoped analytics.'); }

  }



  function getMasteryColor(pl, status) {

    if (pl === undefined || pl === null) return 'var(--border)';

    if (status === 'mastered') return 'var(--green)';

    if (pl >= 40) return 'var(--amber)';

    return 'var(--red)';

  }



  return (

    <Layout>

      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>

        <div>

          <h1 className="page-title">BKT Mastery Analytics</h1>

          <p className="page-subtitle">Recorded mastery estimates and independent evidence; estimates are not official grades</p>

        </div>

        <button className="btn btn-outline" onClick={loadAnalytics} disabled={loading}>

          {loading ? 'Loading...' : 'Refresh Data'}

        </button>

      </div>



      <div className="section-card">

        <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>{['ALL', '7D', '30D'].map(value => <button key={value} className="btn btn-outline btn-sm" onClick={() => {setCustom(null); setRange(value);}}>{value === 'ALL' ? 'Current estimates / all evidence' : value}</button>)}

        <input aria-label="Analytics start date" type="date" value={dates.start} onChange={e => setDates({...dates, start: e.target.value})} onInput={e => { const value = e.currentTarget.value; setDates(previous => ({...previous, start: value})); }} />

        <input aria-label="Analytics end date" type="date" value={dates.end} onChange={e => setDates({...dates, end: e.target.value})} onInput={e => { const value = e.currentTarget.value; setDates(previous => ({...previous, end: value})); }} />

        <button className="btn btn-outline btn-sm" disabled={!dates.start || !dates.end} onClick={() => setCustom({...dates})}>Apply dates</button>

        <button className="btn btn-outline btn-sm" disabled={loading || !!error} onClick={exportAnalytics}>Export CSV</button></div>

        {data.period && <p style={{color: 'var(--text-secondary)', fontSize: 12}}>Period: {data.period.range} · {data.period.timezone}. Bounded periods show saved estimates accepted in that period.</p>}

      </div>

      {!!error && <div className="section-card" role="alert">{error}</div>}

      <div className="cards-row cards-row-3" style={{ marginBottom: 20 }}>

        <div className="health-card">

          <div className="kpi-label">Legend</div>

          <div style={{ display: 'flex', gap: 15, marginTop: 10 }}>

            <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12 }}>

              <div style={{ width: 12, height: 12, borderRadius: '50%', background: 'var(--green)' }}></div>

              ≥ 95% (Mastered)

            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12 }}>

              <div style={{ width: 12, height: 12, borderRadius: '50%', background: 'var(--amber)' }}></div>

              40% to below 95% (Learning)

            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12 }}>

              <div style={{ width: 12, height: 12, borderRadius: '50%', background: 'var(--red)' }}></div>

              &lt; 40% (Needs practice)

            </div>

          </div>

          <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Missing records are not assessed. Status uses the unrounded mastery estimate; completion is separate.</p>

        </div>

      </div>



      <div className="section-card" style={{ overflowX: 'auto' }}>

        <table className="data-table">

          <thead>

            <tr>

              <th style={{ minWidth: 200, position: 'sticky', left: 0, background: 'var(--bg-secondary)', zIndex: 10 }}>Student Name</th>

              <th>School</th>

              {data.skills.map(skill => (

                <th key={skill.id} style={{ textAlign: 'center', minWidth: 100 }}>{skill.name}</th>

              ))}

            </tr>

          </thead>

          <tbody>

            {loading ? (

              <tr>

                <td colSpan={data.skills.length + 2} style={{ textAlign: 'center', padding: 20 }}>Loading BKT data...</td>

              </tr>

            ) : data.students.length === 0 ? (

              <tr>

                <td colSpan={data.skills.length + 2} style={{ textAlign: 'center', padding: 20 }}>No students found.</td>

              </tr>

            ) : (

              data.students.map(student => (

                <tr key={student.id}>

                  <td style={{ position: 'sticky', left: 0, background: 'var(--bg-primary)', zIndex: 5 }}>

                    <button className="btn btn-outline btn-sm" onClick={() => setSelected(selected?.id === student.id ? null : student)}>{student.name}</button>

                  </td>

                  <td style={{ color: 'var(--text-secondary)' }}>{student.school}</td>

                  {data.skills.map(skill => {

                    const pl = student.mastery[skill.id];

                    const status = student.mastery_status?.[skill.id];

                    const evidence = student.evidence?.[skill.id];

                    return (

                      <td key={skill.id} style={{ textAlign: 'center' }}>

                        {pl !== undefined && pl !== null ? (

                          <div title={evidence ? `${evidence.observation_count} confirmed observations; ${evidence.independent_accuracy.correct}/${evidence.independent_accuracy.denominator} independent correct` : 'Evidence unavailable'} style={{

                            display: 'inline-block', padding: '4px 8px', borderRadius: 12,

                            background: 'var(--bg-secondary)',

                            color: getMasteryColor(pl, status),

                            fontWeight: 'bold',

                            fontSize: 12

                          }}>

                            {pl}%

                          </div>

                        ) : (

                          <span style={{ color: 'var(--text-secondary)', fontSize: 12 }}>Not assessed</span>

                        )}

                      </td>

                    );

                  })}

                </tr>

              ))

            )}

          </tbody>

        </table>

      </div>

      {selected && <div className="section-card"><h2 className="section-title">Evidence for {selected.name}</h2>{data.skills.map(skill => {

        const evidence = selected.evidence?.[skill.id]; const metric = evidence?.independent_accuracy;

        return <p key={skill.id} style={{color: 'var(--text-secondary)'}}>{skill.name}: {evidence?.observation_count ?? 0} confirmed observations · Independent {metric?.denominator ? `${metric.correct}/${metric.denominator}` : 'No evidence'} · Last server receipt {evidence?.last_received_at ? new Date(evidence.last_received_at).toLocaleString() : 'Not recorded'}</p>;

      })}</div>}

      {data.definitions && <div className="section-card"><h2 className="section-title">Metric definitions</h2>{Object.entries(data.definitions).map(([key, detail]) => <p key={key} style={{color: 'var(--text-secondary)', fontSize: 12}}>{detail}</p>)}</div>}

    </Layout>

  );

}
