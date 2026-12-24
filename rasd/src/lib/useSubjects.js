import { useCallback, useState } from 'react';

/** The chosen subjects of a page (null = all), remembered on this device. */
export default function useSubjects(page) {
  const key = `rasd.subjects.${page}`;
  const [value, setValue] = useState(() => { try { const v = JSON.parse(localStorage.getItem(key)); return Array.isArray(v) ? v : null; } catch (_) { return null; } });
  const set = useCallback((v) => { setValue(v); try { if (v) localStorage.setItem(key, JSON.stringify(v)); else localStorage.removeItem(key); } catch (_) { /* ignore */ } }, [key]);
  const matches = useCallback((r) => !value || value.includes(r.subject || ''), [value]);
  return [value, set, matches];
}
