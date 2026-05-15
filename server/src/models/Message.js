const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema(
  {
    threadId: { type: mongoose.Schema.Types.ObjectId, ref: 'ChatThread', required: true, index: true },
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User',       required: true },
    text:     { type: String, required: true, maxlength: 5000 },
  },
  { timestamps: true }
);

messageSchema.index({ threadId: 1, createdAt: 1 });

module.exports = mongoose.model('Message', messageSchema);
