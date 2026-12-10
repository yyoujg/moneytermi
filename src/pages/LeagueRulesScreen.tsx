import { Navigate } from 'react-router-dom';

const LeagueRulesScreen = () => (
  <Navigate to="/league" replace state={{ showLeagueRules: true }} />
);

export default LeagueRulesScreen;
