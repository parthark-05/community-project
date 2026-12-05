import mongoose from 'mongoose'

export async function connectDatabase(uri) {
  mongoose.connection.on('disconnected', () => console.warn('MongoDB disconnected.'))
  mongoose.connection.on('reconnected', () => console.log('MongoDB reconnected.'))

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 })
  console.log('MongoDB connected.')
}

export async function isDatabaseHealthy() {
  // readyState 1 means "connected"
  if (mongoose.connection.readyState !== 1) return false

  try {
    // Ask the database to reply, to confirm it is really responding
    await mongoose.connection.db.admin().command({ ping: 1 }, { timeoutMS: 2000 })
    return true
  } catch {
    return false
  }
}
