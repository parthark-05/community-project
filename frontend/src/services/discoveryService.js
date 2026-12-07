// The backend's discovery endpoints (see backend/src/routes/discovery.routes.js).
// Both need a signed-in session and only ever return other students' public details.
import { apiRequest } from './api.js'

// Leaves out empty values, as the backend would otherwise treat them as filters
function toQuery(params) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && String(value).trim() !== '') query.set(key, String(value).trim())
  }
  const text = query.toString()
  return text ? `?${text}` : ''
}

// Direct search and filters. `filters` may hold: search, teaches, learns, level, availability,
// page, limit. Resolves with { results: [publicProfile], pagination }.
export const searchProfiles = (filters, { signal } = {}) => apiRequest(`/discovery${toQuery(filters)}`, { signal })

// Personalised matches, best first. Resolves with
// { results: [{ profile, score, mutual, explanation }], pagination }.
// Answers 409 PROFILE_NOT_COMPLETED until the member's own profile is complete.
export const getRecommendations = ({ page, limit } = {}, { signal } = {}) => apiRequest(`/discovery/recommendations${toQuery({ page, limit })}`, { signal })
