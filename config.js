/* Deploy config — no secrets here.
 *
 * Vercel (recommended): leave __API_BASE__ empty and set vercel.json rewrite
 *   so /api/* proxies to your Render backend. Zero frontend env needed.
 *
 * Direct cross-origin: set the full Render URL, e.g.
 *   window.__API_BASE__ = 'https://your-service.onrender.com';
 * and set FRONTEND_ORIGIN on Render to your Vercel URL.
 */
window.__API_BASE__ = window.__API_BASE__ || '';
