import { AVAILABILITY_OPTIONS, SKILL_LEVELS } from './profileRules.js'
import { cleanLine, matchOption } from './text.js'

export const PAGING = Object.freeze({ defaultLimit: 10, maxLimit: 50, maxPage: 1000 })
const MAX_SEARCH_LENGTH = 50

function readTerm(value, field, errors) {
  const text = cleanLine(value)
  if (text.length > MAX_SEARCH_LENGTH) errors.push({ field, message: `Must be at most ${MAX_SEARCH_LENGTH} characters` })
  return text || undefined
}

function readChoice(options) {
  return (value, field, errors) => {
    if (!cleanLine(value)) return undefined
    const option = matchOption(options, value)
    if (!option) errors.push({ field, message: `Must be one of: ${options.join(', ')}` })
    return option
  }
}

function readWholeNumber(max) {
  return (value, field, errors) => {
    const number = /^\d{1,6}$/.test(value) ? Number(value) : 0
    if (number < 1 || number > max) errors.push({ field, message: `Must be a whole number from 1 to ${max}` })
    return number
  }
}

const pagingReaders = {
  page: readWholeNumber(PAGING.maxPage),
  limit: readWholeNumber(PAGING.maxLimit),
}

const filterReaders = {
  search: readTerm,
  teaches: readTerm,
  learns: readTerm,
  level: readChoice(SKILL_LEVELS),
  availability: readChoice(AVAILABILITY_OPTIONS),
}

function readQuery(query, readers) {
  const errors = []
  const values = { page: 1, limit: PAGING.defaultLimit }

  if (Object.keys(query).some((key) => !Object.hasOwn(readers, key))) {
    errors.push({ field: 'query', message: `Only these parameters are allowed: ${Object.keys(readers).join(', ')}` })
  }

  for (const [field, read] of Object.entries(readers)) {
    if (!Object.hasOwn(query, field)) continue
    // A repeated parameter arrives as a list, which is not accepted
    if (typeof query[field] !== 'string') {
      errors.push({ field, message: 'Send this parameter only once' })
      continue
    }
    values[field] = read(query[field], field, errors)
  }

  return { values, errors }
}

export const validateDiscoveryQuery = (query) => readQuery(query, { ...filterReaders, ...pagingReaders })
export const validatePagingQuery = (query) => readQuery(query, pagingReaders)
