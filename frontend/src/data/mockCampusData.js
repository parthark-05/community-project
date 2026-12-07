export const skillCategories = [
  { icon: '♫', name: 'Music & Dance', detail: 'Guitar, vocals, dance' },
  { icon: '✦', name: 'Art & Craft', detail: 'Watercolour, sketching, design' },
  { icon: '⌘', name: 'Technology & Editing', detail: 'Coding, video editing, UI tools' },
  { icon: '↗', name: 'Wellness & Sports', detail: 'Yoga, fitness, outdoor sports' },
]

export const skillLevels = ['Beginner', 'Intermediate', 'Advanced']

export const progressionBadges = [
  { id: 'first-exchange', name: 'First Exchange', description: 'Complete your first confirmed session.', sessions: 1, mark: '✳' },
  { id: 'routine-builder', name: 'Routine Builder', description: 'Complete three confirmed sessions.', sessions: 3, mark: '◷' },
  { id: 'campus-connector', name: 'Campus Connector', description: 'Complete five confirmed sessions.', sessions: 5, mark: '⌖' },
  { id: 'kalasetu-mentor', name: 'KalaSetu Mentor', description: 'Complete ten confirmed sessions.', sessions: 10, mark: '✦' },
]

export function getUnlockedBadges(completedSessions = 0) {
  return progressionBadges.filter((badge) => completedSessions >= badge.sessions)
}

export const demoStudent = {
  id: 'partha-demo',
  name: 'Partha', initial: 'P', avatar: 'avatar-peach',
  email: 'partha@rnsit.ac.in',
  verified: true,
  bio: 'Curious about dance and always happy to share guitar basics with a fellow student.',
  canTeach: [{ name: 'Acoustic guitar', category: 'Music & Dance', level: 'Intermediate' }],
  wantsToLearn: [{ name: 'Contemporary dance', category: 'Wellness & Sports', level: 'Beginner' }],
  recognitionCredits: 15,
  completedSessions: 3,
  xp: 140,
  feedbackTags: ['Patient Teacher', 'Great Vibe'],
  availability: 'Weekday evenings',
  distanceKm: 0.4,
}

export const demoAccounts = [
  demoStudent,
  {
    id: 'nithika-demo', name: 'Nithika', initial: 'N', avatar: 'avatar-lilac', email: 'nithika@rnsit.ac.in', verified: true,
    bio: 'A patient dance learner who enjoys helping friends get comfortable with creative skills.',
    canTeach: [{ name: 'Contemporary dance', category: 'Wellness & Sports', level: 'Intermediate' }],
    wantsToLearn: [{ name: 'Acoustic guitar', category: 'Music & Dance', level: 'Beginner' }],
    recognitionCredits: 18, completedSessions: 5, xp: 265, feedbackTags: ['Patient Teacher', 'Great Vibe'], availability: 'Weekday evenings',
  },
  {
    id: 'prarthana-demo', name: 'Prarthana', initial: 'P', avatar: 'avatar-peach', email: 'prarthana@rnsit.ac.in', verified: true,
    bio: 'Creative at heart, always ready to share a few sketching tips and learn something new.',
    canTeach: [{ name: 'Sketching', category: 'Art & Craft', level: 'Intermediate' }],
    wantsToLearn: [{ name: 'Video editing', category: 'Technology & Editing', level: 'Beginner' }],
    recognitionCredits: 15, completedSessions: 2, xp: 140, feedbackTags: ['Clear Basics'], availability: 'Weekends',
  },
  {
    id: 'riya-demo', name: 'Riya', initial: 'R', avatar: 'avatar-green', email: 'riya@rnsit.ac.in', verified: true,
    bio: 'Enjoys making things, sharing what she knows, and learning from other campus students.',
    canTeach: [{ name: 'Web design', category: 'Technology & Editing', level: 'Advanced' }],
    wantsToLearn: [{ name: 'Watercolour painting', category: 'Art & Craft', level: 'Beginner' }],
    recognitionCredits: 24, completedSessions: 7, xp: 340, feedbackTags: ['Reliable', 'Clear Basics'], availability: 'Flexible',
  },
]

const sampleStudentsBase = [
  {
    id: 'mira', name: 'Mira', initial: 'M', avatar: 'avatar-lilac', email: 'mira@rnsit.ac.in', verified: true,
    bio: 'Watercolour painter who loves helping beginners get comfortable with colour and brushwork.',
    canTeach: [{ name: 'Watercolour painting', category: 'Art & Craft', level: 'Intermediate' }],
    wantsToLearn: [{ name: 'Acoustic guitar', category: 'Music & Dance', level: 'Beginner' }],
    distanceKm: 1.2, availability: 'Weekends', completedSessions: 6, xp: 340, feedbackTags: ['Clear Basics', 'Patient Teacher'],
  },
  {
    id: 'aarav', name: 'Aarav', initial: 'A', avatar: 'avatar-peach', email: 'aarav@rnsit.ac.in', verified: true,
    bio: 'Intermediate guitarist who enjoys trading practice tips and discovering new creative skills.',
    canTeach: [{ name: 'Acoustic guitar', category: 'Music & Dance', level: 'Advanced' }],
    wantsToLearn: [{ name: 'Digital illustration', category: 'Art & Craft', level: 'Beginner' }],
    distanceKm: 0.8, availability: 'Weekday evenings', completedSessions: 9, xp: 650, feedbackTags: ['Great Vibe', 'Reliable'],
  },
  {
    id: 'ishita', name: 'Ishita', initial: 'I', avatar: 'avatar-green', email: 'ishita@rnsit.ac.in', verified: true,
    bio: 'Dance is my favourite way to reset after class. Happy to teach a few beginner-friendly steps.',
    canTeach: [{ name: 'Contemporary dance', category: 'Wellness & Sports', level: 'Intermediate' }],
    wantsToLearn: [{ name: 'Portrait sketching', category: 'Art & Craft', level: 'Beginner' }],
    distanceKm: 2.4, availability: 'After class', completedSessions: 4, xp: 0, feedbackTags: ['Encouraging', 'Great Vibe'],
  },
  {
    id: 'kabir', name: 'Kabir', initial: 'K', avatar: 'avatar-purple', email: 'kabir@rnsit.ac.in', verified: true,
    bio: 'Learning by making small projects. I can help you get started with Python and editing tools.',
    canTeach: [{ name: 'Python basics', category: 'Technology & Editing', level: 'Beginner' }],
    wantsToLearn: [{ name: 'Vocal practice', category: 'Music & Dance', level: 'Intermediate' }],
    distanceKm: 3.1, availability: 'Flexible', completedSessions: 2, xp: 140, feedbackTags: ['Clear Basics'],
  },
  {
    id: 'john', name: 'John', initial: 'J', avatar: 'avatar-coral', email: 'john@rnsit.ac.in', verified: true,
    bio: 'Dancer and campus-stage regular. I can teach contemporary basics and want to learn guitar.',
    canTeach: [{ name: 'Contemporary dance', category: 'Wellness & Sports', level: 'Advanced' }],
    wantsToLearn: [{ name: 'Acoustic guitar', category: 'Music & Dance', level: 'Intermediate' }],
    distanceKm: 1.6, availability: 'Weekday evenings', completedSessions: 7, xp: 340, feedbackTags: ['Patient Teacher', 'Great Vibe'],
  },
]

export const sampleStudents = [
  ...sampleStudentsBase,
  ...demoAccounts.slice(1).map((account, index) => ({
    ...account,
    distanceKm: [0.6, 1.1, 1.8][index],
    availability: account.availability || 'Flexible',
  })),
]

export const featuredMatches = sampleStudents.slice(0, 4).map((student) => ({
  id: student.id,
  name: student.name,
  initial: student.initial,
  teaches: student.canTeach[0].name,
  wants: student.wantsToLearn[0].name,
  category: student.canTeach[0].category,
  level: student.canTeach[0].level,
  distance: `${student.distanceKm} km`,
  availability: student.availability,
  avatar: student.avatar,
}))

export const initialSwapRequests = [
  { id: 'req-in-1', direction: 'incoming', studentId: 'mira', studentName: 'Mira', offered: 'Watercolour painting', requested: 'Acoustic guitar', status: 'pending' },
  { id: 'req-in-2', direction: 'incoming', studentId: 'ishita', studentName: 'Ishita', offered: 'Contemporary dance', requested: 'Acoustic guitar', status: 'pending' },
  { id: 'req-out-1', direction: 'outgoing', studentId: 'aarav', studentName: 'Aarav', offered: 'Acoustic guitar', requested: 'Digital illustration', status: 'waiting' },
]

export const initialOpenRequests = [
  { id: 'open-1', studentName: 'Nikhil', studentId: 'kabir', text: 'Free after 4 PM near RNSIT Canteen to learn basic Premiere Pro — can teach acoustic guitar.', category: 'Technology & Editing', when: 'Today · after 4 PM' },
  { id: 'open-2', studentName: 'Riya', studentId: 'mira', text: 'Looking for a beginner sketching buddy this weekend. I can help with yoga basics.', category: 'Art & Craft', when: 'This weekend' },
]

export const meetupSpots = ['RNSIT Canteen', 'College Amphitheatre', 'Library Lawn', 'RR Nagar Cafe', 'Online / Meet']
export const praiseTags = ['Patient Teacher', 'Clear Basics', 'Great Vibe']

export function normalizeSkill(value = '') {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

export function getStudentById(id) {
  const demoAccount = demoAccounts.find((account) => account.id === id)
  if (demoAccount) return demoAccount
  return sampleStudents.find((student) => student.id === id) || null
}
