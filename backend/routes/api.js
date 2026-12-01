const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

router.get('/dashboard', async (req, res, next) => {
  try {
    const [[counts]] = await db.query(`
      SELECT
        (SELECT COUNT(*) FROM students) AS students,
        (SELECT COUNT(*) FROM teachers) AS teachers,
        (SELECT COUNT(*) FROM classes) AS classes,
        (SELECT COUNT(*) FROM subjects) AS subjects,
        (SELECT COUNT(*) FROM attendance WHERE attendance_date = CURDATE() AND status = 'present') AS present_today
    `);
    res.json({ success: true, data: counts });
  } catch (error) { next(error); }
});

router.get('/classes', async (req, res, next) => {
  try {
    const [rows] = await db.query('SELECT c.*, (SELECT COUNT(*) FROM students s WHERE s.class_id=c.id) AS student_count FROM classes c ORDER BY c.academic_year DESC, c.name, c.section');
    res.json({ success: true, data: rows });
  } catch (error) { next(error); }
});

router.post('/classes', authorize('admin'), async (req, res, next) => {
  try {
    const { name, section = 'A', academic_year } = req.body;
    if (!name || !academic_year) return res.status(400).json({ success: false, message: 'Name and academic year are required' });
    const [result] = await db.execute('INSERT INTO classes (name, section, academic_year) VALUES (?, ?, ?)', [name, section, academic_year]);
    res.status(201).json({ success: true, data: { id: result.insertId, name, section, academic_year } });
  } catch (error) { next(error); }
});

router.get('/subjects', async (req, res, next) => {
  try {
    const [rows] = await db.query('SELECT * FROM subjects ORDER BY name');
    res.json({ success: true, data: rows });
  } catch (error) { next(error); }
});

router.post('/subjects', authorize('admin'), async (req, res, next) => {
  try {
    const { name, code } = req.body;
    if (!name || !code) return res.status(400).json({ success: false, message: 'Name and code are required' });
    const [result] = await db.execute('INSERT INTO subjects (name, code) VALUES (?, ?)', [name, code]);
    res.status(201).json({ success: true, data: { id: result.insertId, name, code } });
  } catch (error) { next(error); }
});

router.get('/students', async (req, res, next) => {
  try {
    const [rows] = await db.query(`SELECT s.id,s.admission_number,s.guardian_name,s.guardian_phone,s.date_of_birth,s.gender,s.address,
      u.name,u.email,c.name AS class_name,c.section,c.id AS class_id
      FROM students s JOIN users u ON u.id=s.user_id LEFT JOIN classes c ON c.id=s.class_id ORDER BY u.name`);
    res.json({ success: true, data: rows });
  } catch (error) { next(error); }
});

router.post('/students', authorize('admin'), async (req, res, next) => {
  const connection = await db.getConnection();
  try {
    const { name, email, password = 'Student@123', admission_number, class_id, guardian_name, guardian_phone, date_of_birth, gender, address } = req.body;
    if (!name || !email || !admission_number) return res.status(400).json({ success: false, message: 'Name, email, and admission number are required' });
    await connection.beginTransaction();
    const hash = await bcrypt.hash(password, 10);
    const [user] = await connection.execute('INSERT INTO users (name,email,password,role) VALUES (?, ?, ?, \'student\')', [name, email.trim().toLowerCase(), hash]);
    const [student] = await connection.execute('INSERT INTO students (user_id,admission_number,class_id,guardian_name,guardian_phone,date_of_birth,gender,address) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [user.insertId, admission_number, class_id || null, guardian_name || null, guardian_phone || null, date_of_birth || null, gender || null, address || null]);
    await connection.commit();
    res.status(201).json({ success: true, data: { id: student.insertId, name, email, admission_number } });
  } catch (error) { await connection.rollback(); next(error); }
  finally { connection.release(); }
});

router.get('/teachers', async (req, res, next) => {
  try {
    const [rows] = await db.query(`SELECT t.id,t.employee_number,t.phone,t.specialization,u.name,u.email
      FROM teachers t JOIN users u ON u.id=t.user_id ORDER BY u.name`);
    res.json({ success: true, data: rows });
  } catch (error) { next(error); }
});

router.post('/teachers', authorize('admin'), async (req, res, next) => {
  const connection = await db.getConnection();
  try {
    const { name, email, password = 'Teacher@123', employee_number, phone, specialization } = req.body;
    if (!name || !email || !employee_number) return res.status(400).json({ success: false, message: 'Name, email, and employee number are required' });
    await connection.beginTransaction();
    const hash = await bcrypt.hash(password, 10);
    const [user] = await connection.execute('INSERT INTO users (name,email,password,role) VALUES (?, ?, ?, \'teacher\')', [name, email.trim().toLowerCase(), hash]);
    const [teacher] = await connection.execute('INSERT INTO teachers (user_id,employee_number,phone,specialization) VALUES (?, ?, ?, ?)', [user.insertId, employee_number, phone || null, specialization || null]);
    await connection.commit();
    res.status(201).json({ success: true, data: { id: teacher.insertId, name, email, employee_number } });
  } catch (error) { await connection.rollback(); next(error); }
  finally { connection.release(); }
});

router.get('/attendance', async (req, res, next) => {
  try {
    const date = req.query.date || new Date().toISOString().slice(0, 10);
    const [rows] = await db.query(`SELECT a.*,u.name AS student_name,s.admission_number,c.name AS class_name,c.section
      FROM attendance a JOIN students s ON s.id=a.student_id JOIN users u ON u.id=s.user_id JOIN classes c ON c.id=a.class_id
      WHERE a.attendance_date=? ORDER BY u.name`, [date]);
    res.json({ success: true, data: rows });
  } catch (error) { next(error); }
});

router.post('/attendance', authorize('admin','teacher'), async (req, res, next) => {
  try {
    const { student_id, class_id, attendance_date, status, remarks } = req.body;
    if (!student_id || !class_id || !attendance_date || !status) return res.status(400).json({ success: false, message: 'Student, class, date, and status are required' });
    await db.execute(`INSERT INTO attendance (student_id,class_id,attendance_date,status,remarks) VALUES (?, ?, ?, ?, ?) 
      ON DUPLICATE KEY UPDATE status=VALUES(status),remarks=VALUES(remarks)`, [student_id, class_id, attendance_date, status, remarks || null]);
    res.status(201).json({ success: true, message: 'Attendance saved' });
  } catch (error) { next(error); }
});

router.get('/grades', async (req, res, next) => {
  try {
    const [rows] = await db.query(`SELECT g.*,u.name AS student_name,s.admission_number,a.title,a.max_marks,sub.name AS subject_name
      FROM grades g JOIN students s ON s.id=g.student_id JOIN users u ON u.id=s.user_id
      JOIN assessments a ON a.id=g.assessment_id JOIN subjects sub ON sub.id=a.subject_id ORDER BY a.assessment_date DESC,u.name`);
    res.json({ success: true, data: rows });
  } catch (error) { next(error); }
});

router.post('/assessments', authorize('admin','teacher'), async (req, res, next) => {
  try {
    const { subject_id, class_id, title, max_marks = 100, assessment_date } = req.body;
    if (!subject_id || !class_id || !title) return res.status(400).json({ success: false, message: 'Subject, class, and title are required' });
    const [result] = await db.execute('INSERT INTO assessments (subject_id,class_id,title,max_marks,assessment_date) VALUES (?, ?, ?, ?, ?)', [subject_id, class_id, title, max_marks, assessment_date || null]);
    res.status(201).json({ success: true, data: { id: result.insertId } });
  } catch (error) { next(error); }
});

router.post('/grades', authorize('admin','teacher'), async (req, res, next) => {
  try {
    const { student_id, assessment_id, marks, remarks } = req.body;
    if (!student_id || !assessment_id || marks === undefined) return res.status(400).json({ success: false, message: 'Student, assessment, and marks are required' });
    await db.execute(`INSERT INTO grades (student_id,assessment_id,marks,remarks) VALUES (?, ?, ?, ?) 
      ON DUPLICATE KEY UPDATE marks=VALUES(marks),remarks=VALUES(remarks)`, [student_id, assessment_id, marks, remarks || null]);
    res.status(201).json({ success: true, message: 'Grade saved' });
  } catch (error) { next(error); }
});

module.exports = router;
