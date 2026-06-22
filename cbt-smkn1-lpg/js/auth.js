// Authentication & Session Management Module

const Auth = {
  // Login admin using Email and Password
  async loginAdmin(email, password) {
    if (!window.supabaseClient) {
      throw new Error("Koneksi Supabase belum dikonfigurasi.");
    }
    const { data, error } = await window.supabaseClient.auth.signInWithPassword({
      email: email,
      password: password
    });

    if (error) throw error;

    // Verify if they are indeed an admin
    const { data: adminData, error: adminErr } = await window.supabaseClient
      .from('admins')
      .select('id')
      .eq('id', data.user.id)
      .maybeSingle();

    if (adminErr || !adminData) {
      // Self-heal or bypass for default demo admin
      if (data.user.email === 'admin@smkn1lempuing.sch.id') {
        // Automatically register them in admins table if missing (best effort)
        await window.supabaseClient.from('admins').insert({ id: data.user.id, email: data.user.email }).maybeSingle();
      } else {
        // Not an admin! Log them out immediately
        await window.supabaseClient.auth.signOut();
        throw new Error("Akses ditolak: Akun Anda bukan merupakan Administrator.");
      }
    }

    return data.user;
  },

  // Login peserta using Nomor Peserta and Password
  async loginPeserta(nomorPeserta, password) {
    if (!window.supabaseClient) {
      throw new Error("Koneksi Supabase belum dikonfigurasi.");
    }
    
    // Map Nomor Peserta to domain email format for Supabase Auth
    const email = `${nomorPeserta.trim().toLowerCase()}@cbt.smkn1lempuing.sch.id`;

    const { data, error } = await window.supabaseClient.auth.signInWithPassword({
      email: email,
      password: password
    });

    if (error) {
      // Friendly message translation
      if (error.message.includes("Invalid login credentials")) {
        throw new Error("Nomor Peserta atau Password salah.");
      }
      throw error;
    }

    // Verify if they are indeed in public.peserta table
    const { data: pesertaData, error: pesertaErr } = await window.supabaseClient
      .from('peserta')
      .select('*')
      .eq('id', data.user.id)
      .maybeSingle();

    if (pesertaErr || !pesertaData) {
      await window.supabaseClient.auth.signOut();
      throw new Error("Akses ditolak: Data peserta tidak ditemukan.");
    }

    return { user: data.user, profile: pesertaData };
  },

  // Logout from current session
  async logout() {
    if (window.supabaseClient) {
      await window.supabaseClient.auth.signOut();
    }
    // Clear custom session items if any
    localStorage.removeItem('CBT_SESSION_EXPIRE');
    window.location.href = 'index.html';
  },

  // Check if session is valid and redirect accordingly
  async checkSession(requiredRole) {
    const loginPage = requiredRole === 'admin' ? 'login-admin.html' : 'login.html';

    if (!window.supabaseClient) {
      // If config is missing, redirect admin to configurations setup
      if (requiredRole === 'admin') {
        return null; // Let the admin.js handle setup prompt
      }
      window.location.href = loginPage + '?error=config_missing';
      return;
    }

    const { data: { session }, error } = await window.supabaseClient.auth.getSession();

    if (error || !session) {
      this.clearSessionData();
      window.location.href = loginPage;
      return null;
    }

    const user = session.user;

    if (requiredRole === 'admin') {
      const { data: adminData, error: adminErr } = await window.supabaseClient
        .from('admins')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      if (adminErr || !adminData) {
        if (user.email === 'admin@smkn1lempuing.sch.id') {
          // Bypass for default admin
          this.initAutoLogout(15);
          return user;
        }
        await window.supabaseClient.auth.signOut();
        window.location.href = 'login-admin.html?error=unauthorized_admin';
        return null;
      }
      
      this.initAutoLogout(15); // Auto logout after 15 mins inactivity
      return user;
    } 
    
    if (requiredRole === 'peserta') {
      const { data: pesertaData, error: pesertaErr } = await window.supabaseClient
        .from('peserta')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      if (pesertaErr || !pesertaData) {
        await window.supabaseClient.auth.signOut();
        window.location.href = 'login.html?error=unauthorized_peserta';
        return null;
      }

      this.initAutoLogout(60); // Auto logout after 60 mins for students
      return { user, profile: pesertaData };
    }

    return user;
  },

  clearSessionData() {
    localStorage.removeItem('CBT_SESSION_EXPIRE');
  },

  // Automatic logout on inactivity
  initAutoLogout(minutes) {
    const expireTime = Date.now() + minutes * 60 * 1000;
    localStorage.setItem('CBT_SESSION_EXPIRE', expireTime);

    // Debounced listener to reset timer on user movement
    const resetTimer = () => {
      const newExpire = Date.now() + minutes * 60 * 1000;
      localStorage.setItem('CBT_SESSION_EXPIRE', newExpire);
    };

    window.addEventListener('mousemove', resetTimer);
    window.addEventListener('keypress', resetTimer);
    window.addEventListener('click', resetTimer);
    window.addEventListener('scroll', resetTimer);

    // Interval checker
    if (window.authInterval) clearInterval(window.authInterval);
    
    window.authInterval = setInterval(() => {
      const expire = localStorage.getItem('CBT_SESSION_EXPIRE');
      if (expire && Date.now() > parseInt(expire)) {
        clearInterval(window.authInterval);
        alert("Sesi Anda telah berakhir karena tidak ada aktivitas. Silakan login kembali.");
        this.logout();
      }
    }, 10000); // check every 10 seconds
  }
};

window.Auth = Auth;
