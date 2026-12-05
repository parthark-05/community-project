// Trims, and removes control characters
export const clean = (text) => text.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '').trim()

// For one-line values, also turns any run of spaces or line breaks into a single space
export const cleanLine = (text) => clean(text).replace(/\s+/g, ' ')

// Finds the option matching the text, ignoring capitals and extra spaces
export function matchOption(options, text) {
  const wanted = cleanLine(text).toLowerCase()
  return options.find((option) => option.toLowerCase() === wanted)
}

// Makes user text safe to place inside a regular expression
export const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
