// Removes temporary test databases left behind if a run was killed part-way.
//   npm run test:cleanup              those older than one hour
//   npm run test:cleanup -- --all     all of them (only when no tests are running)
// Only names created by the test suite can match.
import './testEnv.js'
import mongoose from 'mongoose'
import { configureDns } from '../../src/config/dns.js'
import { env } from '../../src/config/env.js'
import { removeCollections, safeError, TEST_DB_PATTERN } from './testDatabase.js'

const all = process.argv.includes('--all')

try {
  configureDns(env.dnsServers)
  await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 15000 })
  const { databases } = await mongoose.connection.db.admin().listDatabases({ nameOnly: true })

  let removed = 0
  for (const { name } of databases) {
    const match = TEST_DB_PATTERN.exec(name)
    if (!match) continue
    if (!all && Date.now() - parseInt(match[1], 36) < 60 * 60 * 1000) continue
    await removeCollections(mongoose.connection.getClient().db(name))
    removed += 1
  }
  console.log(`Removed ${removed} leftover test database(s).`)
} catch (error) {
  console.error(safeError('Cleanup', error).message)
  process.exitCode = 1
} finally {
  await mongoose.disconnect()
}
