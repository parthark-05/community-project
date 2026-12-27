import mongoose from 'mongoose'

const messageSchema = new mongoose.Schema({
  sessionRequest: { type: mongoose.Schema.Types.ObjectId, ref: 'SessionRequest', required: true },
  sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  text: { type: String, trim: true, minlength: 1, maxlength: 1000, required: true },
  readAt: { type: Date, default: null },
}, { timestamps: true })

messageSchema.index({ sessionRequest: 1, createdAt: -1 })
messageSchema.index({ recipient: 1, readAt: 1, sessionRequest: 1 })
export const ChatMessage = mongoose.model('ChatMessage', messageSchema)
