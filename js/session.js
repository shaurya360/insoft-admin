// Shared by tabs. Enforce the deadline before Supabase can restore a saved session.
const authKey = 'insoft-admin-auth';
const activityKey = authKey + '-activity';
const timeout = 10 * 24 * 60 * 60_000;
const warning = 2 * 60_000;

function remaining() {
  const last = Number(localStorage.getItem(activityKey));
  const now = Date.now();
  return last > 0 && last <= now ? last + timeout - now : 0;
}

export function forgetSession() {
  localStorage.removeItem(authKey);
  localStorage.removeItem(activityKey);
}

export function recordActivity() {
  localStorage.setItem(activityKey, String(Date.now()));
}

if (localStorage.getItem(authKey) && remaining() <= 0) forgetSession();

export function guardSession(expire) {
  let ending = false;
  const notice = document.createElement('button');
  notice.type = 'button';
  notice.className = 'btn btn-primary';
  notice.style.cssText = 'position:fixed;top:16px;left:50%;transform:translateX(-50%);z-index:10000;white-space:normal';
  notice.textContent = 'Signing out soon due to inactivity. Click to stay signed in.';
  notice.hidden = true;
  document.body.append(notice);

  function check(event) {
    if (ending) return;
    const left = remaining();
    if (left <= 0 || !localStorage.getItem(authKey)) {
      ending = true;
      expire();
      return;
    }
    if (event?.isTrusted && ['pointerdown','keydown','wheel','input'].includes(event.type) && left < timeout - 5000) {
      recordActivity();
      notice.hidden = true;
    } else {
      notice.hidden = left > warning;
    }
  }

  for (const event of ['pointerdown','keydown','wheel','input','focus','pageshow','storage']) {
    window.addEventListener(event, check, { capture: true, passive: true });
  }
  document.addEventListener('visibilitychange', check);
  setInterval(check, 5000);
  check();
}
