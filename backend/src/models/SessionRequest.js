import { randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import { SESSION_LIMITS, SESSION_STATUS } from '../utils/sessionRules.js'

// A request to meet and learn. (The "Session" model is something else: a signed-in browser.)
const userRef = { type: mongoose.Schema.Types.ObjectId, ref: 'User' }

// Progress of the meeting itself. Fields stay absent until that step happens.
// Locations are checked when they arrive and are never stored.
const attendanceSchema = new mongoose.Schema(
  {
    codeHash: { type: String, select: false },
    codeIssuedBy: userRef,
    codeIssuedAt: Date,
    codeExpiresAt: Date,
    codeAttempts: Number,
    codesIssued: Number,
    codeVerifiedAt: Date,
    checkInStartedAt: Date, // first accepted check-in; cancellation is blocked from here
    checkInBy: { type: [userRef], default: undefined }, // who has checked in
    checkedInAt: Date, // both checked in
    checkOutBy: { type: [userRef], default: undefined },
    checkedOutAt: Date, // both checked out
  },
  { _id: false },
)

const sessionRequestSchema = new mongoose.Schema(
  {
    // The only identifier for a request that appears in the API
    publicId: { type: String, required: true, unique: true, immutable: true, default: () => randomUUID() },
    requester: { ...userRef, required: true, immutable: true },
    recipient: { ...userRef, required: true, immutable: true },
    startsAt: { type: Date, required: true },
    durationMinutes: {
      type: Number,
      required: true,
      min: SESSION_LIMITS.durationMinutes.min,
      max: SESSION_LIMITS.durationMinutes.max,
    },
    endsAt: { type: Date, required: true }, // startsAt plus the duration
    location: {
      type: String,
      required: true,
      trim: true,
      minlength: SESSION_LIMITS.location.min,
      maxlength: SESSION_LIMITS.location.max,
    },
    message: { type: String, trim: true, maxlength: SESSION_LIMITS.message.max, default: '' },
    status: { type: String, enum: Object.values(SESSION_STATUS), default: SESSION_STATUS.PENDING },
    respondedAt: { type: Date, default: null }, // when accepted or declined
    cancelledAt: { type: Date, default: null },
    cancelledBy: { ...userRef, default: null },
    attendance: { type: attendanceSchema, default: () => ({}) },
    completedAt: { type: Date, default: null },
    // Present only while the request is active. Its unique index allows just one active
    // request between two students, even if both send one at the same moment.
    activeKey: { type: String },
  },
  { timestamps: true },
)

sessionRequestSchema.index({ activeKey: 1 }, { unique: true, sparse: true })
sessionRequestSchema.index({ recipient: 1, createdAt: -1 })
sessionRequestSchema.index({ requester: 1, createdAt: -1 })
sessionRequestSchema.index({ recipient: 1, status: 1, startsAt: 1 })
sessionRequestSchema.index({ requester: 1, status: 1, startsAt: 1 })

export const SessionRequest = mongoose.model('SessionRequest', sessionRequestSchema)
