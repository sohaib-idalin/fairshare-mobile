import { FriendForm } from '@/features/friends/FriendForm';
import type { QuickAddFlow } from './store';

/** The form sheet for a quick-add flow. Each form opens itself and calls onClose when dismissed. */
export function FormHost({ flow, onClose }: { flow: QuickAddFlow; onClose: () => void }) {
  switch (flow?.type) {
    case 'newFriend':
      return <FriendForm onClose={onClose} />;
    default:
      return null;
  }
}
