const mongoose = require('mongoose');

const gateTerminalTokenSchema = new mongoose.Schema(
  {
    tokenHash: { type: String, required: true, unique: true, index: true },
    label: { type: String, default: 'Main Gate Tablet', trim: true },
    issuedById: { type: String, required: true },
    issuedByName: { type: String, default: '' },
    expiresAt: { type: Date, required: true, index: true },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('GateTerminalToken', gateTerminalTokenSchema);
