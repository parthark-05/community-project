// Shared response shapes for controllers

export function sendInvalid(res, message, errors) {
  res.status(400).json({ code: 'VALIDATION_ERROR', message, errors })
}

// Services return either the response body, or { error: { status, code, message } }
export function sendResult(res, result, successStatus = 200) {
  if (result.error) {
    const { status, code, message } = result.error
    return res.status(status).json({ code, message })
  }
  res.status(successStatus).json(result)
}
