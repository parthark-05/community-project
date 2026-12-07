// Each test file gets its own temporary database, so the application's real database
// is never opened, read or changed by the tests.
import { randomBytes } from 'node:crypto'
import mongoose from 'mongoose'
import { configureDns } from '../../src/config/dns.js'
import { env } from '../../src/config/env.js'

export const TEST_DB_PATTERN = /^kalasetu_test_([0-9a-z]{8,9})_[0-9a-f]{6}$/

// At most 38 characters, the limit on shared Atlas clusters
const newName = () => `kalasetu_test_${Date.now().toString(36)}_${randomBytes(3).toString('hex')}`

let expectedName = null

// Checked before anything destructive
export function assertIsolated() {
  const actual = mongoose.connection.db?.databaseName
  if (!expectedName || actual !== expectedName || !TEST_DB_PATTERN.test(actual)) {
    throw new Error('Refusing to continue: not connected to the temporary test database.')
  }
}

// Driver error messages can include server addresses, so only the name and code are kept
export const safeError = (action, error) =>
  new Error(`${action} failed (${error.name}${error.codeName ?? error.code ? `, ${error.codeName ?? error.code}` : ''}).`)

export async function openTestDatabase() {
  expectedName = newName()
  try {
    configureDns(env.dnsServers)
    await mongoose.connect(env.mongodbUri, { dbName: expectedName, serverSelectionTimeoutMS: 15000 })
  } catch (error) {
    throw safeError('Connecting to the test database', error)
  }
  assertIsolated()

  const hello = await mongoose.connection.db.command({ hello: 1 })
  if (!hello.setName && hello.msg !== 'isdbgrid') {
    await mongoose.disconnect()
    throw new Error('Tests need a MongoDB replica set (Atlas is one), because completion uses transactions.')
  }
  // Unique and expiry indexes must exist before the tests rely on them
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()))
}

export async function emptyTestDatabase() {
  assertIsolated()
  await Promise.all(Object.values(mongoose.models).map((model) => model.deleteMany({})))
}

// Dropping a whole database is not allowed on some Atlas plans, so each collection is
// dropped; MongoDB removes a database once it has none
export async function removeCollections(db) {
  if (!TEST_DB_PATTERN.test(db.databaseName)) throw new Error('Refusing to remove a non-test database.')
  for (const { name } of await db.listCollections({}, { nameOnly: true }).toArray()) {
    await db.collection(name).drop()
  }
}

export async function destroyTestDatabase() {
  if (mongoose.connection.readyState !== 1) return
  try {
    assertIsolated()
    await removeCollections(mongoose.connection.db)
  } catch (error) {
    throw safeError('Removing the test database (run "npm run test:cleanup")', error)
  } finally {
    await mongoose.disconnect()
  }
}
