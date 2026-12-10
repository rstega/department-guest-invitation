require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const Department = require('./models/Department');
const User = require('./models/User');
const Invitation = require('./models/Invitation');
const GuestMember = require('./models/GuestMember');
const AuditLog = require('./models/AuditLog');

async function seed() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log('Connected to MongoDB for seeding...');

  await Promise.all([
    Department.deleteMany({}),
    User.deleteMany({}),
    Invitation.deleteMany({}),
    GuestMember.deleteMany({}),
    AuditLog.deleteMany({}),
  ]);

  const [engDept, hrDept] = await Department.insertMany([
    { name: 'Engineering', code: 'ENG', building: 'Block A', floor: '2nd Floor' },
    { name: 'Human Resources', code: 'HR', building: 'Main Admin', floor: '1st Floor' },
  ]);

  const [adminHash, leadHash, gateHash] = await Promise.all([
    bcrypt.hash('admin123', 10),
    bcrypt.hash('lead123', 10),
    bcrypt.hash('gate123', 10),
  ]);

  await User.insertMany([
    {
      fullName: 'System Admin',
      phoneNumber: '+251900000001',
      passwordHash: adminHash,
      role: 'admin',
      departmentId: null,
    },
    {
      fullName: 'Engineering Lead',
      phoneNumber: '+251900000002',
      passwordHash: leadHash,
      role: 'department_lead',
      departmentId: engDept._id,
    },
    {
      fullName: 'Main Gatekeeper',
      phoneNumber: '+251900000003',
      passwordHash: gateHash,
      role: 'gatekeeper',
      departmentId: null,
    },
  ]);

  console.log('Seed complete!');
  console.log('Admin:      +251900000001 / admin123');
  console.log('Dept Lead:  +251900000002 / lead123  (Engineering)');
  console.log('Gatekeeper: +251900000003 / gate123');
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});