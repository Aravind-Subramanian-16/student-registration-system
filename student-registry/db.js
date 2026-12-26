const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password_hash: { type: String, required: true },
  role: { type: String, enum: ['admin', 'student'], required: true }
});

const studentSchema = new mongoose.Schema({
  user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  student_id: { type: String, required: true, unique: true, uppercase: true },
  name: { type: String, required: true },
  phone: { type: String, required: true },
  dob: { type: String, required: true },
  department: { type: String, required: true },
  year: { type: Number, required: true },
  address: { type: String, required: true }
});

const User = mongoose.model('User', userSchema);
const Student = mongoose.model('Student', studentSchema);

async function connectDB() {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is missing');
  }

  await mongoose.connect(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 15000
  });

  console.log('SUCCESS: Connected to MongoDB Atlas!');

  if (await User.countDocuments() === 0) {
    const admin = await User.create({
      email: 'admin@campus.test',
      password_hash: bcrypt.hashSync('Admin@123', 10),
      role: 'admin'
    });

    const students = [
      {
        student_id: 'STU001',
        name: 'Asha Kumar',
        email: 'asha@campus.test',
        phone: '9876543210',
        dob: '2004-05-14',
        department: 'Computer Science',
        year: 3,
        address: '12 MG Road, Bengaluru',
        password: 'Student@123'
      },
      {
        student_id: 'STU002',
        name: 'Rahul Nair',
        email: 'rahul@campus.test',
        phone: '9123456780',
        dob: '2005-09-02',
        department: 'Electronics',
        year: 2,
        address: '45 Park Street, Kochi',
        password: 'Student@123'
      }
    ];

    for (const s of students) {
      const user = await User.create({
        email: s.email,
        password_hash: bcrypt.hashSync(s.password, 10),
        role: 'student'
      });

      await Student.create({
        user_id: user._id,
        student_id: s.student_id,
        name: s.name,
        phone: s.phone,
        dob: s.dob,
        department: s.department,
        year: s.year,
        address: s.address
      });
    }

    console.log('Sample admin and student accounts created.');
  }
}

module.exports = { mongoose, User, Student, connectDB };
