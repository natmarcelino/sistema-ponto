export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Repassa erros de rotas async para o tratador de erros do Express
export const h = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

export function usuarioPublico(u) {
  if (!u) return null;
  const { senha_hash, ...resto } = u;
  return resto;
}
