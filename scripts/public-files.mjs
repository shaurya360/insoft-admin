// Keep build output and the local server on the same explicit asset list.
const pages = ['login', 'dashboard', 'quotation', 'money', 'vendors', 'enquiries'];
export const publicFiles = new Set([
  'index.html', 'offline.html', 'logo.jpg', 'manifest.webmanifest', 'sw.js',
  ...pages.flatMap(page => [page + '.html', 'js/pages/' + page + '.js']),
  'js/config.js', 'js/entities.js', 'js/layout.js', 'js/pwa.js',
  'js/quotation-email.js',
  'js/quotation-generator.js', 'js/session.js', 'js/supabase.js', 'js/ui.js',
  'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
  'css/app.css', 'css/base.css', 'css/quotation.css',
]);
