
import { apiRequest } from './api.js'

// Send a new learning-session request to the backend.
export function createSessionRequest(details) {
  return apiRequest('/sessions/requests', {
    method: 'POST',
    body: details,
  })
}

export async function getSessionRequests(direction) {
  if (!['incoming', 'outgoing', 'upcoming', 'past'].includes(direction)) throw new Error('Choose a supported request list.')
  const endpoint = direction === 'upcoming' || direction === 'past' ? `/sessions/${direction}` : `/sessions/requests/${direction}`
  const data = await apiRequest(endpoint)
  return data.results ?? []
}

export function respondToSessionRequest(requestId, action, point) {
  if (!['accept', 'decline', 'cancel'].includes(action)) throw new Error('Unsupported request action.')
  return apiRequest(`/sessions/requests/${encodeURIComponent(requestId)}/${action}`, { method: 'POST', ...(point ? { body: point } : {}) })
}

const requestPath = (requestId, action) => `/sessions/requests/${encodeURIComponent(requestId)}/${action}`

export async function getSessionVerification(requestId) {
  return apiRequest(requestPath(requestId, 'verification'))
}

export async function confirmSessionEnd(requestId, point) {
  return apiRequest(requestPath(requestId, 'end'), { method: 'POST', body: point })
}

export async function getRewardBalance() {
  const data = await apiRequest('/rewards/balance')
  return data.balance ?? { credits: 0, xp: 0 }
}

// Feedback written about you. The backend only returns it once both students have written theirs.
export async function getReceivedFeedback() {
  const data = await apiRequest('/feedback/received?limit=3')
  return { summary: data.summary ?? { average: null, count: 0 }, results: data.results ?? [] }
}

export async function getSessionFeedback(requestId) {
  return apiRequest(requestPath(requestId, 'feedback'))
}

export async function submitSessionFeedback(requestId, feedback) {
  return apiRequest(requestPath(requestId, 'feedback'), { method: 'POST', body: feedback })
}
