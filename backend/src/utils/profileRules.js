// Profile rules, shared by the User model, request validators and discovery
export const SKILL_LEVELS = Object.freeze(['Beginner', 'Intermediate', 'Advanced'])

// Must match availabilityOptions in frontend/src/App.jsx
export const AVAILABILITY_OPTIONS = Object.freeze(['Weekday mornings', 'Weekday evenings', 'Weekends', 'Flexible'])

export const LIMITS = Object.freeze({
  name: { min: 2, max: 60 },
  bio: { max: 300 },
  skillName: { min: 2, max: 50 },
  skills: 10, // per list
})

// Lists that need at least one entry before a profile counts as complete
export const REQUIRED_LISTS = Object.freeze(['skillsToTeach', 'skillsToLearn', 'availability'])
