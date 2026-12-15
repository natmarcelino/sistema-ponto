import { useEffect, useState } from 'react';
import { useAuth } from '../auth.jsx';
import { api } from '../api.js';

export default function MinhaConta() {
  const { usuario } = useAuth();
  const [form, setForm] = useState({ senhaAtual: '', novaSenha: '', confirmar: '' });
  const [msg, setMsg] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const [horarios, setHorarios] = useState([]);

  useEffect(() => {
    api('/escala/horarios').then(setHorarios).catch(() => {});
  }, []);

  async function salvar(e) {
    e.preventDefault();
    setMsg(null);
    if (form.novaSenha !== form.confirmar) {
      setMsg({ tipo: 'erro', texto: 'A confirmação não confere com a nova senha.' });
      return;
    }
    setSalvando(true);
    try {
      const r = await api('/auth/senha', {
        method: 'PUT',
        body: { senhaAtual: form.senhaAtual, novaSenha: form.novaSenha },
      });
      setMsg({ tipo: 'ok', texto: r.mensagem });
      setForm({ senhaAtual: '', novaSenha: '', confirmar: '' });
    } catch (e) {
      setMsg({ tipo: 'erro', texto: e.message });
    } finally {
      setSalvando(false);
    }
  }

  const campo = (nome) => ({
    value: form[nome],
    onChange: (e) => setForm({ ...form, [nome]: e.target.value }),
  });

  return (
    <div className="estreito">
      <div className="pagina-cabecalho">
        <h1>Minha conta</h1>
      </div>

      <div className="painel-card">
        <dl className="dados">
          <dt>Nome</dt><dd>{usuario.nome}</dd>
          <dt>E-mail</dt><dd>{usuario.email}</dd>
          <dt>Matrícula</dt><dd>{usuario.matricula || '—'}</dd>
          <dt>Cargo</dt><dd>{usuario.cargo || '—'}</dd>
        </dl>
      </div>

      {usuario.bate_ponto !== false && (
      <div className="painel-card">
        <h2>Horário de trabalho</h2>
        <table className="tabela tabela-compacta">
          <tbody>
            {[...horarios.slice(1), ...horarios.slice(0, 1)].map((h) => (
              <tr key={h.dia_semana}>
                <td>{h.nome}</td>
                <td className="num">
                  {h.trabalha
                    ? `${h.entrada} às ${h.saida}${h.intervalo_minutos ? ` (${h.intervalo_minutos} min de intervalo)` : ''}`
                    : 'Descanso'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="ajuda">Além do domingo, você tem uma folga por semana, definida na escala pelo RH.</p>
      </div>
      )}

      <form className="painel-card form" onSubmit={salvar}>
        <h2>Alterar senha</h2>
        <label>Senha atual<input type="password" required autoComplete="current-password" {...campo('senhaAtual')} /></label>
        <label>Nova senha<input type="password" required minLength={6} autoComplete="new-password" {...campo('novaSenha')} /></label>
        <label>Confirmar nova senha<input type="password" required minLength={6} autoComplete="new-password" {...campo('confirmar')} /></label>
        {msg && <div className={`alerta ${msg.tipo === 'ok' ? 'alerta-ok' : 'alerta-erro'}`}>{msg.texto}</div>}
        <div className="form-acoes">
          <button className="btn btn-primario" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar nova senha'}</button>
        </div>
      </form>
    </div>
  );
}
