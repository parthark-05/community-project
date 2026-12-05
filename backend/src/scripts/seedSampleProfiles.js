// DEVELOPMENT ONLY. Creates fictional, verified users with completed profiles, so that
// discovery and recommendations can be tried before email verification exists.
//   npm run seed:profiles      add any missing sample users
//   npm run remove:profiles    remove only the users this script created
import mongoose from 'mongoose'
import { connectDatabase } from '../config/database.js'
import { configureDns } from '../config/dns.js'
import { env } from '../config/env.js'
import { Student } from '../models/Student.js'
import { User } from '../models/User.js'

// Stored on every user created here. Cleanup removes records carrying this mark and no others.
const SEED_SOURCE = 'dev-sample-profiles'

const skill = (skillName, skillLevel) => ({ skillName, skillLevel })

// Each belongs to an existing fictional student from seedStudents.js. demoira25cy is left
// for the manual test user, and demojay26aiml is left without an account.
const sampleProfiles = [
  {
    email: 'demoasha22cs@rnsit.ac.in', name: 'Demo Asha', bio: 'Fictional sample profile. Plays guitar.',
    teach: [skill('Guitar', 'Advanced'), skill('Music theory', 'Intermediate')],
    learn: [skill('Pottery', 'Beginner'), skill('Python', 'Beginner')],
    availability: ['Weekends'],
  },
  {
    email: 'demobharat22ec@rnsit.ac.in', name: 'Demo Bharat', bio: 'Fictional sample profile. Enjoys coding.',
    teach: [skill('Python', 'Advanced')],
    learn: [skill('Guitar', 'Beginner')],
    availability: ['Weekday evenings'],
  },
  {
    email: 'democharu23is@rnsit.ac.in', name: 'Demo Charu', bio: 'Fictional sample profile. Paints on weekends.',
    teach: [skill('Watercolour painting', 'Intermediate')],
    learn: [skill('Acoustic guitar', 'Beginner')],
    availability: ['Weekends', 'Flexible'],
  },
  {
    email: 'demodev23me@rnsit.ac.in', name: 'Demo Dev', bio: 'Fictional sample profile. Learning to draw.',
    teach: [skill('Pottery', 'Beginner')],
    learn: [skill('Digital illustration', 'Beginner')],
    availability: ['Weekday mornings'],
  },
  {
    email: 'demoesha24cy@rnsit.ac.in', name: 'Demo Esha', bio: 'Fictional sample profile. Loves dancing.',
    teach: [skill('Contemporary dance', 'Advanced')],
    learn: [skill('Watercolour painting', 'Beginner')],
    availability: ['Flexible'],
  },
  {
    email: 'demofarhan24ee@rnsit.ac.in', name: 'Demo Farhan', bio: 'Fictional sample profile. Edits videos.',
    teach: [skill('Acoustic guitar', 'Intermediate'), skill('Video editing', 'Beginner')],
    learn: [skill('Cooking', 'Beginner')],
    availability: ['Weekday evenings', 'Weekends'],
  },
  {
    email: 'demogauri24cs@rnsit.ac.in', name: 'Demo Gauri', bio: 'Fictional sample profile. Cooks and does yoga.',
    teach: [skill('Cooking', 'Intermediate'), skill('Yoga', 'Advanced')],
    learn: [skill('Python', 'Intermediate')],
    availability: ['Weekday mornings'],
  },
  {
    email: 'demoharsh25cv@rnsit.ac.in', name: 'Demo Harsh', bio: 'Fictional sample profile. Illustrates comics.',
    teach: [skill('Digital illustration', 'Advanced')],
    learn: [skill('Yoga', 'Beginner'), skill('Contemporary dance', 'Beginner')],
    availability: ['Flexible'],
  },
]

async function seed() {
  const counts = { created: 0, existing: 0, otherAccount: 0, noStudent: 0 }

  for (const sample of sampleProfiles) {
    const student = await Student.findOne({ collegeEmail: sample.email, name: /^Demo / })
    if (!student) {
      counts.noStudent += 1
      continue
    }

    const found = await User.findOne({ $or: [{ student: student._id }, { collegeEmail: sample.email }] })
      .select('+seedSource')
    if (found) {
      // Existing accounts are never changed
      counts[found.seedSource === SEED_SOURCE ? 'existing' : 'otherAccount'] += 1
      continue
    }

    await User.create({
      seedSource: SEED_SOURCE,
      student: student._id,
      collegeEmail: sample.email,
      isEmailVerified: true, // pretend verification, for fictional records only
      profileCompleted: true,
      name: sample.name,
      bio: sample.bio,
      skillsToTeach: sample.teach,
      skillsToLearn: sample.learn,
      availability: sample.availability,
    })
    counts.created += 1
  }

  console.log('Sample profile summary')
  console.log(`  Created:                          ${counts.created}`)
  console.log(`  Already existing:                 ${counts.existing}`)
  console.log(`  Skipped, student has own account: ${counts.otherAccount}`)
  console.log(`  Skipped, student record missing:  ${counts.noStudent}`)
}

async function remove() {
  const { deletedCount } = await User.deleteMany({ seedSource: SEED_SOURCE })
  console.log(`Removed ${deletedCount} sample users. Student records were not touched.`)
}

if (!env.devAuthEnabled) {
  console.error('Refused: needs NODE_ENV=development and ENABLE_DEV_AUTH=true.')
  process.exitCode = 1
} else {
  try {
    configureDns(env.dnsServers)
    await connectDatabase(env.mongodbUri)
    await User.init()
    await (process.argv.includes('--remove') ? remove() : seed())
  } catch (error) {
    // Only the error name and code are printed, so credentials are never exposed
    const code = error.codeName ?? error.code
    console.error(`Sample profile script failed (${error.name}${code ? `, ${code}` : ''}).`)
    process.exitCode = 1
  } finally {
    await mongoose.disconnect()
  }
}
