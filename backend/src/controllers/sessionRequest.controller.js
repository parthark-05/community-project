import { changeStatus, createRequest, listRequests } from '../services/sessionRequest.service.js'
import { validatePagingQuery } from '../utils/discoveryValidation.js'
import { sendInvalid, sendResult } from '../utils/respond.js'
import { validateSessionRequest } from '../utils/sessionValidation.js'

export async function postRequest(req, res) {
  const { data, errors } = validateSessionRequest(req.body)
  if (errors.length) return sendInvalid(res, 'Check the highlighted fields.', errors)

  sendResult(res, await createRequest(req.user, data), 201)
}

export const changeRequest = (action) => async (req, res) => {
  sendResult(res, await changeStatus(req.user, req.params.requestId, action))
}

export const getList = (listName) => async (req, res) => {
  const { values, errors } = validatePagingQuery(req.query)
  if (errors.length) return sendInvalid(res, 'Check the query parameters.', errors)

  res.json(await listRequests(req.user, listName, values))
}
