import { useShift } from '../hooks/useShift';
import { LoadingScreen } from './LoadingScreen';
import { PlayScreen } from './PlayScreen';
import { ResultScreen } from './ResultScreen';

export const App = () => {
  const { phase, submitting, retry, submit, refreshCommunity } = useShift();

  switch (phase.kind) {
    case 'loading':
      return <LoadingScreen error={null} onRetry={retry} />;
    case 'error':
      return <LoadingScreen error={phase.message} onRetry={retry} />;
    case 'play':
      return (
        <PlayScreen
          key={phase.puzzle.day}
          puzzle={phase.puzzle}
          saved={phase.saved}
          submitting={submitting}
          archive={phase.archive !== null}
          onFinish={(assignments) => void submit(phase.puzzle, assignments, phase.archive)}
        />
      );
    case 'result':
      return (
        <ResultScreen
          puzzle={phase.puzzle}
          view={phase.view}
          archive={phase.archive}
          onRefresh={refreshCommunity}
        />
      );
  }
};
