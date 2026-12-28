import { useState } from 'react';
import toast from 'react-hot-toast';
import { useErrorMessage } from '../../shared/hooks/useErrorMessage';
import { useRefreshSubscription } from '../../shared/hooks/useSubscription';

/** Une demande à la fois ; l'état affiché est toujours relu ensuite, même après un refus. */
export function useSubscriptionAction() {
  const errorMessage = useErrorMessage();
  const refresh = useRefreshSubscription();
  const [isBusy, setBusy] = useState(false);

  const run = async (action: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    let isDone = true;
    try {
      await action();
      if (done) toast.success(done);
    } catch (error) {
      isDone = false;
      toast.error(errorMessage(error), { duration: 8000 });
    }
    await refresh();
    setBusy(false);
    return isDone;
  };
  return { run, isBusy };
}
