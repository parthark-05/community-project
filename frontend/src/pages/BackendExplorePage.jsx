import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import DiscoverySection from '../components/discovery/DiscoverySection.jsx'
import PersonDetail from '../components/discovery/PersonDetail.jsx'

export default function BackendExplorePage({ navigate }) {
  const [selectedProfile, setSelectedProfile] = useState(null)

  useEffect(() => {
    if (!selectedProfile) return undefined
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setSelectedProfile(null)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [selectedProfile])

  return (
    <section className="app-page page-width explore-page backend-explore-page">
      <div className="page-intro">
        <span className="section-kicker">EXPLORE THE RNSIT COMMUNITY</span>
        <h1>Find a skill worth sharing.</h1>
        <p>Discover campus peers, compare levels, and start with a shared interest.</p>
      </div>

      <DiscoverySection
        onView={setSelectedProfile}
        onFinishProfile={() => navigate('/auth?mode=signup')}
      />

      <AnimatePresence>
        {selectedProfile && (
          <motion.div
            className="profile-modal-backdrop"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setSelectedProfile(null)
            }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.section
              className="profile-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="profile-dialog-title"
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
            >
              <div className="profile-dialog-topline">
                <span className="profile-dialog-mark" aria-hidden="true">✳</span>
                <button
                  className="profile-close"
                  type="button"
                  aria-label="Close profile"
                  onClick={() => setSelectedProfile(null)}
                >×</button>
              </div>
              <PersonDetail key={selectedProfile.publicId} profile={selectedProfile} />
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}
