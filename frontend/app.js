const tokenKey = 'schoolms_token';
let currentUser = null;
const $ = (s) => document.querySelector(s);

function esc(value) {
  return String(value ?? '').replace(/[&<>'"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));
}

function decodeJwt(token) {
  const part = token.split('.')[1] || '';
  const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '==='.slice((b64.length + 3) % 4);
  return JSON.parse(atob(padded));
}

function todayStr() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

async function api(path, options = {}) {
  const res = await fetch('/api' + path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + localStorage.getItem(tokenKey),
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Request failed');
  return data;
}

$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('#login-error').textContent = '';
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: $('#email').value, password: $('#password').value }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message);
    localStorage.setItem(tokenKey, data.token);
    currentUser = data.user;
    showApp();
  } catch (error) {
    $('#login-error').textContent = error.message;
  }
});

$('#logout').addEventListener('click', () => {
  localStorage.removeItem(tokenKey);
  currentUser = null;
  $('#app-view').classList.add('hidden');
  $('#login-view').classList.remove('hidden');
});

document.querySelectorAll('.nav-item').forEach((button) => button.addEventListener('click', () => loadView(button.dataset.view)));

function showApp() {
  const saved = localStorage.getItem(tokenKey);
  if (!saved) return;
  $('#login-view').classList.add('hidden');
  $('#app-view').classList.remove('hidden');
  try {
    const payload = decodeJwt(saved);
    currentUser = { name: payload.name, role: payload.role };
    $('#user-name').textContent = payload.name;
    $('#user-role').textContent = payload.role[0].toUpperCase() + payload.role.slice(1);
    $('#avatar').textContent = (payload.name || 'U')[0].toUpperCase();
    const allowed = payload.role === 'student'
      ? ['dashboard', 'students', 'attendance', 'grades']
      : payload.role === 'teacher'
        ? ['dashboard', 'students', 'attendance', 'grades', 'classes', 'subjects']
        : ['dashboard', 'students', 'teachers', 'classes', 'subjects', 'attendance', 'grades'];
    document.querySelectorAll('.nav-item').forEach((button) => {
      button.classList.toggle('hidden', !allowed.includes(button.dataset.view));
    });
  } catch (e) {
    $('#user-name').textContent = 'User';
  }
  loadView('dashboard');
}

const titles = { dashboard: 'Dashboard', students: 'Students', teachers: 'Teachers', classes: 'Classes', subjects: 'Subjects', attendance: 'Attendance', grades: 'Grades' };
const isAdmin = () => currentUser && currentUser.role === 'admin';
const canManage = () => isAdmin() || (currentUser && currentUser.role === 'teacher');

async function loadView(view) {
  document.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
  $('#page-title').textContent = titles[view] || view;
  try {
    if (view === 'dashboard') await dashboard();
    else if (view === 'students') await students();
    else if (view === 'teachers') await teachers();
    else if (view === 'classes') await classes();
    else if (view === 'subjects') await subjects();
    else if (view === 'attendance') await attendance();
    else if (view === 'grades') await grades();
  } catch (error) {
    $('#content').innerHTML = `<div class="panel"><h2>Unable to load data</h2><p>${esc(error.message)}</p></div>`;
  }
}

function table(headers, rows) {
  return `<div class="table-wrap"><table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}

async function dashboard() {
  const { data } = await api('/dashboard');
  $('#content').innerHTML = `<div class="stats"><div class="stat"><small>Students</small><strong>${data.students}</strong></div><div class="stat"><small>Teachers</small><strong>${data.teachers}</strong></div><div class="stat"><small>Classes</small><strong>${data.classes}</strong></div><div class="stat"><small>Subjects</small><strong>${data.subjects}</strong></div><div class="stat"><small>Present today</small><strong>${data.present_today}</strong></div></div><div class="panel"><div class="panel-header"><h2>Welcome to SchoolMS</h2></div><p>Use the menu to manage students, teachers, classes, subjects, attendance, and grades.</p></div>`;
}

async function students() {
  const { data } = await api('/students');
  const rows = data.map((s) => `<tr><td>${esc(s.name)}</td><td>${esc(s.admission_number)}</td><td>${esc(s.class_name ? `${s.class_name}-${s.section}` : 'Unassigned')}</td><td>${esc(s.email)}</td><td>${esc(s.guardian_name || '-')}</td><td>${isAdmin() ? `<button class="action danger" onclick="deleteStudent(${s.id})">Delete</button>` : ''}</td></tr>`);
  $('#content').innerHTML = `<div class="panel"><div class="panel-header"><h2>Student directory</h2><div class="toolbar"><input id="student-search" class="search" placeholder="Search students" oninput="filterStudents(this.value)">${isAdmin() ? '<button class="action" onclick="openStudentForm()">+ Add student</button>' : ''}</div></div><div id="students-table">${table(['Name', 'Admission', 'Class', 'Email', 'Guardian', ''], rows)}</div></div>`;
}

function filterStudents(term) {
  const q = term.trim().toLowerCase();
  document.querySelectorAll('#students-table tbody tr').forEach((tr) => {
    tr.style.display = tr.textContent.toLowerCase().includes(q) ? '' : 'none';
  });
}

async function deleteStudent(id) {
  if (!confirm('Delete this student and their user account?')) return;
  try { await api('/students/' + id, { method: 'DELETE' }); students(); } catch (error) { alert(error.message); }
}

async function teachers() {
  const { data } = await api('/teachers');
  const rows = data.map((t) => `<tr><td>${esc(t.name)}</td><td>${esc(t.employee_number)}</td><td>${esc(t.specialization || '-')}</td><td>${esc(t.email)}</td><td>${esc(t.phone || '-')}</td><td>${isAdmin() ? `<button class="action danger" onclick="deleteTeacher(${t.id})">Delete</button>` : ''}</td></tr>`);
  $('#content').innerHTML = `<div class="panel"><div class="panel-header"><h2>Teaching staff</h2>${isAdmin() ? '<button class="action" onclick="openTeacherForm()">+ Add teacher</button>' : ''}</div>${table(['Name', 'Employee no.', 'Specialization', 'Email', 'Phone', ''], rows)}</div>`;
}

async function deleteTeacher(id) {
  if (!confirm('Delete this teacher and their user account?')) return;
  try { await api('/teachers/' + id, { method: 'DELETE' }); teachers(); } catch (error) { alert(error.message); }
}

async function classes() {
  const { data } = await api('/classes');
  const rows = data.map((c) => `<tr><td>${esc(c.name)}</td><td>${esc(c.section)}</td><td>${esc(c.academic_year)}</td><td>${c.student_count}</td><td>${isAdmin() ? `<button class="action danger" onclick="deleteClass(${c.id})">Delete</button>` : ''}</td></tr>`);
  $('#content').innerHTML = `<div class="panel"><div class="panel-header"><h2>Classes</h2>${isAdmin() ? '<button class="action" onclick="openClassForm()">+ Add class</button>' : ''}</div>${table(['Class', 'Section', 'Academic year', 'Students', ''], rows)}</div>`;
}

async function deleteClass(id) {
  if (!confirm('Delete this class? Students in it will become unassigned.')) return;
  try { await api('/classes/' + id, { method: 'DELETE' }); classes(); } catch (error) { alert(error.message); }
}

async function subjects() {
  const { data } = await api('/subjects');
  const rows = data.map((s) => `<tr><td>${esc(s.name)}</td><td>${esc(s.code)}</td><td>${isAdmin() ? `<button class="action danger" onclick="deleteSubject(${s.id})">Delete</button>` : ''}</td></tr>`);
  $('#content').innerHTML = `<div class="panel"><div class="panel-header"><h2>Subjects</h2>${isAdmin() ? '<button class="action" onclick="openSubjectForm()">+ Add subject</button>' : ''}</div>${table(['Name', 'Code', ''], rows)}</div>`;
}

async function deleteSubject(id) {
  if (!confirm('Delete this subject and its assessments/grades?')) return;
  try { await api('/subjects/' + id, { method: 'DELETE' }); subjects(); } catch (error) { alert(error.message); }
}

async function attendance() {
  const date = todayStr();
  const [{ data: classesData }, { data: studentsData }] = await Promise.all([api('/classes'), api('/students')]);
  if (!classesData.length) {
    $('#content').innerHTML = '<div class="panel"><h2>Attendance</h2><p>Add a class before recording attendance.</p></div>';
    return;
  }
  const classOptions = classesData.map((c) => `<option value="${c.id}">${esc(c.name)}-${esc(c.section)}</option>`).join('');
  $('#content').innerHTML = `<div class="panel"><div class="panel-header"><h2>Attendance register</h2><div class="toolbar"><input id="attendance-date" type="date" value="${date}" onchange="loadAttendanceTable()"><select id="attendance-class" onchange="loadAttendanceTable()">${classOptions}</select></div></div><div id="attendance-table"><p>Loading...</p></div></div>`;
  await loadAttendanceTable();
}

async function loadAttendanceTable() {
  const dateInput = $('#attendance-date');
  const classInput = $('#attendance-class');
  if (!dateInput || !classInput) return;
  const date = dateInput.value || todayStr();
  const classId = Number(classInput.value);
  try {
    const [{ data: studentsData }, { data: attendanceData }] = await Promise.all([
      api('/students'),
      api('/attendance?date=' + encodeURIComponent(date)),
    ]);
    const classStudents = studentsData.filter((s) => s.class_id === classId);
    if (!classStudents.length) {
      $('#attendance-table').innerHTML = '<p>No students are assigned to this class.</p>';
      return;
    }
    const saved = Object.fromEntries(attendanceData.map((a) => [a.student_id, a]));
    const rows = classStudents.map((s) => {
      const record = saved[s.id];
      const status = record?.status || 'present';
      const statusOptions = ['present','absent','late','excused'].map((value) => `<option value="${value}"${status === value ? ' selected' : ''}>${value}</option>`).join('');
      const remarks = esc(record?.remarks || '');
      return `<tr><td>${esc(s.name)}</td><td>${esc(s.admission_number)}</td><td><select class="attendance-status" data-student="${s.id}"${canManage() ? '' : ' disabled'}>${statusOptions}</select></td><td><input class="attendance-remarks" data-student="${s.id}" value="${remarks}"${canManage() ? '' : ' disabled'}></td></tr>`;
    });
    $('#attendance-table').innerHTML = table(['Student', 'Admission', 'Status', 'Remarks'], rows) + (canManage() ? '<div class="modal-actions"><button class="action" onclick="saveAttendance()">Save attendance</button></div>' : '');
  } catch (error) {
    $('#attendance-table').innerHTML = `<p class="error">${esc(error.message)}</p>`;
  }
}

async function saveAttendance() {
  const date = $('#attendance-date').value;
  const classId = Number($('#attendance-class').value);
  const statuses = document.querySelectorAll('.attendance-status');
  try {
    for (const select of statuses) {
      const studentId = Number(select.dataset.student);
      const remarks = document.querySelector(`.attendance-remarks[data-student="${studentId}"]`)?.value || '';
      await api('/attendance', { method: 'POST', body: JSON.stringify({ student_id: studentId, class_id: classId, attendance_date: date, status: select.value, remarks }) });
    }
    alert('Attendance saved successfully');
  } catch (error) { alert(error.message); }
}

async function grades() {
  const { data } = await api('/grades');
  const rows = data.map((g) => `<tr><td>${esc(g.student_name)}</td><td>${esc(g.subject_name)}</td><td>${esc(g.title)}</td><td>${g.marks}/${g.max_marks}</td><td>${esc(g.remarks || '-')}</td></tr>`);
  $('#content').innerHTML = `<div class="panel"><div class="panel-header"><h2>Gradebook</h2>${canManage() ? '<div class="toolbar"><button class="action secondary" onclick="openAssessmentForm()">+ Assessment</button><button class="action" onclick="openGradeForm()">Enter grades</button></div>' : ''}</div>${data.length ? table(['Student', 'Subject', 'Assessment', 'Marks', 'Remarks'], rows) : '<p>No grades have been recorded.</p>'}</div>`;
}

async function openAssessmentForm() {
  const [{ data: classesData }, { data: subjectsData }] = await Promise.all([api('/classes'), api('/subjects')]);
  if (!classesData.length || !subjectsData.length) return alert('Add at least one class and one subject first');
  const classOptions = classesData.map((c) => `<option value="${c.id}">${esc(c.name)}-${esc(c.section)} (${esc(c.academic_year)})</option>`).join('');
  const subjectOptions = subjectsData.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('');
  openModal('Create assessment', `<label>Class<select name="class_id" required>${classOptions}</select></label><label>Subject<select name="subject_id" required>${subjectOptions}</select></label><label>Title<input name="title" required></label><label>Maximum marks<input name="max_marks" type="number" min="1" step="0.01" value="100" required></label><label>Date<input name="assessment_date" type="date" value="${todayStr()}"></label>`, async (body) => { await api('/assessments', { method: 'POST', body: JSON.stringify(body) }); grades(); });
}

async function openGradeForm() {
  const [{ data: assessmentsData }, { data: studentsData }] = await Promise.all([api('/assessments'), api('/students')]);
  if (!assessmentsData.length) return alert('Create an assessment before entering grades');
  const assessmentOptions = assessmentsData.map((a) => `<option value="${a.id}" data-class="${a.class_id}" data-max="${a.max_marks}">${esc(a.title)} — ${esc(a.subject_name)}</option>`).join('');
  openModal('Enter grade', `<label>Assessment<select id="grade-assessment" name="assessment_id" required onchange="updateGradeStudents()">${assessmentOptions}</select></label><label>Student<select id="grade-student" name="student_id" required></select></label><label>Marks<input name="marks" type="number" min="0" step="0.01" required></label><label>Remarks<input name="remarks"></label>`, async (body) => { await api('/grades', { method: 'POST', body: JSON.stringify(body) }); grades(); });
  window.gradeAssessments = assessmentsData;
  window.gradeStudents = studentsData;
  updateGradeStudents();
}

function updateGradeStudents() {
  const assessmentSelect = $('#grade-assessment');
  if (!assessmentSelect) return;
  const assessment = window.gradeAssessments.find((a) => String(a.id) === assessmentSelect.value);
  const studentSelect = $('#grade-student');
  const students = window.gradeStudents.filter((s) => s.class_id === assessment.class_id);
  studentSelect.innerHTML = students.length
    ? students.map((s) => `<option value="${s.id}">${esc(s.name)} — ${esc(s.admission_number)}</option>`).join('')
    : '<option value="">No students in this class</option>';
  const marksInput = document.querySelector('#modal-form input[name="marks"]');
  if (marksInput) marksInput.max = assessment.max_marks;
}

function openModal(title, fields, onSubmit) {
  $('#content').insertAdjacentHTML('beforeend', `<div class="modal"><form id="modal-form" class="modal-card"><h2>${esc(title)}</h2><div class="form-grid">${fields}</div><div class="modal-actions"><button type="button" class="action secondary" onclick="this.closest('.modal').remove()">Cancel</button><button class="action">Save</button></div></form></div>`);
  $('#modal-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target));
    try { await onSubmit(body); e.target.closest('.modal').remove(); } catch (error) { alert(error.message); }
  });
}

async function openStudentForm() {
  const { data: classesData } = await api('/classes');
  const options = classesData.map((c) => `<option value="${c.id}">${esc(c.name)}-${esc(c.section)}</option>`).join('');
  openModal('Add student', `<label>Name<input name="name" required></label><label>Email<input name="email" type="email" required></label><label>Admission number<input name="admission_number" required></label><label>Class<select name="class_id"><option value="">Unassigned</option>${options}</select></label><label>Guardian name<input name="guardian_name"></label><label>Guardian phone<input name="guardian_phone"></label><label>Date of birth<input name="date_of_birth" type="date"></label><label>Gender<select name="gender"><option value="">Select</option><option>male</option><option>female</option><option>other</option></select></label><label>Password<input name="password" type="text" value="Student@123"></label>`, async (body) => { await api('/students', { method: 'POST', body: JSON.stringify(body) }); students(); });
}

async function openTeacherForm() {
  openModal('Add teacher', `<label>Name<input name="name" required></label><label>Email<input name="email" type="email" required></label><label>Employee number<input name="employee_number" required></label><label>Phone<input name="phone"></label><label>Specialization<input name="specialization"></label><label>Password<input name="password" type="text" value="Teacher@123"></label>`, async (body) => { await api('/teachers', { method: 'POST', body: JSON.stringify(body) }); teachers(); });
}

async function openClassForm() {
  openModal('Add class', `<label>Name<input name="name" required></label><label>Section<input name="section" value="A"></label><label>Academic year<input name="academic_year" required></label>`, async (body) => { await api('/classes', { method: 'POST', body: JSON.stringify(body) }); classes(); });
}

async function openSubjectForm() {
  openModal('Add subject', `<label>Name<input name="name" required></label><label>Code<input name="code" required></label>`, async (body) => { await api('/subjects', { method: 'POST', body: JSON.stringify(body) }); subjects(); });
}

if (localStorage.getItem(tokenKey)) showApp();