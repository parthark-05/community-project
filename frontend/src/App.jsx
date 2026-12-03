import './App.css'
import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import FluidCursor from './components/FluidCursor.jsx'

const categories = [
  { icon: '♫', name: 'Music', detail: 'Guitar, vocals, piano' },
  { icon: '✦', name: 'Art & craft', detail: 'Sketching, pottery, design' },
  { icon: '⌘', name: 'Technology', detail: 'Coding, editing, tools' },
  { icon: '↗', name: 'Wellness', detail: 'Dance, fitness, yoga' },
]

const exampleMatches = [
  { name: 'Mira', initial: 'M', teaches: 'Watercolour painting', wants: 'Guitar basics', category: 'Art & craft', level: 'Intermediate', distance: '1.2 km', availability: 'Weekends', avatar: 'avatar-lilac' },
  { name: 'Aarav', initial: 'A', teaches: 'Acoustic guitar', wants: 'Digital illustration', category: 'Music', level: 'Advanced', distance: '0.8 km', availability: 'Evenings', avatar: 'avatar-peach' },
  { name: 'Ishita', initial: 'I', teaches: 'Contemporary dance', wants: 'Portrait sketching', category: 'Wellness', level: 'Intermediate', distance: '2.4 km', availability: 'After class', avatar: 'avatar-green' },
  { name: 'Kabir', initial: 'K', teaches: 'Python basics', wants: 'Vocal practice', category: 'Technology', level: 'Beginner', distance: '3.1 km', availability: 'Flexible', avatar: 'avatar-purple' },
]

function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 40 40" fill="none">
        <path d="M8 14.5h10.5a6.5 6.5 0 0 1 0 13H14a6 6 0 0 1 0-12h2" />
        <path d="M32 25.5H21.5a6.5 6.5 0 0 1 0-13H26a6 6 0 0 1 0 12h-2" />
      </svg>
    </span>
  )
}

function App() {
  const [activeCategory, setActiveCategory] = useState('All skills')
  const [skillSearch, setSkillSearch] = useState('')
  const visibleMatches = exampleMatches.filter((match) => {
    const matchesCategory = activeCategory === 'All skills' || match.category === activeCategory
    const searchText = `${match.name} ${match.teaches} ${match.wants} ${match.category}`.toLowerCase()
    return matchesCategory && searchText.includes(skillSearch.trim().toLowerCase())
  })

  return (
    <main>
      <FluidCursor />
      <header className="topbar page-width">
        <a className="brand" href="#home" aria-label="KalaSetu home">
          <BrandMark />
          <span>KalaSetu</span>
        </a>
        <nav className="main-nav" aria-label="Main navigation">
          <motion.a href="#discover" whileTap={{ scale: 0.94, rotateX: 9, rotateY: -4 }} style={{ transformPerspective: 650 }}>Explore skills</motion.a>
          <motion.a href="#how-it-works" whileTap={{ scale: 0.94, rotateX: 9, rotateY: 4 }} style={{ transformPerspective: 650 }}>How it works</motion.a>
        </nav>
        <div className="nav-actions">
          <a className="sign-in" href="#sign-in">Sign in</a>
          <a className="button button-small" href="#join">Join the community <span>↗</span></a>
        </div>
      </header>

      <section className="hero page-width" id="home">
        <motion.div className="hero-copy" initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: 'easeOut' }}>
          <div className="eyebrow"><span className="eyebrow-dot" /> A little closer to what you love</div>
          <h1>Learn something new.<br /><em>Teach something you love.</em></h1>
          <p className="hero-description">Find your people, exchange skills, and grow together — right here in your campus community.</p>
          <div className="hero-actions">
            <a className="button" href="#matches">Find your next skill <span>↗</span></a>
            <a className="text-link" href="#how-it-works">How KalaSetu works <span>↓</span></a>
          </div>
          <div className="local-note"><span className="pin">⌖</span><span><strong>Close to campus, made for community</strong><small>Skill sessions are checked in within a 5 km campus zone</small></span></div>
        </motion.div>

        <div className="showcase-row" aria-label="Example of a campus skill exchange">
          <motion.article className="showcase-card showcase-left" initial={{ opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2, duration: 0.65 }} whileHover={{ y: -7 }}>
            <div className="showcase-card-head"><span className="showcase-icon">♫</span><span className="showcase-tag">CAN TEACH</span></div>
            <span className="card-kicker">A SKILL TO SHARE</span>
            <h3>Acoustic guitar</h3>
            <div className="skill-meter"><span style={{ width: '72%' }} /></div>
            <div className="showcase-foot"><span className="avatar avatar-peach">A</span><span><strong>Aarav</strong><small>Intermediate · evenings</small></span><span className="foot-arrow">↗</span></div>
          </motion.article>

          <motion.article className="showcase-card showcase-center" initial={{ opacity: 0, y: 34, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: 0.34, duration: 0.7, ease: 'easeOut' }}>
            <span className="center-tag">YOUR NEXT SKILL EXCHANGE</span>
            <div className="exchange-orb"><span className="orb-ring ring-one" /><span className="orb-ring ring-two" /><span className="orb-core">↗</span><i className="orb-dot dot-one" /><i className="orb-dot dot-two" /></div>
            <h3>Give a little.<br />Learn a lot.</h3>
            <span className="center-zone"><span /> WITHIN 5 KM OF CAMPUS</span>
          </motion.article>

          <motion.article className="showcase-card showcase-right" initial={{ opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.48, duration: 0.65 }} whileHover={{ y: -7 }}>
            <div className="showcase-card-head"><span className="showcase-icon learn-icon">✿</span><span className="showcase-tag purple-tag">WANTS TO LEARN</span></div>
            <span className="card-kicker">A NEW THING TO TRY</span>
            <h3>Watercolour art</h3>
            <div className="skill-meter purple-meter"><span style={{ width: '48%' }} /></div>
            <div className="showcase-foot"><span className="avatar avatar-lilac">M</span><span><strong>Mira</strong><small>Beginner · weekends</small></span><span className="foot-arrow">↗</span></div>
          </motion.article>
        </div>
      </section>

      <section className="community-strip page-width" aria-label="Community highlights">
        <div className="strip-intro"><span className="strip-mark">✳</span><span>One campus.<br /><strong>Countless things to learn.</strong></span></div>
        <div className="strip-stat"><strong>01</strong><span>Share what<br />you know</span></div>
        <div className="strip-stat"><strong>02</strong><span>Find your<br />skill match</span></div>
        <div className="strip-stat"><strong>03</strong><span>Learn from<br />each other</span></div>
        <div className="strip-end">A little knowledge<br /><em>goes a long way.</em></div>
      </section>

      <section className="discover page-width" id="discover">
        <div className="section-heading">
          <div><span className="section-kicker">A WORLD OF SKILLS, RIGHT HERE</span><h2>What are you curious about?</h2></div>
          <a className="text-link" href="#matches">See example matches <span>↗</span></a>
        </div>
        <div className="category-grid">
          {categories.map((category, index) => (
            <motion.button className={`category-card category-${index + 1} ${activeCategory === category.name ? 'is-selected' : ''}`} type="button" onClick={() => { setActiveCategory(category.name); document.getElementById('matches')?.scrollIntoView({ behavior: 'smooth' }) }} key={category.name} initial={{ opacity: 0, y: 15 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.25 }} transition={{ duration: 0.4, delay: index * 0.07 }} whileHover={{ y: -4 }} whileTap={{ scale: 0.97, rotateX: 5, rotateY: -2 }} style={{ transformPerspective: 700 }}>
              <span className="category-icon">{category.icon}</span><span className="category-arrow">↗</span>
              <h3>{category.name}</h3><p>{category.detail}</p>
            </motion.button>
          ))}
        </div>
      </section>

      <section className="matches page-width" id="matches">
        <div className="section-heading matches-heading">
          <div><span className="section-kicker">START WITH A SHARED INTEREST</span><h2>People to learn with</h2><p className="matches-subtitle">Example campus profiles · shown for the design preview</p></div>
          <label className="skill-search"><span aria-hidden="true">⌕</span><input value={skillSearch} onChange={(event) => setSkillSearch(event.target.value)} placeholder="Search skills or people" aria-label="Search example skill matches" /><kbd>/</kbd></label>
        </div>
        <div className="filter-row" aria-label="Filter by skill category">
          {['All skills', ...categories.map((category) => category.name)].map((category) => (
            <motion.button className={`filter-chip ${activeCategory === category ? 'active' : ''}`} type="button" key={category} onClick={() => setActiveCategory(category)} aria-pressed={activeCategory === category} whileTap={{ scale: 0.94, rotateX: 9, y: 1 }} style={{ transformPerspective: 650 }}>{category}</motion.button>
          ))}
          <span className="zone-chip"><span /> Within 5 km of campus</span>
        </div>
        <motion.div className="match-grid" layout>
          <AnimatePresence mode="popLayout">
            {visibleMatches.map((match) => (
              <motion.article className="match-card" key={match.name} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.24 }}>
                <div className="match-card-top"><span className={`avatar ${match.avatar}`}>{match.initial}</span><span className="match-distance">⌖ {match.distance}</span></div>
                <div className="match-person"><h3>{match.name}</h3><span>{match.availability}</span></div>
                <div className="match-skill"><span className="match-label">CAN TEACH</span><strong>{match.teaches}</strong><span className="match-level">{match.level}</span></div>
                <div className="match-skill wants"><span className="match-label">HOPES TO LEARN</span><strong>{match.wants}</strong></div>
                <span className="match-category">{match.category}</span>
              </motion.article>
            ))}
          </AnimatePresence>
          {visibleMatches.length === 0 && <div className="empty-matches"><span>✳</span><h3>No example matches yet</h3><p>Try another skill or category.</p><button type="button" className="text-link" onClick={() => { setActiveCategory('All skills'); setSkillSearch('') }}>Clear filters ↗</button></div>}
        </motion.div>
      </section>

      <section className="how page-width" id="how-it-works">
        <div className="how-heading"><span className="section-kicker">SIMPLE, HUMAN, LOCAL</span><h2>Learning is better<br />when it goes both ways.</h2><p>No fees to book. Just people sharing what they love, building skills and community along the way.</p><a className="button button-light" href="#join">Get started <span>↗</span></a></div>
        <div className="steps">
          <article className="step"><span className="step-number">01</span><div><h3>Put your skills out there</h3><p>Tell the community what you can teach and what you’re excited to learn.</p></div><span className="step-symbol">✳</span></article>
          <article className="step"><span className="step-number">02</span><div><h3>Find your kind of match</h3><p>Browse people, skill levels and availability across your campus community.</p></div><span className="step-symbol">⌕</span></article>
          <article className="step"><span className="step-number">03</span><div><h3>Meet, learn, share feedback</h3><p>Arrange a session together and celebrate what you learned from each other.</p></div><span className="step-symbol">↗</span></article>
        </div>
      </section>

      <footer className="footer page-width" id="join">
        <a className="brand" href="#home"><BrandMark /><span>KalaSetu</span></a>
        <span>A little skill from you. A new world for someone else.</span>
        <a className="footer-link" id="sign-in" href="#home">Your campus, your community <span>✳</span></a>
      </footer>
    </main>
  )
}

export default App
