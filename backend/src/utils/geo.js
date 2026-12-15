import { HttpError } from './http.js';

// Se true (padrão), a batida exige localização do aparelho
export const exigirLocalizacao = () => process.env.EXIGIR_LOCALIZACAO !== 'false';

// Se true, recusa a batida fora dos locais cadastrados. Padrão: só sinaliza.
export const bloquearForaDoLocal = () => process.env.BLOQUEAR_FORA_DO_LOCAL === 'true';

// Distância em metros entre dois pontos (fórmula de Haversine)
export function distanciaMetros(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const rad = (g) => (g * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Lê { latitude, longitude, precisao } do corpo da requisição. null se não veio.
export function lerLocalizacao(body) {
  if (body?.latitude == null || body?.longitude == null) return null;
  const latitude = Number(body.latitude);
  const longitude = Number(body.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    throw new HttpError(400, 'Localização inválida.');
  }
  const p = Number(body.precisao);
  return { latitude, longitude, precisao: Number.isFinite(p) && p >= 0 ? Math.round(p) : null };
}

// Acha o local cadastrado mais próximo e diz se a marcação está dentro do raio.
// A precisão do GPS entra como folga (até 100 m), porque dentro de galpões o sinal piora.
export function verificarLocal(geo, locais) {
  if (!locais.length) return { local: null, distancia: null, dentro: null };

  let melhor = null;
  for (const local of locais) {
    const d = distanciaMetros(geo.latitude, geo.longitude, local.latitude, local.longitude);
    if (!melhor || d < melhor.distancia) melhor = { local, distancia: Math.round(d) };
  }
  const folga = Math.min(geo.precisao ?? 0, 100);
  return { ...melhor, dentro: melhor.distancia <= melhor.local.raio_metros + folga };
}

export function fmtDistancia(m) {
  return m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${m} m`;
}
