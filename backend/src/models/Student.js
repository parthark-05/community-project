import mongoose from 'mongoose'
import { COLLEGE_EMAIL_DOMAIN, isCollegeEmail, parseCollegeEmail } from '../utils/collegeEmail.js'

// A college record used to decide who may register. It is NOT a KalaSetu user account.
const studentSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name is too short'],
      maxlength: [80, 'Name is too long'],
    },
    admissionYear: {
      type: Number,
      required: [true, 'Admission year is required'],
      min: [2000, 'Admission year must be 2000 or later'],
      validate: [
        {
          validator: Number.isInteger,
          message: 'Admission year must be a whole number',
        },
        {
          validator: (year) => year <= new Date().getFullYear(),
          message: 'Admission year cannot be in the future',
        },
      ],
    },
    branch: {
      type: String,
      required: [true, 'Branch is required'],
      trim: true,
      uppercase: true,
      match: [/^[A-Z]{2,5}$/, 'Branch must be a code of 2 to 5 letters, such as CS'],
    },
    collegeEmail: {
      type: String,
      required: [true, 'College email is required'],
      unique: true,
      trim: true,
      lowercase: true,
      validate: {
        validator: isCollegeEmail,
        message: `College email must look like [name][year][branch]@${COLLEGE_EMAIL_DOMAIN}`,
      },
    },
  },
  { timestamps: true },
)

// The year and branch inside the email must agree with the other fields
studentSchema.pre('validate', function () {
  const parts = parseCollegeEmail(this.collegeEmail)
  if (!parts) return // the email field's own validator reports this

  if (Number.isInteger(this.admissionYear) && parts.year !== String(this.admissionYear).slice(-2)) {
    this.invalidate('collegeEmail', 'Year in the email does not match the admission year')
  }
  if (this.branch && parts.branch !== this.branch.toLowerCase()) {
    this.invalidate('collegeEmail', 'Branch in the email does not match the branch field')
  }
})

export const Student = mongoose.model('Student', studentSchema)
