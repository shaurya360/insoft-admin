import { openModal } from './ui.js';

const scope = 'https://www.googleapis.com/auth/gmail.compose';
const gmail = 'https://mail.google.com/mail/';
const encode = text => btoa(Array.from(new TextEncoder().encode(text), c => String.fromCharCode(c)).join(''));
const wrap = data => data.match(/.{1,76}/g)?.join('\r\n') || '';

export function draftMessage({ to, subject, body, filename, pdf64 }) {
  if (to && !/^[^\s@<>,;]+@[^\s@<>,;]+$/.test(to)) throw new Error('Invalid recipient');
  const boundary = 'insoft_' + crypto.randomUUID();
  const mime = [
    ...(to ? ['To: ' + to] : []),
    'Subject: =?UTF-8?B?' + encode(subject) + '?=',
    'MIME-Version: 1.0',
    'Content-Type: multipart/mixed; boundary="' + boundary + '"', '',
    '--' + boundary,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64', '', wrap(encode(body)),
    '--' + boundary,
    'Content-Type: application/pdf',
    'Content-Disposition: attachment; filename="' + filename.replace(/[^\w.-]/g, '_') + '"',
    'Content-Transfer-Encoding: base64', '', wrap(pdf64),
    '--' + boundary + '--', ''
  ].join('\r\n');
  // All non-ASCII message fields are MIME encoded above.
  return btoa(mime).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export function composeURL({to,subject,body}, web) {
  const fields = 'subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
  if (!web) return 'mailto:' + encodeURIComponent(to) + '?' + fields;
  return gmail + '?view=cm&fs=1&to=' + encodeURIComponent(to) + '&su=' +
    encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
}

function googleLogin(id) {
  return new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: id, scope, include_granted_scopes: false,
      callback: r => r.access_token ? resolve(r) : reject(new Error('Google authorization cancelled')),
      error_callback: reject,
    });
    client.requestAccessToken({prompt:'select_account'});
  });
}

function asBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function emailDocument({type,reference,makePDF}) {
  const filename = [type, reference].filter(Boolean).join('_').replace(/[^\w.-]/g, '_') + '.pdf';
  const modal = openModal({
    title: 'Email ' + type,
    subtitle: 'Review your draft and choose the sending account in your email app.',
    body: '<div class="email-options">' +
      '<label>To (optional)<input class="input" type="email" autocomplete="off" placeholder="Customer email"></label>' +
      '<label>Subject<input class="input" type="text" maxlength="180"></label>' +
      '<label>Message<textarea class="input" rows="7"></textarea></label>' +
      '<p role="status" aria-live="polite">Preparing PDF…</p>' +
      '<div class="email-actions"></div>' +
      '<p class="muted small" data-help></p></div>',
    footer: '<button class="btn" type="button" data-close>Close</button>',
  });
  const [recipient, subject, message] = modal.body.querySelectorAll('input, textarea');
  const status = modal.body.querySelector('[role=status]');
  const actions = modal.body.querySelector('.email-actions');
  const help = modal.body.querySelector('[data-help]');
  const controller = new AbortController();
  const close = () => modal.close();
  window.addEventListener('session-ending', close);
  modal.onClose(() => {
    controller.abort();
    window.removeEventListener('session-ending', close);
  });
  subject.value = [type, reference, 'INSOFT Technology'].filter(Boolean).join(' - ');
  message.value = 'Dear Sir/Madam,\n\nPlease find attached our ' + type.toLowerCase() +
    (reference ? ' (' + reference + ')' : '') +
    '. Please let us know if you have any questions.\n\nRegards,\nINSOFT TECHNOLOGY';
  function action(label, run, primary = false) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = primary ? 'btn btn-primary' : 'btn';
    button.textContent = label;
    button.onclick = async () => {
      if (!recipient.reportValidity()) return;
      button.disabled = true;
      try {
        await run({to:recipient.value.trim(),subject:subject.value,body:message.value});
      } catch (error) {
        status.textContent = error.name === 'AbortError' ? 'Sharing cancelled.' :
          'Could not complete this action. Check your drafts before retrying or attach the PDF manually.';
      } finally {
        if (button.isConnected) button.disabled = false;
      }
    };
    actions.append(button);
    return button;
  }

  async function prepare() {
    const pdf = await makePDF();
    if (!modal.dialog.open) return;
    const file = new File([pdf.output('blob')], filename, {type:'application/pdf'});
    status.textContent = 'Ready • ' + filename;
    if (navigator.share && navigator.canShare?.({files:[file]})) {
      action('Share PDF with email app', ({subject,body}) =>
        navigator.share({files:[file],title:subject,text:body}), true);
      help.textContent = 'Sharing attaches the PDF. Select Gmail or another email app and enter the recipient there. Your device may omit the subject or message. ';
    }
    const id = window.APP_CONFIG.GOOGLE_CLIENT_ID;
    if (id) {
      const draft = action('Create Gmail draft with PDF', async fields => {
        const auth = await googleLogin(id);
        if (!modal.dialog.open) return;
        const raw = draftMessage({...fields,filename,pdf64:await asBase64(file)});
        const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/drafts', {
          method:'POST', signal:controller.signal,
          headers:{Authorization:'Bearer ' + auth.access_token,'Content-Type':'application/json'},
          body:JSON.stringify({message:{raw}}),
        });
        if (!response.ok) throw new Error('Draft creation failed');
        const link = document.createElement('a');
        link.href = gmail + (String(auth.authuser).match(/^\d+$/) ? 'u/' + auth.authuser + '/' : '') + '#drafts';
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'Open Gmail drafts';
        status.replaceChildren('Draft saved with the PDF. Check the selected Gmail account. ',link);
        draft.remove();
      }, true);
      if (!window.google?.accounts?.oauth2) {
        draft.disabled = true;
        const script = document.createElement('script');
        script.src = 'https://accounts.google.com/gsi/client';
        script.onload = () => { draft.disabled = false; };
        script.onerror = () => { draft.remove(); status.textContent = 'Google sign-in unavailable. Use a download option below.'; };
        document.head.append(script);
      }
    }
    for (const web of [true,false]) {
      action(web ? 'Download + open Gmail' : 'Download + other email', fields => {
        pdf.save(filename);
        const url = composeURL(fields,web);
        if (web) window.open(url,'_blank','noopener,noreferrer');
        else window.location.href = url;
        status.textContent = 'Attach ' + filename + ' from Downloads before sending.';
      });
    }
    help.textContent += 'Both download options require attaching the file manually. Emailing does not save the document or change its reference number.';
  }
  prepare().catch(() => {status.textContent = 'PDF generation failed. Close this window and check the document before retrying.';});
}
