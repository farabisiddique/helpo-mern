const mongoose = require('mongoose');

const categorySchema = new mongoose.Schema(
  {
    // URL-safe identifier (e.g. "web-dev"). Used in filter URLs and as the
    // value stored on Order.category.
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, default: '', maxlength: 500 },
    // Bootstrap icon class without the "bi-" prefix, e.g. "tools".
    iconName: { type: String, default: '' },
    sortOrder: { type: Number, default: 0 },
    active: { type: Boolean, default: true, index: true },
    // Set true when a regular user proposed this via "Other". Hidden from
    // public listings and dropdowns until admin approves (pending=false +
    // active=true) or rejects (deleted, with slug pulled from User.categories).
    pending: { type: Boolean, default: false, index: true },
    proposedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

categorySchema.index({ sortOrder: 1, name: 1 });

module.exports = mongoose.model('Category', categorySchema);
