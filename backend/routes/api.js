const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

const asInt = (value) => {
  const n = Number.parseInt(value, 10);
  return Number.isInteger(n) && n > 0 ? n : null;
};
const clean = (value) => {
  if (value === undefined || value === null) return null;
  const s = String(value).trim();
  return s === '' ? null : s;
};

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
    const name = clean(req.body.name);
    const section = clean(req.body.section) || 'A';
    const academic_year = clean(req.body.academic_year);
    if (!name || !academic_year) return res.status(400).json({ success: false, message: 'Name and academic year are required' });
    const [result] = await db.execute('INSERT INTO classes (name, section, academic_year) VALUES (?, ?, ?)', [name, section, academic_year]);
    res.status(201).json({ success: true, data: { id: result.insertId, name, section, academic_year } });
  } catch (error) { next(error); }
});

router.put('/classes/:id', authorize('admin'), async (req, res, next) => {
  try {
    const id = asInt(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: 'Invalid class id' });
    const name = clean(req.body.name);
    const section = clean(req.body.section) || 'A';
    const academic_year = clean(req.body.academic_year);
    if (!name || !academic_year) return res.status(400).json({ success: false, message: 'Name and academic year are required' });
    const [result] = await db.execute('UPDATE classes SET name=?, section=?, academic_year=? WHERE id=?', [name, section, academic_year, id]);
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Class not found' });
    res.json({ success: true, data: { id, name, section, academic_year } });
  } catch (error) { next(error); }
});

router.delete('/classes/:id', authorize('admin'), async (req, res, next) => {
  try {
    const id = asInt(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: 'Invalid class id' });
    const [result] = await db.execute('DELETE FROM classes WHERE id=?', [id]);
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Class not found' });
    res.json({ success: true, message: 'Class deleted' });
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
    const name = clean(req.body.name);
    const code = clean(req.body.code);
    if (!name || !code) return res.status(400).json({ success: false, message: 'Name and code are required' });
    const [result] = await db.execute('INSERT INTO subjects (name, code) VALUES (?, ?)', [name, code]);
    res.status(201).json({ success: true, data: { id: result.insertId, name, code } });
  } catch (error) { next(error); }
});

router.put('/subjects/:id', authorize('admin'), async (req, res, next) => {
  try {
    const id = asInt(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: 'Invalid subject id' });
    const name = clean(req.body.name);
    const code = clean(req.body.code);
    if (!name || !code) return res.status(400).json({ success: false, message: 'Name and code are required' });
    const [result] = await db.execute('UPDATE subjects SET name=?, code=? WHERE id=?', [name, code, id]);
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Subject not found' });
    res.json({ success: true, data: { id, name, code } });
  } catch (error) { next(error); }
});

router.delete('/subjects/:id', authorize('admin'), async (req, res, next) => {
  try {
    const id = asInt(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: 'Invalid subject id' });
    const [result] = await db.execute('DELETE FROM subjects WHERE id=?', [id]);
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Subject not found' });
    res.json({ success: true, message: 'Subject deleted' });
  } catch (error) { next(error); }
});

router.get('/students', async (req, res, next) => {
  try {
    let sql = `SELECT s.id,s.admission_number,s.guardian_name,s.guardian_phone,s.date_of_birth,s.gender,s.address,
      u.name,u.email,c.name AS class_name,c.section,c.id AS class_id
      FROM students s JOIN users u ON u.id=s.user_id LEFT JOIN classes c ON c.id=s.class_id`;
    const params = [];
    if (req.user.role === 'student') {
      sql += ' WHERE u.id=?';
      params.push(req.user.id);
    }
    sql += ' ORDER BY u.name';
    const [rows] = await db.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (error) { next(error); }
});

router.post('/students', authorize('admin'), async (req, res, next) => {
  let connection;
  try {
    connection = await db.getConnection();
    const { name, email, password = 'Student@123', admission_number, class_id, guardian_name, guardian_phone, date_of_birth, gender, address } = req.body;
    const cleanName = clean(name);
    const cleanEmail = clean(email);
    const cleanAdmission = clean(admission_number);
    if (!cleanName || !cleanEmail || !cleanAdmission) return res.status(400).json({ success: false, message: 'Name, email, and admission number are required' });
    const classId = class_id ? asInt(class_id) : null;
    if (class_id && !classId) return res.status(400).json({ success: false, message: 'Invalid class' });
    await connection.beginTransaction();
    const hash = await bcrypt.hash(password, 10);
    const [user] = await connection.execute('INSERT INTO users (name,email,password,role) VALUES (?, ?, ?, \'student\')', [cleanName, cleanEmail.toLowerCase(), hash]);
    const [student] = await connection.execute('INSERT INTO students (user_id,admission_number,class_id,guardian_name,guardian_phone,date_of_birth,gender,address) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [user.insertId, cleanAdmission, classId, clean(guardian_name), clean(guardian_phone), clean(date_of_birth) || null, clean(gender), clean(address)]);
    await connection.commit();
    res.status(201).json({ success: true, data: { id: student.insertId, name: cleanName, email: cleanEmail, admission_number: cleanAdmission } });
  } catch (error) {
    if (connection) await connection.rollback().catch(() => {});
    next(error);
  } finally {
    if (connection) connection.release();
  }
});

router.delete('/students/:id', authorize('admin'), async (req, res, next) => {
  let connection;
  try {
    const id = asInt(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: 'Invalid student id' });
    connection = await db.getConnection();
    const [[student]] = await connection.execute('SELECT user_id FROM students WHERE id=?', [id]);
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    await connection.execute('DELETE FROM users WHERE id=?', [student.user_id]);
    res.json({ success: true, message: 'Student deleted' });
  } catch (error) {
    if (connection) await connection.rollback().catch(() => {});
    next(error);
  } finally {
    if (connection) connection.release();
  }
});

router.get('/teachers', async (req, res, next) => {
  try {
    const [rows] = await db.query(`SELECT t.id,t.employee_number,t.phone,t.specialization,u.name,u.email
      FROM teachers t JOIN users u ON u.id=t.user_id ORDER BY u.name`);
    res.json({ success: true, data: rows });
  } catch (error) { next(error); }
});

router.post('/teachers', authorize('admin'), async (req, res, next) => {
  let connection;
  try {
    connection = await db.getConnection();
    const { name, email, password = 'Teacher@123', employee_number, phone, specialization } = req.body;
    const cleanName = clean(name);
    const cleanEmail = clean(email);
    const cleanEmployee = clean(employee_number);
    if (!cleanName || !cleanEmail || !cleanEmployee) return res.status(400).json({ success: false, message: 'Name, email, and employee number are required' });
    await connection.beginTransaction();
    const hash = await bcrypt.hash(password, 10);
    const [user] = await connection.execute('INSERT INTO users (name,email,password,role) VALUES (?, ?, ?, \'teacher\')', [cleanName, cleanEmail.toLowerCase(), hash]);
    const [teacher] = await connection.execute('INSERT INTO teachers (user_id,employee_number,phone,specialization) VALUES (?, ?, ?, ?)', [user.insertId, cleanEmployee, clean(phone), clean(specialization)]);
    await connection.commit();
    res.status(201).json({ success: true, data: { id: teacher.insertId, name: cleanName, email: cleanEmail, employee_number: cleanEmployee } });
  } catch (error) {
    if (connection) await connection.rollback().catch(() => {});
    next(error);
  } finally {
    if (connection) connection.release();
  }
});

router.delete('/teachers/:id', authorize('admin'), async (req, res, next) => {
  let connection;
  try {
    const id = asInt(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: 'Invalid teacher id' });
    connection = await db.getConnection();
    const [[teacher]] = await connection.execute('SELECT user_id FROM teachers WHERE id=?', [id]);
    if (!teacher) return res.status(404).json({ success: false, message: 'Teacher not found' });
    await connection.execute('DELETE FROM users WHERE id=?', [teacher.user_id]);
    res.json({ success: true, message: 'Teacher deleted' });
  } catch (error) {
    if (connection) await connection.rollback().catch(() => {});
    next(error);
  } finally {
    if (connection) connection.release();
  }
});

router.get('/attendance', async (req, res, next) => {
  try {
    const date = req.query.date || new Date().toISOString().slice(0, 10);
    let sql = `SELECT a.*,u.name AS student_name,s.admission_number,c.name AS class_name,c.section
      FROM attendance a JOIN students s ON s.id=a.student_id JOIN users u ON u.id=s.user_id JOIN classes c ON c.id=a.class_id
      WHERE a.attendance_date=?`;
    const params = [date];
    if (req.user.role === 'student') {
      sql += ' AND s.user_id=?';
      params.push(req.user.id);
    }
    sql += ' ORDER BY u.name';
    const [rows] = await db.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (error) { next(error); }
});

router.post('/attendance', authorize('admin','teacher'), async (req, res, next) => {
  try {
    const student_id = asInt(req.body.student_id);
    const class_id = asInt(req.body.class_id);
    const attendance_date = clean(req.body.attendance_date);
    const status = clean(req.body.status);
    if (!student_id || !class_id || !attendance_date || !status) return res.status(400).json({ success: false, message: 'Student, class, date, and status are required' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(attendance_date)) return res.status(400).json({ success: false, message: 'Attendance date must use YYYY-MM-DD format' });
    if (!['present','absent','late','excused'].includes(status)) return res.status(400).json({ success: false, message: 'Invalid attendance status' });
    await db.execute(`INSERT INTO attendance (student_id,class_id,attendance_date,status,remarks) VALUES (?, ?, ?, ?, ?) 
      ON DUPLICATE KEY UPDATE status=VALUES(status),remarks=VALUES(remarks)`, [student_id, class_id, attendance_date, status, clean(req.body.remarks)]);
    res.status(201).json({ success: true, message: 'Attendance saved' });
  } catch (error) { next(error); }
});

router.get('/grades', async (req, res, next) => {
  try {
    let sql = `SELECT g.*,u.name AS student_name,s.admission_number,a.title,a.max_marks,sub.name AS subject_name
      FROM grades g JOIN students s ON s.id=g.student_id JOIN users u ON u.id=s.user_id
      JOIN assessments a ON a.id=g.assessment_id JOIN subjects sub ON sub.id=a.subject_id`;
    const params = [];
    if (req.user.role === 'student') {
      sql += ' WHERE s.user_id=?';
      params.push(req.user.id);
    }
    sql += ' ORDER BY a.assessment_date DESC,u.name';
    const [rows] = await db.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (error) { next(error); }
});

router.get('/assessments', async (req, res, next) => {
  try {
    const [rows] = await db.query(`SELECT a.*, sub.name AS subject_name, c.name AS class_name, c.section
      FROM assessments a JOIN subjects sub ON sub.id=a.subject_id JOIN classes c ON c.id=a.class_id
      ORDER BY a.assessment_date DESC, a.title`);
    res.json({ success: true, data: rows });
  } catch (error) { next(error); }
});

router.post('/assessments', authorize('admin','teacher'), async (req, res, next) => {
  try {
    const subject_id = asInt(req.body.subject_id);
    const class_id = asInt(req.body.class_id);
    const title = clean(req.body.title);
    const max_marks = Number(req.body.max_marks ?? 100);
    if (!subject_id || !class_id || !title) return res.status(400).json({ success: false, message: 'Subject, class, and title are required' });
    if (!Number.isFinite(max_marks) || max_marks <= 0) return res.status(400).json({ success: false, message: 'Max marks must be a positive number' });
    const [result] = await db.execute('INSERT INTO assessments (subject_id,class_id,title,max_marks,assessment_date) VALUES (?, ?, ?, ?, ?)', [subject_id, class_id, title, max_marks, clean(req.body.assessment_date)]);
    res.status(201).json({ success: true, data: { id: result.insertId } });
  } catch (error) { next(error); }
});

router.post('/grades', authorize('admin','teacher'), async (req, res, next) => {
  try {
    const student_id = asInt(req.body.student_id);
    const assessment_id = asInt(req.body.assessment_id);
    const marks = req.body.marks;
    if (!student_id || !assessment_id || marks === undefined || marks === '') return res.status(400).json({ success: false, message: 'Student, assessment, and marks are required' });
    const parsed = Number(marks);
    if (!Number.isFinite(parsed) || parsed < 0) return res.status(400).json({ success: false, message: 'Marks must be a non-negative number' });
    const [[assessment]] = await db.execute('SELECT max_marks FROM assessments WHERE id=?', [assessment_id]);
    if (!assessment) return res.status(404).json({ success: false, message: 'Assessment not found' });
    if (parsed > Number(assessment.max_marks)) return res.status(400).json({ success: false, message: `Marks cannot exceed ${assessment.max_marks}` });
    await db.execute(`INSERT INTO grades (student_id,assessment_id,marks,remarks) VALUES (?, ?, ?, ?) 
      ON DUPLICATE KEY UPDATE marks=VALUES(marks),remarks=VALUES(remarks)`, [student_id, assessment_id, parsed, clean(req.body.remarks)]);
    res.status(201).json({ success: true, message: 'Grade saved' });
  } catch (error) { next(error); }
});

module.exports = router;