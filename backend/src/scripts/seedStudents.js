// Adds fictional sample students. Safe to run more than once: it only ever inserts
// missing records and never updates or deletes anything.
import mongoose from 'mongoose'
import { connectDatabase } from '../config/database.js'
import { configureDns } from '../config/dns.js'
import { env } from '../config/env.js'
import { Student } from '../models/Student.js'

// All fictional. Every name starts with "Demo" so these are easy to recognise.
const sampleStudents = [
  { name: 'Demo Asha', admissionYear: 2022, branch: 'CS', collegeEmail: 'demoasha22cs@rnsit.ac.in' },
  { name: 'Demo Bharat', admissionYear: 2022, branch: 'EC', collegeEmail: 'demobharat22ec@rnsit.ac.in' },
  { name: 'Demo Charu', admissionYear: 2023, branch: 'IS', collegeEmail: 'democharu23is@rnsit.ac.in' },
  { name: 'Demo Dev', admissionYear: 2023, branch: 'ME', collegeEmail: 'demodev23me@rnsit.ac.in' },
  { name: 'Demo Esha', admissionYear: 2024, branch: 'CY', collegeEmail: 'demoesha24cy@rnsit.ac.in' },
  { name: 'Demo Farhan', admissionYear: 2024, branch: 'EE', collegeEmail: 'demofarhan24ee@rnsit.ac.in' },
  { name: 'Demo Gauri', admissionYear: 2024, branch: 'CS', collegeEmail: 'demogauri24cs@rnsit.ac.in' },
  { name: 'Demo Harsh', admissionYear: 2025, branch: 'CV', collegeEmail: 'demoharsh25cv@rnsit.ac.in' },
  { name: 'Demo Ira', admissionYear: 2025, branch: 'CY', collegeEmail: 'demoira25cy@rnsit.ac.in' },
  { name: 'Demo Jay', admissionYear: 2026, branch: 'AIML', collegeEmail: 'demojay26aiml@rnsit.ac.in' },
]

async function seed() {
  // Creates the collection and its unique email index before any record is added
  await Student.init()

  let inserted = 0
  let existing = 0

  for (const record of sampleStudents) {
    const student = new Student(record)
    await student.validate()

    if (await Student.exists({ collegeEmail: student.collegeEmail })) {
      existing += 1
      continue
    }

    try {
      await student.save()
      inserted += 1
    } catch (error) {
      // 11000 = the unique index rejected a duplicate added in the meantime
      if (error.code !== 11000) throw error
      existing += 1
    }
  }

  console.log('Seed summary')
  console.log(`  Database:         ${mongoose.connection.name}`)
  console.log(`  Collection:       ${Student.collection.name}`)
  console.log(`  Sample records:   ${sampleStudents.length}`)
  console.log(`  Inserted:         ${inserted}`)
  console.log(`  Already existing: ${existing}`)
  console.log(`  Total in collection: ${await Student.countDocuments()}`)
}

try {
  configureDns(env.dnsServers)
  await connectDatabase(env.mongodbUri)
  await seed()
} catch (error) {
  // Only the error name and code are printed, so credentials are never exposed
  const code = error.codeName ?? error.code
  console.error(`Seeding failed (${error.name}${code ? `, ${code}` : ''}).`)
  process.exitCode = 1
} finally {
  await mongoose.disconnect()
}
