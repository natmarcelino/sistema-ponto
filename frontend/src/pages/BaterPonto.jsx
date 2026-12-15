import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth.jsx';
import { api, CONFIG, descreverLocal, fmtHorasAbono, fmtMin, linkMapa, obterLocalizacao, TZ } from '../api.js';
import Modal from '../components/Modal.jsx';

const fmtHora = (d) =>
  d.toLocaleTimeString('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', second: '2-digit' });
const fmtDataLonga = (d) => {
  const t = d.toLocaleDateString('pt-BR', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return t.charAt(0).toUpperCase() + t.slice(1);
};

const fmtDataCurta = (iso) => {
  const t = new Date(`${iso}T12:00:00Z`).toLocaleDateString('pt-BR', {
    timeZone: 'UTC', weekday: 'long', day: '2-digit', month: '2-digit',
  });
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const fmtIntervalo = (min) => (min % 60 === 0 ? `${min / 60}h` : `${min} min`);

const TEXTO_ETAPA = {
  localizacao: 'Obtendo localização…',
  enviando: 'Registrando…',
};

export default function BaterPonto() {
  const { usuario } = useAuth();
  const [agora, setAgora] = useState(new Date());
  const [hoje, setHoje] = useState(null);
  const [erro, setErro] = useState('');
  const [etapa, setEtapa] = useState(null); // null | 'localizacao' | 'enviando'
  const [confirmar, setConfirmar] = useState(false);
  const [comprovante, setComprovante] = useState(null);

  const carregar = useCallback(() => {
    api('/ponto/hoje').then(setHoje).catch((e) => setErro(e.message));
  }, []);

  useEffect(() => {
    carregar();
    const relogio = setInterval(() => setAgora(new Date()), 1000);
    const atualizar = setInterval(carregar, 60000);
    return () => {
      clearInterval(relogio);
      clearInterval(atualizar);
    };
  }, [carregar]);

  function clicarRegistrar() {
    // Evita marcação duplicada por clique sem querer, sem bloquear o registro
    const ultima = hoje?.ultimaMarcacao ? new Date(hoje.ultimaMarcacao) : null;
    if (ultima && Date.now() - ultima.getTime() < 2 * 60 * 1000) {
      setConfirmar(true);
      return;
    }
    registrar();
  }

  async function registrar() {
    setConfirmar(false);
    setErro('');

    setEtapa('localizacao');
    let geo = null;
    let erroGeo = '';
    try {
      geo = await obterLocalizacao();
    } catch (e) {
      erroGeo = e.message;
    }

    setEtapa('enviando');
    try {
      const r = await api('/ponto/bater', { method: 'POST', body: geo || {} });
      setComprovante(r.comprovante);
      carregar();
    } catch (e) {
      // Se o servidor recusou por falta de localização, mostra o motivo real do GPS
      setErro(!geo && erroGeo ? erroGeo : e.message);
    } finally {
      setEtapa(null);
    }
  }

  const progresso = hoje?.jornadaMinutos
    ? Math.min(100, Math.round((hoje.trabalhadoMinutos / hoje.jornadaMinutos) * 100))
    : 0;

  return (
    <div className="bater-ponto">
      <section className="relogio-card">
        <p className="saudacao">Olá, {usuario.nome.split(' ')[0]}</p>
        <div className="relogio">{fmtHora(agora)}</div>
        <p className="data-longa">{fmtDataLonga(agora)}</p>

        <button className="btn-bater" onClick={clicarRegistrar} disabled={Boolean(etapa) || !hoje}>
          {etapa ? TEXTO_ETAPA[etapa] : `Registrar ${hoje?.proximoTipo?.toLowerCase() ?? 'ponto'}`}
        </button>
        <p className="ajuda">
          O horário registrado é o do servidor. Sua localização é capturada só no momento da batida.
        </p>

        {erro && <div className="alerta alerta-erro">{erro}</div>}
      </section>

      <section className="hoje-card">
        <div className="hoje-cabecalho">
          <h2>Hoje</h2>
          {hoje?.emAndamento && <span className="tag tag-azul">Em jornada</span>}
        </div>

        {hoje?.horario && (
          <p className="horario-hoje">
            Horário: <strong>{hoje.horario.entrada} às {hoje.horario.saida}</strong>
            {hoje.horario.intervalo > 0 && ` · ${fmtIntervalo(hoje.horario.intervalo)} de intervalo`}
          </p>
        )}
        {hoje?.folga && <div className="aviso-dia folga">Hoje é sua folga. Bom descanso!</div>}
        {hoje?.descanso && <div className="aviso-dia">Hoje é dia de descanso semanal.</div>}
        {hoje?.justificativa && (
          <div className="aviso-dia justificado">
            {hoje.justificativa.minutos == null
              ? `Hoje: ${hoje.justificativa.rotulo}. O dia está abonado.`
              : `Hoje: ${hoje.justificativa.rotulo} — ${fmtHorasAbono(hoje.justificativa.minutos)} abonadas na jornada.`}
          </div>
        )}

        {hoje?.jornadaMinutos > 0 && (
          <>
            <div className="progresso-info">
              <span>
                Trabalhado: <strong>{fmtMin(hoje.trabalhadoMinutos)}</strong>
              </span>
              <span>Jornada: {fmtMin(hoje.jornadaMinutos)}</span>
            </div>
            <div className="progresso">
              <div className="progresso-barra" style={{ width: `${progresso}%` }} />
            </div>
          </>
        )}

        <ol className="linha-tempo">
          {hoje?.marcacoes.length === 0 && <li className="vazio">Nenhuma marcação hoje.</li>}
          {hoje?.marcacoes.map((m) => {
            const local = descreverLocal(m.localizacao);
            return (
              <li key={m.id}>
                <span className="lt-hora">{m.hora}</span>
                <span className="lt-tipo">{m.tipo}</span>
                {m.origem === 'AJUSTE' ? (
                  <span className="tag tag-laranja">Ajuste</span>
                ) : (
                  <span className={local.classe}>{local.texto}</span>
                )}
              </li>
            );
          })}
        </ol>

        {hoje?.proximaFolga && !hoje.folga && (
          <p className="proxima-folga">
            Próxima folga: <strong>{fmtDataCurta(hoje.proximaFolga)}</strong>
          </p>
        )}
      </section>

      <Modal titulo="Registrar de novo?" aberto={confirmar} onFechar={() => setConfirmar(false)}>
        <p>Você registrou o ponto há menos de 2 minutos. Deseja mesmo registrar outra marcação?</p>
        <div className="form-acoes">
          <button className="btn btn-fantasma" onClick={() => setConfirmar(false)}>Cancelar</button>
          <button className="btn btn-primario" onClick={registrar}>Registrar mesmo assim</button>
        </div>
      </Modal>

      <Modal titulo="Ponto registrado" aberto={Boolean(comprovante)} onFechar={() => setComprovante(null)} className="comprovante">
        {comprovante && (
          <>
            {comprovante.dentroLocal === false && (
              <div className="alerta alerta-aviso sem-impressao">
                Sua marcação foi registrada <strong>fora do local de trabalho</strong> e será sinalizada para o RH.
              </div>
            )}
            <div className="comprovante-corpo">
              <p className="comprovante-titulo">Comprovante de Registro de Ponto</p>
              <p className="comprovante-empresa">{CONFIG.empresa}</p>
              <dl>
                <dt>Funcionário</dt>
                <dd>{comprovante.funcionario}</dd>
                {comprovante.matricula && (
                  <>
                    <dt>Matrícula</dt>
                    <dd>{comprovante.matricula}</dd>
                  </>
                )}
                <dt>Data</dt>
                <dd>{comprovante.data}</dd>
                <dt>Hora</dt>
                <dd className="comprovante-hora">{comprovante.hora}</dd>
                <dt>Tipo</dt>
                <dd>{comprovante.tipo}</dd>
                <dt>Local</dt>
                <dd>{comprovante.local}</dd>
                {comprovante.latitude != null && (
                  <>
                    <dt>Coordenadas</dt>
                    <dd>
                      {comprovante.latitude.toFixed(5)}, {comprovante.longitude.toFixed(5)}
                      {comprovante.precisao != null && ` (±${comprovante.precisao} m)`}
                    </dd>
                  </>
                )}
                <dt>NSR</dt>
                <dd>{String(comprovante.nsr).padStart(9, '0')}</dd>
              </dl>
              <p className="comprovante-rodape">Emitido pelo Pontely</p>
            </div>
            <div className="form-acoes sem-impressao">
              {comprovante.latitude != null && (
                <a
                  className="btn btn-fantasma"
                  href={linkMapa(comprovante.latitude, comprovante.longitude)}
                  target="_blank"
                  rel="noreferrer"
                >
                  Ver no mapa
                </a>
              )}
              <button className="btn btn-fantasma" onClick={() => window.print()}>Imprimir</button>
              <button className="btn btn-primario" onClick={() => setComprovante(null)}>OK</button>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
}
