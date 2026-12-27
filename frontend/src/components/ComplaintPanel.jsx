import DropdownSelect from './DropdownSelect.jsx'
import { useEffect, useState } from 'react'
import { apiRequest } from '../services/api.js'
import './ComplaintPanel.css'

const categories = ['Student behaviour', 'Session issue', 'Website issue', 'Other']
const emptyForm = { category: '', subject: '', description: '' }

export default function ComplaintPanel() {
  const [form, setForm] = useState(emptyForm)
  const [complaints, setComplaints] = useState([])
  const [expandedId, setExpandedId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    apiRequest('/complaints/mine')
      .then((data) => { if (active) setComplaints(data.results ?? []) })
      .catch((err) => { if (active) setError(err.message || 'Could not load complaints.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const change = (event) => {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
    setNotice('')
  }

  const submit = async (event) => {
    event.preventDefault()
    if (sending) return
    if (!form.category) { setError('Choose a complaint category.'); return }
    setError('')
    setNotice('')
    setSending(true)
    try {
      const data = await apiRequest('/complaints', { method: 'POST', body: form })
      setComplaints((current) => [data.complaint, ...current])
      setForm(emptyForm)
      setNotice('Your complaint has been submitted for review.')
    } catch (err) {
      setError(err.message || 'Could not submit your complaint.')
    } finally {
      setSending(false)
    }
  }

  return <section className="dashboard-section complaint-section" id="complaints">
    <div className="section-heading"><div><span className="section-kicker">HELP &amp; SUPPORT</span><h2>Raise a Complaint</h2><p className="matches-subtitle">Report a session, student behaviour or website issue for review.</p></div></div>
    <div className="complaint-grid">
      <form className="dashboard-panel complaint-form" onSubmit={submit}>
        <h3>New complaint</h3>
        <DropdownSelect fieldId="complaint-category" label="Category" value={form.category} placeholder="Choose a category" options={categories} onChange={(category) => { setForm((current) => ({ ...current, category })); setNotice('') }} />
        <label>Subject<input name="subject" value={form.subject} onChange={change} minLength={3} maxLength={120} required placeholder="Briefly describe the issue" /></label>
        <label>Description<textarea name="description" value={form.description} onChange={change} minLength={10} maxLength={2000} rows={5} required placeholder="Explain what happened and include relevant session details." /></label>
        {error && <p className="complaint-error" role="alert">{error}</p>}
        {notice && <p className="complaint-notice" role="status">{notice}</p>}
        <button className="button" type="submit" disabled={sending}>{sending ? 'Submitting…' : 'Submit complaint'}</button>
      </form>
      <div className="dashboard-panel complaint-history"><h3>My complaints</h3>
        {loading ? <p>Loading complaints…</p> : complaints.length === 0 ? <p>No complaints submitted yet.</p> : complaints.map((item) => <article className="complaint-item" key={item.publicId}>
          <button className="complaint-history-button" type="button" aria-expanded={expandedId === item.publicId} onClick={() => setExpandedId((current) => current === item.publicId ? null : item.publicId)}>
            <strong>{item.subject}</strong><span className={`complaint-status complaint-status-${item.status.toLowerCase().replaceAll(' ', '-')}`}>{item.status}</span>
          </button>
          {expandedId === item.publicId && <div className="complaint-details"><small>{item.category} · {new Date(item.createdAt).toLocaleDateString()}</small><p>{item.description}</p>{item.resolution && <p>Resolution: {item.resolution}</p>}</div>}
        </article>)}
      </div>
    </div>
  </section>
}
