export default function SkillLevel({ level = 'Beginner' }) {
  const activeSegments = { Beginner: 1, Intermediate: 2, Advanced: 3 }[level] || 1
  return <span className="skill-level-meter" role="img" aria-label={`${level} skill level`}>
    {[1, 2, 3].map((segment) => <i key={segment} className={segment <= activeSegments ? 'is-active' : ''} />)}
  </span>
}
