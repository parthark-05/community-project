import { Complaint, COMPLAINT_CATEGORIES } from '../models/Complaint.js'

function toPublicComplaint(complaint) {
  const { publicId, category, subject, description, status, resolution, createdAt, updatedAt } = complaint
  return { publicId, category, subject, description, status, resolution, createdAt, updatedAt }
}

export async function submitComplaint(req, res) {
  const { category, subject, description } = req.body ?? {}
  const cleanSubject = typeof subject === 'string' ? subject.trim() : ''
  const cleanDescription = typeof description === 'string' ? description.trim() : ''
  if (!COMPLAINT_CATEGORIES.includes(category) || cleanSubject.length < 3 || cleanSubject.length > 120 || cleanDescription.length < 10 || cleanDescription.length > 2000) {
    return res.status(400).json({ message: 'Choose a category, enter a subject (3–120 characters) and a description (10–2000 characters).' })
  }
  const complaint = await Complaint.create({ author: req.user._id, category, subject: cleanSubject, description: cleanDescription })
  return res.status(201).json({ complaint: toPublicComplaint(complaint) })
}

export async function listMyComplaints(req, res) {
  const complaints = await Complaint.find({ author: req.user._id }).sort({ createdAt: -1 }).limit(100).lean()
  return res.json({ results: complaints.map(toPublicComplaint) })
}
