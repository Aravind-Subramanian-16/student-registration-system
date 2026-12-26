const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

const initials = n => esc(String(n || '').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase());

function page(title, body, { user, notice } = {}) {
  const msg = notice ? `<div role="${notice.type === 'error' ? 'alert' : 'status'}" class="msg ${notice.type}">${esc(notice.text)}</div>` : '';
  const content = `<h1>${esc(title)}</h1>${msg}${body}`;
  const links = user?.role === 'admin' ? `<a href="/admin"${title === 'Admin dashboard' ? ' aria-current="page"' : ''}>Dashboard</a><a href="/admin/students/new"${title === 'Add student' ? ' aria-current="page"' : ''}>New student</a>` : '<a href="/profile" aria-current="page">My profile</a>';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)} | Student Registry</title>
<link href="https://fonts.googleapis.com/css2?family=Source+Sans+3:wght@400;600&family=Source+Serif+4:wght@600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/styles.css"></head><body>${user
    ? `<div class="app"><aside><strong class="brand">Student Registry</strong><nav>${links}</nav>
<form method="post" action="/logout"><small>${esc(user.role === 'admin' ? 'Administrator' : 'Student')}<br>${esc(user.email)}</small><button>Log out</button></form></aside><main>${content}</main></div>`
    : `<div class="auth"><section><strong class="brand">Student Registry</strong><h2>Your campus records in one place</h2><ul><li>Students see their own details</li><li>Administrators keep records up to date</li><li>Passwords are stored hashed</li></ul></section><main>${content}</main></div>`}</body></html>`;
}

const chooser = () => `<div class="choices"><a class="choice" href="/login/student"><b>Student login</b>View your own details</a>
<a class="choice" href="/login/admin"><b>Admin login</b>Add and edit student records</a></div>`;

const field = (id, label, type, value = '') => `<label for="${id}">${label}</label><input id="${id}" name="${id}" type="${type}" value="${esc(value)}">`;

const login = (role, email = '') => `<form method="post" action="/login/${role}" class="card" novalidate>
${field('email', 'Email', 'email', email)}${field('password', 'Password', 'password')}
<button>Log in</button></form>
<p><a href="/register/${role}">Create ${role} account</a></p><p><a href="/login">Choose another login</a></p>`;

const adminSignup = (email = '') => `<form method="post" action="/register/admin" class="card" novalidate>
${field('email', 'Email', 'email', email)}${field('password', 'Password (8 or more characters)', 'password')}${field('code', 'Admin code', 'password')}
<button>Create admin account</button></form><p><a href="/login/admin">Back to admin login</a></p>`;

const dashboard = (rows, q, stats) => `<div class="stats"><div><span>Total students</span><b>${stats.total}</b></div><div><span>Departments</span><b>${stats.departments}</b></div><div><span>Administrators</span><b>${stats.admins}</b></div></div><p class="count">${rows.length} student${rows.length === 1 ? '' : 's'} shown</p><div class="bar">
<form method="get" action="/admin"><label for="q">Search students</label>
<input id="q" name="q" value="${esc(q)}" placeholder="ID, name, email or department"> <button>Search</button> <a href="/admin">Clear search</a></form>
<a class="button" href="/admin/students/new">Add Student</a></div>
<div class="scroll"><table><thead><tr><th>Student ID</th><th>Name</th><th>Email</th><th>Phone</th><th>Department</th><th>Year</th><th>Actions</th></tr></thead><tbody>
${rows.map(s => `<tr><td>${esc(s.student_id)}</td><td class="who"><span class="avatar" aria-hidden="true">${initials(s.name)}</span><a href="/students/${s.id}">${esc(s.name)}</a></td><td>${esc(s.email)}</td><td>${esc(s.phone)}</td><td>${esc(s.department)}</td><td>${s.year}</td>
<td><a class="button" href="/admin/students/${s.id}/edit" aria-label="Edit ${esc(s.name)}">Edit</a></td></tr>`).join('') || '<tr><td colspan="7">No students found.</td></tr>'}
</tbody></table></div>`;

const FIELDS = [['student_id', 'Student ID'], ['name', 'Name'], ['email', 'Email', 'email'], ['phone', 'Phone', 'tel'],
  ['dob', 'Date of birth', 'date'], ['department', 'Department'], ['year', 'Year'], ['address', 'Address']];

function studentForm(s, action, isNew, button = isNew ? 'Create student' : 'Save changes', cancel = '/admin') {
  const inputs = FIELDS.map(([key, label, type = 'text']) => {
    const attrs = `id="${key}" name="${key}"`;
    let input = `<input ${attrs} type="${type}" value="${esc(s[key])}">`;
    if (key === 'year') input = `<select ${attrs}><option value="">Select year</option>${[1, 2, 3, 4].map(y => `<option value="${y}"${Number(s.year) === y ? ' selected' : ''}>${y}</option>`).join('')}</select>`;
    if (key === 'address') input = `<textarea ${attrs} rows="3">${esc(s.address)}</textarea>`;
    return `<div class="${key === 'address' ? 'full' : ''}"><label for="${key}">${label}</label>${input}</div>`;
  }).join('');
  return `<form method="post" action="${action}" class="card grid" novalidate>${inputs}
${isNew ? `<div class="full">${field('password', 'Login password (8 or more characters)', 'password')}</div>` : ''}
<div class="full"><button>${button}</button> <a href="${cancel}">Cancel</a></div></form>`;
}

const profile = (s, isAdmin) => `<div class="hero"><span class="avatar big" aria-hidden="true">${initials(s.name)}</span><div><h2>${esc(s.name)}</h2><p>${esc(s.department)}, year ${esc(s.year)}</p></div></div><dl class="card">${FIELDS.map(([k, label]) => `<dt>${label}</dt><dd data-testid="${k}">${esc(s[k])}</dd>`).join('')}</dl>
${isAdmin ? '<a href="/admin">Back to dashboard</a>' : ''}`;

module.exports = { page, chooser, login, adminSignup, dashboard, studentForm, profile, FIELDS };
