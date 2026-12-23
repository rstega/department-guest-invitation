const mongoose = require('mongoose');

const guestMemberSchema = new mongoose.Schema(
  {
    invitation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Invitation',
      required: true,
      index: true,
    },
    fullName: { type: String, required: true, trim: true },
    phoneNumber: { type: String, default: '', trim: true, index: true },
    telegramChatId: { type: String, default: '', trim: true },
    idType: {
      type: String,
      enum: ['manual', 'fayda', 'passport', 'national_id'],
      default: 'manual',
    },
    idNumber: { type: String, default: '', trim: true, index: true },
    dateOfBirth: { type: String, default: '', trim: true },
    sex: { type: String, enum: ['M', 'F', 'X', ''], default: '' },
    nationality: { type: String, default: '', trim: true },
    expiryDate: { type: String, default: '', trim: true },
    photoDataUrl: { type: String, default: '' },
    rawCredentialEncrypted: { type: String, default: '', select: false },
    passToken: {
      type: String,
      unique: true,
      sparse: true,
      default: undefined,
      trim: true,
      uppercase: true,
    },
    checkedIn: { type: Boolean, default: false, index: true },
    checkedInAt: { type: Date, default: null },
    checkedInById: { type: String, default: null },
    checkedInByName: { type: String, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('GuestMember', guestMemberSchema);
