import { useCallback, useEffect, useState } from 'react';
import { api, baixarArquivo, dataBR, descreverLocal, fmtMin, linkMapa, periodoMesAtual } from '../api.js';
import Modal from './Modal.jsx';
import FormJustificativa from './FormJustificativa.jsx';

const CLASSE_OCORRENCIA = {
  erro: 'tag tag-vermelha',
  alerta: 'tag tag-amarela',
  info: 'tag tag-azul',
  folga: 'tag tag-roxa',
  justificado: 'tag tag-teal',
  neutra: 'tag',
};

export default function Espelho({ funcionarioId, admin = false }) {
  const [periodo, setPeriodo] = useState(periodoMesAtual);
  const [espelho, setEspelho] = useState(null);
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);

  const [ajuste, setAjuste] = useState(null); // { data, hora, justificativa }
  const [desconsiderar, setDesconsiderar] = useState(null); // { marcacao, data, motivo }
  const [justificar, setJustificar] = useState(null); // data (AAAA-MM-DD)
  const [salvando, setSalvando] = useState(false);
  const [erroModal, setErroModal] = useState('');

  const params = new URLSearchParams({
    inicio: periodo.inicio,
    fim: periodo.fim,
    ...(funcionarioId ? { funcionario_id: funcionarioId } : {}),
  }).toString();

  const carregar = useCallback(async () => {
    setErro('');
    setCarregando(true);
    try {
      setEspelho(await api(`/relatorios/espelho?${params}`));
    } catch (e) {
      setErro(e.message);
    } finally {
      setCarregando(false);
    }
  }, [params]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function salvarAjuste(e) {
    e.preventDefault();
    setErroModal('');
    setSalvando(true);
    try {
      await api('/registros/ajuste', {
        method: 'POST',
        body: {
          funcionario_id: espelho.funcionario.id,
          data_hora: `${ajuste.data}T${ajuste.hora}`,
          justificativa: ajuste.justificativa,
        },
      });
      setAjuste(null);
      carregar();
    } catch (e) {
      setErroModal(e.message);
    } finally {
      setSalvando(false);
    }
  }

  async function salvarDesconsiderar(e) {
    e.preventDefault();
    setErroModal('');
    setSalvando(true);
    try {
      await api(`/registros/${desconsiderar.marcacao.id}/desconsiderar`, {
        method: 'PATCH',
        body: { motivo: desconsiderar.motivo },
      });
      setDesconsiderar(null);
      carregar();
    } catch (e) {
      setErroModal(e.message);
    } finally {
      setSalvando(false);
    }
  }

  const t = espelho?.totais;

  return (
    <div className="espelho">
      <div className="filtros">
        <label>
          De
          <input
            type="date"
            value={periodo.inicio}
            onChange={(e) => setPeriodo((p) => ({ ...p, inicio: e.target.value }))}
          />
        </label>
        <label>
          Até
          <input
            type="date"
            value={periodo.fim}
            onChange={(e) => setPeriodo((p) => ({ ...p, fim: e.target.value }))}
          />
        </label>
        <button
          className="btn btn-secundario"
          disabled={!espelho}
          onClick={() =>
            baixarArquivo(`/relatorios/espelho.csv?${params}`, 'espelho.csv').catch((e) => setErro(e.message))
          }
        >
          Exportar CSV
        </button>
        <button className="btn btn-secundario" disabled={!espelho} onClick={() => window.print()}>
          Imprimir
        </button>
      </div>

      {erro && <div className="alerta alerta-erro">{erro}</div>}

      {espelho && (
        <>
          <div className="cabecalho-impressao">
            <h2>Espelho de ponto</h2>
            <p>
              {espelho.funcionario.nome}
              {espelho.funcionario.matricula && ` · Matrícula ${espelho.funcionario.matricula}`} ·{' '}
              {dataBR(espelho.periodo.inicio)} a {dataBR(espelho.periodo.fim)}
            </p>
          </div>

          <div className="cards-totais cards-espelho">
            <div className="card-total">
              <span>Trabalhado</span>
              <strong>{fmtMin(t.trabalhado)}</strong>
            </div>
            <div className="card-total">
              <span>Previsto</span>
              <strong>{fmtMin(t.previsto)}</strong>
            </div>
            <div className="card-total">
              <span>Horas extras</span>
              <strong className="positivo">{fmtMin(t.extras)}</strong>
            </div>
            <div className="card-total">
              <span>Horas devidas</span>
              <strong className="negativo">{fmtMin(t.devidas)}</strong>
            </div>
            <div className="card-total destaque">
              <span>Banco de horas</span>
              <strong className={t.saldo >= 0 ? 'positivo' : 'negativo'}>{fmtMin(t.saldo)}</strong>
            </div>
            <div className="card-total">
              <span>Faltas</span>
              <strong>{t.faltas}</strong>
            </div>
            <div className="card-total">
              <span>Atrasos</span>
              <strong className={t.atrasos ? 'negativo' : ''}>{t.atrasos}</strong>
            </div>
            <div className="card-total">
              <span>Folgas</span>
              <strong>{t.folgas}</strong>
            </div>
            <div className="card-total">
              <span>Justificados</span>
              <strong>{t.justificados}</strong>
            </div>
            <div className="card-total">
              <span>Fora do local</span>
              <strong className={t.foraDoLocal ? 'negativo' : ''}>{t.foraDoLocal}</strong>
            </div>
          </div>

          <div className="tabela-wrap">
            <table className="tabela tabela-espelho">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Marcações</th>
                  <th className="num">Trabalhado</th>
                  <th className="num">Previsto</th>
                  <th className="num">Saldo</th>
                  <th>Ocorrência</th>
                  {admin && <th className="sem-impressao" />}
                </tr>
              </thead>
              <tbody>
                {espelho.dias.length === 0 && (
                  <tr>
                    <td colSpan={admin ? 7 : 6} className="vazio">Nenhum dia no período.</td>
                  </tr>
                )}
                {espelho.dias.map((d) => (
                  <tr key={d.data} className={d.folga ? 'linha-folga' : !d.diaDeTrabalho ? 'fim-de-semana' : ''}>
                    <td className="data c-data">
                      <strong>{dataBR(d.data).slice(0, 5)}</strong> <small>{d.diaSemana}</small>
                    </td>
                    <td className="c-marc">
                      {d.marcacoes.length === 0 && <span className="so-celular sem-marcacao">Sem marcações</span>}
                      <div className="marcacoes">
                        {d.marcacoes.map((m) => (
                          <span
                            key={m.id}
                            className={`marcacao ${m.origem === 'AJUSTE' ? 'ajuste' : ''} ${
                              m.localizacao?.dentro === false ? 'fora' : ''
                            }`}
                            title={[
                              m.tipo,
                              `NSR ${m.nsr}`,
                              m.origem === 'AJUSTE' ? `Ajuste: ${m.justificativa}` : descreverLocal(m.localizacao).texto,
                              m.localizacao?.precisao != null ? `precisão ±${m.localizacao.precisao} m` : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          >
                            {m.hora}
                            {m.localizacao && (
                              <a
                                className="marcacao-mapa sem-impressao"
                                href={linkMapa(m.localizacao.latitude, m.localizacao.longitude)}
                                target="_blank"
                                rel="noreferrer"
                                title="Ver no mapa"
                              >
                                📍
                              </a>
                            )}
                            {admin && (
                              <button
                                className="marcacao-remover sem-impressao"
                                title="Desconsiderar marcação"
                                onClick={() => {
                                  setErroModal('');
                                  setDesconsiderar({ marcacao: m, data: d.data, motivo: '' });
                                }}
                              >
                                ×
                              </button>
                            )}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="num c-trab" data-label="Trabalhado">{fmtMin(d.trabalhado)}</td>
                    <td className="num c-prev" data-label="Previsto">
                      {fmtMin(d.previsto)}
                      {d.horario && <small className="sub">{d.horario.entrada}–{d.horario.saida}</small>}
                    </td>
                    <td data-label="Saldo" className={`num c-saldo ${d.saldo > 0 ? 'positivo' : d.saldo < 0 ? 'negativo' : ''}`}>
                      {fmtMin(d.saldo)}
                    </td>
                    <td className="c-oc">
                      <div className="ocorrencias">
                        {d.ocorrencias.map((o) => (
                          <span key={o.texto} className={CLASSE_OCORRENCIA[o.tipo]}>{o.texto}</span>
                        ))}
                      </div>
                    </td>
                    {admin && (
                      <td className="sem-impressao c-acao">
                        <button
                          className="btn btn-fantasma btn-pequeno"
                          onClick={() => {
                            setErroModal('');
                            setAjuste({ data: d.data, hora: '', justificativa: '' });
                          }}
                        >
                          + Ajuste
                        </button>
                        {d.ocorrencias.some((o) => o.tipo === 'erro' || o.texto.startsWith('Atraso')) && (
                          <button className="btn btn-fantasma btn-pequeno btn-justificar" onClick={() => setJustificar(d.data)}>
                            Justificar
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="legenda">
            Marcações em <span className="marcacao ajuste">laranja</span> foram incluídas por ajuste; com{' '}
            <span className="marcacao fora">borda vermelha</span> foram registradas fora do local de trabalho. Clique
            em 📍 para ver no mapa e passe o mouse sobre a marcação para ver tipo, local e NSR.
          </p>
        </>
      )}

      {carregando && !espelho && <p className="carregando">Carregando…</p>}

      <Modal titulo="Incluir marcação (ajuste)" aberto={Boolean(ajuste)} onFechar={() => setAjuste(null)}>
        {ajuste && (
          <form onSubmit={salvarAjuste} className="form">
            <p className="ajuda">
              {espelho.funcionario.nome} · {dataBR(ajuste.data)}
            </p>
            <label>
              Horário
              <input
                type="time"
                required
                autoFocus
                value={ajuste.hora}
                onChange={(e) => setAjuste({ ...ajuste, hora: e.target.value })}
              />
            </label>
            <label>
              Justificativa
              <textarea
                required
                minLength={5}
                rows={3}
                placeholder="Ex.: Esqueceu de registrar a saída; confirmado com o supervisor."
                value={ajuste.justificativa}
                onChange={(e) => setAjuste({ ...ajuste, justificativa: e.target.value })}
              />
            </label>
            {erroModal && <div className="alerta alerta-erro">{erroModal}</div>}
            <div className="form-acoes">
              <button type="button" className="btn btn-fantasma" onClick={() => setAjuste(null)}>Cancelar</button>
              <button className="btn btn-primario" disabled={salvando}>{salvando ? 'Salvando…' : 'Incluir'}</button>
            </div>
          </form>
        )}
      </Modal>

      <Modal titulo="Justificar ausência" aberto={Boolean(justificar)} onFechar={() => setJustificar(null)} largura={560}>
        {justificar && espelho && (
          <FormJustificativa
            funcionarioFixo={{ id: espelho.funcionario.id, nome: espelho.funcionario.nome }}
            dataInicial={justificar}
            onCancelar={() => setJustificar(null)}
            onSalvo={() => {
              setJustificar(null);
              carregar();
            }}
          />
        )}
      </Modal>

      <Modal titulo="Desconsiderar marcação" aberto={Boolean(desconsiderar)} onFechar={() => setDesconsiderar(null)}>
        {desconsiderar && (
          <form onSubmit={salvarDesconsiderar} className="form">
            <p className="ajuda">
              Marcação de <strong>{desconsiderar.marcacao.hora}</strong> em {dataBR(desconsiderar.data)} (NSR{' '}
              {desconsiderar.marcacao.nsr}). Ela não será apagada: continua no histórico, mas deixa de contar nas horas.
            </p>
            <label>
              Motivo
              <textarea
                required
                minLength={5}
                rows={3}
                autoFocus
                placeholder="Ex.: Marcação duplicada por engano."
                value={desconsiderar.motivo}
                onChange={(e) => setDesconsiderar({ ...desconsiderar, motivo: e.target.value })}
              />
            </label>
            {erroModal && <div className="alerta alerta-erro">{erroModal}</div>}
            <div className="form-acoes">
              <button type="button" className="btn btn-fantasma" onClick={() => setDesconsiderar(null)}>Cancelar</button>
              <button className="btn btn-perigo" disabled={salvando}>{salvando ? 'Salvando…' : 'Desconsiderar'}</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
