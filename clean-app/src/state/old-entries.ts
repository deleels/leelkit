const OLD_KEYS = [
  'favorites', 'recents', 'theme', 'locale', 'sidebar_collapsed', 'support_dismissed',
  'latex_active_project', 'latex_notice_dismissed', 'latex_online_packages'
].flatMap((name) => [`tb_${name}`, `jk_${name}`]);
const OLD_DATABASES = ['leelkit-local-db', 'toolbox-local-db', 'jellykit-local-db'];

export function deleteOldEntries(): void {
  try {
    for (const key of OLD_KEYS) localStorage.removeItem(key);
  } catch {
  }
  try {
    for (const name of OLD_DATABASES) indexedDB.deleteDatabase(name);
  } catch {
  }
}
