export async function api(channel, ...args) {
  const res = await window.rasd.call(channel, ...args);
  if (res && res.ok) return res.data;
  const err = new Error((res && res.code) || 'UNEXPECTED_ERROR');
  err.code = (res && res.code) || 'UNEXPECTED_ERROR';
  err.data = (res && res.data) || {};
  throw err;
}
export const onKioskExitRequest = (cb) => (window.rasd && window.rasd.onKioskExitRequest ? window.rasd.onKioskExitRequest(cb) : () => {});
