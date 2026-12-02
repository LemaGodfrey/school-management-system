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

## Features

- Role-based authentication (admin / teacher / student) with JWT.
- Dashboard with live counts (students, teachers, classes, subjects, present today).
- Manage students and teachers (add / delete) with linked user accounts.
- Manage classes and subjects (add / delete).
- Daily attendance register with class and date filters.
- Assessment and grade entry with marks-range validation.
- Searchable student directory, role-aware navigation, and responsive layout.

## API

- `POST /api/auth/login`
- `GET /api/dashboard`
- `GET|POST /api/classes`, `PUT|DELETE /api/classes/:id`
- `GET|POST /api/subjects`, `PUT|DELETE /api/subjects/:id`
- `GET|POST /api/students`, `DELETE /api/students/:id`
- `GET|POST /api/teachers`, `DELETE /api/teachers/:id`
- `GET|POST /api/attendance`
- `GET /api/grades`
- `POST /api/assessments`
- `POST /api/grades`
