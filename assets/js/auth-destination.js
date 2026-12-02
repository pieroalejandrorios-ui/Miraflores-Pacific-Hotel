const allowedPaths = new Set(['/pages/reservar.html', '/pages/libro-reclamaciones.html', '/pages/mi-cuenta.html']);
const roomTypes = new Set(['matrimonial-170', 'matrimonial-200', 'cuadruple-280']);

// Solo devuelve destinos internos conocidos, conservando la habitación elegida.
export function authDestination(value) {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return '/pages/mi-cuenta.html';
  try {
    const url = new URL(value, 'https://hotel.example');
    if (url.origin !== 'https://hotel.example' || !allowedPaths.has(url.pathname)) return '/pages/mi-cuenta.html';
    const room = url.searchParams.get('tipo');
    return url.pathname + (url.pathname === '/pages/reservar.html' && roomTypes.has(room) ? '?tipo=' + room : '');
  } catch {
    return '/pages/mi-cuenta.html';
  }
}
