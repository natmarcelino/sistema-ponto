import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { CONFIG, SISTEMA, api } from '../api.js';
import { ehAdmin, ehGestor } from '../permissoes.js';

// Ícones simples em SVG (sem dependências)
const Icone = ({ d, ...p }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden {...p}>
    {d}
  </svg>
);
const I = {
  ponto: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  espelho: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
  painel: <><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></>,
  escala: <><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M3 9h18M8 2v4M16 2v4" /><path d="M9 14l2 2 4-4" /></>,
  espelhos: <><rect x="3" y="3" width="13" height="17" rx="2" /><path d="M8 21h11a2 2 0 0 0 2-2V8" /><path d="M7 8h5M7 12h5" /></>,
  funcionarios: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.8c1.6.8 2.7 2.6 3 5.2" /></>,
  locais: <><path d="M12 21s-7-6.1-7-11.5a7 7 0 0 1 14 0C19 14.9 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>,
  conta: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4.2-6 8-6s7 2 8 6" /></>,
  atestado: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /><path d="M12 11v6M9 14h6" /></>,
  mais: <><circle cx="5" cy="12" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="19" cy="12" r="1.3" /></>,
  sair: <><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /><path d="M10 17l-5-5 5-5M5 12h11" /></>,
};

export default function Layout() {
  const { usuario, sair } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [maisAberto, setMaisAberto] = useState(false);
  const [pendentes, setPendentes] = useState(0);
  const admin = ehAdmin(usuario);
  const gestor = ehGestor(usuario);
  const batePonto = usuario.bate_ponto !== false; // contas só de administração não registram ponto

  useEffect(() => setMaisAberto(false), [location.pathname]);

  // Aviso de atestados esperando análise (gestão)
  useEffect(() => {
    if (!ehGestor(usuario)) return;
    api('/justificativas/pendentes').then((r) => setPendentes(r?.total ?? 0)).catch(() => {});
  }, [usuario, location.pathname]);

  function fazerLogout() {
    sair();
    navigate('/login');
  }

  // Navegação inferior do celular: o essencial fica sempre à mão
  const inferior = gestor
    ? [
        ...(batePonto
          ? [{ to: '/', label: 'Ponto', icone: I.ponto, end: true }]
          : [{ to: '/admin/justificativas', label: 'Atestados', icone: I.atestado, badge: pendentes }]),
        { to: '/admin', label: 'Painel', icone: I.painel, end: true },
        { to: '/admin/escala', label: 'Escala', icone: I.escala },
        { to: '/admin/espelho', label: 'Espelhos', icone: I.espelhos },
      ]
    : [
        { to: '/', label: 'Ponto', icone: I.ponto, end: true },
        { to: '/espelho', label: 'Espelho', icone: I.espelho },
        { to: '/atestados', label: 'Atestados', icone: I.atestado },
        { to: '/conta', label: 'Conta', icone: I.conta },
      ];

  const extras = gestor
    ? [
        ...(batePonto ? [{ to: '/admin/justificativas', label: 'Justificativas', icone: I.atestado, badge: pendentes }] : []),
        { to: '/admin/funcionarios', label: 'Funcionários', icone: I.funcionarios },
        ...(admin ? [{ to: '/admin/locais', label: 'Lojas', icone: I.locais }] : []),
        ...(batePonto
          ? [
              { to: '/espelho', label: 'Meu espelho', icone: I.espelho },
              { to: '/atestados', label: 'Meus atestados', icone: I.atestado },
            ]
          : []),
        { to: '/conta', label: 'Minha conta', icone: I.conta },
      ]
    : [];

  const extraAtivo = extras.some((e) => location.pathname === e.to);

  return (
    <div className="app">
      <header className="topo">
        <div className="marca">
          <span className="marca-icone" aria-hidden>◷</span>
          <div>
            <strong>{SISTEMA}</strong>
            <small>{usuario.loja_nome || CONFIG.empresa}</small>
          </div>
        </div>

        <nav className="menu">
          {batePonto && (
            <>
              <NavLink to="/" end>Bater ponto</NavLink>
              <NavLink to="/espelho">Meu espelho</NavLink>
              <NavLink to="/atestados">Atestados</NavLink>
            </>
          )}
          {gestor && (
            <>
              {batePonto && <span className="menu-sep" />}
              <NavLink to="/admin" end>Painel</NavLink>
              <NavLink to="/admin/espelho">Espelhos</NavLink>
              <NavLink to="/admin/escala">Escala</NavLink>
              <NavLink to="/admin/justificativas">
                Justificativas{pendentes > 0 && <span className="badge">{pendentes}</span>}
              </NavLink>
              <NavLink to="/admin/funcionarios">Funcionários</NavLink>
              {admin && <NavLink to="/admin/locais">Lojas</NavLink>}
            </>
          )}
        </nav>

        <div className="usuario">
          <NavLink to="/conta" className="usuario-nome">{usuario.nome.split(' ')[0]}</NavLink>
          <button className="btn btn-fantasma btn-pequeno" onClick={fazerLogout}>Sair</button>
        </div>
      </header>

      <main className="conteudo">
        <Outlet />
      </main>

      {/* ---------- Só no celular ---------- */}
      <nav className="nav-inferior" aria-label="Navegação principal">
        {inferior.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end}>
            <span className="icone-badge">
              <Icone d={item.icone} />
              {item.badge > 0 && <span className="badge">{item.badge}</span>}
            </span>
            <span>{item.label}</span>
          </NavLink>
        ))}
        {gestor && (
          <button className={extraAtivo || maisAberto ? 'active' : ''} onClick={() => setMaisAberto((v) => !v)}>
            <span className="icone-badge">
              <Icone d={I.mais} />
              {batePonto && pendentes > 0 && <span className="badge">{pendentes}</span>}
            </span>
            <span>Mais</span>
          </button>
        )}
      </nav>

      {maisAberto && (
        <div className="folha-fundo" onClick={() => setMaisAberto(false)}>
          <div className="folha" onClick={(e) => e.stopPropagation()}>
            <div className="folha-alca" />
            <p className="folha-usuario">
              <strong>{usuario.nome}</strong>
              <small>{usuario.email}</small>
            </p>
            {extras.map((item) => (
              <NavLink key={item.to} to={item.to} end className="folha-item">
                <Icone d={item.icone} />
                {item.label}
                {item.badge > 0 && <span className="badge">{item.badge}</span>}
              </NavLink>
            ))}
            <button className="folha-item perigo" onClick={fazerLogout}>
              <Icone d={I.sair} />
              Sair
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
