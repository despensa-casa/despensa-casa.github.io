/* Claro u oscuro, guardado en cada móvil. Va en la cabecera y sin «module» para que no asome el otro tono al abrir. */
window.tema = {
  get() { try { const v = JSON.parse(localStorage.getItem('despensa.tema')); return v === 'light' || v === 'dark' ? v : 'auto'; } catch { return 'auto'; } },
  put() {
    const v = this.get(), root = document.documentElement; if (v === 'auto') delete root.dataset.theme; else root.dataset.theme = v;
    document.querySelectorAll('meta[name=theme-color]').forEach(m => { const own = m.dataset.de ||= /dark/.test(m.media) ? 'dark' : 'light'; m.media = v === 'auto' ? `(prefers-color-scheme: ${own})` : v === own ? 'all' : 'not all'; });
  },
  set(v) { try { localStorage.setItem('despensa.tema', JSON.stringify(v)); } catch { /* sin memoria dura hasta cerrar */ } this.put(); }
};
window.tema.put();
