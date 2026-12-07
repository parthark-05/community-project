// Small wrapper around fetch for talking to the KalaSetu backend.
// Sign-in is an HttpOnly cookie that the browser keeps and sends by itself, so nothing
// secret is ever stored here or in localStorage / sessionStorage.

const API_BASE_URL = '/api'

// What is thrown for any failed request. `status` is 0 when the server could not be reached.
export class ApiError extends Error {
  constructor(message, { status = 0, code, errors, data, cause } = {}) {
    super(message, { cause }) // cause: the original error, for debugging
    this.name = 'ApiError'
    this.status = status // HTTP status
    this.code = code // backend error code, such as 'UNAUTHENTICATED'
    this.errors = errors // field problems from the backend: [{ field, message }]
    this.data = data // the parsed response body
  }
}

// Bodies the browser must describe itself, so no JSON header is added for them
const isRawBody = (body) =>
  body instanceof FormData || body instanceof URLSearchParams || body instanceof Blob || body instanceof ArrayBuffer

const isPlainJson = (body) => Array.isArray(body) || Object.getPrototypeOf(body ?? null) === Object.prototype

async function readBody(response) {
  if (response.status === 204 || response.status === 205) return null

  const text = await response.text()
  if (!text) return null

  if (/json/i.test(response.headers.get('content-type') ?? '')) {
    try {
      return JSON.parse(text)
    } catch {
      // Not valid JSON after all: fall through and return the text
    }
  }
  return text
}

// The backend answers errors as { code, message, errors? }, or as { error } for 404 and 500
function describeFailure(response, data) {
  if (data && typeof data === 'object') {
    if (typeof data.message === 'string' && data.message) return data.message
    if (typeof data.error === 'string' && data.error) return data.error
  }
  return `Request failed (${response.status}${response.statusText ? ` ${response.statusText}` : ''}).`
}

// apiRequest('/health')
// apiRequest('/profile', { method: 'PATCH', body: { bio: 'Hello' } })
// Resolves with the parsed response (JSON, text, or null when empty); throws ApiError otherwise.
export async function apiRequest(endpoint, options = {}) {
  const { headers: customHeaders, body, ...otherOptions } = options

  const headers = new Headers(customHeaders)
  let requestBody = body
  if (body !== undefined && body !== null) {
    if (!isRawBody(body) && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
    if (isPlainJson(body)) requestBody = JSON.stringify(body)
  }

  const path = endpoint.startsWith('/') ? endpoint : `/${endpoint}`

  let response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...otherOptions,
      headers,
      body: requestBody,
      credentials: 'include', // always send the session cookie; cannot be overridden by mistake
    })
  } catch (error) {
    if (error?.name === 'AbortError') throw error // cancelled on purpose
    throw new ApiError('Could not reach the server. Check your connection and try again.', { cause: error })
  }

  const data = await readBody(response)

  if (!response.ok) {
    throw new ApiError(describeFailure(response, data), {
      status: response.status,
      code: data?.code,
      errors: data?.errors,
      data,
    })
  }
  return data
}
