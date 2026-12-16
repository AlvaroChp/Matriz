// Trazos de los controles, dibujados en una cuadrícula de 24 unidades.
const trazos = {
  ayuda: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4 2c-1 .7-1.5 1-1.5 2.1M12 16h.01"/>',
  entrar: '<path d="M14 4h5a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-5M4 12h11m-5-5 5 5-5 5"/>',
  persona: '<circle cx="12" cy="8" r="4"/><path d="M4.5 21v-2a5 5 0 0 1 5-5h5a5 5 0 0 1 5 5v2"/>',
  robot: '<rect x="4" y="7" width="16" height="13" rx="4"/><path d="M12 3v4M10.8 3h2.4M2 12v3m20-3v3M9 12v2m6-2v2"/>',
  fuerza: '<path d="M13.5 2 4 13h7l-.5 9L20 11h-7z"/>',
  fichas: '<path d="m2 8 10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5"/>',
  reiniciar: '<path d="M3 4v6h6M3.3 10a9 9 0 1 1 1.4 7"/>',
  inicio: '<path d="m11 5-7 7 7 7M4 12h16"/>',
  cursor: '<path d="m8 8 12.5 4-5.2 2.3 5.2 5.2-1 1-5.2-5.2L12 20.5zM3 3l2 2M2 10h2M10 2v2M4 16l1.5-1.5M16 4l-1.5 1.5"/>',
  mas: '<path d="M12 4v16M4 12h16"/>',
  copa: '<path d="M6 3h12v5a6 6 0 0 1-12 0zM6 5H2v1q0 6 5 6m11-7h4v1q0 6-5 6M12 14v6m-5 1h10"/>'
}

export function icono(nombre) {
  return '<svg aria-hidden="true" viewBox="0 0 24 24">' + trazos[nombre] + '</svg>'
}
