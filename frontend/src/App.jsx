import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth.jsx';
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

function Protegida({ children, admin = false }) {
  const { usuario, carregando } = useAuth();
  if (carregando) return <div className="carregando-tela">Carregando…</div>;
  if (!usuario) return <Navigate to="/login" replace />;
  if (admin && usuario.perfil !== 'ADMIN') return <Navigate to="/" replace />;
  return children;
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
          <Route path="/" element={<BaterPonto />} />
          <Route path="/espelho" element={<MeuEspelho />} />
          <Route path="/conta" element={<MinhaConta />} />
          <Route path="/admin" element={<Protegida admin><Painel /></Protegida>} />
          <Route path="/admin/funcionarios" element={<Protegida admin><Funcionarios /></Protegida>} />
          <Route path="/admin/espelho" element={<Protegida admin><EspelhoAdmin /></Protegida>} />
          <Route path="/admin/escala" element={<Protegida admin><Escala /></Protegida>} />
          <Route path="/admin/locais" element={<Protegida admin><Locais /></Protegida>} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
