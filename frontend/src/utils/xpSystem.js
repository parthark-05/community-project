export const RANK_TIERS = [
  { rank: 'Curious Learner', color: '#A89F94', minXp: 0, nextXp: 100 },
  { rank: 'Skill Swapper', color: '#14B8A6', minXp: 100, nextXp: 300 },
  { rank: 'Kala Mentor', color: '#F97316', minXp: 300, nextXp: 600 },
  { rank: 'Setu Guide', color: '#FBBF24', minXp: 600, nextXp: null },
]

export const XP_PER_LEARNING_SESSION = 50
export const XP_TEACHING_BONUS = 25
export const XP_PROFILE_SETUP_BONUS = 15

export function getRankInfo(xp) {
  const totalXp = Math.max(0, Number.isFinite(Number(xp)) ? Math.floor(Number(xp)) : 0)
  const tier = [...RANK_TIERS].reverse().find((item) => totalXp >= item.minXp) || RANK_TIERS[0]
  const progress = tier.nextXp === null ? 100 : Math.max(0, Math.min(100, (totalXp / tier.nextXp) * 100))

  return {
    rank: tier.rank,
    color: tier.color,
    xp: totalXp,
    nextXp: tier.nextXp,
    progress,
  }
}
