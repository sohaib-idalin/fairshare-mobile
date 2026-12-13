import { FriendForm } from "@/features/friends/FriendForm";
import { TransactionForm } from "@/features/friends/TransactionForm";
import { SettleForm } from "@/features/friends/SettleForm";
import { GroupForm } from "@/features/groups/GroupForm";
import { ExpenseForm } from "@/features/groups/ExpenseForm";
import { router } from "expo-router";
import { useAppData } from "@/data/useData";
import { directNetFor, groupMembers } from "@/data/select";
import type { QuickAddFlow } from "./store";

/** The form sheet for a quick-add flow. Each form opens itself and calls onClose when dismissed. */
export function FormHost({
  flow,
  onClose,
}: {
  flow: QuickAddFlow;
  onClose: () => void;
}) {
  const data = useAppData();
  switch (flow?.type) {
    case "newFriend":
      return <FriendForm onClose={onClose} />;
    case "newGroup":
      return (
        <GroupForm
          onClose={onClose}
          onCreated={(id) => router.push(`/group/${id}`)}
        />
      );
    case "txn": {
      const friend = data.friends.find(
        (f) => f.id === flow.friendId && !f.deletedAt,
      );
      return friend ? (
        <TransactionForm
          key={flow.friendId}
          friend={friend}
          onClose={onClose}
        />
      ) : null;
    }
    case "settleFriend": {
      const friend = data.friends.find(
        (f) => f.id === flow.friendId && !f.deletedAt,
      );
      return friend ? (
        <SettleForm
          key={flow.friendId}
          friend={friend}
          directNet={directNetFor(data, friend.id)}
          onClose={onClose}
        />
      ) : null;
    }
    case "expense": {
      const group = data.groups.find(
        (g) => g.id === flow.groupId && !g.deletedAt,
      );
      return group ? (
        <ExpenseForm
          key={flow.groupId}
          group={group}
          members={groupMembers(data, group.id)}
          {...(flow.receipts ? { initialReceipts: flow.receipts } : {})}
          onClose={onClose}
        />
      ) : null;
    }
    default:
      return null;
  }
}
