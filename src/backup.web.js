// Backup in the browser / PWA: the share sheet (iOS → Save to Files) or a download, and a file input to read it back.
// Same file format as backup.js, so a backup from the native app restores here and the other way round.
import { t } from './i18n';

export const backupAvailable = () => true;

const fileName = (d = new Date()) =>
  `pawket-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;

export async function shareBackup(backup) {
  const file = new File([JSON.stringify(backup)], fileName(), { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: t('Архив на Pawket') });
      return;
    } catch (e) {
      if (e?.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: file.name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

const chooseFile = () =>
  new Promise((resolve) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
    input.onchange = () => resolve(input.files?.[0] || null);
    // iOS gives no event on cancel; the promise then simply never settles, which is harmless here
    input.oncancel = () => resolve(null);
    input.click();
  });

export async function pickBackup() {
  const file = await chooseFile();
  if (!file) return null;
  let parsed;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw new Error(t('Файлът не може да се прочете. Избери архив, запазен от Pawket (.json).'));
  }
  if (parsed?.app !== 'pawket' || !Array.isArray(parsed?.data?.expenses)) {
    throw new Error(t('Това не е архив на Pawket. Избери файл, запазен с „Запази архив“.'));
  }
  return parsed;
}
