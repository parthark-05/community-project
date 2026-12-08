

import { useEffect, useState } from 'react'
import { avatarFor, collegeLine } from './DiscoverySection.jsx'
import { createSessionRequest } from '../../services/sessionService.js'
import DropdownSelect from '../DropdownSelect.jsx'
import { SessionDatePicker, SessionTimePicker } from '../SessionPickers.jsx'

const meetupSpots = ['RNSIT Canteen', 'College Amphitheatre', 'Library Lawn', 'RR Nagar Cafe', 'Online / Meet']
const durationOptions = ['30 minutes', '1 hour', '1 hour 30 minutes', '2 hours', '3 hours', '4 hours']
const durationMinutesFor = (label) => ({ '30 minutes': 30, '1 hour': 60, '1 hour 30 minutes': 90, '2 hours': 120, '3 hours': 180, '4 hours': 240 })[label]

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
  const [duration, setDuration] = useState('1 hour')
  const [location, setLocation] = useState(meetupSpots[0])
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [requestSent, setRequestSent] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    setRequestSent(false)
    setErrorMessage('')
  }, [profile.publicId])

  async function handleSubmit(event) {
    event.preventDefault()
    if (!date || !startTime || !location) {
      setErrorMessage('Choose a preferred day, time and meetup spot to continue.')
      return
    }

    setLoading(true)
    setErrorMessage('')

    try {
      await createSessionRequest({
        recipientPublicId: profile.publicId,
        date,
        startTime,
        durationMinutes: durationMinutesFor(duration),
        location: location.trim(),
        message: message.trim(),
      })

      setRequestSent(true)
      setDate('')
      setStartTime('')
      setDuration('1 hour')
      setLocation(meetupSpots[0])
      setMessage('')
    } catch (error) {
      setErrorMessage(
        error.message || 'Unable to send the request. Please try again.'
      )
    } finally {
      setLoading(false)
    }
  }

  if (requestSent) return <section className="session-request-success-state" role="status" aria-live="polite">
    <span className="session-success-icon" aria-hidden="true"><svg viewBox="0 0 64 64" fill="none"><circle cx="32" cy="32" r="29" /><path d="m18 33 9 9 19-20" /></svg></span>
    <h2 id="profile-dialog-title">Your session request was sent successfully!</h2>
    <p>You can track its status anytime in your Dashboard.</p>
  </section>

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

      <h3>Propose a Skill Swap</h3>
      <p>Choose a campus meetup spot and a preferred day and time. They can respond before anything is confirmed.</p>

      <form onSubmit={handleSubmit} className="session-request-form">
        <div className="session-request-fields">
          <SessionDatePicker value={date} onChange={setDate} label="Preferred day" />
          <SessionTimePicker value={startTime} onChange={setStartTime} label="Preferred time" />
          <DropdownSelect fieldId="session-meetup-spot" label="RNSIT meetup spot" value={location} options={meetupSpots} onChange={setLocation} />
          <DropdownSelect fieldId="session-duration" label="Session length" value={duration} options={durationOptions} onChange={setDuration} />
          <label className="profile-field session-request-note">Short intro note <small>Optional · up to 300 characters</small>
            <textarea value={message} onChange={(event) => setMessage(event.target.value)} maxLength={300} placeholder="Hi! I’d love to learn together. I can help you with…" />
          </label>
        </div>

        {errorMessage && (
          <p className="request-error">{errorMessage}</p>
        )}

        <button className="button session-request-submit" type="submit" disabled={loading}>{loading ? 'Sending…' : 'Send swap proposal'} <span>↗</span></button>
      </form>
    </>
  )
}
