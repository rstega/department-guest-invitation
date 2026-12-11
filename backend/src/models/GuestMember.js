const mongoose = require('mongoose');

const guestMemberSchema = new mongoose.Schema(
  {
    invitation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Invitation',
      required: true,
    },
    fullName: { type: String, required: true, trim: true },
    phoneNumber: { type: String, required: true, trim: true },
    idNumber: { type: String, default: '', trim: true },
    passToken: {
      type: String,
      unique: true,
      sparse: true,
      default: undefined,
      trim: true,
      uppercase: true,
    },
    checkedIn: { type: Boolean, default: false },
    checkedInAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('GuestMember', guestMemberSchema);