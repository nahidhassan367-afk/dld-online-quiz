/**
 * ============================================================
 * DIGITAL LOGIC DESIGN (DLD) - ONLINE QUIZ FRONTEND LOGIC
 * ============================================================
 */
const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbw3n57sA21UWJA8GSKm5MZbP_GxqS3wE3oS5m9BFG2M2gOaOp7jDcBqc0kK8AHxDtPikQ/exec';

const state = {
  config: {
    timePerQuestion: 50,
    totalMarks: 30
  },
  questions: [],
  student: { name: '', roll: '', batch: '' },
  submissionId: '',
  currentIndex: 0,
  selectedOption: null,
  answers: {},
  locked: false,
  timerInterval: null,
  timeLeft: 50,
  adminRows: []
};

// DOM Elements
const views = {
  loading: document.getElementById('loadingView'),
  register: document.getElementById('registerView'),
  quiz: document.getElementById('quizView'),
  submitting: document.getElementById('submittingView'),
  result: document.getElementById('resultView'),
  admin: document.getElementById('adminView')
};

function showView(name) {
  Object.keys(views).forEach(k => views[k].classList.add('hidden'));
  views[name].classList.remove('hidden');
}

function generateSubmissionId() {
  return 'DLD-' + Date.now() + '-' + Math.random().toString(36).substring(2, 8).toUpperCase();
}

// 1. Load Quiz Configuration & Questions from Apps Script
async function loadQuiz() {
  showView('loading');
  try {
    const res = await fetch(`${SCRIPT_URL}?action=getQuiz`);
    const data = await res.json();
    if (!data.ok || !data.questions.length) {
      throw new Error(data.error || 'No questions found in database.');
    }

    state.config = data.config;
    state.questions = data.questions;

    document.getElementById('uniName').textContent = data.config.university;
    document.getElementById('deptName').textContent = data.config.department;
    document.getElementById('courseTitle').textContent = data.config.courseName;
    document.getElementById('quizSubtitle').textContent = data.config.quizTitle;

    showView('register');
  } catch (err) {
    views.loading.innerHTML = `<p class="error-text">Failed to load quiz: ${err.message}</p>
      <p class="note-muted">Check that SCRIPT_URL is set correctly and the Apps Script is deployed for "Anyone".</p>`;
  }
}

// 2. Student Registration
document.getElementById('registrationForm').addEventListener('submit', e => {
  e.preventDefault();
  const name = document.getElementById('studentName').value.trim();
  const roll = document.getElementById('studentRoll').value.trim();
  const batch = document.getElementById('studentBatch').value.trim();
  const errEl = document.getElementById('regError');

  if (!name || !roll || !batch) {
    errEl.textContent = 'All three fields (Full Name, Roll Number, Batch Number) are required.';
    errEl.classList.remove('hidden');
    return;
  }

  errEl.classList.add('hidden');
  state.student = { name, roll, batch };
  state.submissionId = generateSubmissionId();
  state.currentIndex = 0;
  state.answers = {};

  document.getElementById('displayStudentName').textContent = name;
  document.getElementById('displayStudentRoll').textContent = `Roll: ${roll} | Batch: ${batch}`;

  showView('quiz');
  renderQuestion();
});

// 3. Render Current Question
function renderQuestion() {
  clearInterval(state.timerInterval);
  state.locked = false;
  state.selectedOption = null;
  document.getElementById('quizError').classList.add('hidden');

  const q = state.questions[state.currentIndex];
  const total = state.questions.length;

  document.getElementById('questionCounter').textContent = `Question ${state.currentIndex + 1} of ${total}`;
  document.getElementById('progressBar').style.width = `${((state.currentIndex + 1) / total) * 100}%`;
  document.getElementById('questionText').textContent = q.question;

  const container = document.getElementById('optionsContainer');
  container.innerHTML = '';

  ['A', 'B', 'C', 'D'].forEach(key => {
    const optDiv = document.createElement('div');
    optDiv.className = 'option-item';
    optDiv.dataset.option = key;
    optDiv.innerHTML = `<span class="option-key">${key}</span><span>${q.options[key]}</span>`;
    optDiv.addEventListener('click', () => {
      if (state.locked) return;
      document.querySelectorAll('.option-item').forEach(el => el.classList.remove('selected'));
      optDiv.classList.add('selected');
      state.selectedOption = key;
      document.getElementById('quizError').classList.add('hidden');
    });
    container.appendChild(optDiv);
  });

  document.getElementById('submitAnswerBtn').disabled = false;
  document.getElementById('skipBtn').disabled = false;

  startTimer();
}

// 4. Countdown Timer (50s per question)
function startTimer() {
  state.timeLeft = state.config.timePerQuestion || 50;
  const timerBox = document.getElementById('timerBox');
  const timerValue = document.getElementById('timerValue');

  timerBox.classList.remove('warning', 'danger');
  timerValue.textContent = state.timeLeft;

  state.timerInterval = setInterval(() => {
    state.timeLeft--;
    timerValue.textContent = state.timeLeft;

    if (state.timeLeft <= 10) {
      timerBox.classList.remove('warning');
      timerBox.classList.add('danger');
    } else if (state.timeLeft <= 20) {
      timerBox.classList.add('warning');
    }

    if (state.timeLeft <= 0) {
      clearInterval(state.timerInterval);
      lockAndAdvance('TIMEOUT');
    }
  }, 1000);
}

// 5. Lock Question & Move to Next
function lockAndAdvance(value) {
  if (state.locked) return;
  state.locked = true;
  clearInterval(state.timerInterval);

  document.getElementById('submitAnswerBtn').disabled = true;
  document.getElementById('skipBtn').disabled = true;

  const q = state.questions[state.currentIndex];
  state.answers[q.id] = value;

  if (state.currentIndex + 1 < state.questions.length) {
    state.currentIndex++;
    renderQuestion();
  } else {
    submitQuizToServer();
  }
}

document.getElementById('submitAnswerBtn').addEventListener('click', () => {
  if (!state.selectedOption) {
    const errEl = document.getElementById('quizError');
    errEl.textContent = 'Please select an option (A, B, C, or D) or click Skip Question.';
    errEl.classList.remove('hidden');
    return;
  }
  lockAndAdvance(state.selectedOption);
});

document.getElementById('skipBtn').addEventListener('click', () => {
  lockAndAdvance('SKIPPED');
});

// 6. Submit Quiz to Google Apps Script (Server-side Scoring)
async function submitQuizToServer() {
  showView('submitting');

  const payload = {
    submissionId: state.submissionId,
    name: state.student.name,
    roll: state.student.roll,
    batch: state.student.batch,
    answers: state.answers
  };

  try {
    const res = await fetch(SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // Avoids CORS preflight issues
      body: JSON.stringify(payload)
    });
    const data = await res.json();

    if (!data.ok) {
      throw new Error(data.error || 'Submission rejected by server.');
    }

    renderResult(data.result);
    showView('result');
  } catch (err) {
    views.submitting.innerHTML = `
      <h3 class="error-text">Submission Error</h3>
      <p>${err.message}</p>
      <p class="note-muted">Check your internet connection and click below to retry.</p>
      <button class="btn-primary" style="margin-top:1rem;" onclick="submitQuizToServer()">Retry Submission</button>
    `;
  }
}

function renderResult(r) {
  const rows = [
    ['Student Name', r.name],
    ['Roll Number', r.roll],
    ['Batch Number', r.batch],
    ['Total Questions', r.totalQuestions],
    ['Correct Answers', r.correct],
    ['Incorrect Answers', r.incorrect],
    ['Skipped / Unanswered', r.skipped],
    ['Total Marks Obtained', `${r.totalMarks} / ${r.totalQuestions}`],
    ['Percentage', r.percentage],
    ['Submission Date & Time', r.dateTime]
  ];
  document.getElementById('resultTableBody').innerHTML = rows
    .map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`)
    .join('');
}

// 7. Teacher / Admin Portal
document.getElementById('adminToggleBtn').addEventListener('click', () => {
  clearInterval(state.timerInterval);
  showView('admin');
});

document.getElementById('closeAdminBtn').addEventListener('click', () => {
  showView('register');
});

document.getElementById('adminLoginBtn').addEventListener('click', async () => {
  const pin = document.getElementById('adminPin').value.trim();
  const errEl = document.getElementById('adminError');
  errEl.classList.add('hidden');

  try {
    const res = await fetch(`${SCRIPT_URL}?action=getAdmin&pin=${encodeURIComponent(pin)}`);
    const data = await res.json();
    if (!data.ok) {
      errEl.textContent = data.error || 'Access denied.';
      errEl.classList.remove('hidden');
      return;
    }

    state.adminRows = data.results;
    document.getElementById('openSheetLink').href = data.spreadsheetUrl;

    document.getElementById('batchSummaryBody').innerHTML = data.batchSummary
      .map(b => `<tr><td>${b.batch}</td><td>${b.count}</td><td>${b.avgScore}</td><td>${b.maxScore}</td><td>${b.minScore}</td></tr>`)
      .join('') || '<tr><td colspan="5">No data yet</td></tr>';

    document.getElementById('adminResultsBody').innerHTML = data.results
      .map(r => `<tr>
        <td>${r.serial}</td><td>${r.dateTime}</td><td>${r.name}</td><td>${r.roll}</td>
        <td>${r.batch}</td><td>${r.correct}</td><td>${r.incorrect}</td><td>${r.skipped}</td>
        <td>${r.totalMarks}</td><td>${r.percentage}</td>
      </tr>`)
      .join('') || '<tr><td colspan="10">No submissions yet</td></tr>';

    document.getElementById('adminLoginBox').classList.add('hidden');
    document.getElementById('adminDashboard').classList.remove('hidden');
  } catch (err) {
    errEl.textContent = 'Error loading admin data: ' + err.message;
    errEl.classList.remove('hidden');
  }
});

// Download CSV from Teacher Portal
document.getElementById('exportCsvBtn').addEventListener('click', () => {
  const headers = ['Serial', 'Date & Time', 'Student Name', 'Roll', 'Batch', 'Correct', 'Incorrect', 'Skipped', 'Total Marks', 'Percentage'];
  const csvRows = [headers.join(',')];
  state.adminRows.forEach(r => {
    csvRows.push([
      r.serial, `"${r.dateTime}"`, `"${r.name}"`, `"${r.roll}"`, `"${r.batch}"`,
      r.correct, r.incorrect, r.skipped, r.totalMarks, `"${r.percentage}"`
    ].join(','));
  });
  const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'DLD_Quiz_Results.csv';
  a.click();
});

// Prevent accidental page reload during quiz
window.addEventListener('beforeunload', e => {
  if (!views.quiz.classList.contains('hidden')) {
    e.preventDefault();
    e.returnValue = '';
  }
});

// Initialize app
loadQuiz();