const mongoose = require('mongoose');

/**
 * Skills are user-facing capability tags ("React", "Furniture assembly").
 * Distinct from `Category`, which models the broader work bucket
 * ("Web development"). User profiles store skill slugs in `User.skills[]`.
 *
 * Same admin-approval lifecycle as Category: users propose via POST /api/skills,
 * admin approves to flip `pending: false, active: true`. Slug is immutable
 * because user profiles reference it as a string.
 */
const skillSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, default: '', maxlength: 500 },
    sortOrder: { type: Number, default: 0 },
    active: { type: Boolean, default: true, index: true },
    pending: { type: Boolean, default: false, index: true },
    proposedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

skillSchema.index({ sortOrder: 1, name: 1 });

module.exports = mongoose.model('Skill', skillSchema);
