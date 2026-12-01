# School Management System

A full-stack school management application with authentication, role-based access, students, teachers, classes, subjects, attendance, and grades.

## Requirements

- Node.js 18+
- MySQL 8+

## Setup

1. Configure the database values in `backend/.env`.
2. Import the database schema:
   ```sh
   mysql -u root -p < database/schema.sql
   ```
3. Install dependencies and create the default administrator:
   ```sh
   cd backend
   npm install
   npm run seed
   npm start
   ```
4. Open `http://localhost:3000`.

Default administrator: `admin@school.com` / `Admin@123`

## API

- `POST /api/auth/login`
- `GET /api/dashboard`
- `GET|POST /api/classes`
- `GET|POST /api/subjects`
- `GET|POST /api/students`
- `GET|POST /api/teachers`
- `GET|POST /api/attendance`
- `GET /api/grades`
- `POST /api/assessments`
- `POST /api/grades`
