// Database & Auth Adapter Layer (Supabase / LocalStorage Fallback)

const DB = {
  // Check if we are in Local/Demo Mode or Cloud/Supabase Mode
  isLocal() {
    return !window.supabaseClient;
  },

  // Helper: Generate Mock UUIDs
  uuidv4() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
      var r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  },

  // Helper: SHA-256 for local checks
  async sha256(message) {
    if (!message) return "";
    const msgBuffer = new TextEncoder().encode(message);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  },

  // Initialize Seeds for Local Database
  initLocalData() {
    if (!localStorage.getItem('CBT_LOCAL_PESERTA')) {
      const mockPeserta = [
        {
          id: "peserta-uuid-1",
          username: "U001",
          nama_lengkap: "Budi Santoso",
          jurusan: "TKJ",
          kelas: "X TKJ 1",
          ruang: "Ruang 1",
          sesi: "Sesi 1",
          password_hash: "ef797c8118f02dfb649607dd5d3f8c7623048c9c063d532cc95c5ed7a898a64f", // "123456"
          status_ujian: "Belum Ujian",
          pelanggaran: 0,
          is_locked: false,
          created_at: new Date().toISOString()
        },
        {
          id: "peserta-uuid-2",
          username: "U002",
          nama_lengkap: "Siti Aminah",
          jurusan: "RPL",
          kelas: "X RPL 2",
          ruang: "Ruang 2",
          sesi: "Sesi 2",
          password_hash: "ef797c8118f02dfb649607dd5d3f8c7623048c9c063d532cc95c5ed7a898a64f", // "123456"
          status_ujian: "Belum Ujian",
          pelanggaran: 0,
          is_locked: false,
          created_at: new Date().toISOString()
        },
        {
          id: "peserta-uuid-3",
          username: "U003",
          nama_lengkap: "Agus Setiawan",
          jurusan: "Multimedia",
          kelas: "XI MM 1",
          ruang: "Ruang 1",
          sesi: "Sesi 1",
          password_hash: "ef797c8118f02dfb649607dd5d3f8c7623048c9c063d532cc95c5ed7a898a64f", // "123456"
          status_ujian: "Belum Ujian",
          pelanggaran: 0,
          is_locked: false,
          created_at: new Date().toISOString()
        }
      ];
      localStorage.setItem('CBT_LOCAL_PESERTA', JSON.stringify(mockPeserta));
    }

    if (!localStorage.getItem('CBT_LOCAL_PAKET')) {
      const mockPaket = [
        {
          id: "paket-uuid-1",
          nama_paket: "Paket Matematika - Sesi 1",
          jadwal_mulai: null,
          jadwal_selesai: null,
          created_at: new Date().toISOString()
        },
        {
          id: "paket-uuid-2",
          nama_paket: "Paket Bahasa Indonesia - Umum",
          jadwal_mulai: null,
          jadwal_selesai: null,
          created_at: new Date().toISOString()
        }
      ];
      localStorage.setItem('CBT_LOCAL_PAKET', JSON.stringify(mockPaket));
    }

    if (!localStorage.getItem('CBT_LOCAL_SOAL')) {
      const mockSoal = [
        {
          id: "soal-uuid-1",
          paket_soal_id: "paket-uuid-1",
          nomor: 1,
          pertanyaan: "Siapakah presiden pertama Republik Indonesia?",
          opsi_a: "Ir. Soekarno",
          opsi_b: "Drs. Mohammad Hatta",
          opsi_c: "Soeharto",
          opsi_d: "B.J. Habibie",
          jawaban_benar: "A",
          bobot: 1,
          created_at: new Date().toISOString()
        },
        {
          id: "soal-uuid-2",
          paket_soal_id: "paket-uuid-1",
          nomor: 2,
          pertanyaan: "Manakah kota berikut yang merupakan ibu kota Provinsi Sumatera Selatan?",
          opsi_a: "Bandung",
          opsi_b: "Palembang",
          opsi_c: "Medan",
          opsi_d: "Surabaya",
          jawaban_benar: "B",
          bobot: 1,
          created_at: new Date().toISOString()
        },
        {
          id: "soal-uuid-3",
          paket_soal_id: "paket-uuid-2",
          nomor: 3,
          pertanyaan: "Hasil dari 12 dikali dengan 12 adalah 144.",
          opsi_a: "Benar",
          opsi_b: "Salah",
          opsi_c: null,
          opsi_d: null,
          jawaban_benar: "A",
          bobot: 1,
          created_at: new Date().toISOString()
        },
        {
          id: "soal-uuid-4",
          paket_soal_id: "paket-uuid-2",
          nomor: 4,
          pertanyaan: "Lambang negara Indonesia adalah burung Garuda.",
          opsi_a: "Benar",
          opsi_b: "Salah",
          opsi_c: null,
          opsi_d: null,
          jawaban_benar: "A",
          bobot: 1,
          created_at: new Date().toISOString()
        },
        {
          id: "soal-uuid-5",
          paket_soal_id: "paket-uuid-2",
          nomor: 5,
          pertanyaan: "Gunung tertinggi di Pulau Jawa adalah Gunung...",
          opsi_a: "Merapi",
          opsi_b: "Slamet",
          opsi_c: "Semeru",
          opsi_d: "Bromo",
          jawaban_benar: "C",
          bobot: 2,
          created_at: new Date().toISOString()
        }
      ];
      localStorage.setItem('CBT_LOCAL_SOAL', JSON.stringify(mockSoal));
    }

    if (!localStorage.getItem('CBT_LOCAL_PENGATURAN')) {
      const mockPengaturan = {
        id: 1,
        durasi_menit: 15,
        passing_grade: 60.00,
        tampilkan_nilai: true,
        token_ujian: 'CBT123',
        token_aktif: false,
        acak_soal: true,
        created_at: new Date().toISOString()
      };
      localStorage.setItem('CBT_LOCAL_PENGATURAN', JSON.stringify(mockPengaturan));
    }

    if (!localStorage.getItem('CBT_LOCAL_HASIL')) {
      localStorage.setItem('CBT_LOCAL_HASIL', JSON.stringify([]));
    }

    if (!localStorage.getItem('CBT_LOCAL_JAWABAN')) {
      localStorage.setItem('CBT_LOCAL_JAWABAN', JSON.stringify([]));
    }
  },

  // -------------------------------------------------------------
  // EXAM SETTINGS
  // -------------------------------------------------------------
  async getSettings() {
    if (this.isLocal()) {
      this.initLocalData();
      return JSON.parse(localStorage.getItem('CBT_LOCAL_PENGATURAN'));
    } else {
      const { data, error } = await window.supabaseClient
        .from('pengaturan_ujian')
        .select('*')
        .eq('id', 1)
        .maybeSingle();
      if (error) throw error;
      return data;
    }
  },

  async saveSettings(durasi, passing, tampilkanNilai, tokenUjian, tokenAktif, acakSoal) {
    if (this.isLocal()) {
      const s = {
        id: 1,
        durasi_menit: durasi,
        passing_grade: passing,
        tampilkan_nilai: tampilkanNilai,
        token_ujian: tokenUjian || 'CBT123',
        token_aktif: Boolean(tokenAktif),
        acak_soal: acakSoal !== undefined ? Boolean(acakSoal) : true,
        updated_at: new Date().toISOString()
      };
      localStorage.setItem('CBT_LOCAL_PENGATURAN', JSON.stringify(s));
      return s;
    } else {
      const { data, error } = await window.supabaseClient
        .from('pengaturan_ujian')
        .upsert({
          id: 1,
          durasi_menit: durasi,
          passing_grade: passing,
          tampilkan_nilai: tampilkanNilai,
          token_ujian: tokenUjian || 'CBT123',
          token_aktif: Boolean(tokenAktif),
          acak_soal: acakSoal !== undefined ? Boolean(acakSoal) : true,
          updated_at: new Date().toISOString()
        });
      if (error) throw error;
      return data;
    }
  },

  // -------------------------------------------------------------
  // PESERTA (STUDENTS) MANAGEMENT
  // -------------------------------------------------------------
  async getPesertaList() {
    if (this.isLocal()) {
      this.initLocalData();
      return JSON.parse(localStorage.getItem('CBT_LOCAL_PESERTA'));
    } else {
      const { data, error } = await window.supabaseClient
        .from('peserta')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    }
  },

  async savePesertaLocal(id, payload) {
    const list = JSON.parse(localStorage.getItem('CBT_LOCAL_PESERTA')) || [];
    if (id) {
      // Edit
      const idx = list.findIndex(p => p.id === id);
      if (idx !== -1) {
        list[idx] = { ...list[idx], ...payload };
      }
    } else {
      // Create new
      payload.id = this.uuidv4();
      payload.created_at = new Date().toISOString();
      list.push(payload);
    }
    localStorage.setItem('CBT_LOCAL_PESERTA', JSON.stringify(list));
    return payload;
  },

  async registerPeserta(username, pass, nama, jurusan, kelas, ruang, sesi) {
    if (this.isLocal()) {
      const hash = await this.sha256(pass);
      const payload = {
        username: username,
        password_hash: hash,
        nama_lengkap: nama,
        jurusan: jurusan,
        kelas: kelas,
        ruang: ruang,
        sesi: sesi,
        status_ujian: 'Belum Ujian',
        pelanggaran: 0,
        is_locked: false
      };
      return await this.savePesertaLocal(null, payload);
    } else {
      const { data, error } = await window.supabaseClient.rpc('create_peserta_user', {
        p_username: username,
        p_password: pass,
        p_nama_lengkap: nama,
        p_jurusan: jurusan,
        p_kelas: kelas,
        p_ruang: ruang,
        p_sesi: sesi
      });
      if (error) throw error;
      return data;
    }
  },

  async editPesertaProfile(id, payload, pass) {
    if (this.isLocal()) {
      if (pass) {
        payload.password_hash = await this.sha256(pass);
      }
      return await this.savePesertaLocal(id, payload);
    } else {
      const { error: profileErr } = await window.supabaseClient
        .from('peserta')
        .update(payload)
        .eq('id', id);
      if (profileErr) throw profileErr;

      if (pass) {
        const { error: passErr } = await window.supabaseClient.rpc('update_peserta_password', {
          p_peserta_id: id,
          p_password: pass
        });
        if (passErr) throw passErr;
      }
    }
  },

  async deletePeserta(id) {
    if (this.isLocal()) {
      let list = JSON.parse(localStorage.getItem('CBT_LOCAL_PESERTA')) || [];
      list = list.filter(p => p.id !== id);
      localStorage.setItem('CBT_LOCAL_PESERTA', JSON.stringify(list));

      // Cascade deletes answers & scores
      let hasil = JSON.parse(localStorage.getItem('CBT_LOCAL_HASIL')) || [];
      hasil = hasil.filter(h => h.peserta_id !== id);
      localStorage.setItem('CBT_LOCAL_HASIL', JSON.stringify(hasil));

      let jawaban = JSON.parse(localStorage.getItem('CBT_LOCAL_JAWABAN')) || [];
      jawaban = jawaban.filter(j => j.peserta_id !== id);
      localStorage.setItem('CBT_LOCAL_JAWABAN', JSON.stringify(jawaban));
    } else {
      const { error } = await window.supabaseClient.rpc('delete_peserta_user', {
        p_peserta_id: id
      });
      if (error) throw error;
    }
  },

  // Update status (e.g. 'Sedang Ujian', 'Sudah Ujian')
  async updateStatusUjian(pesertaId, status) {
    if (this.isLocal()) {
      const list = JSON.parse(localStorage.getItem('CBT_LOCAL_PESERTA')) || [];
      const idx = list.findIndex(p => p.id === pesertaId);
      if (idx !== -1) {
        list[idx].status_ujian = status;
        localStorage.setItem('CBT_LOCAL_PESERTA', JSON.stringify(list));
      }
    } else {
      const { error } = await window.supabaseClient
        .from('peserta')
        .update({ status_ujian: status })
        .eq('id', pesertaId);
      if (error) throw error;
    }
  },

  async incrementPelanggaran(pesertaId) {
    if (this.isLocal()) {
      const list = JSON.parse(localStorage.getItem('CBT_LOCAL_PESERTA')) || [];
      const idx = list.findIndex(p => p.id === pesertaId);
      if (idx !== -1) {
        list[idx].pelanggaran = (list[idx].pelanggaran || 0) + 1;
        localStorage.setItem('CBT_LOCAL_PESERTA', JSON.stringify(list));
      }
    } else {
      // Need to fetch first then update, or use an RPC. Since we don't have an RPC, fetch and update:
      const { data } = await window.supabaseClient.from('peserta').select('pelanggaran').eq('id', pesertaId).single();
      const current = data ? (data.pelanggaran || 0) : 0;
      await window.supabaseClient.from('peserta').update({ pelanggaran: current + 1 }).eq('id', pesertaId);
    }
  },

  async toggleLockPeserta(pesertaId, isLocked) {
    if (this.isLocal()) {
      const list = JSON.parse(localStorage.getItem('CBT_LOCAL_PESERTA')) || [];
      const idx = list.findIndex(p => p.id === pesertaId);
      if (idx !== -1) {
        list[idx].is_locked = isLocked;
        localStorage.setItem('CBT_LOCAL_PESERTA', JSON.stringify(list));
      }
    } else {
      const { error } = await window.supabaseClient
        .from('peserta')
        .update({ is_locked: isLocked })
        .eq('id', pesertaId);
      if (error) throw error;
    }
  },

  // -------------------------------------------------------------
  // BANK SOAL (QUESTIONS) MANAGEMENT
  // -------------------------------------------------------------
  async getPaketList() {
    if (this.isLocal()) {
      this.initLocalData();
      return JSON.parse(localStorage.getItem('CBT_LOCAL_PAKET')) || [];
    } else {
      const { data, error } = await window.supabaseClient
        .from('paket_soal')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    }
  },

  async savePaket(id, payload) {
    if (this.isLocal()) {
      const list = JSON.parse(localStorage.getItem('CBT_LOCAL_PAKET')) || [];
      if (id) {
        const idx = list.findIndex(p => p.id === id);
        if (idx !== -1) list[idx] = { ...list[idx], ...payload };
      } else {
        payload.id = this.uuidv4();
        payload.created_at = new Date().toISOString();
        list.push(payload);
      }
      localStorage.setItem('CBT_LOCAL_PAKET', JSON.stringify(list));
      return payload;
    } else {
      if (id) {
        const { error } = await window.supabaseClient.from('paket_soal').update(payload).eq('id', id);
        if (error) throw error;
      } else {
        const { error } = await window.supabaseClient.from('paket_soal').insert(payload);
        if (error) throw error;
      }
    }
  },

  async deletePaket(id) {
    if (this.isLocal()) {
      let list = JSON.parse(localStorage.getItem('CBT_LOCAL_PAKET')) || [];
      list = list.filter(p => p.id !== id);
      localStorage.setItem('CBT_LOCAL_PAKET', JSON.stringify(list));

      // Cascade delete soal
      let soal = JSON.parse(localStorage.getItem('CBT_LOCAL_SOAL')) || [];
      soal = soal.filter(s => s.paket_soal_id !== id);
      localStorage.setItem('CBT_LOCAL_SOAL', JSON.stringify(soal));
    } else {
      const { error } = await window.supabaseClient.from('paket_soal').delete().eq('id', id);
      if (error) throw error;
    }
  },

  async getSoalByPaket(paketId) {
    if (this.isLocal()) {
      this.initLocalData();
      const list = JSON.parse(localStorage.getItem('CBT_LOCAL_SOAL')) || [];
      return list.filter(s => s.paket_soal_id === paketId).sort((a,b) => a.nomor - b.nomor);
    } else {
      const { data, error } = await window.supabaseClient
        .from('soal')
        .select('*')
        .eq('paket_soal_id', paketId)
        .order('nomor', { ascending: true });
      if (error) throw error;
      return data;
    }
  },

  async saveSoal(id, payload) {
    if (this.isLocal()) {
      const list = JSON.parse(localStorage.getItem('CBT_LOCAL_SOAL')) || [];
      if (id) {
        const idx = list.findIndex(s => s.id === id);
        if (idx !== -1) {
          list[idx] = { ...list[idx], ...payload };
        }
      } else {
        payload.id = this.uuidv4();
        payload.created_at = new Date().toISOString();
        list.push(payload);
      }
      localStorage.setItem('CBT_LOCAL_SOAL', JSON.stringify(list));
      return payload;
    } else {
      if (id) {
        const { error } = await window.supabaseClient.from('soal').update(payload).eq('id', id);
        if (error) throw error;
      } else {
        const { error } = await window.supabaseClient.from('soal').insert(payload);
        if (error) throw error;
      }
    }
  },

  async deleteSoal(id) {
    if (this.isLocal()) {
      let list = JSON.parse(localStorage.getItem('CBT_LOCAL_SOAL')) || [];
      list = list.filter(s => s.id !== id);
      localStorage.setItem('CBT_LOCAL_SOAL', JSON.stringify(list));
    } else {
      const { error } = await window.supabaseClient.from('soal').delete().eq('id', id);
      if (error) throw error;
    }
  },

  async bulkInsertSoal(soalList) {
    if (this.isLocal()) {
      const list = JSON.parse(localStorage.getItem('CBT_LOCAL_SOAL')) || [];
      soalList.forEach(s => {
        s.id = this.uuidv4();
        s.created_at = new Date().toISOString();
        list.push(s);
      });
      localStorage.setItem('CBT_LOCAL_SOAL', JSON.stringify(list));
    } else {
      const { error } = await window.supabaseClient.from('soal').insert(soalList);
      if (error) throw error;
    }
  },

  // -------------------------------------------------------------
  // HARI EXAM RESULTS (HASIL UJIAN)
  // -------------------------------------------------------------
  async getHasilList() {
    if (this.isLocal()) {
      this.initLocalData();
      const hasil = JSON.parse(localStorage.getItem('CBT_LOCAL_HASIL')) || [];
      const peserta = JSON.parse(localStorage.getItem('CBT_LOCAL_PESERTA')) || [];
      
      // Mimic Joined Supabase results mapping
      return hasil.map(h => {
        const p = peserta.find(item => item.id === h.peserta_id);
        return {
          ...h,
          peserta: p ? {
            id: p.id,
            username: p.username,
            nama_lengkap: p.nama_lengkap,
            kelas: p.kelas,
            jurusan: p.jurusan
          } : null
        };
      });
    } else {
      const { data, error } = await window.supabaseClient
        .from('hasil_ujian')
        .select(`
          id,
          jumlah_benar,
          jumlah_salah,
          nilai,
          status_kelulusan,
          waktu_selesai,
          peserta:peserta_id (
            id,
            username,
            nama_lengkap,
            kelas,
            jurusan
          )
        `)
        .order('nilai', { ascending: false });
      if (error) throw error;
      return data;
    }
  },

  async checkExistingHasil(pesertaId) {
    if (this.isLocal()) {
      const list = JSON.parse(localStorage.getItem('CBT_LOCAL_HASIL')) || [];
      return list.find(h => h.peserta_id === pesertaId) || null;
    } else {
      const { data, error } = await window.supabaseClient
        .from('hasil_ujian')
        .select('*')
        .eq('peserta_id', pesertaId)
        .maybeSingle();
      if (error) throw error;
      return data;
    }
  },

  async insertHasil(pesertaId, benar, salah, nilai, status, start, end) {
    if (this.isLocal()) {
      const list = JSON.parse(localStorage.getItem('CBT_LOCAL_HASIL')) || [];
      
      // Prevent duplicates
      const exists = list.findIndex(h => h.peserta_id === pesertaId);
      const payload = {
        id: this.uuidv4(),
        peserta_id: pesertaId,
        jumlah_benar: benar,
        jumlah_salah: salah,
        nilai: nilai,
        status_kelulusan: status,
        waktu_mulai: start,
        waktu_selesai: end,
        created_at: new Date().toISOString()
      };

      if (exists !== -1) {
        list[exists] = payload;
      } else {
        list.push(payload);
      }
      localStorage.setItem('CBT_LOCAL_HASIL', JSON.stringify(list));
      return payload;
    } else {
      const { data, error } = await window.supabaseClient
        .from('hasil_ujian')
        .insert({
          peserta_id: pesertaId,
          jumlah_benar: benar,
          jumlah_salah: salah,
          nilai: nilai,
          status_kelulusan: status,
          waktu_mulai: start,
          waktu_selesai: end
        });
      if (error) throw error;
      return data;
    }
  },

  async resetHasilUjian(hasilId, pesertaId) {
    if (this.isLocal()) {
      // 1. Wipe hasil
      let list = JSON.parse(localStorage.getItem('CBT_LOCAL_HASIL')) || [];
      list = list.filter(h => h.id !== hasilId);
      localStorage.setItem('CBT_LOCAL_HASIL', JSON.stringify(list));

      // 2. Wipe answers
      let answers = JSON.parse(localStorage.getItem('CBT_LOCAL_JAWABAN')) || [];
      answers = answers.filter(a => a.peserta_id !== pesertaId);
      localStorage.setItem('CBT_LOCAL_JAWABAN', JSON.stringify(answers));

      // 3. Set status
      await this.updateStatusUjian(pesertaId, 'Belum Ujian');
    } else {
      // 1. Wipe answers
      const { error: ansErr } = await window.supabaseClient
        .from('jawaban_peserta')
        .delete()
        .eq('peserta_id', pesertaId);
      if (ansErr) throw ansErr;

      // 2. Wipe hasil
      const { error: hasilErr } = await window.supabaseClient
        .from('hasil_ujian')
        .delete()
        .eq('id', hasilId);
      if (hasilErr) throw hasilErr;

      // 3. Set status
      const { error: profileErr } = await window.supabaseClient
        .from('peserta')
        .update({ status_ujian: 'Belum Ujian' })
        .eq('id', pesertaId);
      if (profileErr) throw profileErr;
    }
  },

  async resetPesertaSesi(pesertaId) {
    if (this.isLocal()) {
      let answers = JSON.parse(localStorage.getItem('CBT_LOCAL_JAWABAN')) || [];
      answers = answers.filter(a => a.peserta_id !== pesertaId);
      localStorage.setItem('CBT_LOCAL_JAWABAN', JSON.stringify(answers));

      let hasil = JSON.parse(localStorage.getItem('CBT_LOCAL_HASIL')) || [];
      hasil = hasil.filter(h => h.peserta_id !== pesertaId);
      localStorage.setItem('CBT_LOCAL_HASIL', JSON.stringify(hasil));

      await this.updateStatusUjian(pesertaId, 'Belum Ujian');
    } else {
      await window.supabaseClient.from('jawaban_peserta').delete().eq('peserta_id', pesertaId);
      await window.supabaseClient.from('hasil_ujian').delete().eq('peserta_id', pesertaId);
      await window.supabaseClient.from('peserta').update({ status_ujian: 'Belum Ujian' }).eq('id', pesertaId);
    }
  },

  // -------------------------------------------------------------
  // STUDENT ANSWERS (JAWABAN PESERTA)
  // -------------------------------------------------------------
  async getJawabanList(pesertaId) {
    if (this.isLocal()) {
      const answers = JSON.parse(localStorage.getItem('CBT_LOCAL_JAWABAN')) || [];
      return answers.filter(a => a.peserta_id === pesertaId);
    } else {
      const { data, error } = await window.supabaseClient
        .from('jawaban_peserta')
        .select('*')
        .eq('peserta_id', pesertaId);
      if (error) throw error;
      return data;
    }
  },

  async syncJawaban(pesertaId, soalId, option, isCorrect, isRagu) {
    if (this.isLocal()) {
      const list = JSON.parse(localStorage.getItem('CBT_LOCAL_JAWABAN')) || [];
      const idx = list.findIndex(a => a.peserta_id === pesertaId && a.soal_id === soalId);
      const payload = {
        id: this.uuidv4(),
        peserta_id: pesertaId,
        soal_id: soalId,
        jawaban: option,
        benar: isCorrect,
        ragu_ragu: isRagu,
        created_at: new Date().toISOString()
      };

      if (idx !== -1) {
        list[idx] = payload;
      } else {
        list.push(payload);
      }
      localStorage.setItem('CBT_LOCAL_JAWABAN', JSON.stringify(list));
      return payload;
    } else {
      const { data, error } = await window.supabaseClient
        .from('jawaban_peserta')
        .upsert({
          peserta_id: pesertaId,
          soal_id: soalId,
          jawaban: option,
          benar: isCorrect,
          ragu_ragu: isRagu,
          created_at: new Date().toISOString()
        }, { onConflict: 'peserta_id,soal_id' });
      if (error) throw error;
      return data;
    }
  },

  // -------------------------------------------------------------
  // LOGIN / AUTH SIMULATION (LOCAL OR CLOUD)
  // -------------------------------------------------------------
  async loginAdmin(email, password) {
    if (this.isLocal()) {
      // Mock local admin check
      if (email === 'admin@smkn1lempuing.sch.id' && password === 'admin123') {
        const adminUser = { id: 'admin-uuid-local', email: email, role: 'admin' };
        sessionStorage.setItem('CBT_SESSION', JSON.stringify(adminUser));
        return adminUser;
      } else {
        throw new Error("Email atau Password Admin salah (Demo mode admin: admin@smkn1lempuing.sch.id / admin123).");
      }
    } else {
      return await Auth.loginAdmin(email, password);
    }
  },

  async loginPeserta(username, password) {
    if (this.isLocal()) {
      this.initLocalData();
      const list = JSON.parse(localStorage.getItem('CBT_LOCAL_PESERTA')) || [];
      const student = list.find(p => p.username === username);
      if (!student) {
        throw new Error("Username tidak ditemukan.");
      }

      const inputHash = await this.sha256(password);
      if (student.password_hash !== inputHash) {
        throw new Error("Password Peserta salah (Demo mode password: '123456').");
      }

      const sessionObj = { id: student.id, email: `${username}@cbt.smkn1lempuing.sch.id`, role: 'peserta', profile: student };
      sessionStorage.setItem('CBT_SESSION', JSON.stringify(sessionObj));
      return sessionObj;
    } else {
      return await Auth.loginPeserta(username, password);
    }
  },

  async checkSession(role) {
    if (this.isLocal()) {
      const sess = sessionStorage.getItem('CBT_SESSION');
      const loginPage = role === 'admin' ? 'login-admin.html' : 'login.html';
      if (!sess) {
        window.location.href = loginPage;
        return null;
      }
      const user = JSON.parse(sess);
      if (user.role !== role) {
        window.location.href = `${loginPage}?error=unauthorized_${role}`;
        return null;
      }
      return user.role === 'peserta' ? { user: user, profile: user.profile } : user;
    } else {
      return await Auth.checkSession(role);
    }
  },

  async logout() {
    sessionStorage.removeItem('CBT_SESSION');
    await Auth.logout();
  }
};

window.DB = DB;
