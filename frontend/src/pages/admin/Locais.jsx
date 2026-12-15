import { useCallback, useEffect, useState } from 'react';
import { api, linkMapa, obterLocalizacao } from '../../api.js';
import Modal from '../../components/Modal.jsx';

const VAZIO = { nome: '', coordenadas: '', raio_metros: 200, ativo: true };

// Aceita "-16.6869, -49.2648" (como o Google Maps copia) ou com espaço
function lerCoordenadas(texto) {
  const partes = String(texto).trim().split(/[,;\s]+/).filter(Boolean).map(Number);
  if (partes.length !== 2 || partes.some((n) => !Number.isFinite(n))) return null;
  return { latitude: partes[0], longitude: partes[1] };
}

export default function Locais() {
  const [lista, setLista] = useState([]);
  const [erro, setErro] = useState('');
  const [form, setForm] = useState(null);
  const [erroForm, setErroForm] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [buscandoGps, setBuscandoGps] = useState(false);

  const carregar = useCallback(() => {
    api('/locais').then(setLista).catch((e) => setErro(e.message));
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  function abrir(local) {
    setErroForm('');
    setForm(
      local
        ? {
            id: local.id,
            nome: local.nome,
            coordenadas: `${local.latitude}, ${local.longitude}`,
            raio_metros: local.raio_metros,
            ativo: local.ativo,
          }
        : { ...VAZIO }
    );
  }

  async function usarMinhaLocalizacao() {
    setErroForm('');
    setBuscandoGps(true);
    try {
      const g = await obterLocalizacao();
      setForm((f) => ({ ...f, coordenadas: `${g.latitude.toFixed(6)}, ${g.longitude.toFixed(6)}` }));
      if (g.precisao > 50) {
        setErroForm(`Atenção: a precisão do GPS agora é de ±${g.precisao} m. No computador ela costuma ser baixa; prefira fazer isso pelo celular, no local.`);
      }
    } catch (e) {
      setErroForm(e.message);
    } finally {
      setBuscandoGps(false);
    }
  }

  async function salvar(e) {
    e.preventDefault();
    setErroForm('');
    const coords = lerCoordenadas(form.coordenadas);
    if (!coords) {
      setErroForm('Coordenadas inválidas. Use o formato: -16.686900, -49.264800');
      return;
    }
    setSalvando(true);
    const corpo = { nome: form.nome, ...coords, raio_metros: Number(form.raio_metros), ativo: form.ativo };
    try {
      if (form.id) await api(`/locais/${form.id}`, { method: 'PUT', body: corpo });
      else await api('/locais', { method: 'POST', body: corpo });
      setForm(null);
      carregar();
    } catch (e) {
      setErroForm(e.message);
    } finally {
      setSalvando(false);
    }
  }

  const coordsPreview = form ? lerCoordenadas(form.coordenadas) : null;

  return (
    <div>
      <div className="pagina-cabecalho com-acao">
        <div>
          <h1>Lojas e locais</h1>
          <p>Cada local é uma loja. O funcionário ligado a uma loja só bate ponto dentro do raio dela; quem não tem loja pode bater em qualquer uma.</p>
        </div>
        <button className="btn btn-primario" onClick={() => abrir(null)}>+ Novo local</button>
      </div>

      {erro && <div className="alerta alerta-erro">{erro}</div>}

      {lista.length === 0 && !erro && (
        <div className="alerta alerta-aviso">
          Nenhum local cadastrado ainda. Enquanto isso, a localização de cada batida é gravada, mas o sistema não
          consegue dizer se ela foi feita dentro ou fora da empresa.
        </div>
      )}

      <div className="tabela-wrap">
        <table className="tabela tabela-cards">
          <thead>
            <tr>
              <th>Local</th>
              <th>Coordenadas</th>
              <th className="num">Raio</th>
              <th className="num">Marcações</th>
              <th>Situação</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {lista.length === 0 && (
              <tr><td colSpan={6} className="vazio">Nenhum local cadastrado.</td></tr>
            )}
            {lista.map((l) => (
              <tr key={l.id} className={l.ativo ? '' : 'inativo'}>
                <td className="card-titulo"><strong>{l.nome}</strong></td>
                <td data-label="Coordenadas">
                  <a href={linkMapa(l.latitude, l.longitude)} target="_blank" rel="noreferrer">
                    {l.latitude.toFixed(5)}, {l.longitude.toFixed(5)}
                  </a>
                </td>
                <td className="num" data-label="Raio">{l.raio_metros} m</td>
                <td className="num" data-label="Marcações">{l.marcacoes}</td>
                <td data-label="Situação">{l.ativo ? <span className="tag tag-verde">Ativo</span> : <span className="tag">Inativo</span>}</td>
                <td className="acoes">
                  <button className="btn btn-fantasma btn-pequeno" onClick={() => abrir(l)}>Editar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal titulo={form?.id ? 'Editar local' : 'Novo local'} aberto={Boolean(form)} onFechar={() => setForm(null)} largura={540}>
        {form && (
          <form className="form" onSubmit={salvar}>
            <label>
              Nome
              <input
                required
                autoFocus
                placeholder="Ex.: Fábrica — Portaria principal"
                value={form.nome}
                onChange={(e) => setForm({ ...form, nome: e.target.value })}
              />
            </label>

            <label>
              Coordenadas (latitude, longitude)
              <div className="campo-com-botao">
                <input
                  required
                  placeholder="-16.686900, -49.264800"
                  value={form.coordenadas}
                  onChange={(e) => setForm({ ...form, coordenadas: e.target.value })}
                />
                <button type="button" className="btn btn-secundario" onClick={usarMinhaLocalizacao} disabled={buscandoGps}>
                  {buscandoGps ? 'Buscando…' : '📍 Usar minha localização'}
                </button>
              </div>
            </label>
            <p className="ajuda">
              Dica: no Google Maps, clique com o botão direito no ponto da empresa e clique nas coordenadas para
              copiá-las. Depois cole aqui.
              {coordsPreview && (
                <>
                  {' '}
                  <a href={linkMapa(coordsPreview.latitude, coordsPreview.longitude)} target="_blank" rel="noreferrer">
                    Conferir no mapa
                  </a>
                </>
              )}
            </p>

            <label>
              Raio permitido: {form.raio_metros} m
              <input
                type="range"
                min={50}
                max={1000}
                step={10}
                value={form.raio_metros}
                onChange={(e) => setForm({ ...form, raio_metros: Number(e.target.value) })}
              />
            </label>
            <p className="ajuda">
              Para uma fábrica, 150 a 300 m costuma bastar. Considere o tamanho do terreno, o estacionamento e que o
              GPS perde precisão dentro de galpões.
            </p>

            {form.id && (
              <label className="check">
                <input type="checkbox" checked={form.ativo} onChange={(e) => setForm({ ...form, ativo: e.target.checked })} />
                Local ativo
              </label>
            )}

            {erroForm && <div className="alerta alerta-erro">{erroForm}</div>}
            <div className="form-acoes">
              <button type="button" className="btn btn-fantasma" onClick={() => setForm(null)}>Cancelar</button>
              <button className="btn btn-primario" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
