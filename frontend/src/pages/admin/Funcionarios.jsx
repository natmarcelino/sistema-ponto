import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import Modal from '../../components/Modal.jsx';

const VAZIO = {
  nome: '',
  email: '',
  matricula: '',
  cargo: '',
  perfil: 'FUNCIONARIO',
  senha: '',
  ativo: true,
};


export default function Funcionarios() {
  const [lista, setLista] = useState([]);
  const [busca, setBusca] = useState('');
  const [erro, setErro] = useState('');
  const [form, setForm] = useState(null); // null = fechado; { id?, ... }
  const [erroForm, setErroForm] = useState('');
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(() => {
    api('/funcionarios').then(setLista).catch((e) => setErro(e.message));
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  function abrirNovo() {
    setErroForm('');
    setForm({ ...VAZIO });
  }

  function abrirEdicao(f) {
    setErroForm('');
    setForm({
      id: f.id,
      nome: f.nome,
      email: f.email,
      matricula: f.matricula || '',
      cargo: f.cargo || '',
      perfil: f.perfil,
      senha: '',
      ativo: f.ativo,
    });
  }

  async function salvar(e) {
    e.preventDefault();
    setErroForm('');
    setSalvando(true);
    const corpo = {
      nome: form.nome,
      email: form.email,
      matricula: form.matricula,
      cargo: form.cargo,
      perfil: form.perfil,
      ativo: form.ativo,
      ...(form.senha ? { senha: form.senha } : {}),
    };
    try {
      if (form.id) await api(`/funcionarios/${form.id}`, { method: 'PUT', body: corpo });
      else await api('/funcionarios', { method: 'POST', body: corpo });
      setForm(null);
      carregar();
    } catch (e) {
      setErroForm(e.message);
    } finally {
      setSalvando(false);
    }
  }

  const filtrados = lista.filter((f) =>
    `${f.nome} ${f.email} ${f.matricula || ''} ${f.cargo || ''}`.toLowerCase().includes(busca.toLowerCase())
  );

  const campo = (nome) => ({
    value: form[nome],
    onChange: (e) => setForm({ ...form, [nome]: e.target.value }),
  });

  return (
    <div>
      <div className="pagina-cabecalho com-acao">
        <div>
          <h1>Funcionários</h1>
          <p>{lista.filter((f) => f.ativo).length} ativos</p>
        </div>
        <button className="btn btn-primario" onClick={abrirNovo}>+ Novo funcionário</button>
      </div>

      <div className="filtros">
        <label className="largo">
          Buscar
          <input placeholder="Nome, e-mail, matrícula ou cargo" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </label>
      </div>

      {erro && <div className="alerta alerta-erro">{erro}</div>}

      <div className="tabela-wrap">
        <table className="tabela tabela-cards">
          <thead>
            <tr>
              <th>Nome</th>
              <th>Matrícula</th>
              <th>Cargo</th>
              <th>Perfil</th>
              <th>Situação</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {filtrados.length === 0 && (
              <tr><td colSpan={6} className="vazio">Nenhum funcionário encontrado.</td></tr>
            )}
            {filtrados.map((f) => (
              <tr key={f.id} className={f.ativo ? '' : 'inativo'}>
                <td className="card-titulo">
                  <strong>{f.nome}</strong>
                  <small className="sub">{f.email}</small>
                </td>
                <td data-label="Matrícula">{f.matricula || '—'}</td>
                <td data-label="Cargo">{f.cargo || '—'}</td>
                <td data-label="Perfil">{f.perfil === 'ADMIN' ? <span className="tag tag-azul">Admin</span> : 'Funcionário'}</td>
                <td data-label="Situação">{f.ativo ? <span className="tag tag-verde">Ativo</span> : <span className="tag">Inativo</span>}</td>
                <td className="acoes">
                  <Link className="btn btn-fantasma btn-pequeno" to={`/admin/espelho?funcionario=${f.id}`}>Espelho</Link>
                  <button className="btn btn-fantasma btn-pequeno" onClick={() => abrirEdicao(f)}>Editar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal
        titulo={form?.id ? 'Editar funcionário' : 'Novo funcionário'}
        aberto={Boolean(form)}
        onFechar={() => setForm(null)}
        largura={560}
      >
        {form && (
          <form className="form" onSubmit={salvar}>
            <label>Nome completo<input required autoFocus {...campo('nome')} /></label>
            <div className="form-linha">
              <label>E-mail (login)<input type="email" required {...campo('email')} /></label>
              <label>Matrícula<input {...campo('matricula')} /></label>
            </div>
            <label>Cargo<input {...campo('cargo')} /></label>
            <div className="form-linha">
              <label>
                Perfil
                <select {...campo('perfil')}>
                  <option value="FUNCIONARIO">Funcionário</option>
                  <option value="ADMIN">Administrador (RH)</option>
                </select>
              </label>
              <label>
                {form.id ? 'Nova senha (opcional)' : 'Senha inicial'}
                <input
                  type="password"
                  minLength={6}
                  required={!form.id}
                  autoComplete="new-password"
                  {...campo('senha')}
                />
              </label>
            </div>
            {form.id && (
              <label className="check">
                <input type="checkbox" checked={form.ativo} onChange={(e) => setForm({ ...form, ativo: e.target.checked })} />
                Funcionário ativo (desmarque para bloquear o acesso sem perder o histórico)
              </label>
            )}
            {erroForm && <div className="alerta alerta-erro">{erroForm}</div>}
            <div className="form-acoes">
              <button type="button" className="btn btn-fantasma" onClick={() => setForm(null)}>Cancelar</button>
              <button className="btn btn-primario" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
