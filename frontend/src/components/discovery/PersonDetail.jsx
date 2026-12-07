

import { useState } from 'react'
import { avatarFor, collegeLine } from './DiscoverySection.jsx'
import { createSessionRequest } from '../../services/sessionService.js'

const SkillList = ({ skills = [] }) =>
  skills.map((skill) => (
    <strong key={skill.skillName}>
      {skill.skillName} <small>· {skill.skillLevel}</small>
    </strong>
  ))

// Displays a student's profile and allows another student to request a session.
export default function PersonDetail({ profile }) {
  const [date, setDate] = useState('')
  const [startTime, setStartTime] = useState('')
  const [durationMinutes, setDurationMinutes] = useState(60)
  const [location, setLocation] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [successMessage, setSuccessMessage] = useState('')
  const [errorMessage, setErrorMessage] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()

    setLoading(true)
    setSuccessMessage('')
    setErrorMessage('')

    try {
      await createSessionRequest({
        recipientPublicId: profile.publicId,
        date,
        startTime,
        durationMinutes: Number(durationMinutes),
        location: location.trim(),
        message: message.trim(),
      })

      setSuccessMessage('Your session request was sent successfully!')
      setDate('')
      setStartTime('')
      setDurationMinutes(60)
      setLocation('')
      setMessage('')
    } catch (error) {
      setErrorMessage(
        error.message || 'Unable to send the request. Please try again.'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <span className="section-kicker">SKILL EXCHANGE PROFILE</span>

      <h2 id="profile-dialog-title">Meet {profile.name}</h2>

      {profile.bio && (
        <p className="profile-dialog-copy">{profile.bio}</p>
      )}

      <div className="exchange-detail-top">
        <span className={`avatar ${avatarFor(profile.publicId)}`}>
          {profile.name.charAt(0).toUpperCase()}
        </span>

        <span>
          <strong>{collegeLine(profile) || 'RNSIT student'}</strong>
          <small>
            Usually free: {(profile.availability || []).join(', ')}
          </small>
        </span>
      </div>

      <div className="exchange-detail-grid">
        <div>
          <span className="match-label">THEY CAN TEACH</span>
          <SkillList skills={profile.skillsToTeach} />
        </div>

        <span className="exchange-detail-arrow" aria-hidden="true">
          ↔
        </span>

        <div>
          <span className="match-label">THEY WANT TO LEARN</span>
          <SkillList skills={profile.skillsToLearn} />
        </div>
      </div>

      <h3>Request a Learning Session</h3>
      <p>Choose a suitable date and time to request a session with this student.</p>

      <form onSubmit={handleSubmit} className="session-request-form">
        <label>
          Date
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            required
          />
        </label>

        <label>
          Start time
          <input
            type="time"
            value={startTime}
            onChange={(event) => setStartTime(event.target.value)}
            required
          />
        </label>

        <label>
          Duration
          <select
            value={durationMinutes}
            onChange={(event) => setDurationMinutes(event.target.value)}
            required
          >
            <option value={15}>15 minutes</option>
            <option value={30}>30 minutes</option>
            <option value={60}>1 hour</option>
            <option value={90}>1 hour 30 minutes</option>
            <option value={120}>2 hours</option>
            <option value={180}>3 hours</option>
            <option value={240}>4 hours</option>
          </select>
        </label>

        <label>
          Location
          <input
            type="text"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            minLength={2}
            maxLength={80}
            placeholder="Where should the session take place?"
            required
          />
        </label>

        <label>
          Message (optional)
          <textarea
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            maxLength={300}
            placeholder="Tell them what you would like to learn..."
          />
        </label>

        {successMessage && (
          <p className="request-success">{successMessage}</p>
        )}

        {errorMessage && (
          <p className="request-error">{errorMessage}</p>
        )}

        <button type="submit" disabled={loading}>
          {loading ? 'Sending...' : 'Send Session Request'}
        </button>
      </form>
    </>
  )
}
