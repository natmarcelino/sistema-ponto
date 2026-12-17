import { useState } from 'react';
import { TIPOS_JUSTIFICATIVA, api, fmtHorasAbono, periodoBR, urlDoAnexo } from '../api.js';
import { useAuth } from '../auth.jsx';
import { podeGerenciar } from '../permissoes.js';
import Modal from './Modal.jsx';

const STATUS = {
  PENDENTE: <span className="tag tag-amarela">Aguardando análise</span>,
  APROVADO: <span className="tag tag-verde">Aprovado</span>,
  RECUSADO: <span className="tag tag-vermelha">Recusado</span>,
};

const quando = (iso) =>
  new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export default function ListaJustificativas({ itens, gestao = false, onMudou, vazio = 'Nada por aqui.' }) {
  const { usuario } = useAuth();
  const [anexo, setAnexo] = useState(null); // { url, tipo, nome }
  const [recusar, setRecusar] = useState(null); // { item, motivo }
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(null);

  async function verAnexo(j) {
    setErro('');
    try {
      const url = await urlDoAnexo(j.id);
      if (j.arquivo_tipo === 'application/pdf') {
        // PDF: baixa/abre no leitor do aparelho
        const a = document.createElement('a');
        a.href = url;
        a.download = j.arquivo_nome || 'atestado.pdf';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      } else {
        setAnexo({ url, nome: j.arquivo_nome });
      }
    } catch (e) {
      setErro(e.message);
    }
  }

  async function mudarStatus(j, status, motivo) {
    setErro('');
    setOcupado(j.id);
    try {
      await api(`/justificativas/${j.id}/status`, { method: 'PATCH', body: { status, motivo } });
      setRecusar(null);
      onMudou?.();
    } catch (e) {
      setErro(e.message);
    } finally {
      setOcupado(null);
    }
  }

  async function apagar(j) {
    setErro('');
    setOcupado(j.id);
    try {
      await api(`/justificativas/${j.id}`, { method: 'DELETE' });
      onMudou?.();
    } catch (e) {
      setErro(e.message);
    } finally {
      setOcupado(null);
    }
  }

  return (
    <>
      {erro && <div className="alerta alerta-erro">{erro}</div>}
      {itens.length === 0 && <div className="vazio-cartao">{vazio}</div>}
      <div className="lista-just">
        {itens.map((j) => {
          const gerencia = gestao && podeGerenciar(usuario, { id: j.funcionario_id, loja_id: j.loja_id, perfil: j.funcionario_perfil ?? 'FUNCIONARIO' });
          return (
            <article key={j.id} className={`just-card status-${j.status.toLowerCase()}`}>
              <header>
                <div>
                  {gestao && <strong className="just-nome">{j.funcionario_nome}</strong>}
                  <span className={gestao ? 'just-tipo' : 'just-tipo forte'}>{TIPOS_JUSTIFICATIVA[j.tipo]}</span>
                </div>
                {STATUS[j.status]}
              </header>
              <p className="just-periodo">
                {periodoBR(j.data_inicio, j.data_fim)} ·{' '}
                {j.hora_inicio ? `das ${j.hora_inicio} às ${j.hora_fim} (${fmtHorasAbono(j.minutos)})` : fmtHorasAbono(j.minutos)}
                {gestao && j.loja_nome && <span className="sub"> · {j.loja_nome}</span>}
              </p>
              {j.observacao && <p className="just-obs">“{j.observacao}”</p>}
              {j.status === 'RECUSADO' && j.motivo_recusa && <p className="just-recusa">Motivo: {j.motivo_recusa}</p>}
              <p className="just-meta">
                Enviado {quando(j.criado_em)}{j.criado_por !== j.funcionario_id && j.criado_por_nome ? ` por ${j.criado_por_nome}` : ''}
                {j.analisado_por_nome && j.status !== 'PENDENTE' ? ` · analisado por ${j.analisado_por_nome}` : ''}
              </p>
              <div className="just-acoes">
                {j.tem_arquivo && (
                  <button className="btn btn-secundario btn-pequeno" onClick={() => verAnexo(j)}>📎 Ver anexo</button>
                )}
                {gerencia && j.status === 'PENDENTE' && (
                  <>
                    <button className="btn btn-perigo-claro btn-pequeno" disabled={ocupado === j.id} onClick={() => setRecusar({ item: j, motivo: '' })}>Recusar</button>
                    <button className="btn btn-sucesso btn-pequeno" disabled={ocupado === j.id} onClick={() => mudarStatus(j, 'APROVADO')}>Aprovar</button>
                  </>
                )}
                {gerencia && j.status === 'APROVADO' && (
                  <button className="btn btn-fantasma btn-pequeno" onClick={() => setRecusar({ item: j, motivo: '', retirar: true })}>Retirar abono</button>
                )}
                {gerencia && j.status === 'RECUSADO' && (
                  <button className="btn btn-fantasma btn-pequeno" disabled={ocupado === j.id} onClick={() => mudarStatus(j, 'APROVADO')}>Aprovar mesmo assim</button>
                )}
                {!gestao && j.status === 'PENDENTE' && j.criado_por === usuario.id && (
                  <button className="btn btn-fantasma btn-pequeno" disabled={ocupado === j.id} onClick={() => apagar(j)}>Apagar pedido</button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      <Modal titulo={anexo?.nome || 'Anexo'} aberto={Boolean(anexo)} largura={720} onFechar={() => { URL.revokeObjectURL(anexo.url); setAnexo(null); }}>
        {anexo && <img className="anexo-preview" src={anexo.url} alt="Anexo do atestado" />}
      </Modal>

      <Modal titulo={recusar?.retirar ? 'Retirar abono' : 'Recusar justificativa'} aberto={Boolean(recusar)} onFechar={() => setRecusar(null)}>
        {recusar && (
          <form className="form" onSubmit={(e) => { e.preventDefault(); mudarStatus(recusar.item, 'RECUSADO', recusar.motivo); }}>
            <p className="ajuda">
              {recusar.item.funcionario_nome} · {TIPOS_JUSTIFICATIVA[recusar.item.tipo]} · {periodoBR(recusar.item.data_inicio, recusar.item.data_fim)}.
              {recusar.retirar ? ' O período volta a contar normalmente no espelho.' : ''}
            </p>
            <label>
              Motivo (o funcionário vai ver)
              <textarea rows={3} required minLength={3} autoFocus value={recusar.motivo} onChange={(e) => setRecusar({ ...recusar, motivo: e.target.value })} placeholder="Ex.: atestado ilegível, envie outra foto." />
            </label>
            <div className="form-acoes">
              <button type="button" className="btn btn-fantasma" onClick={() => setRecusar(null)}>Cancelar</button>
              <button className="btn btn-perigo">{recusar.retirar ? 'Retirar abono' : 'Recusar'}</button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
