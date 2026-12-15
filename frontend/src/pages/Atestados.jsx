import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import FormJustificativa from '../components/FormJustificativa.jsx';
import ListaJustificativas from '../components/ListaJustificativas.jsx';
import Modal from '../components/Modal.jsx';

export default function Atestados() {
  const [itens, setItens] = useState([]);
  const [erro, setErro] = useState('');
  const [novo, setNovo] = useState(false);

  const carregar = useCallback(() => {
    api('/justificativas?minhas=1').then(setItens).catch((e) => setErro(e.message));
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  return (
    <div className="estreito-medio">
      <div className="pagina-cabecalho com-acao">
        <div>
          <h1>Meus atestados</h1>
          <p>Envie atestados e justificativas de ausência. Depois de aprovados, o período não conta como falta.</p>
        </div>
        <button className="btn btn-primario" onClick={() => setNovo(true)}>+ Enviar atestado</button>
      </div>

      {erro && <div className="alerta alerta-erro">{erro}</div>}
      <ListaJustificativas itens={itens} onMudou={carregar} vazio="Você ainda não enviou nenhum atestado." />

      <Modal titulo="Enviar atestado ou justificativa" aberto={novo} onFechar={() => setNovo(false)} largura={560}>
        {novo && (
          <FormJustificativa
            onCancelar={() => setNovo(false)}
            onSalvo={() => {
              setNovo(false);
              carregar();
            }}
          />
        )}
      </Modal>
    </div>
  );
}
