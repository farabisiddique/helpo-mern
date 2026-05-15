const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

/**
 * Admin is a platform operator — completely separate from the User collection,
 * which is for seekers/helpers. The two have separate auth, separate login
 * pages, and separate JWTs (we mark admin tokens with `kind: 'admin'`).
 */
const adminSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    name: { type: String, required: true, trim: true },
    isSuperAdmin: { type: Boolean, default: false },
  },
  { timestamps: true }
);

adminSchema.methods.comparePassword = function (plain) {
  return bcrypt.compare(plain, this.passwordHash);
};

adminSchema.methods.toPublicJSON = function () {
  return {
    id: this._id,
    email: this.email,
    name: this.name,
    isSuperAdmin: this.isSuperAdmin,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('Admin', adminSchema);
