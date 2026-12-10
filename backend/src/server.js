import mongoose from 'mongoose'
import app from './app.js'
import { connectDatabase } from './config/database.js'
import { configureDns } from './config/dns.js'
import { env } from './config/env.js'
import { emailService } from './services/email.service.js'

// Must run before connecting, because connecting to Atlas starts with a DNS lookup
configureDns(env.dnsServers)

try {
  await connectDatabase(env.mongodbUri)
} catch (error) {
  // Only the error name and code are printed. The message is left out so credentials can never be exposed.
  const code = error.codeName ?? error.code
  console.error(`Could not connect to MongoDB (${error.name}${code ? `, ${code}` : ''}). Check MONGODB_URI, DNS_SERVERS and your database access settings.`)
  process.exit(1)
}

// By default (127.0.0.1) only this computer can reach the server. Hosting sets HOST=0.0.0.0.
const server = app.listen(env.port, env.host, (error) => {
  if (error) {
    console.error(`Could not start the server on port ${env.port} (${error.code}).`)
    process.exit(1)
  }
  console.log(`KalaSetu backend running on ${env.host}:${env.port}`)
  if (env.serveFrontend) console.log('Serving the built frontend from this server.')
  else if (env.nodeEnv.toLowerCase() === 'production') console.warn('Frontend build not found (frontend/dist). Serving the API only.')
  if (env.devAuthEnabled) {
    console.warn('WARNING: temporary development authentication (X-Dev-User-Id) is ON.')
  }
  void emailService.reportStatus()
})

// Close connections cleanly when you press Ctrl+C
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    server.close()
    mongoose.disconnect().finally(() => process.exit(0))
  })
}
