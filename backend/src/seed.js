require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const Department = require('./models/Department');
const User = require('./models/User');

const DEPARTMENTS = [
  { name: 'Human Resources', code: 'DEPT-01', contactPhone: '+251911000001' },
  { name: 'Information Technology', code: 'DEPT-02', contactPhone: '+251911000002' },
  { name: 'Finance', code: 'DEPT-03', contactPhone: '+251911000003' },
  { name: 'Operations', code: 'DEPT-04', contactPhone: '+251911000004' },
  { name: 'Engineering', code: 'DEPT-05', contactPhone: '+251911000005' },
  { name: 'Procurement', code: 'DEPT-06', contactPhone: '+251911000006' },
  { name: 'Legal and Compliance', code: 'DEPT-07', contactPhone: '+251911000007' },
  { name: 'Sales and Marketing', code: 'DEPT-08', contactPhone: '+251911000008' },
  { name: 'Administration', code: 'DEPT-09', contactPhone: '+251911000009' },
  { name: 'Executive Office', code: 'DEPT-10', contactPhone: '+251911000010' },
];

async function seed() {
  await mongoose.connect(process.env.MONGO_URI);
  const passwordHash = await bcrypt.hash('Pass1234!', 10);

  for (const dept of DEPARTMENTS) {
    const doc = await Department.findOneAndUpdate(
      { code: dept.code },
      dept,
      { upsert: true, new: true }
    );

    const deptPhone = '+251912' + dept.code.slice(-2) + '0001';
    await User.findOneAndUpdate(
      { phoneNumber: deptPhone },
      {
        fullName: dept.name + ' Lead',
        phoneNumber: deptPhone,
        passwordHash,
        role: 'department',
        departmentId: doc._id,
      },
      { upsert: true, new: true }
    );
  }

  await User.findOneAndUpdate(
    { phoneNumber: '+251911999999' },
    {
      fullName: 'Main Gatekeeper',
      phoneNumber: '+251911999999',
      passwordHash,
      role: 'gatekeeper',
    },
    { upsert: true, new: true }
  );

  console.log('Seeded 10 departments, 10 department users, and 1 gatekeeper (password: Pass1234!)');
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});