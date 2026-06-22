// Supabase client initialization wrapper

(function () {
  // Load saved credentials from localStorage
  const savedUrl = localStorage.getItem('CBT_SUPABASE_URL');
  const savedKey = localStorage.getItem('CBT_SUPABASE_ANON_KEY');

  // Fallback to config.js defaults
  const defaultUrl = window.CBT_DEFAULT_SUPABASE_URL || "";
  const defaultKey = window.CBT_DEFAULT_SUPABASE_KEY || "";

  let finalUrl = (savedUrl || defaultUrl).trim();
  const finalKey = (savedKey || defaultKey).trim();

  if (finalUrl) {
    // Clean trailing slashes and common path suffixes like /rest/v1 or /auth/v1
    finalUrl = finalUrl.replace(/\/+$/, "");
    finalUrl = finalUrl.replace(/\/rest\/v1$/, "");
    finalUrl = finalUrl.replace(/\/auth\/v1$/, "");
    finalUrl = finalUrl.replace(/\/+$/, "");
    // Ensure protocol exists for supabase domains
    if (finalUrl.includes("supabase.co") && !/^https?:\/\//i.test(finalUrl)) {
      finalUrl = "https://" + finalUrl;
    }
  }

  // Update localStorage automatically if the values were malformed
  if (savedUrl && savedUrl !== finalUrl) {
    localStorage.setItem('CBT_SUPABASE_URL', finalUrl);
  }
  if (savedKey && savedKey !== finalKey) {
    localStorage.setItem('CBT_SUPABASE_ANON_KEY', finalKey);
  }

  window.CBT_CONFIG = {
    url: finalUrl,
    key: finalKey,
    isConfigured: !!(finalUrl && finalKey)
  };

  if (window.CBT_CONFIG.isConfigured) {
    try {
      if (window.supabase) {
        window.supabaseClient = window.supabase.createClient(finalUrl, finalKey);
      } else {
        console.error("Supabase SDK is not loaded. Make sure to include the script tag.");
      }
    } catch (e) {
      console.error("Error creating Supabase client:", e);
    }
  } else {
    window.supabaseClient = null;
    console.warn("Supabase credentials not found. Set them in config.js or through the Admin Setup dashboard.");
  }
})();
