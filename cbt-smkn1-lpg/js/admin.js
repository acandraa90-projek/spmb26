// Admin Panel Controller

let setupModalInstance = null;
let importModalInstance = null;
let pesertaFormModalInstance = null;
let soalFormModalInstance = null;

let currentAdminUser = null;
let allPeserta = [];
let allSoal = [];
let allHasil = [];
let allPaket = [];
let activePaketId = null;
let examSettings = {};

let activeTab = 'dashboard';
let importMode = 'peserta'; // 'peserta' or 'soal'
let importedDataCache = []; // stores parsed rows for Excel import preview

// Chart instances
let scoreDistChart = null;
let passRateChart = null;

document.addEventListener("DOMContentLoaded", async () => {
  // Initialize Modals
  setupModalInstance = new bootstrap.Modal(document.getElementById('setupModal'));
  importModalInstance = new bootstrap.Modal(document.getElementById('importModal'));
  pesertaFormModalInstance = new bootstrap.Modal(document.getElementById('pesertaFormModal'));
  soalFormModalInstance = new bootstrap.Modal(document.getElementById('soalFormModal'));
  paketFormModalInstance = new bootstrap.Modal(document.getElementById('paketFormModal'));

  // Form Handlers
  document.getElementById('form-setup-supabase').addEventListener('submit', handleSupabaseSetup);
  document.getElementById('form-update-supabase').addEventListener('submit', handleSupabaseUpdate);
  document.getElementById('form-settings-exam').addEventListener('submit', handleSettingsUpdate);
  document.getElementById('form-peserta-crud').addEventListener('submit', handlePesertaCrudSubmit);
  document.getElementById('form-soal-crud').addEventListener('submit', handleSoalCrudSubmit);
  document.getElementById('form-paket-crud').addEventListener('submit', handlePaketCrudSubmit);
  document.getElementById('crud-soal-gambar').addEventListener('change', handleImageUpload);

  // Check URL parameters for explicit setup request
  const urlParams = new URLSearchParams(window.location.search);
  const forceSetup = urlParams.get('setup');

  if (forceSetup === 'true') {
    // Show credentials modal
    if (window.CBT_CONFIG.url) document.getElementById('setup-url').value = window.CBT_CONFIG.url;
    if (window.CBT_CONFIG.key) document.getElementById('setup-key').value = window.CBT_CONFIG.key;
    setupModalInstance.show();
    return;
  }

  // Authenticate Admin Session (supports local mock and supabase auth)
  currentAdminUser = await DB.checkSession('admin');
  if (!currentAdminUser) return;

  document.getElementById('admin-display-name').innerText = currentAdminUser.email;

  // Initial Data Load
  await refreshAllData();
});

// Refresh all database cache
async function refreshAllData() {
  await Promise.all([
    loadDashboardStats(),
    loadPeserta(),
    loadPaket(),
    loadHasil(),
    loadSettings()
  ]);
}

// Tab switcher
function switchTab(tabId) {
  activeTab = tabId;
  const sections = ['dashboard', 'peserta', 'soal', 'nilai', 'pengaturan'];
  
  sections.forEach(sec => {
    const el = document.getElementById(`sec-${sec}`);
    if (sec === tabId) {
      el.classList.remove('d-none');
    } else {
      el.classList.add('d-none');
    }
  });

  // Sidebar link highlight
  const links = document.querySelectorAll('.admin-nav-link');
  links.forEach(link => {
    if (link.getAttribute('onclick').includes(tabId)) {
      link.classList.add('active');
    } else {
      link.classList.remove('active');
    }
  });

  if (tabId === 'dashboard') {
    loadDashboardStats();
  }
}

// -------------------------------------------------------------
// CONNECTION SETUPS
// -------------------------------------------------------------

function handleSupabaseSetup(e) {
  e.preventDefault();
  const url = document.getElementById('setup-url').value.trim();
  const key = document.getElementById('setup-key').value.trim();

  localStorage.setItem('CBT_SUPABASE_URL', url);
  localStorage.setItem('CBT_SUPABASE_ANON_KEY', key);

  Swal.fire({
    icon: 'success',
    title: 'Koneksi Disimpan',
    text: 'Menghubungkan ulang...',
    timer: 1500,
    showConfirmButton: false
  }).then(() => {
    window.location.href = 'login.html';
  });
}

function handleSupabaseUpdate(e) {
  e.preventDefault();
  const url = document.getElementById('settings-supabase-url').value.trim();
  const key = document.getElementById('settings-supabase-key').value.trim();

  localStorage.setItem('CBT_SUPABASE_URL', url);
  localStorage.setItem('CBT_SUPABASE_ANON_KEY', key);

  Swal.fire('Koneksi Diperbarui', 'Sistem akan dimuat ulang.', 'success').then(() => {
    window.location.reload();
  });
}

// Load settings from DB Adapter
async function loadSettings() {
  document.getElementById('settings-supabase-url').value = window.CBT_CONFIG.url || "";
  document.getElementById('settings-supabase-key').value = window.CBT_CONFIG.key || "";

  try {
    const data = await DB.getSettings();
    if (data) {
      document.getElementById('settings-exam-duration').value = data.durasi_menit;
      document.getElementById('settings-exam-passing').value = data.passing_grade;
      if (data.tampilkan_nilai !== undefined) {
        document.getElementById('settings-exam-show-score').checked = data.tampilkan_nilai;
      }
      if (data.token_ujian !== undefined) {
        document.getElementById('settings-exam-token').value = data.token_ujian;
      } else {
        document.getElementById('settings-exam-token').value = "CBT123";
      }
      if (data.token_aktif !== undefined) {
        document.getElementById('settings-exam-use-token').checked = data.token_aktif;
      }
      if (data.acak_soal !== undefined) {
        document.getElementById('settings-exam-randomize').checked = data.acak_soal;
      }
    }
  } catch (err) {
    console.error("Gagal memuat pengaturan:", err);
  }
}

async function handleSettingsUpdate(e) {
  e.preventDefault();
  const duration = parseInt(document.getElementById('settings-exam-duration').value);
  const passing = parseFloat(document.getElementById('settings-exam-passing').value);
  const showScore = document.getElementById('settings-exam-show-score').checked;
  const token = document.getElementById('settings-exam-token').value;
  const useToken = document.getElementById('settings-exam-use-token').checked;
  const randomize = document.getElementById('settings-exam-randomize').checked;

  try {
    await DB.saveSettings(duration, passing, showScore, token, useToken, randomize);
    Swal.fire('Berhasil', 'Pengaturan Ujian disimpan.', 'success');
    await loadSettings();
  } catch (err) {
    Swal.fire('Gagal Menyimpan', err.message || 'Terjadi kesalahan.', 'error');
  }
}

function generateNewToken() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let token = '';
  for (let i = 0; i < 6; i++) {
    token += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  document.getElementById('settings-exam-token').value = token;
}

// -------------------------------------------------------------
// DASHBOARD STATISTICS & CHARTS
// -------------------------------------------------------------

async function loadDashboardStats() {
  try {
    const peserta = await DB.getPesertaList();
    const hasilList = await DB.getHasilList();

    const totalPeserta = peserta.length;
    const sudahUjian = peserta.filter(p => p.status_ujian === 'Sudah Ujian').length;
    const sedangUjian = peserta.filter(p => p.status_ujian === 'Sedang Ujian').length;
    const belumUjian = totalPeserta - sudahUjian - sedangUjian;

    let maxVal = 0;
    let avgVal = 0;
    let lulusCount = 0;
    let tidakLulusCount = 0;
    const bins = [0, 0, 0, 0, 0]; // 0-20, 21-40, 41-60, 61-80, 81-100

    if (hasilList && hasilList.length > 0) {
      let sum = 0;
      hasilList.forEach(h => {
        const val = parseFloat(h.nilai);
        sum += val;
        if (val > maxVal) maxVal = val;
        
        if (h.status_kelulusan === 'Lulus') lulusCount++;
        else tidakLulusCount++;

        if (val <= 20) bins[0]++;
        else if (val <= 40) bins[1]++;
        else if (val <= 60) bins[2]++;
        else if (val <= 80) bins[3]++;
        else bins[4]++;
      });
      avgVal = (sum / hasilList.length).toFixed(2);
    }

    document.getElementById('stat-total-peserta').innerText = totalPeserta;
    document.getElementById('stat-sudah-ujian').innerText = sudahUjian;
    document.getElementById('stat-belum-ujian').innerText = belumUjian;
    document.getElementById('stat-nilai-tertinggi').innerText = maxVal.toFixed(1);
    document.getElementById('stat-nilai-rata').innerText = avgVal;
    document.getElementById('stat-lulus-count').innerText = lulusCount;
    document.getElementById('stat-tidak-lulus-count').innerText = tidakLulusCount;

    renderCharts(bins, lulusCount, tidakLulusCount);
  } catch (err) {
    console.error("Gagal memuat dashboard stats:", err);
  }
}

function renderCharts(distributionData, lulus, tidakLulus) {
  const ctx1 = document.getElementById('scoreDistributionChart').getContext('2d');
  const ctx2 = document.getElementById('passingRateChart').getContext('2d');

  if (scoreDistChart) scoreDistChart.destroy();
  if (passRateChart) passRateChart.destroy();

  scoreDistChart = new Chart(ctx1, {
    type: 'bar',
    data: {
      labels: ['0 - 20', '21 - 40', '41 - 60', '61 - 80', '81 - 100'],
      datasets: [{
        label: 'Jumlah Peserta',
        data: distributionData,
        backgroundColor: 'rgba(13, 110, 253, 0.7)',
        borderColor: '#0d6efd',
        borderWidth: 1,
        borderRadius: 5
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: {
          beginAtZero: true,
          ticks: { stepSize: 1 }
        }
      }
    }
  });

  passRateChart = new Chart(ctx2, {
    type: 'doughnut',
    data: {
      labels: ['Lulus', 'Tidak Lulus'],
      datasets: [{
        data: [lulus, tidakLulus],
        backgroundColor: ['#198754', '#dc3545'],
        borderWidth: 1
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom' }
      }
    }
  });
}

// -------------------------------------------------------------
// CRUD: DATA PESERTA
// -------------------------------------------------------------

async function loadPeserta() {
  try {
    allPeserta = await DB.getPesertaList();
    
    // Populate Jurusan Dropdown
    const jurusanSet = new Set();
    allPeserta.forEach(p => {
      if (p.jurusan) jurusanSet.add(p.jurusan.toUpperCase());
    });
    const filterJurusan = document.getElementById('filter-jurusan-peserta');
    const currentVal = filterJurusan.value;
    filterJurusan.innerHTML = '<option value="">Semua Jurusan</option>';
    Array.from(jurusanSet).sort().forEach(j => {
      filterJurusan.innerHTML += `<option value="${j}">${j}</option>`;
    });
    filterJurusan.value = currentVal; // Restore selection if any
    
    renderPesertaTable(allPeserta);
  } catch (err) {
    console.error("Gagal memuat peserta:", err);
  }
}

function renderPesertaTable(list) {
  const tbody = document.getElementById('table-peserta-body');
  tbody.innerHTML = '';

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted py-4">Data peserta kosong atau tidak ditemukan.</td></tr>`;
    return;
  }

  // Sort list by Jurusan first, then Name
  const sortedList = [...list].sort((a, b) => {
    const jA = (a.jurusan || 'Tanpa Jurusan').toUpperCase();
    const jB = (b.jurusan || 'Tanpa Jurusan').toUpperCase();
    if (jA < jB) return -1;
    if (jA > jB) return 1;
    return a.nama_lengkap.localeCompare(b.nama_lengkap);
  });

  let currentJurusan = null;

  sortedList.forEach(p => {
    let statusClass = "bg-secondary";
    if (p.status_ujian === 'Sedang Ujian') statusClass = "bg-warning text-dark";
    if (p.status_ujian === 'Sudah Ujian') statusClass = "bg-success";
    
    const pJurusan = (p.jurusan || 'Tanpa Jurusan').toUpperCase();

    // Group Header Row
    if (currentJurusan !== pJurusan) {
      tbody.innerHTML += `
        <tr class="table-light">
          <td colspan="9" class="fw-bold text-primary py-2" style="background-color: #f8f9fa;">
            <i class="bi bi-bookmark-fill me-2"></i>JURUSAN: ${pJurusan}
          </td>
        </tr>
      `;
      currentJurusan = pJurusan;
    }

    tbody.innerHTML += `
      <tr>
        <td><strong>${p.username}</strong></td>
        <td>${p.nama_lengkap}</td>
        <td>${p.jurusan || '-'}</td>
        <td>${p.kelas || '-'}</td>
        <td>${p.ruang || '-'}</td>
        <td>${p.sesi || '-'}</td>
        <td><span class="badge ${statusClass}">${p.status_ujian}</span></td>
        <td class="text-center">
          ${p.pelanggaran > 0 ? `<span class="badge bg-danger">${p.pelanggaran} Kali</span>` : `<span class="badge bg-success">Aman</span>`}
        </td>
        <td class="text-center">
          <div class="dropdown">
            <button class="btn btn-outline-secondary btn-sm dropdown-toggle" type="button" data-bs-toggle="dropdown" aria-expanded="false" data-bs-boundary="window">
              Aksi
            </button>
            <ul class="dropdown-menu dropdown-menu-end shadow-sm">
              <li><a class="dropdown-item" href="#" onclick="editPeserta('${p.id}')"><i class="bi bi-pencil me-2 text-primary"></i> Edit Profile</a></li>
              <li><a class="dropdown-item" href="#" onclick="togglePesertaLock('${p.id}', ${!p.is_locked})"><i class="bi bi-${p.is_locked ? 'unlock-fill text-success' : 'lock-fill text-warning'} me-2"></i> ${p.is_locked ? 'Buka Kunci' : 'Kunci Akses (Lock)'}</a></li>
              <li><hr class="dropdown-divider"></li>
              <li><a class="dropdown-item text-warning" href="#" onclick="resetPesertaSesi('${p.id}', '${p.nama_lengkap}')"><i class="bi bi-arrow-counterclockwise me-2"></i> Reset Sesi Ujian</a></li>
              <li><a class="dropdown-item text-primary" href="#" onclick="paksaSelesaiUjian('${p.id}', '${p.nama_lengkap}')"><i class="bi bi-check2-all me-2"></i> Paksa Selesai</a></li>
              <li><hr class="dropdown-divider"></li>
              <li><a class="dropdown-item text-danger" href="#" onclick="deletePeserta('${p.id}', '${p.nama_lengkap}')"><i class="bi bi-trash me-2"></i> Hapus Peserta</a></li>
            </ul>
          </div>
        </td>
      </tr>
    `;
  });
}

function filterPesertaList() {
  const q = document.getElementById('search-peserta').value.toLowerCase().trim();
  const jurusan = document.getElementById('filter-jurusan-peserta').value.toUpperCase();
  const sesi = document.getElementById('filter-sesi-peserta').value;
  const status = document.getElementById('filter-status-peserta').value;

  const filtered = allPeserta.filter(p => {
    const matchesSearch = p.nama_lengkap.toLowerCase().includes(q) || 
                          p.username.toLowerCase().includes(q) || 
                          (p.jurusan && p.jurusan.toLowerCase().includes(q)) || 
                          (p.kelas && p.kelas.toLowerCase().includes(q));
    
    const pJurusan = (p.jurusan || '').toUpperCase();
    const matchesJurusan = !jurusan || pJurusan === jurusan;
    
    const matchesSesi = !sesi || p.sesi === sesi;
    const matchesStatus = !status || p.status_ujian === status;

    return matchesSearch && matchesJurusan && matchesSesi && matchesStatus;
  });

  renderPesertaTable(filtered);
}

function openPesertaForm() {
  document.getElementById('pesertaFormTitle').innerText = "Tambah Peserta Baru";
  document.getElementById('form-peserta-crud').reset();
  document.getElementById('peserta-id').value = "";
  
  document.getElementById('crud-peserta-pass').required = true;
  document.getElementById('crud-peserta-pass-help').classList.add('d-none');
  
  pesertaFormModalInstance.show();
}

function editPeserta(id) {
  const p = allPeserta.find(item => item.id === id);
  if (!p) return;

  document.getElementById('pesertaFormTitle').innerText = "Edit Data Peserta";
  document.getElementById('peserta-id').value = p.id;
  document.getElementById('crud-peserta-username').value = p.username;
  document.getElementById('crud-peserta-nama').value = p.nama_lengkap;
  document.getElementById('crud-peserta-jurusan').value = p.jurusan || "";
  document.getElementById('crud-peserta-kelas').value = p.kelas || "";
  document.getElementById('crud-peserta-ruang').value = p.ruang || "";
  document.getElementById('crud-peserta-sesi').value = p.sesi || "";

  document.getElementById('crud-peserta-pass').required = false;
  document.getElementById('crud-peserta-pass').value = "";
  document.getElementById('crud-peserta-pass-help').classList.remove('d-none');

  pesertaFormModalInstance.show();
}

async function handlePesertaCrudSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('peserta-id').value;
  const user = document.getElementById('crud-peserta-username').value.trim();
  const nama = document.getElementById('crud-peserta-nama').value.trim();
  const jurusan = document.getElementById('crud-peserta-jurusan').value.trim();
  const kelas = document.getElementById('crud-peserta-kelas').value.trim();
  const ruang = document.getElementById('crud-peserta-ruang').value.trim();
  const sesi = document.getElementById('crud-peserta-sesi').value.trim();
  const pass = document.getElementById('crud-peserta-pass').value;

  const submitBtn = document.getElementById('btn-save-peserta-crud');
  submitBtn.disabled = true;

  try {
    if (id) {
      // Edit mode
      const payload = {
        username: user,
        nama_lengkap: nama,
        jurusan: jurusan,
        kelas: kelas,
        ruang: ruang,
        sesi: sesi
      };
      await DB.editPesertaProfile(id, payload, pass);
      Swal.fire('Berhasil', 'Data Peserta berhasil diperbarui.', 'success');
    } else {
      // Add mode
      await DB.registerPeserta(user, pass, nama, jurusan, kelas, ruang, sesi);
      Swal.fire('Berhasil', 'Peserta baru berhasil ditambahkan.', 'success');
    }

    pesertaFormModalInstance.hide();
    await loadPeserta();
    await loadDashboardStats();
  } catch (err) {
    Swal.fire('Gagal Menyimpan', err.message || 'Terjadi kesalahan.', 'error');
  } finally {
    submitBtn.disabled = false;
  }
}

async function deletePeserta(id, name) {
  const result = await Swal.fire({
    title: 'Hapus Peserta?',
    text: `Anda akan menghapus "${name}". Tindakan ini juga akan menghapus hasil ujian & riwayat pengerjaannya secara permanen.`,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#dc3545',
    cancelButtonColor: '#6c757d',
    confirmButtonText: 'Ya, Hapus!',
    cancelButtonText: 'Batal'
  });

  if (result.isConfirmed) {
    Swal.fire({
      title: 'Menghapus data...',
      allowOutsideClick: false,
      didOpen: () => { Swal.showLoading(); }
    });

    try {
      await DB.deletePeserta(id);
      Swal.fire('Dihapus!', 'Data Peserta telah berhasil dihapus.', 'success');
      await loadPeserta();
      await loadHasil();
      await loadDashboardStats();
    } catch (err) {
      Swal.fire('Gagal Menghapus', err.message || 'Terjadi kesalahan.', 'error');
    }
  }
}

async function deleteAllPeserta() {
  if (allPeserta.length === 0) {
    Swal.fire('Info', 'Data peserta sudah kosong.', 'info');
    return;
  }

  const result = await Swal.fire({
    title: 'Kosongkan Semua Data?',
    text: `PERINGATAN: Anda akan menghapus seluruh data peserta (${allPeserta.length} orang) beserta hasil ujian dan jawaban mereka secara permanen. Tindakan ini tidak dapat dibatalkan!`,
    icon: 'error',
    showCancelButton: true,
    confirmButtonColor: '#dc3545',
    cancelButtonColor: '#6c757d',
    confirmButtonText: 'Ya, Kosongkan Semua!',
    cancelButtonText: 'Batal'
  });

  if (result.isConfirmed) {
    Swal.fire({
      title: 'Menghapus data...',
      html: 'Proses ini mungkin memakan waktu beberapa saat.',
      allowOutsideClick: false,
      didOpen: () => { Swal.showLoading(); }
    });

    try {
      if (DB.isLocal()) {
        localStorage.removeItem('CBT_LOCAL_PESERTA');
        localStorage.removeItem('CBT_LOCAL_HASIL');
        localStorage.removeItem('CBT_LOCAL_JAWABAN');
      } else {
        // Since there's no bulk delete RPC, loop through all participants
        for (const p of allPeserta) {
          await DB.deletePeserta(p.id);
        }
      }
      
      Swal.fire('Dihapus!', 'Seluruh data peserta telah berhasil dikosongkan.', 'success');
      await loadPeserta();
      await loadHasil();
      await loadDashboardStats();
    } catch (err) {
      Swal.fire('Gagal Menghapus', err.message || 'Terjadi kesalahan saat menghapus data.', 'error');
    }
  }
}

async function togglePesertaLock(id, isLocked) {
  const p = allPeserta.find(item => item.id === id);
  const actionText = isLocked ? 'Memblokir' : 'Membuka Blokir';
  const result = await Swal.fire({
    title: `${actionText} Peserta?`,
    text: `Anda akan ${isLocked ? 'mengunci (blokir)' : 'membuka kunci'} akses ujian untuk "${p.nama_lengkap}".`,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: isLocked ? '#ffc107' : '#198754',
    cancelButtonColor: '#6c757d',
    confirmButtonText: `Ya, ${isLocked ? 'Kunci!' : 'Buka Kunci!'}`,
    cancelButtonText: 'Batal'
  });

  if (result.isConfirmed) {
    try {
      await DB.toggleLockPeserta(id, isLocked);
      Swal.fire('Berhasil!', `Akses ujian berhasil di${isLocked ? 'kunci' : 'buka'}.`, 'success');
      await loadPeserta();
    } catch (err) {
      Swal.fire('Gagal Mengubah Status', err.message || 'Terjadi kesalahan.', 'error');
    }
  }
}

async function resetPesertaSesi(id, name) {
  const result = await Swal.fire({
    title: 'Reset Sesi Ujian?',
    text: `Anda akan menghapus seluruh jawaban dan nilai milik "${name}" dan mengembalikan statusnya ke "Belum Ujian".`,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#ffc107',
    cancelButtonColor: '#6c757d',
    confirmButtonText: 'Ya, Reset Sesi!',
    cancelButtonText: 'Batal'
  });

  if (result.isConfirmed) {
    Swal.fire({ title: 'Mereset...', didOpen: () => { Swal.showLoading(); } });
    try {
      await DB.resetPesertaSesi(id);
      Swal.fire('Berhasil', 'Sesi ujian berhasil direset.', 'success');
      await loadPeserta();
      await loadHasil();
      await loadDashboardStats();
    } catch (err) {
      Swal.fire('Gagal Reset', err.message || 'Terjadi kesalahan.', 'error');
    }
  }
}

async function paksaSelesaiUjian(id, name) {
  const result = await Swal.fire({
    title: 'Paksa Selesai Ujian?',
    text: `Ujian "${name}" akan langsung diakhiri. Nilai akan dihitung berdasarkan jawaban yang sudah tersimpan.`,
    icon: 'question',
    showCancelButton: true,
    confirmButtonColor: '#0d6efd',
    cancelButtonColor: '#6c757d',
    confirmButtonText: 'Ya, Selesaikan!',
    cancelButtonText: 'Batal'
  });

  if (result.isConfirmed) {
    Swal.fire({ title: 'Mengkalkulasi...', didOpen: () => { Swal.showLoading(); } });
    try {
      // Logic for force submit: we calculate the score on admin side and insert it to hasil
      const p = allPeserta.find(item => item.id === id);
      if (p.status_ujian === 'Sudah Ujian') throw new Error("Peserta ini sudah menyelesaikan ujian.");

      let activePaket = null;
      const studentJurusan = (p.jurusan || "").toLowerCase().trim();
      for (const pk of allPaket) {
        let pkJurusan = (pk.jurusan || "").toLowerCase().trim();
        if (pkJurusan === "" || pkJurusan === "semua" || pkJurusan === studentJurusan) {
           activePaket = pk;
           break;
        }
      }
      if (!activePaket) throw new Error("Tidak ada paket soal yang sesuai dengan jurusan peserta ini.");

      const questions = await DB.getSoalByPaket(activePaket.id);
      const answers = await DB.getJawabanList(id);
      
      let correct = 0;
      let wrong = 0;
      
      questions.forEach(s => {
        const userAns = answers ? answers.find(a => a.soal_id === s.id) : null;
        if (userAns && userAns.jawaban === s.jawaban_benar) {
          correct++;
        } else {
          wrong++;
        }
      });
      
      const score = parseFloat(((correct / questions.length) * 100).toFixed(2));
      const settings = await DB.getSettings();
      const passing = settings ? settings.passing_grade : 60;
      const status = score >= passing ? 'Lulus' : 'Tidak Lulus';
      
      await DB.insertHasil(id, correct, wrong, score, status, new Date().toISOString(), new Date().toISOString());
      await DB.updateStatusUjian(id, 'Sudah Ujian');
      
      Swal.fire('Berhasil', 'Ujian berhasil diselesaikan secara paksa.', 'success');
      await loadPeserta();
      await loadHasil();
      await loadDashboardStats();
    } catch (err) {
      Swal.fire('Gagal Memaksa Selesai', err.message || 'Terjadi kesalahan.', 'error');
    }
  }
}

function exportPesertaData() {
  if (allPeserta.length === 0) {
    Swal.fire('Ekspor Kosong', 'Tidak ada data peserta untuk diekspor.', 'warning');
    return;
  }

  const map = {
    username: 'Username',
    nama_lengkap: 'Nama Lengkap',
    jurusan: 'Jurusan',
    kelas: 'Kelas',
    ruang: 'Ruang',
    sesi: 'Sesi',
    status_ujian: 'Status Ujian'
  };

  ExcelHelpers.exportJSONToExcel(allPeserta, map, "Daftar_Peserta_CBT_PPDB", "Peserta");
}

// -------------------------------------------------------------
// CRUD: DATA PAKET SOAL & SOAL
// -------------------------------------------------------------

async function loadPaket() {
  try {
    allPaket = await DB.getPaketList();
    renderPaketList(allPaket);
    
    if (allPaket.length > 0 && !activePaketId) {
      selectPaket(allPaket[0].id);
    } else if (activePaketId) {
      const exists = allPaket.find(p => p.id === activePaketId);
      if (exists) selectPaket(activePaketId);
      else {
        activePaketId = null;
        document.getElementById('paket-detail-container').classList.add('d-none');
        document.getElementById('paket-empty-state').classList.remove('d-none');
      }
    } else {
      document.getElementById('paket-detail-container').classList.add('d-none');
      document.getElementById('paket-empty-state').classList.remove('d-none');
    }
  } catch (err) {
    console.error("Gagal memuat paket:", err);
  }
}

function renderPaketList(list) {
  const container = document.getElementById('paket-list-container');
  container.innerHTML = '';

  if (list.length === 0) {
    container.innerHTML = `<div class="text-center py-4 text-muted">Belum ada paket soal.</div>`;
    return;
  }

  list.forEach(p => {
    const isActive = p.id === activePaketId ? 'active' : '';
    const jurusanBadge = p.jurusan && p.jurusan.toLowerCase() !== 'semua' ? `<span class="badge bg-info text-dark ms-2">${p.jurusan}</span>` : `<span class="badge bg-secondary ms-2">Semua Jurusan</span>`;
    container.innerHTML += `
      <a href="#" class="list-group-item list-group-item-action ${isActive}" onclick="selectPaket('${p.id}'); return false;">
        <h6 class="mb-1 fw-bold">${p.nama_paket} ${jurusanBadge}</h6>
        <small class="mb-0 d-block"><i class="bi bi-calendar-event"></i> ${p.jadwal_mulai ? new Date(p.jadwal_mulai).toLocaleString() : 'Belum diatur'}</small>
      </a>
    `;
  });
}

function openPaketForm() {
  document.getElementById('paketFormTitle').innerText = "Buat Paket Soal Baru";
  document.getElementById('form-paket-crud').reset();
  document.getElementById('paket-id').value = "";
  document.getElementById('crud-paket-jurusan').value = "";
  paketFormModalInstance.show();
}

function editPaket() {
  if (!activePaketId) return;
  const p = allPaket.find(item => item.id === activePaketId);
  if (!p) return;

  document.getElementById('paketFormTitle').innerText = "Edit Paket Soal";
  document.getElementById('paket-id').value = p.id;
  document.getElementById('crud-paket-nama').value = p.nama_paket;
  document.getElementById('crud-paket-jurusan').value = p.jurusan || "";
  
  if (p.jadwal_mulai) {
    document.getElementById('crud-paket-mulai').value = p.jadwal_mulai.substring(0, 16);
  } else {
    document.getElementById('crud-paket-mulai').value = "";
  }
  
  if (p.jadwal_selesai) {
    document.getElementById('crud-paket-selesai').value = p.jadwal_selesai.substring(0, 16);
  } else {
    document.getElementById('crud-paket-selesai').value = "";
  }

  paketFormModalInstance.show();
}

async function handlePaketCrudSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('paket-id').value;
  const nama = document.getElementById('crud-paket-nama').value.trim();
  const jurusan = document.getElementById('crud-paket-jurusan').value.trim();
  const start = document.getElementById('crud-paket-mulai').value;
  const end = document.getElementById('crud-paket-selesai').value;

  const payload = {
    nama_paket: nama,
    jurusan: jurusan || null,
    jadwal_mulai: start ? new Date(start).toISOString() : null,
    jadwal_selesai: end ? new Date(end).toISOString() : null
  };

  const btn = document.getElementById('btn-save-paket');
  btn.disabled = true;

  try {
    const res = await DB.savePaket(id, payload);
    Swal.fire('Berhasil', 'Paket soal berhasil disimpan.', 'success');
    paketFormModalInstance.hide();
    
    if (!id && res && res.id) activePaketId = res.id;
    
    await loadPaket();
  } catch (err) {
    Swal.fire('Gagal Menyimpan', err.message || 'Terjadi kesalahan.', 'error');
  } finally {
    btn.disabled = false;
  }
}

async function deletePaket() {
  if (!activePaketId) return;
  const p = allPaket.find(item => item.id === activePaketId);

  const result = await Swal.fire({
    title: 'Hapus Paket Soal?',
    text: `Anda akan menghapus paket "${p.nama_paket}". Semua pertanyaan di dalamnya akan ikut terhapus.`,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#dc3545',
    cancelButtonColor: '#6c757d',
    confirmButtonText: 'Ya, Hapus Paket!',
    cancelButtonText: 'Batal'
  });

  if (result.isConfirmed) {
    try {
      await DB.deletePaket(activePaketId);
      Swal.fire('Dihapus!', 'Paket Soal telah berhasil dihapus.', 'success');
      activePaketId = null;
      await loadPaket();
    } catch (err) {
      Swal.fire('Gagal Menghapus', err.message || 'Terjadi kesalahan.', 'error');
    }
  }
}

async function selectPaket(id) {
  activePaketId = id;
  const p = allPaket.find(item => item.id === activePaketId);
  if (!p) return;

  renderPaketList(allPaket); // re-render to update active class

  document.getElementById('paket-detail-container').classList.remove('d-none');
  document.getElementById('paket-empty-state').classList.add('d-none');
  
  document.getElementById('active-paket-title').innerText = p.nama_paket;
  
  let jadwalStr = 'Jadwal belum diatur (Peserta tidak bisa mengakses)';
  if (p.jadwal_mulai && p.jadwal_selesai) {
    jadwalStr = `${new Date(p.jadwal_mulai).toLocaleString()} s/d ${new Date(p.jadwal_selesai).toLocaleString()}`;
  } else if (p.jadwal_mulai) {
    jadwalStr = `Mulai dari ${new Date(p.jadwal_mulai).toLocaleString()}`;
  } else if (p.jadwal_selesai) {
    jadwalStr = `Berakhir pada ${new Date(p.jadwal_selesai).toLocaleString()}`;
  }
  document.getElementById('active-paket-jadwal').innerHTML = `<i class="bi bi-clock"></i> ${jadwalStr}`;

  await loadSoal();
}

async function loadSoal() {
  if (!activePaketId) return;
  try {
    allSoal = await DB.getSoalByPaket(activePaketId);
    renderSoalList(allSoal);
  } catch (err) {
    console.error("Gagal memuat soal:", err);
  }
}

function renderSoalList(list) {
  const container = document.getElementById('soal-list-container');
  container.innerHTML = '';

  if (list.length === 0) {
    container.innerHTML = `<div class="text-center text-muted py-4">Bank soal masih kosong. Silakan tambah atau import soal dari Excel.</div>`;
    return;
  }

  list.forEach((s, idx) => {
    const isBs = !s.opsi_c && !s.opsi_d;
    const hasImg = s.gambar ? `<span class="badge bg-warning text-dark mb-2 ms-1"><i class="bi bi-image"></i> Gambar</span>` : '';

    let optionsHtml = `
      <div class="row g-2 small mt-2">
        <div class="col-md-6"><strong>A.</strong> ${s.opsi_a}</div>
        <div class="col-md-6"><strong>B.</strong> ${s.opsi_b}</div>
    `;

    if (!isBs) {
      optionsHtml += `
        <div class="col-md-6"><strong>C.</strong> ${s.opsi_c || '-'}</div>
        <div class="col-md-6"><strong>D.</strong> ${s.opsi_d || '-'}</div>
      `;
    }
    optionsHtml += `</div>`;

    container.innerHTML += `
      <div class="card mb-3 border-0 bg-light p-3 shadow-sm rounded-3">
        <div class="d-flex justify-content-between align-items-start gap-3">
          <div class="flex-grow-1">
            <span class="badge bg-primary mb-2">Soal No. ${s.nomor || (idx + 1)}</span>
            <span class="badge bg-secondary mb-2">Bobot: ${s.bobot || 1}</span>
            ${isBs ? `<span class="badge bg-info mb-2 text-dark">Benar / Salah</span>` : ''}
            ${hasImg}
            <h6 class="fw-semibold text-dark mt-1" style="white-space: pre-wrap;">${s.pertanyaan}</h6>
            ${optionsHtml}
            <div class="text-success small mt-2 font-heading fw-bold">
              <i class="bi bi-check-circle-fill me-1"></i> Kunci Jawaban: Opsi ${s.jawaban_benar}
            </div>
          </div>
          <div class="btn-group">
            <button class="btn btn-sm btn-outline-primary" onclick="editSoal('${s.id}')">
              <i class="bi bi-pencil"></i> Edit
            </button>
            <button class="btn btn-sm btn-outline-danger" onclick="deleteSoal('${s.id}', ${s.nomor})">
              <i class="bi bi-trash"></i> Hapus
            </button>
          </div>
        </div>
      </div>
    `;
  });
}

function handleImageUpload(e) {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(event) {
    const img = new Image();
    img.onload = function() {
      // Compress using canvas
      const canvas = document.createElement('canvas');
      const MAX_WIDTH = 600;
      let width = img.width;
      let height = img.height;

      if (width > MAX_WIDTH) {
        height *= MAX_WIDTH / width;
        width = MAX_WIDTH;
      }

      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);

      const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
      document.getElementById('crud-soal-gambar-preview').src = dataUrl;
      document.getElementById('crud-soal-gambar-preview').classList.remove('d-none');
      document.getElementById('crud-soal-gambar-base64').value = dataUrl;
    };
    img.src = event.target.result;
  };
  reader.readAsDataURL(file);
}

function openSoalForm() {
  document.getElementById('soalFormTitle').innerText = "Tambah Soal Baru";
  document.getElementById('form-soal-crud').reset();
  document.getElementById('soal-id').value = "";
  document.getElementById('crud-soal-nomor').value = allSoal.length + 1;
  document.getElementById('crud-soal-gambar-preview').src = "";
  document.getElementById('crud-soal-gambar-preview').classList.add('d-none');
  document.getElementById('crud-soal-gambar-base64').value = "";

  const select = document.getElementById('crud-soal-jawaban');
  select.innerHTML = `
    <option value="">Pilih opsi benar...</option>
    <option value="A">Opsi A</option>
    <option value="B">Opsi B</option>
    <option value="C">Opsi C</option>
    <option value="D">Opsi D</option>
  `;

  soalFormModalInstance.show();
}

function editSoal(id) {
  const s = allSoal.find(item => item.id === id);
  if (!s) return;

  document.getElementById('soalFormTitle').innerText = "Edit Soal Ujian";
  document.getElementById('soal-id').value = s.id;
  document.getElementById('crud-soal-nomor').value = s.nomor;
  document.getElementById('crud-soal-bobot').value = s.bobot;
  document.getElementById('crud-soal-pertanyaan').value = s.pertanyaan;
  document.getElementById('crud-soal-opsia').value = s.opsi_a;
  document.getElementById('crud-soal-opsib').value = s.opsi_b;
  document.getElementById('crud-soal-opsic').value = s.opsi_c || "";
  document.getElementById('crud-soal-opsid').value = s.opsi_d || "";
  
  if (s.gambar) {
    document.getElementById('crud-soal-gambar-preview').src = s.gambar;
    document.getElementById('crud-soal-gambar-preview').classList.remove('d-none');
    document.getElementById('crud-soal-gambar-base64').value = s.gambar;
  } else {
    document.getElementById('crud-soal-gambar-preview').src = "";
    document.getElementById('crud-soal-gambar-preview').classList.add('d-none');
    document.getElementById('crud-soal-gambar-base64').value = "";
  }
  
  // reset input file
  document.getElementById('crud-soal-gambar').value = "";
  
  const select = document.getElementById('crud-soal-jawaban');
  select.innerHTML = `
    <option value="">Pilih opsi benar...</option>
    <option value="A">Opsi A</option>
    <option value="B">Opsi B</option>
  `;

  if (s.opsi_c || s.opsi_d) {
    select.innerHTML += `
      <option value="C">Opsi C</option>
      <option value="D">Opsi D</option>
    `;
  }
  
  select.value = s.jawaban_benar;
  soalFormModalInstance.show();
}

async function handleSoalCrudSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('soal-id').value;
  const no = parseInt(document.getElementById('crud-soal-nomor').value);
  const bobot = parseInt(document.getElementById('crud-soal-bobot').value);
  const q = document.getElementById('crud-soal-pertanyaan').value.trim();
  const oa = document.getElementById('crud-soal-opsia').value.trim();
  const ob = document.getElementById('crud-soal-opsib').value.trim();
  const oc = document.getElementById('crud-soal-opsic').value.trim();
  const od = document.getElementById('crud-soal-opsid').value.trim();
  const ans = document.getElementById('crud-soal-jawaban').value;
  const gambar = document.getElementById('crud-soal-gambar-base64').value;

  const payload = {
    paket_soal_id: activePaketId,
    nomor: no,
    bobot: bobot,
    pertanyaan: q,
    opsi_a: oa,
    opsi_b: ob,
    opsi_c: oc || null,
    opsi_d: od || null,
    jawaban_benar: ans,
    gambar: gambar || null
  };

  const btn = document.getElementById('btn-save-soal-crud');
  btn.disabled = true;

  try {
    await DB.saveSoal(id, payload);
    Swal.fire('Berhasil', 'Soal berhasil disimpan.', 'success');
    soalFormModalInstance.hide();
    await loadSoal();
  } catch (err) {
    Swal.fire('Gagal Menyimpan', err.message || 'Terjadi kesalahan.', 'error');
  } finally {
    btn.disabled = false;
  }
}

async function deleteSoal(id, nomor) {
  const result = await Swal.fire({
    title: 'Hapus Soal?',
    text: `Hapus soal ujian nomor ${nomor}? Tindakan ini dapat mempengaruhi hasil koreksi jika ada peserta yang sedang/sudah ujian.`,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#dc3545',
    cancelButtonColor: '#6c757d',
    confirmButtonText: 'Ya, Hapus',
    cancelButtonText: 'Batal'
  });

  if (result.isConfirmed) {
    try {
      await DB.deleteSoal(id);
      Swal.fire('Terhapus!', 'Soal berhasil dihapus.', 'success');
      await loadSoal();
    } catch (err) {
      Swal.fire('Gagal', err.message || 'Terjadi kesalahan.', 'error');
    }
  }
}

function exportSoalData() {
  if (allSoal.length === 0) {
    Swal.fire('Ekspor Kosong', 'Tidak ada data soal untuk diekspor.', 'warning');
    return;
  }

  const map = {
    nomor: 'Nomor',
    pertanyaan: 'Pertanyaan',
    opsi_a: 'Opsi A',
    opsi_b: 'Opsi B',
    opsi_c: 'Opsi C',
    opsi_d: 'Opsi D',
    jawaban_benar: 'Jawaban Benar',
    bobot: 'Bobot'
  };

  ExcelHelpers.exportJSONToExcel(allSoal, map, "Bank_Soal_CBT_SMKN1Lempuing", "Soal");
}

// -------------------------------------------------------------
// RESULTS: HASIL & NILAI
// -------------------------------------------------------------

async function loadHasil() {
  try {
    allHasil = await DB.getHasilList();
    
    // Populate dropdowns for Jurusan and Kelas in Hasil Ujian
    const jurusanSet = new Set();
    const kelasSet = new Set();
    allHasil.forEach(h => {
      const p = h.peserta;
      if (p) {
        if (p.jurusan) jurusanSet.add(p.jurusan.toUpperCase());
        if (p.kelas) kelasSet.add(p.kelas.toUpperCase());
      }
    });
    
    const fJurusan = document.getElementById('filter-jurusan-hasil');
    const fJurusanVal = fJurusan.value;
    fJurusan.innerHTML = '<option value="">Semua Jurusan</option>';
    Array.from(jurusanSet).sort().forEach(j => {
      fJurusan.innerHTML += `<option value="${j}">${j}</option>`;
    });
    fJurusan.value = fJurusanVal;

    const fKelas = document.getElementById('filter-kelas-hasil');
    const fKelasVal = fKelas.value;
    fKelas.innerHTML = '<option value="">Semua Kelas</option>';
    Array.from(kelasSet).sort().forEach(k => {
      fKelas.innerHTML += `<option value="${k}">${k}</option>`;
    });
    fKelas.value = fKelasVal;
    
    renderHasilTable(allHasil);
  } catch (err) {
    console.error("Gagal memuat hasil ujian:", err);
  }
}

function renderHasilTable(list) {
  const tbody = document.getElementById('table-hasil-body');
  tbody.innerHTML = '';

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted py-4">Belum ada hasil ujian yang masuk.</td></tr>`;
    return;
  }

  // Sort list by Jurusan, then Kelas, then Nilai (descending)
  const sortedList = [...list].sort((a, b) => {
    const pA = a.peserta || {};
    const pB = b.peserta || {};
    const jA = (pA.jurusan || 'Tanpa Jurusan').toUpperCase();
    const jB = (pB.jurusan || 'Tanpa Jurusan').toUpperCase();
    if (jA < jB) return -1;
    if (jA > jB) return 1;
    
    const kA = (pA.kelas || 'Tanpa Kelas').toUpperCase();
    const kB = (pB.kelas || 'Tanpa Kelas').toUpperCase();
    if (kA < kB) return -1;
    if (kA > kB) return 1;
    
    return b.nilai - a.nilai; // sort by highest score inside the class
  });

  let currentGroup = null;

  sortedList.forEach(h => {
    const p = h.peserta || { username: '-', nama_lengkap: 'Akun Terhapus', kelas: '-', jurusan: '-' };
    const lulusBadge = h.status_kelulusan === 'Lulus' ? 'bg-success' : 'bg-danger';

    const pJurusan = (p.jurusan || 'Tanpa Jurusan').toUpperCase();
    const pKelas = (p.kelas || 'Tanpa Kelas').toUpperCase();
    const groupKey = `${pJurusan} - ${pKelas}`;

    // Group Header Row
    if (currentGroup !== groupKey) {
      tbody.innerHTML += `
        <tr class="table-light">
          <td colspan="9" class="fw-bold text-success py-2" style="background-color: #f8f9fa;">
            <i class="bi bi-collection-fill me-2"></i>JURUSAN: ${pJurusan} <span class="mx-2 text-muted">|</span> KELAS: ${pKelas}
          </td>
        </tr>
      `;
      currentGroup = groupKey;
    }

    tbody.innerHTML += `
      <tr>
        <td><strong>${p.username}</strong></td>
        <td>${p.nama_lengkap}</td>
        <td>${p.kelas || '-'}</td>
        <td>${p.jurusan || '-'}</td>
        <td class="text-center text-success fw-bold">${h.jumlah_benar}</td>
        <td class="text-center text-danger">${h.jumlah_salah}</td>
        <td class="text-center fw-bold" style="font-size: 1.1rem; color: var(--primary-dark);">${parseFloat(h.nilai).toFixed(1)}</td>
        <td class="text-center"><span class="badge ${lulusBadge}">${h.status_kelulusan}</span></td>
        <td class="text-center">
          <button class="btn btn-outline-danger btn-sm rounded-pill px-3" onclick="resetUjianPeserta('${h.id}', '${p.id}', '${p.nama_lengkap}')">
            <i class="bi bi-arrow-counterclockwise"></i> Reset Ujian
          </button>
        </td>
      </tr>
    `;
  });
}

function filterHasilList() {
  const q = document.getElementById('search-nilai').value.toLowerCase().trim();
  const jurusan = document.getElementById('filter-jurusan-hasil').value.toUpperCase();
  const kelas = document.getElementById('filter-kelas-hasil').value.toUpperCase();
  const lulus = document.getElementById('filter-kelulusan').value;

  const filtered = allHasil.filter(h => {
    const p = h.peserta || { username: '', nama_lengkap: '', jurusan: '', kelas: '' };
    const matchesSearch = p.nama_lengkap.toLowerCase().includes(q) || 
                          p.username.toLowerCase().includes(q);
                          
    const pJurusan = (p.jurusan || '').toUpperCase();
    const matchesJurusan = !jurusan || pJurusan === jurusan;
    
    const pKelas = (p.kelas || '').toUpperCase();
    const matchesKelas = !kelas || pKelas === kelas;

    const matchesLulus = !lulus || h.status_kelulusan === lulus;

    return matchesSearch && matchesJurusan && matchesKelas && matchesLulus;
  });

  renderHasilTable(filtered);
}

async function resetUjianPeserta(hasilId, pesertaId, name) {
  const confirmResult = await Swal.fire({
    title: 'Reset Ujian Peserta?',
    text: `Anda akan menghapus hasil ujian dan semua jawaban dari "${name}". Tindakan ini memungkinkan peserta untuk mengulang ujian dari awal.`,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#dc3545',
    cancelButtonColor: '#6c757d',
    confirmButtonText: 'Ya, Reset Ujian',
    cancelButtonText: 'Batal'
  });

  if (confirmResult.isConfirmed) {
    Swal.fire({
      title: 'Mereset status ujian...',
      allowOutsideClick: false,
      didOpen: () => { Swal.showLoading(); }
    });

    try {
      await DB.resetHasilUjian(hasilId, pesertaId);
      Swal.fire('Ujian Direset!', `Status ujian "${name}" berhasil direset.`, 'success');
      await refreshAllData();
    } catch (err) {
      Swal.fire('Reset Gagal', err.message || 'Terjadi kesalahan.', 'error');
    }
  }
}

function exportHasilUjian() {
  if (allHasil.length === 0) {
    Swal.fire('Ekspor Kosong', 'Tidak ada data nilai ujian untuk diekspor.', 'warning');
    return;
  }

  const exportList = allHasil.map(h => {
    const p = h.peserta || { username: '', nama_lengkap: '', kelas: '', jurusan: '' };
    return {
      username: p.username,
      nama_lengkap: p.nama_lengkap,
      kelas: p.kelas,
      jurusan: p.jurusan,
      jumlah_benar: h.jumlah_benar,
      jumlah_salah: h.jumlah_salah,
      nilai: parseFloat(h.nilai),
      status_kelulusan: h.status_kelulusan,
      waktu_selesai: h.waktu_selesai
    };
  });

  const map = {
    username: 'Username',
    nama_lengkap: 'Nama Lengkap',
    kelas: 'Kelas',
    jurusan: 'Jurusan',
    jumlah_benar: 'Jumlah Benar',
    jumlah_salah: 'Jumlah Salah',
    nilai: 'Nilai Akhir',
    status_kelulusan: 'Status Kelulusan',
    waktu_selesai: 'Selesai Pada'
  };

  ExcelHelpers.exportJSONToExcel(exportList, map, "Hasil_Ujian_Seleksi_CBT", "Hasil Nilai");
}

// -------------------------------------------------------------
// EXCEL IMPORT WORKFLOWS
// -------------------------------------------------------------

function openImportModal(mode) {
  importMode = mode;
  importedDataCache = [];
  document.getElementById('excel-file-input').value = "";
  document.getElementById('excel-preview-area').classList.add('d-none');
  document.getElementById('btn-save-import').disabled = true;

  const btnTemplate = document.getElementById('btn-download-template');
  const title = document.getElementById('importModalTitle');

  if (mode === 'peserta') {
    title.innerText = "Import Data Peserta dari Excel";
    btnTemplate.setAttribute('onclick', 'ExcelTemplates.downloadPesertaTemplate()');
  } else {
    title.innerText = "Import Bank Soal dari Excel";
    btnTemplate.setAttribute('onclick', 'ExcelTemplates.downloadSoalTemplate()');
  }

  importModalInstance.show();
}

async function handleExcelUpload(input) {
  if (input.files.length === 0) return;

  const file = input.files[0];
  
  Swal.fire({
    title: 'Membaca Excel...',
    allowOutsideClick: false,
    didOpen: () => { Swal.showLoading(); }
  });

  try {
    if (importMode === 'peserta') {
      importedDataCache = await ExcelHelpers.parsePesertaExcel(file);
      renderImportPreviewPeserta(importedDataCache);
    } else {
      importedDataCache = await ExcelHelpers.parseSoalExcel(file);
      renderImportPreviewSoal(importedDataCache);
    }
    
    document.getElementById('excel-preview-count').innerText = importedDataCache.length;
    document.getElementById('excel-preview-area').classList.remove('d-none');
    document.getElementById('btn-save-import').disabled = false;
    Swal.close();
  } catch (err) {
    Swal.fire('Gagal Membaca File', err.message || 'Pastikan file Excel Anda menggunakan template yang disediakan.', 'error');
    document.getElementById('excel-preview-area').classList.add('d-none');
    document.getElementById('btn-save-import').disabled = true;
  }
}

function renderImportPreviewPeserta(data) {
  const table = document.getElementById('excel-preview-table');
  
  let html = `
    <thead>
      <tr>
        <th>Username</th>
        <th>Nama Lengkap</th>
        <th>Jurusan</th>
        <th>Kelas</th>
        <th>Ruang</th>
        <th>Sesi</th>
        <th>Password</th>
      </tr>
    </thead>
    <tbody>
  `;

  data.slice(0, 10).forEach(r => {
    html += `
      <tr>
        <td>${r.username}</td>
        <td>${r.nama_lengkap}</td>
        <td>${r.jurusan}</td>
        <td>${r.kelas}</td>
        <td>${r.ruang}</td>
        <td>${r.sesi}</td>
        <td><code>${r.password}</code></td>
      </tr>
    `;
  });

  if (data.length > 10) {
    html += `<tr><td colspan="7" class="text-center text-muted">...dan ${data.length - 10} data lainnya...</td></tr>`;
  }

  html += '</tbody>';
  table.innerHTML = html;
}

function renderImportPreviewSoal(data) {
  const table = document.getElementById('excel-preview-table');
  
  let html = `
    <thead>
      <tr>
        <th>No</th>
        <th>Pertanyaan</th>
        <th>Opsi A</th>
        <th>Opsi B</th>
        <th>Opsi C</th>
        <th>Opsi D</th>
        <th>Jawaban</th>
        <th>Bobot</th>
      </tr>
    </thead>
    <tbody>
  `;

  data.slice(0, 10).forEach(r => {
    html += `
      <tr>
        <td>${r.nomor}</td>
        <td class="text-truncate" style="max-width: 150px;">${r.pertanyaan}</td>
        <td>${r.opsi_a}</td>
        <td>${r.opsi_b}</td>
        <td>${r.opsi_c || '-'}</td>
        <td>${r.opsi_d || '-'}</td>
        <td class="text-center font-heading fw-bold">${r.jawaban_benar}</td>
        <td class="text-center">${r.bobot}</td>
      </tr>
    `;
  });

  if (data.length > 10) {
    html += `<tr><td colspan="8" class="text-center text-muted">...dan ${data.length - 10} data lainnya...</td></tr>`;
  }

  html += '</tbody>';
  table.innerHTML = html;
}

async function saveImportedData() {
  if (importedDataCache.length === 0) return;

  const btn = document.getElementById('btn-save-import');
  btn.disabled = true;

  Swal.fire({
    title: 'Menyimpan Data...',
    html: `Memulai import data...`,
    allowOutsideClick: false,
    didOpen: () => { Swal.showLoading(); }
  });

  try {
    if (importMode === 'peserta') {
      let success = 0;
      let fails = 0;

      for (let i = 0; i < importedDataCache.length; i++) {
        const item = importedDataCache[i];
        Swal.update({
          html: `Mengimpor baris ${i + 1} dari ${importedDataCache.length}...<br>Berhasil: ${success}, Gagal: ${fails}`
        });

        try {
          await DB.registerPeserta(
            item.username,
            item.password,
            item.nama_lengkap,
            item.jurusan,
            item.kelas,
            item.ruang,
            item.sesi
          );
          success++;
        } catch (err) {
          console.error("Gagal mengimpor peserta:", item.username, err);
          fails++;
        }
      }

      Swal.fire('Import Selesai', `Proses import peserta selesai. Berhasil: ${success}, Gagal: ${fails}`, 'info');
      await loadPeserta();
    } else {
      if (!activePaketId) {
        Swal.fire('Pilih Paket', 'Silakan pilih atau buat paket soal terlebih dahulu sebelum import.', 'warning');
        return;
      }
      
      const payloadSoal = importedDataCache.map(s => ({
        ...s,
        paket_soal_id: activePaketId
      }));

      await DB.bulkInsertSoal(payloadSoal);
      Swal.fire('Import Berhasil', `${importedDataCache.length} Soal baru berhasil disimpan ke bank soal.`, 'success');
      await loadSoal();
    }

    importModalInstance.hide();
    await loadDashboardStats();
  } catch (err) {
    Swal.fire('Gagal Menyimpan', err.message || 'Terjadi kesalahan.', 'error');
  } finally {
    btn.disabled = false;
  }
}

// -------------------------------------------------------------
// BACKUP & RESTORE UTILITIES
// -------------------------------------------------------------

async function backupDatabaseData() {
  Swal.fire({
    title: 'Mempersiapkan Backup...',
    allowOutsideClick: false,
    didOpen: () => { Swal.showLoading(); }
  });

  try {
    const peserta = await DB.getPesertaList();
    const soal = await DB.getSoalList();
    const hasil = await DB.getHasilList();
    const settings = await DB.getSettings();

    const backupObj = {
      version: "1.0",
      timestamp: new Date().toISOString(),
      school: "SMK Negeri 1 Lempuing",
      data: {
        peserta: peserta || [],
        soal: soal || [],
        hasil_ujian: hasil || [],
        pengaturan_ujian: settings ? [settings] : []
      }
    };

    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backupObj, null, 2));
    const dlAnchorElem = document.createElement('a');
    dlAnchorElem.setAttribute("href", dataStr);
    
    const formattedDate = new Date().toISOString().slice(0,10);
    dlAnchorElem.setAttribute("download", `Backup_CBT_SMKN1Lempuing_${formattedDate}.json`);
    dlAnchorElem.click();

    Swal.fire('Cadangan Berhasil', 'Berkas backup database JSON berhasil diunduh.', 'success');
  } catch (err) {
    Swal.fire('Gagal Backup', err.message || 'Terjadi kesalahan.', 'error');
  }
}

function triggerRestoreUpload() {
  document.getElementById('restore-file-input').click();
}

async function restoreDatabaseData(input) {
  if (input.files.length === 0) return;
  const file = input.files[0];

  const confirmRes = await Swal.fire({
    title: 'Pulihkan Data?',
    text: 'Tindakan ini akan menimpa data bank soal saat ini. Apakah Anda yakin ingin memulihkan data?',
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#ffc107',
    cancelButtonColor: '#6c757d',
    confirmButtonText: 'Ya, Timpa & Pulihkan',
    cancelButtonText: 'Batal'
  });

  if (!confirmRes.isConfirmed) {
    input.value = "";
    return;
  }

  Swal.fire({
    title: 'Membaca Berkas Cadangan...',
    allowOutsideClick: false,
    didOpen: () => { Swal.showLoading(); }
  });

  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const backupObj = JSON.parse(e.target.result);
      if (!backupObj.data || !backupObj.data.soal) {
        throw new Error("Format berkas backup JSON tidak valid.");
      }

      Swal.update({ title: 'Memulihkan data bank soal...' });

      // Clean old questions & load restore
      if (DB.isLocal()) {
        localStorage.setItem('CBT_LOCAL_SOAL', JSON.stringify(backupObj.data.soal));
        if (backupObj.data.pengaturan_ujian && backupObj.data.pengaturan_ujian.length > 0) {
          localStorage.setItem('CBT_LOCAL_PENGATURAN', JSON.stringify(backupObj.data.pengaturan_ujian[0]));
        }
      } else {
        const { error: delSoalErr } = await window.supabaseClient.from('soal').delete().neq('id', '00000000-0000-0000-0000-000000000000');
        if (delSoalErr) throw delSoalErr;

        const newSoal = backupObj.data.soal;
        if (newSoal.length > 0) {
          const cleanSoal = newSoal.map(s => {
            return {
              nomor: s.nomor,
              pertanyaan: s.pertanyaan,
              opsi_a: s.opsi_a,
              opsi_b: s.opsi_b,
              opsi_c: s.opsi_c,
              opsi_d: s.opsi_d,
              jawaban_benar: s.jawaban_benar,
              bobot: s.bobot
            };
          });
          const { error: insSoalErr } = await window.supabaseClient.from('soal').insert(cleanSoal);
          if (insSoalErr) throw insSoalErr;
        }

        const settings = backupObj.data.pengaturan_ujian;
        if (settings && settings.length > 0) {
          const s = settings[0];
          await window.supabaseClient.from('pengaturan_ujian').upsert({
            id: 1,
            durasi_menit: s.durasi_menit,
            passing_grade: s.passing_grade,
            jadwal_mulai: s.jadwal_mulai,
            jadwal_selesai: s.jadwal_selesai
          });
        }
      }

      Swal.fire('Pemulihan Selesai', 'Data bank soal dan konfigurasi ujian berhasil dipulihkan.', 'success');
      await refreshAllData();
    } catch (err) {
      Swal.fire('Gagal Restorasi', err.message || 'Terjadi kesalahan saat parsing JSON.', 'error');
    } finally {
      input.value = "";
    }
  };
  reader.readAsText(file);
}

// Bind to window
window.switchTab = switchTab;
window.loadDashboardStats = loadDashboardStats;
window.exportPesertaData = exportPesertaData;
window.exportSoalData = exportSoalData;
window.exportHasilUjian = exportHasilUjian;
window.openPesertaForm = openPesertaForm;
window.openSoalForm = openSoalForm;
window.openPaketForm = openPaketForm;
window.editPeserta = editPeserta;
window.deletePeserta = deletePeserta;
window.editPaket = editPaket;
window.deletePaket = deletePaket;
window.selectPaket = selectPaket;
window.editSoal = editSoal;
window.deleteSoal = deleteSoal;
window.resetUjianPeserta = resetUjianPeserta;
window.openImportModal = openImportModal;
window.handleExcelUpload = handleExcelUpload;
window.saveImportedData = saveImportedData;
window.backupDatabaseData = backupDatabaseData;
window.triggerRestoreUpload = triggerRestoreUpload;
window.restoreDatabaseData = restoreDatabaseData;
window.filterPesertaList = filterPesertaList;
window.filterSoalList = () => {};
window.filterHasilList = filterHasilList;
