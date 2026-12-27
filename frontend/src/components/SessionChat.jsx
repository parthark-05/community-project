import { useCallback, useEffect, useRef, useState } from 'react'
import { apiRequest } from '../services/api.js'
import './SessionChat.css'

export default function SessionChat({ session, onClose }) {
  const dialog = useRef(null)
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [readOnly, setReadOnly] = useState(session.status === 'COMPLETED')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [loading, setLoading] = useState(true)
  const bottom = useRef(null)
  const inFlight = useRef(false)
  const path = `/sessions/requests/${encodeURIComponent(session.publicId)}/chat`

  const refresh = useCallback(async () => {
    if (inFlight.current) return
    inFlight.current = true
    try {
      const data = await apiRequest(path)
      setMessages(data.messages ?? [])
      setReadOnly(data.readOnly)
      setError('')
    } catch (err) {
      setError(err.message || 'Could not load the conversation.')
    } finally {
      inFlight.current = false
      setLoading(false)
    }
  }, [path])

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    void refresh()
    const timer = window.setInterval(() => { void refresh() }, 10000)
    return () => { window.clearInterval(timer); element?.close() }
  }, [refresh])

  useEffect(() => { bottom.current?.scrollIntoView({ block: 'nearest' }) }, [messages.length])

  const send = async (event) => {
    event.preventDefault()
    if (!draft.trim() || sending || readOnly) return
    setSending(true)
    setError('')
    try {
      const data = await apiRequest(path, { method: 'POST', body: { text: draft.trim() } })
      setMessages((current) => current.some((item) => item.id === data.message.id) ? current : [...current, data.message])
      setDraft('')
    } catch (err) {
      setError(err.message || 'Could not send your message.')
    } finally {
      setSending(false)
    }
  }

  return <dialog className="session-chat-dialog" ref={dialog} onCancel={onClose} onClick={(event) => { if (event.target === event.currentTarget) onClose() }} aria-labelledby="session-chat-title">
    <div className="session-chat-content">
      <header><div><span className="section-kicker">SESSION CHAT</span><h2 id="session-chat-title">{session.participant?.name || 'Campus peer'}</h2></div><button className="complaint-dialog-close" type="button" aria-label="Close chat" onClick={onClose}>×</button></header>
      <div className="session-chat-messages" aria-live="polite">
        {loading ? <p>Loading conversation…</p> : messages.length === 0 ? <p>No messages yet.</p> : messages.map((item) => <div className={`session-chat-message ${item.mine ? 'is-mine' : ''}`} key={item.id}><p>{item.text}</p><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</time></div>)}
        <div ref={bottom} />
      </div>
      {error && <p className="complaint-error" role="alert">{error}</p>}
      {readOnly ? <p className="session-chat-readonly">This session is complete. Chat history is read-only.</p> : <form className="session-chat-compose" onSubmit={send}>
        <label className="sr-only" htmlFor="session-chat-input">Message</label>
        <textarea id="session-chat-input" value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={1000} rows={2} placeholder="Write a message…" required />
        <button className="button button-small" type="submit" disabled={sending || !draft.trim()}>{sending ? 'Sending…' : 'Send'}</button>
      </form>}
    </div>
  </dialog>
}
