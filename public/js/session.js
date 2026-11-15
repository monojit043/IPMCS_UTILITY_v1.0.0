// Who is using this IPMCS page — loaded in <head> of workspace.html and pid-viewer.html.
// The shared single sign-on cookie (eil_sso, set by the gateway or any module) is the only
// proof of who is signed in. This tab's IPMCS session (sessionStorage) is used only while it
// belongs to that same person:
//   - nobody signed in (signed out anywhere, or expired)   → the sign-in page
//   - another person signed in on this browser              → this tab's session is dropped and
//                                                             the sign-in page opens IPMCS for them
//   - same person                                           → the page is shown
// Checked when the page loads, whenever the tab is shown again, and after any API call is
// refused as signed out (js/data.js). The page stays hidden until the first check is done.
(function () {
  'use strict';

  const KEYS = ['ipmcs_token', 'ipmcs_user', 'ipmcs_unit', 'ipmcs_folder', 'ipmcs_pending_assignment'];
  const clear = () => KEYS.forEach((k) => sessionStorage.removeItem(k));
  const read = (k) => { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch (e) { return null; } };

  // Employee ID this tab's IPMCS session belongs to (or is choosing a job for)
  function mine() {
    const user = read('ipmcs_user');
    if (user && user.empId && sessionStorage.getItem('ipmcs_token')) return String(user.empId).toUpperCase();
    const pending = read('ipmcs_pending_assignment');
    return pending && pending.empId ? String(pending.empId).toUpperCase() : null;
  }

  const hide = document.createElement('style');
  hide.textContent = 'body{visibility:hidden!important}';
  document.head.appendChild(hide);
  const show = () => hide.remove();
  setTimeout(show, 6000);   // never leave a blank page if the server is slow

  let leaving = false;
  function toSignIn() {
    if (leaving) return;
    leaving = true;
    clear();
    location.replace('index.html');   // signs in again from the cookie, or shows the form
  }

  async function whoami() {
    const res = await fetch('/api/auth/whoami', { cache: 'no-store' });
    if (!res.ok) throw new Error('whoami ' + res.status);
    const { empId } = await res.json();
    return empId ? String(empId).toUpperCase() : null;
  }

  let checking = null;
  function check() {
    if (checking || leaving) return checking;
    checking = (async () => {
      try {
        const now = await whoami();
        if (!now || now !== mine()) return toSignIn();
        show();
      } catch (e) {
        show();   // server unreachable: the page's own calls show the error
      } finally {
        checking = null;
      }
    })();
    return checking;
  }

  // An API call was refused as signed out: nobody / another person signed in, or this tab's
  // IPMCS token ran out. The sign-in page sorts it out (fresh session from the cookie, or the form).
  const recheck = toSignIn;

  window.IPMCS_SESSION = { check, recheck, clear };
  check();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  window.addEventListener('pageshow', (e) => { if (e.persisted) check(); });   // back / forward cache
})();
