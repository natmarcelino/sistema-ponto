import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import Modal from '../../components/Modal.jsx';
import FiltroLoja, { lojaSalva } from '../../components/FiltroLoja.jsx';
import { NOMES_PERFIL, ehAdmin, podeGerenciar } from '../../permissoes.js';

const VAZIO = {
  nome: '',
  email: '',
  matricula: '',
  cargo: '',
  perfil: 'FUNCIONARIO',
  loja_id: '',
  senha: '',
  ativo: true,
  bate_ponto: true,
};

const TAG_PERFIL = {
  ADMIN: <span className="tag tag-azul">Admin geral</span>,
  GERENTE: <span className="tag tag-roxa">Gerente</span>,
  FUNCIONARIO: 'Funcionário',
};

export default function Funcionarios() {
  const { usuario } = useAuth();
  const admin = ehAdmin(usuario);
  const [lista, setLista] = useState([]);
  const [lojas, setLojas] = useState([]);
  const [loja, setLoja] = useState(admin ? lojaSalva() : '');
  const [busca, setBusca] = useState('');
  const [erro, setErro] = useState('');
  const [form, setForm] = useState(null); // null = fechado; { id?, ... }
  const [erroForm, setErroForm] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [excluir, setExcluir] = useState(null); // funcionário a excluir
  const [aviso, setAviso] = useState('');

  const carregar = useCallback(() => {
    api(`/funcionarios${loja ? `?loja_id=${loja}` : ''}`).then(setLista).catch((e) => setErro(e.message));
  }, [loja]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  useEffect(() => {
    if (admin) api('/locais').then(setLojas).catch(() => setLojas([]));
  }, [admin]);

  function abrirNovo() {
    setErroForm('');
    // Com uma loja filtrada (ou uma loja só), o cadastro já vem nela
    const lojaPadrao = loja || (lojas.filter((l) => l.ativo).length === 1 ? String(lojas.find((l) => l.ativo).id) : '');
    setForm({ ...VAZIO, loja_id: lojaPadrao });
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
      loja_id: f.loja_id ? String(f.loja_id) : '',
      senha: '',
      ativo: f.ativo,
      bate_ponto: f.bate_ponto !== false,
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
      ativo: form.ativo,
      ...(admin ? { perfil: form.perfil, loja_id: form.loja_id ? Number(form.loja_id) : null, bate_ponto: form.bate_ponto } : {}),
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

  async function confirmarExclusao() {
    setErroForm('');
    setSalvando(true);
    try {
      const r = await api(`/funcionarios/${excluir.id}`, { method: 'DELETE' });
      setExcluir(null);
      setAviso(r.mensagem);
      carregar();
    } catch (e) {
      setErroForm(e.message);
    } finally {
      setSalvando(false);
    }
  }

  const filtrados = lista.filter((f) =>
    `${f.nome} ${f.email} ${f.matricula || ''} ${f.cargo || ''} ${f.loja_nome || ''}`
      .toLowerCase()
      .includes(busca.toLowerCase())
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
          <p>
            {!admin && usuario.loja_nome ? `${usuario.loja_nome} · ` : ''}
            {lista.filter((f) => f.ativo && f.bate_ponto !== false).length} funcionários ativos
          </p>
        </div>
        <button className="btn btn-primario" onClick={abrirNovo}>+ Novo funcionário</button>
      </div>

      <div className="filtros">
        <label className="largo">
          Buscar
          <input placeholder="Nome, e-mail, matrícula, cargo ou loja" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </label>
        <FiltroLoja valor={loja} onChange={setLoja} />
      </div>

      {erro && <div className="alerta alerta-erro">{erro}</div>}
      {aviso && <div className="alerta alerta-ok">{aviso}</div>}

      <div className="tabela-wrap">
        <table className="tabela tabela-cards">
          <thead>
            <tr>
              <th>Nome</th>
              <th>Matrícula</th>
              <th>Cargo</th>
              <th>Loja</th>
              <th>Perfil</th>
              <th>Situação</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {filtrados.length === 0 && (
              <tr><td colSpan={7} className="vazio">Nenhum funcionário encontrado.</td></tr>
            )}
            {filtrados.map((f) => (
              <tr key={f.id} className={f.ativo ? '' : 'inativo'}>
                <td className="card-titulo">
                  <strong>{f.nome}</strong>
                  <small className="sub">{f.email}</small>
                </td>
                <td data-label="Matrícula">{f.matricula || '—'}</td>
                <td data-label="Cargo">{f.cargo || '—'}</td>
                <td data-label="Loja">{f.loja_nome || <span className="texto-fraco">Todas</span>}</td>
                <td data-label="Perfil">
                  {TAG_PERFIL[f.perfil]}
                  {f.bate_ponto === false && <small className="sub">Não registra ponto</small>}
                </td>
                <td data-label="Situação">{f.ativo ? <span className="tag tag-verde">Ativo</span> : <span className="tag">Inativo</span>}</td>
                <td className="acoes">
                  <Link className="btn btn-fantasma btn-pequeno" to={`/admin/espelho?funcionario=${f.id}`}>Espelho</Link>
                  {podeGerenciar(usuario, f) && (
                    <button className="btn btn-fantasma btn-pequeno" onClick={() => abrirEdicao(f)}>Editar</button>
                  )}
                  {podeGerenciar(usuario, f) && f.id !== usuario.id && (
                    <button
                      className="btn btn-fantasma btn-pequeno btn-excluir"
                      onClick={() => {
                        setErroForm('');
                        setAviso('');
                        setExcluir(f);
                      }}
                    >
                      Excluir
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal titulo="Excluir funcionário" aberto={Boolean(excluir)} onFechar={() => setExcluir(null)}>
        {excluir && (
          <div className="form">
            <p>
              Excluir <strong>{excluir.nome}</strong>?
            </p>
            <p className="ajuda">
              A pessoa perde o acesso e some das listas. As batidas e atestados dela continuam guardados no histórico.
              Isso não pode ser desfeito. Se for só um afastamento, prefira <strong>Editar → desmarcar "ativo"</strong>.
            </p>
            {erroForm && <div className="alerta alerta-erro">{erroForm}</div>}
            <div className="form-acoes">
              <button type="button" className="btn btn-fantasma" onClick={() => setExcluir(null)}>Cancelar</button>
              <button type="button" className="btn btn-perigo" disabled={salvando} onClick={confirmarExclusao}>
                {salvando ? 'Excluindo…' : 'Excluir'}
              </button>
            </div>
          </div>
        )}
      </Modal>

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

            {admin ? (
              <div className="form-linha">
                <label>
                  Perfil
                  <select {...campo('perfil')}>
                    <option value="FUNCIONARIO">{NOMES_PERFIL.FUNCIONARIO}</option>
                    <option value="GERENTE">{NOMES_PERFIL.GERENTE}</option>
                    <option value="ADMIN">{NOMES_PERFIL.ADMIN}</option>
                  </select>
                </label>
                <label>
                  Loja
                  <select {...campo('loja_id')} required={form.perfil === 'GERENTE'}>
                    <option value="">{form.perfil === 'GERENTE' ? 'Escolha a loja' : 'Nenhuma (qualquer loja)'}</option>
                    {lojas.map((l) => (
                      <option key={l.id} value={l.id}>{l.nome}{l.ativo ? '' : ' (inativa)'}</option>
                    ))}
                  </select>
                </label>
              </div>
            ) : (
              <p className="ajuda">Será cadastrado como funcionário da loja <strong>{usuario.loja_nome}</strong>.</p>
            )}
            {admin && (
              <label className="check">
                <input type="checkbox" checked={form.bate_ponto} onChange={(e) => setForm({ ...form, bate_ponto: e.target.checked })} />
                Registra ponto (desmarque para contas só de administração, que não entram no painel nem na escala)
              </label>
            )}
            {admin && (
              <p className="ajuda">
                <strong>Gerente</strong> vê e gerencia só a equipe da loja dele. <strong>Administrador geral</strong> vê todas
                as lojas. O funcionário só bate ponto dentro da loja escolhida.
              </p>
            )}

            <label>
              {form.id ? 'Nova senha (opcional)' : 'Senha inicial'}
              <input type="password" minLength={6} required={!form.id} autoComplete="new-password" {...campo('senha')} />
            </label>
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
