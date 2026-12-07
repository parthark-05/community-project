// The backend's profile endpoints (see backend/src/routes/profile.routes.js).
// All of them need a signed-in session. Each resolves with the profile object.
import { apiRequest } from './api.js'

// Concurrent calls share one request (React StrictMode runs effects twice in development)
let loading = null
export function getProfile() {
  loading ??= apiRequest('/profile')
    .then((data) => data.profile)
    .finally(() => {
      loading = null
    })
  return loading
}

// Sends name, bio, skillsToTeach, skillsToLearn and availability. Answers 201, or 409
// PROFILE_EXISTS if the profile was already completed.
export const createProfile = async (fields) => (await apiRequest('/profile', { method: 'POST', body: fields })).profile

// Sends only the fields that changed. Answers 409 PROFILE_NOT_COMPLETED before a profile exists.
export const updateProfile = async (fields) => (await apiRequest('/profile', { method: 'PATCH', body: fields })).profile
