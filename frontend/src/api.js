const BASE = import.meta.env.VITE_API_URL || '/api';
const CHAVE_TOKEN = 'ponto_token';

// Nome do produto e da empresa cliente. A empresa vem do servidor (EMPRESA_NOME),
// então a mesma versão serve para qualquer cliente.
export const SISTEMA = 'Pontely';
export const CONFIG = { empresa: import.meta.env.VITE_EMPRESA || '' };

export async function carregarConfig() {
  try {
    const res = await fetch(`${import.meta.env.VITE_API_URL || '/api'}/config`);
    if (res.ok) Object.assign(CONFIG, await res.json());
  } catch {
    /* sem conexão: segue sem o nome da empresa */
  }
}
export const TZ = 'America/Sao_Paulo';

export const getToken = () => localStorage.getItem(CHAVE_TOKEN);
export const setToken = (t) => localStorage.setItem(CHAVE_TOKEN, t);
export const limparToken = () => localStorage.removeItem(CHAVE_TOKEN);

export async function api(caminho, { method = 'GET', body } = {}) {
  const token = getToken();
  const res = await fetch(BASE + caminho, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401 && caminho !== '/auth/login') {
    limparToken();
    window.location.href = '/login';
    return null;
  }

  const ehJson = res.headers.get('content-type')?.includes('application/json');
  const dados = ehJson ? await res.json() : null;
  if (!res.ok) throw new Error(dados?.erro || 'Não foi possível concluir a operação.');
  return dados;
}

export async function baixarArquivo(caminho, nomePadrao) {
  const res = await fetch(BASE + caminho, {
    headers: { Authorization: `Bearer ${getToken()}` },
  });
  if (!res.ok) throw new Error('Não foi possível gerar o arquivo.');
  const blob = await res.blob();
  const nome = res.headers.get('content-disposition')?.match(/filename="(.+)"/)?.[1] || nomePadrao;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  a.click();
  URL.revokeObjectURL(url);
}

export function fmtMin(min = 0) {
  const sinal = min < 0 ? '-' : '';
  const a = Math.abs(min);
  return `${sinal}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
}

export function hojeISO() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
}

export function periodoMesAtual() {
  const hoje = hojeISO();
  return { inicio: `${hoje.slice(0, 8)}01`, fim: hoje };
}

export const dataBR = (iso) => iso.split('-').reverse().join('/');

// ---------- Localização ----------
const ERROS_GEO = {
  1: 'Você bloqueou o acesso à localização. Libere nas configurações do navegador (ícone de cadeado ao lado do endereço) e tente de novo.',
  2: 'Não foi possível descobrir sua localização. Verifique se a localização (GPS) do aparelho está ligada.',
  3: 'A localização demorou demais para responder. Tente de novo.',
};

export function obterLocalizacao() {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Este navegador não oferece localização.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) =>
        resolve({
          latitude: p.coords.latitude,
          longitude: p.coords.longitude,
          precisao: Math.round(p.coords.accuracy),
        }),
      (e) => reject(new Error(ERROS_GEO[e.code] || 'Erro ao obter a localização.')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  });
}

export const linkMapa = (lat, lng) => `https://www.google.com/maps?q=${lat},${lng}`;

export const fmtDistancia = (m) =>
  m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${m} m`;

// Texto e cor para exibir a localização de uma marcação
export function descreverLocal(loc) {
  if (!loc) return { texto: 'Sem localização', classe: 'tag' };
  if (loc.dentro === true) return { texto: loc.local, classe: 'tag tag-verde' };
  if (loc.dentro === false) {
    return { texto: `Fora do local (${fmtDistancia(loc.distancia)})`, classe: 'tag tag-vermelha' };
  }
  return { texto: 'Localização registrada', classe: 'tag tag-azul' };
}

// ---------- Justificativas ----------
export const TIPOS_JUSTIFICATIVA = {
  ATESTADO: 'Atestado médico',
  DECLARACAO: 'Declaração de comparecimento',
  FALTA_JUSTIFICADA: 'Falta justificada',
  FERIAS: 'Férias',
  LICENCA: 'Licença',
  OUTRO: 'Outro',
};

// Baixa o anexo com o login do usuário e devolve um endereço local (blob:) para mostrar
export async function urlDoAnexo(id) {
  const res = await fetch(`${BASE}/justificativas/${id}/arquivo`, {
    headers: { Authorization: `Bearer ${getToken()}` },
  });
  if (!res.ok) throw new Error('Não foi possível abrir o anexo.');
  return URL.createObjectURL(await res.blob());
}

// Foto do celular costuma ter vários MB: reduz para no máx. 1600 px em JPEG antes de enviar
export async function prepararAnexo(arquivo) {
  if (!arquivo) return null;
  const paraBase64 = (blob) =>
    new Promise((ok, falha) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result).split(',')[1]);
      r.onerror = () => falha(new Error('Não foi possível ler o arquivo.'));
      r.readAsDataURL(blob);
    });

  if (arquivo.type === 'application/pdf') {
    if (arquivo.size > 5 * 1024 * 1024) throw new Error('O PDF passa de 5 MB.');
    return { nome: arquivo.name, tipo: arquivo.type, base64: await paraBase64(arquivo) };
  }
  if (!arquivo.type.startsWith('image/')) throw new Error('Envie uma foto ou um PDF.');

  const url = URL.createObjectURL(arquivo);
  try {
    const img = await new Promise((ok, falha) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => falha(new Error('Não foi possível abrir a foto. Tente tirar outra.'));
      i.src = url;
    });
    const esc = Math.min(1, 1600 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * esc);
    canvas.height = Math.round(img.height * esc);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.82));
    const nome = arquivo.name.replace(/\.[^.]+$/, '') + '.jpg';
    return { nome, tipo: 'image/jpeg', base64: await paraBase64(blob) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function periodoBR(ini, fim) {
  if (ini === fim) return dataBR(ini);
  return ini.slice(0, 4) === fim.slice(0, 4) ? `${dataBR(ini).slice(0, 5)} a ${dataBR(fim)}` : `${dataBR(ini)} a ${dataBR(fim)}`;
}

export function fmtHorasAbono(min) {
  if (min == null) return 'Dia inteiro';
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h}h${m ? String(m).padStart(2, '0') : ''}` : `${m} min`;
}
