
import { apiRequest } from './api.js'

// Send a new learning-session request to the backend.
export function createSessionRequest(details) {
  return apiRequest('/sessions/requests', {
    method: 'POST',
    body: details,
  })
}
