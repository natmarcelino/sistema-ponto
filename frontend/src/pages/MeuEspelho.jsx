import Espelho from '../components/Espelho.jsx';

export default function MeuEspelho() {
  return (
    <div>
      <div className="pagina-cabecalho">
        <h1>Meu espelho de ponto</h1>
        <p>Suas marcações, horas trabalhadas e banco de horas no período.</p>
      </div>
      <Espelho />
    </div>
  );
}
