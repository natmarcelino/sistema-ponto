import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { ehAdmin } from '../permissoes.js';

const CHAVE = 'ponto_filtro_loja';

export function lojaSalva() {
  try {
    return localStorage.getItem(CHAVE) || '';
  } catch {
    return '';
  }
}

// Seletor de loja para o administrador geral. Gerentes já veem só a própria loja.
export default function FiltroLoja({ valor, onChange }) {
  const { usuario } = useAuth();
  const [lojas, setLojas] = useState([]);

  useEffect(() => {
    if (!ehAdmin(usuario)) return;
    api('/locais')
      .then((l) => setLojas(l.filter((x) => x.ativo)))
      .catch(() => setLojas([]));
  }, [usuario]);

  if (!ehAdmin(usuario) || lojas.length < 2) return null;

  return (
    <label className="filtro-loja">
      Loja
      <select
        value={valor}
        onChange={(e) => {
          try {
            localStorage.setItem(CHAVE, e.target.value);
          } catch {
            /* sem armazenamento: só não lembra a escolha */
          }
          onChange(e.target.value);
        }}
      >
        <option value="">Todas as lojas</option>
        {lojas.map((l) => (
          <option key={l.id} value={l.id}>{l.nome}</option>
        ))}
      </select>
    </label>
  );
}
