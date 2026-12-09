// DEVELOPMENT TOOL. Gives the one-time Welcome Credits (10) and XP (15) to accounts whose
// profile was completed without them, such as accounts made by seed:profiles. Nobody who
// already has the grant is touched, and nobody can be granted twice.
//   npm run grant:welcome                              show who would be granted (changes nothing)
//   npm run grant:welcome -- --apply                   grant everyone listed
//   npm run grant:welcome -- --apply --email a@x,b@y   grant only these accounts
import mongoose from 'mongoose'
import { connectDatabase } from '../config/database.js'
import { configureDns } from '../config/dns.js'
import { env } from '../config/env.js'
import { grantMissingWelcomeRewards } from '../services/welcomeBackfill.service.js'

const args = process.argv.slice(2)
const apply = args.includes('--apply')
const emailIndex = args.indexOf('--email')
const emails = emailIndex === -1 ? [] : (args[emailIndex + 1] ?? '').split(',').filter(Boolean)

if (emailIndex !== -1 && emails.length === 0) {
  console.error('Give at least one email after --email.')
  process.exitCode = 1
} else if (env.nodeEnv.toLowerCase() === 'production') {
  console.error('Refused: this is a development tool and must not run with NODE_ENV=production.')
  process.exitCode = 1
} else {
  try {
    configureDns(env.dnsServers)
    await connectDatabase(env.mongodbUri)
    const result = await grantMissingWelcomeRewards({ emails, apply })
    console.log(`${result.candidates.length} account(s) are missing the Welcome grant:`)
    for (const email of result.candidates) console.log(`  ${email}`)
    if (result.dryRun) console.log(result.candidates.length ? 'Dry run only. Nothing was changed. Add --apply to grant 10 credits and 15 XP to each.' : 'Nothing to do.')
    else console.log(`Granted: ${result.granted}. Skipped (already granted): ${result.skipped}.`)
  } catch (error) {
    // Only the error name and code are printed, so credentials are never exposed
    const code = error.codeName ?? error.code
    console.error(`Welcome grant script failed (${error.name}${code ? `, ${code}` : ''}).`)
    process.exitCode = 1
  } finally {
    await mongoose.disconnect()
  }
}
