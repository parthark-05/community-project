import { randomUUID } from 'node:crypto'
import mongoose from 'mongoose'

export const COMPLAINT_CATEGORIES = ['Student behaviour', 'Session issue', 'Website issue', 'Other']
export const COMPLAINT_STATUSES = ['Submitted', 'Under Review', 'Resolved', 'Dismissed']

const complaintSchema = new mongoose.Schema({
  publicId: { type: String, default: () => randomUUID(), unique: true, required: true },
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  category: { type: String, enum: COMPLAINT_CATEGORIES, required: true },
  subject: { type: String, trim: true, minlength: 3, maxlength: 120, required: true },
  description: { type: String, trim: true, minlength: 10, maxlength: 2000, required: true },
  status: { type: String, enum: COMPLAINT_STATUSES, default: 'Submitted' },
  resolution: { type: String, trim: true, maxlength: 1000, default: '' },
}, { timestamps: true })

complaintSchema.index({ author: 1, createdAt: -1 })
export const Complaint = mongoose.model('Complaint', complaintSchema)
