require('dotenv').config();

const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { User, Student, connectDB, mongoose } = require('./db');
const v = require('./views');

const app = express();

app.use(express.urlencoded({ extended: false }));
app.use(express.static(__dirname + '/public'));

if (!process.env.SESSION_SECRET) {
  throw new Error('SESSION_SECRET is missing from environment variables.');
}

app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production'
  }
}));

const asyncHandler = fn => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

app.use(asyncHandler(async (req, res, next) => {
  req.user = req.session.userId
    ? await User.findById(req.session.userId).select('_id email role').lean()
    : null;

  if (req.user) {
    req.user.id = String(req.user._id);
  }

  req.notice = req.session.notice;
  delete req.session.notice;
  next();
}));

const send = (req, res, title, body, notice = req.notice, status = 200) =>
  res.status(status).send(v.page(title, body, { user: req.user, notice }));

const fail = (req, res, status, text) =>
  send(
    req,
    res,
    status === 401 ? 'Log in' : `Error ${status}`,
    status === 401 ? v.chooser() : '<a href="/">Go to home page</a>',
    { type: 'error', text },
    status
  );

const requireLogin = (req, res, next) =>
  req.user ? next() : fail(req, res, 401, 'Please log in to continue.');

const requireAdmin = [
  requireLogin,
  (req, res, next) =>
    req.user.role === 'admin'
      ? next()
      : fail(req, res, 403, 'You are not allowed to access this page.')
];

const ROLES = { admin: 'Admin', student: 'Student' };

function validId(id) {
  return mongoose.isValidObjectId(id);
}

async function byId(id) {
  if (!validId(id)) return null;

  const s = await Student.findById(id)
    .populate('user_id', 'email')
    .lean();

  if (!s) return null;

  return {
    ...s,
    id: String(s._id),
    user_id: String(s.user_id._id),
    email: s.user_id.email
  };
}

function read(body) {
  return Object.fromEntries(
    v.FIELDS.map(([k]) => [k, String(body[k] || '').trim()])
  );
}

async function validate(s, userId = null, studentId = null) {
  const missing = v.FIELDS
    .filter(([k]) => !s[k])
    .map(([, label]) => label);

  if (missing.length) return `Required: ${missing.join(', ')}.`;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email))
    return 'Enter a valid email address.';

  if (!/^\d{10}$/.test(s.phone))
    return 'Phone number must be exactly 10 digits.';

  const d = new Date(s.dob);

  if (
    isNaN(d) ||
    d.toISOString().slice(0, 10) !== s.dob ||
    d > new Date()
  ) return 'Enter a valid date of birth.';

  if (!['1', '2', '3', '4'].includes(s.year))
    return 'Select a year from 1 to 4.';

  const studentQuery = { student_id: s.student_id };
  if (studentId) studentQuery._id = { $ne: studentId };

  if (await Student.exists(studentQuery))
    return 'Student ID already exists.';

  const emailQuery = { email: s.email.toLowerCase() };
  if (userId) emailQuery._id = { $ne: userId };

  if (await User.exists(emailQuery))
    return 'Email already exists.';

  return null;
}

async function addStudent(s, password) {
  const user = await User.create({
    email: s.email,
    password_hash: bcrypt.hashSync(password, 10),
    role: 'student'
  });

  try {
    return await Student.create({
      user_id: user._id,
      student_id: s.student_id,
      name: s.name,
      phone: s.phone,
      dob: s.dob,
      department: s.department,
      year: Number(s.year),
      address: s.address
    });
  } catch (error) {
    await User.findByIdAndDelete(user._id);
    throw error;
  }
}

async function signIn(req, res, userId) {
  await new Promise((resolve, reject) => {
    req.session.regenerate(err => err ? reject(err) : resolve());
  });

  req.session.userId = String(userId);
  res.redirect('/');
}

const signupForm = s =>
  v.studentForm(s, '/register/student', true, 'Create student account', '/login/student');

app.get('/', (req, res) => {
  res.redirect(
    !req.user
      ? '/login'
      : req.user.role === 'admin'
        ? '/admin'
        : '/profile'
  );
});

app.get('/login', (req, res) =>
  req.user
    ? res.redirect('/')
    : send(req, res, 'Log in', v.chooser())
);

app.get('/login/:role(admin|student)', (req, res) =>
  req.user
    ? res.redirect('/')
    : send(
        req,
        res,
        `${ROLES[req.params.role]} login`,
        v.login(req.params.role)
      )
);

app.post('/login/:role(admin|student)', asyncHandler(async (req, res) => {
  const { role } = req.params;
  const email = String(req.body.email || '').trim().toLowerCase();

  const user = await User.findOne({ email, role }).lean();

  if (
    !user ||
    !bcrypt.compareSync(
      String(req.body.password || ''),
      user.password_hash
    )
  ) {
    return send(
      req,
      res,
      `${ROLES[role]} login`,
      v.login(role, email),
      { type: 'error', text: 'Email or password is incorrect.' },
      401
    );
  }

  await signIn(req, res, user._id);
}));

app.get('/register/student', (req, res) =>
  req.user
    ? res.redirect('/')
    : send(req, res, 'Create student account', signupForm({}))
);

app.post('/register/student', asyncHandler(async (req, res) => {
  if (req.user)
    return fail(req, res, 403, 'Log out before creating a new account.');

  const s = read(req.body);
  const password = String(req.body.password || '');

  const error = await validate(s) ||
    (password.length < 8 && 'Password must be at least 8 characters.');

  if (error) {
    return send(
      req,
      res,
      'Create student account',
      signupForm(s),
      { type: 'error', text: error },
      422
    );
  }

  const student = await addStudent(s, password);
  await signIn(req, res, student.user_id);
}));

app.get('/register/admin', (req, res) =>
  req.user
    ? res.redirect('/')
    : send(req, res, 'Create admin account', v.adminSignup())
);

app.post('/register/admin', asyncHandler(async (req, res) => {
  if (req.user)
    return fail(req, res, 403, 'Log out before creating a new account.');

  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  const reject = (text, status = 422) =>
    send(
      req,
      res,
      'Create admin account',
      v.adminSignup(email),
      { type: 'error', text },
      status
    );

  if (!process.env.ADMIN_CODE)
    return reject('Admin registration is not configured.', 403);

  if (req.body.code !== process.env.ADMIN_CODE)
    return reject('Admin code is incorrect.', 403);

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return reject('Enter a valid email address.');

  if (password.length < 8)
    return reject('Password must be at least 8 characters.');

  if (await User.exists({ email }))
    return reject('Email already exists.');

  const user = await User.create({
    email,
    password_hash: bcrypt.hashSync(password, 10),
    role: 'admin'
  });

  await signIn(req, res, user._id);
}));

app.post('/logout', requireLogin, (req, res) =>
  req.session.destroy(() => res.redirect('/login'))
);

app.get('/profile', requireLogin, asyncHandler(async (req, res) => {
  const own = await Student.findOne({ user_id: req.user._id }).lean();

  own
    ? res.redirect(`/students/${own._id}`)
    : res.redirect('/admin');
}));

app.get('/students/:id', requireLogin, asyncHandler(async (req, res) => {
  const s = await byId(req.params.id);
  const isAdmin = req.user.role === 'admin';

  if (!s)
    return fail(req, res, 404, 'Student not found.');

  if (!isAdmin && s.user_id !== req.user.id)
    return fail(req, res, 403, 'You are not allowed to view this record.');

  send(req, res, 'Student profile', v.profile(s, isAdmin));
}));

app.get('/admin', requireAdmin, asyncHandler(async (req, res) => {
  const q = String(req.query.q || '').trim();

  const students = await Student.find()
    .populate('user_id', 'email')
    .sort({ student_id: 1 })
    .lean();

  const rows = students
    .map(s => ({
      id: String(s._id),
      user_id: String(s.user_id._id),
      student_id: s.student_id,
      name: s.name,
      email: s.user_id.email,
      phone: s.phone,
      department: s.department,
      year: s.year
    }))
    .filter(s =>
      !q ||
      [
        s.student_id,
        s.name,
        s.email,
        s.department
      ].some(value =>
        String(value).toLowerCase().includes(q.toLowerCase())
      )
    );

  const total = await Student.countDocuments();
  const departments = await Student.distinct('department');
  const admins = await User.countDocuments({ role: 'admin' });

  send(
    req,
    res,
    'Admin dashboard',
    v.dashboard(rows, q, {
      total,
      departments: departments.length,
      admins
    })
  );
}));

const showForm = (req, res, s, action, isNew, error) =>
  send(
    req,
    res,
    isNew ? 'Add student' : 'Edit student',
    v.studentForm(s, action, isNew),
    error ? { type: 'error', text: error } : undefined,
    error ? 422 : 200
  );

const done = (req, res, text) => {
  req.session.notice = { type: 'success', text };
  res.redirect('/admin');
};

app.get('/admin/students/new', requireAdmin, (req, res) =>
  showForm(req, res, {}, '/admin/students', true)
);

app.post('/admin/students', requireAdmin, asyncHandler(async (req, res) => {
  const s = read(req.body);
  const password = String(req.body.password || '');

  const error = await validate(s) ||
    (password.length < 8 && 'Password must be at least 8 characters.');

  if (error)
    return showForm(req, res, s, '/admin/students', true, error);

  await addStudent(s, password);
  done(req, res, 'Student added successfully.');
}));

app.get('/admin/students/:id/edit', requireAdmin, asyncHandler(async (req, res) => {
  const s = await byId(req.params.id);

  s
    ? showForm(req, res, s, `/admin/students/${s.id}`, false)
    : fail(req, res, 404, 'Student not found.');
}));

app.post('/admin/students/:id', requireAdmin, asyncHandler(async (req, res) => {
  const old = await byId(req.params.id);

  if (!old)
    return fail(req, res, 404, 'Student not found.');

  const s = read(req.body);
  const error = await validate(s, old.user_id, old.id);

  if (error)
    return showForm(req, res, s, `/admin/students/${old.id}`, false, error);

  await User.findByIdAndUpdate(old.user_id, {
    email: s.email.toLowerCase()
  });

  await Student.findByIdAndUpdate(old.id, {
    student_id: s.student_id,
    name: s.name,
    phone: s.phone,
    dob: s.dob,
    department: s.department,
    year: Number(s.year),
    address: s.address
  });

  done(req, res, 'Student updated successfully.');
}));

app.use((req, res) =>
  fail(req, res, 404, 'Page not found.')
);

app.use((err, req, res, next) => {
  console.error('Application error:', err.message);

  if (res.headersSent) return next(err);

  if (err.code === 11000) {
    return fail(req, res, 409, 'This email or student ID already exists.');
  }

  res.status(500).send('Something went wrong. Please try again.');
});

const PORT = process.env.PORT || 3000;

connectDB()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Running on port ${PORT}`);
    });
  })
  .catch(err => {
    console.error('Database connection failed:', err.message);
    process.exit(1);
  });
