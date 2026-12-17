import { useState } from 'react';
import { TIPOS_JUSTIFICATIVA, api, fmtHorasAbono, hojeISO, prepararAnexo } from '../api.js';

const minutosEntre = (ini, fim) => {
  if (!ini || !fim) return 0;
  const [h1, m1] = ini.split(':').map(Number);
  const [h2, m2] = fim.split(':').map(Number);
  return h2 * 60 + m2 - (h1 * 60 + m1);
};

// Formulário de atestado/justificativa.
// - Funcionário: envia para análise (fica pendente)
// - Gestão (com "funcionarios" ou "funcionarioFixo"): lança já aprovado para alguém da equipe
export default function FormJustificativa({ funcionarios, funcionarioFixo, dataInicial, onSalvo, onCancelar }) {
  const gestao = Boolean(funcionarios || funcionarioFixo);
  const inicio = dataInicial || hojeISO();
  const [f, setF] = useState({
    funcionario_id: funcionarioFixo?.id ?? '',
    tipo: 'ATESTADO',
    periodo: 'DIA', // DIA = dia(s) inteiro(s) | HORAS = algumas horas de um dia
    data_inicio: inicio,
    data_fim: inicio,
    hora_inicio: '08:30',
    hora_fim: '10:30',
    observacao: '',
  });
  const [arquivo, setArquivo] = useState(null);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  const set = (campo) => (e) => setF({ ...f, [campo]: e.target.value });
  const horas = f.periodo === 'HORAS';
  const duracao = minutosEntre(f.hora_inicio, f.hora_fim);

  async function enviar(e) {
    e.preventDefault();
    setErro('');
    if (horas && duracao < 1) {
      setErro('O horário final precisa ser depois do inicial.');
      return;
    }
    setSalvando(true);
    try {
      const corpo = {
        tipo: f.tipo,
        data_inicio: f.data_inicio,
        data_fim: horas || f.data_fim < f.data_inicio ? f.data_inicio : f.data_fim,
        ...(horas ? { hora_inicio: f.hora_inicio, hora_fim: f.hora_fim } : {}),
        observacao: f.observacao,
        arquivo: await prepararAnexo(arquivo),
        ...(gestao ? { funcionario_id: Number(f.funcionario_id) } : {}),
      };
      await api('/justificativas', { method: 'POST', body: corpo });
      onSalvo?.();
    } catch (e) {
      setErro(e.message);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form className="form" onSubmit={enviar}>
      {funcionarioFixo && <p className="ajuda">{funcionarioFixo.nome}</p>}
      {funcionarios && (
        <label>
          Funcionário
          <select required value={f.funcionario_id} onChange={set('funcionario_id')}>
            <option value="">Escolha…</option>
            {funcionarios.map((p) => (
              <option key={p.id} value={p.id}>{p.nome}{p.loja_nome ? ` · ${p.loja_nome}` : ''}</option>
            ))}
          </select>
        </label>
      )}

      <label>
        Tipo
        <select
          value={f.tipo}
          onChange={(e) => {
            const tipo = e.target.value;
            // Declaração de comparecimento normalmente é de algumas horas
            setF({ ...f, tipo, periodo: tipo === 'DECLARACAO' ? 'HORAS' : f.periodo });
          }}
        >
          {Object.entries(TIPOS_JUSTIFICATIVA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>

      <div className="campo-periodo">
        <span className="rotulo">O atestado é de</span>
        <div className="abas abas-bloco" role="radiogroup">
          <button type="button" role="radio" aria-checked={!horas} className={!horas ? 'ativa' : ''} onClick={() => setF({ ...f, periodo: 'DIA' })}>
            Dia inteiro
          </button>
          <button type="button" role="radio" aria-checked={horas} className={horas ? 'ativa' : ''} onClick={() => setF({ ...f, periodo: 'HORAS' })}>
            Algumas horas
          </button>
        </div>
      </div>

      {horas ? (
        <>
          <label>Data<input type="date" required value={f.data_inicio} onChange={(e) => setF({ ...f, data_inicio: e.target.value, data_fim: e.target.value })} /></label>
          <div className="form-linha">
            <label>Das<input type="time" required value={f.hora_inicio} onChange={set('hora_inicio')} /></label>
            <label>Até<input type="time" required value={f.hora_fim} onChange={set('hora_fim')} /></label>
          </div>
          <p className={`duracao-abono ${duracao < 1 ? 'invalida' : ''}`}>
            {duracao >= 1 ? `${fmtHorasAbono(duracao)} abonadas nesse dia` : 'O horário final precisa ser depois do inicial'}
          </p>
        </>
      ) : (
        <div className="form-linha">
          <label>De<input type="date" required value={f.data_inicio} onChange={(e) => setF({ ...f, data_inicio: e.target.value, data_fim: f.data_fim < e.target.value ? e.target.value : f.data_fim })} /></label>
          <label>Até<input type="date" required min={f.data_inicio} value={f.data_fim} onChange={set('data_fim')} /></label>
        </div>
      )}

      <label>
        Observação
        <textarea rows={2} placeholder={horas ? 'Ex.: consulta médica às 14h' : 'Ex.: repouso médico'} value={f.observacao} onChange={set('observacao')} />
      </label>

      <div className="campo-arquivo">
        <span className="rotulo">Anexo (foto ou PDF do atestado){gestao ? ' — opcional' : ''}</span>
        <label className="btn btn-secundario seletor-arquivo">
          📷 {arquivo ? 'Trocar arquivo' : 'Tirar foto ou escolher arquivo'}
          <input type="file" accept="image/*,application/pdf" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} />
        </label>
        {arquivo && (
          <span className="arquivo-escolhido">
            {arquivo.name}
            <button type="button" onClick={() => setArquivo(null)} aria-label="Remover anexo">×</button>
          </span>
        )}
      </div>
      <p className="ajuda">
        {gestao
          ? 'Lançado pela gestão, já entra aprovado e abona o período.'
          : 'Seu pedido vai para análise. Quando for aprovado, o período deixa de contar como falta.'}
      </p>

      {erro && <div className="alerta alerta-erro">{erro}</div>}
      <div className="form-acoes">
        <button type="button" className="btn btn-fantasma" onClick={onCancelar}>Cancelar</button>
        <button className="btn btn-primario" disabled={salvando}>
          {salvando ? 'Enviando…' : gestao ? 'Lançar' : 'Enviar para análise'}
        </button>
      </div>
    </form>
  );
}
