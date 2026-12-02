import {session, api, message} from './api.js';

let modal;
let opener;
let submitting = false;

function switchPanel(mode, focus = true) {
  const registering = mode === 'register';
  modal.querySelector('#auth-modal-title').textContent = registering ? 'Crea tu cuenta' : 'Bienvenido de nuevo';
  modal.querySelector('[data-auth-intro]').textContent = registering ? 'Tu próxima estancia empieza aquí.' : 'Inicia sesión para planificar tu próxima estancia.';
  for (const panel of modal.querySelectorAll('[data-auth-panel]')) panel.hidden = panel.dataset.authPanel !== mode;
  for (const button of modal.querySelectorAll('.auth-modal-tabs button')) button.setAttribute('aria-pressed', String(button.dataset.authSwitch === mode));
  if (focus) modal.querySelector(`[data-auth-panel="${mode}"] input`).focus();
}

export function openAuth(mode = 'login') {
  if (!modal) return;
  if (!modal.open) {
    opener = document.activeElement;
    for (const room of document.querySelectorAll('.room-dialog[open]')) room.close();
    modal.showModal();
    document.documentElement.classList.add('auth-modal-open');
  }
  switchPanel(mode === 'register' ? 'register' : 'login');
}

export function initAuthModal() {
  modal = document.querySelector('#auth-modal');
  if (!modal) return;
  for (const button of modal.querySelectorAll('[data-auth-switch]')) button.addEventListener('click', () => {
    if (!submitting) switchPanel(button.dataset.authSwitch);
  });
  modal.querySelector('[data-auth-close]').addEventListener('click', () => { if (!submitting) modal.close(); });
  modal.addEventListener('cancel', event => { if (submitting) event.preventDefault(); });
  let outside = false;
  modal.addEventListener('pointerdown', event => { outside = event.target === modal; });
  modal.addEventListener('click', event => {
    if (outside && event.target === modal && !submitting) modal.close();
    outside = false;
  });
  modal.addEventListener('close', () => {
    document.documentElement.classList.remove('auth-modal-open');
    for (const form of modal.querySelectorAll('form')) form.reset();
    for (const notice of modal.querySelectorAll('[data-auth-message]')) message(notice, '');
    if (opener?.getClientRects().length) opener.focus({preventScroll: true});
  });
  for (const form of modal.querySelectorAll('[data-auth-form]')) form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submitting || !form.reportValidity()) return;
    const notice = form.querySelector('[data-auth-message]');
    submitting = true;
    for (const button of modal.querySelectorAll('button')) button.disabled = true;
    message(notice, 'Comprobando tus datos…');
    try {
      await api('/api/auth/' + form.dataset.authForm, {method: 'POST', body: Object.fromEntries(new FormData(form))});
      form.reset();
      location.assign('/index.html');
    } catch (error) {
      message(notice, error.message, true);
      submitting = false;
      for (const button of modal.querySelectorAll('button')) button.disabled = false;
    }
  });
  // Evita abandonar la página mientras se comprueba la sesión.
  document.addEventListener('click', async event => {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[href]');
    if (!link || link.hasAttribute('download') || link.target === '_blank') return;
    const url = new URL(link.href, location.origin);
    if (url.origin !== location.origin) return;
    const authMode = link.dataset.authOpen;
    const booking = url.pathname === '/pages/reservar.html';
    if (!authMode && !booking && !link.hasAttribute('data-account-link')) return;
    event.preventDefault();
    const notice = modal.querySelector('[data-auth-panel="login"] [data-auth-message]');
    try {
      const state = await session();
      if (!state.user) {
        for (const menu of document.querySelectorAll('[data-user-menu]')) menu.open = false;
        openAuth(authMode || 'login');
        return;
      }
      if (link.hasAttribute('data-account-link')) location.assign(state.user.role === 'admin' ? '/pages/admin.html' : '/pages/mi-cuenta.html');
      else location.assign(booking ? url.pathname + url.search : '/index.html');
    } catch (error) {
      openAuth('login');
      message(notice, error.message, true);
    }
  });
  const mode = new URLSearchParams(location.search).get('acceso');
  if (mode === 'login' || mode === 'register') {
    session().then(state => {
      if (state.user) location.replace('/index.html');
      else openAuth(mode);
    }).catch(error => {
      openAuth(mode);
      message(modal.querySelector(`[data-auth-panel="${mode}"] [data-auth-message]`), error.message, true);
    });
  }
}
