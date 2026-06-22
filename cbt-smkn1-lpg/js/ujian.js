// Ujian (Student Exam Portal) Controller

let studentProfile = null;
let currentIndex = 0;
let totalSoalCount = 0;

let allQuestions = [];
let savedAnswers = {}; // { soalId: { jawaban: 'A', ragu_ragu: false } }
let timerInterval = null;
let examTimerEndTimestamp = null;
let passingGradeVal = 60.00;
let tampilkanNilaiVal = true;

document.addEventListener("DOMContentLoaded", async () => {
  // Validate student session via DB adapter (supports local mock & cloud)
  const authSession = await DB.checkSession('peserta');
  if (!authSession) return;

  studentProfile = authSession.profile;

  // Initialize Participant Dashboard fields
  document.getElementById('dash-avatar').innerText = studentProfile.nama_lengkap.charAt(0).toUpperCase();
  document.getElementById('dash-nama').innerText = studentProfile.nama_lengkap;
  document.getElementById('dash-username').innerText = studentProfile.username;
  document.getElementById('dash-jurusan').innerText = studentProfile.jurusan || '-';
  document.getElementById('dash-kelas').innerText = studentProfile.kelas || '-';
  document.getElementById('dash-ruang').innerText = studentProfile.ruang || '-';
  document.getElementById('dash-sesi').innerText = studentProfile.sesi || '-';
  document.getElementById('dash-status').innerText = studentProfile.status_ujian;

  // Sync statuses style
  let statusBadge = document.getElementById('dash-status');
  statusBadge.className = "badge";
  if (studentProfile.status_ujian === 'Belum Ujian') statusBadge.classList.add('bg-secondary');
  if (studentProfile.status_ujian === 'Sedang Ujian') statusBadge.classList.add('bg-warning', 'text-dark');
  if (studentProfile.status_ujian === 'Sudah Ujian') statusBadge.classList.add('bg-success');

  // Load Exam stats and existing results
  await loadExamSetupAndVerify();

  // Hide loading spinner
  document.getElementById('loading-overlay').classList.add('d-none');
});

// Load config settings and verify if they can start the exam
async function loadExamSetupAndVerify() {
  try {
    // 0. Check if student is locked by Admin
    if (studentProfile.is_locked) {
      document.getElementById('dash-soal-count').innerText = "0";
      document.getElementById('dash-duration').innerText = "0";
      document.getElementById('dash-passing').innerText = "-";
      
      const dashJadwal = document.getElementById('dash-jadwal');
      if (dashJadwal) {
        dashJadwal.innerText = "Akses Ujian Diblokir karena Indikasi Kecurangan";
        dashJadwal.classList.add('text-danger', 'fw-bold');
      }

      document.getElementById('btn-mulai-ujian').disabled = true;
      document.getElementById('btn-mulai-ujian').innerHTML = `<i class="bi bi-lock-fill"></i> Ujian Terkunci`;
      document.getElementById('btn-mulai-ujian').classList.replace('btn-primary-custom', 'btn-danger');
      document.getElementById('view-dashboard').classList.remove('d-none');
      return;
    }

    // 1. Find active Paket Soal based on current time and jurusan
    const now = new Date();
    const allPaket = await DB.getPaketList();
    let activePaket = null;
    const studentJurusan = (studentProfile.jurusan || "").toLowerCase().trim();

    for (const p of allPaket) {
      if (!p.jadwal_mulai) continue;
      let start = new Date(p.jadwal_mulai);
      let end = p.jadwal_selesai ? new Date(p.jadwal_selesai) : new Date('2099-12-31');
      
      if (now >= start && now <= end) {
        let pJurusan = (p.jurusan || "").toLowerCase().trim();
        if (pJurusan === "" || pJurusan === "semua" || pJurusan === studentJurusan) {
          activePaket = p;
          break;
        }
      }
    }

    let questions = [];
    if (activePaket) {
      questions = await DB.getSoalByPaket(activePaket.id);
    }
    
    totalSoalCount = questions.length;
    document.getElementById('dash-soal-count').innerText = totalSoalCount;

    // 2. Get settings
    const settings = await DB.getSettings();

    if (settings) {
      document.getElementById('dash-duration').innerText = settings.durasi_menit;
      document.getElementById('dash-passing').innerText = parseFloat(settings.passing_grade).toFixed(1);
      passingGradeVal = parseFloat(settings.passing_grade);
      if (settings.tampilkan_nilai !== undefined) {
        tampilkanNilaiVal = settings.tampilkan_nilai;
      }
    }
    
    // Display Schedule Info
    const dashJadwal = document.getElementById('dash-jadwal');
    if (!activePaket) {
      if (dashJadwal) dashJadwal.innerText = "Tidak Ada Ujian Aktif Saat Ini";
    } else {
      let jadwalStr = `${activePaket.nama_paket} (Terbuka)`;
      if (activePaket.jadwal_mulai && activePaket.jadwal_selesai) {
        const start = new Date(activePaket.jadwal_mulai).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
        const end = new Date(activePaket.jadwal_selesai).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
        jadwalStr = `${activePaket.nama_paket}: ${start} — ${end}`;
      } else if (activePaket.jadwal_mulai) {
        const start = new Date(activePaket.jadwal_mulai).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
        jadwalStr = `${activePaket.nama_paket}: Mulai dari ${start}`;
      }
      if (dashJadwal) dashJadwal.innerText = jadwalStr;
    }

    // 3. Check if exam results already exist for this student
    const existingHasil = await DB.checkExistingHasil(studentProfile.id);

    if (existingHasil) {
      // Locking exam, show completed banner
      if (!tampilkanNilaiVal) {
        document.getElementById('completed-score').innerText = "*** (Disembunyikan Admin)";
        const compStatus = document.getElementById('completed-status');
        compStatus.innerText = "Rahasia";
        compStatus.className = "fw-bold text-muted";
      } else {
        document.getElementById('completed-score').innerText = parseFloat(existingHasil.nilai).toFixed(1);
        
        const compStatus = document.getElementById('completed-status');
        compStatus.innerText = existingHasil.status_kelulusan;
        compStatus.className = existingHasil.status_kelulusan === 'Lulus' ? 'fw-bold text-success' : 'fw-bold text-danger';
      }

      document.getElementById('alert-already-done').classList.remove('d-none');
      document.getElementById('btn-mulai-ujian').disabled = true;
      document.getElementById('btn-mulai-ujian').classList.replace('btn-primary-custom', 'btn-secondary');
      
      // Update local profile status if synced wrong
      if (studentProfile.status_ujian !== 'Sudah Ujian') {
        await DB.updateStatusUjian(studentProfile.id, 'Sudah Ujian');
        document.getElementById('dash-status').innerText = 'Sudah Ujian';
        document.getElementById('dash-status').className = 'badge bg-success';
      }
    } else {
      // Verify schedules window
      if (!activePaket) {
        document.getElementById('btn-mulai-ujian').disabled = true;
        document.getElementById('btn-mulai-ujian').innerHTML = `Ujian Belum Tersedia`;
        document.getElementById('btn-mulai-ujian').classList.replace('btn-primary-custom', 'btn-secondary');
      } else if (questions.length === 0) {
        document.getElementById('btn-mulai-ujian').disabled = true;
        document.getElementById('btn-mulai-ujian').innerHTML = `Paket Soal Kosong`;
        document.getElementById('btn-mulai-ujian').classList.replace('btn-primary-custom', 'btn-secondary');
      }

      // Check if student was in-progress and refreshed page
      if (studentProfile.status_ujian === 'Sedang Ujian' && activePaket && questions.length > 0) {
        document.getElementById('btn-mulai-ujian').innerHTML = `Lanjutkan Ujian <i class="bi bi-arrow-right-circle-fill ms-2"></i>`;
      }
    }

    document.getElementById('view-dashboard').classList.remove('d-none');

  } catch (err) {
    console.error("Gagal verifikasi pendaftaran:", err);
  }
}

// -------------------------------------------------------------
// PDF CARD GENERATION
// -------------------------------------------------------------

function cetakKartuPesertaPDF() {
  Swal.fire({
    title: 'Mempersiapkan PDF...',
    allowOutsideClick: false,
    didOpen: () => { Swal.showLoading(); }
  });

  // Populate hidden print fields
  document.getElementById('pdf-username').innerText = studentProfile.username;
  document.getElementById('pdf-nama').innerText = studentProfile.nama_lengkap.toUpperCase();
  document.getElementById('pdf-jurusan').innerText = studentProfile.jurusan || '-';
  document.getElementById('pdf-kelas').innerText = studentProfile.kelas || '-';
  document.getElementById('pdf-ruang').innerText = studentProfile.ruang || '-';
  document.getElementById('pdf-sesi').innerText = studentProfile.sesi || '-';
  
  // Set QR code source link
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${studentProfile.username}`;
  document.getElementById('pdf-qr-img').src = qrUrl;

  // Let image load before PDF save
  setTimeout(() => {
    const element = document.getElementById('kartu-peserta-print-template');
    element.classList.remove('d-none'); // show briefly for capture

    const opt = {
      margin:       10,
      filename:     `Kartu_Peserta_${studentProfile.username}.pdf`,
      image:        { type: 'jpeg', quality: 0.98 },
      html2canvas:  { scale: 2 },
      jsPDF:        { unit: 'mm', format: 'a5', orientation: 'landscape' }
    };

    html2pdf().set(opt).from(element).save().then(() => {
      element.classList.add('d-none'); // hide back
      Swal.close();
    }).catch(err => {
      element.classList.add('d-none');
      Swal.fire('Gagal Cetak PDF', err.message || 'Terjadi kesalahan.', 'error');
    });
  }, 1000);
}

// -------------------------------------------------------------
// ACTIVE EXAM PENGGERAK
// -------------------------------------------------------------

async function mulaiUjianCBT() {
  const settings = await DB.getSettings();

  if (settings && settings.token_aktif) {
    const { value: inputToken } = await Swal.fire({
      title: 'Masukkan Token Ujian',
      input: 'text',
      inputLabel: 'Silakan minta token aktif kepada pengawas ujian.',
      inputPlaceholder: 'Ketik Token...',
      showCancelButton: true,
      confirmButtonText: 'Verifikasi & Mulai',
      cancelButtonText: 'Batal'
    });

    if (!inputToken) return;
    if (inputToken.toUpperCase() !== settings.token_ujian.toUpperCase()) {
      Swal.fire('Akses Ditolak', 'Token yang Anda masukkan salah atau sudah kadaluarsa.', 'error');
      return;
    }
  } else {
    const result = await Swal.fire({
      title: 'Mulai Ujian?',
      text: 'Apakah Anda yakin ingin memulai ujian seleksi ini sekarang? Waktu pengerjaan akan dihitung mundur secara otomatis.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#0d6efd',
      cancelButtonColor: '#6c757d',
      confirmButtonText: 'Ya, Mulai!',
      cancelButtonText: 'Batal'
    });

    if (!result.isConfirmed) return;
  }

  document.getElementById('loading-overlay').classList.remove('d-none');
  
  try {
    // 1. Find active Paket Soal
    const now = new Date();
    const allPaket = await DB.getPaketList();
    let activePaket = null;
    const studentJurusan = (studentProfile.jurusan || "").toLowerCase().trim();

    for (const p of allPaket) {
      if (!p.jadwal_mulai) continue;
      let start = new Date(p.jadwal_mulai);
      let end = p.jadwal_selesai ? new Date(p.jadwal_selesai) : new Date('2099-12-31');
      if (now >= start && now <= end) {
        let pJurusan = (p.jurusan || "").toLowerCase().trim();
        if (pJurusan === "" || pJurusan === "semua" || pJurusan === studentJurusan) {
          activePaket = p;
          break;
        }
      }
    }

    if (!activePaket) {
      throw new Error("Tidak ada paket ujian yang sedang aktif saat ini.");
    }

    // 2. Fetch questions for the active paket
    let questions = await DB.getSoalByPaket(activePaket.id);

    if (!questions || questions.length === 0) {
      throw new Error("Bank soal ujian untuk paket ini masih kosong. Hubungi panitia.");
    }
    
    // Acak soal jika diaktifkan di pengaturan
    if (settings && settings.acak_soal) {
      for (let i = questions.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [questions[i], questions[j]] = [questions[j], questions[i]];
      }
    }

    allQuestions = questions;
    totalSoalCount = questions.length;

    // 2. Fetch or create starting status
    if (studentProfile.status_ujian !== 'Sedang Ujian') {
      await DB.updateStatusUjian(studentProfile.id, 'Sedang Ujian');
      studentProfile.status_ujian = 'Sedang Ujian';
    }

    // 3. Restore answers from database if student refreshed
    const userAnswers = await DB.getJawabanList(studentProfile.id);
    
    savedAnswers = {};
    if (userAnswers && userAnswers.length > 0) {
      userAnswers.forEach(ans => {
        savedAnswers[ans.soal_id] = {
          jawaban: ans.jawaban,
          ragu_ragu: ans.ragu_ragu
        };
      });
    }

    // 4. Setup timer with anti-refresh preservation
    const durationMinutes = parseInt(document.getElementById('dash-duration').innerText);
    const savedEnd = localStorage.getItem(`CBT_TIMER_END_${studentProfile.id}`);
    
    if (savedEnd) {
      examTimerEndTimestamp = parseInt(savedEnd);
    } else {
      examTimerEndTimestamp = Date.now() + durationMinutes * 60 * 1000;
      localStorage.setItem(`CBT_TIMER_END_${studentProfile.id}`, examTimerEndTimestamp);
    }

    runTimer();

    // 5. Switch layouts
    document.getElementById('view-dashboard').classList.add('d-none');
    document.getElementById('view-exam').classList.remove('d-none');
    
    // Aktifkan mode ujian & layar penuh
    isExamActive = true;
    requestFullscreen();
    document.body.classList.add('exam-active');

    // Load first question
    currentIndex = 0;
    renderQuestion();
    renderQuestionNavGrid();

    document.getElementById('loading-overlay').classList.add('d-none');
  } catch (err) {
    document.getElementById('loading-overlay').classList.add('d-none');
    Swal.fire('Gagal Memulai Ujian', err.message || 'Terjadi kesalahan.', 'error');
  }
}

// Countdown timer loop
function runTimer() {
  if (timerInterval) clearInterval(timerInterval);

  const countdownText = document.getElementById('countdown-timer');
  const timerBox = document.getElementById('timer-box');

  timerInterval = setInterval(() => {
    const msRemaining = examTimerEndTimestamp - Date.now();
    
    if (msRemaining <= 0) {
      clearInterval(timerInterval);
      countdownText.innerText = "00:00:00";
      Swal.fire({
        title: 'Waktu Ujian Habis!',
        text: 'Waktu pengerjaan Anda telah selesai. Jawaban Anda akan dikirimkan otomatis oleh sistem.',
        icon: 'warning',
        allowOutsideClick: false,
        showConfirmButton: true,
        confirmButtonText: 'Kirim Jawaban'
      }).then(() => {
        submitUjianFinal();
      });
      return;
    }

    const totalSecs = Math.floor(msRemaining / 1000);
    const hours = Math.floor(totalSecs / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;

    const hStr = hours.toString().padStart(2, '0');
    const mStr = mins.toString().padStart(2, '0');
    const sStr = secs.toString().padStart(2, '0');

    countdownText.innerText = `${hStr}:${mStr}:${sStr}`;

    if (totalSecs < 300) {
      timerBox.classList.replace('timer-normal', 'timer-hud');
    } else {
      timerBox.classList.replace('timer-hud', 'timer-normal');
    }
  }, 1000);
}

// -------------------------------------------------------------
// EXAM LAYOUT & NAVIGATION RENDERERS
// -------------------------------------------------------------

function renderQuestion() {
  if (allQuestions.length === 0) return;

  const s = allQuestions[currentIndex];
  document.getElementById('exam-soal-index').innerText = `Soal ${currentIndex + 1} dari ${totalSoalCount}`;
  document.getElementById('exam-pertanyaan').innerText = `${s.nomor || (currentIndex + 1)}. ${s.pertanyaan}`;

  const imgEl = document.getElementById('exam-gambar');
  if (s.gambar) {
    imgEl.src = s.gambar;
    imgEl.classList.remove('d-none');
  } else {
    imgEl.src = "";
    imgEl.classList.add('d-none');
  }

  const isFlagged = savedAnswers[s.id] ? savedAnswers[s.id].ragu_ragu : false;
  document.getElementById('check-ragu').checked = isFlagged;

  const container = document.getElementById('exam-options-container');
  container.innerHTML = '';

  const activeAns = savedAnswers[s.id] ? savedAnswers[s.id].jawaban : null;
  const isBs = !s.opsi_c && !s.opsi_d;
  const optionList = [
    { key: 'A', label: s.opsi_a },
    { key: 'B', label: s.opsi_b }
  ];

  if (!isBs) {
    if (s.opsi_c) optionList.push({ key: 'C', label: s.opsi_c });
    if (s.opsi_d) optionList.push({ key: 'D', label: s.opsi_d });
  }

  optionList.forEach(opt => {
    const isSelected = activeAns === opt.key;
    const selectedClass = isSelected ? 'selected' : '';

    container.innerHTML += `
      <div class="option-item ${selectedClass}" onclick="selectOption('${opt.key}')">
        <span class="option-badge">${opt.key}</span>
        <span>${opt.label}</span>
      </div>
    `;
  });

  document.getElementById('btn-prev-soal').disabled = currentIndex === 0;
  
  if (currentIndex === totalSoalCount - 1) {
    document.getElementById('btn-next-soal').classList.add('d-none');
    document.getElementById('btn-submit-ujian').classList.remove('d-none');
  } else {
    document.getElementById('btn-next-soal').classList.remove('d-none');
    document.getElementById('btn-submit-ujian').classList.add('d-none');
  }
}

function renderQuestionNavGrid() {
  const grid = document.getElementById('exam-nav-grid');
  grid.innerHTML = '';

  allQuestions.forEach((s, idx) => {
    const ans = savedAnswers[s.id];
    let stateClass = "";

    if (idx === currentIndex) {
      stateClass = "active";
    } else if (ans && ans.ragu_ragu) {
      stateClass = "flagged";
    } else if (ans && ans.jawaban) {
      stateClass = "answered";
    }

    grid.innerHTML += `
      <button class="question-nav-btn ${stateClass}" onclick="selectQuestion(${idx})">
        ${s.nomor || (idx + 1)}
      </button>
    `;
  });
}

function selectQuestion(idx) {
  currentIndex = idx;
  renderQuestion();
  renderQuestionNavGrid();
}

function prevSoal() {
  if (currentIndex > 0) selectQuestion(currentIndex - 1);
}

function nextSoal() {
  if (currentIndex < totalSoalCount - 1) selectQuestion(currentIndex + 1);
}

// -------------------------------------------------------------
// ANSWERING MECHANICS
// -------------------------------------------------------------

function selectOption(optKey) {
  if (allQuestions.length === 0) return;

  const s = allQuestions[currentIndex];
  const ragu = document.getElementById('check-ragu').checked;

  if (!savedAnswers[s.id]) {
    savedAnswers[s.id] = {};
  }
  
  savedAnswers[s.id].jawaban = optKey;
  savedAnswers[s.id].ragu_ragu = ragu;

  renderQuestion();
  renderQuestionNavGrid();

  syncAnswerToDatabase(s.id, optKey, ragu);
}

function toggleRaguRagu(checkbox) {
  if (allQuestions.length === 0) return;

  const s = allQuestions[currentIndex];
  
  if (!savedAnswers[s.id]) {
    savedAnswers[s.id] = { jawaban: null };
  }

  savedAnswers[s.id].ragu_ragu = checkbox.checked;
  renderQuestionNavGrid();

  if (savedAnswers[s.id].jawaban) {
    syncAnswerToDatabase(s.id, savedAnswers[s.id].jawaban, checkbox.checked);
  }
}

async function syncAnswerToDatabase(soalId, option, isRagu) {
  const syncIcon = document.getElementById('sync-icon');
  const syncText = document.getElementById('sync-text');

  syncIcon.className = "spinner-border spinner-border-sm text-secondary";
  syncText.innerText = "Menyimpan jawaban...";

  try {
    const s = allQuestions.find(item => item.id === soalId);
    const isCorrect = s.jawaban_benar === option;

    await DB.syncJawaban(studentProfile.id, soalId, option, isCorrect, isRagu);

    syncIcon.className = "bi bi-cloud-check-fill text-success";
    syncText.innerText = "Jawaban disimpan otomatis";
  } catch (err) {
    console.error("Gagal sinkronisasi jawaban:", err);
    syncIcon.className = "bi bi-cloud-slash-fill text-danger";
    syncText.innerText = "Gagal tersinkron. Mencoba lagi...";
  }
}

// -------------------------------------------------------------
// EXAM FINAL SUBMISSIONS
// -------------------------------------------------------------

function confirmSelesaiUjian() {
  let unanswered = 0;
  allQuestions.forEach(s => {
    if (!savedAnswers[s.id] || !savedAnswers[s.id].jawaban) {
      unanswered++;
    }
  });

  let modalText = "Apakah Anda yakin ingin menyelesaikan ujian seleksi masuk ini?";
  if (unanswered > 0) {
    modalText = `PERHATIAN: Masih terdapat ${unanswered} soal yang belum Anda isi jawabannya! Apakah Anda yakin ingin menyelesaikan ujian sekarang?`;
  }

  Swal.fire({
    title: 'Selesaikan Ujian?',
    text: modalText,
    icon: unanswered > 0 ? 'warning' : 'question',
    showCancelButton: true,
    confirmButtonColor: '#198754',
    cancelButtonColor: '#6c757d',
    confirmButtonText: 'Ya, Selesai!',
    cancelButtonText: 'Periksa Lagi'
  }).then((res1) => {
    if (!res1.isConfirmed) return;

    Swal.fire({
      title: 'Konfirmasi Terakhir',
      text: 'Jawaban yang sudah dikirim tidak dapat diubah kembali. Kirim sekarang?',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#198754',
      cancelButtonColor: '#6c757d',
      confirmButtonText: 'Kirim Jawaban Akhir',
      cancelButtonText: 'Batal'
    }).then((res2) => {
      if (res2.isConfirmed) {
        submitUjianFinal();
      }
    });
  });
}

async function submitUjianFinal() {
  if (timerInterval) clearInterval(timerInterval);
  
  // Nonaktifkan mode ujian & layar penuh
  isExamActive = false;
  exitFullscreen();
  document.body.classList.remove('exam-active');

  document.getElementById('loading-overlay').classList.remove('d-none');
  document.querySelector('#loading-overlay h5').innerText = "Mengoreksi Jawaban & Mengkalkulasi Nilai...";

  try {
    const finalDbAnswers = await DB.getJawabanList(studentProfile.id);

    let correctCount = 0;
    let wrongCount = 0;

    allQuestions.forEach(s => {
      const userAns = finalDbAnswers ? finalDbAnswers.find(a => a.soal_id === s.id) : null;
      if (userAns && userAns.jawaban === s.jawaban_benar) {
        correctCount++;
      } else {
        wrongCount++;
      }
    });

    const finalScore = parseFloat(((correctCount / totalSoalCount) * 100).toFixed(2));
    const passStatus = finalScore >= passingGradeVal ? 'Lulus' : 'Tidak Lulus';

    const duration = parseInt(document.getElementById('dash-duration').innerText);
    const startStr = new Date(examTimerEndTimestamp - (duration * 60 * 1000)).toISOString();
    const endStr = new Date().toISOString();

    await DB.insertHasil(studentProfile.id, correctCount, wrongCount, finalScore, passStatus, startStr, endStr);
    await DB.updateStatusUjian(studentProfile.id, 'Sudah Ujian');

    localStorage.removeItem(`CBT_TIMER_END_${studentProfile.id}`);

    let textAlert = 'Nilai dan status kelulusan Anda berhasil dikirimkan.';
    if (!tampilkanNilaiVal) {
      textAlert = 'Jawaban berhasil dikirim. Nilai dirahasiakan oleh Admin.';
    }

    Swal.fire({
      icon: 'success',
      title: 'Ujian Selesai!',
      text: textAlert,
      confirmButtonText: 'Kembali Ke Beranda'
    }).then(() => {
      window.location.reload();
    });

  } catch (err) {
    document.getElementById('loading-overlay').classList.add('d-none');
    Swal.fire('Koreksi Gagal', err.message || 'Terjadi kesalahan sistem saat mengirim jawaban.', 'error');
  }
}

// Bind methods
window.mulaiUjianCBT = mulaiUjianCBT;
window.cetakKartuPesertaPDF = cetakKartuPesertaPDF;
window.selectQuestion = selectQuestion;
window.prevSoal = prevSoal;
window.nextSoal = nextSoal;
window.selectOption = selectOption;
window.toggleRaguRagu = toggleRaguRagu;
window.confirmSelesaiUjian = confirmSelesaiUjian;

// -------------------------------------------------------------
// ANTI-CHEAT MECHANICS
// -------------------------------------------------------------
let isExamActive = false;
let violationCount = 0;

function initAntiCheat() {
  // Cegah klik kanan
  document.addEventListener('contextmenu', e => {
    if (isExamActive) e.preventDefault();
  });
  
  // Cegah copy paste
  ['copy', 'cut', 'paste', 'selectstart'].forEach(evt => {
    document.addEventListener(evt, e => {
      if (isExamActive) e.preventDefault();
    });
  });

  // Cegah shortcut F12, Ctrl+Shift+I, Ctrl+U, dll (opsional tapi disarankan)
  document.addEventListener('keydown', e => {
    if (isExamActive) {
      if (
        e.key === 'F12' || 
        (e.ctrlKey && e.shiftKey && (e.key === 'I' || e.key === 'J' || e.key === 'C')) || 
        (e.ctrlKey && (e.key === 'U' || e.key === 'P' || e.key === 'S'))
      ) {
        e.preventDefault();
      }
    }
  });

  // Deteksi pindah tab
  document.addEventListener('visibilitychange', () => {
    if (isExamActive && document.visibilityState === 'hidden') {
      violationCount++;
      
      // Update DB
      if (studentProfile && studentProfile.id) {
        DB.incrementPelanggaran(studentProfile.id).catch(e => console.error("Gagal catat pelanggaran:", e));
      }

      Swal.fire({
        icon: 'warning',
        title: 'Pelanggaran Ujian!',
        text: 'Anda terdeteksi berpindah tab atau aplikasi. Aktivitas ini dicatat oleh sistem keamanan. (' + violationCount + ' kali pelanggaran)',
        confirmButtonText: 'Saya Mengerti',
        allowOutsideClick: false
      });
    }
  });
}

function requestFullscreen() {
  const elem = document.documentElement;
  if (elem.requestFullscreen) {
    elem.requestFullscreen().catch(()=>{});
  } else if (elem.webkitRequestFullscreen) { /* Safari */
    elem.webkitRequestFullscreen().catch(()=>{});
  } else if (elem.msRequestFullscreen) { /* IE11 */
    elem.msRequestFullscreen().catch(()=>{});
  }
}

function exitFullscreen() {
  if (!document.fullscreenElement && !document.webkitFullscreenElement) return;
  if (document.exitFullscreen) {
    document.exitFullscreen().catch(()=>{});
  } else if (document.webkitExitFullscreen) { /* Safari */
    document.webkitExitFullscreen().catch(()=>{});
  } else if (document.msExitFullscreen) { /* IE11 */
    document.msExitFullscreen().catch(()=>{});
  }
}

// Inisialisasi listener keamanan
document.addEventListener("DOMContentLoaded", () => {
  initAntiCheat();
});
