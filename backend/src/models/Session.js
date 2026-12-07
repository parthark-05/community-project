import mongoose from 'mongoose'

// A signed-in browser. Only a hash of the session token is stored, so someone who can
// read the database still cannot use the sessions.
const sessionSchema = new mongoose.Schema(
  {
    tokenHash: { type: String, required: true, unique: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }, // updatedAt shows the last activity
)

// MongoDB removes expired sessions. The code also checks expiresAt on every request.
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

export const Session = mongoose.model('Session', sessionSchema)
