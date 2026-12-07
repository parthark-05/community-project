// DEVELOPMENT ONLY. Run by hand to create (or remove) a test account for a fictional
// "Demo" student, so the profile endpoints can be tried before OTP sign-in exists.
//   npm run dev:test-user
//   npm run dev:test-user -- --remove
import mongoose from 'mongoose'
import { connectDatabase } from '../config/database.js'
import { configureDns } from '../config/dns.js'
import { env } from '../config/env.js'
import { Student } from '../models/Student.js'
import { User } from '../models/User.js'

const TEST_EMAIL = 'demoira25cy@rnsit.ac.in'

async function run() {
  const student = await Student.findOne({ collegeEmail: TEST_EMAIL, name: /^Demo / })
  if (!student) throw new Error('Demo student missing')

  await User.init()
  let user = await User.findOne({ collegeEmail: TEST_EMAIL })

  if (process.argv.includes('--remove')) {
    // Only an unverified account can be removed, so a real one is never deleted
    const { deletedCount } = await User.deleteOne({ collegeEmail: TEST_EMAIL, isEmailVerified: false })
    console.log(deletedCount ? 'Test user removed.' : 'No test user to remove.')
    return
  }

  if (user) {
    console.log('Test user already exists.')
  } else {
    user = await User.create({ student: student._id, collegeEmail: TEST_EMAIL })
    console.log('Test user created.')
  }
  console.log(`Use this request header:  X-Dev-User-Id: ${user.id}`)
}

if (!env.devAuthEnabled) {
  console.error('Refused: needs NODE_ENV=development and ENABLE_DEV_AUTH=true.')
  process.exitCode = 1
} else {
  try {
    configureDns(env.dnsServers)
    await connectDatabase(env.mongodbUri)
    await run()
  } catch (error) {
    // Only the error name and code are printed, so credentials are never exposed
    const code = error.codeName ?? error.code
    console.error(`Test user script failed (${error.name}${code ? `, ${code}` : ''}). Have you run the student seed?`)
    process.exitCode = 1
  } finally {
    await mongoose.disconnect()
  }
}
