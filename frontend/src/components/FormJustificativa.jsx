import { useState } from 'react';
import { TIPOS_JUSTIFICATIVA, api, hojeISO, prepararAnexo } from '../api.js';

// Formulário de atestado/justificativa.
// - Funcionário: envia para análise (fica pendente)
// - Gestão (com "funcionarios" ou "funcionarioFixo"): lança já aprovado para alguém da equipe
export default function FormJustificativa({ funcionarios, funcionarioFixo, dataInicial, onSalvo, onCancelar }) {
  const gestao = Boolean(funcionarios || funcionarioFixo);
  const inicio = dataInicial || hojeISO();
  const [f, setF] = useState({
    funcionario_id: funcionarioFixo?.id ?? '',
    tipo: 'ATESTADO',
    data_inicio: inicio,
    data_fim: inicio,
    diaInteiro: true,
    horas: '02:00',
    observacao: '',
  });
  const [arquivo, setArquivo] = useState(null);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  const set = (campo) => (e) => setF({ ...f, [campo]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  async function enviar(e) {
    e.preventDefault();
    setErro('');
    setSalvando(true);
    try {
      const [hh, mm] = f.horas.split(':').map(Number);
      const corpo = {
        tipo: f.tipo,
        data_inicio: f.data_inicio,
        data_fim: f.data_fim < f.data_inicio ? f.data_inicio : f.data_fim,
        minutos: f.diaInteiro ? null : hh * 60 + (mm || 0),
        observacao: f.observacao,
        arquivo: await prepararAnexo(arquivo),
        ...(gestao ? { funcionario_id: Number(f.funcionario_id) } : {}),
      };
      if (!f.diaInteiro && !corpo.minutos) throw new Error('Informe quantas horas abonar.');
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
        <select value={f.tipo} onChange={(e) => {
          const tipo = e.target.value;
          // Declaração de comparecimento normalmente é de algumas horas
          setF({ ...f, tipo, diaInteiro: tipo === 'DECLARACAO' ? false : f.diaInteiro });
        }}>
          {Object.entries(TIPOS_JUSTIFICATIVA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>

      <div className="form-linha">
        <label>De<input type="date" required value={f.data_inicio} onChange={(e) => setF({ ...f, data_inicio: e.target.value, data_fim: f.data_fim < e.target.value ? e.target.value : f.data_fim })} /></label>
        <label>Até<input type="date" required min={f.data_inicio} value={f.data_fim} onChange={set('data_fim')} /></label>
      </div>

      <label className="check">
        <input type="checkbox" checked={f.diaInteiro} onChange={set('diaInteiro')} />
        Dia inteiro
      </label>
      {!f.diaInteiro && (
        <label>
          Horas a abonar por dia
          <input type="time" required value={f.horas} onChange={set('horas')} />
        </label>
      )}

      <label>
        Observação
        <textarea rows={2} placeholder="Ex.: consulta médica, CID não obrigatório" value={f.observacao} onChange={set('observacao')} />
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
