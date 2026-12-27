import { ChatMessage } from '../models/ChatMessage.js'
import { SessionRequest } from '../models/SessionRequest.js'

async function findConversation(publicId, userId) {
  return SessionRequest.findOne({
    publicId,
    status: { $in: ['ACCEPTED', 'COMPLETED'] },
    $or: [{ requester: userId }, { recipient: userId }],
  })
}

function displayMessage(message, userId) {
  return {
    id: String(message._id),
    text: message.text,
    mine: String(message.sender) === String(userId),
    createdAt: message.createdAt,
  }
}

export async function getChat(req, res) {
  const session = await findConversation(req.params.requestId, req.user._id)
  if (!session) return res.status(404).json({ message: 'Session conversation not found.' })
  const messages = await ChatMessage.find({ sessionRequest: session._id }).sort({ createdAt: -1, _id: -1 }).limit(100).lean()
  await ChatMessage.updateMany({ sessionRequest: session._id, recipient: req.user._id, readAt: null }, { $set: { readAt: new Date() } })
  return res.json({ messages: messages.reverse().map((message) => displayMessage(message, req.user._id)), readOnly: session.status === 'COMPLETED' })
}

export async function sendChat(req, res) {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : ''
  if (!text || text.length > 1000) return res.status(400).json({ message: 'Enter a message of up to 1000 characters.' })
  const session = await findConversation(req.params.requestId, req.user._id)
  if (!session) return res.status(404).json({ message: 'Session conversation not found.' })
  if (session.status === 'COMPLETED') return res.status(409).json({ message: 'This session chat is read-only.' })
  const recipient = String(session.requester) === String(req.user._id) ? session.recipient : session.requester
  const message = await ChatMessage.create({ sessionRequest: session._id, sender: req.user._id, recipient, text })
  return res.status(201).json({ message: displayMessage(message, req.user._id) })
}

export async function unreadChat(req, res) {
  const unread = await ChatMessage.aggregate([
    { $match: { recipient: req.user._id, readAt: null } },
    { $group: { _id: '$sessionRequest', count: { $sum: 1 } } },
    { $lookup: { from: 'sessionrequests', localField: '_id', foreignField: '_id', as: 'session' } },
    { $unwind: '$session' },
    { $project: { _id: 0, publicId: '$session.publicId', count: 1 } },
  ])
  return res.json({ results: unread })
}
