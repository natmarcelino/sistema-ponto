import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import FiltroLoja, { lojaSalva } from '../../components/FiltroLoja.jsx';
import FormJustificativa from '../../components/FormJustificativa.jsx';
import ListaJustificativas from '../../components/ListaJustificativas.jsx';
import Modal from '../../components/Modal.jsx';
import { ehAdmin, podeGerenciar } from '../../permissoes.js';

const ABAS = [
  { id: 'PENDENTE', nome: 'Aguardando análise' },
  { id: '', nome: 'Todas' },
];

export default function Justificativas() {
  const { usuario } = useAuth();
  const [aba, setAba] = useState('PENDENTE');
  const [loja, setLoja] = useState(ehAdmin(usuario) ? lojaSalva() : '');
  const [itens, setItens] = useState([]);
  const [equipe, setEquipe] = useState([]);
  const [erro, setErro] = useState('');
  const [novo, setNovo] = useState(false);

  const carregar = useCallback(() => {
    const q = new URLSearchParams({ ...(aba ? { status: aba } : {}), ...(loja ? { loja_id: loja } : {}) });
    api(`/justificativas?${q}`)
      .then((l) => setItens(l.filter((j) => j.funcionario_id !== usuario.id || ehAdmin(usuario))))
      .catch((e) => setErro(e.message));
  }, [aba, loja, usuario]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  useEffect(() => {
    api('/funcionarios')
      .then((l) => setEquipe(l.filter((f) => f.ativo && f.bate_ponto !== false && podeGerenciar(usuario, f))))
      .catch(() => setEquipe([]));
  }, [usuario]);

  return (
    <div className="estreito-medio">
      <div className="pagina-cabecalho com-acao">
        <div>
          <h1>Justificativas</h1>
          <p>Atestados, férias e faltas justificadas da equipe. Aprovados, deixam de contar como falta.</p>
        </div>
        <button className="btn btn-primario" onClick={() => setNovo(true)}>+ Lançar justificativa</button>
      </div>

      <div className="filtros">
        <div className="abas">
          {ABAS.map((a) => (
            <button key={a.id} className={aba === a.id ? 'ativa' : ''} onClick={() => setAba(a.id)}>{a.nome}</button>
          ))}
        </div>
        <FiltroLoja valor={loja} onChange={setLoja} />
      </div>

      {erro && <div className="alerta alerta-erro">{erro}</div>}
      <ListaJustificativas
        gestao
        itens={itens}
        onMudou={carregar}
        vazio={aba === 'PENDENTE' ? 'Nenhuma justificativa esperando análise.' : 'Nenhuma justificativa registrada.'}
      />

      <Modal titulo="Lançar justificativa" aberto={novo} onFechar={() => setNovo(false)} largura={560}>
        {novo && (
          <FormJustificativa
            funcionarios={equipe}
            onCancelar={() => setNovo(false)}
            onSalvo={() => {
              setNovo(false);
              setAba('');
              carregar();
            }}
          />
        )}
      </Modal>
    </div>
  );
}
