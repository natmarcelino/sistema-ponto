import { useCallback, useEffect, useState } from 'react';
import { api, fmtMin, hojeISO } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import FiltroLoja, { lojaSalva } from '../../components/FiltroLoja.jsx';
import { ehAdmin } from '../../permissoes.js';

const SIGLAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function somarDias(iso, n) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const dow = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay();
const ddmm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export default function Escala() {
  const { usuario } = useAuth();
  const admin = ehAdmin(usuario);
  const [loja, setLoja] = useState(admin ? lojaSalva() : '');
  const [semana, setSemana] = useState(hojeISO());
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');
  const [salvandoId, setSalvandoId] = useState(null);
  const [copiando, setCopiando] = useState(false);

  const carregar = useCallback(async () => {
    setErro('');
    try {
      setDados(await api(`/escala/folgas?semana=${semana}${loja ? `&loja_id=${loja}` : ''}`));
    } catch (e) {
      setErro(e.message);
    }
  }, [semana, loja]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function definirFolga(funcionario, data) {
    const nova = funcionario.folga === data ? null : data;
    setSalvandoId(funcionario.id);
    setErro('');
    // Atualiza na tela na hora; desfaz se o servidor recusar
    setDados((d) => ({
      ...d,
      funcionarios: d.funcionarios.map((f) => (f.id === funcionario.id ? { ...f, folga: nova } : f)),
    }));
    try {
      await api('/escala/folgas', {
        method: 'PUT',
        body: { funcionario_id: funcionario.id, semana: dados.inicio, data: nova },
      });
    } catch (e) {
      setErro(e.message);
      carregar();
    } finally {
      setSalvandoId(null);
    }
  }

  async function repetirSemanaAnterior() {
    setCopiando(true);
    setErro('');
    try {
      const anterior = await api(`/escala/folgas?semana=${somarDias(dados.inicio, -7)}${loja ? `&loja_id=${loja}` : ''}`);
      const porId = new Map(anterior.funcionarios.map((f) => [f.id, f.folga]));
      for (const f of dados.funcionarios) {
        const folgaAnterior = porId.get(f.id);
        const nova = folgaAnterior ? somarDias(folgaAnterior, 7) : null;
        if (nova !== f.folga) {
          await api('/escala/folgas', {
            method: 'PUT',
            body: { funcionario_id: f.id, semana: dados.inicio, data: nova },
          });
        }
      }
      await carregar();
    } catch (e) {
      setErro(e.message);
    } finally {
      setCopiando(false);
    }
  }

  const hoje = hojeISO();
  const contagem = (data) => dados?.funcionarios.filter((f) => f.folga === data).length ?? 0;
  const semFolga = dados?.funcionarios.filter((f) => !f.folga).length ?? 0;

  return (
    <div>
      <div className="pagina-cabecalho com-acao">
        <div>
          <h1>Escala de folgas</h1>
          <p>
            {usuario.perfil === 'GERENTE' && usuario.loja_nome ? `${usuario.loja_nome} · ` : ''}
            Clique no dia para marcar a folga da semana de cada funcionário. Clique de novo para desmarcar.
          </p>
        </div>
        <FiltroLoja valor={loja} onChange={setLoja} />
      </div>

      <div className="filtros escala-nav">
        <button className="btn btn-secundario" onClick={() => setSemana(somarDias(dados?.inicio ?? semana, -7))}>‹ Anterior</button>
        <strong className="escala-periodo">
          {dados ? `${ddmm(dados.inicio)} a ${ddmm(dados.fim)}` : '…'}
        </strong>
        <button className="btn btn-secundario" onClick={() => setSemana(somarDias(dados?.inicio ?? semana, 7))}>Próxima ›</button>
        <button className="btn btn-fantasma" onClick={() => setSemana(hojeISO())}>Esta semana</button>
        <span className="espaco" />
        <button className="btn btn-secundario" onClick={repetirSemanaAnterior} disabled={!dados || copiando}>
          {copiando ? 'Copiando…' : 'Repetir folgas da semana anterior'}
        </button>
      </div>

      {erro && <div className="alerta alerta-erro">{erro}</div>}
      {dados && semFolga > 0 && (
        <div className="alerta alerta-aviso">
          {semFolga} funcionário(s) ainda sem folga marcada nesta semana.
        </div>
      )}

      {dados && (
        <div className="tabela-wrap">
          <table className="tabela escala">
            <thead>
              <tr>
                <th>Funcionário</th>
                {dados.dias.map((d) => (
                  <th key={d} className={`centro ${d === hoje ? 'hoje' : ''}`}>
                    {SIGLAS[dow(d)]}
                    <small>{ddmm(d)}</small>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {dados.funcionarios.map((f) => (
                <tr key={f.id}>
                  <td className="escala-nome">
                    <strong>{f.nome}</strong>
                    {(f.cargo || (admin && !loja && f.loja_nome)) && (
                      <small className="sub">
                        {[f.cargo, admin && !loja ? f.loja_nome : null].filter(Boolean).join(' · ')}
                      </small>
                    )}
                  </td>
                  {dados.dias.map((d) => {
                    const trabalha = dados.horarios[dow(d)].trabalha;
                    if (!trabalha) {
                      return (
                        <td key={d} className="centro" data-dia={SIGLAS[dow(d)]}>
                          <span className="celula-escala descanso">
                            <span className="so-desktop">Descanso</span>
                            <span className="so-celular">—</span>
                          </span>
                        </td>
                      );
                    }
                    const folga = f.folga === d;
                    return (
                      <td key={d} className="centro" data-dia={SIGLAS[dow(d)]}>
                        <button
                          className={`celula-escala ${folga ? 'folga' : ''}`}
                          disabled={salvandoId === f.id}
                          onClick={() => definirFolga(f, d)}
                          title={folga ? 'Remover folga' : `Marcar folga em ${ddmm(d)}`}
                        >
                          {folga ? 'Folga' : '—'}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>De folga no dia</td>
                {dados.dias.map((d) => (
                  <td key={d} className="centro">
                    {dados.horarios[dow(d)].trabalha ? contagem(d) : '—'}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {admin && <Horarios onSalvo={carregar} />}
    </div>
  );
}

function Horarios({ onSalvo }) {
  const [lista, setLista] = useState([]);
  const [msg, setMsg] = useState(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    api('/escala/horarios').then(setLista).catch((e) => setMsg({ tipo: 'erro', texto: e.message }));
  }, []);

  const alterar = (dia, campo, valor) =>
    setLista((l) => l.map((h) => (h.dia_semana === dia ? { ...h, [campo]: valor } : h)));

  const previsto = (h) => {
    if (!h.trabalha || !h.entrada || !h.saida) return 0;
    const [eh, em] = h.entrada.split(':').map(Number);
    const [sh, sm] = h.saida.split(':').map(Number);
    return Math.max(0, sh * 60 + sm - (eh * 60 + em) - Number(h.intervalo_minutos || 0));
  };

  async function salvar() {
    setMsg(null);
    setSalvando(true);
    try {
      const corpo = lista.map((h) => ({
        dia_semana: h.dia_semana,
        trabalha: h.trabalha,
        entrada: h.entrada,
        saida: h.saida,
        intervalo_minutos: Number(h.intervalo_minutos || 0),
      }));
      setLista(await api('/escala/horarios', { method: 'PUT', body: corpo }));
      setMsg({ tipo: 'ok', texto: 'Horário salvo. Os espelhos já usam o novo horário.' });
      onSalvo?.();
    } catch (e) {
      setMsg({ tipo: 'erro', texto: e.message });
    } finally {
      setSalvando(false);
    }
  }

  // Segunda primeiro, domingo por último
  const ordenados = [...lista.slice(1), ...lista.slice(0, 1)];
  const semanal = lista.reduce((t, h) => t + previsto(h), 0);

  return (
    <section className="painel-card horarios-card">
      <div className="horarios-cabecalho">
        <div>
          <h2>Horário de trabalho</h2>
          <p className="ajuda">Vale para todos os funcionários. A folga semanal da escala acima é descontada da jornada prevista.</p>
        </div>
        <button className="btn btn-primario" onClick={salvar} disabled={salvando || !lista.length}>
          {salvando ? 'Salvando…' : 'Salvar horário'}
        </button>
      </div>

      <div className="tabela-wrap">
        <table className="tabela tabela-horarios">
          <thead>
            <tr>
              <th>Dia</th>
              <th className="centro">Trabalha</th>
              <th>Entrada</th>
              <th>Saída</th>
              <th>Intervalo (min)</th>
              <th className="num">Horas no dia</th>
            </tr>
          </thead>
          <tbody>
            {ordenados.map((h) => (
              <tr key={h.dia_semana} className={h.trabalha ? '' : 'fim-de-semana'}>
                <td className="h-dia"><strong>{h.nome}</strong></td>
                <td className="centro h-trabalha">
                  <input
                    type="checkbox"
                    checked={h.trabalha}
                    onChange={(e) => {
                      alterar(h.dia_semana, 'trabalha', e.target.checked);
                      if (e.target.checked && !h.entrada) {
                        alterar(h.dia_semana, 'entrada', '08:00');
                        alterar(h.dia_semana, 'saida', '12:00');
                      }
                    }}
                  />
                </td>
                <td data-label="Entrada">
                  <input type="time" disabled={!h.trabalha} value={h.entrada || ''} onChange={(e) => alterar(h.dia_semana, 'entrada', e.target.value)} />
                </td>
                <td data-label="Saída">
                  <input type="time" disabled={!h.trabalha} value={h.saida || ''} onChange={(e) => alterar(h.dia_semana, 'saida', e.target.value)} />
                </td>
                <td data-label="Intervalo (min)" className="h-intervalo">
                  <input
                    type="number"
                    min={0}
                    max={240}
                    step={5}
                    className="input-curto"
                    disabled={!h.trabalha}
                    value={h.intervalo_minutos}
                    onChange={(e) => alterar(h.dia_semana, 'intervalo_minutos', e.target.value)}
                  />
                </td>
                <td className="num h-total">{h.trabalha ? fmtMin(previsto(h)) : 'Descanso'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="ajuda">
        Total da semana sem a folga: <strong>{fmtMin(semanal)}</strong>. Com a folga semanal, cada funcionário fica
        entre <strong>{fmtMin(semanal - Math.max(...lista.map(previsto), 0))}</strong> e{' '}
        <strong>{fmtMin(semanal - Math.min(...lista.filter((h) => h.trabalha).map(previsto), semanal))}</strong>, dependendo do dia da folga.
      </p>
      {msg && <div className={`alerta ${msg.tipo === 'ok' ? 'alerta-ok' : 'alerta-erro'}`}>{msg.texto}</div>}
    </section>
  );
}
