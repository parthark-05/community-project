import { isDatabaseHealthy } from '../config/database.js'

export async function getHealth(req, res) {
  const databaseUp = await isDatabaseHealthy()

  // 200 = everything works, 503 = a required service is unavailable
  res.status(databaseUp ? 200 : 503).json({
    status: databaseUp ? 'ok' : 'error',
    server: 'up',
    database: databaseUp ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString(),
  })
}
