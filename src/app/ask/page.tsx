// Ask AI: the general study chat.

import AskChat from "@/components/chat/AskChat";

/** Browser tab title. */
export const metadata = { title: "Ask AI | Clueless" };

/** Renders the chat; all the work happens in AskChat. */
export default function AskPage() {
  return <AskChat />;
}
