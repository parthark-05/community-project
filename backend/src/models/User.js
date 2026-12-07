import { randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import { isCollegeEmail } from '../utils/collegeEmail.js'
import { AVAILABILITY_OPTIONS, LIMITS, REQUIRED_LISTS, SKILL_LEVELS } from '../utils/profileRules.js'

const skillSchema = new mongoose.Schema(
  {
    skillName: {
      type: String,
      required: [true, 'Skill name is required'],
      trim: true,
      minlength: LIMITS.skillName.min,
      maxlength: LIMITS.skillName.max,
    },
    skillLevel: {
      type: String,
      required: [true, 'Skill level is required'],
      enum: SKILL_LEVELS,
    },
  },
  { _id: false },
)

const skillList = {
  type: [skillSchema],
  validate: {
    validator: (list) => list.length <= LIMITS.skills,
    message: `No more than ${LIMITS.skills} skills are allowed`,
  },
}

// A KalaSetu account. College details (name, year, branch) stay on the linked Student.
// There is no password field: sign-in will use one-time codes sent by email.
const userSchema = new mongoose.Schema(
  {
    // The only identifier shown to other students. It is random, so it reveals nothing
    // about the account, and it never changes.
    publicId: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      default: () => randomUUID(),
    },
    // Set only by the development sample script, so that its records can be removed safely
    seedSource: {
      type: String,
      immutable: true,
      select: false,
    },
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Student',
      required: [true, 'Student reference is required'],
      unique: true, // one account per student
    },
    collegeEmail: {
      type: String,
      required: [true, 'College email is required'],
      unique: true,
      trim: true,
      lowercase: true,
      validate: {
        validator: isCollegeEmail,
        message: 'College email is not in the expected format',
      },
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    name: {
      type: String,
      trim: true,
      minlength: LIMITS.name.min,
      maxlength: LIMITS.name.max,
      required: [
        function () {
          return this.profileCompleted
        },
        'Name is required for a completed profile',
      ],
    },
    bio: {
      type: String,
      trim: true,
      maxlength: LIMITS.bio.max,
      default: '',
    },
    skillsToTeach: skillList,
    skillsToLearn: skillList,
    availability: [{ type: String, enum: AVAILABILITY_OPTIONS }],
    profileCompleted: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true },
)

// A completed profile needs at least one entry in each required list. Only lists being
// changed are checked, so saving an older record for another reason still works.
userSchema.pre('validate', function () {
  if (!this.profileCompleted) return

  for (const field of REQUIRED_LISTS) {
    const changing = this.isModified(field) || this.isModified('profileCompleted')
    if (changing && !this[field]?.length) this.invalidate(field, 'Add at least one entry')
  }
})

// Supports listing completed profiles in name order
userSchema.index({ profileCompleted: 1, name: 1, _id: 1 })

export const User = mongoose.model('User', userSchema)
