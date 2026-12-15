import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fmtMin, periodoMesAtual } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import FiltroLoja, { lojaSalva } from '../../components/FiltroLoja.jsx';
import { ehAdmin } from '../../permissoes.js';

const CLASSE_STATUS = {
  Trabalhando: 'tag tag-verde',
  'Em intervalo': 'tag tag-amarela',
  Encerrado: 'tag tag-azul',
  'Sem registro': 'tag',
  Folga: 'tag tag-roxa',
  Descanso: 'tag',
  Atestado: 'tag tag-teal',
  Declaração: 'tag tag-teal',
  'Falta justificada': 'tag tag-teal',
  Férias: 'tag tag-teal',
  Licença: 'tag tag-teal',
  Justificado: 'tag tag-teal',
};

export default function Painel() {
  const [presenca, setPresenca] = useState([]);
  const [resumo, setResumo] = useState([]);
  const [erro, setErro] = useState('');
  const [pendentes, setPendentes] = useState(0);
  const { usuario } = useAuth();
  const [loja, setLoja] = useState(ehAdmin(usuario) ? lojaSalva() : '');
  const periodo = periodoMesAtual();

  useEffect(() => {
    const filtro = loja ? `loja_id=${loja}` : '';
    const carregar = () => {
      api(`/relatorios/presenca?${filtro}`).then(setPresenca).catch((e) => setErro(e.message));
    };
    carregar();
    api(`/relatorios/resumo?inicio=${periodo.inicio}&fim=${periodo.fim}&${filtro}`)
      .then(setResumo)
      .catch((e) => setErro(e.message));
    api(`/justificativas/pendentes?${filtro}`).then((r) => setPendentes(r.total)).catch(() => {});
    const t = setInterval(carregar, 60000);
    return () => clearInterval(t);
  }, [periodo.inicio, periodo.fim, loja]);

  const contar = (s) => presenca.filter((p) => p.status === s).length;

  return (
    <div>
      <div className="pagina-cabecalho com-acao">
        <div>
          <h1>Painel</h1>
          <p>
            {usuario.perfil === 'GERENTE' && usuario.loja_nome ? `${usuario.loja_nome} · ` : ''}
            Presença de hoje e resumo do mês.
          </p>
        </div>
        <FiltroLoja valor={loja} onChange={setLoja} />
      </div>

      {erro && <div className="alerta alerta-erro">{erro}</div>}
      {pendentes > 0 && (
        <Link to="/admin/justificativas" className="alerta alerta-aviso alerta-link">
          📎 {pendentes === 1 ? '1 atestado esperando' : `${pendentes} atestados esperando`} sua análise. <strong>Ver agora →</strong>
        </Link>
      )}

      <div className="cards-totais">
        <div className="card-total"><span>Funcionários ativos</span><strong>{presenca.length}</strong></div>
        <div className="card-total"><span>Trabalhando agora</span><strong className="positivo">{contar('Trabalhando')}</strong></div>
        <div className="card-total"><span>Em intervalo</span><strong>{contar('Em intervalo')}</strong></div>
        <div className="card-total"><span>Jornada encerrada</span><strong>{contar('Encerrado')}</strong></div>
        <div className="card-total"><span>De folga hoje</span><strong>{contar('Folga')}</strong></div>
        <div className="card-total"><span>Afastados hoje</span><strong>{presenca.filter((p) => CLASSE_STATUS[p.status] === 'tag tag-teal').length}</strong></div>
        <div className="card-total"><span>Sem registro hoje</span><strong className="negativo">{contar('Sem registro')}</strong></div>
      </div>

      <div className="grade-2">
        <section className="painel-card">
          <h2>Presença de hoje</h2>
          <div className="tabela-wrap">
            <table className="tabela">
              <thead>
                <tr><th>Funcionário</th><th>Status</th><th className="num">Última</th></tr>
              </thead>
              <tbody>
                {presenca.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.nome}</strong>
                      {p.cargo && <small className="sub">{p.cargo}</small>}
                    </td>
                    <td>
                      <span className={CLASSE_STATUS[p.status]}>{p.status}</span>
                      {p.fora > 0 && (
                        <span className="tag tag-vermelha" title="Marcações de hoje fora do local de trabalho">
                          {p.fora} fora do local
                        </span>
                      )}
                    </td>
                    <td className="num">{p.ultima || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="painel-card">
          <h2>Resumo do mês</h2>
          <div className="tabela-wrap">
            <table className="tabela">
              <thead>
                <tr>
                  <th>Funcionário</th>
                  <th className="num">Trabalhado</th>
                  <th className="num">Saldo</th>
                  <th className="num">Faltas</th>
                </tr>
              </thead>
              <tbody>
                {resumo.map((f) => (
                  <tr key={f.id}>
                    <td>
                      <Link to={`/admin/espelho?funcionario=${f.id}`}>{f.nome}</Link>
                      {f.totais.inconsistencias > 0 && (
                        <span className="tag tag-amarela" title="Dias com marcação ímpar">
                          {f.totais.inconsistencias} pendência(s)
                        </span>
                      )}
                      {f.totais.foraDoLocal > 0 && (
                        <span className="tag tag-vermelha" title="Marcações fora do local de trabalho no mês">
                          {f.totais.foraDoLocal} fora
                        </span>
                      )}
                    </td>
                    <td className="num">{fmtMin(f.totais.trabalhado)}</td>
                    <td className={`num ${f.totais.saldo >= 0 ? 'positivo' : 'negativo'}`}>{fmtMin(f.totais.saldo)}</td>
                    <td className="num">{f.totais.faltas}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
