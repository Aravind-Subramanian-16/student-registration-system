# Student Registration and Management System

Node.js, Express, SQLite. Pages are rendered by the server.

## Run in GitHub Codespaces
1. Put these files in the root of your repository and open a Codespace.
2. Run `npm install`, then `npm start`.
3. Open port 3000 from the Ports tab.

## Test logins
| Role | Email | Password |
|---|---|---|
| Admin | admin@campus.test | Admin@123 |
| Student | asha@campus.test | Student@123 |
| Student | rahul@campus.test | Student@123 |

Students can create their own account from the student login page. New admins need the admin code `CAMPUS-ADMIN-2026` (change it with the `ADMIN_CODE` environment variable).

`npm run reset` deletes the database; the next start recreates the seed data.
These logins are for testing only. Do not deploy this publicly with them.
