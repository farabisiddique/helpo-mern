const mongoose = require('mongoose');

/**
 * A submission is one entry in an order's delivery timeline:
 *  · `delivery`         — the Helper submitting (or re-submitting) the work,
 *                          with finishing notes + attached files.
 *  · `revision_request` — the Seeker sending the work back for changes, with
 *                          notes + reference files.
 *
 * The order status flips between `in_progress` (Helper working / revising) and
 * `completed` (work delivered, awaiting the Seeker's review). Payment releases
 * only when the Seeker accepts via the verify endpoint.
 */
const attachmentSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },   // e.g. /uploads/171...zip
    name: { type: String, default: 'file' }, // original filename for display
    size: { type: Number, default: 0 },       // bytes
    mime: { type: String, default: '' },
  },
  { _id: false }
);

const submissionSchema = new mongoose.Schema(
  {
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    type: { type: String, enum: ['delivery', 'revision_request'], required: true },
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, default: '', maxlength: 5000 },
    attachments: { type: [attachmentSchema], default: [] },
  },
  { timestamps: true }
);

submissionSchema.index({ orderId: 1, createdAt: 1 });

module.exports = mongoose.model('Submission', submissionSchema);
