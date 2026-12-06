import { avatarFor, collegeLine } from './DiscoverySection.jsx'

const SkillList = ({ skills }) => skills.map((skill) => <strong key={skill.skillName}>{skill.skillName} <small>· {skill.skillLevel}</small></strong>)

// A student's public profile, as shown by discovery. Contact and account details are never part of it.
export default function PersonDetail({ profile }) {
  return (
    <>
      <span className="section-kicker">SKILL EXCHANGE PROFILE</span>
      <h2 id="profile-dialog-title">Meet {profile.name}</h2>
      {profile.bio && <p className="profile-dialog-copy">{profile.bio}</p>}
      <div className="exchange-detail-top"><span className={`avatar ${avatarFor(profile.publicId)}`}>{profile.name.charAt(0).toUpperCase()}</span><span><strong>{collegeLine(profile) || 'RNSIT student'}</strong><small>Usually free: {profile.availability.join(', ')}</small></span></div>
      <div className="exchange-detail-grid">
        <div><span className="match-label">THEY CAN TEACH</span><SkillList skills={profile.skillsToTeach} /></div>
        <span className="exchange-detail-arrow" aria-hidden="true">↔</span>
        <div><span className="match-label">THEY WANT TO LEARN</span><SkillList skills={profile.skillsToLearn} /></div>
      </div>
      <p className="profile-demo-note">Session requests are not available yet.</p>
    </>
  )
}
