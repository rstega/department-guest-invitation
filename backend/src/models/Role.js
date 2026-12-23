const mongoose = require('mongoose');

const roleSchema = new mongoose.Schema(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      match: /^[a-z][a-z0-9_-]{1,40}$/,
    },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    permissions: {
      type: Map,
      of: [String],
      default: {},
    },
    isSystem: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Role', roleSchema);
