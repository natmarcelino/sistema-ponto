import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth.jsx';
import { ehAdmin, ehGestor } from './permissoes.js';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import BaterPonto from './pages/BaterPonto.jsx';
import MeuEspelho from './pages/MeuEspelho.jsx';
import MinhaConta from './pages/MinhaConta.jsx';
import Painel from './pages/admin/Painel.jsx';
import Funcionarios from './pages/admin/Funcionarios.jsx';
import EspelhoAdmin from './pages/admin/EspelhoAdmin.jsx';
import Locais from './pages/admin/Locais.jsx';
import Escala from './pages/admin/Escala.jsx';
import Justificativas from './pages/admin/Justificativas.jsx';
import Atestados from './pages/Atestados.jsx';

function Protegida({ children, nivel }) {
  const { usuario, carregando } = useAuth();
  if (carregando) return <div className="carregando-tela">Carregando…</div>;
  if (!usuario) return <Navigate to="/login" replace />;
  if (nivel === 'admin' && !ehAdmin(usuario)) return <Navigate to="/" replace />;
  if (nivel === 'gestor' && !ehGestor(usuario)) return <Navigate to="/" replace />;
  return children;
}

// Conta só de administração não bate ponto: começa no Painel
function Inicio() {
  const { usuario } = useAuth();
  return usuario?.bate_ponto === false ? <Navigate to="/admin" replace /> : <BaterPonto />;
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          element={
            <Protegida>
              <Layout />
            </Protegida>
          }
        >
          <Route path="/" element={<Inicio />} />
          <Route path="/espelho" element={<MeuEspelho />} />
          <Route path="/conta" element={<MinhaConta />} />
          <Route path="/atestados" element={<Atestados />} />
          <Route path="/admin/justificativas" element={<Protegida nivel="gestor"><Justificativas /></Protegida>} />
          <Route path="/admin" element={<Protegida nivel="gestor"><Painel /></Protegida>} />
          <Route path="/admin/funcionarios" element={<Protegida nivel="gestor"><Funcionarios /></Protegida>} />
          <Route path="/admin/espelho" element={<Protegida nivel="gestor"><EspelhoAdmin /></Protegida>} />
          <Route path="/admin/escala" element={<Protegida nivel="gestor"><Escala /></Protegida>} />
          <Route path="/admin/locais" element={<Protegida nivel="admin"><Locais /></Protegida>} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
