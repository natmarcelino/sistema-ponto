import { createContext, useContext, useEffect, useState } from 'react';
import { api, getToken, limparToken, setToken } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [carregando, setCarregando] = useState(Boolean(getToken()));

  useEffect(() => {
    if (!getToken()) return;
    api('/auth/me')
      .then(setUsuario)
      .catch(() => limparToken())
      .finally(() => setCarregando(false));
  }, []);

  async function entrar(email, senha) {
    const { token, usuario } = await api('/auth/login', { method: 'POST', body: { email, senha } });
    setToken(token);
    setUsuario(usuario);
    return usuario;
  }

  function sair() {
    limparToken();
    setUsuario(null);
  }

  return (
    <AuthContext.Provider value={{ usuario, carregando, entrar, sair }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
