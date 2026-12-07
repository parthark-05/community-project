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

// 127.0.0.1 means only this computer can reach the server during development
const server = app.listen(env.port, '127.0.0.1', (error) => {
  if (error) {
    console.error(`Could not start the server on port ${env.port} (${error.code}).`)
    process.exit(1)
  }
  console.log(`KalaSetu backend running at http://localhost:${env.port}`)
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
