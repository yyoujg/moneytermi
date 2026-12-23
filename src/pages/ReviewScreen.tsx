import { Navigate } from 'react-router-dom';
import { useAppContext } from '../context/AppContext';

const ReviewScreen = () => {
  const { dueQueue } = useAppContext();
  return <Navigate to="/quiz" replace state={{ quizQueue: dueQueue, backPath: '/course' }} />;
};

export default ReviewScreen;
