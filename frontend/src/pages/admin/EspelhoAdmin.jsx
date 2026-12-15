import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../../api.js';
import Espelho from '../../components/Espelho.jsx';

export default function EspelhoAdmin() {
  const [params, setParams] = useSearchParams();
  const [funcionarios, setFuncionarios] = useState([]);
  const [erro, setErro] = useState('');
  const selecionado = params.get('funcionario') || '';

  useEffect(() => {
    api('/funcionarios')
      .then((lista) => {
        setFuncionarios(lista);
        if (!params.get('funcionario') && lista.length) {
          setParams({ funcionario: String(lista[0].id) }, { replace: true });
        }
      })
      .catch((e) => setErro(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
                {!f.ativo ? ' — inativo' : ''}
              </option>
            ))}
          </select>
        </label>
      </div>

      {erro && <div className="alerta alerta-erro">{erro}</div>}
      {selecionado && <Espelho key={selecionado} funcionarioId={selecionado} admin />}
    </div>
  );
}
