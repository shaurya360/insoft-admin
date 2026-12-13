// Supabase client + authentication guard shared by every page.
// Requires (classic scripts, loaded before this module):
//   https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js
//   js/config.js  (generated from .env — see README)

import { forgetSession, guardSession } from './session.js';
const cfg = window.APP_CONFIG || {};

function fatal(message) {
  document.documentElement.classList.remove('auth-pending');
  document.body.innerHTML = `
    <div class="card fatal">
      <h2 style="font-size:18px;margin-bottom:8px">Application not configured</h2>
      <p class="muted" style="margin:0"></p>
    </div>`;
  document.querySelector('.fatal p').textContent = message;
  throw new Error(message);
}

if (!window.supabase?.createClient) fatal('Could not load the Supabase library. Check your internet connection and reload.');
if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY || /YOUR_/.test(cfg.SUPABASE_URL + cfg.SUPABASE_ANON_KEY)) {
  fatal('Missing Supabase settings. Create .env from .env.example and run npm run config.');
}

export const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'insoft-admin-auth' },
});

const PAGES = /^(dashboard|quotation|money|vendors|enquiries)\.html(\?[^#]*)?(#.*)?$/;

/** Only allow redirects to our own pages (no open redirects). */
export function safeNext(next) {
  return next && PAGES.test(next) ? next : 'dashboard.html';
}

function currentPage() {
  const file = location.pathname.split('/').pop() || 'dashboard.html';
  return file + location.search + location.hash;
}

let session = null;
let role = null;

/**
 * Ensures a signed-in user with a role (admin or employee). Redirects to the
 * login page otherwise. With { adminOnly: true }, employees are sent to the
 * dashboard. Resolves with the session; reveals the page.
 */
export async function requireUser({ adminOnly = false } = {}) {
  const { data } = await sb.auth.getSession();
  session = data.session;
  if (!session) {
    location.replace('login.html?next=' + encodeURIComponent(currentPage()));
    return new Promise(() => {});
  }
  const { data: myRole, error } = await sb.rpc('my_role');
  if (error) {
    // Expired / revoked refresh token → back to login. Anything else: show it.
    if (error.code === 'PGRST301' || /JWT|token/i.test(error.message)) {
      await sb.auth.signOut();
      location.replace('login.html?next=' + encodeURIComponent(currentPage()));
      return new Promise(() => {});
    }
    fatal('Could not verify your access. Check your connection and reload.');
  }
  if (!myRole) {
    await sb.auth.signOut();
    location.replace('login.html?denied=1');
    return new Promise(() => {});
  }
  role = myRole;
  if (adminOnly && role !== 'admin') {
    location.replace('dashboard.html?restricted=1');
    return new Promise(() => {});
  }
  sb.auth.onAuthStateChange((event, s) => {
    if (event === 'SIGNED_OUT' || !s) leavePage();
    else if (s.user.id !== session.user.id) leavePage();
  });
  document.documentElement.classList.remove('auth-pending');
  document.documentElement.dataset.role = role;
  guardSession(() => logout('local'));
  return session;
}

/** 'admin' | 'employee' (after requireUser). */
export const currentRole = () => role;
export const isAdmin = () => role === 'admin';

export function currentUser() {
  return session?.user ?? null;
}

let leaving = false;
function leavePage() {
  if (leaving) return;
  leaving = true;
  document.documentElement.hidden = true;
  window.dispatchEvent(new Event('session-ending'));
  location.replace('login.html');
}

export async function logout(scope = 'global') {
  if (leaving) return;
  document.documentElement.hidden = true;
  window.dispatchEvent(new Event('session-ending'));
  try {
    await Promise.race([sb.auth.signOut({ scope }), new Promise(resolve => setTimeout(resolve, 3000))]);
  } finally {
    forgetSession();
    leavePage();
  }
}
