import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import Espelho from '../../components/Espelho.jsx';
import { podeGerenciar } from '../../permissoes.js';

export default function EspelhoAdmin() {
  const { usuario } = useAuth();
  const [params, setParams] = useSearchParams();
  const [funcionarios, setFuncionarios] = useState([]);
  const [erro, setErro] = useState('');
  const selecionado = params.get('funcionario') || '';

  useEffect(() => {
    // O servidor já devolve só quem você pode ver (gerente: a equipe da loja dele)
    api('/funcionarios')
      .then((todos) => {
        const lista = todos.filter((f) => f.bate_ponto !== false);
        setFuncionarios(lista);
        if (!params.get('funcionario') && lista.length) {
          setParams({ funcionario: String(lista[0].id) }, { replace: true });
        }
      })
      .catch((e) => setErro(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const alvo = funcionarios.find((f) => String(f.id) === selecionado);
  const variasLojas = new Set(funcionarios.map((f) => f.loja_id)).size > 1;

  return (
    <div>
      <div className="pagina-cabecalho">
        <h1>Espelhos de ponto</h1>
        <p>Confira as marcações, inclua ajustes e desconsidere marcações erradas.</p>
      </div>

      <div className="filtros">
        <label className="largo">
          Funcionário
          <select value={selecionado} onChange={(e) => setParams({ funcionario: e.target.value })}>
            {funcionarios.map((f) => (
              <option key={f.id} value={f.id}>
                {f.nome}
                {f.matricula ? ` (${f.matricula})` : ''}
                {variasLojas && f.loja_nome ? ` · ${f.loja_nome}` : ''}
                {!f.ativo ? ' — inativo' : ''}
              </option>
            ))}
          </select>
        </label>
      </div>

      {erro && <div className="alerta alerta-erro">{erro}</div>}
      {alvo && !podeGerenciar(usuario, alvo) && alvo.id !== usuario.id && (
        <div className="alerta alerta-aviso">
          Você pode consultar este espelho, mas ajustes só podem ser feitos pelo administrador geral.
        </div>
      )}
      {selecionado && (
        <Espelho key={selecionado} funcionarioId={selecionado} admin={podeGerenciar(usuario, alvo)} />
      )}
    </div>
  );
}
